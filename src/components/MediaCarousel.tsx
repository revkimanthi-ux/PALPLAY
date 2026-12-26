import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import type { MediaItemDTO } from '../shared/types.ts';
import { PosterArt } from './PosterArt.tsx';

interface MediaCarouselProps {
  title: string;
  items: MediaItemDTO[];
  progressMap?: Map<string, number>;
  onSelect: (item: MediaItemDTO) => void;
  onSeeAll?: () => void;
}

export const MediaCarousel: React.FC<MediaCarouselProps> = ({
  title,
  items,
  progressMap,
  onSelect,
  onSeeAll,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  if (items.length === 0) return null;

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(360, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  return (
    <section className="relative py-5">
      <div className="mb-4 flex items-end justify-between px-4 sm:px-6 lg:px-10">
        <h2 className="font-display text-xl font-semibold tracking-tight text-white md:text-2xl">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {onSeeAll && (
            <button
              onClick={onSeeAll}
              className="mr-1 text-xs font-medium text-slate-400 transition hover:text-white whitespace-nowrap"
            >
              View all
            </button>
          )}
          <div className="hidden items-center gap-1 md:flex">
            <button
              onClick={() => scrollByDir(-1)}
              aria-label={`Scroll ${title} left`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0F1219] text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => scrollByDir(1)}
              aria-label={`Scroll ${title} right`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0F1219] text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="carousel-scroll flex gap-4 overflow-x-auto px-4 pb-2 sm:px-6 lg:px-10 snap-x snap-mandatory"
      >
        {items.map((item) => {
          const pct = progressMap?.get(`${item.contentType}-${item.id}`) ?? 0;
          return (
            <button
              key={`${item.contentType}-${item.id}`}
              onClick={() => onSelect(item)}
              className="group relative flex w-[160px] shrink-0 snap-start flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] rounded-xl sm:w-[190px] lg:w-[210px]"
            >
              <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F1219] transition duration-200 group-hover:border-white/25">
                <PosterArt
                  title={item.title}
                  subtitle={item.releaseYear?.toString()}
                  posterUrl={item.posterUrl}
                  palette={item.posterPalette}
                  motif={item.posterMotif}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg">
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  </span>
                </div>
                {pct > 0 && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div className="h-full bg-[#3B82F6]" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                )}
              </div>

              <div className="mt-2.5 min-w-0">
                <p className="truncate text-sm font-medium text-slate-100 transition group-hover:text-white">
                  {item.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-400 tabular-nums">
                  {item.releaseYear ?? '—'}
                  <span aria-hidden="true"> · </span>
                  {item.contentType === 'tv' ? 'Series' : item.runtimeMinutes ? `${item.runtimeMinutes}m` : 'Film'}
                  <span aria-hidden="true"> · </span>
                  {item.rating.toFixed(1)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
