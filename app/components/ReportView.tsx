"use client";

import type { ReportAnalysis } from "@/lib/analyze-report";
import { getPlatform, platformLabel } from "@/lib/platform";
import type { ReproDeskReport } from "@/lib/report-schema";
import Link from "next/link";
import { useState } from "react";

const severityStyles = {
  critical: "border-red-500/50 bg-red-500/10 text-red-300",
  warning: "border-amber-500/50 bg-amber-500/10 text-amber-200",
  info: "border-blue-500/50 bg-blue-500/10 text-blue-200",
} as const;

function HealthRing({ score }: { score: number }) {
  const color =
    score >= 80 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-red-400";
  return (
    <div className="flex flex-col items-center gap-1">
      <span className={`text-5xl font-bold tabular-nums ${color}`}>{score}</span>
      <span className="text-sm text-zinc-400">health score</span>
    </div>
  );
}

function RawSection({ title, content }: { title: string; content: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-900/60">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-zinc-200 hover:bg-zinc-800/50"
      >
        {title}
        <span className="text-zinc-500">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <pre className="max-h-80 overflow-auto border-t border-zinc-700 p-4 font-mono text-xs whitespace-pre-wrap text-zinc-400">
          {content || "(empty)"}
        </pre>
      )}
    </div>
  );
}

export function ReportView({
  report,
  analysis,
  id,
}: {
  report: ReproDeskReport;
  analysis: ReportAnalysis;
  id: string;
}) {
  const collected = new Date(report.meta.collectedAt).toLocaleString();
  const platform = getPlatform(report);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/" className="text-sm text-cyan-400 hover:text-cyan-300">
            ← ReproDesk
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-zinc-50">
            {report.meta.hostname}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-medium text-zinc-300">
              {platformLabel(platform)}
            </span>
            {" · "}
            Collected {collected}
            {report.meta.username ? ` · ${report.meta.username}` : ""}
            {" · "}
            <span className="font-mono text-zinc-500">{id.slice(0, 8)}…</span>
          </p>
        </div>
        <HealthRing score={analysis.healthScore} />
      </header>

      <section className="mb-8 rounded-xl border border-zinc-700 bg-zinc-900/40 p-6">
        <h2 className="text-lg font-semibold text-zinc-100">Summary</h2>
        <p className="mt-2 text-zinc-300">{analysis.summary}</p>
      </section>

      {analysis.insights.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-4 text-lg font-semibold text-zinc-100">
            Insights ({analysis.insights.length})
          </h2>
          <ul className="flex flex-col gap-3">
            {analysis.insights.map((insight) => (
              <li
                key={insight.id}
                className={`rounded-lg border p-4 ${severityStyles[insight.severity]}`}
              >
                <p className="font-medium">{insight.title}</p>
                <p className="mt-1 text-sm opacity-90">{insight.detail}</p>
                <p className="mt-2 text-sm text-zinc-300">
                  <span className="font-medium text-zinc-200">Fix: </span>
                  {insight.suggestion}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-8 grid gap-4 sm:grid-cols-2">
        <Card title="System">
          <Row label="OS" value={`${report.system.osName} (${report.system.osVersion})`} />
          <Row
            label="Hardware"
            value={
              `${report.system.manufacturer ?? ""} ${report.system.model ?? ""}`.trim() ||
              "—"
            }
          />
          <Row label="CPU" value={report.system.processor ?? "—"} />
          <Row
            label="RAM"
            value={
              report.system.totalMemoryGb ? `${report.system.totalMemoryGb} GB` : "—"
            }
          />
          <Row label="Uptime" value={`${Math.round(report.system.uptimeHours)} hours`} />
        </Card>

        <Card title="Network">
          <Row label="DNS" value={report.network.dnsServers.join(", ") || "None"} />
          <Row
            label="Adapters"
            value={`${report.network.adapters.length} configured`}
          />
          {report.network.adapters.map((a) => (
            <Row
              key={a.name}
              label={a.name}
              value={`${a.status}${a.gateway ? ` · gw ${a.gateway}` : ""}`}
              highlight={!["up", "active", "connected"].includes(a.status.toLowerCase())}
            />
          ))}
          {report.network.pingResults.map((p) => (
            <Row
              key={p.target}
              label={`Ping ${p.target}`}
              value={
                p.success
                  ? `OK${p.avgMs != null ? ` (${p.avgMs} ms)` : ""}`
                  : `Failed — ${p.error ?? "timeout"}`
              }
            />
          ))}
        </Card>

        <Card title="Storage">
          {report.storage.drives.map((d) => (
            <Row
              key={d.drive}
              label={d.drive}
              value={`${d.usedPercent}% used · ${d.freeGb} GB free / ${d.totalGb} GB`}
              highlight={d.usedPercent >= 85}
            />
          ))}
        </Card>

        <Card title="Services">
          {report.services.critical.map((s) => (
            <Row
              key={s.name}
              label={s.displayName ?? s.name}
              value={s.status}
              highlight={!["running", "active"].includes(s.status.toLowerCase())}
            />
          ))}
        </Card>
      </section>

      {report.software.installedApps.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold text-zinc-100">
            Installed software ({report.software.installedApps.length})
          </h2>
          <div className="max-h-48 overflow-auto rounded-lg border border-zinc-700 bg-zinc-900/40">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-zinc-800 text-zinc-400">
                <tr>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Version</th>
                  <th className="px-4 py-2 font-medium">Publisher</th>
                </tr>
              </thead>
              <tbody className="text-zinc-300">
                {report.software.installedApps.map((app) => (
                  <tr key={app.name} className="border-t border-zinc-800">
                    <td className="px-4 py-2">{app.name}</td>
                    <td className="px-4 py-2 text-zinc-500">{app.version ?? "—"}</td>
                    <td className="px-4 py-2 text-zinc-500">{app.publisher ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-zinc-100">Raw diagnostics</h2>
        <div className="flex flex-col gap-2">
          {Object.entries(report.raw).map(([key, value]) => (
            <RawSection key={key} title={key} content={value} />
          ))}
        </div>
      </section>
    </div>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-700 bg-zinc-900/40 p-5">
      <h3 className="mb-3 font-semibold text-zinc-100">{title}</h3>
      <dl className="flex flex-col gap-2">{children}</dl>
    </div>
  );
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-zinc-500">{label}</dt>
      <dd
        className={`text-right ${highlight ? "font-medium text-amber-400" : "text-zinc-200"}`}
      >
        {value}
      </dd>
    </div>
  );
}
