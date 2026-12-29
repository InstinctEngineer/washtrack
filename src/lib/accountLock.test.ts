// @ts-ignore -- bun's built-in test runner; types not installed for the app typecheck
import { describe, expect, it } from 'bun:test';
import { getPortalLockMessage, getSignInErrorMessage } from './accountLock';

const INTERNAL =
  "Your account is locked because it hasn't been used in 90 days. Please contact your manager or the office to unlock it.";

describe('disabled client portal accounts', () => {
  it('tells accounts locked for inactivity about the 12 months, including the legacy reason', () => {
    const locked = {
      title: 'Account Locked',
      text: "Your client portal account is locked because it hasn't been used in 12 months. Please contact our office to unlock it.",
    };
    expect(getPortalLockMessage('inactivity')).toEqual(locked);
    expect(getPortalLockMessage('inactivity_90d')).toEqual(locked);
  });

  it('never tells accounts disabled for another reason that it was inactivity', () => {
    for (const reason of ['manual', 'denied', '', null, undefined]) {
      expect(getPortalLockMessage(reason)).toEqual({
        title: 'Account Disabled',
        text: 'Your client portal account has been disabled. Please contact our office for help.',
      });
    }
  });
});

describe('failed sign-in', () => {
  it('tells locked internal accounts about the 90 days', () => {
    expect(getSignInErrorMessage({ code: 'user_banned', message: 'x' }, 'fallback')).toBe(INTERNAL);
    expect(getSignInErrorMessage(new Error('User is banned'), 'fallback')).toBe(INTERNAL);
  });

  it('keeps other errors, and the fallback when there is no message', () => {
    expect(getSignInErrorMessage(new Error('Invalid login credentials'), 'fallback')).toBe('Invalid login credentials');
    expect(getSignInErrorMessage(null, 'fallback')).toBe('fallback');
  });
});
