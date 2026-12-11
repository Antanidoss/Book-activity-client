import { describe, expect, it } from 'vitest';
import { coverCrop } from './coverCrop';

describe('cover crop', () => {
  it('selects the center of a wide image by default', () => {
    expect(coverCrop(1600, 600, 50, 50, 1)).toEqual({
      x: 266.66666666666663,
      y: 0,
      width: 1066.6666666666667,
      height: 600,
    });
  });
  it('moves to the bottom edge and zooms a portrait image', () => {
    expect(coverCrop(800, 1200, 50, 100, 2)).toEqual({ x: 200, y: 975, width: 400, height: 225 });
  });
});
