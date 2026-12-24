import { DownOutlined, StarOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { Button, Grid, Input, Popover, Select } from 'antd';
import { translate } from 'app/language';
import { BookFilterType, CatalogBookSort, isBookDefaultFilter } from 'common';
import { useDebouncedOptions } from 'commonComponents/DebounceSelect';
import MobileBookFilters from 'commonComponents/MobileBookFilters';
import controls from 'commonComponents/BookFilters.module.css';
import { GetCategoriesByTitle, GET_CATEGORIES_BY_TITLE } from 'query';
import { useRef, useState } from 'react';
import {
  bookSelectors,
  updateBookFilter,
  updateBookSort,
  useAppDispatch,
  useAppSelector,
} from 'store';
import RatingFilter from './RatingFilter';
import styles from '../index.module.css';

const sorts = [
  { value: 'NEWEST', label: translate('Newest first') },
  { value: 'OLDEST', label: translate('Oldest first') },
  { value: 'POPULAR', label: translate('Most readers') },
];

function Categories({
  value,
  onChange,
  mobile,
}: {
  value: BookFilterType['categories'];
  onChange: (categories: BookFilterType['categories']) => void;
  mobile?: boolean;
}) {
  const [getCategories] = useLazyQuery<GetCategoriesByTitle>(GET_CATEGORIES_BY_TITLE, {
    fetchPolicy: 'network-only',
  });
  const options = useDebouncedOptions({
    debounceTimeout: 300,
    async fetchOptions(title) {
      const result = await getCategories({ variables: { title, take: 20 } });
      if (result.error || !result.data?.categories?.items) throw new Error();

      return result.data.categories.items;
    },
    transformToOptions: (items) => items.map((c) => ({ value: c.id, label: c.title })),
  });

  return (
    <Select
      {...options}
      mode="multiple"
      labelInValue
      showSearch
      allowClear
      size="large"
      className={mobile ? undefined : styles.categories}
      aria-label={translate('Categories')}
      placeholder={translate(mobile ? 'Input book categories' : 'Categories')}
      maxTagCount={mobile ? undefined : 0}
      maxTagPlaceholder={() => translate('Categories') + ' · ' + value.length}
      onOpenChange={(open) => {
        if (open) options.onSearch('');
      }}
      value={value}
      onChange={onChange}
      getPopupContainer={mobile ? (trigger) => trigger.parentElement! : undefined}
    />
  );
}

function TagSearch({
  value,
  onSearch,
  mobile,
}: {
  value?: string;
  onSearch: (value: string) => void;
  mobile?: boolean;
}) {
  return (
    <Input.Search
      key={mobile ? undefined : (value ?? '')}
      size="large"
      className={mobile ? undefined : styles.tag}
      aria-label={translate('Search books by tag')}
      placeholder={translate('Tag')}
      allowClear
      {...(mobile
        ? { value: value ?? '', onChange: (event) => onSearch(event.target.value) }
        : { defaultValue: value })}
      onSearch={onSearch}
    />
  );
}

function Sort({
  value,
  onChange,
  mobile,
}: {
  value: CatalogBookSort;
  onChange: (value: CatalogBookSort) => void;
  mobile?: boolean;
}) {
  return (
    <Select
      size="large"
      aria-label={translate('Sort by')}
      className={mobile ? undefined : styles.sort}
      value={value}
      onChange={onChange}
      options={sorts}
      getPopupContainer={mobile ? (trigger) => trigger.parentElement! : undefined}
    />
  );
}

export default function BookFilter({
  onReset,
  tag,
  onTagSearch,
}: {
  onReset: () => void;
  tag?: string;
  onTagSearch: (tag?: string) => void;
}) {
  const dispatch = useAppDispatch();
  const filter = useAppSelector(bookSelectors.filter);
  const sort = useAppSelector(bookSelectors.sort);
  const desktop = Grid.useBreakpoint().md;
  const [open, setOpen] = useState(false);
  const ratingButton = useRef<HTMLButtonElement>(null);
  const rated = filter.averageRatingFrom !== 0 || filter.averageRatingTo !== 5;

  if (!desktop)
    return (
      <MobileBookFilters
        title={translate('Filter books')}
        active={!isBookDefaultFilter(filter) || sort !== 'NEWEST'}
        value={{ ...filter, sort }}
        onApply={({ sort, ...draft }) => {
          dispatch(updateBookFilter(draft));
          dispatch(updateBookSort(sort));
          if ((draft.tag?.trim() || undefined) !== tag) onTagSearch(draft.tag);
        }}
        onReset={onReset}
        iconOnly
      >
        {(draft, update) => (
          <>
            <div className={controls.field}>
              {translate('Tag')}
              <TagSearch
                mobile
                value={draft.tag}
                onSearch={(tag) => update({ tag: tag.trim() || undefined })}
              />
            </div>
            <div className={controls.field}>
              {translate('Categories')}
              <Categories
                mobile
                value={draft.categories}
                onChange={(categories) => update({ categories })}
              />
            </div>
            <RatingFilter value={draft} onChange={update} />
            <div className={controls.field}>
              {translate('Sort by')}
              <Sort mobile value={draft.sort} onChange={(sort) => update({ sort })} />
            </div>
          </>
        )}
      </MobileBookFilters>
    );

  return (
    <>
      <TagSearch value={tag} onSearch={onTagSearch} />
      <Categories
        value={filter.categories}
        onChange={(categories) => dispatch(updateBookFilter({ ...filter, categories }))}
      />
      <div
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            ratingButton.current?.focus();
          }
        }}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
            setOpen(false);
        }}
      >
        <Popover
          getPopupContainer={(trigger) => trigger.parentElement!}
          trigger="click"
          placement="bottom"
          open={open}
          onOpenChange={setOpen}
          destroyOnHidden
          content={
            <div className={styles.rating}>
              <RatingFilter
                value={filter}
                onChange={(range) => dispatch(updateBookFilter({ ...filter, ...range }))}
              />
            </div>
          }
        >
          <Button
            size="large"
            icon={<StarOutlined />}
            aria-label={translate('Rating')}
            aria-expanded={open}
            type={rated ? 'primary' : 'default'}
            ref={ratingButton}
          >
            {translate('Rating')} <DownOutlined />
          </Button>
        </Popover>
      </div>
      <Sort value={sort} onChange={(value) => dispatch(updateBookSort(value))} />
    </>
  );
}
