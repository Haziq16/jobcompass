"use client";
import { useEffect } from "react";
import { startFrontMotion } from "./front-motion";

/** Starts the needle-to-window timeline once the static markup is on screen. */
export default function FrontMotion() {
  useEffect(() => {
    startFrontMotion();
  }, []);
  return null;
}
