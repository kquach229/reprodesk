#!/usr/bin/env bash
# Collect-ReproDesk-mac.sh — macOS diagnostic collector for ReproDesk
#
# Usage:
#   chmod +x Collect-ReproDesk-mac.sh
#   ./Collect-ReproDesk-mac.sh
#   ./Collect-ReproDesk-mac.sh ~/Desktop/reprodesk-report.json

set -euo pipefail

OUTPUT_PATH="${1:-$HOME/Desktop/reprodesk-report.json}"
COLLECTOR_VERSION="1.0.0"

round() {
  awk -v n="$1" -v d="${2:-2}" 'BEGIN { printf "%.*f", d, n }'
}

ping_result() {
  local target="$1"
  if ping -c 2 -q "$target" &>/dev/null; then
    local avg
    avg=$(ping -c 2 -q "$target" 2>/dev/null | awk -F'/' '/round-trip|rtt/ {print $5; exit}')
    avg=${avg:-0}
    printf '{"target":"%s","success":true,"avgMs":%s}' "$target" "${avg%.*}"
  else
    printf '{"target":"%s","success":false,"error":"Request timeout or host unreachable"}' "$target"
  fi
}

HOSTNAME=$(scutil --get ComputerName 2>/dev/null || hostname -s)
USERNAME="${USER:-$(whoami)}"
OS_VERSION=$(sw_vers -productVersion)
OS_BUILD=$(sw_vers -buildVersion)
OS_NAME="macOS"

HW_PROF=$(system_profiler SPHardwareDataType -json 2>/dev/null || echo '{}')
MANUFACTURER=$(echo "$HW_PROF" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('SPHardwareDataType',[{}])[0].get('manufacturer','Apple') or 'Apple')" 2>/dev/null || echo "Apple")
MODEL=$(echo "$HW_PROF" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('SPHardwareDataType',[{}])[0].get('machine_model','') or '')" 2>/dev/null || sysctl -n hw.model 2>/dev/null || echo "")
PROCESSOR=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "")
TOTAL_MEM_GB=$(round "$(sysctl -n hw.memsize 2>/dev/null | awk '{print $1/1073741824}')" 1)

BOOT_SEC=$(sysctl -n kern.boottime 2>/dev/null | awk '{print $4}' | tr -d ',')
NOW_SEC=$(date +%s)
UPTIME_HOURS=$(round "$(( (NOW_SEC - BOOT_SEC) / 3600 ))" 1)
LAST_BOOT=$(date -u -r "$BOOT_SEC" +"%Y-%m-%dT%H:%M:%S.000Z" 2>/dev/null || echo "")

DNS_JSON=$(scutil --dns 2>/dev/null | awk '/nameserver\[[0-9]+\] :/{print $3}' | sort -u | head -10 | python3 -c "import sys,json; print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))")

export ADAPTERS_JSON
ADAPTERS_JSON=$(python3 << 'PY'
import json, subprocess, re

def run(cmd):
    try:
        return subprocess.check_output(cmd, shell=True, text=True, stderr=subprocess.DEVNULL)
    except Exception:
        return ""

ports = {}
for block in run("networksetup -listallhardwareports").split("\n\n"):
    m = re.search(r"Hardware Port: (.+)", block)
    d = re.search(r"Device: (\S+)", block)
    if m and d:
        ports[d.group(1)] = m.group(1)

ifconfig = run("ifconfig")
adapters = []
for dev, desc in ports.items():
    sec = ""
    for part in ifconfig.split("\n\n"):
        if part.startswith(dev + ":"):
            sec = part
            break
    status = "Inactive"
    ipv4, ipv6, mac = [], [], ""
    if sec and ("status: active" in sec or re.search(r"\binet \d", sec)):
        status = "Up"
    if sec:
        for line in sec.splitlines():
            if re.search(r"^\s+inet \d", line):
                ip = line.strip().split()[1]
                if ip and not ip.startswith("127."):
                    ipv4.append(ip)
            if "inet6 " in line and "::1" not in line:
                ipv6.append(line.strip().split()[1])
            if "ether " in line:
                mac = line.strip().split()[1]
    gw = None
    if status == "Up":
        gw_out = run("route -n get default 2>/dev/null")
        if re.search(rf"interface: {re.escape(dev)}\b", gw_out):
            m = re.search(r"gateway: (\S+)", gw_out)
            if m:
                gw = m.group(1)
    adapters.append({
        "name": desc or dev,
        "description": dev,
        "status": status,
        "macAddress": mac or None,
        "ipv4": ipv4,
        "ipv6": ipv6,
        "dnsServers": [],
        "gateway": gw,
    })

for part in ifconfig.split("\n\n"):
    if part.startswith("utun") and "inet " in part:
        dev = part.split(":")[0]
        if not any(a.get("description") == dev for a in adapters):
            adapters.append({
                "name": dev,
                "description": "VPN tunnel",
                "status": "Up",
                "ipv4": [],
                "ipv6": [],
                "gateway": None,
            })

print(json.dumps(adapters))
PY
)

export DRIVES_JSON
DRIVES_JSON=$(df -g / /System/Volumes/Data 2>/dev/null | tail -n +2 | python3 << 'PY'
import sys, json
drives = []
seen = set()
for line in sys.stdin:
    parts = line.split()
    if len(parts) < 5:
        continue
    mount = parts[-1]
    if mount in seen:
        continue
    seen.add(mount)
    total, used, free = int(parts[1]), int(parts[2]), int(parts[3])
    pct = int(parts[4].rstrip("%")) if parts[4].endswith("%") else (int(used * 100 / total) if total else 0)
    label = mount if mount != "/" else "/ (root)"
    drives.append({"drive": label, "totalGb": total, "freeGb": free, "usedPercent": pct})
if not drives:
    drives = [{"drive": "/", "totalGb": 0, "freeGb": 0, "usedPercent": 0}]
print(json.dumps(drives))
PY
)

export SERVICES_JSON
SERVICES_JSON=$(python3 << 'PY'
import json, subprocess

checks = [
    ("com.apple.mDNSResponder", "mDNSResponder"),
    ("org.cups.cupsd", "CUPS (Printing)"),
    ("com.apple.configd", "configd"),
]
critical = []

def launchd_state(label):
    for domain in ("system", f"gui/{subprocess.check_output(['id','-u'], text=True).strip()}"):
        try:
            out = subprocess.check_output(
                ["launchctl", "print", f"{domain}/{label}"],
                stderr=subprocess.DEVNULL,
                text=True,
            )
            for line in out.splitlines():
                if "state =" in line:
                    return "Running" if "running" in line.split("=", 1)[1].lower() else "Stopped"
        except subprocess.CalledProcessError:
            continue
    try:
        out = subprocess.check_output(["launchctl", "list"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines():
            parts = line.split()
            if len(parts) >= 3 and parts[2] == label:
                return "Running" if parts[0] != "-" else "Stopped"
    except Exception:
        pass
    return "Unknown"

for label, display in checks:
    critical.append({
        "name": label,
        "displayName": display,
        "status": launchd_state(label),
        "startType": "System",
    })
print(json.dumps(critical))
PY
)

export APPS_JSON
APPS_JSON=$(python3 << 'PY'
import json, os, subprocess
apps = []
dirs = ["/Applications", os.path.expanduser("~/Applications"), "/System/Applications"]
seen = set()
for base in dirs:
    if not os.path.isdir(base):
        continue
    for name in sorted(os.listdir(base)):
        if not name.endswith(".app") or name in seen:
            continue
        seen.add(name)
        plist = os.path.join(base, name, "Contents", "Info.plist")
        version = None
        try:
            version = subprocess.check_output(
                ["defaults", "read", plist, "CFBundleShortVersionString"],
                stderr=subprocess.DEVNULL, text=True,
            ).strip()
        except Exception:
            pass
        pub = "Apple" if base.startswith("/System") else None
        apps.append({"name": name.replace(".app", ""), "version": version, "publisher": pub})
        if len(apps) >= 80:
            break
    if len(apps) >= 80:
        break
print(json.dumps(apps[:80]))
PY
)

PING_JSON="[$(ping_result 8.8.8.8),$(ping_result 1.1.1.1),$(ping_result "$HOSTNAME")]"

export RAW_IFCONFIG RAW_NETSTAT RAW_SYSTEM_PROF RAW_DISKUTIL RAW_LOG
RAW_IFCONFIG=$(ifconfig 2>/dev/null | head -c 50000)
RAW_NETSTAT=$(netstat -rn 2>/dev/null | head -c 30000)
RAW_SYSTEM_PROF=$(system_profiler SPSoftwareDataType 2>/dev/null | head -c 20000)
RAW_DISKUTIL=$(diskutil list 2>/dev/null | head -c 20000)
RAW_LOG=$(log show --style compact --last 5m --predicate 'messageType == error' 2>/dev/null | tail -15 || echo "Unable to read unified log (may require Full Disk Access).")

export OUTPUT_PATH HOSTNAME USERNAME OS_NAME OS_VERSION OS_BUILD MANUFACTURER MODEL PROCESSOR
export TOTAL_MEM_GB UPTIME_HOURS LAST_BOOT COLLECTOR_VERSION DNS_JSON PING_JSON

python3 - "$OUTPUT_PATH" << 'PYEOF'
import json, os, sys
from datetime import datetime, timezone

def env(name, default=""):
    return os.environ.get(name, default)

report = {
    "schemaVersion": 1,
    "meta": {
        "collectedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "hostname": env("HOSTNAME"),
        "collectorVersion": env("COLLECTOR_VERSION", "1.0.0"),
        "username": env("USERNAME"),
        "platform": "macos",
    },
    "system": {
        "osName": env("OS_NAME"),
        "osVersion": env("OS_VERSION"),
        "osBuild": env("OS_BUILD"),
        "manufacturer": env("MANUFACTURER"),
        "model": env("MODEL"),
        "processor": env("PROCESSOR"),
        "totalMemoryGb": float(env("TOTAL_MEM_GB")) if env("TOTAL_MEM_GB") else None,
        "uptimeHours": float(env("UPTIME_HOURS") or 0),
        "lastBoot": env("LAST_BOOT") or None,
    },
    "network": {
        "adapters": json.loads(env("ADAPTERS_JSON", "[]")),
        "dnsServers": json.loads(env("DNS_JSON", "[]")),
        "pingResults": json.loads(env("PING_JSON", "[]")),
    },
    "storage": {"drives": json.loads(env("DRIVES_JSON", "[]"))},
    "software": {"installedApps": json.loads(env("APPS_JSON", "[]"))},
    "services": {"critical": json.loads(env("SERVICES_JSON", "[]"))},
    "raw": {
        "ifconfig": env("RAW_IFCONFIG"),
        "netstat": env("RAW_NETSTAT"),
        "system_profiler": env("RAW_SYSTEM_PROF"),
        "diskutil": env("RAW_DISKUTIL"),
        "recentErrors": env("RAW_LOG"),
    },
}

with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump(report, f, indent=2)

print()
print("ReproDesk report saved to:")
print(f"  {sys.argv[1]}")
print()
print("Upload this file at your ReproDesk dashboard.")
print()
PYEOF
