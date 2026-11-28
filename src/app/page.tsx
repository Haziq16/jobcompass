import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authorize } from "@/lib/authorization";
import { sessionOutcome } from "@/lib/session-outcome";
import NoAccess from "@/components/NoAccess";
export const dynamic = "force-dynamic";
export default async function Page() {
  const hosted = process.env.APP_ACCESS === "hosted";
  let outcome: "ok" | "signed_out" | "forbidden" = "ok";
  try {
    await authorize(await headers(), "GET");
  } catch (error) {
    outcome = sessionOutcome(error);
  }
  if (outcome === "signed_out") redirect("/sign-in");
  if (outcome === "forbidden") return <NoAccess hosted={hosted} />;
  redirect("/discover");
}
