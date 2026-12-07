"use client";
export function usePreferences() {
  return { language: "ar" as const };
}
export function Controls() {
  return <span className="masari-tag">مساري داخل Zeta</span>;
}
