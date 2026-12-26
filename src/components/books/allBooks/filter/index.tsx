import { DownOutlined, StarOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { Button, Grid, Popover, Select } from 'antd';
import { translate } from 'app/language';
import { BookFilterType, CatalogBookSort, isBookDefaultFilter } from 'common';
import { useDebouncedOptions } from 'commonComponents/DebounceSelect';
import MobileBookFilters from 'commonComponents/MobileBookFilters';
import controls from 'commonComponents/BookFilters.module.css';
import { GetCategoriesByTitle, GET_CATEGORIES_BY_TITLE, GET_TAG_SUGGESTIONS } from 'query';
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

function CatalogSelect({
  value,
  onChange,
  mobile,
  tags,
}: {
  value: BookFilterType['categories'];
  onChange: (items: BookFilterType['categories']) => void;
  mobile?: boolean;
  tags?: boolean;
}) {
  const label = translate(tags ? 'Tags' : 'Categories');
  const [getOptions] = useLazyQuery<GetCategoriesByTitle | { tagSuggestions: string[] }>(
    tags ? GET_TAG_SUGGESTIONS : GET_CATEGORIES_BY_TITLE,
    { fetchPolicy: 'network-only' },
  );
  const options = useDebouncedOptions({
    debounceTimeout: 300,
    async fetchOptions(title) {
      const { data, error } = await getOptions({ variables: { title, take: 20 } });
      if (error || !data) throw new Error();

      if ('tagSuggestions' in data)
        return data.tagSuggestions.map((tag) => ({ value: tag, label: tag }));

      return data.categories.items.map((c) => ({ value: c.id, label: c.title }));
    },
    transformToOptions: (items) => items,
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
      aria-label={label}
      placeholder={mobile ? translate(tags ? 'Input book tags' : 'Input book categories') : label}
      maxTagCount={mobile ? undefined : 0}
      maxTagPlaceholder={() => label + ' · ' + value.length}
      onOpenChange={(open) => {
        if (open) options.onSearch('');
      }}
      value={value}
      onChange={onChange}
      getPopupContainer={mobile ? (trigger) => trigger.parentElement! : undefined}
    />
  );
}

function Tags({
  value = [],
  onChange,
  mobile,
}: {
  value?: string[];
  onChange: (tags: string[]) => void;
  mobile?: boolean;
}) {
  return (
    <CatalogSelect
      tags
      mobile={mobile}
      value={value.map((tag) => ({ value: tag, label: tag }))}
      onChange={(items) => onChange(items.map((item) => item.value))}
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
  onTagSearch,
}: {
  onReset: () => void;
  onTagSearch: (tags: string[]) => void;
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
          if (draft.tags !== filter.tags) onTagSearch(draft.tags ?? []);
        }}
        onReset={onReset}
        iconOnly
      >
        {(draft, update) => (
          <>
            <div className={controls.field}>
              {translate('Tags')}
              <Tags mobile value={draft.tags} onChange={(tags) => update({ tags })} />
            </div>
            <div className={controls.field}>
              {translate('Categories')}
              <CatalogSelect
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
      <Tags value={filter.tags} onChange={onTagSearch} />
      <CatalogSelect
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
