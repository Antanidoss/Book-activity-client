import { useLazyQuery } from '@apollo/client';
import { Select, Tag } from 'antd';
import { translate } from 'app/language';
import { GET_CATEGORIES_BY_TITLE, GetCategoriesByTitle } from 'query';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Category = { id: string; title: string };
export const favoriteCategoryLimit = 3;

export function CategorySelect({
  id,
  value = [],
  onChange,
}: {
  id?: string;
  value?: Category[];
  onChange?: (categories: Category[]) => void;
}) {
  const [options, setOptions] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const [getCategories] = useLazyQuery<GetCategoriesByTitle>(GET_CATEGORIES_BY_TITLE, {
    fetchPolicy: 'network-only',
  });
  const search = useCallback(
    async (title: string) => {
      const id = ++requestId.current;
      setOptions([]);
      setLoading(true);
      setLoadError(false);
      try {
        const result = await getCategories({ variables: { title, take: 20 } });
        if (result.error || !result.data) throw new Error();
        if (id === requestId.current) setOptions(result.data.categories.items);
      } catch {
        if (id === requestId.current) setLoadError(true);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [getCategories],
  );
  useEffect(() => {
    const requests = requestId;
    void search('');

    return () => {
      requests.current++;
    };
  }, [search]);

  return (
    <Select
      id={id}
      mode="multiple"
      labelInValue
      maxCount={favoriteCategoryLimit}
      value={value.map((c) => ({ value: c.id, label: c.title }))}
      options={options.map((c) => ({ value: c.id, label: c.title }))}
      filterOption={false}
      onSearch={search}
      loading={loading}
      aria-label={translate('Favorite categories')}
      placeholder={translate('Choose up to 3 categories')}
      style={{ width: '100%' }}
      notFoundContent={loadError ? translate('Could not load categories') : undefined}
      onChange={(values) =>
        onChange?.(values.map((value) => ({ id: value.value, title: String(value.label) })))
      }
    />
  );
}

export default function FavoriteCategories({ categories }: { categories: Category[] }) {
  return (
    <div aria-label={translate('Favorite categories')}>
      {categories.map((category) => (
        <Tag key={category.id}>{category.title}</Tag>
      ))}
    </div>
  );
}
