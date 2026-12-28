// Reproducible real performance benchmark for Vault-Zero (no simulated or marketing numbers).
// Run: npm run benchmark

import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { argon2id } = require('../apps/web/node_modules/hash-wasm');
const { zipSync } = require('../apps/web/node_modules/fflate');

const subtle = webcrypto.subtle;
const ITERATIONS = 7;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function fillBytes(size) {
  const buf = new Uint8Array(size);
  for (let i = 0; i < size; i += 4) {
    buf[i] = (i * 31) & 255;
    buf[i + 1] = (i * 17 + 7) & 255;
    buf[i + 2] = (i * 13 + 91) & 255;
    buf[i + 3] = (i >> 8) & 255;
  }
  return buf;
}

async function benchAesAndHash(sizeMB) {
  const bytes = sizeMB * 1024 * 1024;
  const payload = fillBytes(bytes);
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

  const encMs = [];
  const decMs = [];
  const hashMs = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const t0 = performance.now();
    const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
    encMs.push(performance.now() - t0);

    const t1 = performance.now();
    await subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    decMs.push(performance.now() - t1);

    const t2 = performance.now();
    await subtle.digest('SHA-256', payload);
    hashMs.push(performance.now() - t2);
  }

  const mEnc = median(encMs);
  const mDec = median(decMs);
  const mHash = median(hashMs);

  return {
    sizeMB,
    encMs: mEnc,
    encMBps: sizeMB / (mEnc / 1000),
    decMs: mDec,
    decMBps: sizeMB / (mDec / 1000),
    hashMs: mHash,
    hashMBps: sizeMB / (mHash / 1000),
  };
}

async function benchChunked4MB() {
  const chunkSize = 512 * 1024;
  const sizeMB = 4;
  const payload = fillBytes(sizeMB * 1024 * 1024);
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const totalChunks = Math.ceil(payload.byteLength / chunkSize);

  const times = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const t0 = performance.now();
    const encrypted = await Promise.all(
      Array.from({ length: totalChunks }, async (_, idx) => {
        const iv = webcrypto.getRandomValues(new Uint8Array(12));
        const slice = payload.subarray(idx * chunkSize, Math.min(payload.byteLength, (idx + 1) * chunkSize));
        const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key, slice);
        return { iv, cipher };
      })
    );
    await Promise.all(encrypted.map((c) => subtle.decrypt({ name: 'AES-GCM', iv: c.iv }, key, c.cipher)));
    times.push(performance.now() - t0);
  }
  const med = median(times);
  return { ms: med, mbps: sizeMB / (med / 1000), chunks: totalChunks };
}

async function benchArgon2idProfile(memoryMB, iterations) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const times = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    await argon2id({
      password: 'BenchmarkPassword!2026',
      salt,
      parallelism: 1,
      iterations,
      memorySize: memoryMB * 1024,
      hashLength: 32,
      outputType: 'binary',
    });
    times.push(performance.now() - t0);
  }
  return { memoryMB, iterations, parallelism: 1, medianMs: Number(median(times).toFixed(2)) };
}

async function benchArgon2id() {
  return [
    await benchArgon2idProfile(16, 2),
    await benchArgon2idProfile(32, 2),
    await benchArgon2idProfile(64, 2),
    await benchArgon2idProfile(64, 3),
  ];
}

async function benchZip4MB() {
  const payload = fillBytes(4 * 1024 * 1024);
  const times = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    zipSync({ 'sample.bin': payload }, { level: 1 });
    times.push(performance.now() - t0);
  }
  const med = median(times);
  return { ms: med, mbps: 4 / (med / 1000) };
}

const results = {
  env: {
    node: process.version,
    os: `${os.platform()} ${os.release()} (${os.arch()})`,
    cpu: os.cpus()[0]?.model || 'unknown',
    cores: os.cpus().length,
    ramGB: (os.totalmem() / 1024 / 1024 / 1024).toFixed(1),
    iterations: ITERATIONS,
  },
  sizes: [await benchAesAndHash(1), await benchAesAndHash(4), await benchAesAndHash(16)],
  chunked4MB: await benchChunked4MB(),
  argon2idMs: await benchArgon2id(),
  zip4MB: await benchZip4MB(),
};

console.log(JSON.stringify(results, null, 2));
