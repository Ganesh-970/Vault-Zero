import React, { useRef, useState } from 'react';
import { Radio, Upload, Copy, Check, ArrowRight, ShieldCheck, Zap } from 'lucide-react';
import { formatBytes, formatSpeed, triggerBrowserDownload } from '../lib/utils';

const CHUNK_BYTES = 16 * 1024; // 16 KB WebRTC safe data channel chunk

/**
 * VaultDrop — Serverless WebRTC P2P AirDrop-style file transfer.
 * Zero cloud storage used, ₹0 server cost, direct LAN/internet encrypted DTLS stream.
 */
export const VaultDropView: React.FC = () => {
  const [role, setRole] = useState<'send' | 'receive'>('send');
  const [status, setStatus] = useState('Idle — choose Send or Receive to create a direct P2P tunnel.');
  const [offerCode, setOfferCode] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [remoteInput, setRemoteInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [connected, setConnected] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; speedMBps: number; bytes: number; total: number } | null>(null);
  const [copied, setCopied] = useState<'offer' | 'answer' | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const rxMetaRef = useRef<{ name: string; mime: string; size: number } | null>(null);
  const rxChunksRef = useRef<Uint8Array[]>([]);
  const rxStartRef = useRef<number>(0);

  const reset = () => {
    dcRef.current?.close();
    pcRef.current?.close();
    pcRef.current = null;
    dcRef.current = null;
    setConnected(false);
    setOfferCode('');
    setAnswerCode('');
    setRemoteInput('');
    setProgress(null);
    setStatus('Idle — choose Send or Receive.');
  };

  const makePC = () => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnected(true);
        setStatus('Direct encrypted P2P tunnel connected! Send files at full Wi-Fi speed.');
      }
    };
    pcRef.current = pc;
    return pc;
  };

  const waitIceComplete = (pc: RTCPeerConnection) =>
    new Promise<void>((resolve) => {
      if (pc.iceGatheringState === 'complete') return resolve();
      const timeout = setTimeout(resolve, 2500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });

  const handleCreateOffer = async () => {
    reset();
    const pc = makePC();
    const dc = pc.createDataChannel('vaultdrop', { ordered: true });
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      setConnected(true);
      setStatus('P2P tunnel open! Pick any file to beam directly.');
    };
    dcRef.current = dc;
    setStatus('Creating encrypted WebRTC offer…');
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceComplete(pc);
    const code = btoa(JSON.stringify(pc.localDescription));
    setOfferCode(code);
    setStatus('Share this Offer Code with the receiving device, then paste their Answer Code below.');
  };

  const handleAcceptAnswer = async () => {
    if (!pcRef.current || !remoteInput.trim()) return;
    try {
      const desc = JSON.parse(atob(remoteInput.trim())) as RTCSessionDescriptionInit;
      await pcRef.current.setRemoteDescription(desc);
      setStatus('Connecting directly over WebRTC…');
    } catch {
      setStatus('Invalid Answer Code — check you copied the full text.');
    }
  };

  const handleAcceptOffer = async () => {
    reset();
    if (!remoteInput.trim()) return;
    try {
      const pc = makePC();
      pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        dc.binaryType = 'arraybuffer';
        dcRef.current = dc;
        dc.onopen = () => {
          setConnected(true);
          setStatus('Connected! Waiting for sender to beam a file…');
        };
        dc.onmessage = (msg) => {
          if (typeof msg.data === 'string') {
            const parsed = JSON.parse(msg.data) as { type: string; name: string; mime: string; size: number };
            if (parsed.type === 'meta') {
              rxMetaRef.current = { name: parsed.name, mime: parsed.mime, size: parsed.size };
              rxChunksRef.current = [];
              rxStartRef.current = performance.now();
              setStatus(`Receiving ${parsed.name} (${formatBytes(parsed.size)})…`);
            } else if (parsed.type === 'done' && rxMetaRef.current) {
              const totalLen = rxChunksRef.current.reduce((s, c) => s + c.byteLength, 0);
              const merged = new Uint8Array(totalLen);
              let off = 0;
              for (const c of rxChunksRef.current) {
                merged.set(c, off);
                off += c.byteLength;
              }
              triggerBrowserDownload(merged, rxMetaRef.current.name, rxMetaRef.current.mime);
              setStatus(`Received & saved ${rxMetaRef.current.name}!`);
              rxMetaRef.current = null;
            }
          } else {
            const chunk = new Uint8Array(msg.data as ArrayBuffer);
            rxChunksRef.current.push(chunk);
            const meta = rxMetaRef.current;
            if (meta) {
              const got = rxChunksRef.current.reduce((s, c) => s + c.byteLength, 0);
              const sec = Math.max(0.005, (performance.now() - rxStartRef.current) / 1000);
              setProgress({
                pct: Math.min(100, Math.round((got / meta.size) * 100)),
                bytes: got,
                total: meta.size,
                speedMBps: got / (1024 * 1024) / sec,
              });
            }
          }
        };
      };
      const desc = JSON.parse(atob(remoteInput.trim())) as RTCSessionDescriptionInit;
      await pc.setRemoteDescription(desc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceComplete(pc);
      setAnswerCode(btoa(JSON.stringify(pc.localDescription)));
      setStatus('Send this Answer Code back to the sender to start instant P2P transfer.');
    } catch {
      setStatus('Invalid Offer Code — check you copied the full text.');
    }
  };

  const handleSendFile = async () => {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open' || !selectedFile) return;
    const bytes = new Uint8Array(await selectedFile.arrayBuffer());
    const start = performance.now();
    dc.send(JSON.stringify({ type: 'meta', name: selectedFile.name, mime: selectedFile.type || 'application/octet-stream', size: bytes.byteLength }));
    for (let off = 0; off < bytes.byteLength; off += CHUNK_BYTES) {
      while (dc.bufferedAmount > 2 * 1024 * 1024) {
        await new Promise((r) => setTimeout(r, 10));
      }
      const slice = bytes.subarray(off, Math.min(bytes.byteLength, off + CHUNK_BYTES));
      dc.send(slice);
      const done = off + slice.byteLength;
      const sec = Math.max(0.005, (performance.now() - start) / 1000);
      setProgress({
        pct: Math.round((done / bytes.byteLength) * 100),
        bytes: done,
        total: bytes.byteLength,
        speedMBps: done / (1024 * 1024) / sec,
      });
    }
    dc.send(JSON.stringify({ type: 'done' }));
    setStatus(`Sent ${selectedFile.name} directly over P2P!`);
  };

  /** Local same-browser WebRTC loopback benchmark so anyone can feel instant DTLS streaming */
  const handleLoopbackTest = async () => {
    setStatus('Testing live WebRTC DTLS encrypted loopback (1 MB)…');
    const pc1 = new RTCPeerConnection();
    const pc2 = new RTCPeerConnection();
    pc1.onicecandidate = (e) => e.candidate && pc2.addIceCandidate(e.candidate);
    pc2.onicecandidate = (e) => e.candidate && pc1.addIceCandidate(e.candidate);

    const size = 1024 * 1024;
    const payload = new Uint8Array(size);
    let received = 0;
    const t0 = performance.now();

    pc2.ondatachannel = (ev) => {
      ev.channel.binaryType = 'arraybuffer';
      ev.channel.onmessage = (m) => {
        received += (m.data as ArrayBuffer).byteLength;
        const sec = Math.max(0.002, (performance.now() - t0) / 1000);
        setProgress({
          pct: Math.round((received / size) * 100),
          bytes: received,
          total: size,
          speedMBps: received / (1024 * 1024) / sec,
        });
        if (received >= size) {
          setStatus(`WebRTC P2P loopback verified! 1 MB beamed at ${formatSpeed(received / (1024 * 1024) / sec)} (zero server).`);
          pc1.close();
          pc2.close();
        }
      };
    };

    const dc1 = pc1.createDataChannel('loopback');
    dc1.binaryType = 'arraybuffer';
    dc1.onopen = () => {
      for (let off = 0; off < size; off += CHUNK_BYTES) {
        dc1.send(payload.subarray(off, Math.min(size, off + CHUNK_BYTES)));
      }
    };
    const offer = await pc1.createOffer();
    await pc1.setLocalDescription(offer);
    await pc2.setRemoteDescription(offer);
    const answer = await pc2.createAnswer();
    await pc2.setLocalDescription(answer);
    await pc1.setRemoteDescription(answer);
  };

  const copyCode = async (which: 'offer' | 'answer', val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopied(which);
    setTimeout(() => setCopied(null), 1600);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 max-w-3xl space-y-6 animate-fade-in">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-[22px] font-semibold tracking-tight flex items-center gap-2">
            <Radio className="w-5 h-5 text-[var(--emerald)]" />
            VaultDrop P2P
          </h1>
          <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[var(--emerald)]">
            0 CLOUD · ₹0
          </span>
        </div>
        <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">
          Beam files straight between Mac, Windows, Android & iOS at full Wi-Fi speed using
          encrypted WebRTC — <strong>no file size limit, zero cloud quota used</strong>.
        </p>
      </div>

      {/* Role tabs */}
      <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] w-fit">
        <button
          onClick={() => {
            setRole('send');
            reset();
          }}
          className={`h-8.5 px-4 rounded-lg text-[13px] font-medium transition-colors ${
            role === 'send' ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]' : 'text-[var(--fg-subtle)]'
          }`}
        >
          Send a File
        </button>
        <button
          onClick={() => {
            setRole('receive');
            reset();
          }}
          className={`h-8.5 px-4 rounded-lg text-[13px] font-medium transition-colors ${
            role === 'receive' ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]' : 'text-[var(--fg-subtle)]'
          }`}
        >
          Receive a File
        </button>
      </div>

      <div className="surface rounded-2xl p-5 space-y-4">
        <div className="text-[12.5px] text-[var(--fg-muted)] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0" />
          <span>{status}</span>
        </div>

        {role === 'send' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCreateOffer}
                className="h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5"
              >
                1. Create Room Offer <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleLoopbackTest}
                className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5 text-[var(--emerald)]" /> Test Live P2P Speed
              </button>
            </div>

            {offerCode && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px] text-[var(--fg-muted)]">
                  <span>Share this Offer Code with receiver:</span>
                  <button
                    onClick={() => copyCode('offer', offerCode)}
                    className="flex items-center gap-1 text-[var(--emerald)] font-medium"
                  >
                    {copied === 'offer' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied === 'offer' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <textarea readOnly rows={3} value={offerCode} className="w-full p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono text-[10.5px] text-[var(--fg-muted)]" />

                <div className="flex gap-2 pt-2">
                  <input
                    value={remoteInput}
                    onChange={(e) => setRemoteInput(e.target.value)}
                    placeholder="2. Paste receiver's Answer Code here…"
                    className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-mono"
                  />
                  <button onClick={handleAcceptAnswer} className="h-9 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium">
                    Connect
                  </button>
                </div>
              </div>
            )}

            {connected && (
              <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="text-[12.5px] text-[var(--fg-muted)]"
                />
                <button
                  disabled={!selectedFile}
                  onClick={handleSendFile}
                  className="h-9 px-4 rounded-lg bg-[var(--emerald)] text-black text-[12.5px] font-semibold flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" /> Beam Directly
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              rows={3}
              value={remoteInput}
              onChange={(e) => setRemoteInput(e.target.value)}
              placeholder="1. Paste sender's Offer Code here…"
              className="w-full p-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] font-mono text-[11px]"
            />
            <button
              onClick={handleAcceptOffer}
              className="h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium"
            >
              2. Generate Answer Code
            </button>
            {answerCode && (
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-[11.5px] text-[var(--fg-muted)]">
                  <span>Send this Answer Code back to sender:</span>
                  <button
                    onClick={() => copyCode('answer', answerCode)}
                    className="flex items-center gap-1 text-[var(--emerald)] font-medium"
                  >
                    {copied === 'answer' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied === 'answer' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <textarea readOnly rows={3} value={answerCode} className="w-full p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono text-[10.5px] text-[var(--fg-muted)]" />
              </div>
            )}
          </div>
        )}

        {progress && (
          <div className="space-y-1.5 pt-3 border-t border-[var(--border)]">
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-active)] overflow-hidden">
              <div
                className="h-full bg-[var(--emerald)] transition-all"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-[var(--fg-subtle)] tabular">
              <span>{formatBytes(progress.bytes)} / {formatBytes(progress.total)}</span>
              <span className="text-[var(--emerald)]">{formatSpeed(progress.speedMBps)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
