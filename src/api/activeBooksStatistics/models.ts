export type ActiveBooksStatistic = {
  books?: Array<{
    bookId: string;
    bookTitle: string;
    activeBookId?: string;
    readingPercentage?: number;
    dailyProgress?: Array<{ date: string; progress: number }>;
    progress: number;
    countPagesRead: number;
    activeDays: number;
  }>;
  readingCalendar?: Array<NumberOfPagesReadPerDay>;
  readingProgressCalendar?: Array<{ date: string; progress: number }>;
  averageProgressPerDay?: number;
  averageProgressPerWeek?: number;
  averageProgressPerMonth?: number;
  progressPerYear?: number;
  averagePagesReadPerDay: number;
  averagePagesReadPerWeek: number;
  averagePagesReadPerMouth: number;
  numberPagesReadPerYear: number;
};

export type NumberOfPagesReadPerDay = {
  countPagesRead: number;
  date: string;
};

export type ActiveBookStatisticByDay = {
  progress?: number;
  bookId?: string;
  bookTitle?: string;
  bookImageData?: string;
  countPagesRead: number;
};
