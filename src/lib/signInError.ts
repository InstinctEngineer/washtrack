const LOCKED_ACCOUNT_MESSAGE =
  'Your account is locked due to inactivity. Please contact your manager or the office to unlock it.';

/** Message to show for a failed sign-in, with a clear one for accounts locked at the auth level. */
export const getSignInErrorMessage = (error: unknown, fallback: string): string => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === 'user_banned' || message === 'User is banned') return LOCKED_ACCOUNT_MESSAGE;
  return message || fallback;
};
