<p align="center">
  <img src="assets/icon-512.png" alt="Vault-Zero" width="80" />
</p>

<h1 align="center">Vault-Zero</h1>

<p align="center">
  All your free clouds. One minimalist, encrypted vault.
</p>

<p align="center">
  <a href="https://github.com/Ganesh-970/Vault-Zero/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Ganesh-970/Vault-Zero/ci.yml?branch=main&style=flat-square&labelColor=07090c&label=CI" alt="CI" />
  </a>
  <a href="https://github.com/Ganesh-970/Vault-Zero/releases/latest">
    <img src="https://img.shields.io/badge/release-v2.0.0-10b981?style=flat-square&labelColor=07090c" alt="Release v2.0.0" />
  </a>
  <a href="SECURITY_AUDIT_CHECKLIST.md">
    <img src="https://img.shields.io/badge/audit-pre--audit-f59e0b?style=flat-square&labelColor=07090c" alt="Pre-Audit" />
  </a>
  <img src="https://img.shields.io/badge/encryption-Argon2id%20%C2%B7%20AES--256--GCM-818cf8?style=flat-square&labelColor=07090c" alt="Encryption" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-34d399?style=flat-square&labelColor=07090c" alt="MIT License" />
  </a>
</p>

<p align="center">
  <img src="assets/demo.gif" alt="Vault-Zero 20-second demo" width="780" />
</p>

<p align="center">
  <sub>20-second overview &nbsp;·&nbsp; <a href="assets/demo.mp4">Watch HD MP4</a> &nbsp;·&nbsp; <a href="https://ganesh-970.github.io/Vault-Zero/">Open Live App</a> &nbsp;·&nbsp; <a href="THREAT_MODEL.md">Threat Model</a> &nbsp;·&nbsp; <a href="BENCHMARKS.md">Benchmarks</a> &nbsp;·&nbsp; <a href="https://github.com/Ganesh-970/Vault-Zero/releases/latest">Releases</a></sub>
</p>

---

## Overview

Vault-Zero pools **up to 42 GB** of combined free-tier storage across **Google Drive (15 GB)**, **Cloudflare R2 (10 GB)**, **Backblaze B2 (10 GB)**, **OneDrive (5 GB)**, and **Dropbox (2 GB)** into a single workspace with **₹0 Vault-Zero subscription cost** — complete with an optional zero-knowledge **Locked Safe**, **VaultDrop P2P** LAN transfers, and customizable mobile auto-sync.

> **Quota Clarification:** Reaching **42 GB** requires creating and linking your own eligible free-tier accounts across all five providers. Individual provider terms, regional availability, payment-card verification requirements (for example, Cloudflare R2 requires a card on file even for its free tier), egress rules, and per-file upload limits still apply and can change at each provider's discretion.

---

## Downloads (`v2.0.0`)

Every native app loads the verified live HTTPS build (`https://ganesh-970.github.io/Vault-Zero/`) for instant updates with zero re-downloads.

| Platform | Asset | Install |
| :--- | :--- | :--- |
| **Web / PWA** | [Open Live App →](https://ganesh-970.github.io/Vault-Zero/) | Works immediately on any desktop or mobile browser. |
| **Windows (`.exe`)** | [`VaultZero_2.0.0_x64-setup.exe`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_x64-setup.exe) | Run installer *(SmartScreen: More info → Run anyway)*. |
| **Windows (`.msi`)** | [`VaultZero_2.0.0_x64_en-US.msi`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_x64_en-US.msi) | Standard MSI package. |
| **macOS (Apple Silicon)** | [`VaultZero_2.0.0_aarch64.dmg`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_aarch64.dmg) | Open `.dmg` and drag **VaultZero** to Applications. |
| **Linux (`.AppImage`)** | [`VaultZero_2.0.0_amd64.AppImage`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_amd64.AppImage) | `chmod +x VaultZero_*.AppImage && ./VaultZero_*.AppImage` |
| **Linux (`.deb`)** | [`VaultZero_2.0.0_amd64.deb`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_amd64.deb) | `sudo dpkg -i VaultZero_*.deb` |
| **Android (`.apk`)** | [`VaultZero-Android.apk`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero-Android.apk) | Allow unknown apps once, install APK (auto-sync starts **OFF**). |
| **iOS (PWA)** | [Install via Safari](https://ganesh-970.github.io/Vault-Zero/) | **Share → Add to Home Screen** (free, no App Store fee). |
| **Offline Web Bundle** | [`VaultZero-Web-PWA.zip`](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero-Web-PWA.zip) | Self-host anywhere for ₹0 (Pages, Vercel, Cloudflare). |

---

## Key Capabilities

| Area | Details |
| :--- | :--- |
| **Unified Cloud Pool** | Single drive across Google Drive, Cloudflare R2, Backblaze B2, OneDrive, and Dropbox (**up to 42 GB** with eligible free accounts; provider limits apply). |
| **Locked Safe** | Optional zero-knowledge folder using **Argon2id (WASM) + AES-256-GCM**, client-side filename & byte encryption, auto-lock, and a **24-word recovery key**. |
| **Measured Performance** | On-device `AES-256-GCM` measured at **~993–1,149 MB/s**, 4 MB chunked roundtrip at **554 MB/s**, and `Argon2id` profiles from **33.2 ms** (`16 MB/2`) to **180.3 ms** (`64 MB/3`) — see [BENCHMARKS.md](BENCHMARKS.md). |
| **VaultDrop P2P** | Serverless **WebRTC** AirDrop-style transfers at full LAN speed — zero cloud quota used. |
| **Mobile Auto-Sync** | Opt-in (default **OFF**). Filter by Photos, Videos (max MB), Documents, Other Files, Wi-Fi only, charging only, target cloud, or Safe routing. |
| **Reliable Multi-Cloud Sync** | Automatic exponential backoff retries, resumable upload checkpoints, conflict detection/resolution, `401` token-expiry alerts, live provider health dashboard, and mandatory full-file `SHA-256` verification. |
| **Guided Onboarding & Tools** | Step-by-step free-cloud setup guide, SHA-256 **Duplicate Finder**, opt-in **WebP Compressor**, **2-Copy Redundancy**, **Folder → ZIP**, and encrypted **`.vzbackup`** snapshots. |
| **Share Links** | Zero-knowledge viewer decrypts using the URL `#fragment` key — never transmitted to any server. |
| **Simple Auth** | Standard Email & Password login (`Create Account` with Full Name, Email, Password — no OTP friction). |

---

## Quick Start & Verification

```bash
git clone https://github.com/Ganesh-970/Vault-Zero.git
cd Vault-Zero
npm run install:web
npm run dev
```

Open `http://localhost:5173` and create your account to get started.

```bash
npm run typecheck   # TypeScript verification
npm run test        # Unit, integration, failure-recovery & API isolation tests
npm run benchmark   # Real WebCrypto / Argon2id / ZIP benchmarks
npm run build       # Production Vite bundle
```

---

## Project Layout

```text
Vault-Zero/
├── apps/
│   ├── web/        # React + Vite + TypeScript + Tailwind v4 + PWA + Vitest suite
│   ├── desktop/    # Tauri v2 shell (Windows, macOS, Linux)
│   ├── mobile/     # Expo React Native shell (Android .apk + Auto-Sync)
│   └── api/        # Cloudflare Worker API & D1 schema
├── assets/         # Icon, banner & 20s demo media (demo.gif / demo.mp4)
├── scripts/        # Reproducible benchmark runner (benchmark.mjs)
└── .github/        # FUNDING.yml & CI / Pages / Release workflows
```

---

## Security, Support & License

> **Pre-Audit Notice:** Vault-Zero includes automated unit, integration, failure-recovery, and API isolation tests plus CI dependency checks, **but has not yet undergone an independent third-party security audit.** Do not claim production-grade security until external review is complete.

- **Threat Model:** [THREAT_MODEL.md](THREAT_MODEL.md) — what IS and IS NOT protected.
- **Audit Scope:** [SECURITY_AUDIT_CHECKLIST.md](SECURITY_AUDIT_CHECKLIST.md) — external pentest checklist & status.
- **Benchmarks:** [BENCHMARKS.md](BENCHMARKS.md) — real measured throughput & methodology.
- **Disclosure:** [SECURITY.md](SECURITY.md) — cryptographic architecture and responsible reporting.
- **Sponsors:** Open source and built on a ₹0 budget — [sponsor on GitHub](https://github.com/sponsors/Ganesh-970) to help fund Google Play (\$25), Apple Developer (\$99/yr), and code-signing certificates.
- **License:** [MIT](LICENSE) © 2026 [@Ganesh-970](https://github.com/Ganesh-970).
