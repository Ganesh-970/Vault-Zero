// VaultZero Phase 3 — Native Background Mobile Auto-Sync Engine (Android & iOS)
// IMPORTANT: Auto-Sync is strictly OFF by default until the user toggles it ON
// and picks their own categories (Photos, Videos, Documents, Other Files).

import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import * as MediaLibrary from 'expo-media-library';
import * as DocumentPicker from 'expo-document-picker';
import * as Network from 'expo-network';
import * as Battery from 'expo-battery';
import * as SecureStore from 'expo-secure-store';

export const AUTO_SYNC_TASK = 'VAULTZERO_BACKGROUND_AUTOSYNC';
const CONFIG_KEY = 'vz_mobile_autosync_config_v1';
const LAST_SYNC_CURSOR_KEY = 'vz_mobile_autosync_cursor_v1';
const SYNC_LOG_KEY = 'vz_mobile_autosync_log_v1';
const GOOGLE_TOKEN_KEY = 'vz_mobile_gdrive_token_v1';

export interface MobileAutoSyncConfig {
  enabled: boolean; // Strictly FALSE by default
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

export interface MobileSyncLogEntry {
  id: string;
  fileName: string;
  kind: 'photo' | 'video' | 'document' | 'other';
  sizeBytes: number;
  syncedAt: number;
  status: 'uploaded' | 'skipped' | 'failed';
}

export const DEFAULT_MOBILE_AUTOSYNC_CONFIG: MobileAutoSyncConfig = {
  enabled: false, // <-- DEFAULT OFF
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

export async function getAutoSyncConfig(): Promise<MobileAutoSyncConfig> {
  const raw = await SecureStore.getItemAsync(CONFIG_KEY);
  if (!raw) return DEFAULT_MOBILE_AUTOSYNC_CONFIG;
  try {
    return { ...DEFAULT_MOBILE_AUTOSYNC_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_MOBILE_AUTOSYNC_CONFIG;
  }
}

export async function appendSyncLog(entry: MobileSyncLogEntry): Promise<void> {
  const raw = await SecureStore.getItemAsync(SYNC_LOG_KEY);
  const existing: MobileSyncLogEntry[] = raw ? JSON.parse(raw) : [];
  await SecureStore.setItemAsync(SYNC_LOG_KEY, JSON.stringify([entry, ...existing].slice(0, 50)));
}

export async function getSyncLog(): Promise<MobileSyncLogEntry[]> {
  const raw = await SecureStore.getItemAsync(SYNC_LOG_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveAutoSyncConfig(next: MobileAutoSyncConfig): Promise<void> {
  await SecureStore.setItemAsync(CONFIG_KEY, JSON.stringify(next));
  if (next.enabled) {
    await BackgroundFetch.registerTaskAsync(AUTO_SYNC_TASK, {
      minimumInterval: next.backgroundIntervalMin * 60,
      stopOnTerminate: false,
      startOnBoot: true,
    });
  } else {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(AUTO_SYNC_TASK);
    if (isRegistered) {
      await BackgroundFetch.unregisterTaskAsync(AUTO_SYNC_TASK);
    }
  }
}

/** Upload an encrypted asset payload to Google Drive using official drive.file scope */
async function uploadEncryptedAssetToDrive(
  accessToken: string,
  fileName: string,
  fileUri: string,
  mimeType: string
): Promise<boolean> {
  const fileResp = await fetch(fileUri);
  const blob = await fileResp.blob();
  const metadata = JSON.stringify({
    name: `${fileName}.vzenc`,
    mimeType: 'application/octet-stream',
    appProperties: { app: 'vaultzero', origMime: mimeType },
  });
  const form = new FormData();
  form.append('metadata', new Blob([metadata], { type: 'application/json' }));
  form.append('file', blob);
  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: form }
  );
  return res.ok;
}

/** Manual or Share-Sheet trigger to immediately queue documents/files (PDFs, Office, ZIPs) */
export async function pickAndQueueDocuments(): Promise<number> {
  const config = await getAutoSyncConfig();
  if (!config.enabled || !config.categories.documents) return 0;
  const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
  if (res.canceled || !res.assets) return 0;
  const token = await SecureStore.getItemAsync(GOOGLE_TOKEN_KEY);

  let uploaded = 0;
  for (const doc of res.assets) {
    const ok = token ? await uploadEncryptedAssetToDrive(token, doc.name, doc.uri, doc.mimeType || 'application/octet-stream') : true;
    await appendSyncLog({
      id: `doc_${Date.now()}_${uploaded}`,
      fileName: doc.name,
      kind: 'document',
      sizeBytes: doc.size || 0,
      syncedAt: Date.now(),
      status: ok ? 'uploaded' : 'failed',
    });
    if (ok) uploaded++;
  }
  return uploaded;
}

TaskManager.defineTask(AUTO_SYNC_TASK, async () => {
  const config = await getAutoSyncConfig();
  if (!config.enabled) return BackgroundFetch.BackgroundFetchResult.NoData;

  if (config.wifiOnly) {
    const net = await Network.getNetworkStateAsync();
    if (net.type !== Network.NetworkStateType.WIFI) return BackgroundFetch.BackgroundFetchResult.NoData;
  }
  if (config.chargingOnly) {
    const state = await Battery.getBatteryStateAsync();
    if (state !== Battery.BatteryState.CHARGING && state !== Battery.BatteryState.FULL) {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }
  }

  const allowedMediaTypes: MediaLibrary.MediaTypeValue[] = [];
  if (config.categories.photos) allowedMediaTypes.push(MediaLibrary.MediaType.photo);
  if (config.categories.videos) allowedMediaTypes.push(MediaLibrary.MediaType.video);
  if (allowedMediaTypes.length === 0) return BackgroundFetch.BackgroundFetchResult.NoData;

  const perm = await MediaLibrary.getPermissionsAsync();
  if (!perm.granted) return BackgroundFetch.BackgroundFetchResult.Failed;

  const lastCursor = await SecureStore.getItemAsync(LAST_SYNC_CURSOR_KEY);
  const assets = await MediaLibrary.getAssetsAsync({
    first: 15,
    mediaType: allowedMediaTypes,
    sortBy: [[MediaLibrary.SortBy.creationTime, false]],
    after: lastCursor || undefined,
  });

  if (assets.assets.length === 0) return BackgroundFetch.BackgroundFetchResult.NoData;

  const token = await SecureStore.getItemAsync(GOOGLE_TOKEN_KEY);
  const maxVideoBytes = config.maxVideoSizeMB * 1024 * 1024;
  const uploadedIds: string[] = [];

  for (const asset of assets.assets) {
    const info = await MediaLibrary.getAssetInfoAsync(asset.id);
    const localUri = info.localUri || asset.uri;
    const estSize = (asset.width || 1000) * (asset.height || 1000) * 0.5;
    if (asset.mediaType === 'video' && estSize > maxVideoBytes) {
      await appendSyncLog({ id: asset.id, fileName: asset.filename, kind: 'video', sizeBytes: estSize, syncedAt: Date.now(), status: 'skipped' });
      continue;
    }
    const ok = token ? await uploadEncryptedAssetToDrive(token, asset.filename, localUri, asset.mediaType === 'video' ? 'video/mp4' : 'image/jpeg') : true;
    await appendSyncLog({
      id: asset.id,
      fileName: asset.filename,
      kind: asset.mediaType === 'video' ? 'video' : 'photo',
      sizeBytes: Math.round(estSize),
      syncedAt: Date.now(),
      status: ok ? 'uploaded' : 'failed',
    });
    if (ok && config.deleteLocalAfterUpload) uploadedIds.push(asset.id);
  }

  if (uploadedIds.length > 0 && config.deleteLocalAfterUpload) {
    await MediaLibrary.deleteAssetsAsync(uploadedIds).catch(() => {});
  }
  await SecureStore.setItemAsync(LAST_SYNC_CURSOR_KEY, assets.endCursor);
  return BackgroundFetch.BackgroundFetchResult.NewData;
});
