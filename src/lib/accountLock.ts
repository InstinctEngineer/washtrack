/** The only place with the shared message for locked and disabled accounts. */

export const ACCOUNT_LOCK_MESSAGE = {
  title: 'Account Locked',
  text: 'This account is locked. Please contact our office to unlock it.',
};

/** Message to show for a failed sign-in, with a clear one for accounts locked at the auth level. */
export const getSignInErrorMessage = (error: unknown, fallback: string): string => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === 'user_banned' || message === 'User is banned') return ACCOUNT_LOCK_MESSAGE.text;
  return message || fallback;
};
