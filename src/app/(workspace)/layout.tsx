import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authorize } from "@/lib/authorization";
import { sessionOutcome } from "@/lib/session-outcome";
import Shell from "@/components/workspace/Shell";
import NoAccess from "@/components/NoAccess";
import { canUsePersonalAi } from "@/lib/ai-access";
import { PersonalAiContext } from "@/components/workspace/PersonalAiContext";
import { canUseMatches } from "@/lib/match-access";
import { MatchAccess, StartupAccess } from "@/components/workspace/MatchAccess";
import { canUseStartups } from "@/lib/startup-access";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hosted = process.env.APP_ACCESS === "hosted";
  let session: Awaited<ReturnType<typeof authorize>>;
  let outcome: "ok" | "signed_out" | "forbidden" = "ok";
  try {
    session = await authorize(await headers(), "GET");
  } catch (error) {
    outcome = sessionOutcome(error);
  }
  if (outcome === "signed_out") redirect("/sign-in");
  if (outcome === "forbidden") return <NoAccess hosted={hosted} />;
  return (
    <PersonalAiContext enabled={canUsePersonalAi(session?.user)}>
      <MatchAccess enabled={canUseMatches(session?.user)}>
        <StartupAccess enabled={canUseStartups(session?.user)}>
          <Shell hosted={hosted} name={session?.user.name}>
            {children}
          </Shell>
        </StartupAccess>
      </MatchAccess>
    </PersonalAiContext>
  );
}
