// Curated related job titles (Phase 4.5). When a search is exactly one of
// these titles, the others are searched too and shown as removable
// "Also searching" chips, so a search never widens silently. Covers many
// professions, not only tech. Bump the version when the list changes.
export const TITLE_SYNONYMS_VERSION = 1;

export const titleGroups: string[][] = [
  ["software engineer", "software developer", "programmer"],
  [
    "frontend developer",
    "front end engineer",
    "frontend engineer",
    "ui developer",
  ],
  ["backend developer", "backend engineer", "back end engineer"],
  ["full stack developer", "full stack engineer", "fullstack engineer"],
  ["devops engineer", "site reliability engineer", "platform engineer"],
  ["qa engineer", "test engineer", "quality assurance engineer"],
  [
    "data analyst",
    "reporting analyst",
    "bi analyst",
    "business intelligence analyst",
  ],
  ["data scientist", "machine learning scientist", "applied scientist"],
  ["machine learning engineer", "ml engineer", "ai engineer"],
  ["product manager", "product owner"],
  ["project manager", "project coordinator", "programme manager"],
  ["ux designer", "product designer", "user experience designer"],
  ["graphic designer", "visual designer"],
  ["copywriter", "content writer"],
  ["marketing manager", "marketing lead", "growth marketer"],
  ["account executive", "sales executive"],
  [
    "sales development representative",
    "business development representative",
    "sdr",
    "bdr",
  ],
  ["customer success manager", "client success manager"],
  [
    "customer service representative",
    "customer support agent",
    "customer care advisor",
  ],
  ["recruiter", "talent acquisition specialist", "talent partner"],
  ["hr manager", "people manager", "hr business partner"],
  ["accountant", "financial accountant", "staff accountant"],
  ["financial analyst", "fp&a analyst", "finance analyst"],
  ["nurse", "registered nurse", "staff nurse"],
  ["care assistant", "healthcare assistant", "support worker", "caregiver"],
  ["teacher", "educator", "instructor"],
  ["chef", "cook", "line cook", "sous chef"],
  ["warehouse operative", "warehouse associate", "picker packer"],
  ["delivery driver", "courier", "van driver"],
  ["electrician", "electrical technician"],
  ["receptionist", "front desk agent", "front of house"],
  ["administrative assistant", "office administrator", "administrator"],
  ["executive assistant", "personal assistant"],
  ["lawyer", "solicitor", "attorney", "counsel"],
  ["paralegal", "legal assistant"],
  ["retail assistant", "sales assistant", "cashier"],
];

const index = new Map<string, string[]>();
for (const group of titleGroups)
  for (const title of group)
    index.set(
      title,
      group.filter((t) => t !== title),
    );

/** Related titles for a search, minus any the person removed. */
export function relatedTitles(query: string, removed: string[] = []) {
  const key = query.trim().toLowerCase().replace(/\s+/g, " ");
  const skip = new Set(removed.map((r) => r.trim().toLowerCase()));
  return (index.get(key) || []).filter((t) => !skip.has(t));
}
