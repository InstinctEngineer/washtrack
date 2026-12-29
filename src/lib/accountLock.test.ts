// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { ACCOUNT_LOCK_MESSAGE, getSignInErrorMessage } from './accountLock';

describe('locked and disabled accounts', () => {
  it('uses one generic title and message', () => {
    expect(ACCOUNT_LOCK_MESSAGE).toEqual({
      title: 'Account Locked',
      text: 'This account is locked. Please contact our office to unlock it.',
    });
  });

  it('contains no digits in the title or message', () => {
    expect(`${ACCOUNT_LOCK_MESSAGE.title} ${ACCOUNT_LOCK_MESSAGE.text}`).not.toMatch(/\d/);
  });
});

describe('failed sign-in', () => {
  it('uses the generic message for locked internal accounts', () => {
    expect(getSignInErrorMessage({ code: 'user_banned', message: 'x' }, 'fallback')).toBe(ACCOUNT_LOCK_MESSAGE.text);
    expect(getSignInErrorMessage(new Error('User is banned'), 'fallback')).toBe(ACCOUNT_LOCK_MESSAGE.text);
  });

  it('keeps other errors, and the fallback when there is no message', () => {
    expect(getSignInErrorMessage(new Error('Invalid login credentials'), 'fallback')).toBe('Invalid login credentials');
    expect(getSignInErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
