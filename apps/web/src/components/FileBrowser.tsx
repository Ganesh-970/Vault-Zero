import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  File as FileIcon,
  Star,
  Download,
  Share2,
  Trash2,
  Lock,
  Grid2x2,
  List,
  Search,
  FolderPlus,
  Upload,
  ChevronRight,
  RotateCcw,
  Zap,
  ShieldCheck,
  FileArchive,
  CheckSquare,
  Square,
  Eye,
  X,
} from 'lucide-react';
import type { CloudAccount, FileItem, FolderItem } from '../types';
import { formatBytes, formatDate, formatSpeed } from '../lib/utils';
import { PROVIDER_META } from '../lib/cloudEngine';

interface FileBrowserProps {
  title: string;
  subtitle?: string;
  files: FileItem[];
  folders: FolderItem[];
  currentFolderId: string | null;
  onOpenFolder: (id: string | null) => void;
  cloudAccounts: CloudAccount[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isTrash?: boolean;
  isSafeView?: boolean;
  onUploadFiles: (files: FileList | File[]) => void;
  onCreateFolder: () => void;
  onPreview: (file: FileItem) => void;
  onDownload: (file: FileItem, bypassCache?: boolean) => void;
  onDownloadZip: (files: FileItem[], zipName: string) => void;
  onDownloadFolderZip: (folder: FolderItem) => void;
  onShare: (file: FileItem) => void;
  onToggleStar: (file: FileItem) => void;
  onMoveToSafe?: (file: FileItem) => void;
  onTrash: (file: FileItem) => void;
  onBulkTrash: (files: FileItem[]) => void;
  onRestore?: (file: FileItem) => void;
  onDeletePermanent?: (file: FileItem) => void;
  onDeleteFolder?: (folder: FolderItem) => void;
  onEmptyTrash?: () => void;
}

export const FileBrowser: React.FC<FileBrowserProps> = ({
  title,
  subtitle,
  files,
  folders,
  currentFolderId,
  onOpenFolder,
  cloudAccounts,
  searchQuery,
  onSearchChange,
  isTrash = false,
  isSafeView = false,
  onUploadFiles,
  onCreateFolder,
  onPreview,
  onDownload,
  onDownloadZip,
  onDownloadFolderZip,
  onShare,
  onToggleStar,
  onMoveToSafe,
  onTrash,
  onBulkTrash,
  onRestore,
  onDeletePermanent,
  onDeleteFolder,
  onEmptyTrash,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [dragOver, setDragOver] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; file: FileItem } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds(new Set());
        setCtxMenu(null);
      }
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedFiles = useMemo(
    () => files.filter((f) => selectedIds.has(f.id)),
    [files, selectedIds]
  );

  const breadcrumbs = useMemo(() => {
    const chain: FolderItem[] = [];
    let cur = currentFolderId;
    const guard = new Set<string>();
    while (cur && !guard.has(cur)) {
      guard.add(cur);
      const found = folders.find((f) => f.id === cur);
      if (!found) break;
      chain.unshift(found);
      cur = found.parentId;
    }
    return chain;
  }, [currentFolderId, folders]);

  const sortedFiles = useMemo(() => {
    const arr = [...files];
    if (sortBy === 'name') arr.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'size') arr.sort((a, b) => b.sizeBytes - a.sizeBytes);
    else arr.sort((a, b) => b.updatedAt - a.updatedAt);
    return arr;
  }, [files, sortBy]);

  const visibleFolders = useMemo(() => {
    if (searchQuery.trim() || isTrash) return [];
    return folders.filter((f) => f.parentId === currentFolderId);
  }, [folders, currentFolderId, searchQuery, isTrash]);

  const getFileIcon = (file: FileItem, sizeClass = 'w-5 h-5') => {
    if (file.category === 'photo') return <ImageIcon className={`${sizeClass} text-[var(--indigo)]`} />;
    if (file.category === 'video') return <Film className={`${sizeClass} text-[var(--amber)]`} />;
    if (file.category === 'audio') return <Music className={`${sizeClass} text-[var(--emerald)]`} />;
    if (file.category === 'archive') return <Archive className={`${sizeClass} text-[var(--fg-muted)]`} />;
    if (file.category === 'document') return <FileText className={`${sizeClass} text-sky-400`} />;
    return <FileIcon className={`${sizeClass} text-[var(--fg-muted)]`} />;
  };

  const getProviderColor = (id: string) => cloudAccounts.find((c) => c.id === id)?.color || '#71717A';

  const getProviderShort = (file: FileItem) => {
    const unique = Array.from(new Set(file.chunks.map((c) => c.provider)));
    if (unique.length === 1) return PROVIDER_META[unique[0]].short;
    return `${unique.length} clouds`;
  };

  return (
    <div
      className="h-full flex flex-col relative"
      onDragOver={(e) => {
        if (isTrash) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) onUploadFiles(e.dataTransfer.files);
      }}
    >
      {dragOver && (
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="surface rounded-3xl px-12 py-10 text-center border-2 border-dashed border-[var(--emerald)] shadow-[var(--shadow-md)]">
            <Upload className="w-10 h-10 mx-auto mb-3 text-[var(--emerald)]" />
            <div className="text-[18px] font-semibold">
              {isSafeView ? 'Drop to lock inside Zero-Knowledge Safe' : 'Drop to encrypt & upload in parallel'}
            </div>
            <div className="text-[13px] text-[var(--fg-muted)] mt-1">
              Subfolders preserved automatically · AES-256-GCM before upload
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        // @ts-expect-error webkitdirectory supported across desktop browsers
        webkitdirectory="true"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Right-click context menu */}
      {ctxMenu && !isTrash && (
        <div
          style={{ left: Math.min(window.innerWidth - 200, ctxMenu.x), top: Math.min(window.innerHeight - 230, ctxMenu.y) }}
          className="fixed z-50 w-48 surface rounded-xl shadow-[var(--shadow-md)] py-1.5 text-[12.5px] animate-scale-in"
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={() => { onPreview(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 text-[var(--fg-muted)]" /> Preview
          </button>
          <button onClick={() => { onDownload(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2">
            <Download className="w-3.5 h-3.5 text-[var(--emerald)]" /> Instant Download
          </button>
          <button onClick={() => { onShare(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2">
            <Share2 className="w-3.5 h-3.5 text-[var(--fg-muted)]" /> Encrypted Share
          </button>
          <button onClick={() => { onToggleStar(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2">
            <Star className="w-3.5 h-3.5 text-[var(--amber)]" /> {ctxMenu.file.starred ? 'Remove Star' : 'Star File'}
          </button>
          {onMoveToSafe && !ctxMenu.file.inSafe && (
            <button onClick={() => { onMoveToSafe(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-hover)] flex items-center gap-2 text-[var(--indigo)]">
              <Lock className="w-3.5 h-3.5" /> Move to Locked Safe
            </button>
          )}
          <div className="my-1 border-t border-[var(--border)]" />
          <button onClick={() => { onTrash(ctxMenu.file); setCtxMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--rose-soft)] flex items-center gap-2 text-[var(--rose)]">
            <Trash2 className="w-3.5 h-3.5" /> Move to Trash
          </button>
        </div>
      )}

      {/* Header */}
      <div className="px-6 pt-6 pb-4 flex flex-col gap-4 border-b border-[var(--border)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[22px] font-semibold tracking-tight">
              <span>{title}</span>
              {isSafeView && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--emerald-soft)] text-[var(--emerald)]">
                  <ShieldCheck className="w-3 h-3" /> ARGON2ID + E2EE
                </span>
              )}
            </div>
            {subtitle && <p className="text-[13px] text-[var(--fg-muted)] mt-0.5">{subtitle}</p>}

            {!isTrash && breadcrumbs.length > 0 && (
              <div className="flex items-center gap-1 mt-2 text-[12.5px] text-[var(--fg-muted)]">
                <button onClick={() => onOpenFolder(null)} className="hover:text-[var(--fg)] transition-colors">
                  {title}
                </button>
                {breadcrumbs.map((b) => (
                  <React.Fragment key={b.id}>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                    <button onClick={() => onOpenFolder(b.id)} className="hover:text-[var(--fg)] transition-colors font-medium text-[var(--fg)]">
                      {b.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isTrash && files.length > 0 && onEmptyTrash && (
              <button onClick={onEmptyTrash} className="h-8.5 px-3 rounded-lg bg-[var(--rose-soft)] text-[var(--rose)] text-[12.5px] font-medium hover:opacity-85 transition-opacity">
                Empty trash
              </button>
            )}
            {!isTrash && (
              <>
                <button onClick={onCreateFolder} className="h-8.5 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1.5 transition-colors">
                  <FolderPlus className="w-3.5 h-3.5 opacity-80" />
                  <span className="hidden sm:inline">New folder</span>
                </button>
                <button onClick={() => folderInputRef.current?.click()} className="h-8.5 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium hidden md:flex items-center gap-1.5 transition-colors">
                  <Folder className="w-3.5 h-3.5 opacity-80" />
                  Upload folder
                </button>
                <button onClick={() => fileInputRef.current?.click()} className="h-8.5 px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium flex items-center gap-1.5 hover:opacity-90 transition-opacity">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-select bulk toolbar */}
        {selectedFiles.length > 0 && !isTrash ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-strong)] animate-fade-in">
            <span className="text-[12.5px] font-medium">
              {selectedFiles.length} selected ({formatBytes(selectedFiles.reduce((s, f) => s + f.sizeBytes, 0))})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  onDownloadZip(selectedFiles, `VaultZero-${selectedFiles.length}-files.zip`);
                  setSelectedIds(new Set());
                }}
                className="h-7.5 px-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12px] font-medium flex items-center gap-1"
              >
                <FileArchive className="w-3.5 h-3.5" /> Download ZIP
              </button>
              <button
                onClick={() => {
                  onBulkTrash(selectedFiles);
                  setSelectedIds(new Set());
                }}
                className="h-7.5 px-2.5 rounded-lg text-[var(--rose)] hover:bg-[var(--rose-soft)] text-[12px] font-medium flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
              <button onClick={() => setSelectedIds(new Set())} className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search files instantly… (Ctrl+K)"
                className="w-full h-8.5 pl-8.5 pr-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12.5px] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'size')}
                className="h-8 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] text-[var(--fg-muted)] focus:outline-none"
              >
                <option value="newest">Recent</option>
                <option value="name">Name</option>
                <option value="size">Size</option>
              </select>

              <div className="flex items-center p-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)]">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${viewMode === 'grid' ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]' : 'text-[var(--fg-subtle)] hover:text-[var(--fg)]'}`}
                  title="Grid view"
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${viewMode === 'list' ? 'bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[var(--shadow-sm)]' : 'text-[var(--fg-subtle)] hover:text-[var(--fg)]'}`}
                  title="List view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main area */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
        {visibleFolders.length > 0 && (
          <section>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-subtle)] mb-2.5">
              Folders
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {visibleFolders.map((folder) => (
                <div
                  key={folder.id}
                  onClick={() => onOpenFolder(folder.id)}
                  className="group surface rounded-xl px-3.5 py-3 flex items-center justify-between gap-2 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Folder className="w-4.5 h-4.5 text-[var(--fg-muted)] group-hover:text-[var(--fg)] shrink-0" />
                    <span className="text-[13px] font-medium truncate">{folder.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onDownloadFolderZip(folder)}
                      title="Download folder as ZIP"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--emerald)] hover:bg-[var(--emerald-soft)]"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                    </button>
                    {onDeleteFolder && (
                      <button
                        onClick={() => onDeleteFolder(folder)}
                        title="Delete folder"
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {visibleFolders.length === 0 && sortedFiles.length === 0 && (
          <div className="py-20 text-center animate-fade-in">
            <div className="w-14 h-14 rounded-2xl surface mx-auto mb-4 flex items-center justify-center">
              {isTrash ? <Trash2 className="w-6 h-6 text-[var(--fg-subtle)]" /> : isSafeView ? <Lock className="w-6 h-6 text-[var(--indigo)]" /> : <Upload className="w-6 h-6 text-[var(--fg-subtle)]" />}
            </div>
            <h3 className="text-[15px] font-medium">
              {isTrash ? 'Trash is clean' : searchQuery ? `No matches for “${searchQuery}”` : isSafeView ? 'Your Locked Safe is empty' : 'No files here yet'}
            </h3>
            <p className="text-[13px] text-[var(--fg-muted)] mt-1 max-w-sm mx-auto">
              {isTrash ? 'Deleted files stay here for 30 days so you can restore them anytime.' : isSafeView ? 'Drag sensitive IDs, tax docs, or private photos here. Even filenames are AES-256-GCM encrypted.' : 'Drag and drop photos, videos, documents, or entire folders (subfolders preserved).'}
            </p>
            {!isTrash && (
              <button onClick={() => fileInputRef.current?.click()} className="mt-5 h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[13px] font-medium hover:opacity-90">
                Choose files to upload
              </button>
            )}
          </div>
        )}

        {sortedFiles.length > 0 && viewMode === 'grid' && (
          <section>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--fg-subtle)] mb-2.5">
              Files ({sortedFiles.length}) · Right-click for actions
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {sortedFiles.map((file) => {
                const isSelected = selectedIds.has(file.id);
                return (
                  <div
                    key={file.id}
                    onClick={() => onPreview(file)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setCtxMenu({ x: e.clientX, y: e.clientY, file });
                    }}
                    className={`group surface rounded-2xl overflow-hidden flex flex-col hover:border-[var(--border-strong)] transition-all cursor-pointer animate-fade-in ${
                      isSelected ? 'ring-2 ring-[var(--emerald)]' : ''
                    }`}
                  >
                    <div className="h-36 bg-[var(--bg-subtle)] relative overflow-hidden flex items-center justify-center">
                      {file.thumbnailDataUrl ? (
                        <img src={file.thumbnailDataUrl} alt={file.name} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
                      ) : (
                        <div className="flex flex-col items-center gap-2 opacity-80">
                          {getFileIcon(file, 'w-8 h-8')}
                          <span className="text-[10px] font-mono uppercase text-[var(--fg-subtle)]">{file.name.split('.').pop() || 'FILE'}</span>
                        </div>
                      )}

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {!isTrash && (
                          <button
                            onClick={(e) => toggleSelect(file.id, e)}
                            className={`w-6 h-6 rounded-md bg-black/55 backdrop-blur-md text-white flex items-center justify-center transition-opacity ${
                              isSelected ? 'opacity-100 text-emerald-300' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {isSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {file.cachedLocally && !file.inSafe && (
                          <span title="Cached locally — < 1 ms open" className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-md text-[10px] font-mono text-emerald-300">
                            <Zap className="w-2.5 h-2.5" /> INSTANT
                          </span>
                        )}
                        {file.inSafe && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-md text-[10px] font-mono text-indigo-300">
                            <Lock className="w-2.5 h-2.5" /> SAFE
                          </span>
                        )}
                      </div>

                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                        {!isTrash ? (
                          <>
                            <button onClick={() => onDownload(file)} title="Ultra-fast download" className="w-7 h-7 rounded-lg bg-black/65 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/85">
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => onShare(file)} title="Zero-knowledge share link" className="w-7 h-7 rounded-lg bg-black/65 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/85">
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => onToggleStar(file)} title={file.starred ? 'Unstar' : 'Star'} className="w-7 h-7 rounded-lg bg-black/65 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/85">
                              <Star className={`w-3.5 h-3.5 ${file.starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                            </button>
                          </>
                        ) : (
                          <button onClick={() => onRestore?.(file)} className="h-7 px-2 rounded-lg bg-black/70 text-emerald-300 text-[11px] font-medium flex items-center gap-1">
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-3 flex flex-col gap-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium truncate leading-snug" title={file.name}>{file.name}</span>
                        {file.starred && !isTrash && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0 mt-0.5" />}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--fg-subtle)] tabular">
                        <span className="font-mono">
                          {formatBytes(file.sizeBytes)}
                          {file.compressedFromBytes ? ' · WebP' : ''}
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getProviderColor(file.chunks[0]?.cloudAccountId) }} />
                          {getProviderShort(file)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {sortedFiles.length > 0 && viewMode === 'list' && (
          <section className="surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-subtle)]">
                    <th className="py-2.5 px-4 font-medium">Name</th>
                    <th className="py-2.5 px-3 font-medium">Cloud Pool</th>
                    <th className="py-2.5 px-3 font-medium">Size</th>
                    <th className="py-2.5 px-3 font-medium">Speed</th>
                    <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Modified</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-[13px]">
                  {sortedFiles.map((file) => (
                    <tr
                      key={file.id}
                      onClick={() => onPreview(file)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setCtxMenu({ x: e.clientX, y: e.clientY, file });
                      }}
                      className="hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {!isTrash && (
                            <button onClick={(e) => toggleSelect(file.id, e)} className="text-[var(--fg-subtle)] hover:text-[var(--emerald)]">
                              {selectedIds.has(file.id) ? <CheckSquare className="w-3.5 h-3.5 text-[var(--emerald)]" /> : <Square className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          {getFileIcon(file, 'w-4 h-4 shrink-0')}
                          <span className="font-medium truncate max-w-[260px]">{file.name}</span>
                          {file.cachedLocally && !file.inSafe && <span className="text-[10px] font-mono text-[var(--emerald)] hidden md:inline">⚡0ms</span>}
                          {file.inSafe && <Lock className="w-3 h-3 text-[var(--indigo)] shrink-0" />}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[12px] text-[var(--fg-muted)] font-mono">{getProviderShort(file)}</td>
                      <td className="py-2.5 px-3 text-[12px] font-mono text-[var(--fg-muted)] tabular">{formatBytes(file.sizeBytes)}</td>
                      <td className="py-2.5 px-3 text-[12px] font-mono text-[var(--emerald)] tabular">{formatSpeed(file.lastSpeedMBps)}</td>
                      <td className="py-2.5 px-3 text-[12px] text-[var(--fg-subtle)] hidden sm:table-cell">{formatDate(file.updatedAt)}</td>
                      <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {!isTrash ? (
                            <>
                              <button onClick={() => onDownload(file)} className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-active)]" title="Download"><Download className="w-3.5 h-3.5" /></button>
                              <button onClick={() => onShare(file)} className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--fg)] hover:bg-[var(--bg-active)]" title="Share"><Share2 className="w-3.5 h-3.5" /></button>
                              {onMoveToSafe && !file.inSafe && <button onClick={() => onMoveToSafe(file)} className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--indigo)] hover:bg-[var(--indigo-soft)]" title="Lock inside Safe"><Lock className="w-3.5 h-3.5" /></button>}
                              <button onClick={() => onTrash(file)} className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--fg-subtle)] hover:text-[var(--rose)] hover:bg-[var(--rose-soft)]" title="Move to Trash"><Trash2 className="w-3.5 h-3.5" /></button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => onRestore?.(file)} className="h-7 px-2.5 rounded-md text-[11.5px] font-medium text-[var(--emerald)] hover:bg-[var(--emerald-soft)]">Restore</button>
                              <button onClick={() => onDeletePermanent?.(file)} className="h-7 px-2.5 rounded-md text-[11.5px] font-medium text-[var(--rose)] hover:bg-[var(--rose-soft)]">Delete</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
