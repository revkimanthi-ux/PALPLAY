import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'super_admin',
  'admin',
  'content_manager',
  'support_agent',
  'user',
]);

export const contentTypeEnum = pgEnum('content_type', ['movie', 'tv']);

export const streamFormatEnum = pgEnum('stream_format', ['hls', 'dash', 'mp4']);

export const sourceAvailabilityEnum = pgEnum('source_availability', [
  'active',
  'coming_soon',
  'licensing_pending',
  'unavailable',
]);

export const downloadStatusEnum = pgEnum('download_status', [
  'queued',
  'downloading',
  'paused',
  'completed',
  'failed',
  'expired',
]);

export const subscriptionTierEnum = pgEnum('subscription_tier', [
  'free',
  'ad_supported',
  'premium',
]);

// 1. users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('PALPLAY Member'),
  avatarUrl: text('avatar_url'),
  role: userRoleEnum('role').notNull().default('user'),
  subscriptionTier: subscriptionTierEnum('subscription_tier').notNull().default('free'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. profiles (supports multi-profile accounts)
export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  avatarColor: text('avatar_color').notNull().default('#2563EB'),
  isKids: boolean('is_kids').notNull().default(false),
  maturityLimit: text('maturity_limit').notNull().default('R'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. genres
export const genres = pgTable('genres', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. movies
export const movies = pgTable('movies', {
  id: serial('id').primaryKey(),
  tmdbId: integer('tmdb_id').unique(),
  title: text('title').notNull(),
  originalTitle: text('original_title'),
  slug: text('slug').notNull().unique(),
  tagline: text('tagline'),
  overview: text('overview').notNull(),
  posterUrl: text('poster_url'),
  backdropUrl: text('backdrop_url'),
  posterPalette: text('poster_palette').notNull().default('#0E172A|#1E293B|#3B82F6'),
  posterMotif: text('poster_motif').notNull().default('horizon'),
  releaseDate: text('release_date'),
  releaseYear: integer('release_year'),
  runtimeMinutes: integer('runtime_minutes'),
  rating: real('rating').notNull().default(7.5),
  maturityRating: text('maturity_rating').notNull().default('PG-13'),
  language: text('language').notNull().default('English'),
  country: text('country').notNull().default('Kenya'),
  director: text('director'),
  castMembers: text('cast_members').notNull().default('[]'), // JSON string array
  productionCompanies: text('production_companies').notNull().default('[]'), // JSON string array
  keywords: text('keywords').notNull().default('[]'), // JSON string array
  categories: text('categories').notNull().default('[]'), // JSON string array
  featured: boolean('featured').notNull().default(false),
  trendingScore: integer('trending_score').notNull().default(50),
  availabilityStatus: text('availability_status').notNull().default('coming_soon'),
  offlinePermitted: boolean('offline_permitted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 5. television_shows
export const televisionShows = pgTable('television_shows', {
  id: serial('id').primaryKey(),
  tmdbId: integer('tmdb_id').unique(),
  title: text('title').notNull(),
  originalTitle: text('original_title'),
  slug: text('slug').notNull().unique(),
  tagline: text('tagline'),
  overview: text('overview').notNull(),
  posterUrl: text('poster_url'),
  backdropUrl: text('backdrop_url'),
  posterPalette: text('poster_palette').notNull().default('#111827|#1E1B4B|#7C3AED'),
  posterMotif: text('poster_motif').notNull().default('pulse'),
  releaseDate: text('release_date'),
  releaseYear: integer('release_year'),
  rating: real('rating').notNull().default(8.0),
  maturityRating: text('maturity_rating').notNull().default('TV-14'),
  language: text('language').notNull().default('English'),
  country: text('country').notNull().default('South Africa'),
  director: text('director'),
  castMembers: text('cast_members').notNull().default('[]'),
  productionCompanies: text('production_companies').notNull().default('[]'),
  keywords: text('keywords').notNull().default('[]'),
  categories: text('categories').notNull().default('[]'),
  featured: boolean('featured').notNull().default(false),
  trendingScore: integer('trending_score').notNull().default(60),
  availabilityStatus: text('availability_status').notNull().default('coming_soon'),
  offlinePermitted: boolean('offline_permitted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. seasons
export const seasons = pgTable('seasons', {
  id: serial('id').primaryKey(),
  showId: integer('show_id')
    .references(() => televisionShows.id, { onDelete: 'cascade' })
    .notNull(),
  seasonNumber: integer('season_number').notNull(),
  title: text('title').notNull(),
  overview: text('overview'),
  posterUrl: text('poster_url'),
  airDate: text('air_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. episodes
export const episodes = pgTable('episodes', {
  id: serial('id').primaryKey(),
  seasonId: integer('season_id')
    .references(() => seasons.id, { onDelete: 'cascade' })
    .notNull(),
  episodeNumber: integer('episode_number').notNull(),
  title: text('title').notNull(),
  overview: text('overview').notNull(),
  stillUrl: text('still_url'),
  runtimeMinutes: integer('runtime_minutes').notNull().default(45),
  airDate: text('air_date'),
  introStartSec: integer('intro_start_sec'),
  introEndSec: integer('intro_end_sec'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. movie_genres (polymorphic link for movies & tv shows)
export const movieGenres = pgTable('movie_genres', {
  id: serial('id').primaryKey(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
  genreId: integer('genre_id')
    .references(() => genres.id, { onDelete: 'cascade' })
    .notNull(),
});

// 9. streaming_providers
export const streamingProviders = pgTable('streaming_providers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  providerType: text('provider_type').notNull().default('licensed_partner'),
  websiteUrl: text('website_url'),
  supportsDrm: boolean('supports_drm').notNull().default(false),
  supportsOffline: boolean('supports_offline').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  apiConfigured: boolean('api_configured').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. streaming_sources
export const streamingSources = pgTable('streaming_sources', {
  id: serial('id').primaryKey(),
  providerId: integer('provider_id')
    .references(() => streamingProviders.id, { onDelete: 'cascade' })
    .notNull(),
  contentType: contentTypeEnum('content_type').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
  externalContentId: text('external_content_id'),
  manifestUrl: text('manifest_url'),
  streamFormat: streamFormatEnum('stream_format').notNull().default('hls'),
  supportedResolutions: text('supported_resolutions').notNull().default('["720p","1080p"]'),
  supportedLanguages: text('supported_languages').notNull().default('["English"]'),
  subtitlesAvailable: boolean('subtitles_available').notNull().default(false),
  geoRestrictions: text('geo_restrictions').notNull().default('[]'),
  drmRequired: boolean('drm_required').notNull().default(false),
  drmSystem: text('drm_system'),
  offlineDownloadEnabled: boolean('offline_download_enabled').notNull().default(false),
  availabilityStatus: sourceAvailabilityEnum('availability_status')
    .notNull()
    .default('licensing_pending'),
  expiresAt: timestamp('expires_at'),
  lastCheckedAt: timestamp('last_checked_at'),
  priorityOrder: integer('priority_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. download_permissions
export const downloadPermissions = pgTable('download_permissions', {
  id: serial('id').primaryKey(),
  sourceId: integer('source_id')
    .references(() => streamingSources.id, { onDelete: 'cascade' })
    .notNull(),
  allowedQualities: text('allowed_qualities').notNull().default('["360p","480p","720p"]'),
  maxDevices: integer('max_devices').notNull().default(3),
  licenseDurationDays: integer('license_duration_days').notNull().default(30),
  requiresDrmLicense: boolean('requires_drm_license').notNull().default(false),
  offlinePlaybackWindowHours: integer('offline_playback_window_hours').notNull().default(48),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. watchlists
export const watchlists = pgTable('watchlists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull().default('My List'),
  isDefault: boolean('is_default').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. watchlist_items
export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: serial('id').primaryKey(),
    watchlistId: integer('watchlist_id')
      .references(() => watchlists.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contentType: contentTypeEnum('content_type').notNull(),
    movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
    showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
    folderName: text('folder_name').notNull().default('Saved'),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('watchlist_movie_unique').on(table.userId, table.movieId),
    uniqueIndex('watchlist_show_unique').on(table.userId, table.showId),
  ],
);

// 14. viewing_history
export const viewingHistory = pgTable('viewing_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  contentType: contentTypeEnum('content_type').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
  watchedDurationSec: integer('watched_duration_sec').notNull().default(0),
  watchedAt: timestamp('watched_at').defaultNow().notNull(),
});

// 15. playback_progress
export const playbackProgress = pgTable(
  'playback_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contentType: contentTypeEnum('content_type').notNull(),
    movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
    showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
    episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
    positionSeconds: integer('position_seconds').notNull().default(0),
    durationSeconds: integer('duration_seconds').notNull().default(1),
    completionPercent: real('completion_percent').notNull().default(0),
    completed: boolean('completed').notNull().default(false),
    lastWatchedAt: timestamp('last_watched_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('progress_movie_user_unique').on(table.userId, table.movieId),
    uniqueIndex('progress_episode_user_unique').on(table.userId, table.episodeId),
  ],
);

// 16. downloads
export const downloads = pgTable('downloads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  contentType: contentTypeEnum('content_type').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  quality: text('quality').notNull().default('720p'),
  estimatedSizeMb: integer('estimated_size_mb').notNull().default(420),
  progressPercent: real('progress_percent').notNull().default(0),
  status: downloadStatusEnum('status').notNull().default('queued'),
  licenseExpiresAt: timestamp('license_expires_at'),
  storageKey: text('storage_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 17. user_preferences
export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  preferredLanguage: text('preferred_language').notNull().default('English'),
  subtitleLanguage: text('subtitle_language').notNull().default('English'),
  subtitlesEnabled: boolean('subtitles_enabled').notNull().default(true),
  defaultQuality: text('default_quality').notNull().default('auto'),
  autoplayNext: boolean('autoplay_next').notNull().default(true),
  skipIntroAuto: boolean('skip_intro_auto').notNull().default(false),
  parentalControlLevel: text('parental_control_level').notNull().default('R'),
  pinHash: text('pin_hash'),
  dataSaverMode: boolean('data_saver_mode').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. subtitles
export const subtitles = pgTable('subtitles', {
  id: serial('id').primaryKey(),
  contentType: contentTypeEnum('content_type').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
  languageCode: text('language_code').notNull(),
  languageLabel: text('language_label').notNull(),
  trackUrl: text('track_url').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. devices
export const devices = pgTable('devices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  deviceName: text('device_name').notNull(),
  platform: text('platform').notNull().default('web'),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. recommendations
export const recommendations = pgTable('recommendations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  contentType: contentTypeEnum('content_type').notNull(),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  showId: integer('show_id').references(() => televisionShows.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull().default('Curated for your taste'),
  score: real('score').notNull().default(0.85),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Admin-supporting tables
export const playbackErrorReports = pgTable('playback_error_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  sourceId: integer('source_id').references(() => streamingSources.id, { onDelete: 'set null' }),
  contentTitle: text('content_title').notNull(),
  errorCode: text('error_code').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const homepageCategories = pgTable('homepage_categories', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(1),
  isVisible: boolean('is_visible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptionPlans = pgTable('subscription_plans', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  billingCadence: text('billing_cadence').notNull(),
  monthlyPriceUsd: real('monthly_price_usd').notNull().default(0),
  maxQuality: text('max_quality').notNull().default('1080p'),
  offlineDownloadsAllowed: boolean('offline_downloads_allowed').notNull().default(false),
  adsEnabled: boolean('ads_enabled').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
