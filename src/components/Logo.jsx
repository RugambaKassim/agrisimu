import React from 'react';

// AgriSimu mark: a water droplet holding a leaf, connected data nodes and a small simulation play mark.
export function LogoMark({ size = 38, light = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill={light ? '#F5F2E9' : '#102F27'} />
      {/* connected digital nodes */}
      <path d="M33 10.5 L40 16 L33 21.5" stroke="#3298DB" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="33" cy="10.5" r="2.1" fill="#3298DB" />
      <circle cx="40" cy="16" r="2.1" fill="#3298DB" />
      <circle cx="33" cy="21.5" r="2.1" fill="#3298DB" />
      {/* droplet */}
      <path d="M22 8.5 C22 8.5 11.5 20.5 11.5 28.2 a10.5 10.5 0 0 0 21 0 C32.5 20.5 22 8.5 22 8.5 Z" fill="#B8E66B" />
      {/* leaf */}
      <path d="M22 34.5 C17.6 31.6 17.2 26.6 21.2 22.6 C25.6 26.4 25.8 31.3 22 34.5 Z" fill="#102F27" />
      <path d="M21.6 25.2 L21.8 33" stroke="#B8E66B" strokeWidth="1.1" strokeLinecap="round" />
      {/* simulation play mark */}
      <path d="M35.2 30.5 L40 33.2 L35.2 35.9 Z" fill="#F5F2E9" />
      <circle cx="37.6" cy="33.2" r="5.6" stroke="#F5F2E9" strokeOpacity="0.45" strokeWidth="1.2" />
    </svg>
  );
}

export default function Logo({ light = false, compact = false, size = 38 }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`}>
      <LogoMark size={size} light={light} />
      {!compact && (
        <span className="logo-text">
          <span className="logo-name">AgriSimu</span>
          {size >= 34 && <span className="logo-tag">Simulate Before You Farm.</span>}
        </span>
      )}
    </span>
  );
}
