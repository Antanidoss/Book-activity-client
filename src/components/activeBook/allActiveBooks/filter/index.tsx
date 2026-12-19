import { SearchOutlined } from '@ant-design/icons';
import { Grid, Input, Select } from 'antd';
import { translate } from 'app/language';
import { ActiveBookFilterType, isActiveBookDefaultFilter, SortBy } from 'common';
import MobileBookFilters from 'commonComponents/MobileBookFilters';
import styles from 'commonComponents/BookFilters.module.css';
import { useEffect, useState } from 'react';
import {
  activeBookSelectors,
  clearActiveBookFilter,
  updateActiveBookFilter,
  useAppDispatch,
  useAppSelector,
} from 'store';

const sortOptions = [
  { value: SortBy.CreateDateDescending, label: translate('Creation time descending') },
  { value: SortBy.CreateDate, label: translate('By ascending time of creation') },
  { value: SortBy.UpdateDateDescending, label: translate('Descending update time') },
];

function ShelfControls({
  filter,
  update,
  mobile,
}: {
  filter: ActiveBookFilterType;
  update: (patch: Partial<ActiveBookFilterType>) => void;
  mobile?: boolean;
}) {
  const search = (
    <Input
      type="search"
      size="large"
      prefix={<SearchOutlined />}
      aria-label={translate('Book title')}
      placeholder={translate('Input book title')}
      allowClear
      value={filter.bookTitle ?? ''}
      onChange={(event) => update({ bookTitle: event.target.value })}
    />
  );
  const sort = (
    <Select
      aria-label={translate('Sort by')}
      size="large"
      className={mobile ? undefined : styles.sort}
      value={filter.sortBy}
      options={sortOptions}
      onChange={(sortBy) => update({ sortBy })}
      getPopupContainer={(trigger) => trigger.parentElement!}
    />
  );

  return mobile ? (
    <>
      <div className={styles.field}>
        {translate('Book title')}
        {search}
      </div>
      <div className={styles.field}>
        {translate('Sort by')}
        {sort}
      </div>
    </>
  ) : (
    <div className={styles.toolbar}>
      {search}
      {sort}
    </div>
  );
}

function DesktopShelfFilters() {
  const dispatch = useAppDispatch();
  const filter = useAppSelector(activeBookSelectors.filter);
  const [title, setTitle] = useState(filter.bookTitle ?? '');
  const bookTitle = title.trim() || undefined;

  useEffect(() => {
    if (!filter.bookTitle) setTitle('');
  }, [filter.bookTitle]);

  useEffect(() => {
    if (bookTitle === filter.bookTitle) return;
    const timer = setTimeout(() => {
      dispatch(updateActiveBookFilter({ ...filter, bookTitle }));
    }, 300);

    return () => clearTimeout(timer);
  }, [bookTitle, filter, dispatch]);

  return (
    <ShelfControls
      filter={{ ...filter, bookTitle: title }}
      update={(patch) => {
        if (patch.bookTitle !== undefined) setTitle(patch.bookTitle);
        if (patch.sortBy !== undefined || patch.bookTitle === '') {
          dispatch(
            updateActiveBookFilter({
              ...filter,
              sortBy: patch.sortBy ?? filter.sortBy,
              bookTitle: patch.bookTitle === '' ? undefined : bookTitle,
            }),
          );
        }
      }}
    />
  );
}

export default function ActiveBookFilter() {
  const dispatch = useAppDispatch();
  const filter = useAppSelector(activeBookSelectors.filter);
  const desktop = Grid.useBreakpoint().md;

  if (desktop) return <DesktopShelfFilters />;

  return (
    <MobileBookFilters
      title={translate('Filter active books')}
      active={!isActiveBookDefaultFilter(filter)}
      value={filter}
      onApply={(draft) =>
        dispatch(
          updateActiveBookFilter({
            ...draft,
            bookTitle: draft.bookTitle?.trim() || undefined,
          }),
        )
      }
      onReset={() => dispatch(clearActiveBookFilter())}
    >
      {(draft, update) => <ShelfControls mobile filter={draft} update={update} />}
    </MobileBookFilters>
  );
}
