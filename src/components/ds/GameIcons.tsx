import React from 'react';

export type GameResourceIconKind =
  | 'wood'
  | 'stone'
  | 'grain'
  | 'gold'
  | 'workers'
  | 'joy'
  | 'faith'
  | 'ambrosia'
  | 'relics';

type ResourceIconProps = {
  kind: GameResourceIconKind;
  size?: number;
  className?: string;
};

export function ResourceIcon({
  kind,
  size = 16,
  className = '',
}: ResourceIconProps) {
  switch (kind) {
    case 'wood':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Stacked cedar timber logs */}
          <path
            d="M3.5 14.5C3.5 12.84 4.84 11.5 6.5 11.5H13.5C15.16 11.5 16.5 12.84 16.5 14.5C16.5 16.16 15.16 17.5 13.5 17.5H6.5C4.84 17.5 3.5 16.16 3.5 14.5Z"
            fill="#8F6138"
            stroke="#C79460"
            strokeWidth="1.2"
          />
          <circle cx="6.5" cy="14.5" r="2.2" fill="#CFA172" />
          <path
            d="M6.5 8.5C6.5 6.84 7.84 5.5 9.5 5.5H14C15.66 5.5 17 6.84 17 8.5C17 10.16 15.66 11.5 14 11.5H9.5C7.84 11.5 6.5 10.16 6.5 8.5Z"
            fill="#7A502C"
            stroke="#BE8954"
            strokeWidth="1.2"
          />
          <circle cx="9.5" cy="8.5" r="2.1" fill="#CFA172" />
          <circle cx="9.5" cy="8.5" r="0.8" fill="#6F4523" />
          <circle cx="6.5" cy="14.5" r="0.8" fill="#6F4523" />
        </svg>
      );
    case 'stone':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Chiseled Pentelic marble block */}
          <path
            d="M10 2.5L17 6.3V13.7L10 17.5L3 13.7V6.3L10 2.5Z"
            fill="#8D98A8"
            stroke="#D6DCE5"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M10 2.5L17 6.3L10 10.1L3 6.3L10 2.5Z" fill="#DCE2EA" />
          <path d="M10 10.1V17.5L3 13.7V6.3L10 10.1Z" fill="#AEB8C6" />
          <path d="M10 10.1V17.5L17 13.7V6.3L10 10.1Z" fill="#778294" />
        </svg>
      );
    case 'grain':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Golden Aegean wheat sheaf */}
          <path
            d="M10 17.5V4"
            stroke="#D9B362"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M10 5.5C8.2 4.2 7.5 3.1 7.5 2C8.8 2.2 10 3.5 10 5.5ZM10 5.5C11.8 4.2 12.5 3.1 12.5 2C11.2 2.2 10 3.5 10 5.5Z"
            fill="#EED089"
          />
          <path
            d="M10 9C7.6 8.2 6.2 6.8 5.6 5.4C7.5 5.6 9.1 7 10 9ZM10 9C12.4 8.2 13.8 6.8 14.4 5.4C12.5 5.6 10.9 7 10 9Z"
            fill="#DFBD70"
          />
          <path
            d="M10 12.8C7.5 12 6.1 10.6 5.5 9.2C7.4 9.4 9 10.8 10 12.8ZM10 12.8C12.5 12 13.9 10.6 14.5 9.2C12.6 9.4 11 10.8 10 12.8Z"
            fill="#C9A252"
          />
        </svg>
      );
    case 'gold':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Minted Greek Drachma coin */}
          <circle cx="10" cy="10" r="7.5" fill="#B88E3F" stroke="#F0D794" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="5" stroke="#6F511A" strokeWidth="1" strokeDasharray="1.8 1.8" />
          <path
            d="M10 6.8L12 10L10 13.2L8 10L10 6.8Z"
            fill="#F3DFA7"
          />
        </svg>
      );
    case 'workers':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Mason mallet */}
          <rect x="4" y="4.5" width="12" height="4.5" rx="1" fill="#9AA5B6" stroke="#CBD4E0" strokeWidth="1.1" />
          <path d="M10 9V16.8" stroke="#CBD4E0" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'joy':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Classical laurel wreath */}
          <path
            d="M5.5 15.5C3.5 13 3.4 8.6 6.2 5.4M14.5 15.5C16.5 13 16.6 8.6 13.8 5.4"
            stroke="#8EB89D"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="10" cy="10" r="2.2" fill="#68997A" stroke="#9AC4A8" strokeWidth="1" />
          <path d="M7.5 16.2L10 14.8L12.5 16.2" stroke="#9AC4A8" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'faith':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Sacred brazier flame */}
          <path
            d="M10 2.5C12.2 5.5 13.6 7.4 13.1 10.2C12.7 12.1 11.4 13.2 10 13.2C8.6 13.2 7.3 12.1 6.9 10.2C6.4 7.4 7.8 5.5 10 2.5Z"
            fill="#8FB8D4"
          />
          <path d="M5.5 14H14.5L13.2 16.2H6.8L5.5 14Z" fill="#5E8EB0" />
          <path d="M8 16.2L7 18M12 16.2L13 18" stroke="#8FB8D4" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'ambrosia':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Sacred amphora */}
          <path
            d="M7.2 4H12.8L11.6 7C13.6 8.2 14.2 11.5 12.2 14.2L11.4 16H8.6L7.8 14.2C5.8 11.5 6.4 8.2 8.4 7L7.2 4Z"
            fill="#B392CB"
            stroke="#DFCCF0"
            strokeWidth="1"
          />
          <path d="M7.5 17H12.5" stroke="#DFCCF0" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'relics':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`.trim()}
        >
          {/* Antique bronze & amber relic shard (in-game only, distinct from Tyrian ambrosia) */}
          <path
            d="M10 2L16.2 7.4L13.5 17.2H6.5L3.8 7.4L10 2Z"
            fill="#A67438"
            stroke="#E3C888"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M10 4.6L13.6 8.2L11.8 14.8H8.2L6.4 8.2L10 4.6Z"
            fill="#DEB477"
          />
          <path
            d="M10 4.6V14.8"
            stroke="#7A5024"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export type GameNavIconKind =
  | 'polis'
  | 'build'
  | 'research'
  | 'military'
  | 'map'
  | 'market'
  | 'alliance'
  | 'forum';

export function NavIcon({
  kind,
  className = 'w-[18px] h-[18px]',
}: {
  kind: GameNavIconKind;
  className?: string;
}) {
  switch (kind) {
    case 'polis':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M3 8.2L10 3.5L17 8.2H3Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M5.5 8.5V15.5M10 8.5V15.5M14.5 8.5V15.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M3 16.5H17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'build':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          <path d="M6.5 4.2H13.5M7.5 6.2V14.5M12.5 6.2V14.5M5.5 16.2H14.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M5 4.2C5 3.4 5.7 3 6.5 3H13.5C14.3 3 15 3.4 15 4.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M7.5 10.2H12.5" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.6" />
        </svg>
      );
    case 'research':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Classical owl-star / academy flame scroll */}
          <path d="M10 2.6L11.6 6.4L15.6 7L12.6 9.8L13.3 13.8L10 11.9L6.7 13.8L7.4 9.8L4.4 7L8.4 6.4L10 2.6Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M4.5 16.4H15.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'market':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Classical balance scales */}
          <path d="M10 3.2V16.2M6.2 16.2H13.8M4 6.6H16" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <path d="M4 6.6L2.2 11H5.8L4 6.6Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M16 6.6L14.2 11H17.8L16 6.6Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'military':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Corinthian helmet silhouette */}
          <path
            d="M10 3C6.8 3 4.5 5.6 4.5 9V14.5L7.6 16.5V11.2H12.4V16.5L15.5 14.5V9C15.5 5.6 13.2 3 10 3Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M10 3V7.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'map':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Astrolabe compass rose */}
          <circle cx="10" cy="10" r="6.8" stroke="currentColor" strokeWidth="1.35" />
          <path d="M10 5.2L11.6 10L10 14.8L8.4 10L10 5.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M10 1.8V3.2M10 16.8V18.2M1.8 10H3.2M16.8 10H18.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'alliance':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Hoplite round shield with lambda chevron */}
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M7 13L10 6.8L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'forum':
      return (
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
          {/* Classical scroll */}
          <path d="M5 4.5H14.5C15.6 4.5 16.5 5.4 16.5 6.5V13.5C16.5 14.6 15.6 15.5 14.5 15.5H5C3.9 15.5 3 14.6 3 13.5V6.5C3 5.4 3.9 4.5 5 4.5Z" stroke="currentColor" strokeWidth="1.35" />
          <path d="M6.5 8.2H13M6.5 11.5H11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
  }
}
