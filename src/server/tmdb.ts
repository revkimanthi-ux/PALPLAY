// Server-side TMDB metadata proxy with TTL caching.
// Never exposes TMDB_API_KEY to the browser client.

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

export function isTmdbConfigured(): boolean {
  const key = process.env['TMDB_API_KEY'];
  return typeof key === 'string' && key.trim().length > 10;
}

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs = CACHE_TTL_MS): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export async function tmdbFetch<T>(path: string, params: Record<string, string | number> = {}): Promise<T | null> {
  const apiKey = process.env['TMDB_API_KEY']?.trim();
  if (!apiKey) return null;

  const url = new URL(`${TMDB_BASE}${path}`);
  // Support both v3 API key and v4 Bearer token formats
  const isJwt = apiKey.split('.').length === 3;
  if (!isJwt) {
    url.searchParams.set('api_key', apiKey);
  }
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }

  const cacheKey = url.pathname + '?' + url.searchParams.toString();
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (isJwt) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const response = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    console.error(`TMDB proxy error (${response.status}) on ${path}`);
    return null;
  }

  const data = (await response.json()) as T;
  setCached(cacheKey, data);
  return data;
}

export function tmdbImageUrl(path: string | null | undefined, size: 'w500' | 'w780' | 'w1280' | 'original' = 'w500'): string | null {
  if (!path || typeof path !== 'string' || !path.startsWith('/')) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

export interface TmdbSearchItem {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  original_language?: string;
  genre_ids?: number[];
}

export interface TmdbListResponse {
  page: number;
  results: TmdbSearchItem[];
  total_pages: number;
  total_results: number;
}
