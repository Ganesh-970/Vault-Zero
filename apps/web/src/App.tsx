import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Lock, Zap, Search } from 'lucide-react';
import type {
  AutoSyncConfig,
  AutoSyncLogEntry,
  CloudAccount,
  CloudProviderId,
  DeviceSession,
  FileItem,
  FolderItem,
  NavSection,
  SafeMeta,
  ShareRecord,
  StorageSettings,
  TransferJob,
  UserProfile,
} from './types';
import { decryptString, getOrCreateStandardKey } from './lib/crypto';
import {
  createDefaultCloudAccounts,
  downloadAndDecryptFile,
  encryptAndUploadFile,
  PROVIDER_META,
} from './lib/cloudEngine';
import {
  pullEncryptedIndexFromGoogleDrive,
  pushEncryptedIndexToGoogleDrive,
} from './lib/cloudAdapters';
import {
  detectFileConflict,
  dismissConflict,
  recordConflict,
  resolveFileConflict,
  type ConflictResolution,
  type SyncConflict,
} from './lib/syncReliability';
import { clearAllL1Cache, clearSafeFromL1, deleteFileChunks } from './lib/storage';
import { loadUserVault, saveUserVault } from './lib/userDb';
import {
  apiDeleteFile,
  apiDeleteFolder,
  apiFetchVaultSnapshot,
  apiLogout,
  apiPutSafeMeta,
  apiUpsertFile,
  apiUpsertFolder,
  getApiBaseUrl,
  getSessionToken,
} from './lib/apiClient';
import { downloadFilesAsZip } from './lib/zip';
import { formatBytes, triggerBrowserDownload } from './lib/utils';

import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { FileBrowser } from './components/FileBrowser';
import { PreviewModal } from './components/PreviewModal';
import { ShareModal } from './components/ShareModal';
import { ShareRecipientView } from './components/ShareRecipientView';
import { LockedSafeGate } from './components/LockedSafeView';
import { CloudsView } from './components/CloudsView';
import { AutoSyncView } from './components/AutoSyncView';
import { StorageToolsView } from './components/StorageToolsView';
import { VaultDropView } from './components/VaultDropView';
import { ViralHubView } from './components/ViralHubView';
import { SharedLinksView } from './components/SharedLinksView';
import { UploadToast } from './components/UploadToast';
import { NewFolderModal } from './components/Modals';
import { ShortcutsModal } from './components/ShortcutsModal';

const GLOBAL_KEYS = {
  user: 'vz_active_user_v3',
  theme: 'vz_theme_v1',
};

const DEFAULT_AUTO_SYNC: AutoSyncConfig = {
  enabled: false, // STRICTLY OFF BY DEFAULT
  categories: { photos: true, videos: false, documents: true, otherFiles: false },
  wifiOnly: true,
  chargingOnly: false,
  maxVideoSizeMB: 500,
  targetCloud: 'auto',
  destinationFolder: '/Camera Uploads',
  autoEncryptToSafe: false,
  deleteLocalAfterUpload: false,
  backgroundIntervalMin: 15,
};

const DEFAULT_SETTINGS: StorageSettings = {
  compressPhotos: false,
  compressQuality: 0.8,
  redundancyEnabled: false,
  safeAutoLockMin: 5,
};

const defaultDevices = (): DeviceSession[] => [
  {
    id: 'dev_cur',
    name: 'Current Browser Session',
    platform: navigator.platform || 'Web',
    lastActiveAt: Date.now(),
    isCurrent: true,
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** One-time purge of legacy un-scoped global storage & old chunk DB so no stale data ever leaks */
function purgeLegacySharedData() {
  const legacyKeys = [
    'vz_user_v1',
    'vz_files_v1',
    'vz_folders_v1',
    'vz_clouds_v1',
    'vz_shares_v1',
    'vz_autosync_v1',
    'vz_synclog_v1',
    'vz_settings_v1',
    'vz_devices_v1',
    'vz_safe_meta_v1',
    'vz_seeded_v1',
    'vz_last_idx_sync_v1',
    'vz_standard_device_key_v1',
  ];
  for (const k of legacyKeys) localStorage.removeItem(k);
  try {
    if (!localStorage.getItem('vz_purged_v3')) {
      indexedDB.deleteDatabase('vaultzero_chunks_v1');
      localStorage.setItem('vz_purged_v3', '1');
    }
  } catch {
    // ignore
  }
}

export function App() {
  const [dark, setDark] = useState<boolean>(() => loadJson(GLOBAL_KEYS.theme, true));
  const [user, setUser] = useState<UserProfile | null>(() => loadJson(GLOBAL_KEYS.user, null));
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);

  const [nav, setNav] = useState<NavSection>('drive');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [standardKey, setStandardKey] = useState<CryptoKey | null>(null);
  const [safeMeta, setSafeMeta] = useState<SafeMeta | null>(null);
  const [safeKey, setSafeKey] = useState<CryptoKey | null>(null);

  const [cloudAccounts, setCloudAccounts] = useState<CloudAccount[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [autoSync, setAutoSync] = useState<AutoSyncConfig>(DEFAULT_AUTO_SYNC);
  const [syncLog, setSyncLog] = useState<AutoSyncLogEntry[]>([]);
  const [settings, setSettings] = useState<StorageSettings>(DEFAULT_SETTINGS);
  const [devices, setDevices] = useState<DeviceSession[]>(defaultDevices);
  const [lastIndexSyncAt, setLastIndexSyncAt] = useState<number | null>(null);

  const [jobs, setJobs] = useState<TransferJob[]>([]);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareFile, setShareFile] = useState<FileItem | null>(null);
  const [viewingShare, setViewingShare] = useState<ShareRecord | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [booting, setBooting] = useState(false);

  const quickUploadRef = useRef<HTMLInputElement>(null);
  const activeUserIdRef = useRef<string | null>(user?.id || null);
  useEffect(() => {
    activeUserIdRef.current = user?.id || null;
  }, [user?.id]);

  useEffect(() => {
    purgeLegacySharedData();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem(GLOBAL_KEYS.theme, JSON.stringify(dark));
  }, [dark]);

  useEffect(() => {
    if (user) localStorage.setItem(GLOBAL_KEYS.user, JSON.stringify(user));
    else localStorage.removeItem(GLOBAL_KEYS.user);
  }, [user]);

  // Load ONLY this user's private IndexedDB record (new users start 100% EMPTY — 0 files, 0 folders!)
  useEffect(() => {
    if (!user) {
      clearAllL1Cache();
      setLoadedForUserId(null);
      setStandardKey(null);
      setSafeKey(null);
      setSafeMeta(null);
      setCloudAccounts([]);
      setFolders([]);
      setFiles([]);
      setShares([]);
      setAutoSync(DEFAULT_AUTO_SYNC);
      setSyncLog([]);
      setSettings(DEFAULT_SETTINGS);
      setDevices(defaultDevices());
      setLastIndexSyncAt(null);
      setJobs([]);
      setPreviewFile(null);
      setShareFile(null);
      setViewingShare(null);
      setCurrentFolderId(null);
      setSearchQuery('');
      setNav('drive');
      return;
    }

    let cancelled = false;
    const uid = user.id;
    const uEmail = user.email;
    clearAllL1Cache();
    setLoadedForUserId(null);
    setBooting(true);
    setSafeKey(null);
    setPreviewFile(null);
    setShareFile(null);
    setViewingShare(null);
    setCurrentFolderId(null);
    setSearchQuery('');
    setNav('drive');

    (async () => {
      const remoteMode = Boolean(getApiBaseUrl() && getSessionToken());
      const [key, localVault, remoteVault] = await Promise.all([
        getOrCreateStandardKey(uid),
        loadUserVault(uid),
        remoteMode ? apiFetchVaultSnapshot().catch(() => null) : Promise.resolve(null),
      ]);
      if (cancelled) return;

      const vault = remoteVault
        ? {
            ...(localVault || {}),
            userId: uid,
            files: remoteVault.files,
            folders: remoteVault.folders,
            safeMeta: remoteVault.safeMeta,
            cloudAccounts: localVault?.cloudAccounts?.length ? localVault.cloudAccounts : createDefaultCloudAccounts(uEmail),
            shares: localVault?.shares || [],
            autoSync: localVault?.autoSync || DEFAULT_AUTO_SYNC,
            syncLog: localVault?.syncLog || [],
            settings: localVault?.settings || DEFAULT_SETTINGS,
            devices: localVault?.devices?.length ? localVault.devices : defaultDevices(),
            lastIndexSyncAt: Date.now(),
            updatedAt: Date.now(),
          }
        : localVault;

      setStandardKey(key);
      if (vault) {
        setFiles(vault.files || []);
        setFolders(vault.folders || []);
        setCloudAccounts(vault.cloudAccounts?.length ? vault.cloudAccounts : createDefaultCloudAccounts(uEmail));
        setShares(vault.shares || []);
        setAutoSync(vault.autoSync || DEFAULT_AUTO_SYNC);
        setSyncLog(vault.syncLog || []);
        setSettings(vault.settings || DEFAULT_SETTINGS);
        setDevices(vault.devices?.length ? vault.devices : defaultDevices());
        setSafeMeta(vault.safeMeta || null);
        setLastIndexSyncAt(vault.lastIndexSyncAt || null);
      } else {
        // Brand-new account: 100% CLEAN, EMPTY VAULT (no shared sample photos!)
        const defaults = createDefaultCloudAccounts(uEmail);
        const freshDevices = defaultDevices();
        setFiles([]);
        setFolders([]);
        setCloudAccounts(defaults);
        setShares([]);
        setAutoSync(DEFAULT_AUTO_SYNC);
        setSyncLog([]);
        setSettings(DEFAULT_SETTINGS);
        setDevices(freshDevices);
        setSafeMeta(null);
        setLastIndexSyncAt(null);
        await saveUserVault({
          userId: uid,
          files: [],
          folders: [],
          cloudAccounts: defaults,
          shares: [],
          autoSync: DEFAULT_AUTO_SYNC,
          syncLog: [],
          settings: DEFAULT_SETTINGS,
          devices: freshDevices,
          safeMeta: null,
          lastIndexSyncAt: null,
          updatedAt: Date.now(),
        });
      }

      if (!cancelled) {
        setLoadedForUserId(uid);
        setBooting(false);
        const shareId = new URLSearchParams(window.location.search).get('s');
        if (shareId && vault?.shares) {
          const found = vault.shares.find((s) => s.id === shareId);
          if (found) setViewingShare(found);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Persist entire vault snapshot strictly into IndexedDB keyed by active user.id
  useEffect(() => {
    if (!user || loadedForUserId !== user.id) return;
    saveUserVault({
      userId: user.id,
      files,
      folders,
      cloudAccounts,
      shares,
      autoSync,
      syncLog,
      settings,
      devices,
      safeMeta,
      lastIndexSyncAt,
      updatedAt: Date.now(),
    }).catch(() => {});
  }, [
    user,
    loadedForUserId,
    files,
    folders,
    cloudAccounts,
    shares,
    autoSync,
    syncLog,
    settings,
    devices,
    safeMeta,
    lastIndexSyncAt,
  ]);

  const flash = (msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), undo ? 5000 : 2800);
  };

  const handleSignOut = () => {
    apiLogout().catch(() => {});
    clearAllL1Cache();
    setLoadedForUserId(null);
    setSafeKey(null);
    setStandardKey(null);
    setFiles([]);
    setFolders([]);
    setShares([]);
    setSyncLog([]);
    setSafeMeta(null);
    setPreviewFile(null);
    setShareFile(null);
    setViewingShare(null);
    setJobs([]);
    setToast(null);
    setUser(null);
  };

  const handleLockSafe = () => {
    if (user) {
      const safeIds = files.filter((f) => f.inSafe).map((f) => f.id);
      clearSafeFromL1(user.id, safeIds);
    }
    setSafeKey(null);
    setPreviewFile((prev) => (prev?.inSafe ? null : prev));
    flash('Locked Safe secured · keys wiped from RAM');
  };

  useEffect(() => {
    if (!safeKey || settings.safeAutoLockMin === 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => handleLockSafe(), settings.safeAutoLockMin * 60_000);
    };
    resetTimer();
    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeKey, settings.safeAutoLockMin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[placeholder*="Search files"]')?.focus();
        return;
      }
      if (inInput || !user) return;
      if (e.key === '?') { e.preventDefault(); setShortcutsOpen((o) => !o); }
      else if (e.key.toLowerCase() === 'u') { quickUploadRef.current?.click(); }
      else if (e.key.toLowerCase() === 'n') { setNewFolderOpen(true); }
      else if (e.key.toLowerCase() === 'l' && safeKey) { handleLockSafe(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, safeKey]);

  const cloudAccountsWithUsage = useMemo(() => {
    const usage = new Map<string, number>();
    for (const f of files) {
      for (const c of f.chunks) {
        usage.set(c.cloudAccountId, (usage.get(c.cloudAccountId) || 0) + c.cipherSizeBytes);
        if (c.replicaCloudAccountId) {
          usage.set(c.replicaCloudAccountId, (usage.get(c.replicaCloudAccountId) || 0) + c.cipherSizeBytes);
        }
      }
    }
    return cloudAccounts.map((a) => ({ ...a, usedBytes: usage.get(a.id) || 0 }));
  }, [cloudAccounts, files]);

  const usedTotalBytes = useMemo(
    () => files.filter((f) => !f.trashed).reduce((sum, f) => sum + f.sizeBytes, 0),
    [files]
  );

  const upsertJob = (job: TransferJob) => {
    setJobs((prev) => {
      const idx = prev.findIndex((j) => j.id === job.id);
      if (idx === -1) return [job, ...prev].slice(0, 8);
      const next = [...prev];
      next[idx] = job;
      return next;
    });
  };

  const handleUploadFiles = async (fileList: FileList | File[], forceInSafe = false) => {
    if (!user) return;
    const uploadOwnerId = user.id;
    const inSafe = forceInSafe || nav === 'safe';
    const key = inSafe ? safeKey : standardKey;
    if (!key) {
      flash(inSafe ? 'Unlock your Safe first' : 'Vault key initializing…');
      return;
    }

    const list = Array.from(fileList);
    const localFolderCache = new Map<string, string>();
    const createdFolders: FolderItem[] = [];

    const ensureFolderPath = (relDirParts: string[]): string | null => {
      let parentId = nav === 'drive' || nav === 'safe' ? currentFolderId : null;
      let pathKey = `${inSafe ? 'safe' : 'std'}:${parentId || 'root'}`;
      for (const part of relDirParts) {
        pathKey += `/${part}`;
        if (localFolderCache.has(pathKey)) {
          parentId = localFolderCache.get(pathKey)!;
          continue;
        }
        const existing = [...folders, ...createdFolders].find(
          (f) => f.inSafe === inSafe && f.parentId === parentId && f.name === part
        );
        if (existing) parentId = existing.id;
        else {
          const nf: FolderItem = {
            id: `fld_${crypto.randomUUID().slice(0, 8)}`,
            name: part,
            parentId,
            inSafe,
            createdAt: Date.now(),
          };
          createdFolders.push(nf);
          parentId = nf.id;
        }
        localFolderCache.set(pathKey, parentId);
      }
      return parentId;
    };

    let savedByCompression = 0;
    for (const file of list) {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const parts = rel ? rel.split('/').filter(Boolean) : [];
      const targetFolderId =
        parts.length > 1 ? ensureFolderPath(parts.slice(0, -1)) : nav === 'drive' || nav === 'safe' ? currentFolderId : null;

      const bytes = new Uint8Array(await file.arrayBuffer());
      const uploaded = await encryptAndUploadFile({
        userId: user.id,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        bytes,
        folderId: targetFolderId,
        inSafe,
        key,
        cloudAccounts: cloudAccountsWithUsage,
        googleAccessToken: user.googleAccessToken,
        redundancy: settings.redundancyEnabled || inSafe,
        compressPhotos: settings.compressPhotos,
        compressQuality: settings.compressQuality,
        onProgress: upsertJob,
      });
      if (activeUserIdRef.current !== uploadOwnerId) return;
      if (uploaded.compressedFromBytes) {
        savedByCompression += uploaded.compressedFromBytes - uploaded.sizeBytes;
      }
      setFiles((prev) => [uploaded, ...prev]);
      if (getApiBaseUrl() && getSessionToken()) apiUpsertFile(uploaded).catch(() => {});
    }
    if (activeUserIdRef.current !== uploadOwnerId) return;
    if (createdFolders.length > 0) {
      setFolders((prev) => [...createdFolders, ...prev]);
      if (getApiBaseUrl() && getSessionToken()) {
        for (const cf of createdFolders) apiUpsertFolder(cf).catch(() => {});
      }
    }
    flash(
      `Encrypted ${list.length} file${list.length > 1 ? 's' : ''}${
        savedByCompression > 0 ? ` · saved ${formatBytes(savedByCompression)}` : ''
      }`
    );
  };

  const handleDownload = async (file: FileItem, bypassCache = false) => {
    if (!user) return;
    const key = file.inSafe ? safeKey : standardKey;
    if (!key) { flash('Unlock Safe to download this file'); return; }
    try {
      const res = await downloadAndDecryptFile({
        userId: user.id,
        item: file,
        key,
        bypassCache,
        googleAccessToken: user.googleAccessToken,
        onProgress: upsertJob,
      });
      triggerBrowserDownload(res.bytes, file.name, file.mimeType);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === file.id ? { ...f, cachedLocally: !f.inSafe, lastSpeedMBps: res.speedMBps, lastLatencyMs: res.latencyMs } : f
        )
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Download failed');
    }
  };

  const handleDownloadZip = async (targetFiles: FileItem[], zipName: string) => {
    if (!user || targetFiles.length === 0) return;
    try {
      const res = await downloadFilesAsZip({
        userId: user.id,
        files: targetFiles,
        folders,
        zipName,
        standardKey,
        safeKey,
        googleAccessToken: user.googleAccessToken,
      });
      flash(`Packed ${res.fileCount} files into ${zipName} (${res.durationMs} ms)`);
    } catch {
      flash('Failed to create ZIP archive');
    }
  };

  const handleDownloadFolderZip = async (folder: FolderItem) => {
    const collectFolderIds = (rootId: string): Set<string> => {
      const out = new Set([rootId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const f of folders) {
          if (f.parentId && out.has(f.parentId) && !out.has(f.id)) {
            out.add(f.id);
            changed = true;
          }
        }
      }
      return out;
    };
    const ids = collectFolderIds(folder.id);
    const matching = files.filter((f) => !f.trashed && f.folderId && ids.has(f.folderId));
    if (matching.length === 0) { flash('Folder is empty'); return; }
    await handleDownloadZip(matching, `${folder.name}.zip`);
  };

  const handleTrashWithUndo = (file: FileItem) => {
    const updated = { ...file, trashed: true, trashedAt: Date.now() };
    setFiles((prev) => prev.map((item) => (item.id === file.id ? updated : item)));
    if (getApiBaseUrl() && getSessionToken()) apiUpsertFile(updated).catch(() => {});
    flash(`Moved “${file.name}” to Trash`, () => {
      const restored = { ...file, trashed: false };
      setFiles((prev) => prev.map((item) => (item.id === file.id ? restored : item)));
      if (getApiBaseUrl() && getSessionToken()) apiUpsertFile(restored).catch(() => {});
    });
  };

  const handleBulkTrash = (target: FileItem[]) => {
    const ids = new Set(target.map((f) => f.id));
    setFiles((prev) => prev.map((f) => (ids.has(f.id) ? { ...f, trashed: true, trashedAt: Date.now() } : f)));
    flash(`Moved ${ids.size} items to Trash`, () => {
      setFiles((prev) => prev.map((f) => (ids.has(f.id) ? { ...f, trashed: false } : f)));
    });
  };

  const handleMoveToSafe = async (file: FileItem) => {
    if (!user) return;
    if (!safeMeta?.configured) { setNav('safe'); flash('Set up your Locked Safe first'); return; }
    if (!safeKey || !standardKey) { setNav('safe'); flash('Unlock your Safe first'); return; }
    const pulled = await downloadAndDecryptFile({ userId: user.id, item: file, key: standardKey, googleAccessToken: user.googleAccessToken });
    const reEncrypted = await encryptAndUploadFile({
      userId: user.id,
      fileName: file.name,
      mimeType: file.mimeType,
      bytes: pulled.bytes,
      folderId: null,
      inSafe: true,
      key: safeKey,
      cloudAccounts: cloudAccountsWithUsage,
      skipHotCache: true,
      redundancy: settings.redundancyEnabled,
      onProgress: upsertJob,
    });
    await deleteFileChunks(user.id, file.id, file.chunkCount);
    if (activeUserIdRef.current !== user.id) return;
    setFiles((prev) => [reEncrypted, ...prev.filter((f) => f.id !== file.id)]);
    flash(`Moved “${file.name}” into Locked Safe`);
  };

  const handleSafeUnlocked = async (masterKey: CryptoKey) => {
    setSafeKey(masterKey);
    const ownerId = user?.id || null;
    const decrypted = await Promise.all(
      files.map(async (f) => {
        if (!f.inSafe || !f.encryptedNameHex || !f.encryptedNameIv) return f;
        try {
          const realName = await decryptString(masterKey, f.encryptedNameHex, f.encryptedNameIv);
          return { ...f, name: realName };
        } catch {
          return f;
        }
      })
    );
    if (activeUserIdRef.current !== ownerId) return;
    setFiles(decrypted);
  };

  const handleSimulateAutoSync = async (kind: 'photo' | 'video' | 'document') => {
    if (!user) return;
    const targetSafe = autoSync.autoEncryptToSafe && safeKey;
    const key = targetSafe ? safeKey : standardKey;
    if (!key) { flash('Unlock Safe or disable Safe routing'); return; }

    let folderId: string | null = null;
    if (!targetSafe) {
      const folderName = autoSync.destinationFolder.replace(/^\/+/, '').trim() || 'Camera Uploads';
      const existing = folders.find((f) => !f.inSafe && f.name.toLowerCase() === folderName.toLowerCase());
      if (existing) folderId = existing.id;
      else {
        const nf: FolderItem = { id: `fld_sync_${Date.now()}`, name: folderName, parentId: null, inSafe: false, createdAt: Date.now() };
        setFolders((prev) => [nf, ...prev]);
        folderId = nf.id;
      }
    }

    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
    let fileName = `IMG_${stamp}.png`;
    let mimeType = 'image/png';
    let bytes: Uint8Array;

    if (kind === 'photo') {
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 640;
      const ctx = canvas.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 960, 640);
      g.addColorStop(0, '#0F172A');
      g.addColorStop(1, '#065F46');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 960, 640);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '600 40px Inter, sans-serif';
      ctx.fillText('Auto-Synced Camera Shot', 70, 300);
      ctx.font = '400 22px monospace';
      ctx.fillStyle = '#6EE7B7';
      ctx.fillText(`${user.email} · ${new Date().toLocaleTimeString()}`, 70, 348);
      bytes = await new Promise<Uint8Array>((resolve) =>
        canvas.toBlob(async (b) => resolve(new Uint8Array(await b!.arrayBuffer())), 'image/png')
      );
    } else if (kind === 'video') {
      fileName = `VID_${stamp}.txt`;
      mimeType = 'text/plain';
      bytes = new TextEncoder().encode(`Simulated video for ${user.email} captured at ${new Date().toISOString()}`);
    } else {
      fileName = `Receipt_${stamp}.md`;
      mimeType = 'text/markdown';
      bytes = new TextEncoder().encode(`# Private Document for ${user.email}\nCaptured: ${new Date().toLocaleString()}`);
    }

    const uploaded = await encryptAndUploadFile({
      userId: user.id,
      fileName,
      mimeType,
      bytes,
      folderId,
      inSafe: Boolean(targetSafe),
      key,
      cloudAccounts: cloudAccountsWithUsage,
      targetCloud: autoSync.targetCloud,
      googleAccessToken: user.googleAccessToken,
      compressPhotos: settings.compressPhotos,
      redundancy: settings.redundancyEnabled,
      onProgress: upsertJob,
    });
    if (activeUserIdRef.current !== user.id) return;
    setFiles((prev) => [uploaded, ...prev]);
    if (getApiBaseUrl() && getSessionToken()) apiUpsertFile(uploaded).catch(() => {});
    setSyncLog((prev) => [
      {
        id: uploaded.id,
        fileName: uploaded.name,
        kind,
        sizeBytes: uploaded.sizeBytes,
        target: targetSafe ? 'Locked Safe' : autoSync.destinationFolder,
        timestamp: Date.now(),
        inSafe: Boolean(targetSafe),
      },
      ...prev,
    ].slice(0, 30));
  };

  const handlePushIndex = async () => {
    if (!user?.googleAccessToken || !standardKey) {
      flash('Use Tools → Export .vzbackup to sync across devices');
      return;
    }
    try {
      const res = await pushEncryptedIndexToGoogleDrive(user.googleAccessToken, standardKey, {
        version: 1,
        updatedAt: Date.now(),
        files,
        folders,
        safeMeta,
      });
      setLastIndexSyncAt(res.syncedAt);
      flash('Encrypted vaultzero-index.enc synced to Google Drive');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Index push failed');
    }
  };

  const handlePullIndex = async () => {
    if (!user?.googleAccessToken || !standardKey) {
      flash('Use Tools → Restore .vzbackup to sync across devices');
      return;
    }
    try {
      const remote = await pullEncryptedIndexFromGoogleDrive(user.googleAccessToken, standardKey);
      if (!remote) { flash('No remote index found yet — push first'); return; }
      const localMap = new Map(files.map((f) => [f.id, f]));
      let conflictCount = 0;
      const merged: FileItem[] = [];
      const seen = new Set<string>();
      for (const rf of remote.files) {
        seen.add(rf.id);
        const lf = localMap.get(rf.id);
        if (lf) {
          const cf = detectFileConflict(lf, rf);
          if (cf) {
            recordConflict(cf);
            conflictCount++;
            merged.push(lf);
            continue;
          }
        }
        merged.push(rf);
      }
      for (const lf of files) {
        if (!seen.has(lf.id)) merged.push(lf);
      }
      setFiles(merged);
      setFolders(remote.folders);
      if (remote.safeMeta) setSafeMeta(remote.safeMeta);
      setLastIndexSyncAt(Date.now());
      flash(
        conflictCount > 0
          ? `Synced ${merged.length} files · ${conflictCount} conflict${conflictCount > 1 ? 's' : ''} need review`
          : `Synced ${merged.length} files across devices`
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Index pull failed');
    }
  };

  const handleResolveConflict = (conflict: SyncConflict, strategy: ConflictResolution) => {
    const resolved = resolveFileConflict(conflict, strategy);
    setFiles((prev) => {
      const next = prev.map((f) => (f.id === conflict.fileId ? resolved.primary : f));
      if (resolved.extraCopy) next.push(resolved.extraCopy);
      return next;
    });
    dismissConflict(conflict.fileId);
    flash(
      strategy === 'keep_both'
        ? `Kept both versions of ${conflict.fileName}`
        : `Resolved conflict for ${conflict.fileName} (${strategy.replace('_', ' ')})`
    );
  };

  const handleAddCloud = (
    provider: CloudProviderId,
    label: string,
    emailOrBucket: string,
    quotaGB: number,
    opts?: { endpoint?: string; accessToken?: string }
  ) => {
    const newAcc: CloudAccount = {
      id: `cloud_${provider}_${Date.now()}`,
      provider,
      label,
      emailOrBucket,
      connected: true,
      isRealConnection: Boolean(opts?.endpoint || opts?.accessToken),
      quotaBytes: quotaGB * 1024 * 1024 * 1024,
      usedBytes: 0,
      latencyMs: 16 + Math.floor(Math.random() * 28),
      color: PROVIDER_META[provider].color,
      endpoint: opts?.endpoint,
      accessToken: opts?.accessToken,
    };
    setCloudAccounts((prev) => [...prev, newAcc]);
    flash(`Added ${label} (+${quotaGB} GB free) to pool`);
  };

  const { viewFiles, viewFolders, viewTitle, viewSubtitle } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchSearch = (f: FileItem) => !q || f.name.toLowerCase().includes(q);
    if (nav === 'trash') {
      return { viewFiles: files.filter((f) => f.trashed && matchSearch(f)), viewFolders: [], viewTitle: 'Trash', viewSubtitle: 'Deleted files remain recoverable for 30 days' };
    }
    if (nav === 'safe') {
      return { viewFiles: files.filter((f) => f.inSafe && !f.trashed && (q ? matchSearch(f) : f.folderId === currentFolderId)), viewFolders: folders.filter((fl) => fl.inSafe), viewTitle: 'Locked Safe', viewSubtitle: 'Zero-knowledge encrypted · protected by Argon2id + 24-word key' };
    }
    const normal = files.filter((f) => !f.inSafe && !f.trashed);
    if (nav === 'photos') return { viewFiles: normal.filter((f) => f.category === 'photo' && matchSearch(f)), viewFolders: [], viewTitle: 'Photos', viewSubtitle: 'Your private encrypted gallery' };
    if (nav === 'videos') return { viewFiles: normal.filter((f) => f.category === 'video' && matchSearch(f)), viewFolders: [], viewTitle: 'Videos', viewSubtitle: 'Parallel multi-cloud chunk streaming' };
    if (nav === 'documents') return { viewFiles: normal.filter((f) => (f.category === 'document' || f.category === 'archive') && matchSearch(f)), viewFolders: [], viewTitle: 'Documents', viewSubtitle: 'PDFs, notes, spreadsheets, and archives' };
    return { viewFiles: normal.filter((f) => (q ? matchSearch(f) : f.folderId === currentFolderId)), viewFolders: folders.filter((fl) => !fl.inSafe), viewTitle: 'All Files', viewSubtitle: `${cloudAccountsWithUsage.filter((c) => c.connected).length} free clouds unified · Private vault for ${user?.email || ''}` };
  }, [nav, files, folders, currentFolderId, searchQuery, cloudAccountsWithUsage, user?.email]);

  if (!user) return <AuthScreen onSignIn={setUser} />;

  if (viewingShare) {
    const targetFile = files.find((f) => f.id === viewingShare.fileId);
    return (
      <ShareRecipientView
        userId={user.id}
        share={viewingShare}
        file={targetFile}
        cryptoKey={targetFile?.inSafe ? safeKey : standardKey}
        onExit={() => {
          setViewingShare(null);
          if (window.location.search.includes('s=')) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
        onDownloaded={(id) =>
          setShares((prev) => prev.map((s) => (s.id === id ? { ...s, downloads: s.downloads + 1 } : s)))
        }
      />
    );
  }

  return (
    <div className="h-screen w-full flex overflow-hidden bg-[var(--bg)] text-[var(--fg)]">
      <input
        ref={quickUploadRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="hidden md:block h-full">
        <Sidebar
          active={nav}
          onNavigate={(s) => { setNav(s); setCurrentFolderId(null); setSearchQuery(''); }}
          user={user}
          onSignOut={handleSignOut}
          cloudAccounts={cloudAccountsWithUsage}
          safeUnlocked={Boolean(safeKey)}
          safeConfigured={Boolean(safeMeta?.configured)}
          autoSyncEnabled={autoSync.enabled}
          usedTotalBytes={usedTotalBytes}
          trashCount={files.filter((f) => f.trashed).length}
          shareCount={shares.length}
          dark={dark}
          onToggleTheme={() => setDark((d) => !d)}
          onUploadClick={() => quickUploadRef.current?.click()}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden flex" onClick={() => setMobileMenuOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="h-full">
            <Sidebar
              active={nav}
              onNavigate={(s) => { setNav(s); setCurrentFolderId(null); setSearchQuery(''); }}
              user={user}
              onSignOut={handleSignOut}
              cloudAccounts={cloudAccountsWithUsage}
              safeUnlocked={Boolean(safeKey)}
              safeConfigured={Boolean(safeMeta?.configured)}
              autoSyncEnabled={autoSync.enabled}
              usedTotalBytes={usedTotalBytes}
              trashCount={files.filter((f) => f.trashed).length}
              shareCount={shares.length}
              dark={dark}
              onToggleTheme={() => setDark((d) => !d)}
              onUploadClick={() => quickUploadRef.current?.click()}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      <main className="flex-1 h-full flex flex-col min-w-0 overflow-hidden">
        <div className="md:hidden h-13 px-4 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between shrink-0">
          <button onClick={() => setMobileMenuOpen(true)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-hover)]">
            <Menu className="w-4.5 h-4.5" />
          </button>
          <span className="font-semibold text-[14px]">VaultZero</span>
          <button onClick={() => document.querySelector<HTMLInputElement>('input[placeholder*="Search files"]')?.focus()} className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--fg-muted)]">
            <Search className="w-4 h-4" />
          </button>
        </div>

        {nav === 'safe' && safeKey && (
          <div className="px-6 py-2.5 bg-[var(--indigo-soft)] border-b border-[var(--indigo)]/20 flex items-center justify-between text-[12px] shrink-0">
            <span className="text-[var(--indigo)] font-medium flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              Safe unlocked in memory only · Auto-lock: {settings.safeAutoLockMin === 0 ? 'Manual' : `${settings.safeAutoLockMin}m`}
            </span>
            <button onClick={handleLockSafe} className="h-7 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[12px] font-medium flex items-center gap-1.5 hover:bg-[var(--bg-hover)]">
              <Lock className="w-3 h-3" /> Lock Safe now
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-hidden">
          {booting || loadedForUserId !== user.id ? (
            <div className="h-full flex items-center justify-center text-[13px] text-[var(--fg-muted)] animate-pulse-soft">
              Opening private vault for {user.email}…
            </div>
          ) : nav === 'clouds' ? (
            <CloudsView
              accounts={cloudAccountsWithUsage}
              onToggleConnect={(id) => setCloudAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, connected: !a.connected } : a)))}
              onAddAccount={handleAddCloud}
              onPushIndex={handlePushIndex}
              onPullIndex={handlePullIndex}
              onResolveConflict={handleResolveConflict}
              hasGoogleLive={Boolean(user.googleAccessToken)}
              lastIndexSyncAt={lastIndexSyncAt}
            />
          ) : nav === 'autosync' ? (
            <AutoSyncView
              config={autoSync}
              onChange={setAutoSync}
              cloudAccounts={cloudAccountsWithUsage}
              safeConfigured={Boolean(safeMeta?.configured)}
              syncLog={syncLog}
              onSimulateCapture={handleSimulateAutoSync}
            />
          ) : nav === 'vaultdrop' ? (
            <VaultDropView />
          ) : nav === 'tools' ? (
            <StorageToolsView
              files={files}
              folders={folders}
              safeMeta={safeMeta}
              settings={settings}
              onUpdateSettings={setSettings}
              devices={devices}
              onRevokeDevice={(id) => { setDevices((prev) => prev.filter((d) => d.id !== id)); flash('Device session revoked'); }}
              onTrashDuplicates={(ids) => {
                const set = new Set(ids);
                setFiles((prev) => prev.map((f) => (set.has(f.id) ? { ...f, trashed: true, trashedAt: Date.now() } : f)));
              }}
              onRestoreBackup={(data) => {
                if (data.files) setFiles(data.files);
                if (data.folders) setFolders(data.folders);
                if (data.safeMeta) setSafeMeta(data.safeMeta);
                flash('Restored encrypted backup snapshot');
              }}
            />
          ) : nav === 'shared' ? (
            <SharedLinksView
              shares={shares}
              onRevoke={(id) => { setShares((prev) => prev.filter((s) => s.id !== id)); flash('Share link revoked'); }}
              onPreview={(s) => setViewingShare(s)}
            />
          ) : nav === 'viral' ? (
            <ViralHubView userId={user.id} cloudAccounts={cloudAccountsWithUsage} fileCount={files.filter((f) => !f.trashed).length} userEmail={user.email} />
          ) : nav === 'safe' && !safeKey ? (
            <LockedSafeGate
              safeMeta={safeMeta}
              onSafeConfigured={(meta, masterKey) => {
                setSafeMeta(meta);
                setSafeKey(masterKey);
                if (getApiBaseUrl() && getSessionToken()) apiPutSafeMeta(meta).catch(() => {});
                flash('Locked Safe created with Argon2id + 24-word key');
              }}
              onSafeUnlocked={handleSafeUnlocked}
              onMetaUpdated={(meta) => {
                setSafeMeta(meta);
                if (getApiBaseUrl() && getSessionToken()) apiPutSafeMeta(meta).catch(() => {});
                flash('Vault Password updated');
              }}
            />
          ) : (
            <FileBrowser
              title={viewTitle}
              subtitle={viewSubtitle}
              files={viewFiles}
              folders={viewFolders}
              currentFolderId={currentFolderId}
              onOpenFolder={setCurrentFolderId}
              cloudAccounts={cloudAccountsWithUsage}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              isTrash={nav === 'trash'}
              isSafeView={nav === 'safe'}
              onUploadFiles={(fl) => handleUploadFiles(fl, nav === 'safe')}
              onCreateFolder={() => setNewFolderOpen(true)}
              onPreview={(f) => setPreviewFile(f)}
              onDownload={handleDownload}
              onDownloadZip={handleDownloadZip}
              onDownloadFolderZip={handleDownloadFolderZip}
              onShare={(f) => setShareFile(f)}
              onToggleStar={(f) => setFiles((prev) => prev.map((item) => (item.id === f.id ? { ...item, starred: !item.starred } : item)))}
              onMoveToSafe={handleMoveToSafe}
              onTrash={handleTrashWithUndo}
              onBulkTrash={handleBulkTrash}
              onRestore={(f) => { setFiles((prev) => prev.map((item) => (item.id === f.id ? { ...item, trashed: false } : item))); flash(`Restored “${f.name}”`); }}
              onDeletePermanent={async (f) => {
                await deleteFileChunks(user.id, f.id, f.chunkCount);
                if (getApiBaseUrl() && getSessionToken()) apiDeleteFile(f.id).catch(() => {});
                setFiles((prev) => prev.filter((item) => item.id !== f.id));
                flash(`Permanently deleted “${f.name}”`);
              }}
              onDeleteFolder={(folder) => {
                if (getApiBaseUrl() && getSessionToken()) apiDeleteFolder(folder.id).catch(() => {});
                setFolders((prev) => prev.filter((fl) => fl.id !== folder.id));
                setFiles((prev) => prev.map((item) => (item.folderId === folder.id ? { ...item, folderId: folder.parentId } : item)));
                flash(`Deleted folder “${folder.name}”`);
              }}
              onEmptyTrash={async () => {
                const trashed = files.filter((f) => f.trashed);
                await Promise.all(trashed.map((f) => deleteFileChunks(user.id, f.id, f.chunkCount)));
                setFiles((prev) => prev.filter((f) => !f.trashed));
                flash('Trash emptied');
              }}
            />
          )}
        </div>
      </main>

      <PreviewModal
        userId={user.id}
        file={previewFile}
        cryptoKey={previewFile?.inSafe ? safeKey : standardKey}
        cloudAccounts={cloudAccountsWithUsage}
        googleAccessToken={user.googleAccessToken}
        onClose={() => setPreviewFile(null)}
        onShare={(f) => setShareFile(f)}
        onTrash={handleTrashWithUndo}
        onMoveToSafe={handleMoveToSafe}
        onStatsUpdate={(id, speedMBps, latencyMs) =>
          setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, lastSpeedMBps: speedMBps, lastLatencyMs: latencyMs, cachedLocally: !f.inSafe } : f)))
        }
      />

      <ShareModal
        file={shareFile}
        onClose={() => setShareFile(null)}
        onCreateShare={(rec) => setShares((prev) => [rec, ...prev])}
        onPreviewShare={(rec) => setViewingShare(rec)}
      />

      <NewFolderModal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        onCreate={(name) => {
          const nf: FolderItem = { id: `fld_${crypto.randomUUID().slice(0, 8)}`, name, parentId: currentFolderId, inSafe: nav === 'safe', createdAt: Date.now() };
          setFolders((prev) => [nf, ...prev]);
          if (getApiBaseUrl() && getSessionToken()) apiUpsertFolder(nf).catch(() => {});
          flash(`Created folder “${name}”`);
        }}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <UploadToast
        jobs={jobs}
        onDismiss={(id) => setJobs((prev) => prev.filter((j) => j.id !== id))}
        onClearDone={() => setJobs((prev) => prev.filter((j) => j.status === 'active'))}
      />

      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium shadow-[var(--shadow-md)] flex items-center gap-3 animate-fade-in">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button onClick={() => { toast.undo?.(); setToast(null); }} className="underline font-semibold text-emerald-400">
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
