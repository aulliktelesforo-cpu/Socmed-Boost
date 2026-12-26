import { NextResponse } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Used only by the confirmation email template. Always redirect to the known site.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token_hash = params.get('token_hash');
  if (authConfigured() && token_hash && params.get('type') === 'email') {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: 'email' });
    if (!error && data.user?.email_confirmed_at) {
      const response = NextResponse.redirect(new URL('/', siteUrl));
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  }
  const response = NextResponse.redirect(new URL('/?status=confirm', siteUrl));
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
