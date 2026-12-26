import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// The root dashboard and authentication forms render dynamically. A fresh CSP
// nonce authorizes Next's own bootstrap scripts, not arbitrary injected scripts.
// The server-rendered admin/test route handlers keep their own stricter CSPs.
export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const development = process.env.NODE_ENV !== 'production';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", // existing inline React presentation styles
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  const requestHeaders = new Headers(request.headers);
  // Replace untrusted incoming values; Next reads the request CSP for the nonce.
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url?.startsWith('https://') && key?.startsWith('sb_publishable_')) {
    const supabase = createServerClient(url, key, {
      cookieOptions: { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: true },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          // Preserve the updated request cookies as well as the CSP nonce.
          const cookieHeader = request.headers.get('cookie');
          if (cookieHeader) requestHeaders.set('cookie', cookieHeader);
          else requestHeaders.delete('cookie');
          const previous = response;
          response = NextResponse.next({ request: { headers: requestHeaders } });
          previous.cookies.getAll().forEach(cookie => response.cookies.set(cookie));
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
          values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // Verify with the authentication service; do not trust browser-supplied cookies.
    await supabase.auth.getUser();
  }
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  return response;
}

export const config = { matcher: ['/'] };
