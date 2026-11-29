import localFont from "next/font/local";
import FrontMotion from "./FrontMotion";
import { frontPageMarkup } from "./front-page-markup";
import "@/app/front-page.css";

// Inter only for this page; the signed-in app keeps its own fonts (DESIGN.md).
const inter = localFont({
  src: "../../app/fonts/inter-front.woff2",
  variable: "--front-font",
  display: "swap",
});

/** Public front page for signed-out visitors (Phase 10). */
export default function FrontPage({ publicSignup }: { publicSignup: boolean }) {
  const markup = publicSignup
    ? frontPageMarkup
    : frontPageMarkup.replace(
        /<a class="acct" href="\/sign-up">Create account<\/a>/,
        "",
      );
  return (
    <>
      <div
        className={`front-page ${inter.variable}`}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      <FrontMotion />
    </>
  );
}
