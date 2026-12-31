import {
  defaultDesktopMargins,
  outlineOptions,
  type DocumentProps,
  type ReaderFormat,
} from './BookViewer';
import { Button, Input, Popover, type InputRef } from 'antd';
import { translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getDocument,
  GlobalWorkerOptions,
  PDFDataRangeTransport,
  OutputScale,
  TextLayer,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = worker;

const textLayerStyles = `
.reader-pdf-text { position:absolute; inset:0 auto auto 0; overflow:hidden; user-select:none; text-align:initial; line-height:1; letter-spacing:normal; word-spacing:normal; text-size-adjust:none; transform-origin:0 0; --min-font-size:1; --text-scale-factor:calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv:calc(1 / var(--min-font-size)); }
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

const outlineOptionsForPdf = (items: OutlineItem[]) =>
  outlineOptions(items, (item) => ({
    title: item.title,
    children: item.items,
    disabled: !item.dest,
  }));

async function destinationPage(doc: PDFDocumentProxy, destination: string | unknown[]) {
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
    index = await doc.getPageIndex(reference as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
  else throw new Error('Invalid destination');
  if (!Number.isInteger(index) || index < 0 || index >= doc.numPages)
    throw new Error('Invalid destination');

  return index + 1;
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

const estimatedPageHeight = 700;

function PdfPage({
  document,
  number,
  scale,
  fitWidth,
  fitHeight,
  scrollMargins,
  slot,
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
  scrollMargins?: number;
  slot?: HTMLElement;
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
  const [shouldRender, setShouldRender] = useState(hidden || !!slot);
  const [dimensions, setDimensions] = useState<{
    width: number;
    height: number;
    totalScale: number;
  }>();
  const [textMessage, setTextMessage] = useState<string | null>(null);
  const [renderError, setRenderError] = useState(false);
  const [painted, setPainted] = useState(false);
  React.useLayoutEffect(() => {
    if (painted || renderError) onRendered?.(number);
  }, [painted, renderError, number, onRendered]);
  React.useLayoutEffect(() => {
    if (!slot || !dimensions || !container.current) return;
    const element = container.current;
    if (slot.dataset.pan) element.scrollLeft = Number(slot.dataset.pan);
    const height = element.getBoundingClientRect().height || dimensions.height;
    const previous = slot.getBoundingClientRect();
    if (previous.height === height) return;
    const host = scrollMargins === undefined ? null : slot.closest<HTMLElement>('.reader-document');
    const viewport = host?.getBoundingClientRect();
    const offset = (viewport?.top ?? 0) - previous.top;
    const scrollTop = host?.scrollTop ?? window.scrollY;
    slot.style.height = height + 'px';
    if (offset > 1 && previous.height) {
      // Anchor the visible bottom edge when scrolling back, or the reading point on a tall page.
      const delta = height - previous.height;
      const shift =
        previous.bottom <= (viewport?.bottom ?? window.innerHeight)
          ? Math.max(-offset, delta)
          : (offset / previous.height) * delta;
      (host ?? window).scrollTo({ top: scrollTop + shift });
    }
  }, [slot, dimensions, scrollMargins]);
  useEffect(() => {
    if (hidden || slot) return;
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
  }, [number, onVisible, hidden, slot]);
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
    setPainted(false);
    if (shouldRender)
      document
        .getPage(number)
        .then((page) => {
          if (cancelled || !canvas.current) return;
          let pageScale = scale;
          if (fitWidth) {
            const { width, height } = page.getViewport({ scale: 1 });
            const fullWidth = fitWidth / width;
            const wholePage = fitHeight ? Math.min(fullWidth, fitHeight / height) : fullWidth;
            // Reducing scroll margins below the default expands the page to full width.
            pageScale *=
              scrollMargins !== undefined && scrollMargins < defaultDesktopMargins
                ? fullWidth + (wholePage - fullWidth) * (scrollMargins / defaultDesktopMargins)
                : wholePage;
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
            if (!cancelled) setPainted(true);
          });
        })
        .catch(() => {
          if (cancelled) return;
          setRenderError(true);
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
    scrollMargins,
    shouldRender,
    quotePage,
    quoteStart,
    quoteEndPage,
    quoteEnd,
  ]);

  return (
    <div
      ref={container}
      id={slot ? undefined : 'pdf-page-' + number}
      hidden={hidden}
      data-painted={hidden && painted ? true : undefined}
      aria-hidden={hidden || undefined}
      data-reader-page={hidden || slot ? undefined : number}
      data-reader-pan={slot ? true : undefined}
      onScroll={
        slot
          ? (event) => {
              slot.dataset.pan = String(event.currentTarget.scrollLeft);
            }
          : undefined
      }
      role={slot ? undefined : 'region'}
      style={{
        overflowX: 'auto',
        overscrollBehaviorX: 'none',
        touchAction: fitWidth && !fitHeight && scale <= 1 ? 'pan-y pinch-zoom' : 'auto',
      }}
      aria-label={slot ? undefined : translate('Page') + ' ' + number}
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
            minHeight: dimensions ? undefined : estimatedPageHeight,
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

export const pdfFormat: ReaderFormat = {
  name: 'pdf',
  Document: PdfDocument,
  defaultScroll: true,
  scrollLabel: 'Scroll through pages',
  size: (mobile, scroll) => ({
    key: !mobile && !scroll ? 'reader-pdf-page-scale' : 'reader-pdf-scale',
    defaultValue: 1,
    min: 0.5,
    max: 3,
    step: 0.25,
    label: 'Zoom',
    percent: true,
  }),
};

function PdfDocument({
  data,
  range,
  onRangeError,
  mobile = false,
  initialPosition,
  targetPosition,
  quoteLocation,
  onLocation,
  onSelection,
  onSelectionClear,
  scroll,
  size: scale,
  margins,
  animation: { prepare, play, preview, clear },
  children,
}: DocumentProps) {
  const selectPdf = () => {
    const selected = window.getSelection();
    if (!selected || !selected.rangeCount || !selected.toString().trim()) {
      onSelectionClear?.();

      return;
    }

    const range = selected.getRangeAt(0);
    const element = (node: Node | undefined) =>
      node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
    const layer = element(range.startContainer)?.closest('.reader-pdf-text');
    const page = layer?.closest<HTMLElement>('[data-reader-page]');
    const endLayer = element(range.endContainer)?.closest('.reader-pdf-text');
    const endPage = endLayer?.closest<HTMLElement>('[data-reader-page]');
    let location: string | undefined;
    if (layer && page && endLayer && endPage) {
      const prefix = range.cloneRange();
      prefix.selectNodeContents(layer);
      prefix.setEnd(range.startContainer, range.startOffset);
      const start = prefix.toString().length;
      const suffix = range.cloneRange();
      suffix.selectNodeContents(endLayer);
      suffix.setEnd(range.endContainer, range.endOffset);
      const end = suffix.toString().length;
      location =
        page === endPage
          ? `pdf:${page.dataset.readerPage}:${start}:${end}`
          : `pdf:${page.dataset.readerPage}:${start}:${endPage.dataset.readerPage}:${end}`;
    }

    onSelection?.(selected.toString(), range.getBoundingClientRect(), location);
  };

  const match = /^pdf:(\d+):(\d+):(\d+)(?::(\d+))?$/.exec(quoteLocation ?? '');
  const quote = match
    ? {
        page: Number(match[1]),
        start: Number(match[2]),
        endPage: Number(match[4] === undefined ? match[1] : match[3]),
        end: Number(match[4] ?? match[3]),
      }
    : null;
  const initialPage =
    quote && quote.page > 0 && Number.isSafeInteger(quote.page)
      ? quote.page
      : Math.max(1, Number(initialPosition?.replace('page:', '')) || 1);
  const reportedPage = useRef<number>();
  const onPage = React.useCallback(
    (page: number, total: number) => {
      reportedPage.current = page;
      onLocation('page:' + page, page / total);
    },
    [onLocation],
  );
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(initialPage);
  const [renderedPage, setRenderedPage] = useState<number>();
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [pageError, setPageError] = useState(false);
  const pageField = useRef<InputRef>(null);
  const [pageOpen, setPageOpen] = useState(false);
  const [outline, setOutline] = useState<ReturnType<typeof outlineOptionsForPdf>>([]);
  const [chapterPages, setChapterPages] = useState<number[]>([]);
  const [chosenChapter, setChosenChapter] = useState<{ value: string; page: number }>();
  const [outlineError, setOutlineError] = useState(false);
  const outlineRequest = useRef(0);
  const pageRef = useRef(page);
  pageRef.current = page;
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let task: ReturnType<typeof getDocument> | undefined;
    setError(false);
    const open = async () => {
      // StrictMode runs cleanup and mounts again before PDF.js can take ownership of the buffer.
      if (signal.aborted) return;
      try {
        if (range) {
          const transport = new PDFDataRangeTransport(range.length, new Uint8Array(data), true);
          transport.requestDataRange = (begin, end) => {
            void range
              .read(begin, end, signal)
              .then((bytes) => {
                if (!signal.aborted) transport.onDataRange(begin, new Uint8Array(bytes));
              })
              .catch(() => {
                if (!signal.aborted) onRangeError?.();
              });
          };

          task = getDocument({
            range: transport,
            rangeChunkSize: data.byteLength,
            disableStream: true,
            disableAutoFetch: true,
            enableXfa: false,
          });
        } else task = getDocument({ data, enableXfa: false });
        const value = await task.promise;
        if (!signal.aborted) setDoc(value);
      } catch {
        if (!signal.aborted) setError(true);
      }
    };

    queueMicrotask(open);

    return () => {
      controller.abort();
      void task?.destroy();
    };
  }, [data, range, onRangeError]);
  useEffect(() => {
    if (!doc) return;
    setRenderedPage(undefined);
    setPage(Math.max(1, Math.min(initialPage, doc.numPages)));
  }, [doc, initialPage]);
  useEffect(() => {
    setPageInput(String(page));
    setPageError(false);
  }, [page]);
  useEffect(() => {
    let live = true;
    const requests = outlineRequest;
    setOutline([]);
    setChapterPages([]);
    setChosenChapter(undefined);
    if (doc && typeof doc.getOutline === 'function') {
      doc
        .getOutline()
        .then(async (items) => {
          if (!live) return;
          const options = outlineOptionsForPdf(items ?? []);
          setOutline(options);
          // Resolve in the background without flooding PDF.js with concurrent requests.
          const pages: number[] = [];
          for (const { item } of options) {
            if (!live) return;
            pages.push(item.dest ? await destinationPage(doc, item.dest).catch(() => 0) : 0);
          }

          if (live) setChapterPages(pages);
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
    if (renderedPage === pageRef.current) play();
  }, [renderedPage, play]);
  const [readerSize, setReaderSize] = useState({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    const element = reader.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const width = contentRect.width;
      const height = mobile ? 0 : contentRect.height;
      setReaderSize((size) =>
        size.width === width && size.height === height ? size : { width, height },
      );
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [doc, mobile]);
  const visible = React.useCallback(
    (number: number) => {
      if (doc && number === pageRef.current) onPage(number, doc.numPages);
    },
    [doc, onPage],
  );
  // Stable, lightweight scroll targets keep navigation independent of PDF.js rendering.
  const slots = React.useMemo(
    () =>
      scroll && doc
        ? Array.from({ length: doc.numPages }, (_, index) => (
            <div
              key={index}
              id={'pdf-page-' + (index + 1)}
              data-reader-page={index + 1}
              role="region"
              aria-label={translate('Page') + ' ' + (index + 1)}
              style={{ height: estimatedPageHeight }}
            />
          ))
        : null,
    [doc, scroll],
  );
  const [renderSlots, setRenderSlots] = useState<HTMLElement[]>([]);
  React.useLayoutEffect(() => {
    if (!doc || !scroll || !reader.current) return;
    document
      .getElementById('pdf-page-' + Math.min(pageRef.current, doc.numPages))
      ?.scrollIntoView();
    const active = new Set<HTMLElement>();
    reportedPage.current = undefined;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const slot = entry.target as HTMLElement;
        if (entry.isIntersecting) active.add(slot);
        else active.delete(slot);
      }

      // Paint both neighbors before they enter view without counting them as read.
      const nearby = new Set(active);
      let top = Infinity;
      for (const slot of active) {
        top = Math.min(top, Number(slot.dataset.readerPage));
        const { previousElementSibling, nextElementSibling } = slot;
        if (previousElementSibling instanceof HTMLElement) nearby.add(previousElementSibling);
        if (nextElementSibling instanceof HTMLElement) nearby.add(nextElementSibling);
      }

      setRenderSlots([...nearby]);
      if (!Number.isFinite(top) || top === reportedPage.current) return;
      if (top !== pageRef.current) outlineRequest.current++;
      setPage(top);
      onPage(top, doc.numPages);
    });
    for (const slot of reader.current.children) observer.observe(slot);

    return () => {
      observer.disconnect();
      setRenderSlots([]);
    };
  }, [doc, scroll, onPage]);
  useEffect(() => {
    if (doc && targetPosition?.position.startsWith('page:')) {
      const target = Number(targetPosition.position.slice(5));
      if (!Number.isSafeInteger(target)) return;
      outlineRequest.current++;
      const next = Math.max(1, Math.min(doc.numPages, target));
      setPage(next);
      onPage(next, doc.numPages);
      if (scrollRef.current) document.getElementById(`pdf-page-${next}`)?.scrollIntoView();
    }
  }, [doc, targetPosition, onPage]);
  if (error || !doc)
    return children({ opened: false, status: error ? 'Could not open this PDF.' : undefined });

  const go = (n: number) => {
    setOutlineError(false);
    outlineRequest.current++;
    const next = Math.max(1, Math.min(doc.numPages, n));
    if (next === renderedPage) clear();
    else if (next !== page) prepare(next > page ? 'next' : 'previous', renderedPage);
    setPage(next);
    onPage(next, doc.numPages);
    if (scrollRef.current) document.getElementById(`pdf-page-${next}`)?.scrollIntoView();
  };

  const navigateOutline = async (value: string) => {
    const index = Number(value);
    const destination = outline[index]?.item.dest;
    if (!destination) return;
    const request = ++outlineRequest.current;
    setOutlineError(false);
    try {
      const target = chapterPages[index] || (await destinationPage(doc, destination));
      if (request === outlineRequest.current) {
        setChosenChapter({ value, page: target });
        go(target);
      }
    } catch {
      if (request === outlineRequest.current) setOutlineError(true);
    }
  };

  let current = -1;
  chapterPages.forEach((start, index) => {
    if (start && start <= page && start >= (chapterPages[current] ?? 0)) current = index;
  });

  // Keep the painted page in place until PDF.js finishes the requested one.
  const displayed = renderedPage ?? page;
  const adjacent = displayed !== page ? page : preview;
  const showPreview = preview && adjacent && adjacent !== displayed;
  const pages = adjacent && adjacent !== displayed ? [displayed, adjacent] : [displayed];
  const renderPage = (number: number, slot?: HTMLElement) => (
    <PdfPage
      key={number}
      document={doc}
      number={number}
      slot={slot}
      hidden={!scroll && number !== displayed}
      onRendered={!scroll && number === page ? pageRendered : undefined}
      scale={scale}
      fitWidth={readerSize.width}
      fitHeight={readerSize.height}
      scrollMargins={!mobile && scroll ? margins : undefined}
      onVisible={visible}
      quote={quote}
    />
  );

  return children({
    opened: true,
    status: outlineError ? 'Could not open this section.' : undefined,
    turn: (direction) => go(page + (direction === 'next' ? 1 : -1)),
    first: page <= 1,
    last: page >= doc.numPages,
    onScrollChange: () => setRenderedPage(undefined),
    chapters: outline,
    chapter:
      chosenChapter && (chosenChapter.page === page || chosenChapter.page === chapterPages[current])
        ? chosenChapter.value
        : outline[current]?.value,
    onChapter: navigateOutline,
    navigation: (
      <Popover
        trigger="click"
        open={pageOpen}
        afterOpenChange={(open) => {
          if (open) pageField.current?.focus({ preventScroll: true });
        }}
        onOpenChange={setPageOpen}
        content={
          <form
            className="reader-page-form"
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
              setPageOpen(false);
            }}
          >
            <label>
              {translate('Page number')}{' '}
              <Input
                ref={pageField}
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
        }
      >
        <Button aria-expanded={pageOpen}>
          {translate('Page')} {page} {translate('of')} {doc.numPages}
        </Button>
      </Popover>
    ),
    progress: {
      min: 1,
      max: doc.numPages,
      step: 1,
      value: page,
      format: (value) => translate('Page') + ' ' + value,
      onChange: go,
    },
    content: (
      <>
        <style>{textLayerStyles}</style>
        <div
          ref={reader}
          onMouseUp={selectPdf}
          onKeyUp={selectPdf}
          onTouchEnd={selectPdf}
          className="reader-pdf-pages"
          data-preview={showPreview ? (adjacent < displayed ? 'left' : 'right') : undefined}
        >
          {slots ?? pages.map((number) => renderPage(number))}
          {scroll &&
            renderSlots.map((slot) =>
              createPortal(renderPage(Number(slot.dataset.readerPage), slot), slot, slot.id),
            )}
        </div>
      </>
    ),
  });
}
