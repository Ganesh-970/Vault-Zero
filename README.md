<div align="center">

<img src="assets/banner.png" alt="VaultZero — Encrypted Multi-Cloud Vault" width="100%" />

<br />

# Vault-Zero

**All your free clouds. One blazing encrypted vault.**
<br />
*Simple Email & Password login · ₹0 forever · Optional zero-knowledge Locked Safe · Customizable mobile auto-sync*

<br />

[![Release](https://img.shields.io/github/v/release/Ganesh-970/Vault-Zero?style=for-the-badge&color=10B981&label=Latest%20Release)](https://github.com/Ganesh-970/Vault-Zero/releases/latest)
[![Cost](https://img.shields.io/badge/Price-%E2%82%B90%20Forever-10B981?style=for-the-badge)](https://ganesh-970.github.io/Vault-Zero/)
[![Security](https://img.shields.io/badge/Encryption-Argon2id%20%2B%20AES--256--GCM-818CF8?style=for-the-badge)](SECURITY.md)
[![License](https://img.shields.io/badge/License-MIT-F4F4F5?style=for-the-badge&logoColor=000)](LICENSE)
[![Sponsors](https://img.shields.io/badge/Sponsors-Accepted%20%E2%9D%A4-EC4899?style=for-the-badge)](#support--sponsors)

<br />

[🌐 **Open Live App (Instant)**](https://ganesh-970.github.io/Vault-Zero/) · [📥 **Download v2.0.0**](#-one-click-downloads-v200) · [🎬 **20s Promo Video**](#-20-second-overview) · [❤️ **Sponsor**](#support--sponsors)

</div>

---

## 📥 One-Click Downloads (`v2.0.0`)

Use the **instant live web app** on *any* device, or download the native installer below directly from [**Release v2.0.0**](https://github.com/Ganesh-970/Vault-Zero/releases/latest):

| Platform | Direct Download | How to Install |
|---|---|---|
| **🌐 Web (Recommended — Works Everywhere)** | [**Open Live Website →**](https://ganesh-970.github.io/Vault-Zero/) | No download needed. Works on Windows, Mac, Linux, Android & iOS. |
| **🪟 Windows 10/11 (`.exe`)** | [**Download `.exe` Installer**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_x64-setup.exe) | Run installer → if SmartScreen warns, click *More info → Run anyway*. |
| **🪟 Windows (`.msi`)** | [**Download `.msi` Installer**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_x64_en-US.msi) | Standard Windows MSI package. |
| **🍎 macOS (Apple Silicon)** | [**Download `.dmg`**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_aarch64.dmg) | Open `.dmg` and drag **VaultZero** to Applications. |
| **🤖 Android (`.apk`)** | [**Download `.apk`**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero-Android.apk) | Allow *"Install unknown apps"* once, then open APK. Auto-Sync starts **OFF**. |
| **🐧 Linux (`.AppImage`)** | [**Download `.AppImage`**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_amd64.AppImage) | `chmod +x VaultZero_*.AppImage && ./VaultZero_*.AppImage` |
| **🐧 Linux (`.deb`)** | [**Download `.deb`**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero_2.0.0_amd64.deb) | `sudo dpkg -i VaultZero_*.deb` |
| **📱 iPhone / iPad (iOS)** | [**Install Free iOS App (PWA)**](https://ganesh-970.github.io/Vault-Zero/) | Open in **Safari → Share → Add to Home Screen** (free, no App Store fees). |
| **📦 Web / PWA Offline Bundle** | [**Download `.zip`**](https://github.com/Ganesh-970/Vault-Zero/releases/download/v2.0.0/VaultZero-Web-PWA.zip) | Self-host anywhere for ₹0 (Cloudflare Pages, Vercel, GitHub Pages). |

> **Why all native apps always stay up-to-date:** Every desktop (`.exe`/`.dmg`/`.AppImage`) and mobile (`.apk`) app loads our verified live HTTPS site (`https://ganesh-970.github.io/Vault-Zero/`), eliminating blank-screen bugs and giving you instant updates with zero re-downloads.
>
> **Why iOS uses the free PWA instead of `.ipa`:** Apple requires a paid Developer certificate (\$99/yr) to distribute signed `.ipa` files. Sponsors help us publish official Apple App Store & Google Play Store apps!

---

## 🎬 20-Second Overview

<div align="center">
  <img src="assets/vaultzero-promo.gif" alt="VaultZero 20-second demo animation" width="88%" />
  <br />
  <sub>
    <a href="assets/vaultzero-promo-20s.mp4">▶️ Watch/download full HD 20-sec promo video (<code>vaultzero-promo-20s.mp4</code>, 1280×720)</a>
  </sub>
</div>

---

## ✨ Features

| Feature | Details |
|---|---|
| **🔑 Simple Email & Password Auth** | Returning users sign in with **Email + Password**. New users click **Create Account** and enter **Full Name + Email + Password** (no Google Sign-In, no OTP friction). |
| **☁️ Unified Free Cloud Pool (42 GB+)** | Combines **Google Drive (15 GB)** + **Cloudflare R2 (10 GB)** + **Backblaze B2 (10 GB)** + **OneDrive (5 GB)** + **Dropbox (2 GB)** into one drive — **₹0 cost**. |
| **🔐 Optional Locked Safe** | Extra-private zero-knowledge folder protected by **Argon2id (WASM) + AES-256-GCM** and a **24-word Recovery Key**. Filenames & bytes encrypted client-side; auto-locks on inactivity. |
| **⚡ Blazing Speed** | Parallel 512 KB chunk streaming + **L1 RAM / L2 IndexedDB instant cache** (`< 1 ms` opens, `SHA-256` verified). Includes built-in live Speed Benchmark. |
| **📱 Mobile Auto-Sync (Default OFF)** | On Android & iOS, toggle ON only if you want it. Customize **Photos, Videos (max MB), Documents, Other Files**, Wi-Fi only, charging only, target cloud & optional Safe routing. |
| **📡 VaultDrop P2P** | Serverless **WebRTC** AirDrop-style file transfer at full LAN speed — zero cloud quota used. |
| **🛠️ Space & Backup Tools** | **Duplicate Finder (SHA-256)**, opt-in **WebP Photo Compressor**, **2-Copy Redundancy**, **Folder-to-ZIP download**, nested folder uploads & encrypted **`.vzbackup`** snapshots. |
| **🔗 Zero-Knowledge Share Links** | Recipient viewer decrypts files using the URL `#fragment` key — never sent to any server. |

---

## 🏗️ Project Structure

```text
Vault-Zero/
├── apps/
│   ├── web/        # React + Vite + TypeScript + Tailwind v4 + PWA
│   ├── desktop/    # Tauri v2 shell (Windows .exe/.msi, macOS .dmg, Linux .AppImage/.deb)
│   └── mobile/     # Expo React Native shell (Android .apk + customizable Auto-Sync)
├── assets/         # Hero banner, icons, 20-second promo MP4 & looping GIF
└── .github/
    ├── FUNDING.yml # GitHub Sponsors config
    └── workflows/  # Automated CI/CD for Releases & GitHub Pages
```

---

## 🚀 Run Locally (₹0)

```bash
git clone https://github.com/Ganesh-970/Vault-Zero.git
cd Vault-Zero
npm run install:web
npm run dev
```

Open `http://localhost:5173`. Click **Create Account** (Name, Email, Password) to start!

---

## ❤️ Support & Sponsors

**Sponsors are warmly accepted!** Vault-Zero is open source (MIT) and built on a **₹0 budget**.
Your sponsorship helps fund **Google Play (\$25)**, **Apple Developer (\$99/yr)**, and **code-signing certificates** for Windows & macOS.

<div align="center">

[![Sponsor Ganesh-970](https://img.shields.io/badge/Sponsor%20on%20GitHub-%E2%9D%A4%20Donate-EC4899?style=for-the-badge&logo=githubsponsors)](https://github.com/sponsors/Ganesh-970)

*Want to sponsor Vault-Zero? Open an issue labeled `sponsor` or click the Sponsor button above.*

</div>

---

## 🔒 Security & License

- See [SECURITY.md](SECURITY.md) for cryptographic architecture and vulnerability reporting.
- Licensed under [MIT](LICENSE) © 2026 [@Ganesh-970](https://github.com/Ganesh-970).
