import { analyzeReport } from "@/lib/analyze-report";
import { getReport } from "@/lib/report-store";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const report = await getReport(id);

  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  const analysis = analyzeReport(report);
  return NextResponse.json({ report, analysis });
}
