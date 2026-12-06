const messages: Record<number, string> = {
  1001: 'An account with this email already exists.',
  1002: 'Invalid email or password.',
};

export function apiErrorMessage(data: unknown): string {
  const code = data && typeof data === 'object' && 'errorCode' in data ? data.errorCode : undefined;

  return typeof code === 'number' && Object.hasOwn(messages, code)
    ? messages[code]
    : 'Something went wrong. Please try again.';
}
