import { redirect } from "next/navigation";
import SignIn from "@/components/AuthForm";
import { safeNextPath } from "@/lib/safe-next";
export const dynamic = "force-dynamic";
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.APP_ACCESS !== "hosted") redirect("/");
  const { next } = await searchParams;
  return (
    <SignIn
      publicSignup={process.env.PUBLIC_SIGNUP === "true"}
      next={safeNextPath(next)}
    />
  );
}
