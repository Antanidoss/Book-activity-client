import * as signalR from '@microsoft/signalr';
import { message } from 'antd';
import { SERVER_ADDRESS, setConnectionId } from 'api';
import { hubsApiConstants } from '../constants';
import { SignalRNotification } from '../models';

export const signalRUtil = {
  connectToUserNotificationHub: (
    currentUserId: string,
    onNotificationReceived: (notificationInfo: SignalRNotification) => void,
  ) => {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${SERVER_ADDRESS}/${hubsApiConstants.NOTIFICATION_HUB_NAME}`)
      .withAutomaticReconnect()
      .build();
    let stopped = false;
    const register = async () => {
      if (stopped || !connection.connectionId) return;
      setConnectionId(connection.connectionId);
      await connection.send(hubsApiConstants.SET_USER_INFO, connection.connectionId, currentUserId);
    };
    connection.on(hubsApiConstants.GET_NOTIFICATION, (data) => onNotificationReceived(JSON.parse(data)));
    connection.onreconnected(() => { void register().catch(() => message.error('Could not connect notifications.')); });
    connection.onclose(() => { if (!stopped) message.error('Notifications disconnected. Reload to reconnect.'); });
    const started = connection.start().then(register).catch(() => {
      if (!stopped) message.error('Could not connect notifications. Reload to reconnect.');
    });
    return () => {
      stopped = true;
      void started.then(() => connection.stop());
    };
  },
};
