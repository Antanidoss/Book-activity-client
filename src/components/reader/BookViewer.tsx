import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Checkbox, Select, Slider, Spin } from 'antd';
import { translate } from 'app/language';
import { createPortal } from 'react-dom';
import { ReaderOverlayContent, ReaderToolbar, ToolbarHost } from './ReaderToolbar';
import { readSetting, writeSetting } from './readerSettings';
import { usePageTurnAnimation, type PageSwipe } from './usePageTurnAnimation';
import type { ReaderFile } from './api';

const maxMargins = 10;
export const defaultDesktopMargins = 2;

type BookProps = ReaderFile & {
  fileName?: string;
  onRangeError?: () => void;
  version: string;
  mobile?: boolean;
  swipe?: React.Ref<PageSwipe>;
  initialPosition: string | null;
  quoteLocation?: string | null;
  targetPosition: { position: string } | null;
  onLocation: (position: string, fraction: number) => void;
  onPosition?: (position: string) => void;
  onSelection?: (text: string, rect: DOMRect, location?: string, source?: Document) => void;
  onDocument?: (doc: Document) => void;
  onSelectionClear?: () => void;
};

type Chapter = { value: string; label: string; disabled?: boolean };
type ViewerState = {
  opened: boolean;
  status?: string;
  content?: ReactNode;
  turn?: (direction: 'next' | 'previous') => void;
  first?: boolean;
  last?: boolean;
  navigation?: ReactNode;
  settings?: ReactNode;
  chapters?: Chapter[];
  chapter?: string;
  onChapter?: (value: string) => void;
  progress?: {
    disabled?: boolean;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
    format: (value: number) => string;
  };
  onScrollChange?: () => void;
};

export type DocumentProps = BookProps & {
  scroll: boolean;
  margins: number;
  size: number;
  onWheel: (event: WheelEvent) => void;
  animation: ReturnType<typeof usePageTurnAnimation>;
  children: (state: ViewerState) => ReactNode;
};

export type ReaderFormat = {
  name: string;
  Document: React.ComponentType<DocumentProps>;
  defaultScroll: boolean;
  scrollLabel: string;
  size: (
    mobile: boolean,
    scroll: boolean,
  ) => {
    key: string;
    defaultValue: number;
    min: number;
    max: number;
    step: number;
    label: string;
    percent?: boolean;
  };
};

export function outlineOptions<T>(
  items: T[],
  describe: (item: T) => { title: string; children?: T[]; value?: string; disabled?: boolean },
) {
  const options: (Chapter & { item: T })[] = [];
  const visit = (nodes: T[], depth: number) => {
    for (const item of nodes) {
      const { title, children, value, disabled } = describe(item);
      options.push({
        item,
        value: value ?? String(options.length),
        label: '　'.repeat(depth) + (title || translate('Untitled')),
        disabled,
      });
      if (children?.length) visit(children, depth + 1);
    }
  };

  visit(items, 0);

  return options;
}

function PositionSlider({
  progress,
  disabled,
}: {
  progress: NonNullable<ViewerState['progress']>;
  disabled: boolean;
}) {
  const [preview, setPreview] = useState<number>();
  const { progress: host } = React.useContext(ToolbarHost);

  // Scrolling the document during a drag would change the slider's touch coordinates.
  const control = (
    <>
      <Slider
        className="reader-progress"
        min={progress.min}
        max={progress.max}
        step={progress.step}
        ariaLabelForHandle={translate('Book position')}
        ariaValueTextFormatterForHandle={progress.format}
        tooltip={{ formatter: (value) => progress.format(value ?? progress.value) }}
        value={preview ?? progress.value}
        disabled={disabled}
        onChange={setPreview}
        onChangeComplete={(value) => {
          setPreview(undefined);
          if (value !== progress.value) progress.onChange(value);
        }}
      />
      <span
        style={{ minWidth: `${progress.format(progress.max).length + 1}ch`, textAlign: 'right' }}
      >
        {progress.format(preview ?? progress.value)}
      </span>
    </>
  );

  return host ? createPortal(control, host) : control;
}

export default function BookViewer({
  format,
  children,
  ...props
}: BookProps & { format: ReaderFormat; children?: (hasSlider: boolean) => ReactNode }) {
  const scrollKey = 'reader-' + format.name + '-scroll';
  const [scroll, setScroll] = useState(() => {
    const saved = readSetting(scrollKey, readSetting('reader-scroll'));

    return saved === 'true' || (saved !== 'false' && format.defaultScroll);
  });
  const animation = usePageTurnAnimation(scroll, props.swipe);
  const marginKey = 'reader-' + format.name + '-margins';
  const [savedMargins, setMargins] = useState(() => {
    const saved = Number(readSetting(marginKey, '-1'));

    return Number.isInteger(saved) && saved >= 0 && saved <= maxMargins ? saved : undefined;
  });
  const margins = savedMargins ?? (props.mobile ? 0 : defaultDesktopMargins);
  const isEpub = format.name === 'epub';
  const layoutLabel = translate(isEpub ? 'Text width' : 'Margins');
  const { Document } = format;
  const { key, defaultValue, min, max, step, label, percent } = format.size(!!props.mobile, scroll);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const saved = sizes[key] ?? Number(readSetting(key));
  const size = saved >= min && saved <= max ? saved : defaultValue;
  const changeSize = (value: number) => {
    const next = Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
    zoom.current.size = next;
    setSizes((current) => ({ ...current, [key]: next }));
    writeSetting(key, String(next));
  };

  const zoom = useRef({ size, step, changeSize });
  zoom.current = { size, step, changeSize };
  const onWheel = React.useCallback((event: WheelEvent) => {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    const { size, step, changeSize } = zoom.current;
    changeSize(size + (event.deltaY < 0 ? step : -step));
  }, []);
  useEffect(() => {
    window.addEventListener('wheel', onWheel, { passive: false });

    return () => window.removeEventListener('wheel', onWheel);
  }, [onWheel]);
  const sizeLabel = translate(label);
  const sizeSlider = (
    <Slider
      ariaLabelForHandle={sizeLabel}
      min={min}
      max={max}
      step={percent ? 0.01 : step}
      value={size}
      onChange={changeSize}
      tooltip={
        percent ? { formatter: (value) => Math.round((value ?? size) * 100) + '%' } : undefined
      }
    />
  );

  return (
    <Document
      {...props}
      scroll={scroll}
      margins={margins}
      size={size}
      animation={animation}
      onWheel={onWheel}
    >
      {({
        opened,
        status,
        content,
        turn,
        first,
        last,
        navigation,
        settings,
        chapters,
        chapter,
        onChapter,
        progress,
        onScrollChange,
      }) => (
        <section className={'reader-' + format.name} data-opened={opened}>
          {opened && children?.(!!progress && progress.max > progress.min)}
          {turn && (
            <ReaderToolbar
              scroll={scroll}
              empty={!chapters?.length && !navigation}
              settings={
                <>
                  <Checkbox
                    checked={scroll}
                    onChange={({ target }) => {
                      onScrollChange?.();
                      setScroll(target.checked);
                      writeSetting(scrollKey, String(target.checked));
                    }}
                  >
                    {translate(format.scrollLabel)}
                  </Checkbox>
                  {animation.setting}
                  {settings}
                  <div className="reader-font-size">
                    <span>{sizeLabel}</span>
                    {percent ? (
                      <div className="reader-zoom">
                        <Button
                          aria-label={translate('Zoom out')}
                          disabled={size <= min}
                          onClick={() => changeSize(size - step)}
                        >
                          −
                        </Button>
                        {sizeSlider}
                        <span>{Math.round(size * 100)}%</span>
                        <Button
                          aria-label={translate('Zoom in')}
                          disabled={size >= max}
                          onClick={() => changeSize(size + step)}
                        >
                          +
                        </Button>
                      </div>
                    ) : (
                      sizeSlider
                    )}
                  </div>
                  <div>
                    <span>{layoutLabel}</span>
                    <Slider
                      ariaLabelForHandle={layoutLabel}
                      max={maxMargins}
                      value={isEpub ? maxMargins - margins : margins}
                      onChange={(value) => {
                        const nextMargins = isEpub ? maxMargins - value : value;
                        setMargins(nextMargins);
                        writeSetting(marginKey, String(nextMargins));
                      }}
                    />
                    <div className="reader-range-labels">
                      <span>{translate(isEpub ? 'Narrow' : 'No margins')}</span>
                      <span>{translate(isEpub ? 'Full width' : 'Wide')}</span>
                    </div>
                  </div>
                </>
              }
            >
              <Button
                hidden
                aria-hidden="true"
                tabIndex={-1}
                style={{ display: 'none' }}
                data-reader-turn="previous"
                disabled={!opened || first}
                onClick={() => turn('previous')}
              >
                {translate('Previous')}
              </Button>
              {!!chapters?.length && (
                <Select
                  size="large"
                  aria-label={translate('Chapter')}
                  placeholder={translate('Contents')}
                  value={chapter ?? null}
                  disabled={!opened}
                  options={chapters}
                  onSelect={onChapter}
                  popupClassName="reader-outline-popup"
                  popupMatchSelectWidth={false}
                  dropdownAlign={{ overflow: { adjustX: true, shiftX: true } }}
                  dropdownStyle={{ width: 'min(36rem, calc(100vw - 24px))' }}
                  virtual={false}
                />
              )}
              {navigation}
              <Button
                hidden
                aria-hidden="true"
                tabIndex={-1}
                style={{ display: 'none' }}
                data-reader-turn="next"
                disabled={!opened || last}
                onClick={() => turn('next')}
              >
                {translate('Next')}
              </Button>
            </ReaderToolbar>
          )}
          {(!opened || status) && (
            <ReaderOverlayContent>
              <div className="reader-status" role={status ? 'alert' : 'status'}>
                {status ? translate(status) : <Spin aria-label={translate('Loading…')} />}
              </div>
            </ReaderOverlayContent>
          )}
          <div
            ref={animation.view}
            className="reader-view"
            data-scroll={scroll}
            data-borderless={margins === 0}
            style={{ '--margins': margins } as React.CSSProperties}
          >
            {content}
            {progress && progress.max > progress.min && (
              <PositionSlider progress={progress} disabled={!opened || !!progress.disabled} />
            )}
          </div>
        </section>
      )}
    </Document>
  );
}
