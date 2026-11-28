"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Compass, Sun, Moon, Menu, X } from "lucide-react";
import { SignOut } from "../AccountControls";
import { usePersonalAi } from "./PersonalAiContext";
import { useMatchAccess } from "./MatchAccess";
import { activeSection, pageTitle, visibleNavigation } from "./navigation";
import { SESSION_ENDED_EVENT } from "./client";
import { signInHref } from "@/lib/safe-next";
export default function Shell({
  children,
  hosted,
  name,
}: {
  children: ReactNode;
  hosted: boolean;
  name?: string;
}) {
  const pathname = usePathname();
  const { enabled: ai } = usePersonalAi();
  const matches = useMatchAccess();
  const entries = visibleNavigation({ matches, ai });
  const current = activeSection(pathname);
  const title = pageTitle(pathname);
  const [dark, setDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  useEffect(() => {
    if (!hosted) return;
    const ended = () => setSessionEnded(true);
    window.addEventListener(SESSION_ENDED_EVENT, ended);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, ended);
  }, [hosted]);
  useEffect(() => {
    const value = localStorage.getItem("jobcompass-theme") === "dark";
    setDark(value);
    document.documentElement.dataset.theme = value ? "dark" : "light";
  }, []);
  function toggle() {
    setDark(!dark);
    document.documentElement.dataset.theme = dark ? "light" : "dark";
    localStorage.setItem("jobcompass-theme", dark ? "light" : "dark");
  }
  return (
    <div className="upgrade-shell">
      <a className="skip-link" href="#workspace-content">
        Skip to content
      </a>
      <aside className="upgrade-sidebar" data-expanded={menuOpen}>
        <div className="sidebar-brand-row">
          <Link className="brand" href="/discover">
            <Compass /> JobCompass<span>.</span>
          </Link>
          <button
            className="mobile-menu-button"
            aria-expanded={menuOpen}
            aria-controls="workspace-navigation"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
            Menu
          </button>
        </div>
        <p className="workspace-label">Workspace</p>
        <nav
          id="workspace-navigation"
          aria-label="Main navigation"
          onClick={() => setMenuOpen(false)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setMenuOpen(false);
              document
                .querySelector<HTMLButtonElement>(".mobile-menu-button")
                ?.focus();
            }
          }}
        >
          {entries.map(({ href, label, icon: Icon, group }, index) => (
            <Fragment key={href}>
              {group === "tools" && entries[index - 1]?.group !== "tools" && (
                <p className="workspace-label">Tools</p>
              )}
              <Link
                href={href}
                aria-current={current?.href === href ? "page" : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            </Fragment>
          ))}
        </nav>
        <div className="account-chip">
          <span className="account-avatar">
            {(name || "My").slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{name || "My workspace"}</strong>
            <small>{hosted ? "Signed in" : "Local workspace"}</small>
          </div>
        </div>
      </aside>
      <div className="upgrade-main">
        <header className="upgrade-topbar">
          <span>
            Your workspace <span className="muted">/</span>{" "}
            <strong>{title.section}</strong>
            {title.page && (
              <>
                {" "}
                <span className="muted">/</span> <strong>{title.page}</strong>
              </>
            )}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label={dark ? "Use light theme" : "Use dark theme"}
              onClick={toggle}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {hosted && <SignOut />}
          </div>
        </header>
        {sessionEnded && (
          <div className="session-ended" role="alert">
            <p>
              Your session ended. What you typed on this page is still here.
            </p>
            <a
              href={signInHref(
                window.location.pathname + window.location.search,
              )}
            >
              Sign in again
            </a>
          </div>
        )}
        <main id="workspace-content" className="upgrade-body">
          {children}
        </main>
      </div>
    </div>
  );
}
