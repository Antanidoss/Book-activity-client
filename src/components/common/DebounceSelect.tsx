import { translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import { Form, Select, Spin } from 'antd';
import type { Rule } from 'antd/es/form';
import type { DefaultOptionType } from 'antd/es/select';

export type PropsType<T> = {
  fetchOptions: (param: string) => Promise<Array<T>>;
  debounceTimeout: number;
  transformToOptions: (items: Array<T>) => Array<DefaultOptionType>;
  fieldName: string;
  fieldLabel?: string;
  rules?: Rule[];
  placeholder?: string;
};

export function useDebouncedOptions<T>(
  props: Pick<PropsType<T>, 'fetchOptions' | 'transformToOptions' | 'debounceTimeout'>,
) {
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(false);
  const [options, setOptions] = useState(Array<DefaultOptionType>);
  const fetchRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(
    () => () => {
      clearTimeout(timeoutRef.current);
      fetchRef.current += 1;
    },
    [],
  );
  const debounceFetcher = (value: string) => {
    clearTimeout(timeoutRef.current);
    const fetchId = ++fetchRef.current;
    setOptions([]);
    setFetching(true);
    setError(false);
    timeoutRef.current = setTimeout(() => {
      props
        .fetchOptions(value)
        .then((items) => {
          if (fetchId === fetchRef.current) setOptions(props.transformToOptions(items));
        })
        .catch(() => {
          if (fetchId === fetchRef.current) setError(true);
        })
        .finally(() => {
          if (fetchId === fetchRef.current) setFetching(false);
        });
    }, props.debounceTimeout);
  };

  return {
    filterOption: false as const,
    onSearch: debounceFetcher,
    notFoundContent: fetching ? (
      <Spin size="small" />
    ) : error ? (
      translate('Could not load options. Search again.')
    ) : null,
    options,
  };
}

export const DebounceSelect = <T,>(props: PropsType<T>) => {
  const selectProps = useDebouncedOptions(props);

  return (
    <Form.Item name={props.fieldName} rules={props.rules} label={props.fieldLabel}>
      <Select placeholder={props.placeholder} labelInValue {...selectProps} mode="multiple" />
    </Form.Item>
  );
};
