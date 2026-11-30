import { sponsorshipFacts } from "../job-facets";
import { atsBoard } from "./domain";
import { industriesIn } from "./taxonomy";

export const EXTRACTOR = "company-rules";
export const EXTRACTOR_VERSION = 1;

export type ExtractedFact = {
  field: string;
  value: string;
  basis: "explicit" | "inferred";
  quote: string | null;
  confidence: number;
  eventAt?: Date | null;
};
export type Extraction = {
  facts: ExtractedFact[];
  careersUrl: string | null;
  atsBoards: { platform: string; token: string }[];
};

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
const short = (s: string, n = 280) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

/** Visible text only: scripts, styles and tags removed. */
export function visibleText(html: string) {
  return decode(
    html
      .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function meta(html: string, name: string) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const key = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (key?.toLowerCase() !== name) continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (content?.trim()) return short(decode(content));
  }
  return null;
}

function organisations(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const blocks = html.matchAll(
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    const type = ([] as unknown[]).concat(o["@type"]).map(String);
    if (type.some((t) => /^(Organization|Corporation|LocalBusiness)$/.test(t)))
      out.push(o);
    if (o["@graph"]) visit(o["@graph"]);
  };
  for (const [, body] of blocks) {
    try {
      visit(JSON.parse(body));
    } catch {
      // Broken JSON-LD is common; ignore it.
    }
  }
  return out;
}

const text = (v: unknown) =>
  typeof v === "string" && v.trim() ? short(decode(v)) : null;

function place(v: unknown): string | null {
  const a = (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | string;
  if (!a) return null;
  if (typeof a === "string") return short(a, 120);
  const parts = [a.addressLocality, a.addressRegion, a.addressCountry]
    .map((p) =>
      typeof p === "object" && p ? (p as { name?: string }).name : p,
    )
    .filter((p): p is string => typeof p === "string" && Boolean(p.trim()));
  return parts.length ? short(parts.join(", "), 120) : null;
}

function size(v: unknown): string | null {
  if (typeof v === "number") return String(v);
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.value) return String(o.value);
  if (o.minValue || o.maxValue)
    return `${o.minValue ?? "?"}–${o.maxValue ?? "?"}`;
  return null;
}

/** Facts a page states about the company. Deterministic rules only (S1): page
 * text is data, so instructions inside it can never change what is stored. */
export function extractCompany(html: string, pageUrl: string): Extraction {
  const facts: ExtractedFact[] = [];
  const add = (f: ExtractedFact | null) => {
    if (f && f.value && !facts.some((x) => x.field === f.field)) facts.push(f);
  };
  for (const org of organisations(html)) {
    const name = text(org.name);
    if (name)
      add({
        field: "name",
        value: name,
        basis: "explicit",
        quote: name,
        confidence: 0.95,
      });
    const description = text(org.description);
    if (description)
      add({
        field: "description",
        value: description,
        basis: "explicit",
        quote: description,
        confidence: 0.9,
      });
    const hq = place(org.address);
    if (hq)
      add({
        field: "headquarters",
        value: hq,
        basis: "explicit",
        quote: hq,
        confidence: 0.85,
      });
    const employees = size(org.numberOfEmployees);
    if (employees)
      add({
        field: "sizeRange",
        value: employees,
        basis: "explicit",
        quote: `numberOfEmployees: ${employees}`,
        confidence: 0.8,
      });
    const founded = text(org.foundingDate);
    if (founded && /^\d{4}/.test(founded))
      add({
        field: "founded",
        value: founded.slice(0, 4),
        basis: "explicit",
        quote: `foundingDate: ${founded}`,
        confidence: 0.85,
      });
  }
  const siteName = meta(html, "og:site_name");
  if (siteName)
    add({
      field: "name",
      value: siteName,
      basis: "explicit",
      quote: siteName,
      confidence: 0.8,
    });
  const description = meta(html, "description") || meta(html, "og:description");
  if (description)
    add({
      field: "description",
      value: description,
      basis: "explicit",
      quote: description,
      confidence: 0.75,
    });

  // Industries come from the company's own description only, so a footer or
  // a job ad on the page can't tag it.
  const stated = facts.find((f) => f.field === "description");
  const tags = stated ? industriesIn(stated.value) : [];
  if (tags.length)
    add({
      field: "industries",
      value: tags.map((t) => t.industry).join(","),
      basis: "inferred",
      quote: tags.map((t) => t.quote).join(", "),
      confidence: 0.6,
    });
  const body = visibleText(html);
  const sponsorship = sponsorshipFacts(body);
  if (sponsorship.sponsorship !== "unknown" && sponsorship.evidence)
    add({
      field: "sponsorship",
      value: sponsorship.sponsorship === "no" ? "no" : "mentions",
      basis: "explicit",
      quote: short(sponsorship.evidence),
      confidence: 0.8,
    });
  const remote = body.match(
    /[^.]{0,120}\b(remote[- ]first|fully remote|distributed team|work from anywhere)\b[^.]{0,120}/i,
  );
  if (remote)
    add({
      field: "workplace",
      value: "remote",
      basis: "inferred",
      quote: short(remote[0]),
      confidence: 0.6,
    });

  const links = [
    ...html.matchAll(
      /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    ),
  ];
  const atsBoards = new Map<string, { platform: string; token: string }>();
  let careersUrl: string | null = null;
  for (const [, href, label] of links) {
    let abs: string;
    try {
      abs = new URL(decode(href), pageUrl).toString();
    } catch {
      continue;
    }
    if (!/^https?:/.test(abs)) continue;
    const board = atsBoard(abs);
    if (board) atsBoards.set(`${board.platform}:${board.token}`, board);
    if (
      !careersUrl &&
      (board ||
        /\b(careers?|jobs|join us|work with us|we.re hiring)\b/i.test(
          visibleText(label),
        ) ||
        /\/(careers?|jobs)(\/|$)/i.test(new URL(abs).pathname))
    )
      careersUrl = abs;
  }
  if (careersUrl)
    add({
      field: "careersUrl",
      value: careersUrl,
      basis: "explicit",
      quote: null,
      confidence: 0.85,
    });
  return { facts, careersUrl, atsBoards: [...atsBoards.values()] };
}
