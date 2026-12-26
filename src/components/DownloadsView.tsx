import React, { useEffect, useState } from 'react';
import { HardDrive, Pause, Play, RefreshCw, Trash2 } from 'lucide-react';
import type { DownloadRecordDTO } from '../shared/types.ts';
import {
  formatBytes,
  getStorageEstimate,
  listOfflinePackages,
  removeOfflinePackage,
  type OfflinePackageRecord,
  type StorageEstimateInfo,
} from '../lib/offlineStorage.ts';

interface DownloadsViewProps {
  serverDownloads: DownloadRecordDTO[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onUpdateStatus: (id: number, status: DownloadRecordDTO['status'], progressPercent?: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  serverDownloads,
  isAuthenticated,
  onRequireAuth,
  onUpdateStatus,
  onDelete,
}) => {
  const [storage, setStorage] = useState<StorageEstimateInfo>({
    usageBytes: 0,
    quotaBytes: 0,
    percentUsed: 0,
    supported: false,
  });
  const [localPackages, setLocalPackages] = useState<OfflinePackageRecord[]>([]);

  const refreshStorage = async () => {
    const [est, pkgs] = await Promise.all([getStorageEstimate(), listOfflinePackages()]);
    setStorage(est);
    setLocalPackages(pkgs);
  };

  useEffect(() => {
    refreshStorage();
  }, [serverDownloads]);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-24 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Downloads</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Manage authorized offline movies and episodes stored across browser storage and synced accounts.
          </p>
        </div>

        <button
          onClick={refreshStorage}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-white/10 bg-[#0F1219] px-4 text-xs font-medium text-slate-200 transition hover:bg-white/10 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Check Storage
        </button>
      </div>

      {/* Browser Storage Quota Summary */}
      <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#0F1219] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <HardDrive className="h-5 w-5 text-blue-400" />
            <div>
              <p className="text-sm font-medium text-white">Browser Offline Storage</p>
              <p className="text-xs text-slate-400">
                IndexedDB &amp; Cache Storage
                {storage.supported
                  ? ` · ${formatBytes(storage.usageBytes)} used of ${formatBytes(storage.quotaBytes)}`
                  : ' · Quota estimate unavailable in this browser'}
              </p>
            </div>
          </div>
          {storage.supported && (
            <span className="font-mono text-xs text-slate-300 tabular-nums">{storage.percentUsed}%</span>
          )}
        </div>
        {storage.supported && (
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED] transition-all"
              style={{ width: `${Math.max(1, storage.percentUsed)}%` }}
            />
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          Browser storage is subject to device quotas and may be cleared automatically by the operating
          system when disk space is low. Only titles licensed by their provider for offline viewing can be saved.
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#0F1219] p-10 text-center">
          <h2 className="font-display text-xl font-semibold text-white">Sign in to manage downloads</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Your offline licenses, quality preferences, and expiration windows are linked securely to your PALPLAY account.
          </p>
          <button
            onClick={onRequireAuth}
            className="mt-6 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8]"
          >
            Sign In with Google
          </button>
        </div>
      ) : serverDownloads.length === 0 && localPackages.length === 0 ? (
        <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#0F1219] p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-white">No offline items yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Open any licensed movie or episode displaying a Download action and select your preferred video quality.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-3">
          {serverDownloads.map((dl) => (
            <div
              key={dl.id}
              className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0F1219] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">{dl.title}</p>
                <p className="mt-1 text-xs text-slate-400 tabular-nums">
                  {dl.quality}
                  <span aria-hidden="true"> · </span>
                  {dl.estimatedSizeMb} MB
                  <span aria-hidden="true"> · </span>
                  <span className="capitalize">{dl.status}</span>
                  {dl.licenseExpiresAt ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      License until {new Date(dl.licenseExpiresAt).toLocaleDateString()}
                    </>
                  ) : null}
                </p>
                <div className="mt-2.5 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all ${
                      dl.status === 'failed'
                        ? 'bg-red-500'
                        : dl.status === 'paused'
                          ? 'bg-amber-400'
                          : 'bg-[#3B82F6]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, dl.progressPercent))}%` }}
                  />
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {dl.status === 'downloading' && (
                  <button
                    onClick={() => onUpdateStatus(dl.id, 'paused', dl.progressPercent)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs text-slate-200 hover:bg-white/10"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}
                {(dl.status === 'queued' || dl.status === 'paused' || dl.status === 'failed') && (
                  <button
                    onClick={() => onUpdateStatus(dl.id, 'completed', 100)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    {dl.status === 'failed' ? 'Retry' : 'Resume'}
                  </button>
                )}
                <button
                  onClick={async () => {
                    if (dl.storageKey) {
                      await removeOfflinePackage(dl.storageKey).catch(() => {});
                    }
                    await onDelete(dl.id);
                  }}
                  aria-label={`Delete ${dl.title}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:border-red-500/40 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
