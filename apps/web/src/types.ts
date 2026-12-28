export type NavSection =
  | 'drive'
  | 'photos'
  | 'videos'
  | 'documents'
  | 'safe'
  | 'clouds'
  | 'autosync'
  | 'tools'
  | 'vaultdrop'
  | 'shared'
  | 'trash'
  | 'viral';

export type FileCategory = 'photo' | 'video' | 'document' | 'audio' | 'archive' | 'other';

export type CloudProviderId = 'gdrive' | 'onedrive' | 'dropbox' | 'r2' | 'b2';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  mode: 'cloud_d1' | 'email_password' | 'demo';
  googleClientId?: string;
  googleAccessToken?: string;
  signedInAt: number;
}

export interface CloudAccount {
  id: string;
  provider: CloudProviderId;
  label: string;
  emailOrBucket: string;
  connected: boolean;
  isRealConnection: boolean;
  quotaBytes: number;
  usedBytes: number;
  latencyMs: number;
  color: string;
  /** Optional real credentials kept strictly on-device in localStorage */
  endpoint?: string;
  bucketName?: string;
  driveFolderId?: string;
  accessToken?: string;
}

export interface ChunkRef {
  index: number;
  cloudAccountId: string;
  provider: CloudProviderId;
  sizeBytes: number;
  ivHex: string;
  cipherSizeBytes: number;
  remoteId?: string;
  /** Optional 2-copy redundancy mirror on a second distinct cloud */
  replicaCloudAccountId?: string;
  replicaProvider?: CloudProviderId;
  replicaRemoteId?: string;
}

export interface FileItem {
  id: string;
  name: string;
  encryptedNameHex?: string;
  encryptedNameIv?: string;
  folderId: string | null;
  mimeType: string;
  category: FileCategory;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
  updatedAt: number;
  inSafe: boolean;
  starred: boolean;
  trashed: boolean;
  trashedAt?: number;
  chunkCount: number;
  chunks: ChunkRef[];
  encryptedKeyB64?: string;
  cachedLocally?: boolean;
  lastSpeedMBps?: number;
  lastLatencyMs?: number;
  thumbnailDataUrl?: string;
  shareId?: string;
  compressedFromBytes?: number;
  /** Monotonic version counter used for multi-cloud sync conflict detection */
  version?: number;
  /** Optional provider ETag / revision token from last sync */
  etag?: string;
}

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  inSafe: boolean;
  createdAt: number;
}

export interface ShareRecord {
  id: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  keyFragment: string;
  hasPassword: boolean;
  passwordHash?: string;
  expiresAt: number | null;
  maxDownloads: number | null;
  downloads: number;
  createdAt: number;
}

export interface AutoSyncLogEntry {
  id: string;
  fileName: string;
  kind: 'photo' | 'video' | 'document' | 'other';
  sizeBytes: number;
  target: string;
  timestamp: number;
  inSafe: boolean;
}

export interface AutoSyncConfig {
  /** Strictly OFF by default until the user explicitly opts in */
  enabled: boolean;
  categories: {
    photos: boolean;
    videos: boolean;
    documents: boolean;
    otherFiles: boolean;
  };
  wifiOnly: boolean;
  chargingOnly: boolean;
  maxVideoSizeMB: number;
  targetCloud: 'auto' | string;
  destinationFolder: string;
  autoEncryptToSafe: boolean;
  deleteLocalAfterUpload: boolean;
  backgroundIntervalMin: 5 | 15 | 60;
}

export interface StorageSettings {
  compressPhotos: boolean;
  compressQuality: number; // 0.5 .. 0.92
  redundancyEnabled: boolean; // Mirror critical/Safe chunks onto 2 distinct clouds
  safeAutoLockMin: 0 | 1 | 5 | 15; // 0 = off
}

export interface DeviceSession {
  id: string;
  name: string;
  platform: string;
  lastActiveAt: number;
  isCurrent: boolean;
}

export interface SafeMeta {
  configured: boolean;
  kdf?: 'argon2id' | 'pbkdf2';
  saltHex: string;
  passwordVerifierCipher: string;
  passwordVerifierIv: string;
  recoveryWrappedKeyCipher: string;
  recoveryWrappedKeyIv: string;
  recoverySaltHex: string;
  recoverySavedAt?: number;
  passwordWrappedKeyCipher: string;
  passwordWrappedKeyIv: string;
}

export interface TransferJob {
  id: string;
  name: string;
  direction: 'upload' | 'download';
  progress: number;
  bytesDone: number;
  bytesTotal: number;
  speedMBps: number;
  chunksDone: number;
  chunksTotal: number;
  cacheHit?: boolean;
  latencyMs?: number;
  status: 'active' | 'done' | 'error';
  inSafe?: boolean;
  note?: string;
  retries?: number;
  resumedChunks?: number;
}

export interface BenchmarkResult {
  fileSizeBytes: number;
  encryptMs: number;
  encryptMBps: number;
  parallelUploadMs: number;
  parallelUploadMBps: number;
  coldDownloadMs: number;
  coldDownloadMBps: number;
  cachedDownloadMs: number;
  cachedDownloadMBps: number;
  shaVerified: boolean;
  ranAt: number;
}
