import type { ReproDeskReport } from "./report-schema";
import {
  getPlatform,
  isAdapterActive,
  type Platform,
} from "./platform";

export type InsightSeverity = "critical" | "warning" | "info";

export interface Insight {
  id: string;
  severity: InsightSeverity;
  title: string;
  detail: string;
  suggestion: string;
}

export interface ReportAnalysis {
  healthScore: number;
  summary: string;
  insights: Insight[];
}

const WINDOWS_CRITICAL_SERVICES = [
  "Spooler",
  "Dnscache",
  "Dhcp",
  "Netman",
  "RemoteAccess",
];

const MACOS_CRITICAL_SERVICES = [
  "com.apple.mDNSResponder",
  "org.cups.cupsd",
  "com.apple.configd",
];

function scoreFromInsights(insights: Insight[]): number {
  let score = 100;
  for (const insight of insights) {
    if (insight.severity === "critical") score -= 25;
    else if (insight.severity === "warning") score -= 10;
    else score -= 3;
  }
  return Math.max(0, Math.min(100, score));
}

function networkHints(platform: Platform) {
  if (platform === "macos") {
    return {
      noAdapter:
        "Check Wi-Fi/Ethernet in System Settings, disable airplane mode, and verify VPN is connected if required.",
      noGateway:
        "Verify DHCP or static IP in System Settings → Network. Reconnect VPN or run: sudo route -n flush",
      noDns:
        "Set DNS in System Settings → Network → Details → DNS, then run: sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder",
    };
  }
  return {
    noAdapter:
      "Check physical connections, Wi-Fi toggle, airplane mode, and disabled adapters in Network Connections.",
    noGateway:
      "Verify DHCP, VPN connection, or static IP settings. Run ipconfig /renew or reconnect VPN.",
    noDns:
      "Set DNS to your org resolvers or 8.8.8.8/1.1.1.1 temporarily, then flush DNS: ipconfig /flushdns.",
  };
}

function diskHints(platform: Platform, drive: string) {
  if (platform === "macos") {
    return {
      critical: `Free space on ${drive} — macOS updates, Xcode, and Time Machine local snapshots often fill the boot volume.`,
      warning: "Open About This Mac → Storage, remove large files, and clear ~/Library/Caches.",
    };
  }
  return {
    critical:
      "Free space on system drive — Windows updates, Outlook OST, and temp files often fail when disk is full.",
    warning: "Run Disk Cleanup, clear %TEMP%, and archive large user data.",
  };
}

function isServiceRunning(status: string): boolean {
  const s = status.toLowerCase();
  return s === "running" || s === "active";
}

export function analyzeReport(report: ReproDeskReport): ReportAnalysis {
  const insights: Insight[] = [];
  const platform = getPlatform(report);
  const hints = networkHints(platform);
  const criticalServices =
    platform === "macos" ? MACOS_CRITICAL_SERVICES : WINDOWS_CRITICAL_SERVICES;

  const activeAdapters = report.network.adapters.filter((a) =>
    isAdapterActive(a.status),
  );
  const hasDefaultRoute = activeAdapters.some((a) => a.gateway && a.gateway.length > 0);

  if (activeAdapters.length === 0) {
    insights.push({
      id: "no-active-adapters",
      severity: "critical",
      title: "No active network adapters",
      detail: "All adapters appear down or disconnected.",
      suggestion: hints.noAdapter,
    });
  } else if (!hasDefaultRoute) {
    insights.push({
      id: "no-default-gateway",
      severity: "critical",
      title: "No default gateway detected",
      detail: "Active adapters found but no default route is configured.",
      suggestion: hints.noGateway,
    });
  }

  const globalDns = report.network.dnsServers.filter(Boolean);
  if (globalDns.length === 0) {
    insights.push({
      id: "no-dns",
      severity: "warning",
      title: "No DNS servers configured",
      detail: "Name resolution may fail for websites and internal resources.",
      suggestion: hints.noDns,
    });
  } else if (globalDns.every((d) => d === "127.0.0.1" || d.startsWith("127."))) {
    insights.push({
      id: "loopback-dns",
      severity: "warning",
      title: "DNS points to localhost only",
      detail: `DNS servers: ${globalDns.join(", ")}`,
      suggestion:
        "A local DNS proxy or VPN client may be misconfigured. Confirm the VPN or filtering agent is running.",
    });
  }

  for (const ping of report.network.pingResults) {
    if (!ping.success) {
      insights.push({
        id: `ping-fail-${ping.target}`,
        severity: ping.target.includes("8.8.8") ? "warning" : "info",
        title: `Ping failed: ${ping.target}`,
        detail: ping.error ?? "No response from target host.",
        suggestion:
          "Check firewall rules, VPN split tunneling, and whether the target is reachable from this network.",
      });
    } else if (ping.avgMs != null && ping.avgMs > 200) {
      insights.push({
        id: `ping-slow-${ping.target}`,
        severity: "info",
        title: `High latency to ${ping.target}`,
        detail: `Average round-trip: ${ping.avgMs} ms`,
        suggestion: "Investigate Wi-Fi signal, VPN overhead, or congested links.",
      });
    }
  }

  for (const drive of report.storage.drives) {
    const disk = diskHints(platform, drive.drive);
    if (drive.usedPercent >= 95) {
      insights.push({
        id: `disk-critical-${drive.drive}`,
        severity: "critical",
        title: `Disk nearly full: ${drive.drive}`,
        detail: `${drive.usedPercent}% used (${drive.freeGb} GB free of ${drive.totalGb} GB)`,
        suggestion: disk.critical,
      });
    } else if (drive.usedPercent >= 85) {
      insights.push({
        id: `disk-warning-${drive.drive}`,
        severity: "warning",
        title: `Low disk space: ${drive.drive}`,
        detail: `${drive.usedPercent}% used (${drive.freeGb} GB free)`,
        suggestion: disk.warning,
      });
    }
  }

  for (const svc of report.services.critical) {
    if (!isServiceRunning(svc.status) && criticalServices.includes(svc.name)) {
      const isPrint =
        svc.name === "Spooler" || svc.name === "org.cups.cupsd";
      insights.push({
        id: `service-stopped-${svc.name}`,
        severity: isPrint ? "warning" : "critical",
        title: `Service not running: ${svc.displayName ?? svc.name}`,
        detail: `Status: ${svc.status}, Start type: ${svc.startType ?? "unknown"}`,
        suggestion:
          platform === "macos"
            ? isPrint
              ? "Start printing services: sudo launchctl kickstart -k system/org.cups.cupsd"
              : `Check the daemon in Console or run: sudo launchctl kickstart -k system/${svc.name}`
            : isPrint
              ? "Start the Print Spooler service — printing will fail until it is running."
              : `Try: Start-Service ${svc.name} (as admin) and check Event Viewer for dependency failures.`,
      });
    }
  }

  const vpnAdapter = report.network.adapters.find((a) =>
    /vpn|wireguard|wintun|tailscale|zerotier|cisco|fortinet|globalprotect|utun/i.test(
      `${a.name} ${a.description ?? ""}`,
    ),
  );
  if (vpnAdapter && !isAdapterActive(vpnAdapter.status)) {
    insights.push({
      id: "vpn-adapter-down",
      severity: "warning",
      title: "VPN adapter present but not connected",
      detail: `${vpnAdapter.name} — status: ${vpnAdapter.status}`,
      suggestion:
        "Reconnect VPN client or sign in again. Many org apps require VPN for drives and mail.",
    });
  }

  if (report.system.uptimeHours > 720) {
    insights.push({
      id: "long-uptime",
      severity: "info",
      title: "Extended uptime",
      detail: `System has been up for ${Math.round(report.system.uptimeHours)} hours (~${Math.round(report.system.uptimeHours / 24)} days).`,
      suggestion:
        platform === "macos"
          ? "A restart can clear stuck network extensions and memory pressure — schedule one if issues are intermittent."
          : "A reboot can clear memory leaks and stuck drivers — schedule one if issues are intermittent.",
    });
  }

  const healthScore = scoreFromInsights(insights);
  const criticalCount = insights.filter((i) => i.severity === "critical").length;
  const warningCount = insights.filter((i) => i.severity === "warning").length;

  let summary: string;
  if (criticalCount > 0) {
    summary = `${criticalCount} critical issue${criticalCount > 1 ? "s" : ""} need attention.`;
  } else if (warningCount > 0) {
    summary = `${warningCount} warning${warningCount > 1 ? "s" : ""} detected — review before closing the ticket.`;
  } else if (insights.length > 0) {
    summary = "No critical issues — minor notes below.";
  } else {
    summary = "No rule-based issues detected. Review raw data if the user issue persists.";
  }

  return { healthScore, summary, insights };
}
