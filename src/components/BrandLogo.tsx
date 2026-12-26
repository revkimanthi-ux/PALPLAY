import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '', size = 'md' }) => {
  const iconSize = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-10 w-10' : 'h-7 w-7';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="palplay-mark" x1="6" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="10" fill="#101522" stroke="rgba(255,255,255,0.12)" strokeWidth="1.25" />
        <path
          d="M14 10.6C14 9.5 15.2 8.8 16.2 9.4L31.4 18.8C32.3 19.3 32.3 20.7 31.4 21.2L16.2 30.6C15.2 31.2 14 30.5 14 29.4V10.6Z"
          fill="url(#palplay-mark)"
        />
        <path d="M17.2 16.2V23.8L23.5 20L17.2 16.2Z" fill="#07080C" fillOpacity="0.32" />
      </svg>
      <span className={`font-display font-bold tracking-[0.06em] text-white ${textSize}`}>
        PALPLAY
      </span>
    </span>
  );
};
