import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { parseReport, type ReproDeskReport } from "./report-schema";

const DATA_DIR = path.join(process.cwd(), "data", "reports");
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reportPath(id: string): string {
  if (!UUID_RE.test(id)) {
    throw new Error("Invalid report id");
  }
  return path.join(DATA_DIR, `${id}.json`);
}

export async function saveReport(report: ReproDeskReport): Promise<string> {
  const id = randomUUID();
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(reportPath(id), JSON.stringify(report, null, 2), "utf-8");
  return id;
}

export async function getReport(id: string): Promise<ReproDeskReport | null> {
  try {
    const raw = await fs.readFile(reportPath(id), "utf-8");
    return parseReport(JSON.parse(raw));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw err;
  }
}
