import { z } from "zod";

export const SCHEMA_VERSION = 1;

export const diskDriveSchema = z.object({
  drive: z.string(),
  totalGb: z.number(),
  freeGb: z.number(),
  usedPercent: z.number(),
});

export const networkAdapterSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  status: z.string(),
  macAddress: z.string().optional(),
  ipv4: z.array(z.string()).optional(),
  ipv6: z.array(z.string()).optional(),
  dnsServers: z.array(z.string()).optional(),
  gateway: z.string().nullable().optional(),
});

export const pingResultSchema = z.object({
  target: z.string(),
  success: z.boolean(),
  avgMs: z.number().nullable().optional(),
  error: z.string().optional(),
});

export const serviceStatusSchema = z.object({
  name: z.string(),
  displayName: z.string().optional(),
  status: z.string(),
  startType: z.string().optional(),
});

export const installedAppSchema = z.object({
  name: z.string(),
  version: z.string().optional(),
  publisher: z.string().optional(),
});

export const reproDeskReportSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.object({
    collectedAt: z.string(),
    hostname: z.string(),
    collectorVersion: z.string(),
    username: z.string().optional(),
    platform: z.enum(["windows", "macos"]).optional(),
  }),
  system: z.object({
    osName: z.string(),
    osVersion: z.string(),
    osBuild: z.string().optional(),
    manufacturer: z.string().optional(),
    model: z.string().optional(),
    processor: z.string().optional(),
    totalMemoryGb: z.number().optional(),
    uptimeHours: z.number(),
    lastBoot: z.string().optional(),
  }),
  network: z.object({
    adapters: z.array(networkAdapterSchema),
    dnsServers: z.array(z.string()),
    pingResults: z.array(pingResultSchema),
  }),
  storage: z.object({
    drives: z.array(diskDriveSchema),
  }),
  software: z.object({
    installedApps: z.array(installedAppSchema),
  }),
  services: z.object({
    critical: z.array(serviceStatusSchema),
  }),
  raw: z.record(z.string(), z.string()),
});

export type ReproDeskReport = z.infer<typeof reproDeskReportSchema>;
export type DiskDrive = z.infer<typeof diskDriveSchema>;
export type NetworkAdapter = z.infer<typeof networkAdapterSchema>;
export type PingResult = z.infer<typeof pingResultSchema>;
export type ServiceStatus = z.infer<typeof serviceStatusSchema>;

export function parseReport(data: unknown): ReproDeskReport {
  return reproDeskReportSchema.parse(data);
}
