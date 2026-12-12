import { expect, it } from 'vitest';
import { cropPixels } from './imageCrop';

it('maps a selected percentage frame to the original image pixels', () => {
  expect(cropPixels(1600, 900, { unit: '%', x: 25, y: 20, width: 50, height: 40 })).toEqual({
    x: 400,
    y: 180,
    width: 800,
    height: 360,
  });
});
