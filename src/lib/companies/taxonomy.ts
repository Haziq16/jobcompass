/** Industries a company can be tagged with by rules (S1: no AI). */
export const industries = [
  "ai",
  "climate",
  "commerce",
  "developer_tools",
  "education",
  "fintech",
  "gaming",
  "health",
  "hr",
  "logistics",
  "media",
  "security",
] as const;
export type Industry = (typeof industries)[number];
export const industryLabels: Record<Industry, string> = {
  ai: "AI and machine learning",
  climate: "Climate and energy",
  commerce: "Commerce and retail",
  developer_tools: "Developer tools",
  education: "Education",
  fintech: "Fintech",
  gaming: "Gaming",
  health: "Health",
  hr: "HR and recruiting",
  logistics: "Logistics and mobility",
  media: "Media and content",
  security: "Security",
};
const keywords: Record<Industry, RegExp> = {
  ai: /\b(machine learning|artificial intelligence|\bAI\b|LLMs?|generative|computer vision)\b/i,
  climate:
    /\b(climate|carbon|renewable|solar|battery|batteries|energy transition|emissions)\b/i,
  commerce:
    /\b(e-?commerce|retail|online store|marketplace|merchants?|checkout)\b/i,
  developer_tools:
    /\b(developer tools?|developers|APIs?|SDKs?|devops|open[- ]source|observability|CI\/CD)\b/i,
  education:
    /\b(education|edtech|learning platform|students|teachers|courses)\b/i,
  fintech:
    /\b(fintech|payments?|banking|payroll|lending|insurance|invoic\w+|accounting)\b/i,
  gaming: /\b(games?|gaming)\b/i,
  health:
    /\b(health ?care|healthtech|patients?|clinical|medical|therapy|wellbeing)\b/i,
  hr: /\b(recruit\w+|HR tech|human resources|talent acquisition|workforce)\b/i,
  logistics: /\b(logistics|shipping|freight|supply chain|fleet|mobility)\b/i,
  media: /\b(media|publishing|creators?|video|podcasts?|streaming)\b/i,
  security: /\b(security|cybersecurity|identity|compliance|fraud)\b/i,
};

/** Industries a company description states, with the words that matched. */
export function industriesIn(text: string) {
  const found: { industry: Industry; quote: string }[] = [];
  for (const industry of industries) {
    const m = keywords[industry].exec(text);
    if (m) found.push({ industry, quote: m[0] });
  }
  return found;
}

/** Startup stages people can prefer. Companies rarely state one, so most stay
 * "unknown" under rules-only extraction. */
export const stages = [
  "pre_seed",
  "seed",
  "series_a",
  "series_b",
  "growth",
] as const;
export type Stage = (typeof stages)[number];
export const stageLabels: Record<Stage, string> = {
  pre_seed: "Pre-seed",
  seed: "Seed",
  series_a: "Series A",
  series_b: "Series B",
  growth: "Growth (Series C+)",
};

/** The four opportunity types every startup match is labelled with (12.3). */
export const opportunityKinds = [
  "vacancy_fit",
  "vacancy_partial",
  "hiring_signal",
  "relevant_company",
] as const;
export type OpportunityKind = (typeof opportunityKinds)[number];
export const kindLabels: Record<OpportunityKind, string> = {
  vacancy_fit: "Verified relevant vacancy",
  vacancy_partial: "Verified vacancy, partial fit",
  hiring_signal: "Recent hiring signal",
  relevant_company: "Relevant company, no confirmed opening",
};
