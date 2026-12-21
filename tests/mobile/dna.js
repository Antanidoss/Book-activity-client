export const mockReaderDna = (page) =>
  page.route('**/api/dna', (route) =>
    route.fulfill({
      json: { completed: 0, favorites: 0, sections: [], traits: [], recommendation: null },
    }),
  );

export const mockBookDna = (page) =>
  page.route('**/api/dna/books/*', (route) =>
    route.fulfill({
      json: { completed: false, feedback: null, groups: [], traits: [], match: null },
    }),
  );
