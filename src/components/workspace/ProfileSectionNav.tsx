"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMatchAccess } from "./MatchAccess";

/**
 * Sub-navigation shared by the Profile section pages. Application profile and
 * Answer memory are previews, so accounts without them see no sub-navigation.
 */
export default function ProfileSectionNav() {
  const matches = useMatchAccess();
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  if (!matches) return null;
  const current =
    pathname === "/profile"
      ? "profile"
      : tab === "answers" || tab === "inbox"
        ? "answers"
        : "application";
  const entries = [
    ["profile", "/profile", "CV & profile"],
    ["application", "/application-profile", "Application profile"],
    ["answers", "/application-profile?tab=answers", "Answer memory"],
  ];
  return (
    <nav className="profile-section-nav" aria-label="Profile sections">
      {entries.map(([key, href, label]) => (
        <Link
          key={key}
          href={href}
          aria-current={current === key ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
