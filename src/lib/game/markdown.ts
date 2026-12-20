export const MAX_MARKDOWN_LENGTH = 10_000;

export type MarkdownInlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'report_embed'; reportId: string; raw: string }
  | { type: 'espionage_embed'; reportId: string; raw: string }
  | { type: 'coord_embed'; coord: string; raw: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; tokens: MarkdownInlineToken[] }
  | { type: 'paragraph'; tokens: MarkdownInlineToken[] }
  | { type: 'blockquote'; tokens: MarkdownInlineToken[] }
  | { type: 'list'; ordered: boolean; items: MarkdownInlineToken[][] }
  | { type: 'hr' };

const ALLOWED_URL_SCHEMES = ['https://', 'http://'];

function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    // Reject protocol-relative URLs like //evil.com
    return !trimmed.startsWith('//');
  }
  const lower = trimmed.toLowerCase();
  return ALLOWED_URL_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

function stripControlChars(input: string): string {
  // Keep \t (0x09), \n (0x0A), \r (0x0D)
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

/**
 * Strict XSS-safe Markdown sanitizer.
 * - Removes raw HTML tags, HTML comments, dangerous element bodies (<script>, <style>, <iframe>, <object>, <embed>).
 * - Removes inline event handler attributes (on*=...).
 * - Strips unsafe link/image URL schemes (javascript:, vbscript:, data:, file:, etc.).
 * - Preserves headings, bold/italic, lists, blockquotes, safe https/http/relative links,
 *   and Delos structured embed tokens [[report:...]], [[espionage:...]], [[coord:...]].
 */
export function sanitizeMarkdown(raw: string): string {
  if (typeof raw !== 'string') return '';

  let text = stripControlChars(raw).replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Remove HTML comments completely
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  // Remove dangerous elements WITH their inner content (loop handles nested/malformed attempts)
  const dangerousBlockTags = [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'svg',
    'math',
    'noscript',
    'template',
  ];
  for (const tag of dangerousBlockTags) {
    const pairedRe = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, 'gi');
    let prev = '';
    while (text !== prev) {
      prev = text;
      text = text.replace(pairedRe, '');
    }
    const selfClosingRe = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, 'gi');
    text = text.replace(selfClosingRe, '');
  }

  // Strip any remaining raw HTML tags while preserving plain text inside harmless tags
  // Also catches attribute-based payloads like <img src=x onerror=alert(1)>
  text = text.replace(/<\/?[a-zA-Z!][^>]*>/g, '');
  // Strip dangling angle-bracket tag fragments like "<script" without closing ">"
  text = text.replace(/<\s*\/?\s*(?:script|iframe|object|embed|style|svg|img|a)\b/gi, '');

  // Sanitize markdown images: drop unsafe URLs, keep safe https/http URLs as plain links or alt text
  text = text.replace(/!\[([^\]]*)\]\(([^)]*)\)/g, (_match, alt: string, url: string) => {
    const cleanAlt = String(alt).trim();
    const cleanUrl = String(url).trim().split(/\s+/)[0] ?? '';
    if (isSafeUrl(cleanUrl)) {
      return cleanAlt ? `[${cleanAlt}](${cleanUrl})` : cleanUrl;
    }
    return cleanAlt;
  });

  // Sanitize markdown links: keep safe https/http/relative links, neutralize dangerous schemes
  text = text.replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_match, label: string, url: string) => {
    const cleanLabel = String(label).trim();
    const rawTarget = String(url).trim().split(/\s+/)[0] ?? '';
    if (isSafeUrl(rawTarget)) {
      return `[${cleanLabel || rawTarget}](${rawTarget})`;
    }
    return cleanLabel;
  });

  // Neutralize stray bare javascript:/vbscript:/data: pseudo-URLs and inline event handler patterns
  text = text.replace(/\b(?:javascript|vbscript|data)\s*:/gi, '');
  text = text.replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Normalize excessive blank lines
  text = text.replace(/\n{4,}/g, '\n\n\n').trim();

  if (text.length > MAX_MARKDOWN_LENGTH) {
    text = text.slice(0, MAX_MARKDOWN_LENGTH);
  }

  return text;
}

const INLINE_TOKEN_RE =
  /(\[\[report:([a-zA-Z0-9_-]{1,80})\]\]|\[\[espionage:([a-zA-Z0-9_-]{1,80})\]\]|\[\[coord:([1-6]:\d{2,3}:-?\d+,-?\d+|[1-6]:\d{2,3}:\(-?\d+,-?\d+\))\]\]|\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/(?!\/)[^\s)]*)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*\n]+)\*)/g;

/**
 * Parses a single line of already-sanitized Markdown into structured inline tokens.
 * Never produces raw HTML.
 */
export function parseInlineTokens(line: string): MarkdownInlineToken[] {
  const tokens: MarkdownInlineToken[] = [];
  let lastIndex = 0;

  INLINE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: line.slice(lastIndex, match.index) });
    }

    const full = match[0];
    if (match[2]) {
      tokens.push({ type: 'report_embed', reportId: match[2], raw: full });
    } else if (match[3]) {
      tokens.push({ type: 'espionage_embed', reportId: match[3], raw: full });
    } else if (match[4]) {
      tokens.push({ type: 'coord_embed', coord: match[4], raw: full });
    } else if (match[5] && match[6] && isSafeUrl(match[6])) {
      tokens.push({ type: 'link', label: match[5], href: match[6] });
    } else if (match[7]) {
      tokens.push({ type: 'bold', value: match[7] });
    } else if (match[8]) {
      tokens.push({ type: 'code', value: match[8] });
    } else if (match[9]) {
      tokens.push({ type: 'italic', value: match[9] });
    } else {
      tokens.push({ type: 'text', value: full });
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'text', value: line.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Converts Markdown into a safe structured block AST.
 * Always sanitizes first so callers can render safely without dangerouslySetInnerHTML.
 */
export function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const safe = sanitizeMarkdown(raw);
  if (!safe) return [];

  const lines = safe.split('\n');
  const blocks: MarkdownBlock[] = [];
  let currentList: { ordered: boolean; items: MarkdownInlineToken[][] } | null = null;
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({
        type: 'paragraph',
        tokens: parseInlineTokens(paragraphLines.join(' ')),
      });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (currentList) {
      blocks.push({
        type: 'list',
        ordered: currentList.ordered,
        items: currentList.items,
      });
      currentList = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'hr' });
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        type: 'heading',
        level,
        tokens: parseInlineTokens(headingMatch[2]),
      });
      continue;
    }

    const quoteMatch = /^>\s?(.*)$/.exec(line);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'blockquote',
        tokens: parseInlineTokens(quoteMatch[1]),
      });
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(line);
    if (ulMatch) {
      flushParagraph();
      if (!currentList || currentList.ordered) {
        flushList();
        currentList = { ordered: false, items: [] };
      }
      currentList.items.push(parseInlineTokens(ulMatch[1]));
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(line);
    if (olMatch) {
      flushParagraph();
      if (!currentList || !currentList.ordered) {
        flushList();
        currentList = { ordered: true, items: [] };
      }
      currentList.items.push(parseInlineTokens(olMatch[1]));
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();

  return blocks;
}

export function extractDelosEmbeds(raw: string): {
  reports: string[];
  espionage: string[];
  coords: string[];
} {
  const safe = sanitizeMarkdown(raw);
  const reports: string[] = [];
  const espionage: string[] = [];
  const coords: string[] = [];

  for (const block of parseMarkdownBlocks(safe)) {
    const tokenLists =
      block.type === 'list'
        ? block.items
        : block.type === 'hr'
          ? []
          : [block.tokens];
    for (const tokens of tokenLists) {
      for (const token of tokens) {
        if (token.type === 'report_embed' && !reports.includes(token.reportId)) {
          reports.push(token.reportId);
        } else if (
          token.type === 'espionage_embed' &&
          !espionage.includes(token.reportId)
        ) {
          espionage.push(token.reportId);
        } else if (token.type === 'coord_embed' && !coords.includes(token.coord)) {
          coords.push(token.coord);
        }
      }
    }
  }

  return { reports, espionage, coords };
}
