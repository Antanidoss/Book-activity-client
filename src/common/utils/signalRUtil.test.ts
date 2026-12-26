import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const connection = {
    connectionId: 'first',
    on: vi.fn(),
    onreconnected: vi.fn(),
    onclose: vi.fn(),
    start: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  const builder = {
    withUrl: vi.fn(),
    withAutomaticReconnect: vi.fn(),
    build: vi.fn(() => connection),
  };
  builder.withUrl.mockReturnValue(builder);
  builder.withAutomaticReconnect.mockReturnValue(builder);

  return { connection, builder, setConnectionId: vi.fn(), error: vi.fn() };
});
vi.mock('@microsoft/signalr', () => ({
  HttpTransportType: { LongPolling: 4 },
  HubConnectionBuilder: vi.fn(function () {
    return mocks.builder;
  }),
}));
vi.mock('api', () => ({ SERVER_ADDRESS: 'http://server', setConnectionId: mocks.setConnectionId }));
vi.mock('antd', () => ({ message: { error: mocks.error } }));
import { signalRUtil } from './signalRUtil';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.connection.connectionId = 'first';
});

it('does not start a connection if the session ends while the module loads', async () => {
  const disconnect = signalRUtil.connectToUserNotificationHub(vi.fn());
  disconnect();
  await import('@microsoft/signalr');
  expect(mocks.connection.start).not.toHaveBeenCalled();
});

it('uses the cookie session without sending a client-selected identity and stops on cleanup', async () => {
  const disconnect = signalRUtil.connectToUserNotificationHub(vi.fn());
  await vi.waitFor(() => expect(mocks.connection.start).toHaveBeenCalledOnce());
  expect(mocks.builder.withUrl).toHaveBeenCalledWith('http://server/notificationsHub', {
    transport: 4,
  });
  expect(mocks.connection.send).not.toHaveBeenCalled();
  disconnect();
  await vi.waitFor(() => expect(mocks.connection.stop).toHaveBeenCalledOnce());
});

it('reports an initial connection failure', async () => {
  mocks.connection.start.mockRejectedValueOnce(new Error('offline'));
  signalRUtil.connectToUserNotificationHub(vi.fn());
  await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
});
