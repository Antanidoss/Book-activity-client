import { translate } from 'app/language';
import * as signalR from '@microsoft/signalr';
import { message } from 'antd';
import { SERVER_ADDRESS } from 'api';
import { hubsApiConstants } from '../constants';
import { SignalRNotification } from '../models';

export const signalRUtil = {
  connectToUserNotificationHub: (
    onNotificationReceived: (notificationInfo: SignalRNotification) => void,
  ) => {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${SERVER_ADDRESS}/${hubsApiConstants.NOTIFICATION_HUB_NAME}`, {
        transport: signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect()
      .build();
    let stopped = false;
    connection.on(hubsApiConstants.GET_NOTIFICATION, (data) =>
      onNotificationReceived(JSON.parse(data)),
    );
    connection.onclose(() => {
      if (!stopped) message.error(translate('Notifications disconnected. Reload to reconnect.'));
    });
    const started = connection.start().catch(() => {
      if (!stopped)
        message.error(translate('Could not connect notifications. Reload to reconnect.'));
    });

    return () => {
      stopped = true;
      void started.then(() => connection.stop());
    };
  },
};
