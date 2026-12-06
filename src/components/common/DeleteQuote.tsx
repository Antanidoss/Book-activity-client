import React, { useState } from 'react';
import { Button, Modal } from 'antd';
import { bookNoteApi, isBadStatusCode } from 'api';
import { translate } from 'app/language';

export default function DeleteQuote({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const [pending, setPending] = useState(false);

  return (
    <Button
      danger
      disabled={pending}
      onClick={() =>
        Modal.confirm({
          title: translate('Delete quote?'),
          okText: translate('Delete'),
          cancelText: translate('Cancel'),
          okButtonProps: { danger: true },
          onOk: async () => {
            setPending(true);
            try {
              const response = await bookNoteApi.deleteQuote(id);
              if (!isBadStatusCode(response.status) && response.data?.success !== false)
                onDeleted();
            } catch {
              /* The API interceptor reports errors. */
            } finally {
              setPending(false);
            }
          },
        })
      }
    >
      {translate('Delete quote')}
    </Button>
  );
}
