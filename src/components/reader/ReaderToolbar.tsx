import { SettingOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { translate } from 'app/language';
import React, { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const ToolbarHost = createContext<{
  toolbar: HTMLDivElement | null;
  actions: HTMLDivElement | null;
  progress: HTMLDivElement | null;
}>({ toolbar: null, actions: null, progress: null });

export function ReaderOverlayContent({ children }: { children: ReactNode }) {
  const { toolbar: host } = useContext(ToolbarHost);

  return host ? createPortal(children, host) : <>{children}</>;
}

export function ReaderToolbar({
  children,
  settings,
  scroll,
}: {
  children: ReactNode;
  settings: ReactNode;
  scroll: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = translate('Reader settings');
  const { actions } = useContext(ToolbarHost);
  const button = (
    <Button
      className="reader-settings-button"
      icon={<SettingOutlined />}
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setOpen(true)}
    />
  );

  return (
    <ReaderOverlayContent>
      {actions ? createPortal(button, actions) : button}
      <div className="reader-viewer-toolbar" data-scroll={scroll}>
        {children}
      </div>
      <Modal
        title={label}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={380}
        centered
      >
        <div className="reader-settings">{settings}</div>
      </Modal>
    </ReaderOverlayContent>
  );
}
