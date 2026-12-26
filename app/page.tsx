import { redirect } from 'next/navigation';
import Link from 'next/link';
import Dashboard from './dashboard';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const messages = {
  login: 'Sign-in failed. Check your email, password and email confirmation.',
  validate: 'Enter a valid email address and password.',
  password: 'Choose a password between 12 and 128 characters.',
  closed: 'New registration is currently paused while we test email delivery.',
  signup: 'Registration could not be completed. Please try again later.',
  sent: 'If registration is available for your address, check your inbox for a confirmation email.',
  confirm: 'That verification link is invalid or expired. Please request a new registration email or contact support.',
  verified: 'Email verified. You can now sign in.',
  signout: 'Unable to sign out. Try again.',
} as const;

function normalizedEmail(form: FormData) {
  const raw = form.get('email');
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

async function signIn(form: FormData) {
  'use server';
  const email = normalizedEmail(form);
  const password = form.get('password');
  if (!email || typeof password !== 'string' || !password || password.length > 128) redirect('/?status=validate');
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect('/?status=login');
  redirect('/');
}

async function signUp(form: FormData) {
  'use server';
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
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) redirect('/?status=signout');
  redirect('/');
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
    const metadataName = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name.trim().slice(0, 80) : '';
    const { data: profile } = await supabase.from('socmed_profiles').select('display_name').eq('user_id', user.id).maybeSingle();
    const name = profile?.display_name || metadataName || user.email.split('@')[0];
    return <>
      {params.status === 'signout' && <div role="alert" className="demo-warning fixed top-2 right-2 z-50">{messages.signout}</div>}
      <Dashboard name={name} email={user.email} logoutAction={signOut}/>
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
        <p className="muted mb-6">Account access is live for testing. Marketing services, orders and wallet balances remain demonstrations.</p>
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
        {registration ? <p className="muted text-center mt-6">Already registered? <Link className="underline text-blue-300" href="/">Sign in</Link></p> : <p className="muted text-center mt-6">New customer? <Link className="underline text-blue-300" href="/?mode=register">Create account</Link></p>}
        <p className="muted text-xs text-center mt-6">Testing only. Do not deposit money or enter payment details.</p>
      </section>
    </main>
  );
}
