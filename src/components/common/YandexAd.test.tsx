// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import YandexAd from './YandexAd';

afterEach(() => {
  cleanup();
  document.getElementById('yandex-ads-loader')?.remove();
  delete window.yaContextCb;
  delete window.Ya;
});

it('renders repeated instances of a block into distinct containers', () => {
  const renderAd = vi.fn();
  window.Ya = { Context: { AdvManager: { render: renderAd } } };
  render(
    <>
      <YandexAd blockId="R-A-20647493-4" placement="a" />
      <YandexAd blockId="R-A-20647493-4" placement="b" />
    </>,
  );
  window.yaContextCb?.forEach((callback) => callback());
  expect(renderAd).toHaveBeenCalledWith({
    blockId: 'R-A-20647493-4',
    renderTo: 'yandex_rtb_R-A-20647493-4-a',
    disableGrab: true,
  });
  expect(renderAd).toHaveBeenCalledWith({
    blockId: 'R-A-20647493-4',
    renderTo: 'yandex_rtb_R-A-20647493-4-b',
    disableGrab: true,
  });
});

it('loads the ad once in Strict Mode and renders again after returning to the catalogue', () => {
  const renderAd = vi.fn();
  window.Ya = { Context: { AdvManager: { render: renderAd } } };
  const first = render(
    <StrictMode>
      <YandexAd blockId="R-A-20647493-1" />
    </StrictMode>,
  );

  expect(
    document.querySelectorAll('script[src="https://yandex.ru/ads/system/context.js"]'),
  ).toHaveLength(1);
  window.yaContextCb?.forEach((callback) => callback());
  expect(renderAd).toHaveBeenCalledTimes(1);
  expect(renderAd).toHaveBeenCalledWith({
    blockId: 'R-A-20647493-1',
    renderTo: 'yandex_rtb_R-A-20647493-1',
    disableGrab: true,
  });

  first.unmount();
  window.yaContextCb = [];
  render(<YandexAd blockId="R-A-20647493-1" />);
  window.yaContextCb?.forEach((callback) => callback());
  expect(renderAd).toHaveBeenCalledTimes(2);
  expect(
    document.querySelectorAll('script[src="https://yandex.ru/ads/system/context.js"]'),
  ).toHaveLength(1);
});

it('does not render an ad after leaving the catalogue before the loader is ready', () => {
  const renderAd = vi.fn();
  window.Ya = { Context: { AdvManager: { render: renderAd } } };
  const { unmount } = render(<YandexAd blockId="R-A-20647493-1" />);
  unmount();
  window.yaContextCb?.forEach((callback) => callback());
  expect(renderAd).not.toHaveBeenCalled();
});
