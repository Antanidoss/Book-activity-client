import { translate, useLanguage } from 'app/language';
import React, { useState } from 'react';
import { Col, Tooltip } from 'antd';
import date from 'date-and-time';
import './styles.css';
import { ActiveBooksStatistic, NumberOfPagesReadPerDay } from 'api';
import StatisticsPerDay from './StatisticsPerDay';

const ReadingCalendarStatistic: React.FC<{ statistic: ActiveBooksStatistic; userId?: string }> = ({
  statistic,
  userId,
}) => {
  useLanguage();
  const [curDaySelected, setCurDaySelected] = useState('');
  const [showStatisticsPerDay, setShowStatisticsPerDay] = useState(false);

  const createCalendarStatistics = () => {
    const result: Array<JSX.Element> = [];
    const rowCount = 7;

    const now = new Date();
    const currentDate = new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    for (let i = 0; i < rowCount; i++) {
      result.push(
        <tr key={i} style={{ height: '10px' }}>
          {createRowStatistics(new Date(currentDate))}
        </tr>,
      );

      currentDate.setDate(currentDate.getDate() - 1);
    }

    return result.reverse();
  };

  const createRowStatistics = (currentDate: Date) => {
    const rowStatistics: Array<JSX.Element> = [];
    let numberOfPagesReadPerDay: NumberOfPagesReadPerDay | undefined;
    let formatDate: string;

    for (let j = 0; j < 52; j++) {
      formatDate = date.format(currentDate, 'DD-MM-YYYY');
      numberOfPagesReadPerDay = statistic.readingCalendar?.find((n) => n.date === formatDate);

      const dayLabel = document.documentElement.lang === 'ru'
        ? currentDate.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' })
        : currentDate.toDateString();
      let tooltipTitle: string;
      let backgroundColor: string;

      if (numberOfPagesReadPerDay === undefined) {
        tooltipTitle = `0 ${translate('pages read on')} ${dayLabel}`;
        backgroundColor = '#ebedf0';
      } else {
        tooltipTitle = `${numberOfPagesReadPerDay.countPagesRead} ${translate('pages read on')} ${dayLabel}`;
        backgroundColor = '#4096ff';
      }

      const formatDateForDayStatistic = date.format(currentDate, 'MM.DD.YYYY');

      rowStatistics.unshift(
        <Tooltip key={formatDate} title={tooltipTitle}>
          <td
            key={formatDate}
            data-date={formatDate}
            tabIndex={-1}
            onClick={() => onClickDayStatistics(formatDateForDayStatistic)}
            className="calendarReading-day"
            style={{ backgroundColor: backgroundColor }}
          />
        </Tooltip>,
      );

      currentDate.setDate(currentDate.getDate() - 7);
    }

    return rowStatistics;
  };

  const createMonthsLabels = () => {
    const result: Array<JSX.Element> = [];
    let colSpan: number;
    const now = new Date();
    const currentDate = new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const monthsCount = 12;

    for (let i = monthsCount - 1; i >= 0; i--) {
      colSpan = i < 4 ? 5 : 4;

      result.push(
        <td key={i} colSpan={colSpan} style={{ position: 'relative' }}>
          <span>{getMonthStrByNumber(date.addMonths(currentDate, -i).getMonth())}</span>
          <span aria-hidden style={{ position: 'absolute', top: '0' }} />
        </td>,
      );
    }

    return result;
  };

  const onClickDayStatistics = (day: string) => {
    setCurDaySelected(day);
    setShowStatisticsPerDay(!showStatisticsPerDay);
  };

  const getMonthStrByNumber = (monthNumber: number) =>
    translate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][monthNumber]);

  return (
    <>
      <Col style={{ textAlign: 'center', overflowX: 'auto' }}>
        <div style={{ width: '100%', maxWidth: '1000px', margin: '0 auto' }}>
          <div style={{ textAlign: 'left', paddingBottom: '10px' }}>
            {statistic.numberPagesReadPerYear}{' '}{translate('pages read in the last year')}
          </div>
          <table id="calendarStatistics-table">
            <thead>
              <tr style={{ height: '13px' }}>
                {createMonthsLabels()}
              </tr>
            </thead>
            <tbody>{createCalendarStatistics()}</tbody>
          </table>
        </div>
      </Col>

      <StatisticsPerDay
        day={curDaySelected}
        show={showStatisticsPerDay}
        userId={userId}
        onClose={() => {
          setShowStatisticsPerDay(false);
        }}
      />
    </>
  );
};

export default ReadingCalendarStatistic;
