import React, { useState } from 'react';
import { X, FolderPlus } from 'lucide-react';

interface NewFolderModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
}

export const NewFolderModal: React.FC<NewFolderModalProps> = ({ open, onClose, onCreate }) => {
  const [name, setName] = useState('');
  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onCreate(clean);
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        className="surface rounded-2xl w-full max-w-sm p-5 shadow-[var(--shadow-md)] space-y-4 animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-semibold flex items-center gap-2">
            <FolderPlus className="w-4 h-4" />
            New Folder
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <input
          type="text"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Folder name (e.g. Travel 2026)"
          className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] text-[13px] focus:outline-none focus:border-[var(--border-strong)]"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8.5 px-3 rounded-lg border border-[var(--border)] text-[12.5px] font-medium hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8.5 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-medium"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
};
