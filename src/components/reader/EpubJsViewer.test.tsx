// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  validate: vi.fn(),
  get: vi.fn(),
  display: vi.fn(),
  enqueue: vi.fn((run: () => void) => run()),
  on: vi.fn(),
  generate: vi.fn(),
  destroy: vi.fn(),
  flow: vi.fn(),
  font: vi.fn(),
  content: vi.fn(),
  serialize: vi.fn(),
  report: vi.fn(),
  next: vi.fn(),
  renditionContent: vi.fn(),
  cfiFromPercentage: vi.fn(),
  highlight: vi.fn(),
  navigation: vi.fn(),
  toc: [] as any[],
}));
vi.mock('./epubAdapter', () => ({
  generateLocations: mocks.generate,
  validateArchive: mocks.validate,
  addLegacyMarkers: vi.fn(),
  protectChapter: (value: string) => value,
}));
vi.mock('epubjs', () => ({
  default: () => ({
    opened: Promise.resolve(),
    destroy: mocks.destroy,
    spine: {
      get: mocks.get,
      hooks: { content: { register: mocks.content }, serialize: { register: mocks.serialize } },
    },
    locations: {
      percentageFromCfi: () => 0.5,
      cfiFromPercentage: mocks.cfiFromPercentage,
    },
    loaded: { navigation: mocks.navigation() ?? Promise.resolve({ toc: mocks.toc }) },
    load: vi.fn(),
    renderTo: () => ({
      hooks: { content: { register: mocks.renditionContent } },
      display: mocks.display,
      q: { enqueue: mocks.enqueue },
      on: mocks.on,
      off: vi.fn(),
      once: vi.fn((_event: string, callback: () => void) => callback()),
      flow: mocks.flow,
      next: mocks.next,
      themes: { fontSize: mocks.font, select: vi.fn(), register: vi.fn() },
      reportLocation: mocks.report,
      location: { start: { cfi: 'current-cfi' } },
      annotations: { highlight: mocks.highlight },
    }),
  }),
}));
import BookViewer from './BookViewer';
import { epubFormat } from './EpubDocument';

const epubProps = {
  format: epubFormat,
  version: 'file',
  data: new ArrayBuffer(1),
  initialPosition: null,
  targetPosition: null,
  onLocation: vi.fn(),
};

test('opens and highlights the stored EPUB range', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  const location = 'epubcfi(/6/2!/4/2,/1:1,/1:5)';
  render(<BookViewer {...epubProps} quoteLocation={location} />);
  await waitFor(() => expect(mocks.display).toHaveBeenCalledWith(location));
  expect(mocks.highlight).toHaveBeenCalledWith(
    location,
    {},
    undefined,
    'quote-highlight',
    expect.any(Object),
  );
});

test('shows and navigates the position across the whole EPUB in scroll mode', async () => {
  localStorage.setItem('reader-scroll', 'true');
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  mocks.cfiFromPercentage.mockReturnValue('epubcfi(/6/8!/4/2)');
  const onLocation = vi.fn();
  render(<BookViewer {...epubProps} onLocation={onLocation} />);
  const progress = await screen.findByLabelText('Позиция в книге');
  await waitFor(() => expect(progress.getAttribute('aria-disabled')).toBe('false'));
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ start: { cfi: 'epubcfi(/6/4!/4/2)' } }));
  expect(progress.getAttribute('aria-valuenow')).toBe('50');
  fireEvent.keyDown(progress, { key: 'PageUp', keyCode: 33 });
  fireEvent.keyUp(progress, { key: 'PageUp', keyCode: 33 });
  await waitFor(() => expect(mocks.cfiFromPercentage).toHaveBeenCalledWith(0.502));
  await waitFor(() => expect(mocks.display).toHaveBeenCalledWith('epubcfi(/6/8!/4/2)'));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});
test('saves the first manual scroll after restoring an EPUB passage', async () => {
  localStorage.setItem('reader-scroll', 'true');
  mocks.display.mockResolvedValue(undefined);
  const initialPosition = 'epubcfi(/6/2!/4/2/1:120)';
  const onLocation = vi.fn();
  render(<BookViewer {...epubProps} initialPosition={initialPosition} onLocation={onLocation} />);
  await waitFor(() => expect(mocks.report).toHaveBeenCalled());
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ start: { cfi: 'epubcfi(/6/2!/4/2/1:100)' } }));
  expect(onLocation).toHaveBeenLastCalledWith(initialPosition, 0.5);
  const next = 'epubcfi(/6/2!/4/2/1:900)';
  act(() => relocated({ start: { cfi: next } }));
  expect(onLocation).toHaveBeenLastCalledWith(next, 0.5);
});

test('opens before indexing finishes and reports the latest location without saving a placeholder', async () => {
  let finish!: () => void;
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  mocks.display.mockResolvedValue(undefined);
  const onLocation = vi.fn();
  const onPosition = vi.fn();
  const view = render(
    <BookViewer {...epubProps} onLocation={onLocation} onPosition={onPosition} />,
  );
  await waitFor(() => expect(mocks.generate).toHaveBeenCalled());
  expect(mocks.display).toHaveBeenCalled();
  expect(document.querySelector('.reader-epub')?.getAttribute('data-opened')).toBe('true');
  const slider = await screen.findByLabelText('Позиция в книге');
  expect(slider.getAttribute('aria-disabled')).toBe('true');
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ atEnd: true, start: { cfi: 'epubcfi(/6/4!/4/2)' } }));
  expect(onLocation).not.toHaveBeenCalled();
  expect(onPosition).toHaveBeenCalledWith('epubcfi(/6/4!/4/2)');
  const position = 'epubcfi(/6/2!/4/2)';
  view.rerender(
    <BookViewer
      {...epubProps}
      onLocation={onLocation}
      onPosition={onPosition}
      targetPosition={{ position }}
    />,
  );
  await waitFor(() => expect(mocks.display).toHaveBeenCalledWith(position));
  mocks.report.mockClear();
  await act(async () => {
    finish();
  });
  expect(mocks.report).toHaveBeenCalled();
  expect(slider.getAttribute('aria-disabled')).toBe('false');
  act(() => relocated({ start: { cfi: position } }));
  expect(onLocation).toHaveBeenCalledWith(position, 0.5);
});
test('converts a saved old paragraph to CFI and preserves settings', async () => {
  const marker = document.createElement('span');
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  mocks.get.mockReturnValue({
    load: vi.fn().mockResolvedValue(undefined),
    document: { getElementById: () => marker },
    cfiFromElement: () => 'epubcfi(/6/2!/4/2)',
  });
  render(<BookViewer {...epubProps} initialPosition="epub:0:2" onLocation={vi.fn()} />);
  await waitFor(() => expect(mocks.display).toHaveBeenCalledWith('epubcfi(/6/2!/4/2)'));
  fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  expect(mocks.flow).toHaveBeenCalledWith('scrolled-continuous');
  const resized = mocks.on.mock.calls.find(([event]) => event === 'resized')![1];
  act(() => resized());
  await waitFor(() => expect(mocks.display).toHaveBeenLastCalledWith('current-cfi'));
  fireEvent.click(screen.getByLabelText('Прокрутка страниц'));
  await waitFor(() => expect(mocks.display).toHaveBeenLastCalledWith('current-cfi'));
  expect(localStorage.getItem('reader-epub-scroll')).toBe('false');
  expect(localStorage.getItem('reader-scroll')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Назад' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Вперёд' })).toBeNull();
});
test('waits for the current EPUB passage before switching back to pages', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  const position = 'epubcfi(/6/2!/4/2/1:17600)';
  render(<BookViewer {...epubProps} initialPosition={position} />);
  await waitFor(() => expect(mocks.report).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
  const scroll = screen.getByLabelText('Прокрутка страниц');
  fireEvent.click(scroll);
  await waitFor(() => expect(mocks.display).toHaveBeenCalledTimes(2));
  let resume!: () => void;
  mocks.enqueue.mockImplementationOnce((run) => {
    resume = run;
  });
  fireEvent.click(scroll);
  expect(mocks.flow).not.toHaveBeenCalledWith('paginated');
  act(() => resume());
  await waitFor(() => expect(mocks.display).toHaveBeenCalledTimes(3));
  expect(mocks.flow).toHaveBeenLastCalledWith('paginated');
  expect(mocks.display).toHaveBeenLastCalledWith(position);
});

test('does not overwrite a saved position when its old anchor cannot be found', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  mocks.get.mockReturnValue(null);
  const onLocation = vi.fn();
  render(<BookViewer {...epubProps} initialPosition="epub:8:2" onLocation={onLocation} />);
  await screen.findByText(/Не удалось восстановить позицию/);
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ start: { cfi: 'epubcfi(/6/2!/4/2)' } }));
  expect(onLocation).not.toHaveBeenCalled();
  fireEvent.click(document.querySelector<HTMLButtonElement>('[data-reader-turn="next"]')!);
  act(() => relocated({ start: { cfi: 'epubcfi(/6/2!/4/2)' } }));
  expect(onLocation).toHaveBeenCalled();
});

test('control wheel adjusts EPUB text size and prevents browser zoom', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  render(<BookViewer {...epubProps} />);
  await waitFor(() => expect(mocks.font).toHaveBeenCalled());
  const event = new WheelEvent('wheel', {
    ctrlKey: true,
    deltaY: -100,
    bubbles: true,
    cancelable: true,
  });
  act(() => window.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
  expect(screen.getByLabelText('Размер текста').getAttribute('aria-valuenow')).toBe('19');
});

test('control wheel inside an EPUB chapter changes its text size', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  render(<BookViewer {...epubProps} />);
  await waitFor(() => expect(mocks.renditionContent).toHaveBeenCalled());
  const chapter = document.implementation.createHTMLDocument();
  mocks.renditionContent.mock.calls[0][0]({ document: chapter });
  const event = new WheelEvent('wheel', { ctrlKey: true, deltaY: -1, cancelable: true });
  act(() => chapter.dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Настройки чтения' }));
  expect(screen.getByLabelText('Размер текста').getAttribute('aria-valuenow')).toBe('19');
});

test('dismisses selection when pressing inside an EPUB chapter', async () => {
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  const onSelectionClear = vi.fn();
  render(<BookViewer {...epubProps} onSelectionClear={onSelectionClear} />);
  await waitFor(() => expect(mocks.renditionContent).toHaveBeenCalledTimes(2));
  const chapter = document.implementation.createHTMLDocument();
  mocks.renditionContent.mock.calls[1][0]({ document: chapter });
  act(() => chapter.dispatchEvent(new Event('pointerdown')));
  expect(onSelectionClear).toHaveBeenCalledTimes(1);
});

test('shows chapters that arrive after the EPUB is already visible', async () => {
  let finish!: () => void;
  mocks.navigation.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve({ toc: [{ href: 'one.xhtml', label: 'Late chapter', subitems: [] }] });
    }),
  );
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  render(<BookViewer {...epubProps} />);
  await waitFor(() => expect(mocks.report).toHaveBeenCalled());
  mocks.report.mockClear();
  await act(async () => finish());
  expect(mocks.report).toHaveBeenCalledOnce();
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ start: { cfi: 'epubcfi(/6/2!/4/2)', href: 'one.xhtml' } }));
  expect(screen.getByText('Late chapter')).toBeTruthy();
});

test('updates the chapter selector as the reading location changes', async () => {
  mocks.toc = [
    { href: 'one.xhtml', label: 'Chapter one', subitems: [] },
    { href: 'two.xhtml', label: 'Chapter two', subitems: [] },
  ];
  mocks.validate.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
  mocks.display.mockResolvedValue(undefined);
  render(<BookViewer {...epubProps} />);
  await waitFor(() => expect(mocks.report).toHaveBeenCalled());
  const relocated = mocks.on.mock.calls.find(([event]) => event === 'relocated')![1];
  act(() => relocated({ start: { cfi: 'epubcfi(/6/4!/4/2)', href: 'two.xhtml' } }));
  expect(screen.getByText('Chapter two')).toBeTruthy();
});
