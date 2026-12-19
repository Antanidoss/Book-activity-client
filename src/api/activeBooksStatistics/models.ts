export type ActiveBooksStatistic = {
  today?: string;
  books?: Array<{
    bookId: string;
    bookTitle: string;
    activeBookId?: string;
    readingPercentage?: number;
    dailyProgress?: Array<{ date: string; progress: number }>;
    progress: number;
    activeDays: number;
  }>;
  readingProgressCalendar?: Array<{ date: string; progress: number }>;
  averageProgressPerDay?: number;
  averageProgressPerWeek?: number;
  averageProgressPerMonth?: number;
  progressPerYear?: number;
};

export type ActiveBookStatisticByDay = {
  progress?: number;
  bookId?: string;
  bookTitle?: string;
  bookImageData?: string;
};
