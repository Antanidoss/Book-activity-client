// @vitest-environment jsdom
import { expect, test } from 'vitest';
import JSZip from 'jszip';
import { fb2ToEpub } from './fb2';

test('keeps 10,000 short sections in reading order', async () => {
  const sections = Array.from(
    { length: 10000 },
    (_, i) => `<section><p>Section ${i}</p></section>`,
  );
  const source = new TextEncoder().encode(
    `<FictionBook><body>${sections.join('')}</body></FictionBook>`,
  );
  const zip = await JSZip.loadAsync(await fb2ToEpub(source.buffer));
  const chapters = zip.file(/^c\d+\.xhtml$/);
  expect(chapters.length).toBeLessThan(10000);
  const text = (await Promise.all(chapters.map((chapter) => chapter.async('string')))).join('');
  expect([...text.matchAll(/Section (\d+)/g)].map((match) => Number(match[1]))).toEqual(
    sections.map((_, i) => i),
  );
}, 30000);

test('keeps a section exceeding the 10 MiB EPUB text entry limit', async () => {
  const body = 'x'.repeat(10 * 1024 * 1024 + 1);
  const source = new TextEncoder().encode(
    `<FictionBook><body><section><p>${body}</p></section></body></FictionBook>`,
  );
  const zip = await JSZip.loadAsync(await fb2ToEpub(source.buffer));
  expect((await zip.file('c0.xhtml')!.async('string')).includes(body)).toBe(true);
}, 30000);
