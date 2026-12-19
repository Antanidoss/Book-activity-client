// @vitest-environment jsdom
import React, { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getDocument: vi.fn(), TextLayer: vi.fn() }));
vi.mock('pdfjs-dist', () => ({
  getDocument: mocks.getDocument,
  OutputScale: class {
    sx = 1;
    sy = 1;
    limitCanvas() {}
  },
  TextLayer: mocks.TextLayer,
  GlobalWorkerOptions: {},
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'worker' }));
import PdfViewer, { quoteRange } from './PdfViewer';

test('reconstructs a quote spanning PDF text spans and rejects invalid offsets', () => {
  const layer = document.createElement('div');
  layer.innerHTML = '<span>Hello </span><span>world</span>';
  expect(quoteRange(layer, 3, 9)?.toString()).toBe('lo wor');
  expect(quoteRange(layer, 3, 99)).toBeNull();
  expect(quoteRange(layer, 5, 5)).toBeNull();
});

test('opens the page stored with a PDF quote', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 10 }),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer
      data={new ArrayBuffer(1)}
      initialPage={1}
      targetPage={null}
      quoteLocation="pdf:7:2:9"
      onPage={() => {}}
    />,
  );
  expect(await screen.findByText(/Страница.*7.*из.*10/)).toBeTruthy();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
test('ignores cancellation of the first load in StrictMode', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  let rejectFirst!: (error: Error) => void;
  const first = new Promise((_, reject) => {
    rejectFirst = reject;
  });
  mocks.getDocument.mockReturnValueOnce({
    promise: first,
    destroy: () => {
      rejectFirst(new Error('cancelled'));

      return Promise.resolve();
    },
  });
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 2 }),
    destroy: () => Promise.resolve(),
  });
  render(
    <StrictMode>
      <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />
    </StrictMode>,
  );
  expect(await screen.findByText(/Страница.*из.*2/)).toBeTruthy();
  expect(screen.queryByText('Не удалось открыть PDF.')).toBeNull();
});

test('navigates again when the same saved note is selected twice', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 3 }),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  const data = new ArrayBuffer(4);
  const { rerender } = render(
    <PdfViewer data={data} initialPage={1} targetPage={{ page: 2 }} onPage={onPage} />,
  );
  await screen.findByText(/Страница.*из.*3/);
  expect(onPage).toHaveBeenCalledTimes(1);
  expect(onPage).toHaveBeenLastCalledWith(2, 3);
  rerender(<PdfViewer data={data} initialPage={1} targetPage={{ page: 2 }} onPage={onPage} />);
  expect(onPage).toHaveBeenCalledTimes(2);
});

test('jumps to an entered page and rejects out-of-range values', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 10 }),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={onPage} />);
  const input = await screen.findByLabelText('Номер страницы');
  fireEvent.change(input, { target: { value: '7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Перейти к странице' }));
  expect(onPage).toHaveBeenLastCalledWith(7, 10);
  fireEvent.change(input, { target: { value: '11' } });
  fireEvent.click(screen.getByRole('button', { name: 'Перейти к странице' }));
  expect(screen.getByRole('alert').textContent).toContain('от 1 до 10');
  expect(onPage).toHaveBeenLastCalledWith(7, 10);
});

function observePdfPages() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe() {
        this.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
}

test('ignores late PDF renders and replaces the old page if the requested page fails', async () => {
  observePdfPages();
  let finish!: () => void;
  const slowPage = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const pdf = {
    numPages: 4,
    async getPage(number: number) {
      if (number === 4) throw new Error('Unreadable page');

      return {
        getViewport: () => ({ width: 200, height: 300, scale: 1, userUnit: 1 }),
        render: () => ({ promise: number === 2 ? slowPage : Promise.resolve(), cancel() {} }),
      };
    },
  };
  mocks.getDocument.mockReturnValue({ promise: Promise.resolve(pdf), destroy() {} });
  await act(async () => {
    render(
      <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
    );
  });
  const next = await screen.findByRole('button', { name: 'Вперёд' });
  const visiblePage = () => screen.getByRole('region').getAttribute('aria-label');
  await act(async () => next.click());
  expect(visiblePage()).toBe('Страница 1');
  await act(async () => next.click());
  expect(visiblePage()).toBe('Страница 3');
  await act(async () => finish());
  expect(visiblePage()).toBe('Страница 3');
  await act(async () => next.click());
  expect(visiblePage()).toBe('Страница 4');
  expect(screen.getByRole('alert').textContent).toBe('Не удалось открыть эту позицию.');
});

test('zooms the page without changing reading position', async () => {
  observePdfPages();
  const viewport = vi.fn(({ scale }: { scale: number }) => ({ width: 100, height: 100, scale }));
  const getPage = vi.fn().mockResolvedValue({
    getViewport: viewport,
    render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
  });
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 10, getPage }),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={3} targetPage={null} onPage={onPage} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  const zoom = await screen.findByRole('button', { name: 'Увеличить масштаб' });
  await waitFor(() => expect(viewport).toHaveBeenCalled());
  fireEvent.click(zoom);
  await waitFor(() =>
    expect(viewport).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 1.25 })),
  );
  await waitFor(() => expect(onPage).toHaveBeenLastCalledWith(3, 10));
});

test('opens nested PDF outline destinations without following external links', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const document = {
    numPages: 10,
    getOutline: vi.fn().mockResolvedValue([
      { title: 'Part', dest: null, items: [{ title: 'Глава', dest: 'chapter', items: [] }] },
      { title: 'External', dest: null, url: 'https://example.invalid', items: [] },
    ]),
    getDestination: vi.fn().mockResolvedValue([{ num: 5, gen: 0 }]),
    getPageIndex: vi.fn().mockResolvedValue(6),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(document),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={onPage} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(screen.getByText('External'));
  fireEvent.click(screen.getByText('Part'));
  expect(document.getDestination).not.toHaveBeenCalled();
  expect(onPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Глава', { selector: '.ant-select-item-option-content' }));
  await waitFor(() => expect(onPage).toHaveBeenLastCalledWith(7, 10));
  expect(screen.getByText('Содержание')).toBeTruthy();
});

test('reports an invalid outline target without changing the page', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const pdf = {
    numPages: 10,
    getOutline: vi
      .fn()
      .mockResolvedValue([{ title: 'Broken chapter', dest: 'missing', items: [] }]),
    getDestination: vi.fn().mockResolvedValue(null),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={onPage} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(
    screen.getByText('Broken chapter', { selector: '.ant-select-item-option-content' }),
  );
  expect((await screen.findByRole('alert')).textContent).toContain('Не удалось открыть раздел.');
  expect(onPage).not.toHaveBeenCalled();
});

test('ignores an old outline lookup after the reader changes page', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  let finish!: (value: unknown[]) => void;
  const pending = new Promise<unknown[]>((resolve) => {
    finish = resolve;
  });
  const pdf = {
    numPages: 10,
    getOutline: vi.fn().mockResolvedValue([{ title: 'Slow chapter', dest: 'slow', items: [] }]),
    getDestination: vi.fn().mockReturnValue(pending),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={onPage} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(
    screen.getByText('Slow chapter', { selector: '.ant-select-item-option-content' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Вперёд' }));
  await act(async () => {
    finish([6]);
    await pending;
  });
  expect(onPage).toHaveBeenLastCalledWith(2, 10);
});

test('exposes selectable text on the PDF page', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe() {
        this.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  const renderText = vi.fn(function (
    this: { textContentItemsStr: string[]; render: () => Promise<void>; cancel: () => void },
    { container }: { container: HTMLElement },
  ) {
    this.textContentItemsStr = ['Selectable PDF text'];
    this.render = async () => {
      const span = document.createElement('span');
      span.textContent = 'Selectable PDF text';
      container.append(span);
    };

    this.cancel = vi.fn();
  });
  mocks.TextLayer.mockImplementation(renderText);
  const viewport = {
    width: 200,
    height: 300,
    scale: 1.2,
    userUnit: 1,
    rawDims: { pageWidth: 200, pageHeight: 300 },
  };
  const pdf = {
    numPages: 1,
    getPage: vi.fn().mockResolvedValue({
      getViewport: () => viewport,
      streamTextContent: () => ({}),
      render: () => ({ promise: Promise.resolve(), cancel() {} }),
    }),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  expect(await screen.findByText('Selectable PDF text')).toBeTruthy();
  expect(mocks.TextLayer).toHaveBeenCalled();
  const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
  expect(
    rules.some(
      (rule) =>
        rule.cssText.includes('.reader-pdf-text br::selection') &&
        rule.cssText.includes('background: transparent'),
    ),
  ).toBe(true);
});

test('keeps scanned pages readable when no selectable text exists', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe() {
        this.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  mocks.TextLayer.mockImplementation(function (this: {
    textContentItemsStr: string[];
    render: () => Promise<void>;
    cancel: () => void;
  }) {
    this.textContentItemsStr = [];
    this.render = async () => {};

    this.cancel = vi.fn();
  });
  const pdf = {
    numPages: 1,
    getPage: vi.fn().mockResolvedValue({
      getViewport: () => ({
        width: 200,
        height: 300,
        scale: 1.2,
        userUnit: 1,
        rawDims: { pageWidth: 200, pageHeight: 300 },
      }),
      streamTextContent: () => ({}),
      render: () => ({ promise: Promise.resolve(), cancel() {} }),
    }),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  const { container } = render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  expect(
    await screen.findByText('На этой странице нет доступного для выделения текста.'),
  ).toBeTruthy();
  expect(container.querySelector('canvas')).toBeTruthy();
});

test('works when localStorage is unavailable', async () => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 2 }),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Увеличить масштаб' }));
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  expect(screen.getByText('120%')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  expect(screen.getByText('125%')).toBeTruthy();
});

test('sizes rotated PDF text using unrotated page dimensions', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe() {
        this.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  let layer!: HTMLElement;
  mocks.TextLayer.mockImplementation(function (
    this: { textContentItemsStr: string[]; render: () => Promise<void>; cancel: () => void },
    options: { container: HTMLElement },
  ) {
    layer = options.container;
    this.textContentItemsStr = ['rotated'];
    this.render = async () => {};

    this.cancel = vi.fn();
  });
  const viewport = { width: 300, height: 200, scale: 1.2, userUnit: 1, rotation: 90 };
  const pdf = {
    numPages: 1,
    getPage: vi.fn().mockResolvedValue({
      getViewport: () => viewport,
      streamTextContent: () => ({}),
      render: () => ({ promise: Promise.resolve(), cancel() {} }),
    }),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  await waitFor(() => expect(layer).toBeTruthy());
  expect(layer.style.width).toBe('200px');
  expect(layer.style.height).toBe('300px');
});

test('cancels the previous text layer when changing zoom', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe() {
        this.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  const cancellations: ReturnType<typeof vi.fn>[] = [];
  mocks.TextLayer.mockImplementation(function (this: {
    textContentItemsStr: string[];
    render: () => Promise<void>;
    cancel: () => void;
  }) {
    this.textContentItemsStr = ['text'];
    this.render = async () => {};

    this.cancel = vi.fn();
    cancellations.push(this.cancel as ReturnType<typeof vi.fn>);
  });
  const pdf = {
    numPages: 1,
    getPage: vi.fn().mockResolvedValue({
      getViewport: ({ scale }: { scale: number }) => ({
        width: 200,
        height: 300,
        scale,
        userUnit: 1,
        rotation: 0,
      }),
      streamTextContent: () => ({}),
      render: () => ({ promise: Promise.resolve(), cancel() {} }),
    }),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  await waitFor(() => expect(cancellations).toHaveLength(1));
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  fireEvent.click(screen.getByRole('button', { name: 'Увеличить масштаб' }));
  await waitFor(() => expect(cancellations).toHaveLength(2));
  expect(cancellations[0]).toHaveBeenCalledOnce();
});

test('keeps the measured height after a PDF page leaves the viewport', async () => {
  localStorage.setItem('reader-scroll', 'true');
  const callbacks: IntersectionObserverCallback[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  const pdf = {
    numPages: 1,
    getPage: vi.fn().mockResolvedValue({
      getViewport: () => ({ width: 600, height: 1200, scale: 1.2, userUnit: 1, rotation: 0 }),
      streamTextContent: () => ({}),
      render: () => ({ promise: Promise.resolve(), cancel() {} }),
    }),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(pdf),
    destroy: () => Promise.resolve(),
  });
  const { container } = render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  await screen.findByText(/Страница.*из.*1/);
  act(() =>
    callbacks[0](
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  await waitFor(() =>
    expect((container.querySelector('canvas')?.parentElement as HTMLElement).style.height).toBe(
      '1200px',
    ),
  );
  act(() =>
    callbacks[0](
      [{ isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  expect((container.querySelector('canvas')?.parentElement as HTMLElement).style.height).toBe(
    '1200px',
  );
});

test('tracks the upper visible PDF page rather than the last observer callback', async () => {
  localStorage.setItem('reader-scroll', 'true');
  const callbacks: IntersectionObserverCallback[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({
      numPages: 2,
      getPage: vi.fn().mockRejectedValue(new Error('test')),
    }),
    destroy: () => Promise.resolve(),
  });
  const onPage = vi.fn();
  render(<PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={onPage} />);
  await screen.findByText(/Страница.*из.*2/);
  const first = screen.getByRole('region', { name: 'Страница 1' });
  const second = screen.getByRole('region', { name: 'Страница 2' });
  vi.spyOn(first, 'getBoundingClientRect').mockReturnValue({ top: -200, bottom: 400 } as DOMRect);
  vi.spyOn(second, 'getBoundingClientRect').mockReturnValue({ top: 400, bottom: 1000 } as DOMRect);
  act(() =>
    callbacks[1](
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  await waitFor(() => expect(onPage).toHaveBeenLastCalledWith(1, 2));
});

test('control wheel zooms the PDF and prevents browser zoom', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 2 }),
    destroy: () => Promise.resolve(),
  });
  render(
    <PdfViewer data={new ArrayBuffer(4)} initialPage={1} targetPage={null} onPage={() => {}} />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  await screen.findByText('100%');
  const event = new WheelEvent('wheel', {
    ctrlKey: true,
    deltaY: -100,
    bubbles: true,
    cancelable: true,
  });
  act(() => window.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  expect(screen.getByText('125%')).toBeTruthy();
});
