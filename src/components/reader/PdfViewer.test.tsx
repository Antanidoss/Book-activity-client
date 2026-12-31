// @vitest-environment jsdom
import { createRef, StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, afterEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getDocument: vi.fn(), TextLayer: vi.fn() }));
vi.mock('pdfjs-dist', () => ({
  getDocument: mocks.getDocument,
  PDFDataRangeTransport: class {
    onDataRange = vi.fn();
  },
  OutputScale: class {
    sx = 1;
    sy = 1;
    limitCanvas() {}
  },
  TextLayer: mocks.TextLayer,
  GlobalWorkerOptions: {},
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'worker' }));
import BookViewer from './BookViewer';
import type { PageSwipe } from './usePageTurnAnimation';
import { pdfFormat, quoteRange } from './PdfDocument';

const pdfProps = {
  format: pdfFormat,
  version: 'file',
  data: new ArrayBuffer(4),
  initialPosition: 'page:1',
  targetPosition: null,
  onLocation: () => {},
};

beforeEach(() => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
});

test('reconstructs a quote spanning PDF text spans and rejects invalid offsets', () => {
  const layer = document.createElement('div');
  layer.innerHTML = '<span>Hello </span><span>world</span>';
  expect(quoteRange(layer, 3, 9)?.toString()).toBe('lo wor');
  expect(quoteRange(layer, 3, 99)).toBeNull();
  expect(quoteRange(layer, 5, 5)).toBeNull();
});

test('starts PDF in continuous mode and remembers paginated reading separately', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 3 }), destroy() {} });
  const onLocation = vi.fn();
  const viewer = <BookViewer {...pdfProps} onLocation={onLocation} />;
  const first = render(viewer);
  await screen.findByText(/Страница.*из.*3/);
  expect(screen.getAllByRole('region')).toHaveLength(3);
  const position = screen.getByRole('slider', { name: 'Позиция в книге' });
  fireEvent.keyDown(position, { key: 'End', keyCode: 35 });
  expect(onLocation).not.toHaveBeenCalled();
  fireEvent.keyUp(position, { key: 'End', keyCode: 35 });
  expect(onLocation).toHaveBeenLastCalledWith('page:3', 1);
  fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
  const scroll = screen.getByLabelText('Прокрутка страниц');
  expect(scroll).toHaveProperty('checked', true);
  expect(screen.getByLabelText('Анимация перелистывания')).toHaveProperty('disabled', true);
  fireEvent.click(scroll);
  expect(localStorage.getItem('reader-scroll')).toBeNull();
  first.unmount();
  render(viewer);
  await screen.findByText(/Страница.*из.*3/);
  expect(screen.getAllByRole('region')).toHaveLength(1);
  const paginated = screen.getByRole('slider', { name: 'Позиция в книге' });
  fireEvent.keyDown(paginated, { key: 'ArrowRight', keyCode: 39 });
  fireEvent.keyUp(paginated, { key: 'ArrowRight', keyCode: 39 });
  expect(onLocation).toHaveBeenLastCalledWith('page:2', 2 / 3);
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
  render(<BookViewer {...pdfProps} quoteLocation="pdf:7:2:9" />);
  expect(await screen.findByText(/Страница.*7.*из.*10/)).toBeTruthy();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
test('transfers the original PDF only once in StrictMode', async () => {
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
    <StrictMode>
      <BookViewer {...pdfProps} />
    </StrictMode>,
  );
  expect(await screen.findByText(/Страница.*из.*2/)).toBeTruthy();
  expect(mocks.getDocument).toHaveBeenCalledOnce();
  expect(mocks.getDocument.mock.calls[0][0].data).toBe(pdfProps.data);
  expect(screen.queryByText('Не удалось открыть PDF.')).toBeNull();
});

test('fetches PDF ranges on demand, reports failures and cancels outstanding reads', async () => {
  const read = vi.fn().mockResolvedValueOnce(new ArrayBuffer(4)).mockRejectedValueOnce(new Error());
  const onRangeError = vi.fn();
  mocks.getDocument.mockReturnValue({ promise: new Promise(() => {}), destroy: vi.fn() });
  const viewer = render(
    <BookViewer {...pdfProps} range={{ length: 12, read }} onRangeError={onRangeError} />,
  );
  await waitFor(() => expect(mocks.getDocument).toHaveBeenCalledOnce());
  const options = mocks.getDocument.mock.calls[0][0];
  expect(options).toMatchObject({ disableAutoFetch: true, disableStream: true, rangeChunkSize: 4 });
  options.range.requestDataRange(4, 8);
  await waitFor(() => expect(options.range.onDataRange).toHaveBeenCalledWith(4, new Uint8Array(4)));
  options.range.requestDataRange(8, 12);
  await waitFor(() => expect(onRangeError).toHaveBeenCalledOnce());
  viewer.unmount();
  expect(read.mock.calls[1][2].aborted).toBe(true);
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
  const onLocation = vi.fn();
  const { rerender } = render(
    <BookViewer {...pdfProps} targetPosition={{ position: 'page:2' }} onLocation={onLocation} />,
  );
  await screen.findByText(/Страница.*из.*3/);
  expect(onLocation).toHaveBeenCalledTimes(1);
  expect(onLocation).toHaveBeenLastCalledWith('page:2', 2 / 3);
  rerender(
    <BookViewer {...pdfProps} targetPosition={{ position: 'page:2' }} onLocation={onLocation} />,
  );
  expect(onLocation).toHaveBeenCalledTimes(2);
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
  const onLocation = vi.fn();
  render(<BookViewer {...pdfProps} onLocation={onLocation} />);
  fireEvent.click(await screen.findByText(/Страница.*из.*10/));
  const input = await screen.findByLabelText('Номер страницы');
  fireEvent.change(input, { target: { value: '7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Перейти к странице' }));
  expect(onLocation).toHaveBeenLastCalledWith('page:7', 7 / 10);
  fireEvent.click(await screen.findByText(/Страница.*7.*из.*10/));
  fireEvent.change(input, { target: { value: '11' } });
  fireEvent.click(screen.getByRole('button', { name: 'Перейти к странице' }));
  expect(screen.getByRole('alert').textContent).toContain('от 1 до 10');
  expect(onLocation).toHaveBeenLastCalledWith('page:7', 7 / 10);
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
  localStorage.setItem('reader-scroll', 'false');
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
  const swipe = createRef<PageSwipe>();
  await act(async () => {
    render(<BookViewer {...pdfProps} swipe={swipe} />);
  });
  const view = document.querySelector<HTMLElement>('.reader-view')!;
  Object.defineProperty(view, 'clientWidth', { value: 320 });
  view.animate = vi.fn();
  const pages = document.querySelector<HTMLElement>('.reader-pdf-pages')!;
  await screen.findByText(/Страница.*из.*4/);
  const next = document.querySelector<HTMLButtonElement>('[data-reader-turn="next"]')!;
  const visiblePage = () => screen.getByRole('region').getAttribute('aria-label');
  const previous = document.querySelector<HTMLButtonElement>('[data-reader-turn="previous"]')!;
  await act(async () => next.click());
  await act(async () => {
    swipe.current!.move(150);
    expect(swipe.current!.commit(1)).toBe('previous');
    previous.click();
  });
  expect(pages.style.transform).toBe('');
  expect(visiblePage()).toBe('Страница 1');
  delete (view as Partial<HTMLElement>).animate;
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
  localStorage.setItem('reader-scroll', 'false');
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
  const onLocation = vi.fn();
  render(<BookViewer {...pdfProps} initialPosition="page:3" onLocation={onLocation} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  const zoom = await screen.findByRole('button', { name: 'Увеличить масштаб' });
  await waitFor(() => expect(viewport).toHaveBeenCalled());
  fireEvent.click(zoom);
  await waitFor(() =>
    expect(viewport).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 1.25 })),
  );
  await waitFor(() => expect(onLocation).toHaveBeenLastCalledWith('page:3', 3 / 10));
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
      {
        title: 'Part',
        dest: null,
        items: [
          { title: 'Глава', dest: 'chapter', items: [{ title: 'Введение', dest: [6], items: [] }] },
        ],
      },
      { title: 'External', dest: null, url: 'https://example.invalid', items: [] },
    ]),
    getDestination: vi.fn().mockResolvedValue([{ num: 5, gen: 0 }]),
    getPageIndex: vi.fn().mockResolvedValue(6),
  };
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve(document),
    destroy: () => Promise.resolve(),
  });
  const onLocation = vi.fn();
  render(<BookViewer {...pdfProps} onLocation={onLocation} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(screen.getByText('External'));
  fireEvent.click(screen.getByText('Part'));
  expect(document.getDestination).toHaveBeenCalledTimes(1);
  expect(document.getDestination).toHaveBeenCalledWith('chapter');
  expect(onLocation).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Глава', { selector: '.ant-select-item-option-content' }));
  await waitFor(() => expect(onLocation).toHaveBeenLastCalledWith('page:7', 7 / 10));
  expect(screen.getByText('Глава', { selector: '.ant-select-selection-item' })).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Глава' }));
  fireEvent.click(screen.getByText('Введение', { selector: '.ant-select-item-option-content' }));
  await waitFor(() =>
    expect(screen.getByText('Введение', { selector: '.ant-select-selection-item' })).toBeTruthy(),
  );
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
  const onLocation = vi.fn();
  render(<BookViewer {...pdfProps} onLocation={onLocation} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(
    screen.getByText('Broken chapter', { selector: '.ant-select-item-option-content' }),
  );
  expect((await screen.findByRole('alert')).textContent).toContain('Не удалось открыть раздел.');
  expect(onLocation).not.toHaveBeenCalled();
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
  const onLocation = vi.fn();
  render(<BookViewer {...pdfProps} onLocation={onLocation} />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Глава' }));
  fireEvent.click(
    screen.getByText('Slow chapter', { selector: '.ant-select-item-option-content' }),
  );
  fireEvent.click(document.querySelector<HTMLButtonElement>('[data-reader-turn="next"]')!);
  await act(async () => {
    finish([6]);
    await pending;
  });
  expect(onLocation).toHaveBeenLastCalledWith('page:2', 2 / 10);
});

test('exposes selectable text on the PDF page', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.cb(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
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
  render(<BookViewer {...pdfProps} />);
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
      observe(target: Element) {
        this.cb(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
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
  const { container } = render(<BookViewer {...pdfProps} />);
  expect(
    await screen.findByText('На этой странице нет доступного для выделения текста.'),
  ).toBeTruthy();
  expect(container.querySelector('canvas')).toBeTruthy();
});

test('works when localStorage is unavailable', async () => {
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
  render(<BookViewer {...pdfProps} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Увеличить масштаб' }));
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  expect(screen.getByText('100%')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  expect(screen.getByText('125%')).toBeTruthy();
});

test('sizes rotated PDF text using unrotated page dimensions', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.cb(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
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
  render(<BookViewer {...pdfProps} />);
  await waitFor(() => expect(layer).toBeTruthy());
  expect(layer.style.width).toBe('200px');
  expect(layer.style.height).toBe('300px');
});

test('cancels the previous text layer when changing zoom', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.cb(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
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
  render(<BookViewer {...pdfProps} />);
  await waitFor(() => expect(cancellations).toHaveLength(1));
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  fireEvent.click(screen.getByRole('button', { name: 'Увеличить масштаб' }));
  await waitFor(() => expect(cancellations).toHaveLength(2));
  expect(cancellations[0]).toHaveBeenCalledOnce();
});

test('virtualizes a long PDF and reports only changes of the upper visible page', async () => {
  type Callback = (entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[]) => void;
  const callbacks: Callback[] = [];
  const disconnect = vi.fn();
  const observe = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: Callback) {
        callbacks.push(cb);
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  const getPage = vi.fn(async (number: number) => ({
    getViewport: () => ({
      width: 600,
      height: number === 750 ? 1200 : 400,
      scale: 1.2,
      userUnit: 1,
    }),
    render: () => ({ promise: Promise.resolve(), cancel() {} }),
  }));
  mocks.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: 1000, getPage }),
    destroy() {},
  });
  const onLocation = vi.fn();
  const { container, rerender, unmount } = render(
    <BookViewer {...pdfProps} initialPosition="page:750" onLocation={onLocation} />,
  );
  await screen.findByText(/Страница.*750.*из.*1000/);
  const slot = (number: number) => document.getElementById('pdf-page-' + number)!;
  expect(callbacks).toHaveLength(1);
  expect(observe).toHaveBeenCalledWith(slot(750));
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(slot(750));
  const intersect = (...changes: number[]) =>
    act(async () => {
      callbacks[0](
        changes.map((number) => ({
          target: slot(Math.abs(number)),
          isIntersecting: number > 0,
        })),
      );
    });
  await intersect(751, 750);
  expect(onLocation).toHaveBeenLastCalledWith('page:750', 0.75);
  expect(slot(749).querySelector('canvas')).toBeTruthy();
  expect(slot(752).querySelector('canvas')).toBeTruthy();
  expect(container.querySelectorAll('canvas')).toHaveLength(4);
  expect(container.querySelectorAll('.reader-pdf-text')).toHaveLength(4);
  const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect');
  fireEvent.scroll(window);
  await intersect(-751);
  await intersect(751);
  expect(getPage.mock.calls.filter(([number]) => number === 751)).toHaveLength(1);
  await act(async () => new Promise(requestAnimationFrame));
  expect(measure.mock.calls.length).toBeLessThan(30);
  expect(onLocation).toHaveBeenCalledOnce();
  await intersect(-750);
  expect(onLocation).toHaveBeenLastCalledWith('page:751', 0.751);
  expect(slot(749).querySelector('canvas')).toBeNull();
  expect(slot(750).querySelector('canvas')).toBeTruthy();
  await intersect(-751, 4);
  expect(slot(750).querySelector('canvas')).toBeNull();
  expect(slot(750).style.height).toBe('1200px');
  expect(slot(751).style.height).toBe('400px');
  expect(onLocation).toHaveBeenLastCalledWith('page:4', 0.004);
  expect(container.querySelectorAll('canvas')).toHaveLength(3);
  rerender(
    <BookViewer
      {...pdfProps}
      initialPosition="page:750"
      targetPosition={{ position: 'page:1000' }}
      onLocation={onLocation}
    />,
  );
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(slot(1000));
  await intersect(-4, 1000);
  expect(onLocation).toHaveBeenLastCalledWith('page:1000', 1);
  expect(onLocation).toHaveBeenCalledTimes(4);
  expect(slot(1000).querySelector('canvas')).toBeTruthy();
  expect(callbacks).toHaveLength(1);
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});

test('control wheel zooms the PDF and prevents browser zoom', async () => {
  localStorage.setItem('reader-scroll', 'false');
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
  render(<BookViewer {...pdfProps} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Настройки чтения' }));
  await screen.findByText('100%');
  const event = new WheelEvent('wheel', {
    ctrlKey: true,
    deltaY: -100,
    bubbles: true,
    cancelable: true,
  });
  act(() => {
    window.dispatchEvent(event);
    window.dispatchEvent(event);
  });
  expect(event.defaultPrevented).toBe(true);
  expect(screen.getByText('150%')).toBeTruthy();
});
