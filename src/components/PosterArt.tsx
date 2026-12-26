import React, { useState } from 'react';

interface PosterArtProps {
  title: string;
  subtitle?: string;
  posterUrl: string | null;
  palette: string;
  motif: string;
  aspect?: 'poster' | 'backdrop';
  className?: string;
}

export const PosterArt: React.FC<PosterArtProps> = ({
  title,
  subtitle,
  posterUrl,
  palette,
  motif,
  aspect = 'poster',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const [c1, c2, c3] = palette.split('|').length === 3 ? palette.split('|') : ['#0B1324', '#1E293B', '#3B82F6'];

  const showImage = Boolean(posterUrl) && !failed;

  return (
    <div
      className={`relative overflow-hidden bg-[#0F1219] ${
        aspect === 'poster' ? 'aspect-[2/3]' : 'aspect-video'
      } ${className}`}
    >
      {showImage ? (
        <img
          src={posterUrl!}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div
          className="relative flex h-full w-full flex-col justify-between p-4"
          style={{
            background: `linear-gradient(155deg, ${c1} 0%, ${c2} 58%, #07080C 100%)`,
          }}
        >
          {/* Subtle domain-native geometric cinema motif */}
          <svg
            viewBox="0 0 240 320"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <radialGradient id={`g-${motif}-${title.length}`} cx="50%" cy="38%" r="55%">
                <stop offset="0%" stopColor={c3} stopOpacity="0.6" />
                <stop offset="100%" stopColor={c1} stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="240" height="320" fill={`url(#g-${motif}-${title.length})`} />
            {motif === 'velocity' && (
              <g stroke={c3} strokeWidth="1.5" fill="none" opacity="0.65">
                <line x1="-20" y1="220" x2="260" y2="80" />
                <line x1="-20" y1="245" x2="260" y2="105" />
                <line x1="-20" y1="270" x2="260" y2="130" />
                <circle cx="155" cy="130" r="46" strokeOpacity="0.4" />
              </g>
            )}
            {motif === 'botanical' && (
              <g stroke={c3} strokeWidth="1.4" fill="none" opacity="0.7">
                <circle cx="120" cy="126" r="54" />
                <circle cx="120" cy="126" r="32" strokeDasharray="4 6" />
                <line x1="120" y1="180" x2="120" y2="290" />
                <path d="M120 126 L78 86 M120 126 L162 86 M120 126 L90 162" />
              </g>
            )}
            {motif === 'wave' && (
              <g stroke={c3} strokeWidth="1.6" fill="none" opacity="0.7">
                <path d="M0 150 Q60 110 120 150 T240 150" />
                <path d="M0 175 Q60 135 120 175 T240 175" />
                <path d="M0 200 Q60 160 120 200 T240 200" />
              </g>
            )}
            {motif === 'compass' && (
              <g stroke={c3} strokeWidth="1.2" fill="none" opacity="0.65">
                <circle cx="120" cy="132" r="58" />
                <circle cx="120" cy="132" r="42" strokeDasharray="2 5" />
                <line x1="120" y1="54" x2="120" y2="210" />
                <line x1="42" y1="132" x2="198" y2="132" />
              </g>
            )}
            {motif === 'origami' && (
              <g stroke={c3} strokeWidth="1.4" fill={c3} fillOpacity="0.12">
                <polygon points="120,60 185,155 120,130" />
                <polygon points="120,60 55,155 120,130" />
                <polygon points="120,130 185,155 120,205" />
              </g>
            )}
            {motif === 'constellation' && (
              <g stroke={c3} strokeWidth="1" fill={c3} opacity="0.75">
                <circle cx="62" cy="96" r="2.5" />
                <circle cx="118" cy="72" r="3" />
                <circle cx="174" cy="112" r="2.5" />
                <circle cx="148" cy="166" r="2.5" />
                <circle cx="88" cy="148" r="2" />
                <polyline points="62,96 118,72 174,112 148,166 88,148 62,96" fill="none" strokeOpacity="0.45" />
              </g>
            )}
            {(motif === 'geometry' || !['velocity', 'botanical', 'wave', 'compass', 'origami', 'constellation'].includes(motif)) && (
              <g stroke={c3} strokeWidth="1.2" fill="none" opacity="0.55">
                <rect x="52" y="64" width="136" height="136" rx="18" />
                <circle cx="120" cy="132" r="46" />
              </g>
            )}
          </svg>

          <div className="relative z-10 text-[10px] font-medium tracking-[0.14em] text-white/60">
            PALPLAY
          </div>
          <div className="relative z-10 mt-auto">
            <p className="font-display text-lg font-semibold leading-tight text-white [text-wrap:balance]">
              {title}
            </p>
            {subtitle && (
              <p className="mt-1 text-xs text-white/65 truncate">{subtitle}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
