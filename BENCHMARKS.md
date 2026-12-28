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
| **Methodology** | Median of 7 iterations per payload size (3 iterations per Argon2id profile, 5 for ZIP) |

---

## Measured Results

### 1. Client-Side Crypto & Integrity (`crypto.subtle`)

| Payload Size | AES-256-GCM Encrypt | AES-256-GCM Decrypt | SHA-256 Digest |
|---|---|---|---|
| **1 MB** | `0.89 ms` (**1,118 MB/s**) | `1.01 ms` (**993 MB/s**) | `0.96 ms` (**1,046 MB/s**) |
| **4 MB** | `3.48 ms` (**1,149 MB/s**) | `3.58 ms` (**1,116 MB/s**) | `3.78 ms` (**1,059 MB/s**) |
| **16 MB** | `14.93 ms` (**1,072 MB/s**) | `14.70 ms` (**1,089 MB/s**) | `14.72 ms` (**1,087 MB/s**) |

### 2. Chunked Roundtrip & ZIP

| Operation | Median Time | Measured Throughput | Notes |
|---|---|---|---|
| **4 MB Chunked Encrypt + Decrypt (8 × 512 KB parallel)** | `7.23 ms` | **554 MB/s** | Full roundtrip in memory (excludes network & IndexedDB I/O) |
| **`fflate` ZIP Packing (4 MB, level 1)** | `119.16 ms` | **33.6 MB/s** | Incompressible pseudo-random payload (real text/docs compress faster) |

### 3. Argon2id Parameter Comparison (WASM, `hash-wasm`)

| Memory | Iterations | Parallelism | Median Unlock Time (Desktop) | Relative Cost | Status |
|---|---|---|---|---|---|
| **16 MB** | **2** | 1 | **`33.21 ms`** | `1.0×` | **Current Vault-Zero Locked Safe** |
| 32 MB | 2 | 1 | `67.99 ms` | `2.0×` | Candidate mobile/desktop balance |
| 64 MB | 2 | 1 | `125.96 ms` | `3.8×` | Strong desktop profile |
| 64 MB | 3 | 1 | `180.27 ms` | `5.4×` | Strong desktop / OWASP-aligned baseline |

#### Why `16 MB / 2 iters` Today?
- **Cross-device reliability:** Vault-Zero runs inside browser tabs, iOS Safari PWAs, and Android WebViews where WASM linear memory allocation of 64 MB can cause lag spikes or tab kills on older/budget phones.
- **Responsive UX:** `33 ms` on desktop feels instantaneous while still enforcing memory-hard resistance compared to plain SHA-256.
- **Trade-off & Roadmap:** On desktop-class hardware, `64 MB / 3 iters` (`180 ms`) offers substantially higher brute-force cost against GPU/ASIC attackers and remains fast to unlock. Storing per-Safe KDF parameters in `SafeMeta` will let Vault-Zero offer an optional higher-cost desktop profile in a future update without breaking existing Safes.

---

## Reproduce on Your Machine

```bash
npm run benchmark
```

GitHub Actions CI (`.github/workflows/ci.yml`) also runs this benchmark on every push to `main` and every pull request so regressions are caught automatically.
