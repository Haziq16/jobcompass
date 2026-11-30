import { z } from "../zod";
import { db } from "../db";
import { AppError } from "../contracts";
import { workspaceId } from "../workspace-context";
import { recommendationProfile } from "../job-recommendations";
import { industries, stages } from "./taxonomy";

const link = z
  .string()
  .trim()
  .max(300)
  .refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v), "Use an https:// link");
const list = <T extends readonly [string, ...string[]]>(values: T) =>
  z.array(z.enum(values)).max(values.length).default([]);

/** What startup discovery needs beyond Profile and job preferences (12.1).
 * Nothing here is required before results are shown. */
export const startupProfileSchema = z
  .object({
    github: link.default(""),
    linkedin: link.default(""),
    portfolio: link.default(""),
    industries: list(industries),
    excludedIndustries: list(industries),
    stages: list(stages),
    languages: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    timezoneWindow: z.number().int().min(0).max(12).nullable().default(null),
  })
  .strict();
export type StartupProfile = z.infer<typeof startupProfileSchema>;

/** Links found in the CV are only suggestions until the person saves them. */
export function linkSuggestions(cv: string) {
  const find = (pattern: RegExp) => {
    const m = cv.match(pattern);
    return m
      ? `https://${m[0].replace(/^https?:\/\//i, "").replace(/[).,;]+$/, "")}`
      : "";
  };
  return {
    github: find(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9-]{1,39}/i),
    linkedin: find(
      /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_-]{2,100}/i,
    ),
  };
}

export async function startupProfile() {
  const [saved, profile, cv] = await Promise.all([
    db.startupProfile.findUnique({ where: { workspaceId: workspaceId() } }),
    recommendationProfile(),
    db.profile.findUnique({ where: { id: "owner" }, select: { cvText: true } }),
  ]);
  return {
    values: startupProfileSchema.parse(saved?.values || {}),
    revision: saved?.revision || 0,
    suggested: linkSuggestions(cv?.cvText || ""),
    base: {
      titles: profile.titles,
      skills: profile.skills.map((s) => s.term),
      locations: profile.locations,
      arrangement: profile.arrangement,
      hasCv: profile.hasCv,
    },
  };
}

export async function saveStartupProfile(
  input: unknown,
  expectedRevision: number,
) {
  const values = startupProfileSchema.parse(input);
  const id = workspaceId();
  const current = await db.startupProfile.findUnique({
    where: { workspaceId: id },
  });
  if ((current?.revision || 0) !== expectedRevision)
    throw new AppError("revision_conflict", 409);
  const saved = current
    ? await db.startupProfile.updateMany({
        where: { workspaceId: id, revision: expectedRevision },
        data: { values, revision: { increment: 1 } },
      })
    : await db.startupProfile
        .create({ data: { workspaceId: id, values } })
        .then(() => ({ count: 1 }))
        .catch((e) => {
          if (e?.code === "P2002") return { count: 0 };
          throw e;
        });
  if (!saved.count) throw new AppError("revision_conflict", 409);
  return { values, revision: expectedRevision + 1 };
}
