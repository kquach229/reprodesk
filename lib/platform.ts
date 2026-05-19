import type { ReproDeskReport } from "./report-schema";

export type Platform = "windows" | "macos";

export function getPlatform(report: ReproDeskReport): Platform {
  if (report.meta.platform) return report.meta.platform;
  if (/mac|darwin|macos/i.test(report.system.osName)) return "macos";
  return "windows";
}

export function isAdapterActive(status: string): boolean {
  const s = status.toLowerCase();
  return s === "up" || s === "active" || s === "connected";
}

export function platformLabel(platform: Platform): string {
  return platform === "macos" ? "macOS" : "Windows";
}
