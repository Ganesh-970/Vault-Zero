<p align="center">
  <img src="assets/icon-512.png" alt="Vault-Zero" width="80" />
</p>

<h1 align="center">Vault-Zero</h1>

<p align="center">
  All your free clouds. One minimalist, encrypted vault.
</p>

<p align="center">
  <a href="https://github.com/Ganesh-970/Vault-Zero/releases/latest">
    <img src="https://img.shields.io/badge/release-v2.0.0-10b981?style=flat-square&labelColor=07090c" alt="Release v2.0.0" />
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
  <sub>20-second overview &nbsp;·&nbsp; <a href="assets/demo.mp4">Watch HD MP4</a> &nbsp;·&nbsp; <a href="https://ganesh-970.github.io/Vault-Zero/">Open Live App</a> &nbsp;·&nbsp; <a href="https://github.com/Ganesh-970/Vault-Zero/releases/latest">Releases</a></sub>
</p>

---

## Overview

Vault-Zero pools **42 GB+** of free storage across **Google Drive (15 GB)**, **Cloudflare R2 (10 GB)**, **Backblaze B2 (10 GB)**, **OneDrive (5 GB)**, and **Dropbox (2 GB)** into a single workspace at **₹0 cost** — complete with an optional zero-knowledge **Locked Safe**, **VaultDrop P2P** LAN transfers, and customizable mobile auto-sync.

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
| **Unified Cloud Pool** | Single drive across Google Drive, Cloudflare R2, Backblaze B2, OneDrive, and Dropbox (**42 GB+** free). |
| **Locked Safe** | Optional zero-knowledge folder using **Argon2id (WASM) + AES-256-GCM**, client-side filename & byte encryption, auto-lock, and a **24-word recovery key**. |
| **Fast Streaming** | Parallel **512 KB** chunk uploads + **L1 RAM / L2 IndexedDB** cache with **SHA-256** integrity verification and built-in speed benchmark. |
| **VaultDrop P2P** | Serverless **WebRTC** AirDrop-style transfers at full LAN speed — zero cloud quota used. |
| **Mobile Auto-Sync** | Opt-in (default **OFF**). Filter by Photos, Videos (max MB), Documents, Other Files, Wi-Fi only, charging only, target cloud, or Safe routing. |
| **Storage Utilities** | SHA-256 **Duplicate Finder**, opt-in **WebP Compressor**, **2-Copy Redundancy**, **Folder → ZIP**, nested uploads, and encrypted **`.vzbackup`** snapshots. |
| **Share Links** | Zero-knowledge viewer decrypts using the URL `#fragment` key — never transmitted to any server. |
| **Simple Auth** | Standard Email & Password login (`Create Account` with Full Name, Email, Password — no OTP friction). |

---

## Quick Start

```bash
git clone https://github.com/Ganesh-970/Vault-Zero.git
cd Vault-Zero
npm run install:web
npm run dev
```

Open `http://localhost:5173` and create your account to get started.

---

## Project Layout

```text
Vault-Zero/
├── apps/
│   ├── web/        # React + Vite + TypeScript + Tailwind v4 + PWA
│   ├── desktop/    # Tauri v2 shell (Windows, macOS, Linux)
│   ├── mobile/     # Expo React Native shell (Android .apk + Auto-Sync)
│   └── api/        # Cloudflare Worker API & D1 schema
├── assets/         # Icon, banner & 20s demo media (demo.gif / demo.mp4)
└── .github/        # FUNDING.yml & automated Pages / Release workflows
```

---

## Support, Security & License

- **Sponsors:** Open source and built on a ₹0 budget — [sponsor on GitHub](https://github.com/sponsors/Ganesh-970) to help fund Google Play (\$25), Apple Developer (\$99/yr), and code-signing certificates.
- **Security:** See [SECURITY.md](SECURITY.md) for cryptographic architecture and responsible disclosure.
- **License:** [MIT](LICENSE) © 2026 [@Ganesh-970](https://github.com/Ganesh-970).
