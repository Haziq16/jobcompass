// shortcut: a short list of two-part public suffixes instead of the full Public
// Suffix List; add a PSL dependency if companies on other suffixes merge wrongly.
const twoPart = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "ltd.uk",
  "plc.uk",
  "com.au",
  "net.au",
  "org.au",
  "co.nz",
  "org.nz",
  "co.jp",
  "co.kr",
  "co.in",
  "co.za",
  "co.il",
  "co.id",
  "co.th",
  "com.br",
  "com.mx",
  "com.ar",
  "com.co",
  "com.sg",
  "com.my",
  "com.hk",
  "com.tw",
  "com.cn",
  "com.tr",
  "com.ph",
  "com.pk",
  "com.ng",
  "com.eg",
  "com.vn",
  "com.ua",
  "com.pl",
  "com.es",
  "com.pt",
]);

/** The registrable domain of a URL or host ("www.acme.co.uk" → "acme.co.uk"). */
export function canonicalDomain(input: string): string | null {
  let host: string;
  try {
    host = new URL(
      /^[a-z]+:\/\//i.test(input) ? input : `https://${input}`,
    ).hostname
      .toLowerCase()
      .replace(/\.$/, "");
  } catch {
    return null;
  }
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":"))
    return null;
  const parts = host.split(".");
  const take = twoPart.has(parts.slice(-2).join(".")) ? 3 : 2;
  return parts.length < take ? null : parts.slice(-take).join(".");
}

const atsHosts: [RegExp, string][] = [
  [
    /^(?:job-)?boards(?:-api)?\.greenhouse\.io\/(?:embed\/job_board\?for=)?([\w-]+)/i,
    "greenhouse",
  ],
  [/^jobs\.eu\.lever\.co\/([\w-]+)/i, "lever-eu"],
  [/^jobs\.lever\.co\/([\w-]+)/i, "lever"],
  [/^jobs\.ashbyhq\.com\/([\w.-]+)/i, "ashby"],
  [/^apply\.workable\.com\/([\w-]+)/i, "workable"],
  [/^([\w-]+)\.recruitee\.com/i, "recruitee"],
];

/** The public careers page people can open for a catalogue board. */
export function publicBoardPage(platform: string, token: string) {
  const pages: Record<string, string> = {
    greenhouse: `https://boards.greenhouse.io/${token}`,
    lever: `https://jobs.lever.co/${token}`,
    "lever-eu": `https://jobs.eu.lever.co/${token}`,
    ashby: `https://jobs.ashbyhq.com/${token}`,
    workable: `https://apply.workable.com/${token}`,
    recruitee: `https://${token}.recruitee.com`,
  };
  return pages[platform] || null;
}

/** An applicant-tracking board behind a careers link, as `platform:token`. */
export function atsBoard(
  url: string,
): { platform: string; token: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const path = `${u.hostname}${u.pathname}${u.search}`;
  for (const [pattern, platform] of atsHosts) {
    const m = path.match(pattern);
    if (
      m &&
      !["embed", "v1", "careers", "www", "api"].includes(m[1].toLowerCase())
    )
      return { platform, token: m[1].toLowerCase() };
  }
  return null;
}
