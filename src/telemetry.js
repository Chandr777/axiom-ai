import { readPreference } from "./browser-storage.js";
const allowed = new Set([
  "demo_open",
  "report_sample_view",
  "pricing_view",
  "lead_start",
  "lead_success",
  "lead_error",
]);
export function track(event, properties = {}) {
  if (
    !allowed.has(event) ||
    typeof window === "undefined" ||
    readPreference("axiom-analytics") !== "accepted"
  )
    return;
  const safe = Object.fromEntries(
    Object.entries(properties).filter(([k]) =>
      ["platform", "plan", "view"].includes(k),
    ),
  );
  try { navigator.sendBeacon?.(
    "/api/events",
    new Blob([JSON.stringify({ event, properties: safe })], {
      type: "application/json",
    }),
  ); } catch { /* Optional analytics must never interrupt the page. */ }
}
