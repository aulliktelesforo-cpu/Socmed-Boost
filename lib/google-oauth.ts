import { authConfigured, siteUrl } from '@/lib/supabase';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function googlePilotEnabled(): boolean {
  // This is an existing-owner login pilot, not a customer registration switch.
  return process.env.SOCMED_ENABLE_GOOGLE_LOGIN === 'true' &&
    process.env.SOCMED_ENABLE_SIGNUP !== 'true' && authConfigured() &&
    uuid.test(process.env.SOCMED_ADMIN_USER_ID ?? '');
}

export function googleCallbackUrl(): string {
  return new URL('/auth/google/callback', siteUrl).href;
}

export function validatedGoogleAuthorizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const target = new URL(value);
    const expected = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    const p = target.searchParams;
    if (target.protocol !== 'https:' || target.origin !== expected.origin ||
        target.username || target.password || target.hash || target.pathname !== '/auth/v1/authorize' ||
        p.getAll('provider').length !== 1 || p.get('provider') !== 'google' ||
        p.getAll('redirect_to').length !== 1 || p.get('redirect_to') !== googleCallbackUrl() ||
        p.getAll('code_challenge').length !== 1 || !/^[A-Za-z0-9_-]{43,128}$/.test(p.get('code_challenge') ?? '') ||
        p.getAll('code_challenge_method').length !== 1 || p.get('code_challenge_method')?.toLowerCase() !== 's256') return null;
    return target.href;
  } catch { return null; }
}
