import { translate, useLanguage } from 'app/language';
import React from 'react';

export const FormErrorMessage: React.FC<PropsType> = (props) => {
  useLanguage();
  const style = {
    ...props.style,
    whiteSpace: 'pre-wrap',
    textAlign: 'center',
    color: 'var(--danger)',
  } as React.CSSProperties;

  return (
    <div style={style}>
      {props.errorMessage
        ? props.errorMessage
            .split(/(?<=\.),\s*/)
            .map((message) => translate(message))
            .join(' ')
        : ''}
    </div>
  );
};

export type PropsType = {
  errorMessage?: string;
  style?: React.CSSProperties;
};
