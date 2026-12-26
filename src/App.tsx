import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bookmark,
  Compass,
  Download,
  Film,
  Home,
  Info,
  Play,
  Plus,
  Search,
  Tv,
  User,
  WifiOff,
} from 'lucide-react';
import type {
  DownloadRecordDTO,
  EpisodeDTO,
  GenreDTO,
  MediaItemDTO,
  PlaybackProgressDTO,
  UserSessionDTO,
  WatchlistEntryDTO,
} from './shared/types.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { putOfflinePackage } from './lib/offlineStorage.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import { BrandLogo } from './components/BrandLogo.tsx';
import { PosterArt } from './components/PosterArt.tsx';
import { MediaCarousel } from './components/MediaCarousel.tsx';
import { MediaDetailModal } from './components/MediaDetailModal.tsx';
import { ShakaPlayerModal } from './components/ShakaPlayerModal.tsx';
import { DownloadsView } from './components/DownloadsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';

type NavView = 'home' | 'movies' | 'tv' | 'explore' | 'mylist' | 'downloads' | 'profile' | 'admin';

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [activeView, setActiveView] = useState<NavView>('home');
  const [scrolled, setScrolled] = useState(false);

  // Catalog state
  const [catalog, setCatalog] = useState<MediaItemDTO[]>([]);
  const [genres, setGenres] = useState<GenreDTO[]>([]);
  const [visibleCategorySlugs, setVisibleCategorySlugs] = useState<Set<string>>(new Set());
  const [tmdbConfigured, setTmdbConfigured] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // User & personalized state
  const [userSession, setUserSession] = useState<UserSessionDTO | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistEntryDTO[]>([]);
  const [progressList, setProgressList] = useState<PlaybackProgressDTO[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecordDTO[]>([]);

  // Discovery filters
  const [searchQuery, setSearchQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<MediaItemDTO[]>([]);
  const [searchingTmdb, setSearchingTmdb] = useState(false);
  const [genreFilter, setGenreFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'trending' | 'rating' | 'latest' | 'title'>('trending');

  // Active modals & toast
  const [selectedItem, setSelectedItem] = useState<MediaItemDTO | null>(null);
  const [playerTarget, setPlayerTarget] = useState<{
    item: MediaItemDTO;
    episode?: EpisodeDTO | null;
    initialPos?: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error('Unable to load the PALPLAY catalog.');
      const data = await res.json();
      setCatalog(data.items ?? []);
      setGenres(data.genres ?? []);
      setTmdbConfigured(Boolean(data.tmdbConfigured));
      const slugs = new Set<string>(
        (data.categories ?? []).map((c: { slug: string }) => c.slug),
      );
      setVisibleCategorySlugs(slugs);
    } catch (e) {
      setCatalogError(e instanceof Error ? e.message : 'Unable to reach PALPLAY server.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadUserData = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const [syncRes, wlRes, prRes, dlRes] = await Promise.all([
        authFetch('/api/auth/sync', { method: 'POST' }),
        authFetch('/api/watchlist'),
        authFetch('/api/progress'),
        authFetch('/api/downloads'),
      ]);
      if (syncRes.ok) {
        const s = await syncRes.json();
        setUserSession(s.user);
      }
      if (wlRes.ok) {
        const w = await wlRes.json();
        setWatchlist(w.items ?? []);
      }
      if (prRes.ok) {
        const p = await prRes.json();
        setProgressList(p.items ?? []);
      }
      if (dlRes.ok) {
        const d = await dlRes.json();
        setDownloads(d.items ?? []);
      }
    } catch {
      // Quietly handle transient network loss when offline
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        loadUserData();
      } else {
        setUserSession(null);
        setWatchlist([]);
        setProgressList([]);
        setDownloads([]);
      }
    });
    return () => unsub();
  }, [loadUserData]);

  // Live TMDB search when user types in Explore and server has TMDB_API_KEY
  useEffect(() => {
    if (activeView !== 'explore' || !tmdbConfigured || searchQuery.trim().length < 2) {
      setTmdbResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingTmdb(true);
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(searchQuery.trim())}`);
        if (res.ok) {
          const data = await res.json();
          const mapped: MediaItemDTO[] = (data.results ?? []).map(
            (r: {
              tmdbId: number;
              contentType: 'movie' | 'tv';
              title: string;
              overview: string;
              posterUrl: string | null;
              backdropUrl: string | null;
              releaseDate: string | null;
              rating: number;
              language: string;
            }) => ({
              id: r.tmdbId,
              tmdbId: r.tmdbId,
              contentType: r.contentType,
              title: r.title,
              originalTitle: null,
              slug: `tmdb-${r.tmdbId}`,
              tagline: null,
              overview: r.overview,
              posterUrl: r.posterUrl,
              backdropUrl: r.backdropUrl,
              posterPalette: '#0B1324|#1E293B|#3B82F6',
              posterMotif: 'geometry',
              releaseDate: r.releaseDate,
              releaseYear: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : null,
              runtimeMinutes: null,
              rating: r.rating,
              maturityRating: 'NR',
              language: r.language,
              country: 'International',
              director: null,
              castMembers: [],
              productionCompanies: [],
              keywords: [],
              featured: false,
              trendingScore: 0,
              categories: [],
              genres: [],
              availabilityStatus: 'coming_soon',
              offlinePermitted: false,
              sources: [],
              subtitles: [],
              sourceOrigin: 'tmdb_live',
            }),
          );
          setTmdbResults(mapped);
        }
      } catch {
        setTmdbResults([]);
      } finally {
        setSearchingTmdb(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [activeView, searchQuery, tmdbConfigured]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in to PALPLAY.');
    } catch {
      showToast('Sign-in was cancelled or blocked by your browser.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setActiveView('home');
    showToast('Signed out.');
  };

  const savedKeys = useMemo(
    () => new Set(watchlist.map((w) => `${w.contentType}-${w.contentType === 'movie' ? w.movieId : w.showId}`)),
    [watchlist],
  );

  const progressMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of progressList) {
      const id = p.contentType === 'movie' ? p.movieId : p.showId;
      if (id) map.set(`${p.contentType}-${id}`, p.completionPercent);
    }
    return map;
  }, [progressList]);

  const handleToggleWatchlist = async (item: MediaItemDTO) => {
    if (!auth.currentUser) {
      handleSignIn();
      return;
    }
    if (item.sourceOrigin === 'tmdb_live') {
      showToast('External TMDB titles must be licensed into the catalog before saving.');
      return;
    }
    const res = await authFetch('/api/watchlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ contentType: item.contentType, contentId: item.id }),
    });
    if (res.ok) {
      const data = await res.json();
      showToast(data.saved ? `Saved "${item.title}" to My List.` : `Removed "${item.title}" from My List.`);
      await loadUserData();
    }
  };

  const handleQueueDownload = async (item: MediaItemDTO, quality: string, episode?: EpisodeDTO | null) => {
    if (!auth.currentUser) {
      handleSignIn();
      return;
    }
    const sizeMap: Record<string, number> = { '360p': 240, '480p': 410, '720p': 780, '1080p': 1640, '4K': 4200 };
    const title = episode ? `${item.title} — E${episode.episodeNumber}: ${episode.title}` : item.title;
    const estimatedSizeMb = sizeMap[quality] ?? 650;

    const res = await authFetch('/api/downloads', {
      method: 'POST',
      body: JSON.stringify({
        contentType: item.contentType,
        movieId: item.contentType === 'movie' ? item.id : null,
        showId: item.contentType === 'tv' ? item.id : null,
        episodeId: episode?.id ?? null,
        title,
        quality,
        estimatedSizeMb,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const storageKey = data.download?.storageKey ?? `palplay-${item.id}-${quality}`;
      // Store package metadata & poster in browser IndexedDB / Cache Storage
      await putOfflinePackage({
        id: storageKey,
        contentType: item.contentType,
        movieId: item.contentType === 'movie' ? item.id : null,
        showId: item.contentType === 'tv' ? item.id : null,
        episodeId: episode?.id ?? null,
        title,
        quality,
        estimatedSizeMb,
        storedBytes: 0,
        progressPercent: 25,
        status: 'downloading',
        licenseExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
        savedAt: new Date().toISOString(),
        overview: item.overview,
        posterUrl: item.posterUrl,
      }).catch(() => {});
      await authFetch(`/api/downloads/${data.download.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'downloading', progressPercent: 25 }),
      });
      showToast(`Queued "${title}" (${quality}) in Downloads.`);
      await loadUserData();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error ?? 'Could not queue download.');
    }
  };

  const handleSaveProgress = async (positionSec: number, durationSec: number) => {
    if (!auth.currentUser || !playerTarget || positionSec < 2) return;
    if (playerTarget.item.sourceOrigin === 'tmdb_live') return;
    await authFetch('/api/progress', {
      method: 'POST',
      body: JSON.stringify({
        contentType: playerTarget.item.contentType,
        movieId: playerTarget.item.contentType === 'movie' ? playerTarget.item.id : null,
        showId: playerTarget.item.contentType === 'tv' ? playerTarget.item.id : null,
        episodeId: playerTarget.episode?.id ?? null,
        positionSeconds: positionSec,
        durationSeconds: durationSec,
      }),
    }).catch(() => {});
    loadUserData();
  };

  const heroItem = useMemo(
    () => catalog.find((c) => c.featured && c.backdropUrl) ?? catalog[0] ?? null,
    [catalog],
  );

  // Filter lists for carousels
  const continueWatchingItems = useMemo(
    () => progressList.map((p) => p.item).filter((x): x is MediaItemDTO => Boolean(x)),
    [progressList],
  );
  const byCategory = (slug: string) =>
    catalog.filter((c) => c.categories.includes(slug) || c.genres.some((g) => g.slug === slug));

  const distinctYears = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.releaseYear).filter((y): y is number => Boolean(y)))).sort((a, b) => b - a),
    [catalog],
  );
  const distinctLanguages = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.language))).sort(),
    [catalog],
  );
  const distinctCountries = useMemo(
    () => Array.from(new Set(catalog.map((c) => c.country))).sort(),
    [catalog],
  );

  const filteredDiscovery = useMemo(() => {
    let list = catalog;
    if (activeView === 'movies') list = list.filter((c) => c.contentType === 'movie');
    if (activeView === 'tv') list = list.filter((c) => c.contentType === 'tv');
    if (genreFilter !== 'all') {
      list = list.filter((c) => c.genres.some((g) => g.slug === genreFilter));
    }
    if (yearFilter !== 'all') {
      list = list.filter((c) => String(c.releaseYear) === yearFilter);
    }
    if (languageFilter !== 'all') {
      list = list.filter((c) => c.language === languageFilter);
    }
    if (countryFilter !== 'all') {
      list = list.filter((c) => c.country === countryFilter);
    }
    if (searchQuery.trim() && activeView === 'explore') {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((c) =>
        [
          c.title,
          c.overview,
          c.director ?? '',
          c.language,
          c.country,
          String(c.releaseYear ?? ''),
          ...c.castMembers,
          ...c.keywords,
          ...c.genres.map((g) => g.name),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    }
    if (sortBy === 'rating') return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'latest') return [...list].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    if (sortBy === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort((a, b) => b.trendingScore - a.trendingScore);
  }, [catalog, activeView, genreFilter, yearFilter, languageFilter, countryFilter, searchQuery, sortBy]);

  const navigateTo = (view: NavView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks: Array<{ id: NavView; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'movies', label: 'Movies' },
    { id: 'tv', label: 'TV Shows' },
    { id: 'explore', label: 'Explore' },
    { id: 'mylist', label: 'My List' },
  ];

  const isVisible = (slug: string) => visibleCategorySlugs.size === 0 || visibleCategorySlugs.has(slug);

  return (
    <div className="min-h-screen bg-[#07080C] text-[#F1F5F9]">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
          scrolled || activeView !== 'home'
            ? 'border-b border-white/[0.08] bg-[#07080C]/92 backdrop-blur-md'
            : 'bg-gradient-to-b from-black/80 via-black/40 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
          {/* Zone 1: Brand mark */}
          <button onClick={() => navigateTo('home')} className="focus:outline-none">
            <BrandLogo size="md" />
          </button>

          {/* Zone 2: 5 concise single-line links */}
          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => navigateTo(link.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeView === link.id ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex shrink-0 items-center">
            {userSession ? (
              <button
                onClick={() => navigateTo('profile')}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-white transition hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <User className="h-3.5 w-3.5" />
                <span>Account</span>
              </button>
            ) : (
              <button
                onClick={handleSignIn}
                className="h-9 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-h-[85vh]">
        {loadingCatalog && activeView === 'home' ? (
          <div className="h-[72vh] animate-pulse bg-[#0F1219]" />
        ) : catalogError && activeView === 'home' ? (
          <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
            <h1 className="font-display text-2xl font-semibold text-white">Catalog Unavailable</h1>
            <p className="mt-2 max-w-md text-sm text-slate-400">{catalogError}</p>
            <button
              onClick={loadCatalog}
              className="mt-5 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white"
            >
              Retry
            </button>
          </div>
        ) : activeView === 'home' ? (
          <div className="pb-24">
            {/* Hero Showcase */}
            {heroItem && (
              <section className="relative flex min-h-[68vh] w-full items-end overflow-hidden md:min-h-[78vh]">
                <div className="absolute inset-0">
                  <PosterArt
                    title={heroItem.title}
                    posterUrl={heroItem.backdropUrl ?? heroItem.posterUrl}
                    palette={heroItem.posterPalette}
                    motif={heroItem.posterMotif}
                    aspect="backdrop"
                    className="h-full w-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#07080C] via-[#07080C]/65 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07080C] via-[#07080C]/20 to-black/35" />
                </div>

                <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-12 pt-28 sm:px-6 lg:px-10">
                  <div className="max-w-2xl">
                    <p className="text-xs font-medium text-blue-300 tracking-wide">
                      Featured Premiere
                    </p>
                    <h1 className="mt-2 font-display text-4xl font-bold leading-[1.08] text-white sm:text-5xl lg:text-6xl [text-wrap:balance]">
                      {heroItem.title}
                    </h1>
                    <p className="mt-3 text-sm text-slate-300 tabular-nums">
                      {heroItem.genres.map((g) => g.name).join(' · ')}
                      {heroItem.releaseYear ? ` · ${heroItem.releaseYear}` : ''}
                      {heroItem.runtimeMinutes ? ` · ${Math.floor(heroItem.runtimeMinutes / 60)}h ${heroItem.runtimeMinutes % 60}m` : ''}
                      {` · ${heroItem.rating.toFixed(1)}`}
                    </p>
                    <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base line-clamp-3">
                      {heroItem.overview}
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() =>
                          setPlayerTarget({
                            item: heroItem,
                            initialPos: 0,
                          })
                        }
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8] whitespace-nowrap"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        Watch Now
                      </button>
                      <button
                        onClick={() => handleToggleWatchlist(heroItem)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap"
                      >
                        {savedKeys.has(`${heroItem.contentType}-${heroItem.id}`) ? (
                          <Bookmark className="h-4 w-4 fill-current" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        My List
                      </button>
                      <button
                        onClick={() => setSelectedItem(heroItem)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:text-white whitespace-nowrap"
                      >
                        <Info className="h-4 w-4" />
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Category Carousels */}
            <div className="relative z-10 -mt-4 space-y-2">
              {continueWatchingItems.length > 0 && (
                <MediaCarousel
                  title="Continue Watching"
                  items={continueWatchingItems}
                  progressMap={progressMap}
                  onSelect={(item) => setSelectedItem(item)}
                />
              )}
              {isVisible('trending-movies') && (
                <MediaCarousel
                  title="Trending Movies"
                  items={catalog.filter((c) => c.contentType === 'movie')}
                  progressMap={progressMap}
                  onSelect={setSelectedItem}
                  onSeeAll={() => navigateTo('movies')}
                />
              )}
              {isVisible('popular-tv') && (
                <MediaCarousel
                  title="Popular TV Shows"
                  items={catalog.filter((c) => c.contentType === 'tv')}
                  progressMap={progressMap}
                  onSelect={setSelectedItem}
                  onSeeAll={() => navigateTo('tv')}
                />
              )}
              {isVisible('recently-added') && (
                <MediaCarousel
                  title="Recently Added"
                  items={[...catalog].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('african-cinema') && (
                <MediaCarousel
                  title="Popular African Cinema"
                  items={byCategory('african-cinema')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('recommended') && (
                <MediaCarousel
                  title="Recommended For You"
                  items={byCategory('recommended')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('action') && (
                <MediaCarousel
                  title="Action & Adventure"
                  items={byCategory('action')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('sci-fi') && (
                <MediaCarousel
                  title="Science Fiction"
                  items={byCategory('sci-fi')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('drama') && (
                <MediaCarousel
                  title="Drama"
                  items={byCategory('drama')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('comedy') && (
                <MediaCarousel
                  title="Comedy"
                  items={byCategory('comedy')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('documentary') && (
                <MediaCarousel
                  title="Documentaries"
                  items={byCategory('documentary')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('animation') && (
                <MediaCarousel
                  title="Animation"
                  items={byCategory('animation')}
                  onSelect={setSelectedItem}
                />
              )}
              {isVisible('family') && (
                <MediaCarousel
                  title="Family & Kids"
                  items={byCategory('family')}
                  onSelect={setSelectedItem}
                />
              )}
            </div>
          </div>
        ) : activeView === 'movies' || activeView === 'tv' || activeView === 'explore' ? (
          <div className="mx-auto max-w-[1440px] px-4 pb-24 pt-24 sm:px-6 lg:px-10">
            <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6">
              <div>
                <h1 className="font-display text-3xl font-bold text-white">
                  {activeView === 'movies' ? 'Movies' : activeView === 'tv' ? 'TV Shows' : 'Explore'}
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  {activeView === 'explore'
                    ? 'Search across titles, directors, cast, genres, languages, countries, and keywords.'
                    : 'Filter and sort the PALPLAY catalog.'}
                </p>
              </div>

              {activeView === 'explore' && (
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search movies, series, actor, director, country..."
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0F1219] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              )}

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <select
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="h-9 rounded-lg border border-white/10 bg-[#0F1219] px-3 text-slate-200 focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="all">All Genres</option>
                  {genres.map((g) => (
                    <option key={g.id} value={g.slug}>{g.name}</option>
                  ))}
                </select>
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="h-9 rounded-lg border border-white/10 bg-[#0F1219] px-3 text-slate-200 focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="all">All Years</option>
                  {distinctYears.map((y) => (
                    <option key={y} value={String(y)}>{y}</option>
                  ))}
                </select>
                <select
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                  className="h-9 rounded-lg border border-white/10 bg-[#0F1219] px-3 text-slate-200 focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="all">All Languages</option>
                  {distinctLanguages.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <select
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  className="h-9 rounded-lg border border-white/10 bg-[#0F1219] px-3 text-slate-200 focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="all">All Countries</option>
                  {distinctCountries.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'trending' | 'rating' | 'latest' | 'title')}
                  className="h-9 rounded-lg border border-white/10 bg-[#0F1219] px-3 text-slate-200 focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value="trending">Sort: Trending</option>
                  <option value="rating">Sort: Top Rated</option>
                  <option value="latest">Sort: Latest Release</option>
                  <option value="title">Sort: Title A–Z</option>
                </select>
              </div>
            </div>

            {filteredDiscovery.length === 0 ? (
              <div className="mt-12 rounded-xl border border-white/[0.08] bg-[#0F1219] p-10 text-center">
                <p className="font-display text-lg font-semibold text-white">No matching titles</p>
                <p className="mt-2 text-sm text-slate-400">Try clearing a filter or broadening your search term.</p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {filteredDiscovery.map((item) => (
                  <button
                    key={`${item.contentType}-${item.id}`}
                    onClick={() => setSelectedItem(item)}
                    className="group flex flex-col text-left focus:outline-none"
                  >
                    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1219] transition group-hover:border-white/25">
                      <PosterArt
                        title={item.title}
                        subtitle={item.releaseYear?.toString()}
                        posterUrl={item.posterUrl}
                        palette={item.posterPalette}
                        motif={item.posterMotif}
                      />
                    </div>
                    <p className="mt-2 truncate text-sm font-medium text-slate-100">{item.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-400 tabular-nums">
                      {item.releaseYear ?? '—'} · {item.country} · {item.rating.toFixed(1)}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* Live TMDB Metadata Section */}
            {activeView === 'explore' && searchQuery.trim().length >= 2 && (
              <div className="mt-12 border-t border-white/[0.08] pt-8">
                <h2 className="font-display text-lg font-semibold text-white">External Metadata (TMDB)</h2>
                {!tmdbConfigured ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Set <code className="font-mono text-blue-300">TMDB_API_KEY</code> on the server to enable live TMDB discovery alongside your PALPLAY database catalog.
                  </p>
                ) : searchingTmdb ? (
                  <p className="mt-2 text-xs text-slate-400">Searching TMDB…</p>
                ) : tmdbResults.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">No external TMDB matches found.</p>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {tmdbResults.map((item) => (
                      <button
                        key={`tmdb-${item.contentType}-${item.id}`}
                        onClick={() => setSelectedItem(item)}
                        className="group flex flex-col text-left"
                      >
                        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1219]">
                          <PosterArt
                            title={item.title}
                            posterUrl={item.posterUrl}
                            palette={item.posterPalette}
                            motif={item.posterMotif}
                          />
                        </div>
                        <p className="mt-2 truncate text-sm font-medium text-white">{item.title}</p>
                        <p className="text-xs text-slate-400">TMDB · {item.releaseYear ?? '—'}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeView === 'mylist' ? (
          <div className="mx-auto max-w-6xl px-4 pb-24 pt-24 sm:px-6 lg:px-10">
            <h1 className="font-display text-3xl font-bold text-white">My List</h1>
            <p className="mt-1 text-sm text-slate-400">
              Your saved movies and television series synced across signed-in devices.
            </p>
            {!userSession ? (
              <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#0F1219] p-10 text-center">
                <h2 className="font-display text-xl font-semibold text-white">Sign in to view My List</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                  Save films and shows to watch later from desktop, mobile web, or tablet.
                </p>
                <button
                  onClick={handleSignIn}
                  className="mt-6 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white"
                >
                  Sign In with Google
                </button>
              </div>
            ) : watchlist.length === 0 ? (
              <div className="mt-10 rounded-xl border border-white/[0.08] bg-[#0F1219] p-10 text-center">
                <h2 className="font-display text-lg font-semibold text-white">Your list is empty</h2>
                <p className="mt-2 text-sm text-slate-400">Add movies or TV shows using the My List button on any title.</p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {watchlist.map((entry) => (
                  <div key={entry.id} className="group flex flex-col">
                    <button
                      onClick={() => setSelectedItem(entry.item)}
                      className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1219] text-left transition group-hover:border-white/25"
                    >
                      <PosterArt
                        title={entry.item.title}
                        posterUrl={entry.item.posterUrl}
                        palette={entry.item.posterPalette}
                        motif={entry.item.posterMotif}
                      />
                    </button>
                    <p className="mt-2 truncate text-sm font-medium text-white">{entry.item.title}</p>
                    <div className="mt-0.5 flex items-center justify-between text-xs text-slate-400">
                      <span>{entry.item.releaseYear ?? '—'}</span>
                      <button
                        onClick={() => handleToggleWatchlist(entry.item)}
                        className="text-slate-400 transition hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeView === 'downloads' ? (
          <DownloadsView
            serverDownloads={downloads}
            isAuthenticated={Boolean(userSession)}
            onRequireAuth={handleSignIn}
            onUpdateStatus={async (id, status, progressPercent) => {
              await authFetch(`/api/downloads/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ status, progressPercent }),
              });
              await loadUserData();
            }}
            onDelete={async (id) => {
              await authFetch(`/api/downloads/${id}`, { method: 'DELETE' });
              await loadUserData();
            }}
          />
        ) : activeView === 'profile' ? (
          <ProfileView
            user={userSession}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onOpenAdmin={() => navigateTo('admin')}
            onRefreshUser={loadUserData}
          />
        ) : activeView === 'admin' && userSession ? (
          <AdminDashboardView
            currentUserRole={userSession.role}
            onBack={() => navigateTo('profile')}
            onCatalogChanged={loadCatalog}
          />
        ) : null}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.08] bg-[#07080C] pb-24 pt-10 md:pb-10">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10">
          <div>
            <BrandLogo size="sm" />
            <p className="mt-1.5 text-xs text-slate-400">Entertainment, Your Way.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <button onClick={() => navigateTo('downloads')} className="hover:text-white">
              Downloads
            </button>
            <button onClick={() => navigateTo('profile')} className="hover:text-white">
              Account &amp; Privacy
            </button>
            <button onClick={() => navigateTo('explore')} className="hover:text-white">
              Discover
            </button>
            {!isInstalled && isInstallable && (
              <button onClick={install} className="text-blue-400 hover:text-blue-300">
                Install App
              </button>
            )}
            <span>© {new Date().getFullYear()} PALPLAY</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb-zone ergonomic, compact height) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t border-white/[0.08] bg-[#07080C]/95 pb-safe backdrop-blur-md md:hidden"
      >
        {(
          [
            ['home', Home, 'Home'],
            ['movies', Film, 'Movies'],
            ['explore', Compass, 'Explore'],
            ['mylist', Bookmark, 'My List'],
            ['downloads', Download, 'Offline'],
          ] as const
        ).map(([id, Icon, label]) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              onClick={() => navigateTo(id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
                active ? 'text-[#3B82F6]' : 'text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {selectedItem && (
        <MediaDetailModal
          item={selectedItem}
          isSaved={savedKeys.has(`${selectedItem.contentType}-${selectedItem.id}`)}
          onClose={() => setSelectedItem(null)}
          onPlay={(item, episode) => {
            setSelectedItem(null);
            setPlayerTarget({ item, episode, initialPos: 0 });
          }}
          onToggleWatchlist={handleToggleWatchlist}
          onQueueDownload={handleQueueDownload}
          isAuthenticated={Boolean(userSession)}
          onRequireAuth={handleSignIn}
        />
      )}

      {playerTarget && (
        <ShakaPlayerModal
          item={playerTarget.item}
          episode={playerTarget.episode}
          initialPositionSec={playerTarget.initialPos}
          onClose={() => setPlayerTarget(null)}
          onProgressSave={handleSaveProgress}
          onReportError={async ({ sourceId, errorCode, description }) => {
            if (!auth.currentUser) {
              showToast('Sign in to submit a playback issue report.');
              return;
            }
            await authFetch('/api/reports/playback-error', {
              method: 'POST',
              body: JSON.stringify({
                sourceId,
                contentTitle: playerTarget.episode
                  ? `${playerTarget.item.title} — ${playerTarget.episode.title}`
                  : playerTarget.item.title,
                errorCode,
                description,
              }),
            });
          }}
        />
      )}

      {/* Offline Status Toast */}
      {!isOnline && (
        <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-[#1B160B] px-3 py-2 text-xs text-amber-200 shadow-lg md:bottom-6">
          <WifiOff className="h-3.5 w-3.5" />
          Offline — showing cached catalog
        </div>
      )}

      {/* Action Toast */}
      {toast && (
        <div className="fixed bottom-20 right-4 z-50 rounded-lg border border-white/15 bg-[#151A25] px-4 py-2.5 text-xs font-medium text-white shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
