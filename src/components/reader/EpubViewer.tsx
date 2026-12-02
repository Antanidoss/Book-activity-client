import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readEpub, type EpubChapter, type EpubImage, type EpubRun, type EpubStyle } from './epub';

function readSetting(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function writeSetting(key: string, value: string): void { try { localStorage.setItem(key, value); } catch { /* Settings remain usable for this session. */ } }

function scaledStyle(style: EpubStyle, font: number): React.CSSProperties {
  const match = /^(\d+(?:\.\d+)?)(px|pt)$/.exec(style.fontSize ?? '');
  return { ...style, ...(match ? { fontSize: Number(match[1]) * font / 18 + match[2] } : {}) } as React.CSSProperties;
}
function Paragraph({ text, style, font, runs, images, chapter, index, onVisible }: { text: string; style: EpubStyle; font: number; runs: EpubRun[]; images: EpubImage[]; chapter: number; index: number; onVisible: (chapter: number, paragraph: number) => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) onVisible(chapter, index); }, { threshold: 0 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [chapter, index, onVisible]);
  const imagesAt = (run: number) => images.filter(image => image.run === run).map((image, i) =>
    <img key={'image-' + run + '-' + i} src={image.src} alt={image.alt} style={{ maxWidth: '100%', height: 'auto', verticalAlign: 'middle' }} />);
  return <p id={'epub-' + chapter + '-' + index} ref={ref} style={scaledStyle(style, font)}>{runs.length ? runs.map((run, i) => {
    const overrides = scaledStyle(Object.fromEntries(Object.entries(run.style ?? {}).filter(([key, value]) => style[key] !== value)), font);
    const content = run.bold ? <strong style={overrides}>{run.italic ? <em>{run.text}</em> : run.text}</strong> : run.italic ? <em style={overrides}>{run.text}</em> : <span style={overrides}>{run.text}</span>;
    return <React.Fragment key={i}>{imagesAt(i)}{content}</React.Fragment>;
  }) : text}{imagesAt(runs.length)}</p>;
}
function parsePosition(value: string | null | undefined): [number, number] {
  const match = /^epub:(\d+):(\d+)$/.exec(value ?? '');
  return match ? [Number(match[1]), Number(match[2])] : [0, 0];
}
export default function EpubViewer({ data, initialPosition, targetPosition, onLocation }: { data: ArrayBuffer; initialPosition: string | null; targetPosition: { position: string } | null; onLocation: (position: string, fraction: number) => void }) {
  const [chapters, setChapters] = useState<EpubChapter[]>();
  const [error, setError] = useState(false);
  const [chapter, setChapter] = useState(() => parsePosition(initialPosition)[0]);
  const [scroll, setScroll] = useState(() => readSetting('reader-scroll') === 'true');
  const [font, setFont] = useState(() => { const value = Number(readSetting('reader-font-size')); return value >= 14 && value <= 30 ? value : 18; });
  const initial = useRef(initialPosition);
  const current = useRef(initialPosition);
  const ready = useRef(false);
  const lastTarget = useRef<{ position: string } | null>(null);
  const restoreFrame = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  useEffect(() => { let live = true; readEpub(data).then(result => { if (live) { setChapters(result); setChapter(Math.min(parsePosition(initial.current)[0], result.length - 1)); } }).catch(() => { if (live) setError(true); }); return () => { live = false; }; }, [data]);
  useLayoutEffect(() => {
    if (!chapters) return;
    ready.current = false;
    if (targetPosition && targetPosition !== lastTarget.current) { current.current = targetPosition.position; lastTarget.current = targetPosition; }
    const [c, p] = parsePosition(current.current);
    const nextChapter = Math.min(c, chapters.length - 1);
    setChapter(nextChapter);
    const id = requestAnimationFrame(() => { restoreFrame.current = null; document.getElementById(`epub-${nextChapter}-${p}`)?.scrollIntoView(); ready.current = true; });
    restoreFrame.current = id;
    return () => { cancelAnimationFrame(id); if (restoreFrame.current === id) restoreFrame.current = null; };
  }, [chapters, targetPosition, scroll]);
  const lengths = useMemo(() => {
    let total = 0;
    const positions = (chapters ?? []).map(item => item.paragraphs.map(part => { total += Math.max(1, part.length); return total; }));
    return { positions, total };
  }, [chapters]);
  const reader = useRef<HTMLElement>(null);
  const chapterNavigation = useRef<number | null>(null);
  useEffect(() => {
    if (chapterNavigation.current !== chapter) return;
    chapterNavigation.current = null;
    document.getElementById('epub-' + chapter + '-0')?.scrollIntoView();
  }, [chapter]);
  const goChapter = (next: number) => {
    if (restoreFrame.current !== null) { cancelAnimationFrame(restoreFrame.current); restoreFrame.current = null; }
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; }
    ready.current = true;
    current.current = 'epub:' + next + ':0';
    chapterNavigation.current = next;
    if (next === chapter) { chapterNavigation.current = null; document.getElementById('epub-' + next + '-0')?.scrollIntoView(); }
    else setChapter(next);
  };
  const visible = useCallback((c: number, p: number) => {
    if (!chapters || !ready.current) return;
    const paragraphs = Array.from(reader.current?.querySelectorAll<HTMLElement>('[id^="epub-"]') ?? []);
    const candidates = paragraphs.map(element => ({ element, rect: element.getBoundingClientRect() })).filter(({ rect }) => rect.bottom > 0 && rect.top < window.innerHeight);
    const top = candidates.filter(({ rect }) => rect.top <= 0).sort((a, b) => b.rect.top - a.rect.top)[0] ?? candidates.sort((a, b) => a.rect.top - b.rect.top)[0];
    if (!top) return;
    [c, p] = parsePosition(top.element.id.replace('epub-', 'epub:').replace('-', ':'));
    current.current = `epub:${c}:${p}`;
    setChapter(c);
    onLocation(`epub:${c}:${p}`, lengths.total ? lengths.positions[c][p] / lengths.total : 0);
  }, [chapters, lengths, onLocation]);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const scheduleVisible = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => { frame.current = null; visibleRef.current(0, 0); });
  }, []);
  useEffect(() => {
    window.addEventListener('scroll', scheduleVisible, { passive: true, capture: true });
    return () => { window.removeEventListener('scroll', scheduleVisible, true); if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; } };
  }, [scheduleVisible]);
  if (error) return <p role="alert">Could not open this EPUB. It may be damaged or protected.</p>;
  if (!chapters) return <p>Opening EPUB…</p>;
  return <section ref={reader} className="reader-epub">
    <div className="reader-viewer-toolbar"><p>EPUB view supports common formatting and illustrations; some layouts may differ.</p>
    <label><input type="checkbox" checked={scroll} onChange={event => { setScroll(event.target.checked); writeSetting('reader-scroll', String(event.target.checked)); }} /> Scroll through chapters</label>{' '}
    <label>Text size <input type="range" min={14} max={30} value={font} onChange={event => { const value = Number(event.target.value); setFont(value); writeSetting('reader-font-size', String(value)); }} /></label>
    <div><button disabled={chapter === 0} onClick={() => { goChapter(chapter - 1); }}>Previous chapter</button>{' '}
      <select aria-label="Chapter" value={chapter} onChange={event => { const next = Number(event.target.value); goChapter(next); }}>{chapters.map((item, i) => <option key={i} value={i}>{item.title}</option>)}</select>{' '}
      <button disabled={chapter >= chapters.length - 1} onClick={() => { goChapter(chapter + 1); }}>Next chapter</button></div>
    </div><div className="reader-epub-pages" style={{ fontSize: font, lineHeight: 1.7 }}>{chapters.map((item, c) => (scroll || c === chapter) && <article key={c} aria-label={item.title}>{item.paragraphs.map((text, p) => <Paragraph key={p} text={text} style={item.paragraphStyles[p]} font={font} runs={item.runs[p]} images={item.images.filter(image => image.paragraph === p)} chapter={c} index={p} onVisible={scheduleVisible} />)}</article>)}</div>
  </section>;
}
