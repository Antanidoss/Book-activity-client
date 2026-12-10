import { translate, useLanguage } from 'app/language';
import React, { useEffect, useState } from 'react';
import { Col, Divider } from 'antd';
import { Link } from 'react-router-dom';
import { activeBooksStatisticApi, ActiveBookStatisticByDay } from 'api';
import { CustomDrawer, CustomSpin } from 'commonComponents';

const StatisticsPerDay: React.FC<{
  day: string;
  userId?: string;
  show: boolean;
  onClose: () => void;
}> = (props) => {
  useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeBookStatisticsByDay, setActiveBookStatisticByDay] =
    useState<ActiveBookStatisticByDay[]>();
  const [month, day, year] = props.day.split('.').map(Number);

  useEffect(() => {
    if (props.show) {
      let active = true;
      setActiveBookStatisticByDay(undefined);
      setLoading(true);
      setError(false);
      activeBooksStatisticApi
        .getActiveBooksStatisticByDay(props.day, props.userId)
        .then((res) => {
          if (!active) return;
          setActiveBookStatisticByDay(res.data.result);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setLoading(false);
          setError(true);
        });

      return () => {
        active = false;
      };
    }
  }, [props.show, props.day, props.userId]);

  const statistics =
    activeBookStatisticsByDay !== undefined &&
    activeBookStatisticsByDay.some((statistics) => (statistics.progress ?? 0) > 0)
      ? activeBookStatisticsByDay
          .filter((statistics) => (statistics.progress ?? 0) > 0)
          .map((statistics) => {
            return (
              <Col
                key={statistics.bookId}
                style={{ fontSize: '15px', textAlign: 'center', marginBottom: '25px' }}
              >
                <Link to={`/book?bookId=${statistics.bookId}`}>{statistics.bookTitle}</Link>:{' '}
                {(statistics.progress ?? 0).toFixed(1)}% {translate('of this book')}
              </Col>
            );
          })
      : translate('On this day you have not read');

  return (
    <CustomDrawer onClose={props.onClose} open={props.show} direction="right" size={600}>
      {loading ? (
        <CustomSpin loading={loading} />
      ) : error ? (
        <div>{translate("Could not load this day's statistics. Close and try again.")}</div>
      ) : (
        <Col style={{ fontSize: '15px' }}>
          <Divider>
            {new Date(year, month - 1, day).toLocaleDateString(
              document.documentElement.lang === 'ru' ? 'ru-RU' : 'en-US',
              { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' },
            )}
          </Divider>
          {statistics}
        </Col>
      )}
    </CustomDrawer>
  );
};

export default StatisticsPerDay;
