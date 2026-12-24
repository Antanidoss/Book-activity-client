// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { Provider } from 'react-redux';
import { store } from 'store/redux-store';
import { updateBookTotalCount, updateActiveBookTotalCount } from 'store';
import BookPagination from './allBooks/pagination';
import ActiveBookPagination from '../activeBook/allActiveBooks/pagination';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({ matches: false, addListener() {}, removeListener() {} }),
  });
});
afterEach(cleanup);
const CatalogPagination = () => <BookPagination current={1} pageSize={45} />;

it.each([CatalogPagination, ActiveBookPagination])(
  'does not offer a page size that the API will ignore',
  (Component) => {
    store.dispatch(updateBookTotalCount(100));
    store.dispatch(updateActiveBookTotalCount(100));
    render(
      <Provider store={store}>
        <Component />
      </Provider>,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByTitle('3')).toBeTruthy();
    expect(screen.queryByTitle('4')).toBeNull();
  },
);

it.each([CatalogPagination, ActiveBookPagination])(
  'hides pagination until a second page exists',
  (Component) => {
    store.dispatch(updateBookTotalCount(45));
    store.dispatch(updateActiveBookTotalCount(40));
    const { rerender } = render(
      <Provider store={store}>
        <Component />
      </Provider>,
    );
    expect(screen.queryByTitle('1')).toBeNull();
    store.dispatch(updateBookTotalCount(46));
    store.dispatch(updateActiveBookTotalCount(41));
    rerender(
      <Provider store={store}>
        <Component />
      </Provider>,
    );
    expect(screen.getByTitle('2')).toBeTruthy();
  },
);
