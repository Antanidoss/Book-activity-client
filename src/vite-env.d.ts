/// <reference types="vite/client" />

declare module 'jszip/lib/utils.js' {
  const utils: {
    delay(callback: (...args: any[]) => void, args: any[], context: unknown): void;
  };
  export default utils;
}

interface ImportMetaEnv {
  readonly VITE_SERVER_ADDRESS: string;
  readonly VITE_COVER_CDN_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
