/** The only place with the messages for locked and disabled accounts. */

const INTERNAL_LOCKED_MESSAGE =
  "Your account is locked because it hasn't been used in 90 days. Please contact your manager or the office to unlock it.";

const PORTAL_LOCKED = {
  title: 'Account Locked',
  text: "Your client portal account is locked because it hasn't been used in 12 months. Please contact our office to unlock it.",
};

const PORTAL_DISABLED = {
  title: 'Account Disabled',
  text: 'Your client portal account has been disabled. Please contact our office for help.',
};

/** 'inactivity_90d' is the legacy value for accounts locked under the earlier rule. */
const INACTIVITY_REASONS = ['inactivity', 'inactivity_90d'];

export const getPortalLockMessage = (disabledReason: string | null | undefined) =>
  INACTIVITY_REASONS.includes(disabledReason ?? '') ? PORTAL_LOCKED : PORTAL_DISABLED;

/** Message to show for a failed sign-in, with a clear one for accounts locked at the auth level. */
export const getSignInErrorMessage = (error: unknown, fallback: string): string => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === 'user_banned' || message === 'User is banned') return INTERNAL_LOCKED_MESSAGE;
  return message || fallback;
};
