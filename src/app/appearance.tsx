import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Button } from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { getTelegram } from '../telegram';

type Mode = 'light' | 'dark';
const storageKey = 'book-activity-theme';
const AppearanceContext = createContext({ mode: 'dark' as Mode, toggle: () => {} });
export const useAppearance = () => useContext(AppearanceContext);

function readPreference(): Mode {
  try {
    const saved = localStorage.getItem(storageKey);

    return saved === 'light' || saved === 'dark' ? saved : (getTelegram()?.colorScheme ?? 'dark');
  } catch {
    return 'dark';
  }
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState(readPreference);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mode === 'dark' ? '#17212b' : '#102542');
  }, [mode]);

  useEffect(() => {
    const syncPreference = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setMode(readPreference());
    };

    window.addEventListener('storage', syncPreference);

    return () => window.removeEventListener('storage', syncPreference);
  }, []);

  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // The selection still applies to this tab.
    }
  };

  return (
    <AppearanceContext.Provider value={{ mode, toggle }}>{children}</AppearanceContext.Provider>
  );
}

export function ThemeButton() {
  const { mode, toggle } = useAppearance();
  const label = 'Тёмная тема';

  return (
    <Button
      type="text"
      shape="circle"
      size="large"
      aria-label={label}
      title={label}
      aria-pressed={mode === 'dark'}
      icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
      onClick={toggle}
    />
  );
}
