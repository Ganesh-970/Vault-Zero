<div align="center">

<img src="assets/banner.png" alt="VaultZero — Encrypted Multi-Cloud Vault" width="100%" />

<br />

# Vault-Zero

**One minimalist, blazing-fast, encrypted vault combining all your free clouds.**
<br />
*Zero subscription · ₹0 forever · Optional zero-knowledge Locked Safe · Customizable mobile auto-sync*

<br />

[![Release](https://img.shields.io/github/v/release/Ganesh-970/Vault-Zero?style=for-the-badge&color=10B981&label=Latest%20Release)](https://github.com/Ganesh-970/Vault-Zero/releases/latest)
[![Cost](https://img.shields.io/badge/Price-%E2%82%B90%20Forever-10B981?style=for-the-badge)](https://github.com/Ganesh-970/Vault-Zero)
[![Security](https://img.shields.io/badge/Encryption-Argon2id%20%2B%20AES--256--GCM-818CF8?style=for-the-badge)](SECURITY.md)
[![License](https://img.shields.io/badge/License-MIT-F4F4F5?style=for-the-badge&logoColor=000)](LICENSE)
[![Sponsors](https://img.shields.io/badge/Sponsors-Accepted%20%E2%9D%A4-EC4899?style=for-the-badge)](#support--sponsors)

<br />

[📥 **Download Now**](#-download-for-every-device) · [🌐 **Try Live Web App**](https://ganesh-970.github.io/Vault-Zero/) · [🎬 **20s Promo Video**](#-20-second-overview) · [❤️ **Sponsor**](#support--sponsors)

</div>

---

## 🎬 20-Second Overview

<div align="center">
  <img src="assets/vaultzero-promo.gif" alt="VaultZero 20-second demo animation" width="88%" />
  <br />
  <sub>
    <a href="assets/vaultzero-promo-20s.mp4">▶️ Download full HD 20-sec promo video (<code>vaultzero-promo-20s.mp4</code>, 1280×720)</a>
  </sub>
</div>

---

## 📥 Download for Every Device

Grab the latest installers directly from [**GitHub Releases**](https://github.com/Ganesh-970/Vault-Zero/releases/latest).
*(Every tagged release automatically compiles native binaries on GitHub Actions CI for ₹0.)*

| Platform | File / Method | Download | Notes |
|---|---|---|---|
| **Windows (10/11)** | `.exe` / `.msi` installer | [Windows Installer →](https://github.com/Ganesh-970/Vault-Zero/releases/latest) | Lightweight Tauri v2 desktop app (~10 MB) |
| **macOS (Apple Silicon & Intel)** | `.dmg` installer | [macOS Disk Image →](https://github.com/Ganesh-970/Vault-Zero/releases/latest) | Native Tauri v2 build (`aarch64` / `x64`) |
| **Android (8+)** | `.apk` package | [Android APK →](https://github.com/Ganesh-970/Vault-Zero/releases/latest) | Enable *"Install unknown apps"* once; Auto-Sync starts **OFF** |
| **Linux** | `.AppImage` / `.deb` | [Linux Package →](https://github.com/Ganesh-970/Vault-Zero/releases/latest) | Universal Linux desktop bundle |
| **iOS (iPhone / iPad)** | Installable PWA (Free) | [**Open & Install PWA →**](https://ganesh-970.github.io/Vault-Zero/) | Open in Safari → **Share → Add to Home Screen** (no ₹8,300/yr App Store fee!) |
| **Web (Any Browser)** | Instant Cloud/Local Zip | [**Launch Web App →**](https://ganesh-970.github.io/Vault-Zero/) | Also attached as `VaultZero-Web-PWA.zip` in Releases |

> **Why no `.ipa` for iOS?** Apple requires a paid Developer certificate (\$99/yr) to distribute signed `.ipa` files. Our installable **PWA** gives iPhone/iPad users the full minimalist app experience for **₹0**. Sponsors help unlock official Apple App Store & Google Play Store listings!

---

## ✨ Why Vault-Zero?

| Feature | What It Does |
|---|---|
| **☁️ Unified Free Cloud Pool (42 GB+)** | Merges **Google Drive (15 GB)** + **Cloudflare R2 (10 GB)** + **Backblaze B2 (10 GB)** + **OneDrive (5 GB)** + **Dropbox (2 GB)** into one seamless drive — **₹0 hosting cost**. |
| **🔐 Best-of-Both Security** | Easy **Email + 4-Digit OTP + Password** login (optional free EmailJS delivery) **plus** an optional **Locked Safe** protected by **Argon2id (WASM) + AES-256-GCM** and a **24-word Recovery Key**. Filenames & file bytes are encrypted before upload; Safe auto-locks on inactivity. |
| **⚡ Shockingly Fast Speed** | Parallel 512 KB chunk uploads/downloads + **L1 RAM / L2 IndexedDB instant cache** (`< 1 ms` repeat opens, `SHA-256` verified). Built-in live Speed Benchmark! |
| **📱 Mobile Auto-Sync (Default OFF)** | On Android & iOS, toggle Auto-Sync **ON** only if you want it. Customize **Photos, Videos (max MB cap), Documents, Other Files**, Wi-Fi only, charging only, target cloud, and optional Locked Safe routing. |
| **📡 VaultDrop P2P** | Serverless **WebRTC** AirDrop-style file transfer between Mac, Windows, Android & iOS at full LAN speed — **zero cloud quota used**. |
| **🛠️ Space & Backup Tools** | **Smart Duplicate Finder (SHA-256)**, opt-in **WebP Photo Compressor**, **2-Copy Redundancy**, **Folder-to-ZIP download**, nested folder uploads, and encrypted **`.vzbackup`** export/restore. |
| **🔗 Zero-Knowledge Share Links** | Public recipient viewer where the decryption key lives strictly inside the URL `#fragment` — servers never see the key. |
| **🔄 Cross-Device Sync** | Encrypted `vaultzero-index.enc` Push/Pull sync for Google Drive (`drive.file` scope). |

---

## 🏗️ Project Architecture

```text
Vault-Zero/
├── apps/
│   ├── web/        # Phase 1 — React + Vite + TypeScript + Tailwind v4 + PWA
│   ├── desktop/    # Phase 2 — Tauri v2 native shell (Windows .exe, macOS .dmg, Linux)
│   └── mobile/     # Phase 3 — Expo React Native shell (Android .apk + Auto-Sync engine)
├── assets/         # Banner, icons, and 20-second promo video / looping GIF
└── .github/
    ├── FUNDING.yml # GitHub Sponsors configuration
    └── workflows/  # Free CI/CD builds for Web, Windows, macOS, Linux, and Android
```

---

## 🚀 Run Locally (₹0)

```bash
git clone https://github.com/Ganesh-970/Vault-Zero.git
cd Vault-Zero
npm run install:web
npm run dev
```

Open `http://localhost:5173`, enter your email, verify the **4-digit OTP**, and set your password (optional free EmailJS keys can be added inside **Email setup** to send real inbox OTP emails for ₹0).

---

## ❤️ Support & Sponsors

**Sponsors are warmly accepted!** Vault-Zero is free, open source (MIT), and built on a **₹0 budget**.
Your sponsorship helps fund:
- Official **Google Play Store** (\$25 one-time) & **Apple App Store** (\$99/yr) publishing fees
- Code-signing certificates for Windows `.exe` & macOS `.dmg` (eliminating "unverified publisher" warnings)
- Faster global relay servers & continued open-source development

<div align="center">

[![Sponsor Ganesh-970](https://img.shields.io/badge/Sponsor%20on%20GitHub-%E2%9D%A4%20Donate-EC4899?style=for-the-badge&logo=githubsponsors)](https://github.com/sponsors/Ganesh-970)

*Want to sponsor Vault-Zero (company logo in README, UPI/PayPal, or custom tier)? Open an issue labeled `sponsor` or reach out via GitHub!*

</div>

---

## 🔒 Security & License

- See [SECURITY.md](SECURITY.md) for our cryptographic design and vulnerability disclosure process.
- Released under the [MIT License](LICENSE). Built with ❤️ by [@Ganesh-970](https://github.com/Ganesh-970).
