import { UploadForm } from "@/app/components/UploadForm";
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-full bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <span className="text-lg font-bold tracking-tight">
            Repro<span className="text-cyan-400">Desk</span>
          </span>
          <span className="text-xs text-zinc-500">IT environment snapshots</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-16">
        <section className="mb-16 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Paste your PC state here.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-400">
            Collect a diagnostic snapshot on the user&apos;s machine, upload it,
            and get instant health checks, warnings, and troubleshooting hints —
            before the 20-question ping-pong.
          </p>
        </section>

        <section className="mb-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8">
            <h2 className="text-xl font-semibold">Collect on Windows</h2>
            <p className="mt-2 text-sm text-zinc-400">
              PowerShell script — OS, network, DNS, disk, services, software,
              pings, and recent event log errors.
            </p>
            <a
              href="/collector/Collect-ReproDesk.ps1"
              download="Collect-ReproDesk.ps1"
              className="mt-6 inline-flex rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500"
            >
              Download .ps1
            </a>
            <p className="mt-4 font-mono text-xs text-zinc-500">
              .\Collect-ReproDesk.ps1
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8">
            <h2 className="text-xl font-semibold">Collect on macOS</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Shell script — hardware, network, DNS, disk, launchd daemons,
              applications, pings, and recent unified log errors.
            </p>
            <a
              href="/collector/Collect-ReproDesk-mac.sh"
              download="Collect-ReproDesk-mac.sh"
              className="mt-6 inline-flex rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-cyan-500"
            >
              Download .sh
            </a>
            <p className="mt-4 font-mono text-xs text-zinc-500">
              chmod +x Collect-ReproDesk-mac.sh && ./Collect-ReproDesk-mac.sh
            </p>
          </div>
        </section>

        <section className="mb-16 flex flex-col items-center">
          <h2 className="mb-4 text-xl font-semibold">Upload report</h2>
          <UploadForm />
          <p className="mt-4 text-center text-xs text-zinc-500">
            Sample reports:{" "}
            <Link href="/sample-report.json" className="text-cyan-400 hover:underline" target="_blank">
              Windows
            </Link>
            {" · "}
            <Link href="/sample-report-macos.json" className="text-cyan-400 hover:underline" target="_blank">
              macOS
            </Link>
          </p>
        </section>

        <section className="border-t border-zinc-800 pt-12">
          <h2 className="mb-6 text-center text-sm font-medium uppercase tracking-wider text-zinc-500">
            What we check
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              "Default gateway & DNS",
              "VPN / utun adapters",
              "Disk space warnings",
              "Critical services / daemons",
              "Ping connectivity",
              "Printing (Spooler / CUPS)",
              "Installed software",
              "System log errors",
            ].map((item) => (
              <li
                key={item}
                className="rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-3 text-sm text-zinc-300"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

