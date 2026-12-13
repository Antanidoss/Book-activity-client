import { useEffect } from 'react';

declare global {
  interface Window {
    yaContextCb?: Array<() => void>;
    Ya?: {
      Context: {
        AdvManager: {
          render: (options: { blockId: string; renderTo: string; disableGrab: boolean }) => void;
        };
      };
    };
  }
}

export default function YandexAd({ blockId, placement }: { blockId: string; placement?: string }) {
  const containerId = `yandex_rtb_${blockId}${placement ? `-${placement}` : ''}`;
  useEffect(() => {
    let active = true;
    window.yaContextCb = window.yaContextCb || [];
    window.yaContextCb.push(() => {
      if (active)
        window.Ya?.Context.AdvManager.render({ blockId, renderTo: containerId, disableGrab: true });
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
  }, [blockId, containerId]);

  return <div id={containerId} />;
}
