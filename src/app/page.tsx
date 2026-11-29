import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authorize } from "@/lib/authorization";
import { sessionOutcome } from "@/lib/session-outcome";
import NoAccess from "@/components/NoAccess";
import FrontPage from "@/components/front/FrontPage";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "JobCompass — Find work worth your time",
  description:
    "Search roles straight from employers' own job boards, see why a job fits, and track what you send. You always press Submit yourself.",
  openGraph: {
    title: "JobCompass — Find work worth your time",
    description:
      "Search roles straight from employers' own job boards, see why a job fits, and track what you send.",
    type: "website",
  },
};
export default async function Page() {
  const hosted = process.env.APP_ACCESS === "hosted";
  let outcome: "ok" | "signed_out" | "forbidden" = "ok";
  try {
    await authorize(await headers(), "GET");
  } catch (error) {
    outcome = sessionOutcome(error);
  }
  // Signed-out visitors to the hosted site see the front page; everyone else
  // goes straight to Discover (local mode never has a signed-out state).
  if (outcome === "signed_out")
    return <FrontPage publicSignup={process.env.PUBLIC_SIGNUP === "true"} />;
  if (outcome === "forbidden") return <NoAccess hosted={hosted} />;
  redirect("/discover");
}
