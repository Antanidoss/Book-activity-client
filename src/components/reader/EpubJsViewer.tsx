import { ReaderOverlayContent, ReaderToolbar } from './ReaderToolbar';
import { readSetting, writeSetting } from './readerSettings';
import { usePageTurnAnimation } from './usePageTurnAnimation';
import { Button, Checkbox, Select, Slider, Spin } from 'antd';
import { useAppearance } from 'app/appearance';
import { translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import ePub, { type Book, type Rendition, type Location, type NavItem } from 'epubjs';
import type Section from 'epubjs/types/section';
import { installChapterTouchSurface } from './chapterTouchSurface';
import { addLegacyMarkers, protectChapter, validateArchive } from './epubAdapter';

const blocked = () =>
  '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;" /></head><body>' +
  translate('Unable to safely display this chapter.') +
  '</body></html>';

const outline = (items: NavItem[], depth = 0): { value: string; label: string }[] =>
  items.flatMap((item) => [
    { value: item.href, label: '　'.repeat(depth) + item.label },
    ...outline(item.subitems ?? [], depth + 1),
  ]);

export default function EpubJsViewer({
  data,
  version,
  initialPosition,
  quoteLocation,
  targetPosition,
  onLocation,
  onSelection,
  onDocument,
  onSelectionClear,
}: {
  data: ArrayBuffer;
  version: string;
  initialPosition: string | null;
  quoteLocation?: string | null;
  onSelection?: (text: string, rect: DOMRect, location?: string) => void;
  onDocument?: (doc: Document) => void;
  onSelectionClear?: () => void;
  targetPosition: { position: string } | null;
  onLocation: (position: string, fraction: number) => void;
}) {
  const { mode } = useAppearance();
  const chapterTheme = mode === 'dark' ? 'book-night' : 'default';
  const chapterThemeRef = useRef(chapterTheme);
  chapterThemeRef.current = chapterTheme;
  const host = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book>();
  const renditionRef = useRef<Rendition>();
  useEffect(() => {
    renditionRef.current?.themes.select(chapterTheme);
  }, [chapterTheme]);
  const ready = useRef(false);
  const seekTimer = useRef<ReturnType<typeof setTimeout>>();
  const callback = useRef(onLocation);
  callback.current = onLocation;
  const selectionCallback = useRef(onSelection);
  selectionCallback.current = onSelection;
  const documentCallback = useRef(onDocument);
  documentCallback.current = onDocument;
  const clearSelection = useRef(onSelectionClear);
  clearSelection.current = onSelectionClear;
  const [status, setStatus] = useState('Opening EPUB…');
  const [opened, setOpened] = useState(false);
  const [progress, setProgress] = useState(0);
  const [chapter, setChapter] = useState<string>();
  const [toc, setToc] = useState<NavItem[]>([]);
  const [scroll, setScroll] = useState(() => readSetting('reader-scroll') === 'true');
  const { prepare, play, setting } = usePageTurnAnimation(scroll);
  const [font, setFont] = useState(() => {
    const n = Number(readSetting('reader-font-size', '18'));

    return n >= 14 && n <= 30 ? n : 18;
  });
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;
  useEffect(() => {
    renditionRef.current?.flow(scroll ? 'scrolled-continuous' : 'paginated');
  }, [scroll]);
  const fontRef = useRef(font);
  fontRef.current = font;
  const wheel = useRef((event: WheelEvent) => {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const value = Math.max(14, Math.min(30, fontRef.current + (event.deltaY < 0 ? 1 : -1)));
    fontRef.current = value;
    setFont(value);
    writeSetting('reader-font-size', String(value));
    renditionRef.current?.themes.fontSize(`${Math.round((value / 18) * 100)}%`);
  });
  useEffect(() => {
    const handler = wheel.current;
    window.addEventListener('wheel', handler, { passive: false });

    return () => window.removeEventListener('wheel', handler);
  }, []);
  const token = version.replace(/[^a-z0-9]/gi, '');
  const go = async (book: Book, rendition: Rendition, position: string) => {
    const old = /^epub:(\d+):(\d+)$/.exec(position);
    if (old) {
      const section = book.spine.get(Number(old[1]));
      if (!section) return false;
      await section.load(book.load.bind(book));
      const marker = section.document.getElementById(
        `reader-${token}-${Number(old[1])}-${Number(old[2])}`,
      );
      if (!marker) return false;
      await rendition.display(section.cfiFromElement(marker));

      return true;
    }

    if (!position.startsWith('epubcfi(')) return false;
    await rendition.display(position);

    return true;
  };

  const goRef = useRef(go);
  goRef.current = go;
  const initialPositionRef = useRef(initialPosition);
  initialPositionRef.current = initialPosition;
  const quoteLocationRef = useRef(quoteLocation);
  quoteLocationRef.current = quoteLocation;
  useEffect(() => {
    const initialPosition = initialPositionRef.current;
    const quoteLocation = quoteLocationRef.current;
    let live = true;
    let book: Book | undefined;
    let rendition: Rendition | undefined;
    let observer: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = async () => {
      try {
        const safeArchive = await validateArchive(data);
        if (!live || !host.current) return;
        book = ePub(safeArchive, { replacements: 'blobUrl' });
        await Promise.race([
          book.opened,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('EPUB opening timed out')), 30000);
          }),
        ]);
        clearTimeout(timer);
        if (!live || !host.current) return;
        book.spine.hooks.content.register((doc: Document, section: Section) =>
          addLegacyMarkers(doc, section.index, token),
        );
        book.spine.hooks.serialize.register((_output: string, section: Section) => {
          try {
            section.output = protectChapter(section.output);
          } catch {
            section.output = blocked();
          }
        });
        (book.locations as unknown as { pause: number }).pause = 1;
        await book.locations.generate(1600);
        if (!live || !host.current) return;
        bookRef.current = book;
        setToc(book.navigation?.toc ?? []);
        rendition = book.renderTo(host.current, {
          width: '100%',
          height: '100%',
          manager: 'continuous',
          flow: scrollRef.current ? 'scrolled-continuous' : 'paginated',
          spread: 'none',
          allowScriptedContent: false,
        });
        rendition.hooks.content.register((contents: { document: Document }) =>
          contents.document.addEventListener('wheel', wheel.current, { passive: false }),
        );
        rendition.hooks.content.register(
          (contents: {
            document: Document;
            sectionIndex: number;
            cfiFromRange: (range: Range) => string;
          }) => {
            documentCallback.current?.(contents.document);
            const select = () => {
              const selection = contents.document.getSelection();
              const frame = contents.document.defaultView?.frameElement;
              if (!selection || !selection.toString().trim() || !selection.rangeCount || !frame)
                return;
              const rect = selection.getRangeAt(0).getBoundingClientRect();
              const offset = frame.getBoundingClientRect();
              let location: string | undefined;
              try {
                location = contents.cfiFromRange(selection.getRangeAt(0));
              } catch {
                /* The quote can still be published without a location. */
              }

              selectionCallback.current?.(
                selection.toString(),
                new DOMRect(
                  rect.left + offset.left,
                  rect.top + offset.top,
                  rect.width,
                  rect.height,
                ),
                location,
              );
            };

            installChapterTouchSurface(
              contents.document,
              select,
              () => clearSelection.current?.(),
              (href) => {
                const section = book?.spine.get(contents.sectionIndex);
                if (!book || !section) return;
                const target = new URL(href, new URL(section.url, window.location.origin));
                const path = book.path.relative(target.pathname);
                if (target.origin === window.location.origin && book.spine.get(path)) {
                  void rendition?.display(path + target.hash);
                }
              },
            );
            contents.document.addEventListener('pointerdown', () => clearSelection.current?.());
            contents.document.addEventListener('mouseup', select);
            contents.document.addEventListener('keyup', select);
            contents.document.addEventListener('touchend', select);
          },
        );
        rendition.themes.register('book-night', {
          'body.book-night, html:has(body.book-night)': {
            color: '#edf3f8 !important',
            background: '#202d3a !important',
          },
          '.book-night :where(p, span, div, section, article, blockquote, li, table, th, td, h1, h2, h3, h4, h5, h6, pre, code, em, strong)':
            {
              color: 'inherit !important',
              'background-color': 'transparent !important',
            },
          '.book-night a': { color: '#72bdf2 !important' },
        });
        rendition.themes.select(chapterThemeRef.current);
        renditionRef.current = rendition;
        rendition.themes.fontSize(`${Math.round((fontRef.current / 18) * 100)}%`);
        rendition.on('relocated', (location: Location) => {
          if (!live || !book || !location?.start?.cfi) return;
          // A toolbar resize rebuilds the iframe. EPUB.js needs a location to reopen it.
          const element = host.current;
          if (!observer && element && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => {
              rendition?.resize(element.clientWidth, element.clientHeight);
            });
            observer.observe(element);
          }

          if (!ready.current) return;
          const items = outline(book.navigation?.toc ?? []);
          const href = location.start.href?.split('#')[0];
          const section = book.spine.get(location.start.href);
          const matching = items.filter((item) => {
            const target = book!.spine.get(item.value);

            return target && section && target.index <= section.index;
          });
          const exact = items.find((item) => item.value.split('#')[0] === href);
          setChapter(matching.at(-1)?.value ?? exact?.value);
          const fraction = location.atEnd
            ? 1
            : book.locations.percentageFromCfi(location.start.cfi);
          if (Number.isFinite(fraction)) {
            const value = Math.max(0, Math.min(1, fraction));
            setProgress(value * 100);
            callback.current(location.start.cfi, value);
          }
        });
        const startPosition = quoteLocation?.startsWith('epubcfi(')
          ? quoteLocation
          : initialPosition;
        const restored = startPosition
          ? await goRef.current(book, rendition, startPosition)
          : false;
        if (!restored) await rendition.display();
        if (quoteLocation?.startsWith('epubcfi(') && restored)
          rendition.annotations.highlight(quoteLocation, {}, undefined, 'quote-highlight', {
            fill: '#ffdb4d',
            'fill-opacity': '0.32',
            'mix-blend-mode': 'normal',
          });
        if (!live) return;
        ready.current = !startPosition || restored;
        setOpened(true);
        if (ready.current) void rendition.reportLocation();
        setStatus(
          startPosition && !restored
            ? 'Could not restore this position. Navigate to a chapter to resume saving progress.'
            : '',
        );
      } catch {
        if (live) setStatus('Could not open this EPUB. It may be damaged or protected.');
      }
    };

    void start();

    return () => {
      live = false;
      observer?.disconnect();
      ready.current = false;
      clearTimeout(timer);
      clearTimeout(seekTimer.current);
      bookRef.current = undefined;
      renditionRef.current = undefined;
      if (book) book.destroy();
    };
  }, [data, version, token]);
  useEffect(() => {
    const book = bookRef.current,
      rendition = renditionRef.current;
    if (!targetPosition || !book || !rendition) return;
    clearTimeout(seekTimer.current);
    let live = true;
    ready.current = false;
    goRef
      .current(book, rendition, targetPosition.position)
      .then((found) => {
        if (!live) return;
        if (!found) setStatus('Could not find this saved position.');
        ready.current = true;
        if (found) void rendition.reportLocation();
      })
      .catch(() => {
        if (live) {
          ready.current = true;
          setStatus('Could not find this saved position.');
        }
      });

    return () => {
      live = false;
    };
  }, [targetPosition, opened]);

  const turnPage = async (direction: 'next' | 'previous') => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    clearTimeout(seekTimer.current);
    ready.current = true;
    const finish = prepare(direction);
    try {
      if (direction === 'next') await rendition.next();
      else await rendition.prev();
    } finally {
      finish();
    }
  };

  return (
    <section className="reader-epub">
      <ReaderToolbar
        scroll={scroll}
        settings={
          <>
            <Checkbox
              checked={scroll}
              onChange={(event) => {
                clearTimeout(seekTimer.current);
                const value = event.target.checked;
                setScroll(value);
                writeSetting('reader-scroll', String(value));
              }}
            >
              {translate('Scroll through chapters')}
            </Checkbox>
            {setting}
            <div className="reader-font-size">
              <span>{translate('Text size')}</span>
              <Slider
                ariaLabelForHandle={translate('Text size')}
                min={14}
                max={30}
                value={font}
                onChange={(value) => {
                  setFont(value);
                  writeSetting('reader-font-size', String(value));
                  renditionRef.current?.themes.fontSize(`${Math.round((value / 18) * 100)}%`);
                }}
              />
            </div>
          </>
        }
      >
        <Button data-reader-turn="previous" disabled={!opened} onClick={() => turnPage('previous')}>
          {translate('Previous')}
        </Button>
        {toc.length > 0 && (
          <Select
            aria-label={translate('Chapter')}
            placeholder={translate('Contents')}
            value={chapter}
            options={outline(toc)}
            onChange={(href) => {
              if (bookRef.current?.spine.get(href)) {
                clearTimeout(seekTimer.current);
                ready.current = true;
                void renditionRef.current?.display(href);
              }
            }}
          />
        )}
        <Button data-reader-turn="next" disabled={!opened} onClick={() => turnPage('next')}>
          {translate('Next')}
        </Button>
      </ReaderToolbar>
      <ReaderOverlayContent>
        <div className="reader-status" role="status">
          {status === 'Opening EPUB…' ? (
            <Spin aria-label={translate('Loading…')} />
          ) : (
            translate(status)
          )}
        </div>
      </ReaderOverlayContent>
      <div className={scroll ? 'reader-epub-view reader-epub-scroll' : 'reader-epub-view'}>
        <div
          ref={host}
          className="reader-epub-pages"
          data-opened={opened}
          onScrollCapture={(event) => {
            // EPUB.js reports the location several frames after moving the page.
            if ((event.target as Element).classList.contains('epub-container')) play(host.current);
          }}
        />
        {scroll && (
          <Slider
            vertical
            reverse
            className="reader-epub-progress"
            min={0}
            max={100}
            step={0.1}
            ariaLabelForHandle={translate('Book position')}
            ariaValueTextFormatterForHandle={(value) => `${Math.round(value)}%`}
            value={progress}
            disabled={!opened}
            onChange={(value) => {
              const book = bookRef.current,
                rendition = renditionRef.current;
              if (!book || !rendition) return;
              setProgress(value);
              clearTimeout(seekTimer.current);
              seekTimer.current = setTimeout(() => {
                try {
                  const position = book.locations.cfiFromPercentage(value / 100);
                  if (!position) throw new Error('Position unavailable');
                  ready.current = true;
                  void rendition
                    .display(position)
                    .catch(() => setStatus('Could not open this position.'));
                } catch {
                  setStatus('Could not open this position.');
                }
              }, 150);
            }}
          />
        )}
      </div>
    </section>
  );
}
