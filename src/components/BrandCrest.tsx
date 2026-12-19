import React from 'react';

export function BrandCrest({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="32"
        cy="32"
        r="29"
        fill="#101216"
        stroke="#D9B664"
        strokeWidth="2"
      />
      <circle
        cx="32"
        cy="32"
        r="23.5"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1"
      />
      <path
        d="M21 47H43M23 43H41M25 23H39M26 23V43M32 23V43M38 23V43"
        stroke="#F8F7F4"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19 23L32 14L45 23H19Z"
        fill="#D9B664"
        stroke="#F3D98B"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="19" r="1.8" fill="#101216" />
    </svg>
  );
}
