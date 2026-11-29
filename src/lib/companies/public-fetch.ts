import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { AppError } from "../contracts";

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, bits, "ipv6");

export type PublicPage = { url: string; status: number; html: string };
export type FetchDeps = {
  request?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
};
const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 8000;
const AGENT = "JobCompassCompanyBot/1.0 (+public company facts)";

async function assertPublicHost(host: string, deps: FetchDeps) {
  const addresses = isIP(host)
    ? [host]
    : deps.resolve
      ? await deps.resolve(host)
      : (await lookup(host, { all: true })).map((a) => a.address);
  // IPv4-mapped IPv6 ("::ffff:10.0.0.1") is checked as the IPv4 it maps to.
  const plain = addresses.map((a) => a.replace(/^::ffff:(?=[\d.]+$)/i, ""));
  if (
    !plain.length ||
    plain.some((a) => blocked.check(a, isIP(a) === 6 ? "ipv6" : "ipv4"))
  )
    throw new AppError("unsafe_url", 400);
}

function checkUrl(value: string) {
  const u = new URL(value);
  if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
    throw new AppError("unsafe_url", 400);
  if (u.port && !["80", "443"].includes(u.port))
    throw new AppError("unsafe_url", 400);
  return u;
}

async function getOnce(url: URL, deps: FetchDeps) {
  await assertPublicHost(url.hostname, deps);
  // shortcut: the address is checked before fetch, not pinned for it (DNS
  // rebinding window); pin with a custom agent if crawl volume grows.
  return (deps.request || fetch)(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": AGENT, accept: "text/html,text/plain" },
  });
}

/** Fetches one public page: no private addresses, at most two redirects (each
 * re-checked), a size cap and a time limit. Throws AppError codes only. */
export async function fetchPublicPage(
  value: string,
  deps: FetchDeps = {},
): Promise<PublicPage> {
  let url = checkUrl(value);
  for (let hop = 0; hop <= 2; hop++) {
    const res = await getOnce(url, deps).catch((e) => {
      throw e instanceof AppError ? e : new AppError("source_unreachable", 502);
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const next = res.headers.get("location");
      if (!next) throw new AppError("source_unreachable", 502);
      url = checkUrl(new URL(next, url).toString());
      continue;
    }
    const type = res.headers.get("content-type") || "";
    if (res.ok && !/text\/(html|plain)|xhtml/i.test(type))
      throw new AppError("unsupported_content", 415);
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (reader) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(chunk);
    }
    return {
      url: url.toString(),
      status: res.status,
      html: Buffer.concat(chunks).toString("utf8"),
    };
  }
  throw new AppError("too_many_redirects", 502);
}

/** True unless the site's robots.txt disallows our agent (or `*`) for the path. */
export async function robotsAllow(value: string, deps: FetchDeps = {}) {
  const u = new URL(value);
  let text = "";
  try {
    const page = await fetchPublicPage(`${u.origin}/robots.txt`, deps);
    if (page.status >= 400) return true;
    text = page.html;
  } catch {
    return true;
  }
  let applies = false,
    sawAgent = false;
  const rules: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const [key, ...rest] = line.split(":");
    const val = rest.join(":").trim();
    if (/^user-agent$/i.test(key)) {
      if (!sawAgent) applies = false;
      sawAgent = true;
      if (val === "*" || /jobcompass/i.test(val)) applies = true;
    } else if (key) {
      sawAgent = false;
      if (applies && /^disallow$/i.test(key) && val) rules.push(val);
    }
  }
  return !rules.some((rule) => u.pathname.startsWith(rule));
}
