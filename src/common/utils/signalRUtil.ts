import { translate } from 'app/language';
import { message } from 'antd';
import { SERVER_ADDRESS } from 'api';
import { hubsApiConstants } from '../constants';
import { SignalRNotification } from '../models';

export const signalRUtil = {
  connectToUserNotificationHub: (
    onNotificationReceived: (notificationInfo: SignalRNotification) => void,
  ) => {
    let stopped = false;
    const started = import('@microsoft/signalr')
      .then(async (signalR) => {
        if (stopped) return;
        const connection = new signalR.HubConnectionBuilder()
          .withUrl(`${SERVER_ADDRESS}/${hubsApiConstants.NOTIFICATION_HUB_NAME}`, {
            transport: signalR.HttpTransportType.LongPolling,
          })
          .withAutomaticReconnect()
          .build();
        connection.on(hubsApiConstants.GET_NOTIFICATION, (data) =>
          onNotificationReceived(JSON.parse(data)),
        );
        connection.onclose(() => {
          if (!stopped)
            message.error(translate('Notifications disconnected. Reload to reconnect.'));
        });
        await connection.start();

        return connection;
      })
      .catch(() => {
        if (!stopped)
          message.error(translate('Could not connect notifications. Reload to reconnect.'));
      });

    return () => {
      stopped = true;
      void started.then((connection) => connection?.stop());
    };
  },
};
