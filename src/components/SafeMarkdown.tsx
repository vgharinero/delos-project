'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Eye, MapPin, Swords } from 'lucide-react';
import {
  parseMarkdownBlocks,
  type MarkdownInlineToken,
} from '@/lib/game/markdown';

export type SafeMarkdownProps = {
  markdown: string;
  className?: string;
  onReportClick?: (reportId: string) => void;
  onEspionageClick?: (reportId: string) => void;
  onCoordClick?: (coord: string) => void;
};

function normalizeCoordQuery(rawCoord: string): string {
  // Accept both 1:04:12,-3 and 1:04:(12,-3)
  return rawCoord.trim();
}

export function SafeMarkdown({
  markdown,
  className = '',
  onReportClick,
  onEspionageClick,
  onCoordClick,
}: SafeMarkdownProps) {
  const tMd = useTranslations('markdown');
  const blocks = parseMarkdownBlocks(markdown);

  if (blocks.length === 0) {
    return null;
  }

  const renderInline = (tokens: MarkdownInlineToken[], keyPrefix: string) =>
    tokens.map((token, idx) => {
      const key = `${keyPrefix}-${idx}`;
      switch (token.type) {
        case 'text':
          return <React.Fragment key={key}>{token.value}</React.Fragment>;
        case 'bold':
          return (
            <strong key={key} className="font-semibold text-[var(--ds-ink)]">
              {token.value}
            </strong>
          );
        case 'italic':
          return (
            <em key={key} className="italic text-[var(--ds-ink-muted)]">
              {token.value}
            </em>
          );
        case 'code':
          return (
            <span
              key={key}
              className="ds-num px-1.5 py-0.5 rounded-[2px] border border-[var(--ds-border-hairline)] bg-[var(--ds-recessed)] text-[0.9em] text-[var(--ds-gold-bright)]"
            >
              {token.value}
            </span>
          );
        case 'link': {
          const isInternal = token.href.startsWith('/');
          if (isInternal) {
            return (
              <Link
                key={key}
                href={token.href}
                className="text-[var(--ds-gold-bright)] underline decoration-[var(--ds-gold)]/50 underline-offset-2 hover:text-[var(--ds-ink)] transition-colors"
              >
                {token.label}
              </Link>
            );
          }
          return (
            <a
              key={key}
              href={token.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--ds-gold-bright)] underline decoration-[var(--ds-gold)]/50 underline-offset-2 hover:text-[var(--ds-ink)] transition-colors"
            >
              {token.label}
            </a>
          );
        }
        case 'report_embed': {
          const label = tMd('reportEmbed', { id: token.reportId });
          if (onReportClick) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onReportClick(token.reportId)}
                className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-terracotta)]/50 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs font-semibold hover:bg-[var(--ds-terracotta)]/20 transition-colors cursor-pointer align-baseline"
              >
                <Swords className="w-3 h-3 shrink-0" />
                <span>{label}</span>
              </button>
            );
          }
          return (
            <Link
              key={key}
              href={`/game/military?report=${encodeURIComponent(token.reportId)}`}
              className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-terracotta)]/50 bg-[var(--ds-terracotta)]/12 text-[var(--ds-terracotta-soft)] text-xs font-semibold hover:bg-[var(--ds-terracotta)]/20 transition-colors align-baseline"
            >
              <Swords className="w-3 h-3 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        }
        case 'espionage_embed': {
          const label = tMd('espionageEmbed', { id: token.reportId });
          if (onEspionageClick) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onEspionageClick(token.reportId)}
                className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-lapis)]/50 bg-[var(--ds-lapis)]/12 text-[var(--ds-lapis-soft)] text-xs font-semibold hover:bg-[var(--ds-lapis)]/20 transition-colors cursor-pointer align-baseline"
              >
                <Eye className="w-3 h-3 shrink-0" />
                <span>{label}</span>
              </button>
            );
          }
          return (
            <Link
              key={key}
              href={`/game/military?espionage=${encodeURIComponent(token.reportId)}`}
              className="inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-lapis)]/50 bg-[var(--ds-lapis)]/12 text-[var(--ds-lapis-soft)] text-xs font-semibold hover:bg-[var(--ds-lapis)]/20 transition-colors align-baseline"
            >
              <Eye className="w-3 h-3 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        }
        case 'coord_embed': {
          const normalized = normalizeCoordQuery(token.coord);
          const label = tMd('coordEmbed', { coord: token.coord });
          if (onCoordClick) {
            return (
              <button
                key={key}
                type="button"
                onClick={() => onCoordClick(normalized)}
                className="ds-num inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-gold)]/45 bg-[var(--ds-gold)]/12 text-[var(--ds-gold-bright)] text-xs font-semibold hover:bg-[var(--ds-gold)]/22 transition-colors cursor-pointer align-baseline"
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span>{label}</span>
              </button>
            );
          }
          return (
            <Link
              key={key}
              href={`/game/map?coord=${encodeURIComponent(normalized)}`}
              className="ds-num inline-flex items-center gap-1 mx-0.5 px-2 py-0.5 rounded-[2px] border border-[var(--ds-gold)]/45 bg-[var(--ds-gold)]/12 text-[var(--ds-gold-bright)] text-xs font-semibold hover:bg-[var(--ds-gold)]/22 transition-colors align-baseline"
            >
              <MapPin className="w-3 h-3 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        }
      }
    });

  return (
    <div
      className={`ds-body text-sm text-[var(--ds-ink-muted)] leading-relaxed space-y-3 break-words ${className}`.trim()}
    >
      {blocks.map((block, bIdx) => {
        const key = `md-b-${bIdx}`;
        switch (block.type) {
          case 'heading': {
            const content = renderInline(block.tokens, key);
            if (block.level === 1) {
              return (
                <h1
                  key={key}
                  className="ds-title text-2xl sm:text-3xl text-[var(--ds-gold-bright)] leading-tight pt-1"
                >
                  {content}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={key}
                  className="ds-title text-xl sm:text-2xl text-[var(--ds-ink)] leading-snug pt-1 border-b border-[var(--ds-border-hairline)] pb-1"
                >
                  {content}
                </h2>
              );
            }
            if (block.level === 3) {
              return (
                <h3
                  key={key}
                  className="ds-title text-lg text-[var(--ds-gold-bright)] leading-snug pt-0.5"
                >
                  {content}
                </h3>
              );
            }
            return (
              <h4
                key={key}
                className="ds-eyebrow text-[var(--ds-gold)] pt-0.5"
              >
                {content}
              </h4>
            );
          }
          case 'paragraph':
            return (
              <p key={key} className="leading-relaxed">
                {renderInline(block.tokens, key)}
              </p>
            );
          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="pl-3.5 py-1.5 border-l-2 border-[var(--ds-gold)] bg-[var(--ds-recessed)]/70 text-[var(--ds-ink-muted)] italic rounded-r-[2px]"
              >
                {renderInline(block.tokens, key)}
              </blockquote>
            );
          case 'list': {
            if (block.ordered) {
              return (
                <ol
                  key={key}
                  className="list-decimal list-inside space-y-1 pl-1"
                >
                  {block.items.map((itemTokens, iIdx) => (
                    <li key={`${key}-i-${iIdx}`}>
                      {renderInline(itemTokens, `${key}-i-${iIdx}`)}
                    </li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={key} className="list-disc list-inside space-y-1 pl-1">
                {block.items.map((itemTokens, iIdx) => (
                  <li key={`${key}-i-${iIdx}`}>
                    {renderInline(itemTokens, `${key}-i-${iIdx}`)}
                  </li>
                ))}
              </ul>
            );
          }
          case 'hr':
            return (
              <hr
                key={key}
                className="border-0 border-t border-[var(--ds-border-hairline)] my-2"
              />
            );
        }
      })}
    </div>
  );
}
