import { instanceAxios, ResponseType } from '../instanceAxios';
import { ActiveBookStatisticByDay, ActiveBooksStatistic } from './models';

export const activeBooksStatisticApi = {
  getActiveBooksStatistic(userId: string, calendarOnly = false) {
    return instanceAxios.get<ActiveBooksStatistic>(
      `/activeBookStatistic/getActiveBooksStatic?userId=${encodeURIComponent(userId)}${calendarOnly ? '&calendarOnly=true' : ''}`,
    );
  },
  getActiveBooksStatisticByDay(day: string, userId?: string, signal?: AbortSignal) {
    return instanceAxios.get<ResponseType<Array<ActiveBookStatisticByDay>>>(
      `/activeBookStatistic/getActiveBooksStatisticByDay?day=${day}&userId=${userId}`,
      { signal },
    );
  },
};

export * from './models';
