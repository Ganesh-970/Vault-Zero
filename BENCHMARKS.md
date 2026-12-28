# Real Performance Benchmarks

All numbers below were **actually measured** by running `npm run benchmark` ([scripts/benchmark.mjs](scripts/benchmark.mjs)) — **not** simulated estimates or marketing claims.

> **Important distinction:** Local `AES-256-GCM` / `SHA-256` / RAM-cache numbers measure **on-device CPU & memory speed**, *not* internet download bandwidth. Real cloud upload/download speeds depend on your Wi-Fi/cellular connection, ISP routing, and external cloud provider API limits (Google Drive, OneDrive, R2, B2, Dropbox).

---

## Test Environment

| Spec | Value |
|---|---|
| **Runtime** | Node.js `v24.15.0` |
| **OS** | Windows `10.0.26300` (`x64`) |
| **CPU** | AMD Ryzen 7 7435HS (16 logical cores) |
| **RAM** | 15.8 GB |
| **Methodology** | Median of 7 iterations per payload size (5 iterations for Argon2id & ZIP) |

---

## Measured Results

### 1. Client-Side Crypto & Integrity (`crypto.subtle`)

| Payload Size | AES-256-GCM Encrypt | AES-256-GCM Decrypt | SHA-256 Digest |
|---|---|---|---|
| **1 MB** | `1.04 ms` (**960 MB/s**) | `0.96 ms` (**1,040 MB/s**) | `1.09 ms` (**919 MB/s**) |
| **4 MB** | `3.60 ms` (**1,111 MB/s**) | `3.55 ms` (**1,126 MB/s**) | `4.08 ms` (**980 MB/s**) |
| **16 MB** | `16.44 ms` (**973 MB/s**) | `15.12 ms` (**1,058 MB/s**) | `17.12 ms` (**935 MB/s**) |

### 2. Chunked Roundtrip, KDF & ZIP

| Operation | Median Time | Measured Throughput | Notes |
|---|---|---|---|
| **4 MB Chunked Encrypt + Decrypt (8 × 512 KB parallel)** | `7.24 ms` | **552 MB/s** | Full roundtrip in memory (excludes network & IndexedDB I/O) |
| **Argon2id (WASM, 16 MB RAM, 2 iters)** | `46.67 ms` | — | Used for Locked Safe & `.vzbackup` key derivation |
| **`fflate` ZIP Packing (4 MB, level 1)** | `248.60 ms` | **16.1 MB/s** | Incompressible pseudo-random payload (real text/docs compress faster) |

---

## Reproduce on Your Machine

```bash
npm run benchmark
```

GitHub Actions CI (`.github/workflows/ci.yml`) also runs this benchmark on every push to `main` and every pull request so regressions are caught automatically.
