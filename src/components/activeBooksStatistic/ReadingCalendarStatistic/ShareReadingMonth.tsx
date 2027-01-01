import { useEffect, useRef, useState } from 'react';
import { DownloadOutlined, EyeOutlined, SendOutlined, ShareAltOutlined } from '@ant-design/icons';
import { Button, Flex, Modal, Select, Spin } from 'antd';
import { getReadingMonth, prepareReadingStory, type ReadingMonth } from 'components/diary/api';
import { getTelegram } from '../../../telegram';
import { createReadingCard } from './readingCard';
import example from './month-example.jpg';

type Props = { year: number; today: Date; firstYear: number };

const monthLabel = new Intl.DateTimeFormat('ru', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function ShareReadingMonth({ year, today, firstYear }: Props) {
  const [month, setMonth] = useState('');
  const current = today.toISOString().slice(0, 7);

  return (
    <>
      <section className="calendarReading-share" aria-labelledby="monthly-card-title">
        <figure>
          <img
            src={example}
            alt="Вертикальная карточка с итогами чтения за декабрь"
            width={72}
            height={128}
          />
          <figcaption>Пример</figcaption>
        </figure>
        <div>
          <h4 id="monthly-card-title">Мой месяц в книгах</h4>
          Книги, страницы и дни чтения на одной карточке. Поделитесь ею с друзьями или добавьте в
          историю.
        </div>
        <Button
          icon={<EyeOutlined aria-hidden />}
          aria-haspopup="dialog"
          onClick={() => setMonth(year === today.getUTCFullYear() ? current : year + '-12')}
        >
          Посмотреть карточку
        </Button>
      </section>
      {month && (
        <Modal
          open
          centered
          title="Мой месяц в книгах"
          footer={null}
          width={400}
          onCancel={() => setMonth('')}
        >
          <Flex vertical gap={12}>
            <Select
              aria-label="Месяц"
              value={month}
              onChange={setMonth}
              options={Array.from(
                { length: (today.getUTCFullYear() - firstYear) * 12 + today.getUTCMonth() + 1 },
                (_, i) => {
                  const start = new Date(
                    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1),
                  );

                  return {
                    value: start.toISOString().slice(0, 7),
                    label: monthLabel.format(start),
                  };
                },
              )}
            />
            <MonthPreview key={month} month={month} />
          </Flex>
        </Modal>
      )}
    </>
  );
}

function MonthPreview({ month }: { month: string }) {
  const [summary, setSummary] = useState<ReadingMonth>();
  const [favorite, setFavorite] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getReadingMonth(month, controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [month, attempt]);

  if (failed) {
    return (
      <>
        <span role="alert">Не удалось загрузить итоги месяца.</span>
        <Button
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          Повторить
        </Button>
      </>
    );
  }

  if (!summary) return <Spin aria-label="Загружаем итоги месяца" />;
  if (!summary.days && !summary.books) {
    return <span role="status">За этот месяц нет записей о чтении. Выберите другой месяц.</span>;
  }

  return (
    <>
      <Select
        aria-label="Любимая книга"
        placeholder="Любимая книга (по желанию)"
        allowClear
        value={favorite}
        onChange={setFavorite}
        options={summary.titles.map((value) => ({ value, label: value }))}
      />
      <CardImage key={favorite ?? ''} month={month} summary={summary} favorite={favorite} />
    </>
  );
}

function CardImage({
  month,
  summary,
  favorite,
}: {
  month: string;
  summary: ReadingMonth;
  favorite?: string;
}) {
  const [card, setCard] = useState<{ file: File; alt: string; url: string }>();
  const [error, setError] = useState('');
  const [preparing, setPreparing] = useState(false);
  const upload = useRef<AbortController>();

  useEffect(() => {
    let active = true;
    let url: string;
    createReadingCard(month, summary, favorite)
      .then(({ file, alt }) => {
        if (!active) return;
        url = URL.createObjectURL(file);
        setCard({ file, alt, url });
      })
      .catch(() => setError('Не удалось создать карточку. Попробуйте другой браузер.'));

    return () => {
      active = false;
      upload.current?.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [month, summary, favorite]);

  if (!card)
    return error ? <span role="alert">{error}</span> : <Spin aria-label="Создаём карточку" />;

  const payload = { files: [card.file] };
  const telegram = getTelegram();
  const canCreateStory = telegram?.shareToStory && telegram.isVersionAtLeast?.('7.8');

  async function createStory() {
    if (!telegram?.shareToStory || upload.current) return;

    const controller = new AbortController();
    upload.current = controller;
    setError('');
    setPreparing(true);
    try {
      const url = await prepareReadingStory(payload.files[0], controller.signal);
      if (!controller.signal.aborted) telegram.shareToStory(url);
    } catch {
      if (!controller.signal.aborted) {
        setError(
          'Не удалось открыть редактор Telegram. Скачайте PNG и добавьте его в историю вручную.',
        );
      }
    } finally {
      upload.current = undefined;
      setPreparing(false);
    }
  }

  async function share() {
    setError('');
    try {
      await navigator.share(payload);
    } catch (reason) {
      if (reason instanceof Error && reason.name === 'AbortError') return;
      setError('Не удалось отправить карточку. Скачайте PNG и отправьте его вручную.');
    }
  }

  return (
    <>
      <img
        src={card.url}
        alt={card.alt}
        style={{ alignSelf: 'center', width: 'min(100%, 30vh)', borderRadius: 12 }}
      />
      {error && <span role="alert">{error}</span>}
      {canCreateStory && (
        <>
          <Button
            type="primary"
            icon={<SendOutlined aria-hidden />}
            loading={preparing}
            onClick={createStory}
          >
            Создать историю в Telegram
          </Button>
          <small>
            Telegram получит карточку по ссылке на 5 минут. Публикацию вы подтвердите в редакторе.
          </small>
        </>
      )}
      <Flex justify="center" wrap gap={8}>
        <Button href={card.url} download={card.file.name} icon={<DownloadOutlined aria-hidden />}>
          Скачать PNG
        </Button>
        {typeof navigator.share === 'function' && navigator.canShare?.(payload) && (
          <Button
            type={canCreateStory ? 'default' : 'primary'}
            icon={<ShareAltOutlined aria-hidden />}
            onClick={share}
          >
            Поделиться карточкой
          </Button>
        )}
      </Flex>
    </>
  );
}
