import React, { useEffect, useState } from 'react';
import { Check, Download, LogOut, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import type { UserPreferencesDTO, UserSessionDTO } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface ProfileViewProps {
  user: UserSessionDTO | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onRefreshUser: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  onSignIn,
  onSignOut,
  onOpenAdmin,
  onRefreshUser,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [prefs, setPrefs] = useState<UserPreferencesDTO | null>(user?.preferences ?? null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [history, setHistory] = useState<Array<{ id: number; title: string; watchedDurationSec: number; watchedAt: string }>>([]);
  const [devices, setDevices] = useState<Array<{ id: number; deviceName: string; platform: string; lastActiveAt: string }>>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    setPrefs(user?.preferences ?? null);
    if (!user) return;
    authFetch('/api/profile/details')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.history) setHistory(d.history);
        if (d?.devices) setDevices(d.devices);
      })
      .catch(() => {});
  }, [user]);

  const handleSavePrefs = async () => {
    if (!prefs) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      const payload: Record<string, unknown> = {
        preferredLanguage: prefs.preferredLanguage,
        subtitleLanguage: prefs.subtitleLanguage,
        subtitlesEnabled: prefs.subtitlesEnabled,
        defaultQuality: prefs.defaultQuality,
        autoplayNext: prefs.autoplayNext,
        skipIntroAuto: prefs.skipIntroAuto,
        parentalControlLevel: prefs.parentalControlLevel,
        dataSaverMode: prefs.dataSaverMode,
      };
      if (/^\d{4}$/.test(pinInput)) {
        payload.parentalPin = pinInput;
      }
      const res = await authFetch('/api/profile/preferences', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setPinInput('');
        setSavedNotice(true);
        onRefreshUser();
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDevice = async (deviceId: number) => {
    const res = await authFetch(`/api/profile/devices/${deviceId}`, { method: 'DELETE' });
    if (res.ok) {
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    }
  };

  const handleDeleteAccount = async () => {
    const res = await authFetch('/api/profile/account', { method: 'DELETE' });
    if (res.ok) {
      onSignOut();
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-24 pt-28 text-center sm:px-6">
        <h1 className="font-display text-3xl font-bold text-white">Your PALPLAY Account</h1>
        <p className="mt-3 text-sm text-slate-400">
          Sign in with Google to sync watchlists, viewing progress, playback preferences, and authorized offline downloads across all devices.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={onSignIn}
            className="rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#1D4ED8]"
          >
            Sign In with Google
          </button>
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white hover:bg-white/10"
            >
              <Download className="h-4 w-4" />
              Install App
            </button>
          )}
        </div>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#0F1219] p-6 text-left">
              <h3 className="font-display text-lg font-semibold text-white">Install on iPhone or iPad</h3>
              <p className="mt-2 text-sm text-slate-300">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#2563EB] py-2 text-sm font-medium text-white"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const canAccessAdmin = ['super_admin', 'admin', 'content_manager', 'support_agent'].includes(user.role);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-24 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full object-cover border border-white/10"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#7C3AED] font-display text-xl font-bold text-white">
              {user.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl font-bold text-white">{user.displayName}</h1>
            <p className="text-sm text-slate-400">
              {user.email}
              <span aria-hidden="true"> · </span>
              <span className="capitalize">{user.role.replace('_', ' ')}</span>
              <span aria-hidden="true"> · </span>
              <span className="capitalize">{user.subscriptionTier.replace('_', ' ')} plan</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {canAccessAdmin && (
            <button
              onClick={onOpenAdmin}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Console
            </button>
          )}
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 text-xs font-medium text-white hover:bg-white/10 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Install App
            </button>
          )}
          <button
            onClick={onSignOut}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 px-4 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Preferences */}
      {prefs && (
        <section className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Playback &amp; Language</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs text-slate-400">
                Interface Language
                <select
                  value={prefs.preferredLanguage}
                  onChange={(e) => setPrefs({ ...prefs, preferredLanguage: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0F1219] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {['English', 'Swahili', 'French', 'Portuguese', 'Japanese'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-slate-400">
                Subtitle Language
                <select
                  value={prefs.subtitleLanguage}
                  onChange={(e) => setPrefs({ ...prefs, subtitleLanguage: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0F1219] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {['English', 'Swahili', 'French', 'Arabic', 'Portuguese'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-slate-400">
                Default Video Quality
                <select
                  value={prefs.defaultQuality}
                  onChange={(e) =>
                    setPrefs({ ...prefs, defaultQuality: e.target.value as UserPreferencesDTO['defaultQuality'] })
                  }
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0F1219] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {['auto', '360p', '480p', '720p', '1080p', '4K'].map((q) => (
                    <option key={q} value={q}>{q === 'auto' ? 'Automatic' : q}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-slate-400">
                Parental Control Limit
                <select
                  value={prefs.parentalControlLevel}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      parentalControlLevel: e.target.value as UserPreferencesDTO['parentalControlLevel'],
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0F1219] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="all">G / Family only</option>
                  <option value="PG">Up to PG</option>
                  <option value="PG-13">Up to PG-13</option>
                  <option value="R">All maturity ratings</option>
                </select>
              </label>
            </div>

            <label className="block max-w-xs text-xs text-slate-400">
              {prefs.pinConfigured ? 'Update Parental PIN (4 digits)' : 'Set Parental PIN (4 digits)'}
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0F1219] px-3 py-2 text-sm text-white tracking-widest focus:border-[#3B82F6] focus:outline-none"
              />
            </label>

            <div className="space-y-2.5 pt-2 text-sm text-slate-200">
              {(
                [
                  ['subtitlesEnabled', 'Enable subtitles by default'],
                  ['autoplayNext', 'Autoplay next episode'],
                  ['skipIntroAuto', 'Automatically skip authorized intros'],
                  ['dataSaverMode', 'Data saver mode on mobile networks'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                    className="h-4 w-4 rounded border-white/20 accent-[#2563EB]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={handleSavePrefs}
                disabled={saving}
                className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save Preferences'}
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                  <Check className="h-4 w-4" />
                  Saved
                </span>
              )}
            </div>
          </div>

          {/* Devices & History */}
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Connected Devices</h2>
              <div className="mt-3 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#0F1219]">
                {devices.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">No registered devices yet.</p>
                ) : (
                  devices.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Smartphone className="h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">{d.deviceName}</p>
                          <p className="text-xs text-slate-400">
                            {d.platform} · Active {new Date(d.lastActiveAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveDevice(d.id)}
                        aria-label={`Remove ${d.deviceName}`}
                        className="text-slate-500 transition hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h2 className="font-display text-lg font-semibold text-white">Recent Watch History</h2>
              <div className="mt-3 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#0F1219]">
                {history.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">Titles you watch will appear here.</p>
                ) : (
                  history.slice(0, 6).map((h) => (
                    <div key={h.id} className="flex items-center justify-between px-4 py-3 text-xs">
                      <span className="truncate font-medium text-slate-200">{h.title}</span>
                      <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                        {Math.floor(h.watchedDurationSec / 60)}m · {new Date(h.watchedAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Privacy & Deletion */}
      <div className="mt-12 border-t border-white/[0.08] pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white">Privacy &amp; Account Removal</p>
            <p className="text-xs text-slate-400">
              Permanently delete your PALPLAY database profile, watchlists, viewing progress, and saved download records.
            </p>
          </div>
          {showDeleteConfirm ? (
            <div className="flex items-center gap-2">
              <button
                onClick={handleDeleteAccount}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Delete
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="self-start rounded-lg border border-red-500/30 px-4 py-2 text-xs font-medium text-red-400 hover:bg-red-500/10"
            >
              Delete Account Data
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
