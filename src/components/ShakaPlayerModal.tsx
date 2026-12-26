import React, { useEffect, useRef, useState } from 'react';
import shaka from 'shaka-player';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  FastForward,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Rewind,
  Settings,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { EpisodeDTO, MediaItemDTO, StreamingSourceDTO } from '../shared/types.ts';

interface ShakaPlayerModalProps {
  item: MediaItemDTO;
  episode?: EpisodeDTO | null;
  initialPositionSec?: number;
  onClose: () => void;
  onProgressSave: (positionSec: number, durationSec: number) => void;
  onNextEpisode?: () => void;
  onReportError?: (payload: { sourceId: number | null; errorCode: string; description: string }) => void;
}

export const ShakaPlayerModal: React.FC<ShakaPlayerModalProps> = ({
  item,
  episode,
  initialPositionSec = 0,
  onClose,
  onProgressSave,
  onNextEpisode,
  onReportError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasStreamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const playerRef = useRef<shaka.Player | null>(null);

  const sources: StreamingSourceDTO[] = episode?.sources?.length ? episode.sources : item.sources;
  const playableSources = sources.filter(
    (s) => s.availabilityStatus === 'active' && Boolean(s.manifestUrl),
  );

  const [activeSourceIdx, setActiveSourceIdx] = useState(0);
  const [diagnosticsMode, setDiagnosticsMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [currentTime, setCurrentTime] = useState(initialPositionSec);
  const [duration, setDuration] = useState((episode?.runtimeMinutes ?? item.runtimeMinutes ?? 90) * 60);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState('auto');
  const [selectedSubtitle, setSelectedSubtitle] = useState('off');
  const [availableTracks, setAvailableTracks] = useState<Array<{ id: number; label: string }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportSent, setReportSent] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const activeSource = playableSources[activeSourceIdx] ?? null;
  const introStart = episode?.introStartSec ?? null;
  const introEnd = episode?.introEndSec ?? null;
  const showSkipIntro = introStart !== null && introEnd !== null && currentTime >= introStart && currentTime < introEnd;

  // Initialize Shaka Player when a real authorized manifest URL is available
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeSource?.manifestUrl || diagnosticsMode) return;

    let cancelled = false;
    shaka.polyfill.installAll();

    if (!shaka.Player.isBrowserSupported()) {
      setErrorMsg('Your browser does not support adaptive Shaka playback for this stream format.');
      return;
    }

    const player = new shaka.Player();
    playerRef.current = player;

    (async () => {
      try {
        await player.attach(video);
        player.addEventListener('error', (event: unknown) => {
          const ev = event as { detail?: { code?: number; message?: string } };
          console.error('Shaka playback error:', ev);
          if (!cancelled) {
            if (activeSourceIdx + 1 < playableSources.length) {
              setActiveSourceIdx((idx) => idx + 1);
            } else {
              setErrorMsg(
                `Playback interrupted (Code ${ev?.detail?.code ?? 'UNKNOWN'}). Try another authorized provider or report this issue.`,
              );
            }
          }
        });

        await player.load(activeSource.manifestUrl!);
        if (cancelled) return;
        const tracks = player.getVariantTracks();
        const uniqueHeights = Array.from(
          new Set(tracks.map((t) => t.height).filter((h): h is number => Boolean(h))),
        ).sort((a, b) => b - a);
        setAvailableTracks(uniqueHeights.map((h, idx) => ({ id: idx, label: `${h}p` })));

        if (initialPositionSec > 0 && video.duration > initialPositionSec) {
          video.currentTime = initialPositionSec;
        }
        await video.play().catch(() => {});
        setIsPlaying(!video.paused);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load authorized manifest:', err);
          if (activeSourceIdx + 1 < playableSources.length) {
            setActiveSourceIdx((idx) => idx + 1);
          } else {
            setErrorMsg('Unable to initialize the authorized streaming manifest. Check provider status or CORS settings.');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      player.destroy().catch(() => {});
      playerRef.current = null;
    };
  }, [activeSource?.manifestUrl, activeSourceIdx, diagnosticsMode]);

  // Diagnostics local preview reel (synthesized purely via HTML5 Canvas — zero fake movie URLs)
  useEffect(() => {
    if (!diagnosticsMode) return;
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const started = performance.now();
    const render = (now: number) => {
      const t = (now - started) / 1000;
      const grad = ctx.createLinearGradient(0, 0, 1280, 720);
      grad.addColorStop(0, '#07080C');
      grad.addColorStop(0.55, '#0F1A34');
      grad.addColorStop(1, '#1A1130');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);

      // Animated subtle horizon ring
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(640, 340, 120 + Math.sin(t * 1.4) * 14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(124, 58, 237, 0.25)';
      ctx.beginPath();
      ctx.arc(640, 340, 180 + Math.cos(t * 0.9) * 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#60A5FA';
      ctx.font = '600 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PALPLAY PLAYER DIAGNOSTICS PREVIEW', 640, 290);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 44px sans-serif';
      ctx.fillText(episode ? `${item.title} — E${episode.episodeNumber}` : item.title, 640, 352);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 20px sans-serif';
      ctx.fillText('Assign an authorized HLS, MPEG-DASH, or MP4 manifest in Admin to stream full media.', 640, 404);

      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '500 16px monospace';
      ctx.fillText(`TC 00:${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`, 640, 456);

      animFrameRef.current = requestAnimationFrame(render);
    };
    animFrameRef.current = requestAnimationFrame(render);

    if (typeof canvas.captureStream === 'function') {
      const stream = canvas.captureStream(24);
      canvasStreamRef.current = stream;
      video.srcObject = stream;
      video.muted = true;
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    }

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (canvasStreamRef.current) {
        canvasStreamRef.current.getTracks().forEach((tr) => tr.stop());
        canvasStreamRef.current = null;
      }
      if (video) video.srcObject = null;
    };
  }, [diagnosticsMode, item.title, episode]);

  // Simulate elapsed timer when in diagnostics mode so progress save works seamlessly
  useEffect(() => {
    if (!diagnosticsMode || !isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime((prev) => Math.min(duration, prev + playbackRate));
    }, 1000);
    return () => clearInterval(interval);
  }, [diagnosticsMode, isPlaying, playbackRate, duration]);

  // Auto-hide controls gently
  useEffect(() => {
    if (!isPlaying) {
      setControlsVisible(true);
      return;
    }
    const timer = setTimeout(() => setControlsVisible(false), 3800);
    return () => clearTimeout(timer);
  }, [isPlaying, controlsVisible]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        onProgressSave(Math.floor(currentTime), Math.floor(duration));
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        seekBy(10);
      } else if (e.key === 'ArrowLeft') {
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setIsMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
  };

  const seekBy = (delta: number) => {
    const next = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(next);
    if (videoRef.current && !diagnosticsMode && Number.isFinite(videoRef.current.duration)) {
      videoRef.current.currentTime = next;
    }
  };

  const handleSeek = (val: number) => {
    setCurrentTime(val);
    if (videoRef.current && !diagnosticsMode && Number.isFinite(videoRef.current.duration)) {
      videoRef.current.currentTime = val;
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const handleQualityChange = (label: string) => {
    setSelectedQuality(label);
    const player = playerRef.current;
    if (!player) return;
    if (label === 'auto') {
      player.configure({ abr: { enabled: true } });
    } else {
      const targetHeight = parseInt(label, 10);
      const match = player.getVariantTracks().find((t) => t.height === targetHeight);
      if (match) {
        player.configure({ abr: { enabled: false } });
        player.selectVariantTrack(match, true);
      }
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture().catch(() => {});
    } else {
      await video.requestPictureInPicture().catch(() => {});
    }
  };

  const handleClose = () => {
    onProgressSave(Math.floor(currentTime), Math.floor(duration));
    onClose();
  };

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-black"
      onMouseMove={() => setControlsVisible(true)}
    >
      {/* Video Element */}
      <video
        ref={videoRef}
        className="h-full w-full bg-black object-contain"
        playsInline
        onTimeUpdate={(e) => {
          if (!diagnosticsMode) setCurrentTime(e.currentTarget.currentTime);
        }}
        onLoadedMetadata={(e) => {
          if (!diagnosticsMode && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onClick={togglePlay}
      />

      {/* Licensing / No Active Stream State */}
      {!activeSource && !diagnosticsMode && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#07080C] via-[#0B101C] to-[#07080C] px-6">
          <div className="max-w-lg text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-blue-400" />
            <h2 className="mt-4 font-display text-2xl font-semibold text-white">
              Authorized stream pending
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              <strong className="text-white">{episode ? `${item.title} — ${episode.title}` : item.title}</strong>{' '}
              is cataloged in PALPLAY’s database, and its streaming provider record is awaiting a
              verified HLS, MPEG-DASH, or MP4 manifest URL. PALPLAY does not use unauthorized or
              scraped video links.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setDiagnosticsMode(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                Open Player Diagnostics
              </button>
              <button
                onClick={handleClose}
                className="rounded-lg border border-white/15 px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/5 whitespace-nowrap"
              >
                Back to Details
              </button>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Administrators can attach a licensed manifest URL under Admin &rarr; Providers &amp; Sources.
            </p>
          </div>
        </div>
      )}

      {/* Playback Error State */}
      {errorMsg && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 px-6">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#0F1219] p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-400" />
            <h3 className="mt-3 font-display text-lg font-semibold text-white">Playback Unavailable</h3>
            <p className="mt-2 text-sm text-slate-300">{errorMsg}</p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                onClick={() => {
                  setErrorMsg(null);
                  setShowReportForm(true);
                }}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-white hover:bg-white/5"
              >
                Report Issue
              </button>
              <button
                onClick={handleClose}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
              >
                Close Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay Header */}
      <div
        className={`absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/85 to-transparent px-5 py-4 transition-opacity duration-200 ${
          controlsVisible || !activeSource ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <button
          onClick={handleClose}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 text-sm font-medium text-white/90 transition hover:bg-white/10 whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="min-w-0 px-4 text-center">
          <p className="truncate font-display text-sm font-semibold text-white md:text-base">
            {item.title}
            {episode ? ` — E${episode.episodeNumber}: ${episode.title}` : ''}
          </p>
          <p className="text-xs text-slate-300">
            {diagnosticsMode
              ? 'Local Diagnostics Preview'
              : activeSource
                ? `${activeSource.providerName} · ${activeSource.streamFormat.toUpperCase()}`
                : 'Awaiting authorized manifest'}
          </p>
        </div>
        <button
          onClick={() => setShowReportForm(true)}
          className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white whitespace-nowrap"
        >
          Report
        </button>
      </div>

      {/* Skip Intro Button */}
      {(activeSource || diagnosticsMode) && showSkipIntro && (
        <button
          onClick={() => handleSeek(introEnd!)}
          className="absolute bottom-28 right-6 z-20 inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-black/75 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/20"
        >
          Skip Intro
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* Bottom Controls */}
      {(activeSource || diagnosticsMode) && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-5 pb-5 pt-10 transition-opacity duration-200 ${
            controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          {/* Progress Scrubber */}
          <div className="flex items-center gap-3">
            <span className="w-12 text-right font-mono text-xs text-slate-300 tabular-nums">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              value={Math.min(currentTime, duration)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Seek timeline"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/20 accent-[#3B82F6]"
            />
            <span className="w-12 font-mono text-xs text-slate-300 tabular-nums">
              {formatTime(duration)}
            </span>
          </div>

          {/* Action Row */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white transition hover:bg-white/10"
              >
                {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
              </button>
              <button
                onClick={() => seekBy(-10)}
                aria-label="Rewind 10 seconds"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10"
              >
                <Rewind className="h-4 w-4" />
              </button>
              <button
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10"
              >
                <FastForward className="h-4 w-4" />
              </button>
              <button
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="hidden h-1 w-20 cursor-pointer accent-[#3B82F6] sm:block"
              />
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
              {onNextEpisode && (
                <button
                  onClick={onNextEpisode}
                  className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-xs font-medium text-white transition hover:bg-white/10 whitespace-nowrap"
                >
                  Next Episode
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={() => setSelectedSubtitle((s) => (s === 'off' ? 'en' : s === 'en' ? 'sw' : 'off'))}
                aria-label="Toggle subtitles"
                className={`flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition hover:bg-white/10 ${
                  selectedSubtitle !== 'off' ? 'text-blue-400' : 'text-white/80'
                }`}
              >
                <Subtitles className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {selectedSubtitle === 'off' ? 'CC Off' : selectedSubtitle === 'en' ? 'EN' : 'SW'}
                </span>
              </button>
              <div className="relative">
                <button
                  onClick={() => setShowSettings((v) => !v)}
                  aria-label="Playback settings"
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10"
                >
                  <Settings className="h-4 w-4" />
                </button>
                {showSettings && (
                  <div className="absolute bottom-12 right-0 w-56 rounded-xl border border-white/10 bg-[#0F1219]/95 p-3 shadow-2xl backdrop-blur-md">
                    <p className="text-xs font-medium text-slate-400">Speed</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                        <button
                          key={r}
                          onClick={() => handleRateChange(r)}
                          className={`rounded px-2 py-1 text-xs ${
                            playbackRate === r ? 'bg-[#2563EB] text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                    <p className="mt-3 text-xs font-medium text-slate-400">Quality</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {['auto', ...(availableTracks.length ? availableTracks.map((t) => t.label) : ['480p', '720p', '1080p'])].map((q) => (
                        <button
                          key={q}
                          onClick={() => handleQualityChange(q)}
                          className={`rounded px-2 py-1 text-xs ${
                            selectedQuality === q ? 'bg-[#2563EB] text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {q === 'auto' ? 'Auto' : q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                onClick={togglePiP}
                aria-label="Picture in Picture"
                className="hidden h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10 sm:flex"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>
              <button
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-white/90 transition hover:bg-white/10"
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playback Error Report Sheet */}
      {showReportForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0F1219] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">Report playback issue</h3>
              <button onClick={() => setShowReportForm(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {reportSent ? (
              <div className="mt-4 flex items-center gap-2 text-sm text-emerald-400">
                <Check className="h-4 w-4" />
                Report logged for the PALPLAY support team.
              </div>
            ) : (
              <>
                <textarea
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  rows={3}
                  placeholder="Describe buffering, audio sync, or source unavailability..."
                  className="mt-4 w-full rounded-lg border border-white/10 bg-[#07080C] p-3 text-sm text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                />
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    onClick={() => setShowReportForm(false)}
                    className="rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (onReportError && reportText.trim()) {
                        onReportError({
                          sourceId: activeSource?.id ?? null,
                          errorCode: activeSource ? 'PLAYBACK_ISSUE' : 'SOURCE_PENDING',
                          description: reportText.trim(),
                        });
                        setReportSent(true);
                        setTimeout(() => {
                          setShowReportForm(false);
                          setReportSent(false);
                          setReportText('');
                        }, 1400);
                      }
                    }}
                    className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                  >
                    Submit Report
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
