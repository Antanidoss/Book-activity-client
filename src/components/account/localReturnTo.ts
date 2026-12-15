import { ROUT_PAGE_NAME } from 'common';

export function localReturnTo(target: unknown) {
  return typeof target === 'string' && /^\/(?!\/)/.test(target) && !/[\\\s]/.test(target)
    ? target
    : ROUT_PAGE_NAME.ALL_BOOKS;
}
