import { Grid, Select } from 'antd';
import { translate } from 'app/language';
import { isActiveBookDefaultFilter, shelfVariables, SortBy } from 'common';
import BookSearch from 'commonComponents/BookSearch';
import MobileBookFilters from 'commonComponents/MobileBookFilters';
import styles from 'commonComponents/BookFilters.module.css';
import { GET_LIBRARY_SUGGESTIONS, GET_WANTED_SUGGESTIONS } from 'query';
import {
  activeBookSelectors,
  clearActiveBookFilter,
  updateActiveBookFilter,
  useAppDispatch,
  useAppSelector,
  userSelectors,
} from 'store';

const sortOptions = [
  { value: SortBy.CreateDateDescending, label: translate('Creation time descending') },
  { value: SortBy.CreateDate, label: translate('By ascending time of creation') },
  { value: SortBy.UpdateDateDescending, label: translate('Descending update time') },
];

export default function ActiveBookFilter({ status }: { status: string }) {
  const dispatch = useAppDispatch();
  const filter = useAppSelector(activeBookSelectors.filter);
  const userId = useAppSelector(userSelectors.userId);
  const desktop = Grid.useBreakpoint().md;
  const wanted = status === 'Want to read';
  const sort = (value: SortBy, onChange: (sortBy: SortBy) => void) => (
    <Select
      aria-label={translate('Sort by')}
      size="large"
      className={desktop ? styles.sort : undefined}
      value={value}
      options={sortOptions}
      onChange={onChange}
      getPopupContainer={(trigger) => trigger.parentElement!}
    />
  );
  const order = {
    [SortBy.CreateDate]: { timeOfCreation: 'ASC' },
    [SortBy.CreateDateDescending]: { timeOfCreation: 'DESC' },
    [SortBy.UpdateDateDescending]: { timeOfUpdate: 'DESC' },
  };

  return (
    <div className={styles.toolbar}>
      <BookSearch
        label={translate('Book title')}
        placeholder={translate('Input book title')}
        value={filter.bookTitle}
        query={wanted ? GET_WANTED_SUGGESTIONS : GET_LIBRARY_SUGGESTIONS}
        variables={(title) =>
          wanted
            ? { userId, title }
            : {
                title,
                ...shelfVariables(status),
                order: [order[filter.sortBy], { book: { id: 'ASC' } }, { id: 'ASC' }],
              }
        }
        onSearch={(bookTitle) => dispatch(updateActiveBookFilter({ ...filter, bookTitle }))}
      />
      {!wanted &&
        (desktop ? (
          sort(filter.sortBy, (sortBy) => dispatch(updateActiveBookFilter({ ...filter, sortBy })))
        ) : (
          <MobileBookFilters
            iconOnly
            title={translate('Filter active books')}
            active={!isActiveBookDefaultFilter(filter)}
            value={filter}
            onApply={(draft) => dispatch(updateActiveBookFilter(draft))}
            onReset={() => dispatch(clearActiveBookFilter())}
          >
            {(draft, update) => (
              <div className={styles.field}>
                {translate('Sort by')}
                {sort(draft.sortBy, (sortBy) => update({ sortBy }))}
              </div>
            )}
          </MobileBookFilters>
        ))}
    </div>
  );
}
