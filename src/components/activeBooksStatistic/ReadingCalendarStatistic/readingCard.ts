import { readingUnit } from 'app/language';
import type { ReadingMonth } from 'components/diary/api';

const cream = '#fff3dc';
const gold = '#ffc578';
const mint = '#91dfcc';

export async function createReadingCard(month: string, stats: ReadingMonth, favorite?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const sky = ctx.createLinearGradient(0, 0, 540, 1920);
  sky.addColorStop(0, '#102139');
  sky.addColorStop(0.48, '#174846');
  sky.addColorStop(1, '#0c2330');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.textAlign = 'center';

  const text = (value: string, y: number, font: string, color = cream, x = 540, width = 930) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
  };

  const shape = (path: string, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  };

  text('BOOK ACTIVITY   /   ' + month.slice(0, 4), 168, 'bold 36px Arial', mint);
  // A crescent above the open pages.
  shape('M550 218 A72 72 0 1 0 615 310 A72 72 0 0 1 550 218', gold);
  for (const [x, y, size] of [
    [160, 385, 20],
    [304, 250, 32],
    [400, 325, 14],
    [640, 237, 15],
    [772, 311, 34],
    [903, 242, 15],
    [861, 469, 14],
    [258, 493, 12],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    shape('M0 -1 Q0 0 0.65 0 Q0 0 0 1 Q0 0 -0.65 0 Q0 0 0 -1', gold);
    ctx.restore();
  }

  shape(
    'M305 419 Q420 399 540 496 Q660 399 775 419 L775 477 Q650 459 540 527 Q430 459 305 477 Z',
    mint,
  );
  shape('M332 369 Q453 354 534 433 L534 501 Q449 428 332 435 Z', cream);
  shape('M748 369 Q627 354 546 433 L546 501 Q631 428 748 435 Z', gold);
  shape('M604 394 L636 380 V493 L620 477 L604 505 Z', '#e97656');

  const name = new Date(month + '-01').toLocaleString('ru', { month: 'long', timeZone: 'UTC' });
  text('Мой ' + name, 678, 'bold 120px Georgia, serif');
  text('в книгах', 795, 'italic 112px Georgia, serif', gold);

  const { books, pages, incompletePages, days, streak } = stats;
  const pageLabel = pages.toLocaleString('ru', { useGrouping: true });
  const units = [
    readingUnit(books, 'completed'),
    readingUnit(pages, 'pages'),
    readingUnit(days, 'days') + ' чтения',
    readingUnit(streak, 'days') + ' подряд',
  ];
  const values = [
    String(books),
    incompletePages ? (pages ? pageLabel + '+' : '—') : pageLabel,
    String(days),
    String(streak),
  ];
  ctx.fillStyle = '#ffffff32';
  ctx.fillRect(539, 885, 2, 400);
  ctx.fillRect(110, 1084, 860, 2);
  const alt = ['Мой ' + name + ' в книгах, ' + month.slice(0, 4)];
  values.forEach((value, i) => {
    const x = i % 2 ? 765 : 315;
    const y = i < 2 ? 973 : 1205;
    const numberX = i === 3 && streak > 0 ? x + 40 : x;
    text(value, y, 'bold 108px "Times New Roman", serif', i === 3 ? gold : cream, numberX, 370);
    text(units[i], y + 60, '42px Arial', i === 3 ? gold : mint, x, 410);
    alt.push(value + ' ' + units[i]);
  });

  if (streak > 0) {
    ctx.translate(streak < 10 ? 62 : 35, 0);
    shape(
      'M649 1210 C612 1180 657 1167 644 1135 Q670 1146 668 1171 L681 1158 Q706 1196 665 1210 Q679 1191 660 1178 Q664 1190 649 1210',
      '#ff9657',
    );
    ctx.resetTransform();
  }

  if (favorite) {
    text('ЛЮБИМАЯ КНИГА', 1400, 'bold 33px Arial', mint);
    ctx.font = 'italic 58px Georgia, serif';
    const title = '«' + favorite + '»';
    alt.push('Любимая книга — ' + title);
    if (ctx.measureText(title).width <= 900) {
      text(title, 1496, ctx.font);
    } else {
      const chars = Array.from(title);
      const middle = Math.floor(chars.length / 2);
      const split = chars.indexOf(' ', middle - 5);
      const at = split > 0 && split <= middle + 6 ? split : middle;
      text(chars.slice(0, at).join(''), 1484, ctx.font);
      text(chars.slice(at).join('').trim(), 1555, ctx.font);
    }
  }

  text('А сколько читаешь ты?', favorite ? 1680 : 1530, 'bold 62px Georgia, serif');
  text('Открыть Book Activity  →  book-activity.app', favorite ? 1764 : 1614, '42px Arial', gold);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG unavailable');

  return {
    file: new File([blob], 'book-activity-' + month + '.png', { type: blob.type }),
    alt: alt.join('. '),
  };
}
