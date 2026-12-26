# PALPLAY Architecture & Operations Guide

**Tagline:** Entertainment, Your Way.

## 1. Platform Overview

PALPLAY is a unified full-stack entertainment platform built with:

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, `vite-plugin-pwa` (installable PWA with Workbox runtime caching & offline catalog fallback).
- **Backend:** Express (`server.ts`) running with Vite middleware in development and static `dist/` serving in production.
- **Database:** Cloud SQL for **PostgreSQL** managed via **Drizzle ORM** (`src/db/schema.ts`), containing 23 normalized tables (`users`, `profiles`, `genres`, `movies`, `television_shows`, `seasons`, `episodes`, `movie_genres`, `streaming_providers`, `streaming_sources`, `download_permissions`, `watchlists`, `watchlist_items`, `viewing_history`, `playback_progress`, `downloads`, `user_preferences`, `subtitles`, `devices`, `recommendations`, `playback_error_reports`, `homepage_categories`, `subscription_plans`).
- **Authentication:** Firebase Authentication (Google Sign-In popup) with cryptographic server-side ID token verification (`firebase-admin/auth`).
- **Video Playback:** Shaka Player (`shaka-player`) for HLS, MPEG-DASH, and MP4 adaptive streaming with provider fallback, subtitle tracks, playback speed, resolution switching, Picture-in-Picture, skip intro, and resume playback.
- **Offline Storage:** IndexedDB (`palplay-offline-db`), Cache Storage, and `navigator.storage.estimate()` quota inspection.

## 2. Folder Structure

- `server.ts` — Express server, rate limiting, input validation (`zod`), TMDB proxy, RBAC admin routes.
- `src/shared/types.ts` — Shared TypeScript DTO contracts for web & future React Native/Expo apps.
- `src/db/schema.ts` — PostgreSQL Drizzle ORM schema (23 tables + enums + unique constraints).
- `src/db/index.ts` — Lazy `pg.Pool` connection pool using `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`.
- `src/db/seed.ts` — Idempotent catalog seed (genres, categories, subscription plan blueprints, providers, 12 movies, 4 TV shows with seasons/episodes).
- `src/db/queries.ts` — Parameterized query layer with two-layer error sanitization.
- `src/server/tmdb.ts` — Server-side TMDB metadata proxy with 10-minute TTL caching.
- `src/lib/firebase.ts` & `src/lib/firebase-admin.ts` — Client/Admin Firebase Auth setup.
- `src/lib/offlineStorage.ts` — Browser IndexedDB + Cache Storage manager.
- `src/components/` — `BrandLogo`, `PosterArt`, `MediaCarousel`, `MediaDetailModal`, `ShakaPlayerModal`, `DownloadsView`, `ProfileView`, `AdminDashboardView`.
- `mobile/README.md` — React Native / Expo native integration blueprint.

## 3. Environment Variables

See `.env.example` for all supported configuration keys:

- `TMDB_API_KEY` *(optional)* — Enables live TMDB search and metadata proxy (`/api/tmdb/search`).
- `INITIAL_ADMIN_EMAIL` *(optional)* — Email automatically granted `super_admin` on first Google sign-in.
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Injected automatically by Cloud SQL in AI Studio.
- `PAYMENT_PROVIDER_SECRET` *(future)* — Reserved for billing integration when monetization is activated.

## 4. Content Licensing Compliance

- PALPLAY never scrapes, embeds, or distributes unauthorized streams.
- Seeded streaming source records default to `licensing_pending` or `coming_soon` with `manifestUrl: null`.
- Administrators can register authorized providers and attach verified public HTTPS HLS (`.m3u8`), MPEG-DASH (`.mpd`), or MP4 manifest URLs inside **Admin Console → Providers & Sources**.
- Without an active manifest URL, the player displays an honest licensing notice and offers a local **Player Diagnostics Preview** rendered via HTML5 Canvas.

## 5. Deployment

1. Configure environment secrets (`TMDB_API_KEY`, `INITIAL_ADMIN_EMAIL` as needed).
2. Run `npm run build` to compile the Vite frontend and copy assets.
3. Start the production server with `npm start` (`tsx server.ts`).
