import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const connection = {
    connectionId: 'first', on: vi.fn(), onreconnected: vi.fn(), onclose: vi.fn(),
    start: vi.fn().mockResolvedValue(undefined), send: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  const builder = { withUrl: vi.fn(), withAutomaticReconnect: vi.fn(), build: vi.fn(() => connection) };
  builder.withUrl.mockReturnValue(builder);
  builder.withAutomaticReconnect.mockReturnValue(builder);
  return { connection, builder, setConnectionId: vi.fn(), error: vi.fn() };
});
vi.mock('@microsoft/signalr', () => ({ HubConnectionBuilder: vi.fn(function () { return mocks.builder; }) }));
vi.mock('api', () => ({ SERVER_ADDRESS: 'http://server', setConnectionId: mocks.setConnectionId }));
vi.mock('antd', () => ({ message: { error: mocks.error } }));
import { signalRUtil } from './signalRUtil';

beforeEach(() => { vi.clearAllMocks(); mocks.connection.connectionId = 'first'; });

it('registers the user again after reconnection and stops on cleanup', async () => {
  const disconnect = signalRUtil.connectToUserNotificationHub('user', vi.fn());
  await vi.waitFor(() => expect(mocks.connection.send).toHaveBeenCalledOnce());
  mocks.connection.connectionId = 'second';
  mocks.connection.onreconnected.mock.calls[0][0]();
  await vi.waitFor(() => expect(mocks.setConnectionId).toHaveBeenLastCalledWith('second'));
  expect(mocks.connection.send).toHaveBeenCalledTimes(2);
  disconnect();
  await vi.waitFor(() => expect(mocks.connection.stop).toHaveBeenCalledOnce());
});

it('reports an initial connection failure', async () => {
  mocks.connection.start.mockRejectedValueOnce(new Error('offline'));
  signalRUtil.connectToUserNotificationHub('user', vi.fn());
  await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
});
