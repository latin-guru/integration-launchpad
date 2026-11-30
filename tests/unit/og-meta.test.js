import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const card = readFileSync(join(root, 'scripts/og-card.html'), 'utf8');
const png = readFileSync(join(root, 'public/og-image.png'));

const IMAGE = 'https://latin-guru.github.io/integration-launchpad/og-image.png';
const PAGE = 'https://latin-guru.github.io/integration-launchpad/';

/** @param {string} source @param {string} key */
function metaContent(source, key) {
  const tags = source.match(/<meta\b[^>]*>/g) ?? [];
  const tag = tags.find((item) => new RegExp(`(?:property|name)="${key}"`).test(item));
  const content = tag?.match(/content="([^"]*)"/);
  return content ? content[1] : '';
}

describe('Open Graph preview', () => {
  it('uses absolute LinkedIn and Twitter tags', () => {
    expect(metaContent(html, 'og:title')).toBe('Integration Launchpad');
    expect(metaContent(html, 'og:description')).toContain('Bayline Loop');
    expect(metaContent(html, 'og:description')).toContain('Juniper &amp; Moss');
    expect(metaContent(html, 'og:image')).toBe(IMAGE);
    expect(metaContent(html, 'og:image:width')).toBe('1200');
    expect(metaContent(html, 'og:image:height')).toBe('627');
    expect(metaContent(html, 'og:image:alt')).toContain('Bayline Loop');
    expect(metaContent(html, 'og:image:alt')).toContain('Juniper &amp; Moss');
    expect(metaContent(html, 'og:url')).toBe(PAGE);
    expect(metaContent(html, 'og:type')).toBe('website');
    expect(metaContent(html, 'twitter:card')).toBe('summary_large_image');
    expect(metaContent(html, 'twitter:image')).toBe(IMAGE);
  });

  it('keeps the repo company names and a 1200×627 card under 300 KB', () => {
    for (const source of [html, card]) {
      expect(source).toContain('Bayline Loop');
      expect(source).toContain('Juniper &amp; Moss');
      expect(source).not.toContain('Juniper and Moss');
      expect(source.toLowerCase()).not.toContain('insurance');
    }
    expect(png.toString('ascii', 12, 16)).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(627);
    expect(png.length).toBeLessThan(300 * 1024);
  });
});
