import { FileTextOutlined, SettingOutlined, SwapOutlined } from '@ant-design/icons';
import GuidedTour from 'components/common/GuidedTour';

export default function ReaderTour({
  mobile,
  epub,
  hasSlider,
  close,
}: {
  mobile: boolean;
  epub: boolean;
  hasSlider: boolean;
  close: () => void;
}) {
  return (
    <GuidedTour
      label="Знакомство с читалкой"
      close={close}
      tour={[
        {
          selector: mobile ? '.reader-header' : '.reader-hide-panels',
          icon: <SwapOutlined />,
          title: 'Страницы и панели',
          text: mobile
            ? 'Листайте свайпом или касанием края экрана. Справа — вперёд, слева — назад. Коснитесь центра экрана, чтобы скрыть или вернуть панели.'
            : 'Листайте стрелками ← и → или колёсиком мыши. Скройте панели галочкой вверху. Чтобы вернуть их, нажмите Ctrl.',
        },
        {
          selector: '.reader-settings-button',
          icon: <SettingOutlined />,
          title: 'Настройте чтение',
          text:
            (epub
              ? 'Выберите шрифт, размер букв и ширину текста.'
              : 'Настройте масштаб страницы и ширину полей.') +
            (mobile
              ? ' Здесь же можно включить прокрутку.'
              : ' Чтобы изменить размер, зажмите Ctrl и прокрутите колёсико мыши.'),
        },
        {
          selector: '.reader-open-notes',
          icon: <FileTextOutlined />,
          title: 'Сохраните отрывок',
          text:
            (mobile
              ? 'Нажмите на слово и удерживайте его, чтобы выделить текст.'
              : 'Выделите текст мышью.') +
            ' Сохраните отрывок как заметку или опубликуйте цитату. Здесь собраны ваши личные заметки к книге.',
        },
        hasSlider
          ? {
              selector: '.reader-progress',
              title: 'Ваше место в книге',
              text: 'Читалка запомнит, где вы остановились. Чтобы быстро пролистать книгу, перетащите ползунок внизу.',
            }
          : {
              selector: '.reader-header a',
              title: 'Вернитесь к книгам',
              text: 'Нажмите «Мои книги», чтобы вернуться на полку. Читалка запоминает место чтения автоматически.',
            },
      ]}
    />
  );
}
