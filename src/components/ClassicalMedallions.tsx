import React from 'react';
import type { GodType } from '@/db/schema';

type MedallionId =
  | 'ambrosia'
  | 'faith'
  | 'workers'
  | 'joy'
  | GodType;

const GOLD_GRADIENT_DEFS = (
  <defs>
    <radialGradient id="obsidianBg" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stopColor="#262930" />
      <stop offset="100%" stopColor="#0f1115" />
    </radialGradient>
    <linearGradient id="castGold" x1="15%" y1="10%" x2="85%" y2="90%">
      <stop offset="0%" stopColor="#F8E7B2" />
      <stop offset="48%" stopColor="#D9B664" />
      <stop offset="100%" stopColor="#856122" />
    </linearGradient>
    <linearGradient id="softGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#FFF2C7" />
      <stop offset="100%" stopColor="#B88B38" />
    </linearGradient>
  </defs>
);

export function ClassicalMedallion({
  id,
  className = 'w-10 h-10',
}: {
  id: MedallionId;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {GOLD_GRADIENT_DEFS}
      <rect width="64" height="64" rx="14" fill="url(#obsidianBg)" />
      <circle
        cx="32"
        cy="32"
        r="26"
        stroke="url(#castGold)"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <circle
        cx="32"
        cy="32"
        r="22"
        stroke="url(#castGold)"
        strokeOpacity="0.18"
        strokeDasharray="2 3"
        strokeWidth="1.2"
      />
      {renderRelief(id)}
    </svg>
  );
}

function renderRelief(id: MedallionId) {
  switch (id) {
    case 'ambrosia':
      return (
        <g>
          {/* Sacred Amphora Chalice with radiant nectar */}
          <path
            d="M25 18H39L36 25C41 28 42 36 37 42L35 46H29L27 42C22 36 23 28 28 25L25 18Z"
            fill="url(#castGold)"
          />
          <path
            d="M24 23C19 24 19 32 24 33M40 23C45 24 45 32 40 33"
            stroke="url(#softGold)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M26 48H38"
            stroke="url(#softGold)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="32" cy="14" r="2.2" fill="#FFF2C7" />
        </g>
      );
    case 'faith':
      return (
        <g>
          {/* Bronze Tripod Brazier & Sacred Flame */}
          <path
            d="M32 14C36 20 40 24 38 30C37 33 34 34 32 34C29 34 26 32 26 28C26 24 29 20 32 14Z"
            fill="url(#softGold)"
          />
          <path
            d="M22 35H42L39 40H25L22 35Z"
            fill="url(#castGold)"
          />
          <path
            d="M26 40L23 49M32 40V49M38 40L41 49"
            stroke="url(#castGold)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
    case 'workers':
      return (
        <g>
          {/* Mason Hammer & Calipers */}
          <path
            d="M21 24H37V30H21V24Z"
            fill="url(#castGold)"
          />
          <path
            d="M29 30V48"
            stroke="url(#castGold)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M41 18L35 44M41 18L47 44M37 34H45"
            stroke="url(#softGold)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );
    case 'joy':
      return (
        <g>
          {/* Classical Theater Comedy Mask & Laurel */}
          <path
            d="M21 20C21 17 43 17 43 20V31C43 40 37 46 32 46C27 46 21 40 21 31V20Z"
            fill="url(#castGold)"
          />
          <circle cx="27" cy="28" r="2.2" fill="#121419" />
          <circle cx="37" cy="28" r="2.2" fill="#121419" />
          <path
            d="M26 35C28 39 36 39 38 35"
            stroke="#121419"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      );
    case 'ZEUS':
      return (
        <g>
          {/* Olympian Thunderbolt */}
          <path
            d="M36 14L22 33H31L27 50L43 29H34L36 14Z"
            fill="url(#softGold)"
          />
        </g>
      );
    case 'POSEIDON':
      return (
        <g>
          {/* Trident of Atlantis */}
          <path
            d="M32 15V49M22 18V27C22 31 42 31 42 27V18"
            stroke="url(#castGold)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M22 16L19 21H25L22 16ZM32 13L29 18H35L32 13ZM42 16L39 21H45L42 16Z"
            fill="url(#softGold)"
          />
        </g>
      );
    case 'HADES':
      return (
        <g>
          {/* Sovereign Bident & Helm Crown */}
          <path
            d="M24 16V29C24 34 40 34 40 29V16M32 33V49"
            stroke="url(#castGold)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M24 14L21 20H27L24 14ZM40 14L37 20H43L40 14Z"
            fill="url(#softGold)"
          />
        </g>
      );
    case 'HERA':
      return (
        <g>
          {/* Royal Diadem Crown */}
          <path
            d="M18 40L21 22L28 30L32 18L36 30L43 22L46 40H18Z"
            fill="url(#castGold)"
          />
          <path
            d="M18 44H46"
            stroke="url(#softGold)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
    case 'DEMETER':
      return (
        <g>
          {/* Golden Wheat Sheaf */}
          <path
            d="M32 16V48M32 23L24 18M32 23L40 18M32 30L23 25M32 30L41 25M32 37L24 32M32 37L40 32"
            stroke="url(#softGold)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
      );
    case 'HESTIA':
      return (
        <g>
          {/* Sacred Hearth Flame & Altar */}
          <path
            d="M32 15C38 22 41 27 38 34C36 37 28 37 26 34C23 27 26 22 32 15Z"
            fill="url(#softGold)"
          />
          <path
            d="M20 40H44M23 45H41"
            stroke="url(#castGold)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );
  }
}
