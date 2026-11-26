/** Password rules shown live at sign-up. Mirror these in Supabase → Auth → Providers → Email. */
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'lower', label: 'A lowercase letter', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'An uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { id: 'number', label: 'A number', test: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'A symbol, like ! ? # or %', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

export const passwordOk = (p) => PASSWORD_RULES.every((r) => r.test(p));

/** Turn Supabase auth errors into plain language. */
export function authMessage(error) {
  const msg = (error?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'That email and password don’t match an account.';
  if (msg.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link we sent.';
  if (msg.includes('already registered')) return 'There’s already an account with that email. Try signing in instead.';
  if (msg.includes('rate limit') || error?.status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if (msg.includes('pwned') || msg.includes('leaked') || msg.includes('weak')) {
    return 'That password has appeared in a data breach or is too weak. Please choose a different one.';
  }
  if (msg.includes('password')) return error.message;
  if (error?.name === 'AuthRetryableFetchError' || [502, 503, 504].includes(error?.status) || msg.includes('fetch')) {
    return 'Our sign-in service took too long to answer. If a confirmation email arrives, your account was created: open the link in this browser, then sign in.';
  }
  if (msg.includes('sending') && msg.includes('email')) {
    return 'We couldn’t send the email just now. Please wait a minute and try again.';
  }
  return error?.message ? `Something went wrong: ${error.message}` : 'Something went wrong. Please try again.';
}
