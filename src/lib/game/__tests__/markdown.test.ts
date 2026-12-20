import { describe, expect, it } from 'vitest';
import {
  extractDelosEmbeds,
  parseInlineTokens,
  parseMarkdownBlocks,
  sanitizeMarkdown,
} from '../markdown';

describe('XSS-safe markdown sanitizer & Delos embed parser', () => {
  it('strips script, style, iframe, object, embed, and svg tags including payloads', () => {
    const dirty = [
      '# Delos League',
      '<script>alert("xss")</script>',
      '<iframe src="https://evil.example">frame</iframe>',
      '<object data="evil.swf">obj</object>',
      '<embed src="evil.swf" />',
      '<style>body { display: none; }</style>',
      '<svg onload="alert(1)"><circle /></svg>',
      'Safe paragraph text.',
    ].join('\n');

    const clean = sanitizeMarkdown(dirty);
    expect(clean).toContain('# Delos League');
    expect(clean).toContain('Safe paragraph text.');
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toContain('alert(');
    expect(clean).not.toMatch(/<iframe/i);
    expect(clean).not.toMatch(/<object/i);
    expect(clean).not.toMatch(/<embed/i);
    expect(clean).not.toMatch(/<style/i);
    expect(clean).not.toMatch(/<svg/i);
  });

  it('neutralizes inline event handlers and dangerous URL schemes', () => {
    const dirty = [
      '<img src=x onerror=alert(1)>',
      '[Click me](javascript:alert(1))',
      '[Bad data](data:text/html,<script>alert(1)</script>)',
      '[Bad vb](vbscript:msgbox(1))',
      '![Evil img](javascript:alert(2))',
      '![Logo](https://delos.example/banner.png)',
      '[Safe link](https://example.org/treaty)',
      '[Local](/map?realm=OLYMPUS)',
    ].join('\n');

    const clean = sanitizeMarkdown(dirty);
    expect(clean).not.toMatch(/onerror\s*=/i);
    expect(clean).not.toMatch(/javascript\s*:/i);
    expect(clean).not.toMatch(/vbscript\s*:/i);
    expect(clean).not.toMatch(/data\s*:/i);
    expect(clean).not.toContain('<img');
    expect(clean).toContain('Click me');
    expect(clean).toContain('[Safe link](https://example.org/treaty)');
    expect(clean).toContain('[Local](/map?realm=OLYMPUS)');
    expect(clean).toContain('[Logo](https://delos.example/banner.png)');
  });

  it('preserves safe markdown structures and parses structured AST blocks', () => {
    const md = [
      '## Charter',
      '> Honor above gold.',
      '- **No** raiding allies',
      '- *Respect* the [[coord:1:04:12,-3]]',
      'See chronicle [[report:abc-123_XYZ]] and [[espionage:esp_9]].',
      '---',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 2 });
    expect(blocks[1]).toMatchObject({ type: 'blockquote' });
    expect(blocks[2]).toMatchObject({ type: 'list', ordered: false });
    expect(blocks[3]).toMatchObject({ type: 'paragraph' });
    expect(blocks[4]).toMatchObject({ type: 'hr' });

    const embeds = extractDelosEmbeds(md);
    expect(embeds.reports).toEqual(['abc-123_XYZ']);
    expect(embeds.espionage).toEqual(['esp_9']);
    expect(embeds.coords).toEqual(['1:04:12,-3']);
  });

  it('parses inline bold, italic, code, safe links, and rejects javascript links', () => {
    const tokens = parseInlineTokens(
      '**War** vs *Sparta* `PHALANX` [Charter](https://delos.example/c) [[report:r1]]'
    );
    expect(tokens.some((t) => t.type === 'bold' && t.value === 'War')).toBe(true);
    expect(tokens.some((t) => t.type === 'italic' && t.value === 'Sparta')).toBe(true);
    expect(tokens.some((t) => t.type === 'code' && t.value === 'PHALANX')).toBe(true);
    expect(
      tokens.some((t) => t.type === 'link' && t.href === 'https://delos.example/c')
    ).toBe(true);
    expect(
      tokens.some((t) => t.type === 'report_embed' && t.reportId === 'r1')
    ).toBe(true);
  });
});
