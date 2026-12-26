import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  devices,
  downloads,
  episodes,
  genres,
  homepageCategories,
  movieGenres,
  movies,
  playbackErrorReports,
  playbackProgress,
  seasons,
  streamingProviders,
  streamingSources,
  subscriptionPlans,
  subtitles,
  televisionShows,
  userPreferences,
  users,
  viewingHistory,
  watchlistItems,
  watchlists,
} from './schema.ts';
import type {
  AdminStatsDTO,
  ContentType,
  DownloadRecordDTO,
  EpisodeDTO,
  GenreDTO,
  MediaItemDTO,
  PlaybackProgressDTO,
  SeasonDTO,
  StreamingSourceDTO,
  SubtitleDTO,
  UserPreferencesDTO,
  UserRole,
  UserSessionDTO,
  WatchlistEntryDTO,
} from '../shared/types.ts';

function safeJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB Error] ${context}:`, error);
  throw new Error('Unable to complete database request. Please try again shortly.', { cause: error });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  avatarUrl?: string | null,
): Promise<UserSessionDTO> {
  try {
    const initialAdminEmail = (process.env['INITIAL_ADMIN_EMAIL'] ?? '').trim().toLowerCase();
    const shouldPromoteAdmin =
      initialAdminEmail.length > 0 && email.trim().toLowerCase() === initialAdminEmail;

    // Check existing count so the very first user on a fresh install is safely noted only if env matches
    const [existing] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);

    const roleToSet: UserRole | undefined = shouldPromoteAdmin
      ? 'super_admin'
      : existing
        ? undefined
        : 'user';

    const [userRow] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || existing?.displayName || email.split('@')[0] || 'PALPLAY Member',
        avatarUrl: avatarUrl ?? existing?.avatarUrl ?? null,
        role: roleToSet ?? 'user',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || existing?.displayName || email.split('@')[0] || 'PALPLAY Member',
          avatarUrl: avatarUrl ?? existing?.avatarUrl ?? null,
          ...(shouldPromoteAdmin ? { role: 'super_admin' as const } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    // Ensure default watchlist & preferences exist
    await db
      .insert(userPreferences)
      .values({ userId: userRow.id })
      .onConflictDoNothing({ target: userPreferences.userId });

    const existingWl = await db
      .select({ id: watchlists.id })
      .from(watchlists)
      .where(and(eq(watchlists.userId, userRow.id), eq(watchlists.isDefault, true)))
      .limit(1);

    if (existingWl.length === 0) {
      await db.insert(watchlists).values({ userId: userRow.id, name: 'My List', isDefault: true });
    }

    const [prefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userRow.id))
      .limit(1);

    return {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      avatarUrl: userRow.avatarUrl,
      role: userRow.role as UserRole,
      subscriptionTier: userRow.subscriptionTier as 'free' | 'ad_supported' | 'premium',
      createdAt: userRow.createdAt.toISOString(),
      preferences: mapPreferences(prefs),
    };
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

function mapPreferences(prefs: typeof userPreferences.$inferSelect | undefined): UserPreferencesDTO {
  return {
    preferredLanguage: prefs?.preferredLanguage ?? 'English',
    subtitleLanguage: prefs?.subtitleLanguage ?? 'English',
    subtitlesEnabled: prefs?.subtitlesEnabled ?? true,
    defaultQuality: (prefs?.defaultQuality as UserPreferencesDTO['defaultQuality']) ?? 'auto',
    autoplayNext: prefs?.autoplayNext ?? true,
    skipIntroAuto: prefs?.skipIntroAuto ?? false,
    parentalControlLevel: (prefs?.parentalControlLevel as UserPreferencesDTO['parentalControlLevel']) ?? 'R',
    pinConfigured: Boolean(prefs?.pinHash),
    dataSaverMode: prefs?.dataSaverMode ?? false,
  };
}

export async function getUserByUid(uid: string) {
  try {
    const [row] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getUserByUid', error);
  }
}

export async function getAllGenres(): Promise<GenreDTO[]> {
  try {
    const rows = await db.select({ id: genres.id, name: genres.name, slug: genres.slug }).from(genres).orderBy(genres.name);
    return rows;
  } catch (error) {
    wrapDbError('getAllGenres', error);
  }
}

export async function getHomepageCategories() {
  try {
    return await db
      .select()
      .from(homepageCategories)
      .where(eq(homepageCategories.isVisible, true))
      .orderBy(homepageCategories.sortOrder);
  } catch (error) {
    wrapDbError('getHomepageCategories', error);
  }
}

function mapSource(
  src: typeof streamingSources.$inferSelect,
  providerMap: Map<number, typeof streamingProviders.$inferSelect>,
): StreamingSourceDTO {
  const provider = providerMap.get(src.providerId);
  return {
    id: src.id,
    providerId: src.providerId,
    providerName: provider?.name ?? 'Authorized Partner',
    providerSlug: provider?.slug ?? 'partner',
    contentType: src.contentType,
    movieId: src.movieId,
    episodeId: src.episodeId,
    manifestUrl: src.manifestUrl,
    streamFormat: src.streamFormat,
    supportedResolutions: safeJsonArray(src.supportedResolutions),
    supportedLanguages: safeJsonArray(src.supportedLanguages),
    subtitlesAvailable: src.subtitlesAvailable,
    geoRestrictions: safeJsonArray(src.geoRestrictions),
    drmRequired: src.drmRequired,
    drmSystem: src.drmSystem,
    offlineDownloadEnabled: src.offlineDownloadEnabled,
    availabilityStatus: src.availabilityStatus,
    expiresAt: src.expiresAt ? src.expiresAt.toISOString() : null,
    lastCheckedAt: src.lastCheckedAt ? src.lastCheckedAt.toISOString() : null,
  };
}

export async function getFullCatalog(): Promise<MediaItemDTO[]> {
  try {
    const [movieRows, showRows, genreRows, linkRows, providerRows, sourceRows, subRows] =
      await Promise.all([
        db.select().from(movies).orderBy(desc(movies.trendingScore)),
        db.select().from(televisionShows).orderBy(desc(televisionShows.trendingScore)),
        db.select().from(genres),
        db.select().from(movieGenres),
        db.select().from(streamingProviders),
        db.select().from(streamingSources).orderBy(streamingSources.priorityOrder),
        db.select().from(subtitles),
      ]);

    const genreMap = new Map(genreRows.map((g) => [g.id, { id: g.id, name: g.name, slug: g.slug }]));
    const providerMap = new Map(providerRows.map((p) => [p.id, p]));

    const movieGenreMap = new Map<number, GenreDTO[]>();
    const showGenreMap = new Map<number, GenreDTO[]>();
    for (const l of linkRows) {
      const g = genreMap.get(l.genreId);
      if (!g) continue;
      if (l.movieId) {
        const list = movieGenreMap.get(l.movieId) ?? [];
        list.push(g);
        movieGenreMap.set(l.movieId, list);
      }
      if (l.showId) {
        const list = showGenreMap.get(l.showId) ?? [];
        list.push(g);
        showGenreMap.set(l.showId, list);
      }
    }

    const movieSourcesMap = new Map<number, StreamingSourceDTO[]>();
    for (const src of sourceRows) {
      if (src.movieId) {
        const list = movieSourcesMap.get(src.movieId) ?? [];
        list.push(mapSource(src, providerMap));
        movieSourcesMap.set(src.movieId, list);
      }
    }

    const movieSubsMap = new Map<number, SubtitleDTO[]>();
    for (const sub of subRows) {
      if (sub.movieId) {
        const list = movieSubsMap.get(sub.movieId) ?? [];
        list.push({
          id: sub.id,
          languageCode: sub.languageCode,
          languageLabel: sub.languageLabel,
          trackUrl: sub.trackUrl,
          isDefault: sub.isDefault,
        });
        movieSubsMap.set(sub.movieId, list);
      }
    }

    const mappedMovies: MediaItemDTO[] = movieRows.map((m) => ({
      id: m.id,
      tmdbId: m.tmdbId,
      contentType: 'movie',
      title: m.title,
      originalTitle: m.originalTitle,
      slug: m.slug,
      tagline: m.tagline,
      overview: m.overview,
      posterUrl: m.posterUrl,
      backdropUrl: m.backdropUrl,
      posterPalette: m.posterPalette,
      posterMotif: m.posterMotif,
      releaseDate: m.releaseDate,
      releaseYear: m.releaseYear,
      runtimeMinutes: m.runtimeMinutes,
      rating: m.rating,
      maturityRating: m.maturityRating,
      language: m.language,
      country: m.country,
      director: m.director,
      castMembers: safeJsonArray(m.castMembers),
      productionCompanies: safeJsonArray(m.productionCompanies),
      keywords: safeJsonArray(m.keywords),
      featured: m.featured,
      trendingScore: m.trendingScore,
      categories: safeJsonArray(m.categories),
      genres: movieGenreMap.get(m.id) ?? [],
      availabilityStatus: m.availabilityStatus as MediaItemDTO['availabilityStatus'],
      offlinePermitted: m.offlinePermitted,
      sources: movieSourcesMap.get(m.id) ?? [],
      subtitles: movieSubsMap.get(m.id) ?? [],
      sourceOrigin: 'palplay_db',
    }));

    const mappedShows: MediaItemDTO[] = showRows.map((s) => ({
      id: s.id,
      tmdbId: s.tmdbId,
      contentType: 'tv',
      title: s.title,
      originalTitle: s.originalTitle,
      slug: s.slug,
      tagline: s.tagline,
      overview: s.overview,
      posterUrl: s.posterUrl,
      backdropUrl: s.backdropUrl,
      posterPalette: s.posterPalette,
      posterMotif: s.posterMotif,
      releaseDate: s.releaseDate,
      releaseYear: s.releaseYear,
      runtimeMinutes: null,
      rating: s.rating,
      maturityRating: s.maturityRating,
      language: s.language,
      country: s.country,
      director: s.director,
      castMembers: safeJsonArray(s.castMembers),
      productionCompanies: safeJsonArray(s.productionCompanies),
      keywords: safeJsonArray(s.keywords),
      featured: s.featured,
      trendingScore: s.trendingScore,
      categories: safeJsonArray(s.categories),
      genres: showGenreMap.get(s.id) ?? [],
      availabilityStatus: s.availabilityStatus as MediaItemDTO['availabilityStatus'],
      offlinePermitted: s.offlinePermitted,
      sources: [],
      subtitles: [],
      sourceOrigin: 'palplay_db',
    }));

    return [...mappedMovies, ...mappedShows].sort((a, b) => b.trendingScore - a.trendingScore);
  } catch (error) {
    wrapDbError('getFullCatalog', error);
  }
}

export async function getMediaDetail(type: ContentType, id: number): Promise<MediaItemDTO | null> {
  try {
    const catalog = await getFullCatalog();
    const item = catalog.find((c) => c.contentType === type && c.id === id);
    if (!item) return null;

    if (type === 'tv') {
      const seasonRows = await db
        .select()
        .from(seasons)
        .where(eq(seasons.showId, id))
        .orderBy(seasons.seasonNumber);

      if (seasonRows.length > 0) {
        const seasonIds = seasonRows.map((s) => s.id);
        const episodeRows = await db
          .select()
          .from(episodes)
          .where(inArray(episodes.seasonId, seasonIds))
          .orderBy(episodes.episodeNumber);

        const epIds = episodeRows.map((e) => e.id);
        const [providerRows, sourceRows] = await Promise.all([
          db.select().from(streamingProviders),
          epIds.length > 0
            ? db
                .select()
                .from(streamingSources)
                .where(inArray(streamingSources.episodeId, epIds))
                .orderBy(streamingSources.priorityOrder)
            : Promise.resolve([]),
        ]);
        const providerMap = new Map(providerRows.map((p) => [p.id, p]));
        const epSourcesMap = new Map<number, StreamingSourceDTO[]>();
        for (const src of sourceRows) {
          if (src.episodeId) {
            const list = epSourcesMap.get(src.episodeId) ?? [];
            list.push(mapSource(src, providerMap));
            epSourcesMap.set(src.episodeId, list);
          }
        }

        const mappedSeasons: SeasonDTO[] = seasonRows.map((sn) => ({
          id: sn.id,
          showId: sn.showId,
          seasonNumber: sn.seasonNumber,
          title: sn.title,
          overview: sn.overview,
          posterUrl: sn.posterUrl,
          airDate: sn.airDate,
          episodes: episodeRows
            .filter((ep) => ep.seasonId === sn.id)
            .map((ep): EpisodeDTO => ({
              id: ep.id,
              seasonId: ep.seasonId,
              episodeNumber: ep.episodeNumber,
              title: ep.title,
              overview: ep.overview,
              stillUrl: ep.stillUrl,
              runtimeMinutes: ep.runtimeMinutes,
              airDate: ep.airDate,
              introStartSec: ep.introStartSec,
              introEndSec: ep.introEndSec,
              sources: epSourcesMap.get(ep.id) ?? [],
            })),
        }));
        item.seasons = mappedSeasons;
      } else {
        item.seasons = [];
      }
    }

    return item;
  } catch (error) {
    wrapDbError('getMediaDetail', error);
  }
}

export async function getUserWatchlist(userId: number): Promise<WatchlistEntryDTO[]> {
  try {
    const [items, catalog] = await Promise.all([
      db
        .select()
        .from(watchlistItems)
        .where(eq(watchlistItems.userId, userId))
        .orderBy(desc(watchlistItems.addedAt)),
      getFullCatalog(),
    ]);

    const result: WatchlistEntryDTO[] = [];
    for (const row of items) {
      const found = catalog.find(
        (c) =>
          (row.contentType === 'movie' && c.contentType === 'movie' && c.id === row.movieId) ||
          (row.contentType === 'tv' && c.contentType === 'tv' && c.id === row.showId),
      );
      if (found) {
        result.push({
          id: row.id,
          contentType: row.contentType,
          movieId: row.movieId,
          showId: row.showId,
          folderName: row.folderName,
          addedAt: row.addedAt.toISOString(),
          item: found,
        });
      }
    }
    return result;
  } catch (error) {
    wrapDbError('getUserWatchlist', error);
  }
}

export async function toggleWatchlistItem(
  userId: number,
  contentType: ContentType,
  contentId: number,
  folderName = 'Saved',
): Promise<{ saved: boolean }> {
  try {
    const [wl] = await db
      .select()
      .from(watchlists)
      .where(and(eq(watchlists.userId, userId), eq(watchlists.isDefault, true)))
      .limit(1);

    const watchlistId = wl
      ? wl.id
      : (
          await db
            .insert(watchlists)
            .values({ userId, name: 'My List', isDefault: true })
            .returning({ id: watchlists.id })
        )[0].id;

    const condition =
      contentType === 'movie'
        ? and(eq(watchlistItems.userId, userId), eq(watchlistItems.movieId, contentId))
        : and(eq(watchlistItems.userId, userId), eq(watchlistItems.showId, contentId));

    const existing = await db.select().from(watchlistItems).where(condition).limit(1);
    if (existing.length > 0) {
      await db.delete(watchlistItems).where(eq(watchlistItems.id, existing[0].id));
      return { saved: false };
    }

    await db.insert(watchlistItems).values({
      watchlistId,
      userId,
      contentType,
      movieId: contentType === 'movie' ? contentId : null,
      showId: contentType === 'tv' ? contentId : null,
      folderName,
    });
    return { saved: true };
  } catch (error) {
    wrapDbError('toggleWatchlistItem', error);
  }
}

export async function getUserProgress(userId: number): Promise<PlaybackProgressDTO[]> {
  try {
    const [rows, catalog, epRows] = await Promise.all([
      db
        .select()
        .from(playbackProgress)
        .where(eq(playbackProgress.userId, userId))
        .orderBy(desc(playbackProgress.lastWatchedAt)),
      getFullCatalog(),
      db.select({ id: episodes.id, title: episodes.title, episodeNumber: episodes.episodeNumber }).from(episodes),
    ]);
    const epMap = new Map(epRows.map((e) => [e.id, `E${e.episodeNumber}: ${e.title}`]));

    return rows.map((r) => {
      const item = catalog.find(
        (c) =>
          (r.contentType === 'movie' && c.contentType === 'movie' && c.id === r.movieId) ||
          (r.contentType === 'tv' && c.contentType === 'tv' && c.id === r.showId),
      );
      return {
        id: r.id,
        contentType: r.contentType,
        movieId: r.movieId,
        showId: r.showId,
        episodeId: r.episodeId,
        positionSeconds: r.positionSeconds,
        durationSeconds: r.durationSeconds,
        completionPercent: r.completionPercent,
        completed: r.completed,
        lastWatchedAt: r.lastWatchedAt.toISOString(),
        item,
        episodeTitle: r.episodeId ? epMap.get(r.episodeId) ?? null : null,
      };
    });
  } catch (error) {
    wrapDbError('getUserProgress', error);
  }
}

export async function upsertPlaybackProgress(
  userId: number,
  params: {
    contentType: ContentType;
    movieId?: number | null;
    showId?: number | null;
    episodeId?: number | null;
    positionSeconds: number;
    durationSeconds: number;
  },
) {
  try {
    const safeDur = Math.max(1, params.durationSeconds);
    const safePos = Math.max(0, Math.min(params.positionSeconds, safeDur));
    const pct = Math.round((safePos / safeDur) * 1000) / 10;
    const completed = pct >= 95;

    if (params.contentType === 'movie' && params.movieId) {
      await db
        .insert(playbackProgress)
        .values({
          userId,
          contentType: 'movie',
          movieId: params.movieId,
          positionSeconds: safePos,
          durationSeconds: safeDur,
          completionPercent: pct,
          completed,
          lastWatchedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [playbackProgress.userId, playbackProgress.movieId],
          set: {
            positionSeconds: safePos,
            durationSeconds: safeDur,
            completionPercent: pct,
            completed,
            lastWatchedAt: new Date(),
          },
        });
    } else if (params.episodeId) {
      await db
        .insert(playbackProgress)
        .values({
          userId,
          contentType: 'tv',
          showId: params.showId ?? null,
          episodeId: params.episodeId,
          positionSeconds: safePos,
          durationSeconds: safeDur,
          completionPercent: pct,
          completed,
          lastWatchedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [playbackProgress.userId, playbackProgress.episodeId],
          set: {
            positionSeconds: safePos,
            durationSeconds: safeDur,
            completionPercent: pct,
            completed,
            lastWatchedAt: new Date(),
          },
        });
    }

    await db.insert(viewingHistory).values({
      userId,
      contentType: params.contentType,
      movieId: params.movieId ?? null,
      showId: params.showId ?? null,
      episodeId: params.episodeId ?? null,
      watchedDurationSec: safePos,
    });

    return { ok: true, completionPercent: pct, completed };
  } catch (error) {
    wrapDbError('upsertPlaybackProgress', error);
  }
}

export async function getUserDownloads(userId: number): Promise<DownloadRecordDTO[]> {
  try {
    const rows = await db
      .select()
      .from(downloads)
      .where(eq(downloads.userId, userId))
      .orderBy(desc(downloads.updatedAt));
    return rows.map((d) => ({
      id: d.id,
      contentType: d.contentType,
      movieId: d.movieId,
      showId: d.showId,
      episodeId: d.episodeId,
      title: d.title,
      quality: d.quality,
      estimatedSizeMb: d.estimatedSizeMb,
      progressPercent: d.progressPercent,
      status: d.status,
      licenseExpiresAt: d.licenseExpiresAt ? d.licenseExpiresAt.toISOString() : null,
      storageKey: d.storageKey,
      updatedAt: d.updatedAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('getUserDownloads', error);
  }
}

export async function getUserWatchHistory(userId: number) {
  try {
    const [rows, catalog] = await Promise.all([
      db
        .select()
        .from(viewingHistory)
        .where(eq(viewingHistory.userId, userId))
        .orderBy(desc(viewingHistory.watchedAt))
        .limit(30),
      getFullCatalog(),
    ]);
    return rows.map((r) => {
      const item = catalog.find(
        (c) =>
          (r.contentType === 'movie' && c.contentType === 'movie' && c.id === r.movieId) ||
          (r.contentType === 'tv' && c.contentType === 'tv' && c.id === r.showId),
      );
      return {
        id: r.id,
        contentType: r.contentType,
        title: item?.title ?? 'Catalog Title',
        watchedDurationSec: r.watchedDurationSec,
        watchedAt: r.watchedAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getUserWatchHistory', error);
  }
}

export async function getUserDevices(userId: number) {
  try {
    return await db
      .select()
      .from(devices)
      .where(eq(devices.userId, userId))
      .orderBy(desc(devices.lastActiveAt));
  } catch (error) {
    wrapDbError('getUserDevices', error);
  }
}

export async function getAdminStats(): Promise<AdminStatsDTO> {
  try {
    const [u, m, s, e, p, activeSrc, d, err, wl] = await Promise.all([
      db.select({ c: sql<number>`count(*)::int` }).from(users),
      db.select({ c: sql<number>`count(*)::int` }).from(movies),
      db.select({ c: sql<number>`count(*)::int` }).from(televisionShows),
      db.select({ c: sql<number>`count(*)::int` }).from(episodes),
      db.select({ c: sql<number>`count(*)::int` }).from(streamingProviders),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(streamingSources)
        .where(eq(streamingSources.availabilityStatus, 'active')),
      db.select({ c: sql<number>`count(*)::int` }).from(downloads),
      db
        .select({ c: sql<number>`count(*)::int` })
        .from(playbackErrorReports)
        .where(eq(playbackErrorReports.status, 'open')),
      db.select({ c: sql<number>`count(*)::int` }).from(watchlistItems),
    ]);

    return {
      totalUsers: u[0]?.c ?? 0,
      totalMovies: m[0]?.c ?? 0,
      totalShows: s[0]?.c ?? 0,
      totalEpisodes: e[0]?.c ?? 0,
      totalProviders: p[0]?.c ?? 0,
      activeSources: activeSrc[0]?.c ?? 0,
      totalDownloads: d[0]?.c ?? 0,
      openErrorReports: err[0]?.c ?? 0,
      totalWatchlistSaves: wl[0]?.c ?? 0,
    };
  } catch (error) {
    wrapDbError('getAdminStats', error);
  }
}

export async function getAdminProvidersAndSources() {
  try {
    const [providers, sources, allMovies, allEpisodes, reports, plans, categories] = await Promise.all([
      db.select().from(streamingProviders).orderBy(streamingProviders.name),
      db.select().from(streamingSources).orderBy(desc(streamingSources.createdAt)),
      db.select({ id: movies.id, title: movies.title }).from(movies),
      db.select({ id: episodes.id, title: episodes.title }).from(episodes),
      db.select().from(playbackErrorReports).orderBy(desc(playbackErrorReports.createdAt)).limit(50),
      db.select().from(subscriptionPlans).orderBy(subscriptionPlans.monthlyPriceUsd),
      db.select().from(homepageCategories).orderBy(homepageCategories.sortOrder),
    ]);
    return { providers, sources, movies: allMovies, episodes: allEpisodes, reports, plans, categories };
  } catch (error) {
    wrapDbError('getAdminProvidersAndSources', error);
  }
}

export async function getAllUsersAdmin() {
  try {
    return await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        subscriptionTier: users.subscriptionTier,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);
  } catch (error) {
    wrapDbError('getAllUsersAdmin', error);
  }
}
