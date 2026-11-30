"use client";
import { createContext, useContext, type ReactNode } from "react";
const Context = createContext(false);
export function MatchAccess({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <Context.Provider value={enabled}>{children}</Context.Provider>;
}
export function useMatchAccess() {
  return useContext(Context);
}
const Startups = createContext(false);
/** S4: startup discovery is owner-only until opened (server decides). */
export function StartupAccess({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <Startups.Provider value={enabled}>{children}</Startups.Provider>;
}
export function useStartupAccess() {
  return useContext(Startups);
}
