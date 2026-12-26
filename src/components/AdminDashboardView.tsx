import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Plus, RefreshCw } from 'lucide-react';
import type { AdminStatsDTO, UserRole } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';

interface AdminDashboardViewProps {
  currentUserRole: UserRole;
  onBack: () => void;
  onCatalogChanged: () => void;
}

interface AdminOverviewData {
  stats: AdminStatsDTO;
  providers: Array<{
    id: number;
    name: string;
    slug: string;
    providerType: string;
    supportsDrm: boolean;
    supportsOffline: boolean;
    isActive: boolean;
    apiConfigured: boolean;
    notes: string | null;
  }>;
  sources: Array<{
    id: number;
    providerId: number;
    contentType: string;
    movieId: number | null;
    episodeId: number | null;
    manifestUrl: string | null;
    streamFormat: string;
    supportedResolutions: string;
    offlineDownloadEnabled: boolean;
    availabilityStatus: string;
  }>;
  movies: Array<{ id: number; title: string }>;
  episodes: Array<{ id: number; title: string }>;
  reports: Array<{
    id: number;
    contentTitle: string;
    errorCode: string;
    description: string;
    status: string;
    createdAt: string;
  }>;
  plans: Array<{
    id: number;
    code: string;
    name: string;
    billingCadence: string;
    monthlyPriceUsd: number;
    maxQuality: string;
    offlineDownloadsAllowed: boolean;
    adsEnabled: boolean;
  }>;
  categories: Array<{
    id: number;
    title: string;
    slug: string;
    sortOrder: number;
    isVisible: boolean;
  }>;
  users: Array<{
    id: number;
    email: string;
    displayName: string;
    role: UserRole;
    subscriptionTier: string;
    createdAt: string;
  }>;
}

type AdminTab = 'overview' | 'catalog' | 'providers' | 'users' | 'reports' | 'monetization' | 'architecture';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUserRole,
  onBack,
  onCatalogChanged,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add Movie form state
  const [movieForm, setMovieForm] = useState({
    title: '',
    overview: '',
    releaseYear: 2026,
    runtimeMinutes: 110,
    language: 'English',
    country: 'Kenya',
    director: '',
    maturityRating: 'PG-13',
    genreSlug: 'drama',
    offlinePermitted: true,
    featured: false,
  });

  // Add Provider form state
  const [providerForm, setProviderForm] = useState({
    name: '',
    slug: '',
    providerType: 'licensed_partner' as 'first_party' | 'licensed_partner' | 'open_license',
    websiteUrl: '',
    supportsDrm: false,
    supportsOffline: true,
    notes: '',
  });

  // Add Authorized Source form state
  const [sourceForm, setSourceForm] = useState({
    providerId: 1,
    movieId: 1,
    manifestUrl: '',
    streamFormat: 'hls' as 'hls' | 'dash' | 'mp4',
    offlineDownloadEnabled: true,
    availabilityStatus: 'active' as 'active' | 'coming_soon' | 'licensing_pending' | 'unavailable',
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Access denied.');
      }
      const json = (await res.json()) as AdminOverviewData;
      setData(json);
      if (json.providers[0]) {
        setSourceForm((f) => ({ ...f, providerId: json.providers[0].id }));
      }
      if (json.movies[0]) {
        setSourceForm((f) => ({ ...f, movieId: json.movies[0].id }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleAddMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/movies', {
      method: 'POST',
      body: JSON.stringify(movieForm),
    });
    if (res.ok) {
      flash('Movie added to catalog.');
      setMovieForm({ ...movieForm, title: '', overview: '', director: '' });
      await loadData();
      onCatalogChanged();
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? 'Failed to add movie.');
    }
  };

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/providers', {
      method: 'POST',
      body: JSON.stringify({
        ...providerForm,
        websiteUrl: providerForm.websiteUrl.trim() || null,
        notes: providerForm.notes.trim() || null,
      }),
    });
    if (res.ok) {
      flash('Streaming provider registered.');
      setProviderForm({
        name: '',
        slug: '',
        providerType: 'licensed_partner',
        websiteUrl: '',
        supportsDrm: false,
        supportsOffline: true,
        notes: '',
      });
      await loadData();
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? 'Failed to add provider.');
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/sources', {
      method: 'POST',
      body: JSON.stringify({
        providerId: Number(sourceForm.providerId),
        contentType: 'movie',
        movieId: Number(sourceForm.movieId),
        manifestUrl: sourceForm.manifestUrl.trim() || null,
        streamFormat: sourceForm.streamFormat,
        supportedResolutions: ['360p', '480p', '720p', '1080p'],
        offlineDownloadEnabled: sourceForm.offlineDownloadEnabled,
        drmRequired: false,
        availabilityStatus: sourceForm.availabilityStatus,
      }),
    });
    if (res.ok) {
      flash('Authorized streaming source saved.');
      setSourceForm({ ...sourceForm, manifestUrl: '' });
      await loadData();
      onCatalogChanged();
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? 'Failed to add source.');
    }
  };

  const handleResolveReport = async (id: number) => {
    const res = await authFetch(`/api/admin/reports/${id}`, { method: 'PATCH' });
    if (res.ok) {
      flash('Report marked resolved.');
      await loadData();
    }
  };

  const handleToggleCategory = async (id: number, current: boolean) => {
    const res = await authFetch(`/api/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isVisible: !current }),
    });
    if (res.ok) {
      await loadData();
      onCatalogChanged();
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    const res = await authFetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      flash('User role updated.');
      await loadData();
    }
  };

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'catalog', label: 'Catalog' },
    { id: 'providers', label: 'Providers & Sources' },
    { id: 'users', label: 'Users & Roles' },
    { id: 'reports', label: 'Playback Reports' },
    { id: 'monetization', label: 'Plans' },
    { id: 'architecture', label: 'Architecture & Mobile' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-24 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </button>
          <h1 className="font-display text-3xl font-bold text-white">Administration Console</h1>
          <p className="mt-1 text-xs text-slate-400 capitalize">
            Signed in with role: {currentUserRole.replace('_', ' ')}
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex h-10 items-center gap-2 self-start rounded-lg border border-white/10 bg-[#0F1219] px-4 text-xs text-slate-200 hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="carousel-scroll mt-5 flex gap-1 overflow-x-auto rounded-xl bg-[#0F1219] p-1 border border-white/[0.08]">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-lg px-4 py-2 text-xs font-medium transition whitespace-nowrap ${
              tab === t.id ? 'bg-[#2563EB] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          <Check className="h-4 w-4" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      ) : !data ? null : (
        <div className="mt-6">
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Registered Users', data.stats.totalUsers],
                  ['Movies in Catalog', data.stats.totalMovies],
                  ['TV Series', data.stats.totalShows],
                  ['TV Episodes', data.stats.totalEpisodes],
                  ['Streaming Providers', data.stats.totalProviders],
                  ['Active Sources', data.stats.activeSources],
                  ['Offline Downloads', data.stats.totalDownloads],
                  ['Open Error Reports', data.stats.openErrorReports],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-white/[0.08] bg-[#0F1219] p-5">
                    <p className="text-xs text-slate-400">{label}</p>
                    <p className="mt-2 font-mono text-2xl font-medium text-white tabular-nums">{val}</p>
                  </div>
                ))}
              </div>

              <div>
                <h2 className="font-display text-lg font-semibold text-white">Homepage Category Rows</h2>
                <div className="mt-3 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#0F1219]">
                  {data.categories.map((cat) => (
                    <div key={cat.id} className="flex items-center justify-between px-4 py-3 text-sm">
                      <div>
                        <span className="text-slate-100">{cat.title}</span>
                        <span className="ml-2 font-mono text-xs text-slate-500">#{cat.sortOrder}</span>
                      </div>
                      <button
                        onClick={() => handleToggleCategory(cat.id, cat.isVisible)}
                        className={`rounded-md px-3 py-1 text-xs font-medium ${
                          cat.isVisible ? 'bg-[#2563EB]/20 text-blue-300' : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {cat.isVisible ? 'Visible' : 'Hidden'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'catalog' && (
            <form
              onSubmit={handleAddMovie}
              className="max-w-2xl space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1219] p-6"
            >
              <h2 className="font-display text-lg font-semibold text-white">Add Movie to PALPLAY Catalog</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <input
                  required
                  placeholder="Title"
                  value={movieForm.title}
                  onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  placeholder="Director"
                  value={movieForm.director}
                  onChange={(e) => setMovieForm({ ...movieForm, director: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  required
                  placeholder="Year"
                  value={movieForm.releaseYear}
                  onChange={(e) => setMovieForm({ ...movieForm, releaseYear: Number(e.target.value) })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  type="number"
                  required
                  placeholder="Runtime (min)"
                  value={movieForm.runtimeMinutes}
                  onChange={(e) => setMovieForm({ ...movieForm, runtimeMinutes: Number(e.target.value) })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  placeholder="Language"
                  value={movieForm.language}
                  onChange={(e) => setMovieForm({ ...movieForm, language: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  placeholder="Country"
                  value={movieForm.country}
                  onChange={(e) => setMovieForm({ ...movieForm, country: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
              </div>
              <textarea
                required
                minLength={10}
                rows={3}
                placeholder="Synopsis / overview"
                value={movieForm.overview}
                onChange={(e) => setMovieForm({ ...movieForm, overview: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
              />
              <div className="flex flex-wrap gap-6 text-xs text-slate-300">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={movieForm.offlinePermitted}
                    onChange={(e) => setMovieForm({ ...movieForm, offlinePermitted: e.target.checked })}
                    className="accent-[#2563EB]"
                  />
                  Permit offline downloads
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={movieForm.featured}
                    onChange={(e) => setMovieForm({ ...movieForm, featured: e.target.checked })}
                    className="accent-[#2563EB]"
                  />
                  Feature in hero banner
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1D4ED8]"
              >
                <Plus className="h-4 w-4" />
                Save Movie
              </button>
            </form>
          )}

          {tab === 'providers' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleAddProvider}
                className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1219] p-6"
              >
                <h2 className="font-display text-lg font-semibold text-white">Register Authorized Provider</h2>
                <input
                  required
                  placeholder="Provider Name"
                  value={providerForm.name}
                  onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  placeholder="slug-identifier"
                  value={providerForm.slug}
                  onChange={(e) =>
                    setProviderForm({ ...providerForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 font-mono text-sm text-white"
                />
                <select
                  value={providerForm.providerType}
                  onChange={(e) =>
                    setProviderForm({
                      ...providerForm,
                      providerType: e.target.value as 'first_party' | 'licensed_partner' | 'open_license',
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                >
                  <option value="first_party">First-Party Hosted</option>
                  <option value="licensed_partner">Licensed Partner API</option>
                  <option value="open_license">Open License / Public Domain</option>
                </select>
                <textarea
                  rows={2}
                  placeholder="Licensing notes"
                  value={providerForm.notes}
                  onChange={(e) => setProviderForm({ ...providerForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8]"
                >
                  Add Provider
                </button>
              </form>

              <form
                onSubmit={handleAddSource}
                className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1219] p-6"
              >
                <h2 className="font-display text-lg font-semibold text-white">Attach Authorized Manifest URL</h2>
                <select
                  value={sourceForm.providerId}
                  onChange={(e) => setSourceForm({ ...sourceForm, providerId: Number(e.target.value) })}
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                >
                  {data.providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <select
                  value={sourceForm.movieId}
                  onChange={(e) => setSourceForm({ ...sourceForm, movieId: Number(e.target.value) })}
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                >
                  {data.movies.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
                <input
                  placeholder="https://cdn.example.com/master.m3u8 (HLS / DASH / MP4)"
                  value={sourceForm.manifestUrl}
                  onChange={(e) => setSourceForm({ ...sourceForm, manifestUrl: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 font-mono text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={sourceForm.streamFormat}
                    onChange={(e) =>
                      setSourceForm({ ...sourceForm, streamFormat: e.target.value as 'hls' | 'dash' | 'mp4' })
                    }
                    className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                  >
                    <option value="hls">HLS (.m3u8)</option>
                    <option value="dash">MPEG-DASH (.mpd)</option>
                    <option value="mp4">MP4</option>
                  </select>
                  <select
                    value={sourceForm.availabilityStatus}
                    onChange={(e) =>
                      setSourceForm({
                        ...sourceForm,
                        availabilityStatus: e.target.value as 'active' | 'coming_soon' | 'licensing_pending' | 'unavailable',
                      })
                    }
                    className="rounded-lg border border-white/10 bg-[#07080C] px-3 py-2 text-sm text-white"
                  >
                    <option value="active">Active</option>
                    <option value="licensing_pending">Licensing Pending</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={sourceForm.offlineDownloadEnabled}
                    onChange={(e) => setSourceForm({ ...sourceForm, offlineDownloadEnabled: e.target.checked })}
                    className="accent-[#2563EB]"
                  />
                  Offline download licensed for this source
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8]"
                >
                  Save Source Record
                </button>
              </form>

              <div className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-[#0F1219] p-5">
                <h3 className="font-display text-base font-semibold text-white">Registered Providers</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-slate-400">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Name</th>
                        <th className="py-2 pr-4 font-medium">Type</th>
                        <th className="py-2 pr-4 font-medium">DRM</th>
                        <th className="py-2 pr-4 font-medium">Offline</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-slate-200">
                      {data.providers.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-4 font-medium">{p.name}</td>
                          <td className="py-2.5 pr-4 capitalize">{p.providerType.replace('_', ' ')}</td>
                          <td className="py-2.5 pr-4">{p.supportsDrm ? 'Supported' : 'No'}</td>
                          <td className="py-2.5 pr-4">{p.supportsOffline ? 'Permitted' : 'No'}</td>
                          <td className="py-2.5">{p.apiConfigured ? 'Configured' : 'Awaiting URL'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0F1219]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-slate-200">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium">{u.displayName}</td>
                      <td className="px-4 py-3 text-slate-400">{u.email}</td>
                      <td className="px-4 py-3 capitalize">{u.subscriptionTier.replace('_', ' ')}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          disabled={currentUserRole !== 'super_admin' && currentUserRole !== 'admin'}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="rounded border border-white/10 bg-[#07080C] px-2 py-1 text-xs text-white disabled:opacity-50"
                        >
                          <option value="user">Regular User</option>
                          <option value="support_agent">Support Agent</option>
                          <option value="content_manager">Content Manager</option>
                          <option value="admin">Administrator</option>
                          <option value="super_admin">Super Administrator</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'reports' && (
            <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#0F1219]">
              {data.reports.length === 0 ? (
                <p className="p-6 text-sm text-slate-400">No playback error reports submitted.</p>
              ) : (
                data.reports.map((r) => (
                  <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">
                        {r.contentTitle}
                        <span className="ml-2 font-mono text-xs text-slate-400">{r.errorCode}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-300">{r.description}</p>
                      <p className="mt-1 text-xs text-slate-500 capitalize">
                        {r.status} · {new Date(r.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {r.status === 'open' && (
                      <button
                        onClick={() => handleResolveReport(r.id)}
                        className="self-start rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'monetization' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-400">
                Payment processing is intentionally inactive until PAYMENT_PROVIDER_SECRET and billing webhooks are configured.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {data.plans.map((p) => (
                  <div key={p.id} className="rounded-xl border border-white/[0.08] bg-[#0F1219] p-5">
                    <p className="font-display text-base font-semibold text-white">{p.name}</p>
                    <p className="mt-2 font-mono text-2xl font-medium text-white tabular-nums">
                      ${p.monthlyPriceUsd.toFixed(2)}
                      <span className="text-xs text-slate-400"> / mo</span>
                    </p>
                    <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                      Max quality: {p.maxQuality}
                      <br />
                      Offline downloads: {p.offlineDownloadsAllowed ? 'Included' : 'Not included'}
                      <br />
                      Ads: {p.adsEnabled ? 'Supported' : 'Ad-free'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'architecture' && (
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0F1219] p-6 text-sm leading-relaxed text-slate-300">
              <h2 className="font-display text-lg font-semibold text-white">Platform Architecture &amp; Configuration</h2>
              <p>
                PALPLAY runs a unified full-stack Node.js/Express + React/Vite PWA backed by Cloud SQL
                (PostgreSQL via Drizzle ORM with 23 normalized tables) and Firebase Authentication ID
                token verification. All API keys (such as <code className="font-mono text-blue-300">TMDB_API_KEY</code>)
                stay strictly server-side.
              </p>
              <p>
                The React Native / Expo mobile integration layer lives in <code className="font-mono text-blue-300">/mobile/README.md</code>{' '}
                and <code className="font-mono text-blue-300">/src/shared/types.ts</code>, documenting shared REST endpoints,
                Android Media3 &amp; iOS AVPlayer playback mapping, and native encrypted offline download storage.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
