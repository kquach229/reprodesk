import { parseReport } from "@/lib/report-schema";
import { saveReport } from "@/lib/report-store";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    let body: unknown;

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") {
        return NextResponse.json(
          { error: "No file uploaded. Select reprodesk-report.json." },
          { status: 400 },
        );
      }
      const text = await file.text();
      body = JSON.parse(text);
    } else {
      body = await request.json();
    }

    const report = parseReport(body);
    const id = await saveReport(report);

    return NextResponse.json({ id, url: `/reports/${id}` }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process report";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
