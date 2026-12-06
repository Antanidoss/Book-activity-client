import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './apiErrorMessage';

describe('API error localization', () => {
  it('uses only known numeric codes', () => {
    expect(apiErrorMessage({ errorCode: 1001, errorMessage: 'server secret' })).toBe(
      'An account with this email already exists.',
    );
    expect(apiErrorMessage({ errorCode: 1002 })).toBe('Invalid email or password.');
  });
  it.each([
    { errorCode: 9999 },
    { errorCode: '1001' },
    { errorMessage: 'server secret' },
    'server secret',
    null,
  ])('falls back for %s', (value) => {
    expect(apiErrorMessage(value)).toBe('Something went wrong. Please try again.');
  });
});
