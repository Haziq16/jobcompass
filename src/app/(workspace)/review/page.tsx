import { redirect } from "next/navigation";
export default function Page() {
  redirect("/my-jobs?tab=applications");
}
