export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const value = bytes / Math.pow(k, i);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatSpeed(mbps?: number): string {
  if (!mbps || !isFinite(mbps)) return '—';
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(1)} GB/s`;
  if (mbps >= 10) return `${Math.round(mbps)} MB/s`;
  if (mbps >= 0.1) return `${mbps.toFixed(1)} MB/s`;
  return `${Math.max(1, Math.round(mbps * 1024))} KB/s`;
}

export function formatDate(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function triggerBrowserDownload(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const blob = new Blob([bytes as BlobPart], { type: mimeType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Generate a sleek, minimalist dark-mode viral "Bye-Bye Cloud Fees" share card PNG */
export function generateViralCardDataUrl(params: {
  totalFreeGB: number;
  cloudsConnected: number;
  savedPerYearINR: number;
  savedPerYearUSD: number;
  peakSpeedMBps: number;
  fileCount: number;
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Deep obsidian minimalist gradient
  const grad = ctx.createLinearGradient(0, 0, 1200, 630);
  grad.addColorStop(0, '#09090B');
  grad.addColorStop(1, '#11131A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle top glow
  const glow = ctx.createRadialGradient(950, 110, 40, 950, 110, 460);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 630);

  // Hairline frame
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 1128, 558);

  // Brand mark
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(92, 98, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '600 28px Inter, -apple-system, sans-serif';
  ctx.fillText('VaultZero', 114, 108);

  // Headline
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 62px Inter, -apple-system, sans-serif';
  ctx.fillText(`I stopped paying for cloud storage.`, 82, 232);
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '400 28px Inter, -apple-system, sans-serif';
  ctx.fillText(
    `${params.totalFreeGB} GB unified free cloud · AES-256-GCM encrypted · Optional Locked Safe`,
    82,
    284
  );

  // Stat cards
  const stats = [
    { label: 'UNIFIED FREE POOL', value: `${params.totalFreeGB} GB`, sub: `${params.cloudsConnected} clouds merged` },
    { label: 'SAVED EVERY YEAR', value: `₹${params.savedPerYearINR.toLocaleString()}`, sub: `~$${params.savedPerYearUSD}/yr vs paid plans` },
    { label: 'MEASURED SPEED', value: params.peakSpeedMBps >= 1000 ? `${(params.peakSpeedMBps / 1000).toFixed(1)} GB/s` : `${Math.round(params.peakSpeedMBps)} MB/s`, sub: 'parallel chunks + instant cache' },
  ];

  stats.forEach((s, i) => {
    const x = 82 + i * 354;
    const y = 348;
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, y, 326, 152);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 326, 152);

    ctx.fillStyle = '#71717A';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(s.label, x + 26, y + 40);

    ctx.fillStyle = i === 1 ? '#10B981' : '#F4F4F5';
    ctx.font = '700 46px Inter, -apple-system, sans-serif';
    ctx.fillText(s.value, x + 26, y + 98);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '400 18px Inter, -apple-system, sans-serif';
    ctx.fillText(s.sub, x + 26, y + 130);
  });

  // Footer
  ctx.fillStyle = '#71717A';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(`Mac · Windows · Android · iOS · Web  |  ₹0 Subscription Forever`, 82, 558);

  return canvas.toDataURL('image/png');
}
