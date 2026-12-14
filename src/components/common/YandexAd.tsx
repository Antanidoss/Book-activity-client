import { useEffect } from 'react';

declare global {
  interface Window {
    yaContextCb?: Array<() => void>;
    Ya?: {
      Context: {
        AdvManager: {
          render: (
            options: { blockId: string; renderTo: string; disableGrab: boolean },
            onNoFill?: () => void,
          ) => void;
        };
      };
    };
  }
}

export default function YandexAd({
  blockId,
  placement,
  onNoFill,
}: {
  blockId: string;
  placement?: string;
  onNoFill?: (blockId: string) => void;
}) {
  const containerId = `yandex_rtb_${blockId}${placement ? `-${placement}` : ''}`;
  useEffect(() => {
    let active = true;
    window.yaContextCb = window.yaContextCb || [];
    window.yaContextCb.push(() => {
      if (!active) return;
      const manager = window.Ya?.Context.AdvManager;
      const options = { blockId, renderTo: containerId, disableGrab: true };
      if (onNoFill) {
        manager?.render(options, () => {
          if (active) onNoFill(blockId);
        });
      } else {
        manager?.render(options);
      }
    });

    if (!document.getElementById('yandex-ads-loader')) {
      const script = document.createElement('script');
      script.id = 'yandex-ads-loader';
      script.src = 'https://yandex.ru/ads/system/context.js';
      script.async = true;
      document.head.appendChild(script);
    }

    return () => {
      active = false;
    };
  }, [blockId, containerId, onNoFill]);

  return <div id={containerId} />;
}
