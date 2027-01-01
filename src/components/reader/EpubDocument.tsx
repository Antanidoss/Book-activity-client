import { outlineOptions, type DocumentProps, type ReaderFormat } from './BookViewer';
import { useAppearance } from 'app/appearance';
import { translate } from 'app/language';
import { Select, Slider } from 'antd';
import { readSetting, writeSetting } from './readerSettings';
import React, { useEffect, useRef, useState } from 'react';
import ePub, { EpubCFI, type Book, type Rendition, type Location, type NavItem } from 'epubjs';
import type Section from 'epubjs/types/section';
import { installChapterTouchSurface } from './chapterTouchSurface';
import {
  addLegacyMarkers,
  generateLocations,
  protectChapter,
  validateArchive,
} from './epubAdapter';

const blocked = () =>
  '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;" /></head><body>' +
  translate('Unable to safely display this chapter.') +
  '</body></html>';

// EPUB.js passes the fragment directly to getElementById.
function chapterHref(href: string) {
  const hash = href.indexOf('#');
  if (hash < 0) return href;

  try {
    return href.slice(0, hash + 1) + decodeURIComponent(href.slice(hash + 1));
  } catch {
    return href;
  }
}

// A caret in a blank margin snaps to the nearest text, even on double click.
function hitsText(doc: Document, { offsetNode, offset }: CaretPosition, x: number, y: number) {
  const letters = doc.createRange();
  letters.setStart(offsetNode, Math.max(0, offset - 1));
  letters.setEnd(offsetNode, Math.min(offsetNode.textContent!.length, offset + 1));

  return Array.from(letters.getClientRects()).some(
    (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
  );
}

const outline = (items: NavItem[]) =>
  outlineOptions(items, (item) => ({
    value: chapterHref(item.href),
    title: item.label,
    children: item.subitems,
  }));

export const epubFormat: ReaderFormat = {
  name: 'epub',
  Document: EpubDocument,
  defaultScroll: false,
  scrollLabel: 'Scroll through pages',
  size: () => ({
    key: 'reader-font-size',
    defaultValue: 18,
    min: 14,
    max: 30,
    step: 1,
    label: 'Text size',
  }),
};

const fonts = [
  { name: 'Arial', family: 'Arial, sans-serif' },
  { name: 'Verdana', family: 'Verdana, sans-serif' },
  { name: 'Helvetica', family: 'Helvetica, Arial, sans-serif' },
  { name: 'Times New Roman', family: '"Times New Roman", serif' },
  { name: 'Georgia', family: 'Georgia, serif' },
];

function EpubDocument({
  scroll,
  size: font,
  onWheel,
  animation: { turnEpub },
  children,
  data,
  fileName,
  version,
  initialPosition,
  quoteLocation,
  targetPosition,
  onLocation,
  onPosition,
  onSelection,
  onDocument,
  onSelectionClear,
}: DocumentProps) {
  const { mode } = useAppearance();
  const chapterTheme = mode === 'dark' ? 'book-night' : 'default';
  const chapterThemeRef = useRef(chapterTheme);
  chapterThemeRef.current = chapterTheme;
  const host = useRef<HTMLDivElement>(null);
  const [fontName, setFontName] = useState(() => readSetting('reader-font-family'));
  const family = fonts.find(({ name }) => name === fontName)?.family;
  const [lineHeight, setLineHeight] = useState(() => {
    const saved = Number(readSetting('reader-line-height'));

    return saved >= 1.1 && saved <= 2 ? saved : 1;
  });
  const original = translate('As in the book');
  const heightLabel = (value: number) => (value === 1 ? original : value.toLocaleString('ru'));
  const rules = `::highlight(reader-touch) { background-color: rgba(43, 139, 255, .35); }
  body, body :is(p, span, div, section, article, blockquote, li, td, th, h1, h2, h3, h4, h5, h6, em, strong, a) {
    ${family ? 'font-family: ' + family + ' !important;' : ''}
    ${lineHeight > 1 ? 'line-height: ' + lineHeight + ' !important;' : ''}
  }`;
  const rulesRef = useRef(rules);
  rulesRef.current = scroll ? 'body { padding-inline: 12px !important; }' + rules : rules;
  const bookRef = useRef<Book>();
  const renditionRef = useRef<Rendition>();
  useEffect(() => {
    renditionRef.current?.themes.select(chapterTheme);
  }, [chapterTheme]);
  const ready = useRef(false);
  const [indexed, setIndexed] = useState(false);
  const [progress, setProgress] = useState<number>();
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const restoredPage = useRef<{
    position: string;
    start?: string;
    fraction?: number;
    changingFlow?: boolean;
  }>();
  const preservePosition = React.useCallback(() => {
    const location = renditionRef.current?.location;
    const position =
      restoredPage.current?.position ??
      (location?.atEnd ? location.end?.cfi : location?.start?.cfi) ??
      location?.start?.cfi;
    if (position && ready.current)
      restoredPage.current = {
        position,
        fraction: progressRef.current === undefined ? undefined : progressRef.current / 100,
      };

    return position;
  }, []);

  const navigate = () => {
    restoredPage.current = undefined;
    ready.current = true;
  };

  const callback = useRef(onLocation);
  callback.current = onLocation;
  const selectionCallback = useRef(onSelection);
  selectionCallback.current = onSelection;
  const documentCallback = useRef(onDocument);
  documentCallback.current = onDocument;
  const clearSelection = useRef(onSelectionClear);
  clearSelection.current = onSelectionClear;
  const [status, setStatus] = useState('');
  const [opened, setOpened] = useState(false);
  const [chapter, setChapter] = useState<string>();
  const [toc, setToc] = useState<ReturnType<typeof outline>>([]);
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    preservePosition();
    const saved = restoredPage.current;
    let live = true;
    let frame: number | undefined;
    const restore = () => {
      if (!saved) return;
      frame = requestAnimationFrame(() => {
        if (!live || renditionRef.current !== rendition || saved !== restoredPage.current) return;
        void rendition
          .display(saved.position)
          .catch(() => setStatus('Could not open this position.'))
          .finally(() => {
            saved.changingFlow = false;
          });
      });
    };

    // flow() clears the iframe, so run it after any pending EPUB.js display operation.
    void rendition.q.enqueue(() => {
      if (!live || renditionRef.current !== rendition) return;
      if (saved && ready.current) {
        // flow() first reports the old page boundary, then display() restores the actual passage.
        saved.changingFlow = true;
        if (rendition.location) rendition.once('relocated', restore);
        else restore();
      }

      rendition.flow(scroll ? 'scrolled-continuous' : 'paginated');
    });

    return () => {
      live = false;
      rendition.off('relocated', restore);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [scroll, preservePosition]);
  const fontRef = useRef(font);
  fontRef.current = font;
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    const anchor = preservePosition();
    rendition.themes.fontSize(`${Math.round((font / 18) * 100)}%`);
    host.current?.querySelectorAll('iframe').forEach((frame) => {
      const style = frame.contentDocument?.head.querySelector('style[data-reader-typography]');
      if (style) style.textContent = rulesRef.current;
    });
    if (!anchor || !ready.current) return;

    // EPUB.js measures the new text layout before it can return to the same passage.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (renditionRef.current !== rendition) return;
        void rendition.display(anchor).catch(() => setStatus('Could not open this position.'));
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [font, rules, preservePosition]);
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
    let locationsReady = false;
    let book: Book | undefined;
    let rendition: Rendition | undefined;
    let observer: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = async () => {
      if (!live) return;
      try {
        const safeArchive = fileName?.toLowerCase().endsWith('.fb2')
          ? await import('./fb2').then(({ fb2ToEpub }) => fb2ToEpub(data))
          : await validateArchive(data);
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
            section.output = protectChapter(section.output, rulesRef.current);
          } catch {
            section.output = blocked();
          }
        });
        bookRef.current = book;
        // EPUB.js can finish opening the book before it parses the table of contents.
        let items: ReturnType<typeof outline> = [];
        void book.loaded.navigation
          .then((navigation) => {
            if (!live) return;
            items = outline(navigation.toc);
            setToc(items);
            if (ready.current) void rendition?.reportLocation();
          })
          .catch(() => {
            // A missing outline must not prevent reading the chapters.
          });
        const layout = {
          width: '100%',
          height: '100%',
          gap: 24,
          manager: 'continuous',
          flow: scrollRef.current ? 'scrolled-continuous' : 'paginated',
          spread: 'none',
          allowScriptedContent: false,
        };
        rendition = book.renderTo(host.current, layout);
        rendition.hooks.content.register((contents: { document: Document }) =>
          contents.document.addEventListener('wheel', onWheel, { passive: false }),
        );
        rendition.hooks.content.register(
          (contents: {
            document: Document;
            sectionIndex: number;
            cfiFromRange: (range: Range) => string;
          }) => {
            documentCallback.current?.(contents.document);
            contents.document.addEventListener('click', (event) => {
              if ((event.target as Element)?.closest?.('a[href]')) navigate();
            });
            const clearOtherChapters = () => {
              host.current?.querySelectorAll('iframe').forEach((frame) => {
                if (frame.contentDocument !== contents.document)
                  frame.contentDocument?.getSelection()?.removeAllRanges();
              });
            };

            const select = () => {
              const selection = contents.document.getSelection();
              const frame = contents.document.defaultView?.frameElement;
              if (!selection || !selection.toString().trim() || !selection.rangeCount || !frame) {
                clearSelection.current?.();

                return;
              }

              const range = selection.getRangeAt(0);
              const bounds = range.getBoundingClientRect();
              const offset = frame.getBoundingClientRect();
              const rect = new DOMRect(
                bounds.left + offset.left,
                bounds.top + offset.top,
                bounds.width,
                bounds.height,
              );
              const page = host.current?.getBoundingClientRect();
              // A paginated chapter shares its iframe with off-screen columns.
              if (
                !scrollRef.current &&
                (!page ||
                  !rect.width ||
                  !rect.height ||
                  rect.left < page.left ||
                  rect.right > page.right ||
                  rect.bottom <= page.top ||
                  rect.top >= page.bottom)
              ) {
                selection.removeAllRanges();
                clearSelection.current?.();

                return;
              }

              clearOtherChapters();
              let location: string | undefined;
              try {
                location = contents.cfiFromRange(range);
              } catch {
                /* The quote can still be published without a location. */
              }

              selectionCallback.current?.(selection.toString(), rect, location, contents.document);
            };

            const clear = () => {
              clearOtherChapters();
              clearSelection.current?.();
            };

            installChapterTouchSurface(contents.document, select, clear, (href) => {
              const section = book?.spine.get(contents.sectionIndex);
              if (!book || !section) return;
              const target = new URL(href, new URL(section.url, window.location.origin));
              const path = book.path.relative(target.pathname);
              if (target.origin === window.location.origin && book.spine.get(path)) {
                navigate();
                void rendition?.display(chapterHref(path + target.hash));
              }
            });
            const doc = contents.document;
            let mouseDown = false;
            let startY: number | undefined;
            doc.addEventListener('pointerdown', (event) => {
              startY = undefined;
              mouseDown = event.pointerType === 'mouse' && !scrollRef.current;
              clear();
            });
            doc.addEventListener('mousedown', (event) => {
              if (
                !mouseDown ||
                event.button !== 0 ||
                event.shiftKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                (event.target as Element).closest(
                  'a, img, button, input, textarea, select, [contenteditable]',
                )
              )
                return;
              const caret = doc.caretPositionFromPoint?.(event.clientX, event.clientY);
              const selection = doc.getSelection();
              if (!selection || caret?.offsetNode.nodeType !== Node.TEXT_NODE) return;
              if (!hitsText(doc, caret, event.clientX, event.clientY)) {
                event.preventDefault();
                selection.removeAllRanges();

                return;
              }

              if (
                event.detail !== 1 ||
                (!selection.isCollapsed &&
                  selection.getRangeAt(0).isPointInRange(caret.offsetNode, caret.offset))
              )
                return;
              event.preventDefault();
              doc.defaultView?.focus();
              selection.collapse(caret.offsetNode, caret.offset);
              startY = event.clientY;
            });
            doc.addEventListener('mousemove', (event) => {
              if (startY === undefined || event.buttons !== 1) return;
              // A few pixels of drift at a line edge can select the entire preceding line.
              const y = Math.abs(event.clientY - startY) <= 4 ? startY : event.clientY;
              const caret = doc.caretPositionFromPoint(event.clientX, y);
              // The chapter iframe spans several columns. A gap can resolve to a hidden page.
              const rect = caret?.getClientRect();
              if (!rect || (y !== startY && (y < rect.top || y > rect.bottom))) return;
              const page = host.current?.getBoundingClientRect();
              const frame = doc.defaultView?.frameElement;
              if (!page || !frame) return;
              const x = frame.getBoundingClientRect().left + rect.left;
              if (x < page.left || x > page.right) return;
              const selection = doc.getSelection();
              if (caret && selection?.rangeCount) selection.extend(caret.offsetNode, caret.offset);
            });
            doc.addEventListener('mouseup', () => {
              startY = undefined;
              select();
            });
            doc.addEventListener('keyup', select);
            doc.addEventListener('touchend', select);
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
        rendition.on('resized', () => {
          if (!restoredPage.current?.changingFlow) preservePosition();
        });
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

          if (!ready.current || restoredPage.current?.changingFlow) return;
          const href = location.start.href?.split('#')[0];
          const section = book.spine.get(location.start.href);
          const current = items.findLast(({ value }) => {
            const target = book!.spine.get(value);
            if (!section || !target) return value.split('#')[0] === href && !value.includes('#');
            if (target.index !== section.index) return target.index < section.index;
            const hash = value.indexOf('#');
            if (hash < 0 || hash === value.length - 1) return true;
            const anchor = section.document?.getElementById(value.slice(hash + 1));

            return (
              !!anchor &&
              new EpubCFI().compare(section.cfiFromElement(anchor), location.start.cfi) <= 0
            );
          });
          setChapter(current?.value);
          if (
            scrollRef.current &&
            restoredPage.current?.start &&
            restoredPage.current.start !== location.start.cfi
          )
            restoredPage.current = undefined;
          const saved = restoredPage.current;
          // A different screen width can put the saved passage halfway down a page.
          if (saved && !saved.start) saved.start = location.start.cfi;
          const position =
            saved?.position ??
            (location.atEnd ? location.end?.cfi : location.start.cfi) ??
            location.start.cfi;
          if (!locationsReady) {
            onPosition?.(position);

            return;
          }

          const fraction =
            saved?.fraction ??
            (location.atEnd ? 1 : book.locations.percentageFromCfi(location.start.cfi));
          if (Number.isFinite(fraction)) {
            const value = Math.max(0, Math.min(1, fraction));
            setProgress(value * 100);
            callback.current(position, value);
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
        if (restored && !quoteLocation && initialPosition?.startsWith('epubcfi('))
          restoredPage.current = { position: initialPosition };
        ready.current = !startPosition || restored;
        setOpened(true);
        setStatus(
          startPosition && !restored
            ? 'Could not restore this position. Navigate to a chapter to resume saving progress.'
            : '',
        );
        await generateLocations(book, version);
        if (!live) return;
        locationsReady = true;
        setIndexed(true);
        if (ready.current) void rendition.reportLocation();
      } catch {
        if (live) setStatus('Could not open this book. It may be damaged or protected.');
      }
    };

    queueMicrotask(start);

    return () => {
      live = false;
      observer?.disconnect();
      restoredPage.current = undefined;
      ready.current = false;
      clearTimeout(timer);
      bookRef.current = undefined;
      renditionRef.current = undefined;
      if (book) book.destroy();
    };
  }, [data, fileName, version, token, onWheel, onPosition, preservePosition]);
  useEffect(() => {
    const book = bookRef.current,
      rendition = renditionRef.current;
    if (!targetPosition || !book || !rendition) return;
    let live = true;
    ready.current = false;
    goRef
      .current(book, rendition, targetPosition.position)
      .then((found) => {
        if (!live) return;
        if (!found) setStatus('Could not find this saved position.');
        if (found) restoredPage.current = { position: targetPosition.position };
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
    navigate();
    if (turnEpub(direction)) await rendition.reportLocation();
    else if (direction === 'next') await rendition.next();
    else await rendition.prev();
  };

  return children({
    opened,
    status,
    turn: turnPage,
    settings: (
      <>
        <div className="reader-font-choice">
          <span>{translate('Font')}</span>
          <Select
            aria-label={translate('Font')}
            value={family ? fontName : ''}
            virtual={false}
            options={[
              { value: '', label: original },
              ...fonts.map(({ name, family }) => ({
                value: name,
                label: <span style={{ fontFamily: family }}>{name}</span>,
              })),
            ]}
            onChange={(value) => {
              setFontName(value);
              writeSetting('reader-font-family', value);
            }}
          />
        </div>
        <div>
          <div className="reader-setting-label">
            <span>{translate('Line height')}</span>
            <span>{heightLabel(lineHeight)}</span>
          </div>
          <Slider
            ariaLabelForHandle={translate('Line height')}
            ariaValueTextFormatterForHandle={heightLabel}
            min={1}
            max={2}
            step={0.1}
            value={lineHeight}
            tooltip={{ open: false }}
            onChange={(value) => {
              setLineHeight(value);
              writeSetting('reader-line-height', String(value));
            }}
          />
        </div>
      </>
    ),
    chapters: toc,
    chapter,
    onChapter: (href) => {
      if (!bookRef.current?.spine.get(href)) return;
      navigate();
      void renditionRef.current
        ?.display(href)
        .catch(() => setStatus('Could not open this section.'));
    },
    content: <div ref={host} className="reader-epub-pages" />,
    progress: {
      disabled: !indexed,
      min: 0,
      max: 100,
      step: 0.1,
      value: progress ?? 0,
      format: (value) => `${Math.round(value)}%`,
      onChange: (value) => {
        const book = bookRef.current,
          rendition = renditionRef.current;
        if (!book || !rendition) return;
        setProgress(value);
        try {
          const position = book.locations.cfiFromPercentage(value / 100);
          if (!position) throw new Error('Position unavailable');
          navigate();
          void rendition.display(position).catch(() => setStatus('Could not open this position.'));
        } catch {
          setStatus('Could not open this position.');
        }
      },
    },
  });
}
