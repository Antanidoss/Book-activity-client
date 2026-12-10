// @vitest-environment jsdom
import { expect, it } from 'vitest';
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
