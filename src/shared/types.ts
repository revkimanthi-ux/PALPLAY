export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'content_manager'
  | 'support_agent'
  | 'user';

export type ContentType = 'movie' | 'tv';

export interface GenreDTO {
  id: number;
  name: string;
  slug: string;
}

export interface StreamingSourceDTO {
  id: number;
  providerId: number;
  providerName: string;
  providerSlug: string;
  contentType: ContentType;
  movieId: number | null;
  episodeId: number | null;
  manifestUrl: string | null;
  streamFormat: 'hls' | 'dash' | 'mp4';
  supportedResolutions: string[];
  supportedLanguages: string[];
  subtitlesAvailable: boolean;
  geoRestrictions: string[];
  drmRequired: boolean;
  drmSystem: string | null;
  offlineDownloadEnabled: boolean;
  availabilityStatus: 'active' | 'coming_soon' | 'licensing_pending' | 'unavailable';
  expiresAt: string | null;
  lastCheckedAt: string | null;
}

export interface EpisodeDTO {
  id: number;
  seasonId: number;
  episodeNumber: number;
  title: string;
  overview: string;
  stillUrl: string | null;
  runtimeMinutes: number;
  airDate: string | null;
  introStartSec: number | null;
  introEndSec: number | null;
  sources: StreamingSourceDTO[];
}

export interface SeasonDTO {
  id: number;
  showId: number;
  seasonNumber: number;
  title: string;
  overview: string | null;
  posterUrl: string | null;
  airDate: string | null;
  episodes: EpisodeDTO[];
}

export interface SubtitleDTO {
  id: number;
  languageCode: string;
  languageLabel: string;
  trackUrl: string;
  isDefault: boolean;
}

export interface MediaItemDTO {
  id: number;
  tmdbId: number | null;
  contentType: ContentType;
  title: string;
  originalTitle: string | null;
  slug: string;
  tagline: string | null;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  posterPalette: string;
  posterMotif: string;
  releaseDate: string | null;
  releaseYear: number | null;
  runtimeMinutes: number | null;
  rating: number;
  maturityRating: string;
  language: string;
  country: string;
  director: string | null;
  castMembers: string[];
  productionCompanies: string[];
  keywords: string[];
  featured: boolean;
  trendingScore: number;
  categories: string[];
  genres: GenreDTO[];
  availabilityStatus: 'available' | 'coming_soon' | 'licensing_pending';
  offlinePermitted: boolean;
  sources: StreamingSourceDTO[];
  subtitles: SubtitleDTO[];
  seasons?: SeasonDTO[];
  sourceOrigin: 'palplay_db' | 'tmdb_live';
}

export interface WatchlistEntryDTO {
  id: number;
  contentType: ContentType;
  movieId: number | null;
  showId: number | null;
  folderName: string;
  addedAt: string;
  item: MediaItemDTO;
}

export interface PlaybackProgressDTO {
  id: number;
  contentType: ContentType;
  movieId: number | null;
  showId: number | null;
  episodeId: number | null;
  positionSeconds: number;
  durationSeconds: number;
  completionPercent: number;
  completed: boolean;
  lastWatchedAt: string;
  item?: MediaItemDTO;
  episodeTitle?: string | null;
}

export interface DownloadRecordDTO {
  id: number;
  contentType: ContentType;
  movieId: number | null;
  showId: number | null;
  episodeId: number | null;
  title: string;
  quality: string;
  estimatedSizeMb: number;
  progressPercent: number;
  status: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed' | 'expired';
  licenseExpiresAt: string | null;
  storageKey: string | null;
  updatedAt: string;
}

export interface UserPreferencesDTO {
  preferredLanguage: string;
  subtitleLanguage: string;
  subtitlesEnabled: boolean;
  defaultQuality: 'auto' | '360p' | '480p' | '720p' | '1080p' | '4K';
  autoplayNext: boolean;
  skipIntroAuto: boolean;
  parentalControlLevel: 'all' | 'PG' | 'PG-13' | 'R';
  pinConfigured: boolean;
  dataSaverMode: boolean;
}

export interface UserSessionDTO {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  subscriptionTier: 'free' | 'ad_supported' | 'premium';
  createdAt: string;
  preferences: UserPreferencesDTO;
}

export interface AdminStatsDTO {
  totalUsers: number;
  totalMovies: number;
  totalShows: number;
  totalEpisodes: number;
  totalProviders: number;
  activeSources: number;
  totalDownloads: number;
  openErrorReports: number;
  totalWatchlistSaves: number;
}
