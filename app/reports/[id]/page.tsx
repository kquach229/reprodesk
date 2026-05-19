import { ReportView } from "@/app/components/ReportView";
import { analyzeReport } from "@/lib/analyze-report";
import { getReport } from "@/lib/report-store";
import { notFound } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

export default async function ReportPage({ params }: PageProps) {
  const { id } = await params;
  const report = await getReport(id);
  if (!report) notFound();

  const analysis = analyzeReport(report);
  return <ReportView report={report} analysis={analysis} id={id} />;
}
