import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import Link from 'next/link';
import Dashboard, { type CustomerDashboardData, type CustomerOrder, type OrderStatus } from './dashboard';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

import { allowsAccess, readMfaState } from '@/lib/mfa';
import { googleCallbackUrl, googlePilotEnabled, validatedGoogleAuthorizeUrl } from '@/lib/google-oauth';

export const dynamic = 'force-dynamic';

const messages = {
  request: 'Request not allowed. Open the configured website directly and try again.',
  login: 'Sign-in failed. Check your email, password and email confirmation.',
  validate: 'Enter a valid email address and password.',
  password: 'Choose a password between 12 and 128 characters.',
  closed: 'New registration is currently paused while we test email delivery.',
  signup: 'Registration could not be completed. Please try again later.',
  sent: 'If registration is available for your address, check your inbox for a confirmation email.',
  confirm: 'That verification link is invalid or expired. Please request a new registration email or contact support.',
  verified: 'Email verified. You can now sign in.',
  signout: 'Unable to sign out. Try again.',
  googleClosed: 'Google sign-in is currently unavailable. Use your existing password.',
  google: 'Google sign-in could not be completed. Use your existing password or contact the site owner privately.',
} as const;

function normalizedEmail(form: FormData) {
  const raw = form.get('email');
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

async function requireTrustedOrigin() {
  // The Next Server Action host check is retained; additionally reject missing
  // or non-production Origin headers for these account-changing actions.
  if ((await headers()).get('origin') !== new URL(siteUrl).origin) redirect('/?status=request');
}

async function signIn(form: FormData) {
  'use server';
  await requireTrustedOrigin();
  const email = normalizedEmail(form);
  const password = form.get('password');
  if (!email || typeof password !== 'string' || !password || password.length > 128) redirect('/?status=validate');
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect('/?status=login');
  redirect('/');
}

async function signInWithGoogle() {
  'use server';
  await requireTrustedOrigin();
  if (!googlePilotEnabled()) redirect('/?status=googleClosed');
  const supabase = await createServerSupabase();
  let destination: string | null = null;
  try {
    const current = await supabase.auth.getUser();
    if (!current.data.user && (!current.error || current.error.name === 'AuthSessionMissingError')) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: googleCallbackUrl(),
          queryParams: { prompt: 'select_account' },
          skipBrowserRedirect: true,
        },
      });
      if (!error) destination = validatedGoogleAuthorizeUrl(data.url);
    }
  } catch { /* Never reveal provider errors or tokens. */ }
  if (!destination) redirect('/?status=google');
  redirect(destination);
}

async function signUp(form: FormData) {
  'use server';
  await requireTrustedOrigin();
  // Registration stays closed until the account owner configures email delivery.
  if (process.env.SOCMED_ENABLE_SIGNUP !== 'true') redirect('/?mode=register&status=closed');
  const email = normalizedEmail(form);
  const password = form.get('password');
  const rawName = form.get('display_name');
  const displayName = typeof rawName === 'string' ? rawName.trim().slice(0, 80) : '';
  if (!email || !displayName || typeof password !== 'string') redirect('/?mode=register&status=validate');
  if (password.length < 12 || password.length > 128) redirect('/?mode=register&status=password');
  const supabase = await createServerSupabase();
  const { error, data } = await supabase.auth.signUp({
    email, password, options: { emailRedirectTo: siteUrl + '/auth', data: { display_name: displayName } },
  });
  if (error) redirect('/?mode=register&status=signup');
  if (data.session) {
    // The project must require verified email. Never grant access through this path.
    await supabase.auth.signOut({ scope: 'local' });
    redirect('/?mode=register&status=signup');
  }
  redirect('/?status=sent');
}

async function signOut() {
  'use server';
  await requireTrustedOrigin();
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) redirect('/?status=signout');
  redirect('/');
}


const orderStatuses = new Set<OrderStatus>(['pending','in_progress','completed','cancelled','partial','failed']);
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function whole(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
function parseDashboard(value: unknown): CustomerDashboardData | null {
  const d = record(value);
  if (!d) return null;
  const {wallet_balance_minor,total_orders,active_orders,completed_orders,total_spent_minor,orders} = d;
  // Phase 3 must never display unverified monetary amounts as usable funds.
  if (wallet_balance_minor !== 0 || total_spent_minor !== 0 ||
    !whole(total_orders) || !whole(active_orders) || !whole(completed_orders) ||
    active_orders + completed_orders > total_orders || !Array.isArray(orders) ||
    orders.length !== Math.min(50,total_orders)) return null;
  const history: CustomerOrder[] = [];
  const ids = new Set<string>();
  for (const row of orders) {
    const o = record(row);
    if (!o || typeof o.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.id) || ids.has(o.id) ||
      typeof o.service_name !== 'string' || !o.service_name.trim() || o.service_name.length > 480 ||
      !whole(o.quantity) || !o.quantity || o.charge_minor !== 0 ||
      typeof o.status !== 'string' || !orderStatuses.has(o.status as OrderStatus) ||
      typeof o.created_at !== 'string' || !Number.isFinite(Date.parse(o.created_at))) return null;
    ids.add(o.id);
    history.push({id:o.id,service_name:o.service_name,quantity:o.quantity,charge_minor:o.charge_minor,status:o.status as OrderStatus,created_at:o.created_at});
  }
  return {wallet_balance_minor,total_orders,active_orders,completed_orders,total_spent_minor,orders:history};
}

export default async function Home({ searchParams }: {
  searchParams: Promise<{ mode?: string; status?: string }>;
}) {
  const params = await searchParams;
  if (!authConfigured()) {
    return <main className="min-h-screen flex items-center justify-center px-5"><section className="panel p-8 w-full max-w-md"><h1 className="text-2xl font-bold">Socmed-Boost</h1><p className="muted mt-4">Account access is temporarily unavailable. Please contact the site owner.</p></section></main>;
  }
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  // Server-side validation is the gate, not a browser flag or an unverified session.
  if (user?.email_confirmed_at && user.email) {
    if (!allowsAccess(await readMfaState(supabase))) redirect('/mfa');
    const metadataName = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name.trim().slice(0, 80) : '';
    const { data: profile } = await supabase.from('socmed_profiles').select('display_name').eq('user_id', user.id).maybeSingle();
    const name = profile?.display_name || metadataName || user.email.split('@')[0];
    let dashboardData: CustomerDashboardData | null = null;
    try {
      const { data, error } = await supabase.rpc('socmed_customer_dashboard');
      if (!error) dashboardData = parseDashboard(data);
    } catch {
      // Missing records and service errors must never be presented as a zero balance.
    }
    return <>
      {(params.status === 'signout' || params.status === 'request') && <div role="alert" className="demo-warning fixed top-2 right-2 z-50">{messages[params.status]}</div>}
      <Dashboard name={name} email={user.email} data={dashboardData} isAdmin={!!process.env.SOCMED_ADMIN_USER_ID && user.id===process.env.SOCMED_ADMIN_USER_ID} logoutAction={signOut}/>
    </>;
  }

  const registration = params.mode === 'register';
  const enabled = process.env.SOCMED_ENABLE_SIGNUP === 'true';
  const message = typeof params.status === 'string' && Object.hasOwn(messages, params.status)
    ? messages[params.status as keyof typeof messages] : undefined;
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-5 py-10">
      <section className="panel w-full max-w-md p-6 sm:p-8 shadow-lg">
        <div className="brand !p-0 mb-8">
          <div className="brand-mark">S<span>.</span></div>
          <div><strong>socmed<span>-boost</span></strong><small>CUSTOMER PORTAL</small></div>
        </div>
        <h1 className="text-2xl font-bold mb-2">{registration ? 'Create your account' : 'Sign in to Socmed-Boost'}</h1>
        <p className="muted mb-6">Account access is live for testing. Customer services, orders and deposits are not available yet.</p>
        {message && <div className="demo-warning mb-5" role="status">{message}</div>}
        {registration && !enabled ? (
          <><div className="demo-warning my-6">New customer registration is not open yet. We are setting up email verification.</div><Link className="primary-btn full-btn block text-center" href="/">Back to sign in</Link></>
        ) : (
          <form action={registration ? signUp : signIn}>
            {registration && <><label className="field-label" htmlFor="display_name">Full name</label><input id="display_name" name="display_name" className="input" autoComplete="name" required maxLength={80}/></>}
            <label className="field-label" htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" className="input" placeholder="you@example.com" autoComplete="email" required maxLength={254}/>
            <label className="field-label" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" className="input" placeholder={registration ? 'At least 12 characters' : 'Enter your password'} autoComplete={registration ? 'new-password' : 'current-password'} required minLength={registration ? 12 : 1} maxLength={128}/>
            <button type="submit" className="primary-btn full-btn mt-6">{registration ? 'Create account' : 'Sign in'} <span aria-hidden>→</span></button>
          </form>
        )}
        {!registration && googlePilotEnabled() && <form action={signInWithGoogle} className="mt-4">
          <button type="submit" className="primary-btn full-btn">Continue with Google</button>
          <p className="muted text-xs text-center mt-2">Private owner sign-in test · authenticator required.</p>
        </form>}
        {registration ? <p className="muted text-center mt-6">Already registered? <Link className="underline text-blue-300" href="/">Sign in</Link></p> : <p className="muted text-center mt-6">New customer? <Link className="underline text-blue-300" href="/?mode=register">Create account</Link></p>}
        <p className="muted text-xs text-center mt-6">Testing only. Do not deposit money or enter payment details.</p>
      </section>
    </main>
  );
}
