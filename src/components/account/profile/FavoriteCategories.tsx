import { useLazyQuery } from '@apollo/client';
import { Button, Select, Space, Tag, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { translate } from 'app/language';
import { isBadStatusCode, userApi } from 'api';
import { GET_CATEGORIES_BY_TITLE, GetCategoriesByTitle } from 'query';
import { useRef, useState } from 'react';

type Category = { id: string; title: string };

export default function FavoriteCategories({ categories, isOwner, onChange }: { categories: Category[]; isOwner: boolean; onChange: (categories: Category[]) => void }) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Category[]>([]);
  const [options, setOptions] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const [getCategories] = useLazyQuery<GetCategoriesByTitle>(GET_CATEGORIES_BY_TITLE, { fetchPolicy: 'network-only' });

  const search = async (title: string) => {
    const id = ++requestId.current;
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
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await userApi.updateFavoriteCategories(selected.map(c => c.id));
      if (isBadStatusCode(response.status)) throw new Error();
      onChange(selected);
      setEditing(false);
    } catch {
      message.error(translate('Could not save favorite categories'));
    } finally {
      setSaving(false);
    }
  };

  if (editing) return <div>
    <Select mode="multiple" labelInValue maxCount={3} value={selected.map(c => ({ value: c.id, label: c.title }))}
      options={options.map(c => ({ value: c.id, label: c.title }))} filterOption={false}
      onSearch={search} loading={loading} aria-label={translate('Favorite categories')}
      placeholder={translate('Choose up to 3 categories')} style={{ width: '100%' }}
      notFoundContent={loadError ? translate('Could not load categories') : undefined}
      onChange={values => setSelected(values.map(value => ({ id: value.value, title: String(value.label) })))} />
    <Space style={{ marginTop: 8 }}><Button type="primary" loading={saving} onClick={save}>{translate('Save')}</Button>
      <Button disabled={saving} onClick={() => setEditing(false)}>{translate('Cancel')}</Button></Space>
  </div>;

  return <div aria-label={translate('Favorite categories')}>
    {categories.map(category => <Tag key={category.id}>{category.title}</Tag>)}
    {isOwner && <Button type={categories.length ? 'text' : 'default'}
      icon={categories.length ? <EditOutlined /> : undefined}
      aria-label={translate(categories.length ? 'Edit favorite categories' : 'Add favorite categories')}
      onClick={() => { setSelected(categories); setEditing(true); void search(''); }}>
      {!categories.length && translate('Add favorite categories')}
    </Button>}
  </div>;
}
