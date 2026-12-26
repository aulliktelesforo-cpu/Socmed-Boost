import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export const siteUrl = 'https://socmed-boost-cp9v.vercel.app';

export function authConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://') &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'));
}

export async function createServerSupabase() {
  if (!authConfigured()) throw new Error('Supabase connection is not configured.');
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: true },
      cookies: {
        getAll() { return store.getAll(); },
        setAll(values) {
          try {
            values.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // A read-only Server Component cannot modify cookies; middleware refreshes them.
          }
        },
      },
    },
  );
}
