// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { restorePostDraft } from './restorePostDraft';
import { readPostDraft } from './readPostDraft';

it('keeps browser-indented items attached to their parent and empty items on one line', () => {
  const field = document.createElement('div');
  field.innerHTML = '<ol><li>One</li><ul><li><i>Nested</i></li></ul><li><br></li></ol>';
  const { content, hasText, partCount } = readPostDraft(field);
  expect(JSON.parse(content)).toEqual([
    {
      list: 'ordered',
      items: [
        [
          expect.objectContaining({ text: 'One' }),
          { list: 'bullet', items: [[expect.objectContaining({ text: 'Nested', italic: true })]] },
        ],
        [{ text: '' }],
      ],
    },
  ]);
  expect(hasText).toBe(true);
  expect(partCount).toBe(5);
});

it('restores published formatting, literal text, and retained illustrations without re-upload', () => {
  const field = document.createElement('div');
  restorePostDraft(
    field,
    JSON.stringify([
      { text: '<reader>', bold: true },
      { list: 'bullet', items: [[{ text: 'Nested', italic: true }]] },
      { imageIndex: 1 },
    ]),
    '/images/',
  );
  const draft = readPostDraft(field);
  expect(JSON.parse(draft.content)).toMatchObject([
    { text: '<reader>', bold: true },
    { list: 'bullet', items: [[{ text: 'Nested', italic: true }]] },
    { imageIndex: 0 },
  ]);
  expect(draft.imageOrder).toEqual([1]);
  expect(draft.images).toHaveLength(0);
});
