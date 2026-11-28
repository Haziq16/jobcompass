import { Suspense } from "react";
import ProfileStudio from "@/components/workspace/ProfileEditor";
export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading profile…</p>}>
      <ProfileStudio />
    </Suspense>
  );
}
