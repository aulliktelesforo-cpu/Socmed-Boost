import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { siteUrl } from '@/lib/supabase';
import { googlePilotEnabled } from '@/lib/google-oauth';
import { readMfaState } from '@/lib/mfa';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function move(path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, siteUrl), 303);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}

// Separate from the existing email confirmation callback. No registration,
// arbitrary next URL, automatic factor enrollment, or privilege assignment.
export async function GET(request: NextRequest) {
  if (!googlePilotEnabled()) return move('/?status=googleClosed');
  const params = request.nextUrl.searchParams;
  const codes = params.getAll('code');
  if (params.has('error') || params.has('error_code') || params.has('error_description') ||
      codes.length !== 1 || !codes[0] || codes[0].length > 2048) return move('/?status=google');

  // Stage all cookie writes in memory. A rejected exchange or wrong user must
  // never put the newly issued session into the browser. Incoming cookies are
  // left alone on failure, including a pre-existing password login.
  const jar = new Map(request.cookies.getAll().map(c => [c.name, c.value]));
  const writeCookies: Array<(response: NextResponse) => void> = [];
  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: true },
      cookies: {
        getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
        setAll(values) {
          for (const { name, value, options } of values) {
            if (value === '' || (typeof options?.maxAge === 'number' && options.maxAge <= 0)) jar.delete(name);
            else jar.set(name, value);
          }
          writeCookies.push(response => {
            for (const { name, value, options } of values) response.cookies.set(name, value, options);
          });
        },
      },
    },
  );
  let exchanging = false;
  try {
    // Do not switch identities in a browser already signed in. This is only a
    // session-presence check: getUser() before the PKCE exchange could clear an
    // absent session and its verifier. Validate the exchanged user below.
    const before = await db.auth.getSession();
    if (before.data.session) return move('/');
    if (before.error) return move('/?status=google');

    exchanging = true;
    const { data, error } = await db.auth.exchangeCodeForSession(codes[0]);
    if (error || !data.session) throw new Error('exchange');
    const { data: { user }, error: userError } = await db.auth.getUser();
    if (userError || !user?.email || !user.email_confirmed_at ||
        user.id !== process.env.SOCMED_ADMIN_USER_ID ||
        !user.identities?.some(identity => identity.provider === 'google')) throw new Error('identity');

    // Demand a fresh AAL1 login which can be elevated by an existing verified
    // TOTP factor. The existing /mfa handler performs the actual challenge.
    const state = await readMfaState(db);
    if (!state || state.currentLevel !== 'aal1' || state.nextLevel !== 'aal2') throw new Error('assurance');
    const factors = await db.auth.mfa.listFactors();
    if (factors.error || !Array.isArray(factors.data?.all)) throw new Error('factors');
    const verified = factors.data.all.filter(f => f.status === 'verified');
    if (!verified.length || verified.some(f => f.factor_type !== 'totp')) throw new Error('factor');

    const response = move('/mfa');
    writeCookies.forEach(write => write(response));
    return response;
  } catch {
    if (exchanging) {
      // Best-effort revocation of only the staged login; no cookie writes from
      // this client reach the browser even if revocation itself fails.
      try { await db.auth.signOut({ scope: 'local' }); } catch { /* fail closed */ }
    }
    return move('/?status=google');
  }
}
