import { cloneElement } from 'react';
import { Rate, type RateProps } from 'antd';
import { translate } from 'app/language';

export default function ReviewRating({
  value = 0,
  onChange,
  ...props
}: Pick<RateProps, 'value' | 'onChange' | 'disabled' | 'id'>) {
  return (
    <Rate
      {...props}
      allowHalf
      value={value}
      onChange={onChange}
      {...{ role: 'slider' }}
      aria-label={translate('Grade')}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value}
      aria-valuetext={`${value.toLocaleString('ru-RU')} из 5`}
      aria-disabled={props.disabled}
      onKeyDown={(event) => {
        const next = {
          Home: 0,
          End: 5,
          ArrowUp: Math.min(5, value + 0.5),
          ArrowDown: Math.max(0, value - 0.5),
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        onChange?.(next);
      }}
      // rc-rate otherwise adds a keyboard stop for each decorative star.
      characterRender={(star) =>
        cloneElement(
          star,
          { 'aria-hidden': true },
          cloneElement(star.props.children, { tabIndex: undefined }),
        )
      }
    />
  );
}
