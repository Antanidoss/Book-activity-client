import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { expect, it } from 'vitest';

it('exposes a Russian search description and the public catalog sitemap', () => {
  const html = readFileSync('index.html', 'utf8');
  const robots = readFileSync('public/robots.txt', 'utf8');
  const sitemap = readFileSync('public/sitemap.xml', 'utf8');
  const document = new DOMParser().parseFromString(sitemap, 'application/xml');
  const urls = Array.from(document.getElementsByTagName('loc'), (element) => element.textContent);

  expect(html).toMatch(/<html lang="ru">/);
  expect(html).toMatch(/<title>Book Activity — книги, чтение и отзывы<\/title>/);
  expect(html).toContain('name="description"');
  expect(html).toContain('сообщество любителей книг');
  expect(robots).toContain('Sitemap: https://book-activity-client.onrender.com/sitemap.xml');
  expect(urls).toEqual(['https://book-activity-client.onrender.com/books']);
});
