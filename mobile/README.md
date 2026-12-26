# PALPLAY Mobile Integration Layer (React Native / Expo)

PALPLAY's backend API, Cloud SQL PostgreSQL schema, and Firebase Authentication ID token flow are designed to be shared directly by native Android and iOS applications built with **React Native & Expo**.

> Note: This directory documents and defines the shared integration contract. The interactive web application runs from `/src/` as a responsive PWA. Native Android/iOS binaries must be built inside a dedicated Expo workspace targeting the same API origin.

## Shared Contracts

- Import DTO interfaces directly from `../src/shared/types.ts` (`MediaItemDTO`, `SeasonDTO`, `EpisodeDTO`, `StreamingSourceDTO`, `WatchlistEntryDTO`, `PlaybackProgressDTO`, `DownloadRecordDTO`, `UserSessionDTO`).

## Authentication

1. Sign in via `@react-native-firebase/auth` or Expo Google Auth Session.
2. Obtain short-lived ID tokens on demand via `user.getIdToken()`.
3. Send `Authorization: Bearer <idToken>` to the PALPLAY backend (`/api/auth/sync`, `/api/watchlist`, `/api/progress`, `/api/downloads`).

## Native Playback Mapping

| Platform | Player Engine | Formats | DRM |
| --- | --- | --- | --- |
| Web / PWA | Shaka Player (`shaka-player`) | HLS, MPEG-DASH, MP4 | Widevine / FairPlay via EME |
| Android | Media3 (ExoPlayer) | HLS, DASH, MP4 | Widevine L1/L3 |
| iOS | AVPlayer | HLS, MP4 | FairPlay Streaming |

## Native Offline Downloads

- Verify `offlineDownloadEnabled === true` and `download_permissions` from the backend API before exposing download controls.
- Use `expo-file-system` or platform-native encrypted download managers (`DownloadManager` on Android via Media3 `DownloadService`, `AVAssetDownloadURLSession` on iOS).
- Persist license expiration timestamps and remove expired offline assets automatically.
