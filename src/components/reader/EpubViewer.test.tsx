// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import JSZip from 'jszip';
import { afterEach, expect, test, vi } from 'vitest';
import EpubViewer from './EpubViewer';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

test('opens EPUB chapters and navigates without executing book content', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>');
  zip.file('a.xhtml', '<html><body><h1>First</h1><p>Hello</p></body></html>');
  zip.file('b.xhtml', '<html><body><h1>Second</h1><p>World<img src="image.png" alt="Illustration"/></p><script>bad()</script></body></html>');
  zip.file('image.png', new Uint8Array([137,80,78,71,13,10,26,10,1]));
  render(<EpubViewer data={await zip.generateAsync({ type: 'arraybuffer' })} initialPosition={null} targetPosition={null} onLocation={vi.fn()} />);
  expect(await screen.findByText('Hello')).toBeTruthy();
  fireEvent.click(screen.getByText('Next chapter'));
  expect(await screen.findByText('World')).toBeTruthy();
  expect(screen.queryByText('bad()')).toBeNull();
  expect(screen.getByRole('img', { name: 'Illustration' })).toBeTruthy();
});

test('displays safe EPUB styles and inline SVG without activating content', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html xmlns:svg="http://www.w3.org/2000/svg"><head><style>p { color: #123456; text-align: center; position: fixed; }</style></head><body><p>Styled text</p><svg:svg viewBox="0 0 5 5"><svg:circle cx="2" cy="2" r="1"/></svg:svg></body></html>');
  render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition={null} targetPosition={null} onLocation={vi.fn()} />);
  const text = await screen.findByText('Styled text');
  expect(text.closest('p')?.style.color).toBe('rgb(18, 52, 86)');
  expect(text.closest('p')?.style.textAlign).toBe('center');
  expect(text.closest('p')?.style.position).toBe('');
  expect(document.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
});

test('font-size control scales text with absolute EPUB sizes', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p style="font-size: 18px">Scalable text</p></body></html>');
  render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition={null} targetPosition={null} onLocation={vi.fn()} />);
  const text = await screen.findByText('Scalable text');
  fireEvent.change(screen.getByLabelText('Text size'), { target: { value: '27' } });
  expect(text.closest('p')?.style.fontSize).toBe('27px');
});

test('preserves image order inside a paragraph', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>Before<img src="image.png" alt="Between"/>After</p></body></html>');
  zip.file('image.png', new Uint8Array([137,80,78,71,13,10,26,10,1]));
  const { container } = render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition={null} targetPosition={null} onLocation={vi.fn()} />);
  await screen.findByRole('img', { name: 'Between' });
  const paragraph = container.querySelector('p[id^="epub-"]')!;
  expect(Array.from(paragraph.childNodes).map(node => node.nodeName === 'IMG' ? 'IMAGE' : node.textContent)).toEqual(['Before', 'IMAGE', 'After']);
});

test('works when localStorage is unavailable and navigates to the rendered next chapter', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>One</p></body></html>');
  zip.file('b.xhtml', '<html><body><p>Two</p></body></html>');
  render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition={null} targetPosition={null} onLocation={vi.fn()} />);
  await screen.findByText('One');
  fireEvent.change(screen.getByLabelText('Text size'), { target: { value: '24' } });
  fireEvent.click(screen.getByText('Next chapter'));
  expect(await screen.findByText('Two')).toBeTruthy();
  expect(scroll).toHaveBeenCalled();
  vi.restoreAllMocks();
});

test('tracks the upper visible EPUB paragraph rather than the last observer callback', async () => {
  const callbacks: IntersectionObserverCallback[] = [];
  vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { callbacks.push(cb); } observe() {} disconnect() {} });
  Element.prototype.scrollIntoView = vi.fn();
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>First paragraph</p><p>Second paragraph</p></body></html>');
  const onLocation = vi.fn();
  render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition={null} targetPosition={null} onLocation={onLocation} />);
  const first = (await screen.findByText('First paragraph')).closest('p')!;
  const second = screen.getByText('Second paragraph').closest('p')!;
  vi.spyOn(first, 'getBoundingClientRect').mockReturnValue({ top: -100, bottom: 300 } as DOMRect);
  vi.spyOn(second, 'getBoundingClientRect').mockReturnValue({ top: 300, bottom: 600 } as DOMRect);
  await new Promise(resolve => requestAnimationFrame(resolve));
  fireEvent.scroll(window);
  await waitFor(() => expect(onLocation).toHaveBeenCalledWith('epub:0:0', expect.any(Number)));
});


test('cancels a pending restore when the reader chooses the next chapter', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="book.opf"/></container>');
  zip.file('book.opf', '<package><manifest><item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>');
  zip.file('a.xhtml', '<html><body><p>First pending</p></body></html>');
  zip.file('b.xhtml', '<html><body><p>Second chosen</p></body></html>');
  render(<EpubViewer data={await zip.generateAsync({type:'arraybuffer'})} initialPosition="epub:0:0" targetPosition={null} onLocation={vi.fn()} />);
  await screen.findByText('First pending');
  expect(frames.size).toBeGreaterThan(0);
  fireEvent.click(screen.getByText('Next chapter'));
  expect(screen.getByText('Second chosen')).toBeTruthy();
  const calls = scroll.mock.calls.length;
  for (const callback of frames.values()) callback(0);
  expect(scroll).toHaveBeenCalledTimes(calls);
  expect(screen.getByText('Second chosen')).toBeTruthy();
});
