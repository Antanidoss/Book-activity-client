import { useState } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import GuidedTour from 'components/common/GuidedTour';
import { getTourStatus, setTourStatus } from 'app/tourStatus';
import { ROUT_PAGE_NAME } from 'common';
import { userSelectors, useAppSelector } from 'store';

const steps = [
  {
    selector: '[data-tour="search"] > :first-child',
    title: 'Найдите первую книгу',
    icon: <SearchOutlined />,
    text: 'Введите название, имя автора, ISBN или метку. Фильтры помогут подобрать книгу по категории и рейтингу.',
  },
  {
    selector: '[data-tour="add"]',
    title: 'Добавьте книгу',
    text: 'Выберите «Читать сейчас» для книг с текстом. Можно также загрузить свой файл, выбрать «Читаю самостоятельно» или отметить книгу как прочитанную.',
  },
  {
    selector: `[data-tour-nav="${ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS}"]`,
    title: 'Мои книги',
    text: 'Здесь собраны ваши книги. Продолжайте читать с нужной страницы, отмечайте прогресс и сохраняйте цитаты.',
  },
  {
    selector: `[data-tour-nav="${ROUT_PAGE_NAME.FEED}"]`,
    title: 'Лента читателей',
    text: 'Читайте посты других читателей, обсуждайте книги и делитесь своими впечатлениями.',
  },
];

export default function LibraryTour({ canAdd }: { canAdd: boolean }) {
  const user = useAppSelector(userSelectors.curUser);
  const [closed, setClosed] = useState(false);
  if (!user || closed || getTourStatus(user.id) !== 'pending') return null;

  return (
    <GuidedTour
      label="Знакомство с Book Activity"
      scrollPage
      tour={canAdd ? steps : steps.filter((_, i) => i !== 1)}
      close={() => {
        setTourStatus(user.id, 'seen');
        setClosed(true);
      }}
    />
  );
}
