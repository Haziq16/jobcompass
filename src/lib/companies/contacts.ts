import { authDb } from "../db";

/** Contacts from a company's own public pages (13.1, S5): Person entries in
 * the page's structured data and mailboxes it publishes. Rules only; page text
 * is data. Emails are kept only when published on the company's own domain,
 * and are never guessed. */
export type FoundContact = {
  name: string;
  role: string | null;
  profileUrl: string | null;
  email: string | null;
};

const clean = (v: unknown, n = 120) =>
  typeof v === "string" && v.trim()
    ? v.replace(/\s+/g, " ").trim().slice(0, n)
    : null;
const httpsUrl = (v: unknown) => {
  try {
    const url = new URL(String(v));
    return url.protocol === "https:" ? url.toString().slice(0, 300) : null;
  } catch {
    return null;
  }
};
const ownEmail = (v: unknown, domain: string) => {
  const email = clean(v, 200)
    ?.replace(/^mailto:/i, "")
    .split("?")[0]
    .toLowerCase();
  if (!email || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))
    return null;
  const host = email.split("@")[1];
  return host === domain || host.endsWith("." + domain) ? email : null;
};

const mailboxes: [RegExp, string, string][] = [
  [/^(jobs|careers|hiring|talent|recruit\w*)$/, "Careers inbox", "Hiring"],
  [/^(people|hr)$/, "People team inbox", "People team"],
  [/^(hello|contact|info|team)$/, "General inbox", "General enquiries"],
];

export function contactsIn(html: string, domain: string): FoundContact[] {
  const found: FoundContact[] = [];
  const add = (c: FoundContact) => {
    if (!found.some((f) => f.name === c.name)) found.push(c);
  };
  const visit = (node: unknown, key = "") => {
    if (Array.isArray(node)) return node.forEach((n) => visit(n, key));
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    const types = ([] as unknown[]).concat(o["@type"]).map(String);
    const name = clean(o.name, 80);
    if (types.includes("Person") && name)
      add({
        name,
        role: clean(o.jobTitle) || (key === "founder" ? "Founder" : null),
        profileUrl:
          httpsUrl(o.url) ||
          ([] as unknown[])
            .concat(o.sameAs || [])
            .map(httpsUrl)
            .find(Boolean) ||
          null,
        email: ownEmail(o.email, domain),
      });
    for (const k of ["@graph", "founder", "founders", "employee", "member"])
      if (o[k]) visit(o[k], k === "founders" ? "founder" : k);
  };
  for (const [, body] of html.matchAll(
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visit(JSON.parse(body));
    } catch {
      // Broken JSON-LD is common; ignore it.
    }
  }
  for (const [, href] of html.matchAll(/href\s*=\s*["']mailto:([^"'?]+)/gi)) {
    const email = ownEmail(href, domain);
    const box = email && mailboxes.find(([re]) => re.test(email.split("@")[0]));
    if (email && box)
      add({ name: box[1], role: box[2], profileUrl: null, email });
  }
  return found.slice(0, 20);
}

/** One team or about page linked from the homepage, on the same domain. */
export function teamPageUrl(html: string, pageUrl: string, domain: string) {
  for (const [, href, text] of html.matchAll(
    /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi,
  )) {
    if (!/\b(team|about|people|leadership)\b/i.test(`${href} ${text}`))
      continue;
    try {
      const url = new URL(href, pageUrl);
      const host = url.hostname.replace(/^www\./, "");
      if (
        url.protocol === "https:" &&
        (host === domain || host.endsWith("." + domain)) &&
        url.toString() !== pageUrl
      )
        return url.toString();
    } catch {
      // Not a usable link.
    }
  }
  return null;
}

export async function recordContacts(
  companyId: string,
  contacts: FoundContact[],
  sourceUrl: string,
) {
  for (const c of contacts)
    await authDb.companyContact.upsert({
      where: {
        companyId_name_sourceUrl: { companyId, name: c.name, sourceUrl },
      },
      create: {
        companyId,
        ...c,
        emailStatus: c.email ? "published" : null,
        sourceUrl,
      },
      update: {
        ...c,
        emailStatus: c.email ? "published" : null,
        checkedAt: new Date(),
      },
    });
}

const functionWords: Record<string, RegExp> = {
  engineering: /engineer|developer|cto|technology|technical|platform/,
  data: /data|analytics|machine learning|\bml\b|\bai\b/,
  design: /design|creative|brand/,
  product: /product/,
  marketing: /marketing|growth|brand|content/,
  sales: /sales|revenue|business development|partnerships/,
  customer_success: /customer|support|success/,
  operations: /operations|\bcoo\b/,
  finance: /finance|\bcfo\b|accounting/,
  people: /people|\bhr\b|talent/,
};

/** Best person to contact first: someone hiring for the person's function,
 * then recruiting, then everyone else. Founders aren't preferred for the
 * title alone (13.1). */
export function rankContacts<
  T extends { role: string | null; email: string | null },
>(contacts: T[], functions: string[]) {
  const score = (c: T) => {
    const role = (c.role || "").toLowerCase();
    let s = 0;
    if (functions.some((f) => functionWords[f]?.test(role))) s += 3;
    if (/recruit|talent|hiring|people/.test(role)) s += 2;
    if (/head|lead|director|vp|chief|manager/.test(role)) s += 1;
    if (c.email) s += 1;
    return s;
  };
  return [...contacts].sort((a, b) => score(b) - score(a));
}
