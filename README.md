# ReproDesk

**Paste your PC state here.** — diagnostic snapshots for help desk and IT support teams.

ReproDesk collects a machine's environment (OS, network, DNS, disk, services, software, pings, log errors), uploads a JSON snapshot, and surfaces rule-based health checks and troubleshooting hints. Supports **Windows** and **macOS**.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Try without collecting

- Windows sample: [`public/sample-report.json`](public/sample-report.json)
- macOS sample: [`public/sample-report-macos.json`](public/sample-report-macos.json)

### Collect on Windows

1. Download `Collect-ReproDesk.ps1` from the app or use [`collector/Collect-ReproDesk.ps1`](collector/Collect-ReproDesk.ps1).
2. Run: `.\Collect-ReproDesk.ps1`
3. Upload `reprodesk-report.json` from the desktop.

### Collect on macOS

1. Download `Collect-ReproDesk-mac.sh` from the app or use [`collector/Collect-ReproDesk-mac.sh`](collector/Collect-ReproDesk-mac.sh).
2. Run: `chmod +x Collect-ReproDesk-mac.sh && ./Collect-ReproDesk-mac.sh`
3. Upload `reprodesk-report.json` from the desktop.

## Project structure

| Path | Purpose |
|------|---------|
| `collector/Collect-ReproDesk.ps1` | Windows data collector |
| `collector/Collect-ReproDesk-mac.sh` | macOS data collector |
| `lib/report-schema.ts` | Zod schema for report JSON |
| `lib/analyze-report.ts` | Rule-based insights engine |
| `lib/platform.ts` | Windows vs macOS detection |
| `lib/report-store.ts` | Filesystem storage (`data/reports/`) |
| `app/api/reports/` | Upload & fetch API |
| `app/reports/[id]/` | Diagnostic dashboard |

## API

- `POST /api/reports` — JSON body or `multipart/form-data` with `file`
- `GET /api/reports/[id]` — report + analysis JSON

## Deploy notes

Report files are stored under `data/reports/` on the server filesystem. For production, use persistent volume storage or replace `report-store.ts` with S3/Postgres.

## Roadmap

- [ ] AI log summarization
- [ ] Auth & team workspaces
