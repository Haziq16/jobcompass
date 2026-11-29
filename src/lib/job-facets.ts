// Deterministic facts worked out from a public listing. No AI: the shared
// catalogue never spends a model call. Anything the text does not state stays
// "unknown" or null, and every rule is covered by tests/job-facets.test.ts.

/** Bump when a rule changes; refresh and the backfill recompute older rows. */
export const FACETS_VERSION = 1;

export const experienceLevels = [
  "intern",
  "graduate",
  "entry",
  "mid",
  "senior",
  "lead",
  "unknown",
] as const;
export type ExperienceLevel = (typeof experienceLevels)[number];
export const workplaces = ["remote", "hybrid", "onsite", "unknown"] as const;
export type Workplace = (typeof workplaces)[number];
export const sponsorshipValues = ["mentions", "no", "unknown"] as const;
export type Sponsorship = (typeof sponsorshipValues)[number];
export const salaryPeriods = ["year", "month", "week", "day", "hour"] as const;
export type SalaryPeriod = (typeof salaryPeriods)[number];
export const jobFunctions = [
  "engineering",
  "data",
  "design",
  "product",
  "marketing",
  "sales",
  "customer_success",
  "operations",
  "finance",
  "people",
  "project_management",
  "legal",
  "healthcare",
  "education",
  "hospitality",
  "trades",
  "other",
] as const;
export type JobFunction = (typeof jobFunctions)[number];
export const educationLevels = [
  "none",
  "high_school",
  "bachelor",
  "master",
  "doctorate",
] as const;
export type Education = (typeof educationLevels)[number];

export type JobFacets = {
  experienceLevel: ExperienceLevel;
  yearsMin: number | null;
  yearsMax: number | null;
  workplace: Workplace;
  remoteRegion: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: SalaryPeriod | null;
  sponsorship: Sponsorship;
  sponsorshipEvidence: string | null;
  languages: string[];
  education: Education | null;
  jobFunction: JobFunction | null;
};

export type FacetInput = {
  title: string;
  description?: string | null;
  department?: string | null;
  location?: string | null;
  remote?: boolean | null;
  salaryText?: string | null;
  employmentType?: string | null;
};

const DESCRIPTION_CHARS = 20_000;

function clean(text: string) {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&mdash;|&ndash;|&#821[12];/gi, "-")
    .replace(/&rsquo;|&lsquo;|&#821[67];|&#39;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/* ---------------------------- Experience level --------------------------- */

const words = (text: string, list: string[]) =>
  new RegExp(`(^|[^a-z])(${list.join("|")})($|[^a-z])`, "i").test(text);

/** Level from the title first (it is the employer's own label), then years. */
export function experienceFromTitle(title: string): ExperienceLevel {
  const t = title.toLowerCase();
  if (
    words(t, [
      "intern",
      "internship",
      "werkstudent",
      "working student",
      "co-op",
      "stagiaire",
      "praktikant(in)?",
    ])
  )
    return "intern";
  if (
    words(t, [
      "graduate",
      "new grad",
      "trainee",
      "apprentice",
      "apprenticeship",
    ])
  )
    return "graduate";
  if (words(t, ["early career", "entry level", "entry-level"])) return "entry";
  // "Staff Nurse" and "Staff Accountant" are not staff-level roles; a shift
  // lead or lead-generation role is not leadership.
  if (
    words(t, [
      "head of",
      "director",
      "vp",
      "vice president",
      "chief",
      "principal",
      "staff(?! (?:nurse|accountant|pharmacist|writer assistant))",
      "(?<!shift )lead(?! generation)",
      "team lead",
      "tech lead",
    ])
  )
    return "lead";
  if (words(t, ["senior", "sr\\.?", "snr"])) return "senior";
  if (
    words(t, [
      "junior",
      "jr\\.?",
      "associate(?! (?:manager|director|principal|partner|general counsel))",
    ])
  )
    return "entry";
  if (
    words(t, [
      "mid(?![- ](?:market|size|sized))",
      "mid-level",
      "intermediate",
      "ii",
      "iii",
    ])
  )
    return "mid";
  // A trailing "I" ("Specialist I", "Tech I") is the first grade of a ladder.
  if (/\bI\s*(?:$|[,(\-–|])/.test(title)) return "entry";
  return "unknown";
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

/** "3+ years", "3-5 years", "at least five years", "minimum of 2 years". */
export function yearsOfExperience(text: string): {
  min: number | null;
  max: number | null;
} {
  const number = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)";
  const toNumber = (value: string) =>
    /^\d+$/.test(value) ? Number(value) : NUMBER_WORDS[value.toLowerCase()];
  const range = new RegExp(
    `${number}\\s*(?:-|to|–)\\s*${number}\\+?\\s*(?:years?|yrs?)`,
    "i",
  ).exec(text);
  if (range) {
    const min = toNumber(range[1]);
    const max = toNumber(range[2]);
    if (min <= max && max <= 40) return { min, max };
  }
  const single =
    new RegExp(
      `(?:at least|minimum(?: of)?|min\\.?|over|more than)?\\s*${number}\\s*\\+?\\s*(?:years?|yrs?)(?:'|’)?\\s*(?:of\\s+)?(?:[a-z-]+\\s+){0,4}?(?:experience|exp\\b)`,
      "i",
    ).exec(text) ||
    // "5+ years in operations", "1+ year in a customer-facing role".
    new RegExp(
      `${number}\\s*\\+\\s*(?:years?|yrs?)\\s+(?:of|in|as|leading|working|managing|building)\\b`,
      "i",
    ).exec(text);
  if (single) {
    const min = toNumber(single[1]);
    if (min <= 40) return { min, max: null };
  }
  return { min: null, max: null };
}

function levelFromYears(min: number | null): ExperienceLevel {
  if (min === null) return "unknown";
  if (min <= 1) return "entry";
  if (min <= 4) return "mid";
  if (min <= 9) return "senior";
  return "lead";
}

/* -------------------------------- Workplace ------------------------------- */

export function workplaceFacts(
  input: Pick<FacetInput, "title" | "location" | "remote" | "description">,
): { workplace: Workplace; remoteRegion: string | null } {
  const head = `${input.title} ${input.location || ""}`;
  const body = input.description || "";
  const hybrid = /\bhybrid\b/i;
  // In a description, "hybrid" must describe work ("hybrid schedule", "hybrid
  // (4+1)"), not "a hybrid of customer and product thinking".
  const hybridWork =
    /\bhybrid\s*(?:\(|work|working|role|position|schedule|model|policy|approach|environment|set-?up|arrangement|basis|employees|team|office)|\bwork(?:ing)? (?:in )?a hybrid\b|\b(?:is|be|are) hybrid\b|\bsome time in (?:the )?office and some(?: time)? remote|flexibility to work from home|\bwork where you work best\b/i;
  const onsite =
    /\b(on-?site (?:role|position|job|work)|onsite role|fully on-?site|in[- ]office (?:role|position|5 days)|office[- ]based|#LI-Onsite|work (?:fully )?in person|in-person role)\b/i;
  const onsiteHead = /\b(on-?site|in[- ]office|office[- ]based)\b/i;
  const remoteHead =
    /\b(fully remote|remote[- ]first|100% remote|work from anywhere|remote|home[- ]based)\b/i;
  const remoteBody =
    /\b(fully remote|remote[- ]first|100% remote|work from anywhere|home[- ]based role|this role is remote|#LI-Remote)\b/i;
  let workplace: Workplace = "unknown";
  if (hybrid.test(head)) workplace = "hybrid";
  else if (remoteHead.test(head)) workplace = "remote";
  else if (onsiteHead.test(head)) workplace = "onsite";
  else if (/#LI-Onsite/i.test(body)) workplace = "onsite";
  else if (hybridWork.test(body)) workplace = "hybrid";
  else if (remoteBody.test(body)) workplace = "remote";
  else if (onsite.test(body)) workplace = "onsite";
  // The feed's remote flag is a last resort: some boards set it for every role.
  else if (input.remote === true) workplace = "remote";
  let remoteRegion: string | null = null;
  if (workplace === "remote") {
    const scope =
      /(?:remote|home[- ]based)\s*(?:\(|-|–|,|:)?\s*((?:us|usa|united states|uk|united kingdom|eu|europe|emea|apac|latam|americas|north america|canada|germany|india|australia|global|worldwide|anywhere)\b(?:\s*(?:only|based))?)\)?/i.exec(
        head,
      ) ||
      /\b(?:remote|work from anywhere)\b[^.]{0,40}?\b(us|usa|united states|uk|eu|europe|emea|apac|latam|americas|north america|canada)\s+only\b/i.exec(
        body,
      );
    if (scope) remoteRegion = normaliseRegion(scope[1]);
  }
  return { workplace, remoteRegion };
}

function normaliseRegion(value: string) {
  const v = value
    .toLowerCase()
    .replace(/\s*(only|based)$/, "")
    .trim();
  const names: Record<string, string> = {
    us: "United States",
    usa: "United States",
    "united states": "United States",
    uk: "United Kingdom",
    "united kingdom": "United Kingdom",
    eu: "Europe",
    europe: "Europe",
    emea: "EMEA",
    apac: "APAC",
    latam: "Latin America",
    americas: "Americas",
    "north america": "North America",
    canada: "Canada",
    germany: "Germany",
    india: "India",
    australia: "Australia",
    global: "Worldwide",
    worldwide: "Worldwide",
    anywhere: "Worldwide",
  };
  return names[v] || null;
}

/* --------------------------------- Salary --------------------------------- */

const ISO_CODES =
  /\b(USD|GBP|EUR|CAD|AUD|SGD|INR|CHF|SEK|NOK|DKK|PLN|JPY|CNY|NZD)\b/;
const PREFIXED: [string, string][] = [
  ["CA$", "CAD"],
  ["C$", "CAD"],
  ["A$", "AUD"],
  ["NZ$", "NZD"],
  ["S$", "SGD"],
  ["US$", "USD"],
];
const SYMBOLS: [RegExp, string][] = [
  [/\$/, "USD"],
  [/£/, "GBP"],
  [/€/, "EUR"],
  [/₹/, "INR"],
  [/zł/i, "PLN"],
  [/¥/, "JPY"],
];

/** A written ISO code ("$69,000 CAD") wins over a symbol, then "CA$" over "$". */
function currencyOf(text: string): string | null {
  const iso = ISO_CODES.exec(text);
  if (iso) return iso[1];
  for (const [prefix, code] of PREFIXED) if (text.includes(prefix)) return code;
  for (const [pattern, code] of SYMBOLS) if (pattern.test(text)) return code;
  return null;
}

function periodOf(text: string): SalaryPeriod | null {
  if (/\b(per|an|a|\/)\s*(hour|hr)\b|hourly|\/h\b|\d\s*\/?\s*hr\b/i.test(text))
    return "hour";
  if (/\b(per|a|\/)\s*day\b|daily rate|day rate/i.test(text)) return "day";
  if (/\b(per|a|\/)\s*week\b|weekly/i.test(text)) return "week";
  if (/\b(per|a|\/)\s*(month|mo)\b|monthly/i.test(text)) return "month";
  if (
    /\b(per|a|\/)\s*(year|annum|yr)\b|annual|annually|\bp\.?a\.?\b|yearly|\d\s*\/?\s*yr\b|\bote\b/i.test(
      text,
    )
  )
    return "year";
  return null;
}

// "150,000", "61.000" (European), "1 200 000", or a plain "24.75".
const NUMBER =
  "(\\d{1,3}(?:[,.\\s']\\d{3})+(?:\\.\\d{2})?(?!\\d)|\\d+(?:\\.\\d+)?)\\s*(k)?";
const UNIT = "(?:\\s*\\/?\\s*(?:yr|year|yearly|hr|hour|annually)s?\\b)?";
const CURRENCY_MARK = "(?:US\\$|CA\\$|NZ\\$|[A-Z]{1,2}\\$|[$£€₹¥]|zł|[A-Z]{3})";

function amount(raw: string, k: string | undefined) {
  const grouped = /^(\d{1,3}(?:[,.\s']\d{3})+)(?:\.(\d{2}))?$/.exec(raw);
  const value = grouped
    ? Number(
        grouped[1].replace(/[,.\s']/g, "") +
          (grouped[2] ? `.${grouped[2]}` : ""),
      )
    : Number(raw);
  if (!Number.isFinite(value)) return null;
  return k && /k/i.test(k) ? value * 1000 : value;
}

/**
 * Parses "£40,000 - £50,000 per year", "$120k–$150k", "€25/hour". Without a
 * currency the salary stays unknown: a number alone could be anything.
 */
export function parseSalary(text: string | null | undefined): {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: SalaryPeriod | null;
} {
  const none = { min: null, max: null, currency: null, period: null };
  if (!text) return none;
  const t = clean(text);
  const currency = currencyOf(t);
  if (!currency) return none;
  const range =
    new RegExp(
      `${NUMBER}${UNIT}\\s*(?:[A-Z]{3})?\\s*(?:-|–|to)\\s*${CURRENCY_MARK}?\\s*${NUMBER}`,
      "i",
    ).exec(t) ||
    // "$105,400 $155,000 USD": two amounts that both carry a currency mark.
    new RegExp(
      `${NUMBER}${UNIT}\\s+(?:US\\$|CA\\$|[$£€₹¥])\\s?${NUMBER}`,
      "i",
    ).exec(t);
  let min: number | null = null;
  let max: number | null = null;
  if (range) {
    min = amount(range[1], range[2] || range[4]);
    max = amount(range[3], range[4]);
  } else {
    const single = new RegExp(NUMBER, "i").exec(t);
    if (single) min = amount(single[1], single[2]);
  }
  if (min === null || min <= 0) return none;
  if (max !== null && max < min) [min, max] = [max, min];
  let period = periodOf(t);
  // No stated period: a five-figure amount is annual pay; a small amount in a
  // pay range is an hourly rate. Anything in between stays unknown.
  if (!period)
    period =
      min >= 10_000
        ? "year"
        : min >= 7 && min < 200 && max !== null
          ? "hour"
          : null;
  if (!period) return none;
  return {
    min: Math.round(min * 100) / 100,
    max: max === null ? null : Math.round(max * 100) / 100,
    currency,
    period,
  };
}

const PAY_WORDS =
  /\b(salary|pay(?: range| rate)?|compensation|base range|wage|earnings|hourly rate|OTE)\b/gi;
const MONEY =
  /(?:US\$|CA\$|NZ\$|A\$|S\$|[$£€₹¥]|zł|\b(?:USD|GBP|EUR|CAD|AUD|SGD|INR|PLN|CHF|SEK|NOK|DKK)\b)\s?\d/i;

/** Pay-transparency lines inside a description, when the feed has no salary. */
export function salaryFromDescription(description: string) {
  for (const keyword of description.matchAll(PAY_WORDS)) {
    const window = description.slice(keyword.index, keyword.index + 400);
    const money = MONEY.exec(window);
    if (!money) continue;
    if (
      /budget|stipend|reimburs|revenue|funding|valuation|spend|credit/i.test(
        window.slice(0, money.index),
      )
    )
      continue;
    const parsed = parseSalary(
      window.slice(Math.max(0, money.index - 4), money.index + 90),
    );
    if (parsed.min !== null) return parsed;
  }
  return parseSalary(null);
}

/* ------------------------------- Sponsorship ------------------------------ */

const NEGATIVE_SPONSORSHIP = [
  /\b(?:not|unable to|cannot|can ?not|can't|won't|will not|do not|don't|does not|doesn't|are not able to|is not able to)\s+(?:currently\s+)?sponsor\b/i,
  /\b(?:not|unable to|cannot|can ?not|can't|won't|will not|do not|don't|does not|doesn't|are unable to|is unable to|no longer)\s+(?:currently\s+)?(?:able to\s+)?(?:offer|provide|support|sponsor|consider)\w*\s+(?:any\s+)?(?:visa|work permit|work authori[sz]ation|immigration|employment)?\s*(?:sponsorship|sponsor)/i,
  /\bno\s+(?:visa\s+|work permit\s+|immigration\s+)?sponsorship\b/i,
  /\bnot eligible for\b[^.]{0,40}\bsponsorship\b/i,
  /\bsponsorship\s+(?:is\s+)?(?:not\s+(?:available|offered|provided|possible)|unavailable)\b/i,
  /\b(?:without|not requiring|not require|no need for)\s+(?:current or future\s+|now or in the future\s+)?(?:visa\s+)?sponsorship\b/i,
  /\bmust (?:already )?(?:have|hold|possess) (?:the )?(?:right|authori[sz]ation|eligibility) to work\b[^.]{0,80}\bwithout\b[^.]{0,30}\bsponsorship\b/i,
];
const POSITIVE_SPONSORSHIP = [
  /\b(?:visa|work permit|immigration)\s+sponsorship\s+(?:is\s+)?(?:available|offered|provided|possible)\b/i,
  /\b(?:we|will|can|are able to|happy to|able to)\s+(?:offer|provide|support|sponsor)\w*\s+(?:visa|work permit|relocation and visa|immigration)/i,
  /\bsponsorship\s+(?:is\s+)?available\b/i,
  /\bvisa sponsorship\b(?![^.]{0,40}\b(?:not|unable|no)\b)/i,
];

/** Sponsorship as written: negations win, and the matched phrase is kept. */
export function sponsorshipFacts(text: string): {
  sponsorship: Sponsorship;
  evidence: string | null;
} {
  const t = clean(text);
  for (const pattern of NEGATIVE_SPONSORSHIP) {
    const m = pattern.exec(t);
    if (m) return { sponsorship: "no", evidence: sentence(t, m.index) };
  }
  for (const pattern of POSITIVE_SPONSORSHIP) {
    const m = pattern.exec(t);
    if (m) return { sponsorship: "mentions", evidence: sentence(t, m.index) };
  }
  return { sponsorship: "unknown", evidence: null };
}

function sentence(text: string, index: number) {
  const dot = text.lastIndexOf(". ", index);
  const start = Math.max(dot >= 0 ? dot + 2 : 0, index - 160, 0);
  const stop = text.indexOf(". ", index);
  const end = stop < 0 ? Math.min(text.length, index + 200) : stop + 1;
  return text.slice(start, Math.min(end, start + 280)).trim();
}

/* ------------------------- Languages and education ------------------------ */

const LANGUAGES = [
  "English",
  "German",
  "French",
  "Spanish",
  "Italian",
  "Dutch",
  "Portuguese",
  "Polish",
  "Swedish",
  "Danish",
  "Norwegian",
  "Finnish",
  "Japanese",
  "Mandarin",
  "Cantonese",
  "Korean",
  "Arabic",
  "Hindi",
  "Turkish",
  "Russian",
  "Hebrew",
  "Czech",
  "Greek",
];

/** Languages the listing asks for: "fluent German", "French is required". */
export function requiredLanguages(text: string) {
  const t = clean(text);
  const found = new Set<string>();
  for (const language of LANGUAGES) {
    const name = language === "Mandarin" ? "(?:Mandarin|Chinese)" : language;
    const asked = new RegExp(
      `\\b(?:fluen(?:t|cy)|proficien(?:t|cy)|native|business[- ]level|professional|excellent|strong|written and (?:spoken|verbal))\\b[^.]{0,30}?\\b${name}\\b|\\b${name}\\b[^.]{0,25}?\\b(?:is|are)?\\s*(?:required|essential|mandatory|a must|fluency|proficiency|speaker|speaking|native|skills required)\\b|\\b(?:speak|speaks|speaking)\\s+${name}\\b`,
      "i",
    );
    // A product name ("Duolingo English Test") is not a language requirement.
    if (
      asked.test(
        t.replace(
          /\b(?:English|German|French|Spanish) (?:Test|proficiency test(?:ing)?)\b/gi,
          "",
        ),
      )
    )
      found.add(language);
  }
  return [...found].sort();
}

/** The lowest degree the listing requires; "or equivalent experience" counts as none. */
export function requiredEducation(text: string): Education | null {
  const t = clean(text);
  if (
    /\bno degree (?:is )?required\b|degree (?:is )?not required|or equivalent (?:practical |work |professional )?experience/i.test(
      t,
    )
  )
    return "none";
  if (
    /\b(ph\.?d|doctorate|doctoral)\b/i.test(t) &&
    /\b(required|must|essential)\b/i.test(t)
  )
    if (
      /\b(ph\.?d|doctorate)\b[^.]{0,40}\b(required|must|essential)\b|\b(required|must)\b[^.]{0,40}\b(ph\.?d|doctorate)\b/i.test(
        t,
      )
    )
      return "doctorate";
  if (
    /\b(master'?s|msc|m\.s\.|mba)\b[^.]{0,40}\b(required|must|essential)\b|\b(required|must (?:have|hold))\b[^.]{0,40}\b(master'?s|msc|mba)\b/i.test(
      t,
    )
  )
    return "master";
  if (
    /\b(bachelor'?s|bsc|b\.s\.|ba|undergraduate|university) (?:degree|qualification)\b|\bdegree in\b/i.test(
      t,
    )
  )
    return "bachelor";
  if (/\b(high school|secondary school|ged|gcse|a-levels?)\b/i.test(t))
    return "high_school";
  return null;
}

/* ------------------------------ Job function ------------------------------ */

const FUNCTION_RULES: [JobFunction, RegExp][] = [
  ["trades", /\b(?:maintenance (?:engineer|tech\w*)|technician)|techniker/i],
  [
    "sales",
    /\b(sales engineer|solutions? (?:engineer|consultant|architect)|pre-?sales|forward deployed architect)/i,
  ],
  [
    "data",
    /\b(data (?:scien\w*|analy\w*|engineer\w*)|machine learning|ml engineer|analytics|business intelligence|bi analyst|statistic\w*|research scientist|applied scientist|researcher|insights|measurement)/i,
  ],
  [
    "engineering",
    /\b(engineer\w*|developer|software|devops|sre|programmer|frontend|front-end|backend|back-end|full[- ]stack|mobile|ios|android|qa|test automation|infrastructure|security|architect)\b/i,
  ],
  [
    "design",
    /\b(design(?:er)?|ux|ui|user research|illustrat\w*|art director|creative)\b/i,
  ],
  [
    "product",
    /\b(product (?:manager|owner|lead|director|management)|head of product)\b/i,
  ],
  [
    "project_management",
    /\b(project (?:manager|coordinator|lead)|programme manager|program manager|scrum master|delivery manager|pmo)\b/i,
  ],
  [
    "marketing",
    /\b(marketing|growth|seo|content|brand|communications|social media|pr manager|copywriter|demand gen\w*|campaign|affiliates?|advocate)\b/i,
  ],
  [
    "sales",
    /\b(sales|account executive|business development|bdr|sdr|account manager|partnerships?|partner manager|market manager|alliances?)\b/i,
  ],
  [
    "customer_success",
    /\b(customer (?:success|support|service|experience)|support (?:specialist|engineer\w*|agent)|client services|onboarding specialist|professional services|deployment strategist|adoption)\b/i,
  ],
  [
    "finance",
    /\b(finance|financial|accountant|accounting|accounts (?:payable|receivable)|controller|payroll|tax|treasury|fp&a|bookkeep\w*|audit\w*)\b/i,
  ],
  [
    "people",
    /\b(people|hr|human resources|recruit\w*|talent|learning and development|l&d)\b/i,
  ],
  [
    "legal",
    /\b(legal|counsel|lawyer|paralegal|compliance|attorney|privacy|kyc|kyb|aml)\b/i,
  ],
  [
    "healthcare",
    /\b(nurse|nursing|physician|doctor|clinical|therapist|pharmac\w*|medical|healthcare|dental|care assistant|caregiver)\b/i,
  ],
  [
    "education",
    /\b(teacher|tutor|lecturer|instructor|teaching|educator|professor)\b/i,
  ],
  [
    "hospitality",
    /\b(chef|cook|barista|waiter|waitress|bartender|hospitality|housekeep\w*|front desk|receptionist)\b/i,
  ],
  [
    "trades",
    /\b(electrician|plumber|technician|techniker\w*|\w*techniker|mechanic|carpenter|welder|driver|warehouse|forklift|machinist|installer|maintenance)\b/i,
  ],
  [
    "operations",
    /\b(operations|logistics|supply chain|procurement|purchasing|sourcing|category manager|production|manufacturing|quality|fsqa|shift lead|office manager|administrat\w*|executive assistant|facilities)\b/i,
  ],
];

/** One normalised function from the department, then the title. */
export function jobFunction(
  title: string,
  department?: string | null,
): JobFunction | null {
  for (const text of [title, department || ""]) {
    if (!text.trim()) continue;
    for (const [name, pattern] of FUNCTION_RULES)
      if (pattern.test(text)) return name;
  }
  return title.trim() ? "other" : null;
}

/* --------------------------------- Combined -------------------------------- */

export function extractFacets(input: FacetInput): JobFacets {
  const description = clean(input.description || "").slice(
    0,
    DESCRIPTION_CHARS,
  );
  const years = yearsOfExperience(description);
  const fromTitle = experienceFromTitle(input.title);
  const experienceLevel =
    fromTitle !== "unknown" ? fromTitle : levelFromYears(years.min);
  const { workplace, remoteRegion } = workplaceFacts({ ...input, description });
  let salary = parseSalary(input.salaryText);
  if (salary.min === null && description)
    salary = salaryFromDescription(description);
  const visa = sponsorshipFacts(description);
  return {
    experienceLevel,
    yearsMin: years.min,
    yearsMax: years.max,
    workplace,
    remoteRegion,
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency,
    salaryPeriod: salary.period,
    sponsorship: visa.sponsorship,
    sponsorshipEvidence: visa.evidence,
    languages: requiredLanguages(description),
    education: requiredEducation(description),
    jobFunction: jobFunction(input.title, input.department),
  };
}

/** Column values stored on CatalogJob; "unknown" is stored as null. */
export function facetColumns(input: FacetInput) {
  const f = extractFacets(input);
  const known = <T extends string>(value: T) =>
    value === "unknown" ? null : value;
  return {
    experienceLevel: known(f.experienceLevel),
    yearsMin: f.yearsMin,
    yearsMax: f.yearsMax,
    workplace: known(f.workplace),
    remoteRegion: f.remoteRegion,
    salaryMin: f.salaryMin,
    salaryMax: f.salaryMax,
    salaryCurrency: f.salaryCurrency,
    salaryPeriod: f.salaryPeriod,
    sponsorship: known(f.sponsorship),
    sponsorshipEvidence: f.sponsorshipEvidence,
    languages: f.languages,
    education: f.education,
    jobFunction: f.jobFunction,
    facetsVersion: FACETS_VERSION,
  };
}
