import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import achievements from './achievements.json';

describe('achievement catalog', () => {
  it('ships a distinct WebP illustration for every award', () => {
    const directory = join(process.cwd(), 'public', 'achievements');
    const files = readdirSync(directory).sort();
    const hashes = new Set<string>();

    expect(files).toEqual(achievements.map(({ id }) => `${id}.webp`).sort());
    for (const file of files) {
      const image = readFileSync(join(directory, file));

      expect(image.toString('ascii', 8, 12)).toBe('WEBP');
      hashes.add(createHash('sha256').update(image).digest('hex'));
    }

    expect(hashes.size).toBe(achievements.length);
  });

  it('matches the server contract for the 100 persistent achievement IDs', () => {
    const ids = achievements.map((entry) => entry.id).sort();

    expect(ids).toHaveLength(100);
    expect(new Set(ids).size).toBe(ids.length);
    // The same contract snapshot lives in AchievementCatalogTests in the server repository.
    expect(createHash('sha256').update(ids.join('\n')).digest('hex')).toBe(
      '7bd85126b88c50eb2f581b178740d8835582461b5a45464c07eaec8c00796140',
    );
  });

  it.each(['en', 'ru'] as const)(
    'names each award and explains its condition in %s',
    (language) => {
      const titles = achievements.map((entry) => entry.title[language]);
      const descriptions = achievements.map((entry) => entry.description[language]);

      expect(new Set(titles).size).toBe(achievements.length);
      expect(new Set(descriptions).size).toBe(achievements.length);
      for (const entry of achievements) {
        const threshold = entry.id.slice(entry.id.lastIndexOf('-') + 1);

        expect(entry.title[language].trim()).not.toBe('');
        expect(entry.description[language].match(/\d+/)?.[0]).toBe(threshold);
      }
    },
  );
});
