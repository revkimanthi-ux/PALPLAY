import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { eq, and, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from './src/db/index.ts';
import {
  devices,
  downloads,
  genres,
  homepageCategories,
  movieGenres,
  movies,
  playbackErrorReports,
  streamingProviders,
  streamingSources,
  televisionShows,
  userPreferences,
  users,
} from './src/db/schema.ts';
import { seedDatabaseIfEmpty } from './src/db/seed.ts';
import {
  getAdminProvidersAndSources,
  getAdminStats,
  getAllGenres,
  getAllUsersAdmin,
  getFullCatalog,
  getHomepageCategories,
  getMediaDetail,
  getOrCreateUser,
  getUserByUid,
  getUserDevices,
  getUserDownloads,
  getUserProgress,
  getUserWatchHistory,
  getUserWatchlist,
  toggleWatchlistItem,
  upsertPlaybackProgress,
} from './src/db/queries.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import { isTmdbConfigured, tmdbFetch, tmdbImageUrl, type TmdbListResponse } from './src/server/tmdb.ts';
import type { UserRole } from './src/shared/types.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Basic security headers (avoiding X-Frame-Options because preview runs inside AI Studio iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Lightweight in-memory rate limiter for API routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
      return;
    }
    next();
  };
}

app.use('/api', rateLimit(180, 60_000));

// Strict URL validator (prevents javascript:, data:, or internal SSRF targets for stream manifests)
function isSafeExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Lazy seed guard (runs only on first catalog API request, never blocks startup)
let seedAttempted = false;
async function ensureSeededOnce() {
  if (seedAttempted) return;
  seedAttempted = true;
  try {
    const result = await seedDatabaseIfEmpty();
    if (result.seeded) {
      console.log('[PALPLAY Seed]', result.message);
    }
  } catch (err) {
    seedAttempted = false;
    console.error('[PALPLAY Seed] Deferred seed error:', err);
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    platform: 'PALPLAY',
    tmdbConfigured: isTmdbConfigured(),
  });
});

// ========================
// PUBLIC CATALOG & SEARCH
// ========================
app.get('/api/catalog', async (req, res) => {
  try {
    await ensureSeededOnce();
    const [catalog, genreList, categories] = await Promise.all([
      getFullCatalog(),
      getAllGenres(),
      getHomepageCategories(),
    ]);

    const typeFilter = typeof req.query.type === 'string' ? req.query.type : undefined;
    const genreFilter = typeof req.query.genre === 'string' ? req.query.genre.toLowerCase() : undefined;
    const yearFilter = typeof req.query.year === 'string' ? Number(req.query.year) : undefined;
    const languageFilter = typeof req.query.language === 'string' ? req.query.language.toLowerCase() : undefined;
    const countryFilter = typeof req.query.country === 'string' ? req.query.country.toLowerCase() : undefined;
    const sortBy = typeof req.query.sort === 'string' ? req.query.sort : 'trending';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let filtered = catalog;
    if (typeFilter === 'movie' || typeFilter === 'tv') {
      filtered = filtered.filter((c) => c.contentType === typeFilter);
    }
    if (genreFilter && genreFilter !== 'all') {
      filtered = filtered.filter(
        (c) =>
          c.genres.some((g) => g.slug === genreFilter || g.name.toLowerCase() === genreFilter) ||
          c.categories.includes(genreFilter),
      );
    }
    if (yearFilter && Number.isFinite(yearFilter)) {
      filtered = filtered.filter((c) => c.releaseYear === yearFilter);
    }
    if (languageFilter && languageFilter !== 'all') {
      filtered = filtered.filter((c) => c.language.toLowerCase() === languageFilter);
    }
    if (countryFilter && countryFilter !== 'all') {
      filtered = filtered.filter((c) => c.country.toLowerCase() === countryFilter);
    }
    if (q) {
      filtered = filtered.filter((c) => {
        const hay = [
          c.title,
          c.originalTitle ?? '',
          c.overview,
          c.director ?? '',
          c.language,
          c.country,
          c.releaseYear?.toString() ?? '',
          ...c.castMembers,
          ...c.keywords,
          ...c.genres.map((g) => g.name),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    if (sortBy === 'rating') {
      filtered = [...filtered].sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'latest') {
      filtered = [...filtered].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
    } else if (sortBy === 'title') {
      filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    } else {
      filtered = [...filtered].sort((a, b) => b.trendingScore - a.trendingScore);
    }

    res.json({
      items: filtered,
      genres: genreList,
      categories,
      tmdbConfigured: isTmdbConfigured(),
    });
  } catch (error) {
    console.error('GET /api/catalog failed:', error);
    res.status(500).json({ error: 'Failed to load catalog.' });
  }
});

app.get('/api/media/:type/:id', async (req, res) => {
  try {
    await ensureSeededOnce();
    const type = req.params.type === 'tv' ? 'tv' : req.params.type === 'movie' ? 'movie' : null;
    const id = Number(req.params.id);
    if (!type || !Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }

    const detail = await getMediaDetail(type, id);
    if (!detail) {
      res.status(404).json({ error: 'Title not found.' });
      return;
    }
    res.json({ item: detail });
  } catch (error) {
    console.error('GET /api/media failed:', error);
    res.status(500).json({ error: 'Failed to load media details.' });
  }
});

// ========================
// TMDB SERVER-SIDE PROXY
// ========================
app.get('/api/tmdb/status', (_req, res) => {
  res.json({ configured: isTmdbConfigured() });
});

app.get('/api/tmdb/search', async (req, res) => {
  if (!isTmdbConfigured()) {
    res.json({
      configured: false,
      results: [],
      message: 'TMDB_API_KEY is not configured on the server. Displaying PALPLAY database catalog.',
    });
    return;
  }

  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > 120) {
    res.status(400).json({ error: 'Please enter a valid search query.' });
    return;
  }

  try {
    const data = await tmdbFetch<TmdbListResponse>('/search/multi', {
      query,
      include_adult: 'false',
      page: 1,
    });
    if (!data) {
      res.status(502).json({ error: 'TMDB metadata service is temporarily unavailable.' });
      return;
    }
    const items = (data.results ?? [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .slice(0, 18)
      .map((r) => ({
        tmdbId: r.id,
        contentType: r.media_type === 'tv' ? 'tv' : 'movie',
        title: r.title ?? r.name ?? 'Untitled',
        overview: r.overview ?? '',
        posterUrl: tmdbImageUrl(r.poster_path, 'w500'),
        backdropUrl: tmdbImageUrl(r.backdrop_path, 'w1280'),
        releaseDate: r.release_date ?? r.first_air_date ?? null,
        rating: typeof r.vote_average === 'number' ? Math.round(r.vote_average * 10) / 10 : 0,
        language: (r.original_language ?? 'en').toUpperCase(),
        availabilityStatus: 'coming_soon',
        sourceOrigin: 'tmdb_live',
      }));
    res.json({ configured: true, results: items });
  } catch (error) {
    console.error('TMDB search failed:', error);
    res.status(500).json({ error: 'Failed to query TMDB metadata.' });
  }
});

// ========================
// AUTH & USER PROFILE
// ========================
app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = (req.user!.name as string | undefined) ?? null;
    const avatarUrl = req.user!.picture ?? null;

    const session = await getOrCreateUser(uid, email, displayName, avatarUrl);

    // Register current browser device gracefully
    const deviceLabel = String(req.headers['user-agent'] ?? 'Web Browser').slice(0, 80);
    const existingDevices = await db.select().from(devices).where(eq(devices.userId, session.id));
    if (existingDevices.length === 0) {
      await db.insert(devices).values({
        userId: session.id,
        deviceName: deviceLabel.includes('Mobile') ? 'Mobile Web Browser' : 'Desktop Web Browser',
        platform: 'web',
      });
    }

    res.json({ user: session });
  } catch (error) {
    console.error('POST /api/auth/sync failed:', error);
    res.status(500).json({ error: 'Unable to sync user profile.' });
  }
});

const preferencesSchema = z.object({
  preferredLanguage: z.string().min(2).max(40).optional(),
  subtitleLanguage: z.string().min(2).max(40).optional(),
  subtitlesEnabled: z.boolean().optional(),
  defaultQuality: z.enum(['auto', '360p', '480p', '720p', '1080p', '4K']).optional(),
  autoplayNext: z.boolean().optional(),
  skipIntroAuto: z.boolean().optional(),
  parentalControlLevel: z.enum(['all', 'PG', 'PG-13', 'R']).optional(),
  parentalPin: z.string().regex(/^\d{4}$/).optional(),
  dataSaverMode: z.boolean().optional(),
});

app.put('/api/profile/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preferences data.' });
    return;
  }
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const updateValues: Partial<typeof userPreferences.$inferInsert> = {
      updatedAt: new Date(),
    };
    const d = parsed.data;
    if (d.preferredLanguage !== undefined) updateValues.preferredLanguage = d.preferredLanguage;
    if (d.subtitleLanguage !== undefined) updateValues.subtitleLanguage = d.subtitleLanguage;
    if (d.subtitlesEnabled !== undefined) updateValues.subtitlesEnabled = d.subtitlesEnabled;
    if (d.defaultQuality !== undefined) updateValues.defaultQuality = d.defaultQuality;
    if (d.autoplayNext !== undefined) updateValues.autoplayNext = d.autoplayNext;
    if (d.skipIntroAuto !== undefined) updateValues.skipIntroAuto = d.skipIntroAuto;
    if (d.parentalControlLevel !== undefined) updateValues.parentalControlLevel = d.parentalControlLevel;
    if (d.dataSaverMode !== undefined) updateValues.dataSaverMode = d.dataSaverMode;
    if (d.parentalPin) {
      const salt = crypto.randomBytes(16).toString('hex');
      const derived = crypto.scryptSync(d.parentalPin, salt, 32).toString('hex');
      updateValues.pinHash = `${salt}:${derived}`;
    }

    await db
      .insert(userPreferences)
      .values({ userId: userRow.id, ...updateValues })
      .onConflictDoUpdate({ target: userPreferences.userId, set: updateValues });

    res.json({ ok: true });
  } catch (error) {
    console.error('PUT /api/profile/preferences failed:', error);
    res.status(500).json({ error: 'Failed to save preferences.' });
  }
});

app.get('/api/profile/details', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [history, deviceRows] = await Promise.all([
      getUserWatchHistory(userRow.id),
      getUserDevices(userRow.id),
    ]);
    res.json({ history, devices: deviceRows });
  } catch (error) {
    console.error('GET /api/profile/details failed:', error);
    res.status(500).json({ error: 'Failed to load profile details.' });
  }
});

app.delete('/api/profile/devices/:id', requireAuth, async (req: AuthRequest, res) => {
  const deviceId = Number(req.params.id);
  if (!Number.isInteger(deviceId) || deviceId <= 0) {
    res.status(400).json({ error: 'Invalid device ID.' });
    return;
  }
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await db.delete(devices).where(and(eq(devices.id, deviceId), eq(devices.userId, userRow.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/profile/devices failed:', error);
    res.status(500).json({ error: 'Failed to remove device.' });
  }
});

app.delete('/api/profile/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await db.delete(users).where(eq(users.id, userRow.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/profile/account failed:', error);
    res.status(500).json({ error: 'Failed to delete account data.' });
  }
});

// ========================
// WATCHLIST & PROGRESS
// ========================
app.get('/api/watchlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.json({ items: [] });
      return;
    }
    const items = await getUserWatchlist(userRow.id);
    res.json({ items });
  } catch (error) {
    console.error('GET /api/watchlist failed:', error);
    res.status(500).json({ error: 'Failed to fetch watchlist.' });
  }
});

const watchlistToggleSchema = z.object({
  contentType: z.enum(['movie', 'tv']),
  contentId: z.number().int().positive(),
  folderName: z.string().min(1).max(40).optional(),
});

app.post('/api/watchlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  const parsed = watchlistToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid watchlist payload.' });
    return;
  }
  try {
    const session = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const result = await toggleWatchlistItem(
      session.id,
      parsed.data.contentType,
      parsed.data.contentId,
      parsed.data.folderName ?? 'Saved',
    );
    res.json(result);
  } catch (error) {
    console.error('POST /api/watchlist/toggle failed:', error);
    res.status(500).json({ error: 'Failed to update watchlist.' });
  }
});

app.get('/api/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.json({ items: [] });
      return;
    }
    const items = await getUserProgress(userRow.id);
    res.json({ items });
  } catch (error) {
    console.error('GET /api/progress failed:', error);
    res.status(500).json({ error: 'Failed to load viewing progress.' });
  }
});

const progressSchema = z.object({
  contentType: z.enum(['movie', 'tv']),
  movieId: z.number().int().positive().nullable().optional(),
  showId: z.number().int().positive().nullable().optional(),
  episodeId: z.number().int().positive().nullable().optional(),
  positionSeconds: z.number().min(0),
  durationSeconds: z.number().positive(),
});

app.post('/api/progress', requireAuth, async (req: AuthRequest, res) => {
  const parsed = progressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid progress payload.' });
    return;
  }
  try {
    const session = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const result = await upsertPlaybackProgress(session.id, parsed.data);
    res.json(result);
  } catch (error) {
    console.error('POST /api/progress failed:', error);
    res.status(500).json({ error: 'Failed to save progress.' });
  }
});

// ========================
// OFFLINE DOWNLOADS SYNC
// ========================
app.get('/api/downloads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.json({ items: [] });
      return;
    }
    const items = await getUserDownloads(userRow.id);
    res.json({ items });
  } catch (error) {
    console.error('GET /api/downloads failed:', error);
    res.status(500).json({ error: 'Failed to load downloads.' });
  }
});

const downloadCreateSchema = z.object({
  contentType: z.enum(['movie', 'tv']),
  movieId: z.number().int().positive().nullable().optional(),
  showId: z.number().int().positive().nullable().optional(),
  episodeId: z.number().int().positive().nullable().optional(),
  title: z.string().min(1).max(160),
  quality: z.enum(['360p', '480p', '720p', '1080p', '4K']),
  estimatedSizeMb: z.number().int().positive().max(25000),
});

app.post('/api/downloads', requireAuth, async (req: AuthRequest, res) => {
  const parsed = downloadCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid download request.' });
    return;
  }
  try {
    const session = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const d = parsed.data;
    // Verify licensing permission on server
    if (d.contentType === 'movie' && d.movieId) {
      const [movie] = await db.select().from(movies).where(eq(movies.id, d.movieId)).limit(1);
      if (!movie || !movie.offlinePermitted) {
        res.status(403).json({ error: 'Offline downloads are not licensed for this title.' });
        return;
      }
    }
    if (d.contentType === 'tv' && d.showId) {
      const [show] = await db.select().from(televisionShows).where(eq(televisionShows.id, d.showId)).limit(1);
      if (!show || !show.offlinePermitted) {
        res.status(403).json({ error: 'Offline downloads are not licensed for this series.' });
        return;
      }
    }

    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    const [created] = await db
      .insert(downloads)
      .values({
        userId: session.id,
        contentType: d.contentType,
        movieId: d.movieId ?? null,
        showId: d.showId ?? null,
        episodeId: d.episodeId ?? null,
        title: d.title,
        quality: d.quality,
        estimatedSizeMb: d.estimatedSizeMb,
        progressPercent: 0,
        status: 'queued',
        licenseExpiresAt: expiresAt,
        storageKey: `palplay-offline-${d.contentType}-${d.movieId ?? d.episodeId ?? Date.now()}-${d.quality}`,
      })
      .returning();

    res.status(201).json({ download: created });
  } catch (error) {
    console.error('POST /api/downloads failed:', error);
    res.status(500).json({ error: 'Failed to queue download.' });
  }
});

const downloadPatchSchema = z.object({
  status: z.enum(['queued', 'downloading', 'paused', 'completed', 'failed', 'expired']).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
});

app.patch('/api/downloads/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = downloadPatchSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Invalid download update.' });
    return;
  }
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [updated] = await db
      .update(downloads)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(downloads.id, id), eq(downloads.userId, userRow.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Download not found.' });
      return;
    }
    res.json({ download: updated });
  } catch (error) {
    console.error('PATCH /api/downloads failed:', error);
    res.status(500).json({ error: 'Failed to update download status.' });
  }
});

app.delete('/api/downloads/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid download ID.' });
    return;
  }
  try {
    const userRow = await getUserByUid(req.user!.uid);
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await db.delete(downloads).where(and(eq(downloads.id, id), eq(downloads.userId, userRow.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/downloads failed:', error);
    res.status(500).json({ error: 'Failed to delete download.' });
  }
});

// ========================
// PLAYBACK ERROR REPORTING
// ========================
const errorReportSchema = z.object({
  sourceId: z.number().int().positive().nullable().optional(),
  contentTitle: z.string().min(1).max(160),
  errorCode: z.string().min(1).max(60),
  description: z.string().min(3).max(500),
});

app.post('/api/reports/playback-error', requireAuth, async (req: AuthRequest, res) => {
  const parsed = errorReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a brief error description.' });
    return;
  }
  try {
    const userRow = await getUserByUid(req.user!.uid);
    await db.insert(playbackErrorReports).values({
      userId: userRow?.id ?? null,
      sourceId: parsed.data.sourceId ?? null,
      contentTitle: parsed.data.contentTitle,
      errorCode: parsed.data.errorCode,
      description: parsed.data.description,
      status: 'open',
    });
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('POST /api/reports/playback-error failed:', error);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

// ========================
// ADMINISTRATION (RBAC)
// ========================
const ADMIN_ROLES: UserRole[] = ['super_admin', 'admin', 'content_manager', 'support_agent'];

app.get('/api/admin/overview', requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
  try {
    const [stats, management, usersList] = await Promise.all([
      getAdminStats(),
      getAdminProvidersAndSources(),
      getAllUsersAdmin(),
    ]);
    res.json({ stats, ...management, users: usersList });
  } catch (error) {
    console.error('GET /api/admin/overview failed:', error);
    res.status(500).json({ error: 'Failed to load administration overview.' });
  }
});

const providerCreateSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/),
  providerType: z.enum(['first_party', 'licensed_partner', 'open_license']),
  websiteUrl: z.string().max(255).optional().nullable(),
  supportsDrm: z.boolean().default(false),
  supportsOffline: z.boolean().default(false),
  notes: z.string().max(500).optional().nullable(),
});

app.post(
  '/api/admin/providers',
  requireAuth,
  requireRole(['super_admin', 'admin', 'content_manager']),
  async (req, res) => {
    const parsed = providerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid provider details.' });
      return;
    }
    const d = parsed.data;
    if (d.websiteUrl && !isSafeExternalHttpsUrl(d.websiteUrl)) {
      res.status(400).json({ error: 'Provider website must be a valid public HTTP/HTTPS URL.' });
      return;
    }
    try {
      const [created] = await db
        .insert(streamingProviders)
        .values({
          name: d.name,
          slug: d.slug,
          providerType: d.providerType,
          websiteUrl: d.websiteUrl ?? null,
          supportsDrm: d.supportsDrm,
          supportsOffline: d.supportsOffline,
          apiConfigured: Boolean(d.websiteUrl),
          notes: d.notes ?? null,
        })
        .returning();
      res.status(201).json({ provider: created });
    } catch (error) {
      console.error('POST /api/admin/providers failed:', error);
      res.status(500).json({ error: 'Could not add streaming provider (slug may already exist).' });
    }
  },
);

const sourceCreateSchema = z.object({
  providerId: z.number().int().positive(),
  contentType: z.enum(['movie', 'tv']),
  movieId: z.number().int().positive().nullable().optional(),
  episodeId: z.number().int().positive().nullable().optional(),
  manifestUrl: z.string().max(1000).optional().nullable(),
  streamFormat: z.enum(['hls', 'dash', 'mp4']),
  supportedResolutions: z.array(z.string()).min(1).max(6),
  offlineDownloadEnabled: z.boolean().default(false),
  drmRequired: z.boolean().default(false),
  availabilityStatus: z.enum(['active', 'coming_soon', 'licensing_pending', 'unavailable']),
});

app.post(
  '/api/admin/sources',
  requireAuth,
  requireRole(['super_admin', 'admin', 'content_manager']),
  async (req, res) => {
    const parsed = sourceCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid streaming source fields.' });
      return;
    }
    const d = parsed.data;
    if (d.manifestUrl && d.manifestUrl.trim() !== '' && !isSafeExternalHttpsUrl(d.manifestUrl.trim())) {
      res.status(400).json({ error: 'Manifest URL must be a valid public HTTPS/HTTP stream URL.' });
      return;
    }
    try {
      const [created] = await db
        .insert(streamingSources)
        .values({
          providerId: d.providerId,
          contentType: d.contentType,
          movieId: d.movieId ?? null,
          episodeId: d.episodeId ?? null,
          manifestUrl: d.manifestUrl?.trim() || null,
          streamFormat: d.streamFormat,
          supportedResolutions: JSON.stringify(d.supportedResolutions),
          offlineDownloadEnabled: d.offlineDownloadEnabled,
          drmRequired: d.drmRequired,
          availabilityStatus: d.availabilityStatus,
          lastCheckedAt: new Date(),
        })
        .returning();

      if (d.contentType === 'movie' && d.movieId && d.availabilityStatus === 'active') {
        await db
          .update(movies)
          .set({ availabilityStatus: 'available', offlinePermitted: d.offlineDownloadEnabled })
          .where(eq(movies.id, d.movieId));
      }

      res.status(201).json({ source: created });
    } catch (error) {
      console.error('POST /api/admin/sources failed:', error);
      res.status(500).json({ error: 'Failed to create streaming source.' });
    }
  },
);

const movieCreateSchema = z.object({
  title: z.string().min(1).max(160),
  overview: z.string().min(10).max(1500),
  releaseYear: z.number().int().min(1900).max(2035),
  runtimeMinutes: z.number().int().min(1).max(600),
  language: z.string().min(2).max(40),
  country: z.string().min(2).max(60),
  director: z.string().min(2).max(100),
  maturityRating: z.string().min(1).max(12),
  genreSlug: z.string().min(2).max(40),
  offlinePermitted: z.boolean().default(false),
  featured: z.boolean().default(false),
});

app.post(
  '/api/admin/movies',
  requireAuth,
  requireRole(['super_admin', 'admin', 'content_manager']),
  async (req, res) => {
    const parsed = movieCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required movie fields.' });
      return;
    }
    const d = parsed.data;
    const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    try {
      const [created] = await db
        .insert(movies)
        .values({
          title: d.title,
          slug,
          overview: d.overview,
          releaseYear: d.releaseYear,
          releaseDate: `${d.releaseYear}-01-01`,
          runtimeMinutes: d.runtimeMinutes,
          language: d.language,
          country: d.country,
          director: d.director,
          maturityRating: d.maturityRating,
          offlinePermitted: d.offlinePermitted,
          featured: d.featured,
          availabilityStatus: 'coming_soon',
          categories: JSON.stringify(['recently-added', d.genreSlug]),
        })
        .returning();

      const [genreRow] = await db.select().from(genres).where(eq(genres.slug, d.genreSlug)).limit(1);
      if (genreRow) {
        await db.insert(movieGenres).values({ movieId: created.id, genreId: genreRow.id });
      }
      res.status(201).json({ movie: created });
    } catch (error) {
      console.error('POST /api/admin/movies failed:', error);
      res.status(500).json({ error: 'Failed to add movie.' });
    }
  },
);

const roleUpdateSchema = z.object({
  role: z.enum(['super_admin', 'admin', 'content_manager', 'support_agent', 'user']),
});

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['super_admin', 'admin']),
  async (req: AuthRequest, res) => {
    const targetId = Number(req.params.id);
    const parsed = roleUpdateSchema.safeParse(req.body);
    if (!Number.isInteger(targetId) || targetId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid role update request.' });
      return;
    }
    try {
      const [updated] = await db
        .update(users)
        .set({ role: parsed.data.role, updatedAt: new Date() })
        .where(eq(users.id, targetId))
        .returning({ id: users.id, role: users.role });
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      console.error('PATCH /api/admin/users/role failed:', error);
      res.status(500).json({ error: 'Failed to update user role.' });
    }
  },
);

app.patch(
  '/api/admin/reports/:id',
  requireAuth,
  requireRole(['super_admin', 'admin', 'support_agent']),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    try {
      await db
        .update(playbackErrorReports)
        .set({ status: 'resolved' })
        .where(eq(playbackErrorReports.id, id));
      res.json({ ok: true });
    } catch (error) {
      console.error('PATCH /api/admin/reports failed:', error);
      res.status(500).json({ error: 'Failed to resolve report.' });
    }
  },
);

app.patch(
  '/api/admin/categories/:id',
  requireAuth,
  requireRole(['super_admin', 'admin', 'content_manager']),
  async (req, res) => {
    const id = Number(req.params.id);
    const isVisible = typeof req.body?.isVisible === 'boolean' ? req.body.isVisible : undefined;
    if (!Number.isInteger(id) || id <= 0 || isVisible === undefined) {
      res.status(400).json({ error: 'Invalid category update.' });
      return;
    }
    try {
      await db.update(homepageCategories).set({ isVisible }).where(eq(homepageCategories.id, id));
      res.json({ ok: true });
    } catch (error) {
      console.error('PATCH /api/admin/categories failed:', error);
      res.status(500).json({ error: 'Failed to update category.' });
    }
  },
);

// ========================
// FRONTEND SERVING
// ========================
async function startServer() {
  const port = Number(process.env['PORT'] ?? 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Silence unused import warning cleanly while keeping sql available for checks
  void sql;

  app.listen(port, '0.0.0.0', () => {
    console.log(`PALPLAY server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PALPLAY server:', err);
  process.exit(1);
});
