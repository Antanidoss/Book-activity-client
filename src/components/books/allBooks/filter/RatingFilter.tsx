import { Button, Slider } from 'antd';
import { translate } from 'app/language';
import { BookFilterType } from 'common';
import { useState } from 'react';
import styles from '../index.module.css';

type Range = Pick<BookFilterType, 'averageRatingFrom' | 'averageRatingTo'>;

export default function RatingFilter({
  value,
  onChange,
}: {
  value: Range;
  onChange: (range: Range) => void;
}) {
  const [dragging, setDragging] = useState<number[]>();
  const range = dragging ?? [value.averageRatingFrom, value.averageRatingTo];
  const apply = ([averageRatingFrom, averageRatingTo]: number[]) => {
    setDragging(undefined);
    onChange({ averageRatingFrom, averageRatingTo });
  };

  return (
    <div>
      <div className={styles.ratingHeader}>
        {translate('Rating')}
        <span>{range.map((n) => n.toLocaleString('ru')).join(' – ')}</span>
      </div>
      <div className={styles.range}>
        <Slider
          range
          tooltip={{ open: false }}
          min={0}
          max={5}
          step={0.5}
          value={range}
          onChange={setDragging}
          onChangeComplete={apply}
          marks={{ 0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }}
          ariaLabelForHandle={[translate('Minimum rating'), translate('Maximum rating')]}
        />
      </div>
      <div className={styles.presets}>
        {[3, 4, 4.5].map((from) => {
          const selected = range[0] === from && range[1] === 5;

          return (
            <Button
              key={from}
              aria-pressed={selected}
              type={selected ? 'primary' : 'default'}
              onClick={() => apply([selected ? 0 : from, 5])}
            >
              {from.toLocaleString('ru')}+
            </Button>
          );
        })}
      </div>
    </div>
  );
}
