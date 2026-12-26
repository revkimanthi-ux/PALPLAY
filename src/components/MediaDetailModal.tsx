import React, { useEffect, useState } from 'react';
import { Bookmark, Check, Download, Play, Plus, X } from 'lucide-react';
import type { EpisodeDTO, MediaItemDTO } from '../shared/types.ts';
import { PosterArt } from './PosterArt.tsx';

interface MediaDetailModalProps {
  item: MediaItemDTO;
  isSaved: boolean;
  onClose: () => void;
  onPlay: (item: MediaItemDTO, episode?: EpisodeDTO | null) => void;
  onToggleWatchlist: (item: MediaItemDTO) => void;
  onQueueDownload: (item: MediaItemDTO, quality: string, episode?: EpisodeDTO | null) => void;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

export const MediaDetailModal: React.FC<MediaDetailModalProps> = ({
  item: initialItem,
  isSaved,
  onClose,
  onPlay,
  onToggleWatchlist,
  onQueueDownload,
  isAuthenticated,
  onRequireAuth,
}) => {
  const [detail, setDetail] = useState<MediaItemDTO>(initialItem);
  const [loadingDetail, setLoadingDetail] = useState(initialItem.contentType === 'tv' && !initialItem.seasons);
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [selectedQuality, setSelectedQuality] = useState('720p');
  const [showDownloadPicker, setShowDownloadPicker] = useState(false);

  useEffect(() => {
    setDetail(initialItem);
    if (initialItem.sourceOrigin === 'tmdb_live') return;
    setLoadingDetail(true);
    fetch(`/api/media/${initialItem.contentType}/${initialItem.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.item) setDetail(data.item);
      })
      .catch(() => {})
      .finally(() => setLoadingDetail(false));
  }, [initialItem]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeSeason = detail.seasons?.[selectedSeasonIdx] ?? null;
  const firstEpisode = activeSeason?.episodes?.[0] ?? null;
  const sourceResolutions =
    detail.sources[0]?.supportedResolutions ?? (detail.offlinePermitted ? ['360p', '480p', '720p', '1080p'] : []);
  const sizeByQuality: Record<string, number> = {
    '360p': 240,
    '480p': 410,
    '720p': 780,
    '1080p': 1640,
    '4K': 4200,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-6 md:items-center"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#0F1219] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close details"
          className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white transition hover:bg-black/90"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Backdrop Header */}
        <div className="relative h-64 w-full overflow-hidden sm:h-80">
          <PosterArt
            title={detail.title}
            posterUrl={detail.backdropUrl ?? detail.posterUrl}
            palette={detail.posterPalette}
            motif={detail.posterMotif}
            aspect="backdrop"
            className="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1219] via-[#0F1219]/45 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl [text-wrap:balance]">
              {detail.title}
            </h2>
            <p className="mt-2 text-xs text-slate-300 sm:text-sm tabular-nums">
              {detail.genres.map((g) => g.name).join(', ') || (detail.contentType === 'tv' ? 'Series' : 'Feature')}
              <span aria-hidden="true"> · </span>
              {detail.releaseYear ?? 'Upcoming'}
              {detail.runtimeMinutes ? (
                <>
                  <span aria-hidden="true"> · </span>
                  {`${Math.floor(detail.runtimeMinutes / 60)}h ${detail.runtimeMinutes % 60}m`}
                </>
              ) : null}
              <span aria-hidden="true"> · </span>
              {detail.maturityRating}
              <span aria-hidden="true"> · </span>
              {detail.rating.toFixed(1)} / 10
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 pb-8 pt-2 sm:px-8">
          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onPlay(detail, firstEpisode)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              {detail.contentType === 'tv' && firstEpisode ? 'Play S1 E1' : 'Play'}
            </button>

            <button
              onClick={() => {
                if (!isAuthenticated) {
                  onRequireAuth();
                  return;
                }
                onToggleWatchlist(detail);
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition whitespace-nowrap ${
                isSaved
                  ? 'border-[#3B82F6]/60 bg-[#2563EB]/15 text-blue-300'
                  : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              }`}
            >
              {isSaved ? <Bookmark className="h-4 w-4 fill-current" /> : <Plus className="h-4 w-4" />}
              {isSaved ? 'Saved to List' : 'My List'}
            </button>

            {detail.offlinePermitted && detail.sourceOrigin === 'palplay_db' && (
              <div className="relative">
                <button
                  onClick={() => {
                    if (!isAuthenticated) {
                      onRequireAuth();
                      return;
                    }
                    setShowDownloadPicker((v) => !v);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
                {showDownloadPicker && (
                  <div className="absolute left-0 top-12 z-30 w-64 rounded-xl border border-white/15 bg-[#07080C] p-4 shadow-2xl">
                    <p className="text-xs font-medium text-slate-300">Select licensed quality</p>
                    <div className="mt-2.5 space-y-1.5">
                      {(sourceResolutions.length ? sourceResolutions : ['360p', '480p', '720p']).map((q) => (
                        <button
                          key={q}
                          onClick={() => setSelectedQuality(q)}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition ${
                            selectedQuality === q
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          <span className="font-medium">{q}</span>
                          <span className="font-mono tabular-nums opacity-80">~{sizeByQuality[q] ?? 650} MB</span>
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        onQueueDownload(detail, selectedQuality, detail.contentType === 'tv' ? firstEpisode : null);
                        setShowDownloadPicker(false);
                      }}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Save for Offline
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Overview & Credits */}
          <div className="mt-6 grid gap-6 md:grid-cols-[1fr_240px]">
            <div>
              {detail.tagline && (
                <p className="mb-2 text-sm italic text-slate-400">{detail.tagline}</p>
              )}
              <p className="text-sm leading-relaxed text-slate-200">{detail.overview}</p>

              {/* Provider & Availability Summary */}
              <div className="mt-6 border-t border-white/[0.08] pt-4">
                <p className="text-xs font-medium text-slate-400">Availability &amp; Licensing</p>
                <p className="mt-1.5 text-sm text-slate-200">
                  {detail.availabilityStatus === 'available'
                    ? detail.sources.some((s) => s.availabilityStatus === 'active' && s.manifestUrl)
                      ? 'Authorized streaming source active.'
                      : 'Licensed catalog entry — authorized manifest URL pending configuration in Admin.'
                    : 'Coming soon — awaiting authorized distribution rights.'}
                  {detail.offlinePermitted ? ' Offline downloads permitted by provider.' : ' Streaming only.'}
                </p>
                {detail.sources.length > 0 && (
                  <div className="mt-2 space-y-1 text-xs text-slate-400">
                    {detail.sources.map((s) => (
                      <div key={s.id}>
                        {s.providerName}
                        <span aria-hidden="true"> · </span>
                        {s.streamFormat.toUpperCase()}
                        <span aria-hidden="true"> · </span>
                        {s.supportedResolutions.join(', ')}
                        <span aria-hidden="true"> · </span>
                        {s.availabilityStatus.replace('_', ' ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 border-t border-white/[0.08] pt-4 text-xs md:border-l md:border-t-0 md:pl-6 md:pt-0">
              {detail.director && (
                <div>
                  <span className="text-slate-400">Director</span>
                  <p className="mt-0.5 text-slate-100">{detail.director}</p>
                </div>
              )}
              {detail.castMembers.length > 0 && (
                <div>
                  <span className="text-slate-400">Cast</span>
                  <p className="mt-0.5 text-slate-100 leading-relaxed">{detail.castMembers.join(', ')}</p>
                </div>
              )}
              <div>
                <span className="text-slate-400">Language &amp; Country</span>
                <p className="mt-0.5 text-slate-100">
                  {detail.language} · {detail.country}
                </p>
              </div>
              {detail.productionCompanies.length > 0 && (
                <div>
                  <span className="text-slate-400">Production</span>
                  <p className="mt-0.5 text-slate-100">{detail.productionCompanies.join(', ')}</p>
                </div>
              )}
            </div>
          </div>

          {/* TV Seasons & Episodes */}
          {detail.contentType === 'tv' && (
            <div className="mt-8 border-t border-white/[0.08] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold text-white">Episodes</h3>
                {detail.seasons && detail.seasons.length > 1 && (
                  <div className="flex gap-1 rounded-lg bg-white/5 p-1">
                    {detail.seasons.map((sn, idx) => (
                      <button
                        key={sn.id}
                        onClick={() => setSelectedSeasonIdx(idx)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          selectedSeasonIdx === idx
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Season {sn.seasonNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {loadingDetail ? (
                <div className="mt-4 space-y-3">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-20 animate-pulse rounded-xl bg-white/5" />
                  ))}
                </div>
              ) : activeSeason && activeSeason.episodes.length > 0 ? (
                <div className="mt-4 divide-y divide-white/[0.08]">
                  {activeSeason.episodes.map((ep) => (
                    <div
                      key={ep.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <span className="mt-0.5 w-6 shrink-0 font-mono text-sm text-slate-400 tabular-nums">
                          {String(ep.episodeNumber).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">{ep.title}</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-400 line-clamp-2">
                            {ep.overview}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 tabular-nums">
                            {ep.runtimeMinutes}m
                            {ep.airDate ? ` · ${ep.airDate}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 pl-10 sm:pl-0">
                        {detail.offlinePermitted && (
                          <button
                            onClick={() => {
                              if (!isAuthenticated) {
                                onRequireAuth();
                                return;
                              }
                              onQueueDownload(detail, '720p', ep);
                            }}
                            aria-label={`Download ${ep.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition hover:bg-white/10 hover:text-white"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => onPlay(detail, ep)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#2563EB]"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Play
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-400">No episodes published for this season yet.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
