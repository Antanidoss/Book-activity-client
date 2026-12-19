import { ReaderOverlayContent, ReaderToolbar } from './ReaderToolbar';
import { readSetting, writeSetting } from './readerSettings';
import { usePageTurnAnimation } from './usePageTurnAnimation';
import { Button, Checkbox, Input, Select, Spin } from 'antd';
import { translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import {
  getDocument,
  GlobalWorkerOptions,
  OutputScale,
  TextLayer,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = worker;

const textLayerStyles = `
.reader-pdf-text { position:absolute; inset:0 auto auto 0; overflow:hidden; text-align:initial; line-height:1; letter-spacing:normal; word-spacing:normal; text-size-adjust:none; transform-origin:0 0; --min-font-size:1; --text-scale-factor:calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv:calc(1 / var(--min-font-size)); }
.reader-pdf-text span, .reader-pdf-text br { color:transparent; position:absolute; white-space:pre; cursor:text; transform-origin:0 0; user-select:text; }
.reader-pdf-text > :not(.markedContent), .reader-pdf-text .markedContent span:not(.markedContent) { --font-height:0; --scale-x:1; --rotate:0deg; font-size:calc(var(--text-scale-factor) * var(--font-height)); transform:rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv)); }
.reader-pdf-text .markedContent { display:contents; }
.reader-pdf-text ::selection { background:rgba(0, 90, 255, .3); color:transparent; }
.reader-pdf-text ::highlight(reader-quote) { background:rgba(255, 210, 0, .55); color:transparent; }
.reader-pdf-text br::selection { background:transparent; }
.reader-pdf-text br::-moz-selection { background:transparent; }
.reader-pdf-text[data-main-rotation="90"] { transform:rotate(90deg) translateY(-100%); }
.reader-pdf-text[data-main-rotation="180"] { transform:rotate(180deg) translate(-100%, -100%); }
.reader-pdf-text[data-main-rotation="270"] { transform:rotate(270deg) translateX(-100%); }
.reader-pdf-visually-hidden { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0, 0, 0, 0); white-space:nowrap; border:0; }
`;

type OutlineItem = { title: string; dest: string | unknown[] | null; items: OutlineItem[] };

type OutlineOption = { value: string; label: string; disabled: boolean; dest: OutlineItem['dest'] };

function outlineOptions(items: OutlineItem[], prefix = '', depth = 0): OutlineOption[] {
  return items.flatMap((item, index) => {
    const value = `${prefix}${index}`;

    return [
      {
        value,
        label: '　'.repeat(depth) + (item.title || translate('Untitled')),
        disabled: !item.dest,
        dest: item.dest,
      },
      ...outlineOptions(item.items ?? [], `${value}.`, depth + 1),
    ];
  });
}

export function quoteRange(element: HTMLElement, start: number, end: number): Range | null {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start)
    return null;
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = element.ownerDocument.createRange();
  let offset = 0,
    found = false,
    node: Node | null;
  while ((node = walker.nextNode())) {
    const next = offset + (node.textContent?.length ?? 0);
    if (!found && start < next) {
      range.setStart(node, start - offset);
      found = true;
    }

    if (found && end <= next) {
      range.setEnd(node, end - offset);

      return range;
    }

    offset = next;
  }

  return null;
}

function readScale(key: string) {
  const saved = Number(readSetting(key));

  return saved >= 0.5 && saved <= 3 ? saved : undefined;
}

function PdfPage({
  document,
  number,
  scale,
  fitWidth,
  fitHeight,
  onVisible,
  onRendered,
  hidden = false,
  quote,
}: {
  document: PDFDocumentProxy;
  number: number;
  scale: number;
  fitWidth: number;
  fitHeight: number;
  onVisible: (page: number) => void;
  onRendered?: (page: number) => void;
  hidden?: boolean;
  quote?: { page: number; start: number; endPage: number; end: number } | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textContainer = useRef<HTMLDivElement>(null);
  const quotePage = quote?.page,
    quoteStart = quote?.start,
    quoteEndPage = quote?.endPage,
    quoteEnd = quote?.end;
  // A page prepared behind the current one cannot intersect the viewport yet.
  const [shouldRender, setShouldRender] = useState(hidden);
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
    totalScale: number;
  }>();
  const [textMessage, setTextMessage] = useState<string | null>(null);
  const [renderError, setRenderError] = useState(false);
  useEffect(() => {
    if (hidden) return;
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShouldRender(entry.isIntersecting);
        if (entry.isIntersecting) onVisible(number);
      },
      { rootMargin: '0px', threshold: 0 },
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, [number, onVisible, hidden]);
  useEffect(() => {
    let cancelled = false;
    let task: RenderTask | undefined;
    let textTask: TextLayer | undefined;
    let highlightedRange: Range | null = null;
    const textElement = textContainer.current;
    const canvasElement = canvas.current;
    const selectedQuote =
      quotePage !== undefined &&
      quoteStart !== undefined &&
      quoteEndPage !== undefined &&
      quoteEnd !== undefined
        ? { page: quotePage, start: quoteStart, endPage: quoteEndPage, end: quoteEnd }
        : null;
    setTextMessage(null);
    setRenderError(false);
    if (shouldRender)
      document
        .getPage(number)
        .then((page) => {
          if (cancelled || !canvas.current) return;
          let pageScale = scale;
          if (fitWidth) {
            const { width, height } = page.getViewport({ scale: 1 });
            pageScale *= Math.min(fitWidth / width, fitHeight ? fitHeight / height : Infinity);
          }

          const viewport = page.getViewport({ scale: pageScale });
          const totalScale = viewport.scale * viewport.userUnit;
          setDimensions({ width: viewport.width, height: viewport.height, totalScale });
          if (textElement) {
            try {
              textTask = new TextLayer({
                textContentSource: page.streamTextContent(),
                container: textElement,
                viewport,
              });
              const rotated = viewport.rotation % 180 === 90;
              textElement.style.width = (rotated ? viewport.height : viewport.width) + 'px';
              textElement.style.height = (rotated ? viewport.width : viewport.height) + 'px';
              void textTask
                .render()
                .then(() => {
                  if (!cancelled && !textTask?.textContentItemsStr.some((value) => value.trim()))
                    setTextMessage('No selectable text on this page.');
                  if (
                    !cancelled &&
                    selectedQuote &&
                    number >= selectedQuote.page &&
                    number <= selectedQuote.endPage
                  ) {
                    const range = quoteRange(
                      textElement,
                      number === selectedQuote.page ? selectedQuote.start : 0,
                      number === selectedQuote.endPage
                        ? selectedQuote.end
                        : (textElement.textContent?.length ?? 0),
                    );
                    if (range) {
                      const highlights = (window.CSS as any)?.highlights;
                      const HighlightClass = (window as any).Highlight;
                      if (highlights && HighlightClass) {
                        const highlight = highlights.get('reader-quote') ?? new HighlightClass();
                        highlight.add(range);
                        highlights.set('reader-quote', highlight);
                        highlightedRange = range;
                      } else {
                        const selection = window.getSelection();
                        selection?.removeAllRanges();
                        selection?.addRange(range);
                      }
                    }
                  }
                })
                .catch(() => {
                  if (!cancelled) setTextMessage('Text could not be loaded for this page.');
                });
            } catch {
              if (!cancelled) setTextMessage('Text could not be loaded for this page.');
            }
          }

          const context = canvas.current.getContext('2d');
          if (!context) throw new Error('Canvas unavailable');
          const output = new OutputScale();
          // Bound the bitmap on high-density screens without changing the page or text layout.
          const limited = output.limitCanvas(
            viewport.width,
            viewport.height,
            8 * 1024 * 1024,
            4096,
          );
          const round = limited ? Math.floor : Math.round;
          canvas.current.width = Math.max(1, round(viewport.width * output.sx));
          canvas.current.height = Math.max(1, round(viewport.height * output.sy));
          task = page.render({
            canvas: canvas.current,
            canvasContext: context,
            viewport,
            transform: [
              canvas.current.width / viewport.width,
              0,
              0,
              canvas.current.height / viewport.height,
              0,
              0,
            ],
          });

          return task.promise.then(() => {
            if (!cancelled) onRendered?.(number);
          });
        })
        .catch(() => {
          if (cancelled || !onRendered) return;
          setRenderError(true);
          onRendered(number);
        });

    return () => {
      cancelled = true;
      task?.cancel();
      textTask?.cancel();
      if (highlightedRange)
        (window.CSS as any)?.highlights?.get('reader-quote')?.delete(highlightedRange);
      textElement?.replaceChildren();
      if (canvasElement) {
        canvasElement.width = 0;
        canvasElement.height = 0;
      }
    };
  }, [
    document,
    number,
    scale,
    fitWidth,
    fitHeight,
    shouldRender,
    quotePage,
    quoteStart,
    quoteEndPage,
    quoteEnd,
    onRendered,
  ]);

  return (
    <div
      ref={container}
      id={'pdf-page-' + number}
      hidden={hidden}
      data-reader-page={hidden ? undefined : number}
      role="region"
      style={{
        overflowX: 'auto',
        overscrollBehaviorX: 'none',
        touchAction: fitWidth && !fitHeight && scale <= 1 ? 'pan-y pinch-zoom' : 'auto',
      }}
      aria-label={translate('Page') + ' ' + number}
    >
      {renderError && <div role="alert">{translate('Could not open this position.')}</div>}
      <div
        hidden={renderError}
        style={
          {
            marginInline: 'auto',
            position: 'relative',
            width: dimensions?.width,
            height: dimensions?.height,
            minHeight: dimensions ? undefined : 700,
            '--total-scale-factor': dimensions?.totalScale ?? scale,
            '--scale-round-x': '1px',
            '--scale-round-y': '1px',
          } as React.CSSProperties
        }
      >
        <canvas
          ref={canvas}
          aria-hidden="true"
          style={{ display: 'block', maxWidth: 'none', width: '100%', height: '100%' }}
        />
        <div ref={textContainer} className="reader-pdf-text" />
      </div>
      {textMessage && <span className="reader-pdf-visually-hidden">{translate(textMessage)}</span>}
    </div>
  );
}

export default function PdfViewer({
  data,
  mobile = false,
  initialPage,
  targetPage,
  quoteLocation,
  onPage,
}: {
  data: ArrayBuffer;
  mobile?: boolean;
  initialPage: number;
  targetPage: { page: number } | null;
  quoteLocation?: string | null;
  onPage: (page: number, total: number) => void;
}) {
  const match = /^pdf:(\d+):(\d+):(\d+)(?::(\d+))?$/.exec(quoteLocation ?? '');
  const quote = match
    ? {
        page: Number(match[1]),
        start: Number(match[2]),
        endPage: Number(match[4] === undefined ? match[1] : match[3]),
        end: Number(match[4] ?? match[3]),
      }
    : null;
  initialPage =
    quote && quote.page > 0 && Number.isSafeInteger(quote.page) ? quote.page : initialPage;
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(initialPage);
  const [renderedPage, setRenderedPage] = useState<number>();
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [pageError, setPageError] = useState(false);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [outlineError, setOutlineError] = useState(false);
  const outlineRequest = useRef(0);
  const [scroll, setScroll] = useState(() => readSetting('reader-scroll') === 'true');
  const fitPage = !mobile && !scroll;
  const scaleKey = fitPage ? 'reader-pdf-page-scale' : 'reader-pdf-scale';
  const defaultScale = scroll && !mobile ? 1.2 : 1;
  const [scales, setScales] = useState(() => ({
    'reader-pdf-page-scale': readScale('reader-pdf-page-scale'),
    'reader-pdf-scale': readScale('reader-pdf-scale'),
  }));
  const scale = scales[scaleKey] ?? defaultScale;
  const zoom = React.useCallback(
    (delta: number) => {
      setScales((current) => {
        const next = (current[scaleKey] ?? defaultScale) + delta;
        const value = Math.round(Math.max(0.5, Math.min(3, next)) * 100) / 100;
        writeSetting(scaleKey, String(value));

        return { ...current, [scaleKey]: value };
      });
    },
    [scaleKey, defaultScale],
  );
  useEffect(() => {
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 0.25 : -0.25);
    };

    window.addEventListener('wheel', wheel, { passive: false });

    return () => window.removeEventListener('wheel', wheel);
  }, [zoom]);
  const pageRef = useRef(page);
  pageRef.current = page;
  const { prepare, play, setting } = usePageTurnAnimation(scroll);
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;
  useEffect(() => {
    let live = true;
    setError(false);
    const task = getDocument({ data: data.slice(0), enableXfa: false });
    task.promise
      .then((value) => {
        if (live) {
          setRenderedPage(undefined);
          setPage(Math.max(1, Math.min(initialPage, value.numPages)));
          setDoc(value);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });

    return () => {
      live = false;
      void task.destroy();
    };
  }, [data, initialPage]);
  useEffect(() => {
    setPageInput(String(page));
    setPageError(false);
  }, [page]);
  useEffect(() => {
    let live = true;
    const requests = outlineRequest;
    setOutline([]);
    if (doc && typeof doc.getOutline === 'function') {
      doc
        .getOutline()
        .then((items) => {
          if (live) setOutline((items ?? []) as OutlineItem[]);
        })
        .catch(() => {
          if (live) setOutline([]);
        });
    }

    return () => {
      live = false;
      requests.current++;
    };
  }, [doc]);
  const reader = useRef<HTMLDivElement>(null);
  const pageRendered = React.useCallback((number: number) => {
    if (number === pageRef.current && !scrollRef.current) setRenderedPage(number);
  }, []);
  React.useLayoutEffect(() => {
    if (renderedPage === pageRef.current)
      play(reader.current?.querySelector(`#pdf-page-${renderedPage}`) ?? null);
  }, [renderedPage, play]);
  const [readerSize, setReaderSize] = useState({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    const element = reader.current;
    if (!element || (!mobile && scroll) || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const width = contentRect.width;
      const height = mobile ? 0 : contentRect.height;
      setReaderSize((size) =>
        size.width === width && size.height === height ? size : { width, height },
      );
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [doc, mobile, scroll]);
  const visible = React.useCallback(
    (n: number) => {
      if (!doc) return;
      if (!scrollRef.current) {
        if (n === pageRef.current) onPage(n, doc.numPages);

        return;
      }

      const pages = Array.from(
        reader.current?.querySelectorAll<HTMLElement>('[data-reader-page]') ?? [],
      );
      const viewportTop = Math.max(
        0,
        reader.current?.closest('.reader-document')?.getBoundingClientRect().top ?? 0,
      );
      const candidates = pages
        .map((element) => ({ element, rect: element.getBoundingClientRect() }))
        .filter(({ rect }) => rect.bottom > viewportTop && rect.top < window.innerHeight);
      const top =
        candidates
          .filter(({ rect }) => rect.top <= viewportTop)
          .sort((a, b) => b.rect.top - a.rect.top)[0] ??
        candidates.sort((a, b) => a.rect.top - b.rect.top)[0];
      if (top) {
        const selected = Number(top.element.dataset.readerPage);
        setPage(selected);
        onPage(selected, doc.numPages);
      }
    },
    [doc, onPage],
  );
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const visiblePage = useRef(page);
  const frame = useRef<number | null>(null);
  const scheduleVisible = React.useCallback((number: number) => {
    visiblePage.current = number;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      visibleRef.current(visiblePage.current);
    });
  }, []);
  useEffect(() => {
    if (!scroll || !doc) return;
    const update = () => scheduleVisible(pageRef.current);
    window.addEventListener('scroll', update, { passive: true, capture: true });

    return () => {
      window.removeEventListener('scroll', update, true);
    };
  }, [scroll, doc, scheduleVisible]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  useEffect(() => {
    if (doc && scroll)
      document
        .getElementById(`pdf-page-${Math.min(pageRef.current, doc.numPages)}`)
        ?.scrollIntoView();
  }, [doc, scroll]);
  useEffect(() => {
    if (doc && targetPage != null) {
      outlineRequest.current++;
      const next = Math.max(1, Math.min(doc.numPages, targetPage.page));
      setPage(next);
      onPage(next, doc.numPages);
      if (scrollRef.current) document.getElementById(`pdf-page-${next}`)?.scrollIntoView();
    }
  }, [doc, targetPage, onPage]);
  if (error || !doc)
    return (
      <ReaderOverlayContent>
        <div className="reader-status" role={error ? 'alert' : 'status'}>
          {error ? (
            translate('Could not open this PDF.')
          ) : (
            <Spin aria-label={translate('Loading…')} />
          )}
        </div>
      </ReaderOverlayContent>
    );
  const go = (n: number) => {
    outlineRequest.current++;
    const next = Math.max(1, Math.min(doc.numPages, n));
    if (next !== page) prepare(next > page ? 'next' : 'previous');
    setPage(next);
    onPage(next, doc.numPages);
    if (scrollRef.current) document.getElementById(`pdf-page-${next}`)?.scrollIntoView();
  };

  const navigateOutline = async (destination: string | unknown[]) => {
    const request = ++outlineRequest.current;
    setOutlineError(false);
    try {
      const resolved =
        typeof destination === 'string' ? await doc.getDestination(destination) : destination;
      const reference = resolved?.[0];
      let index: number;
      if (typeof reference === 'number') index = reference;
      else if (
        reference &&
        typeof reference === 'object' &&
        'num' in reference &&
        'gen' in reference &&
        Number.isInteger(reference.num) &&
        Number.isInteger(reference.gen)
      )
        index = await doc.getPageIndex(
          reference as Parameters<PDFDocumentProxy['getPageIndex']>[0],
        );
      else throw new Error('Invalid destination');
      if (!Number.isInteger(index) || index < 0 || index >= doc.numPages)
        throw new Error('Invalid destination');
      if (request === outlineRequest.current) go(index + 1);
    } catch {
      if (request === outlineRequest.current) setOutlineError(true);
    }
  };

  // Keep the painted page in place until PDF.js finishes the requested one.
  const pages = scroll
    ? Array.from({ length: doc.numPages }, (_, i) => i + 1)
    : renderedPage && renderedPage !== page
      ? [renderedPage, page]
      : [page];

  return (
    <section className="reader-pdf">
      <style>{textLayerStyles}</style>
      <ReaderToolbar
        scroll={scroll}
        settings={
          <>
            <Checkbox
              checked={scroll}
              onChange={(e) => {
                setRenderedPage(undefined);
                setScroll(e.target.checked);
                writeSetting('reader-scroll', String(e.target.checked));
              }}
            >
              {translate('Scroll through pages')}
            </Checkbox>
            {setting}
            <div className="reader-zoom">
              <Button
                aria-label={translate('Zoom out')}
                disabled={scale <= 0.5}
                onClick={() => zoom(-0.25)}
              >
                −
              </Button>{' '}
              <span>{Math.round(scale * 100)}%</span>{' '}
              <Button
                aria-label={translate('Zoom in')}
                disabled={scale >= 3}
                onClick={() => zoom(0.25)}
              >
                +
              </Button>
            </div>
          </>
        }
      >
        <div>
          <Button data-reader-turn="previous" onClick={() => go(page - 1)} disabled={page <= 1}>
            {translate('Previous')}
          </Button>{' '}
          <span>
            {translate('Page')} {page} {translate('of')} {doc.numPages}
          </span>{' '}
          <Button
            data-reader-turn="next"
            onClick={() => go(page + 1)}
            disabled={page >= doc.numPages}
          >
            {translate('Next')}
          </Button>
        </div>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const value = Number(pageInput);
            if (
              !pageInput.trim() ||
              !Number.isInteger(value) ||
              value < 1 ||
              value > doc.numPages
            ) {
              setPageError(true);

              return;
            }

            setPageError(false);
            go(value);
          }}
        >
          <label>
            {translate('Page number')}{' '}
            <Input
              type="number"
              min={1}
              max={doc.numPages}
              step={1}
              value={pageInput}
              aria-invalid={pageError}
              onChange={(event) => {
                setPageInput(event.target.value);
                setPageError(false);
              }}
            />
          </label>
          <Button htmlType="submit">{translate('Go to page')}</Button>
          {pageError && (
            <span role="alert">
              {translate('Enter a page between 1 and')} {doc.numPages}.
            </span>
          )}
        </form>

        {outline.length > 0 && (
          <Select
            aria-label={translate('Chapter')}
            placeholder={translate('Contents')}
            value={null}
            options={outlineOptions(outline)}
            popupClassName="reader-pdf-outline-popup"
            popupMatchSelectWidth={false}
            dropdownAlign={{ overflow: { adjustX: true, shiftX: true } }}
            dropdownStyle={{ width: 'min(36rem, calc(100vw - 24px))' }}
            virtual={false}
            onChange={(_, option) => {
              if (!Array.isArray(option) && option?.dest) void navigateOutline(option.dest);
            }}
          />
        )}
        {outlineError && <p role="alert">{translate('Could not open this section.')}</p>}
      </ReaderToolbar>
      <div ref={reader} className="reader-pdf-pages" data-fit-page={fitPage}>
        {pages.map((number) => (
          <PdfPage
            key={number}
            document={doc}
            number={number}
            hidden={!scroll && renderedPage !== undefined && number !== renderedPage}
            onRendered={scroll ? undefined : pageRendered}
            scale={scale}
            fitWidth={mobile || fitPage ? readerSize.width : 0}
            fitHeight={fitPage ? readerSize.height : 0}
            onVisible={scheduleVisible}
            quote={quote}
          />
        ))}
      </div>
    </section>
  );
}
