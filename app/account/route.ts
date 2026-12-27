import type { NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

import { allowsAccess, readMfaState } from '@/lib/mfa';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const BASE = '/account';
const MAX_BODY = 8192;
const HEADERS = {
  'Content-Type':'text/html; charset=utf-8',
  'Cache-Control':'private, no-store, max-age=0',
  'X-Robots-Tag':'noindex, nofollow, noarchive',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
type Db = Awaited<ReturnType<typeof createServerSupabase>>;
type Account = {db:Db; id:string; email:string; name:string; owner:boolean};
function esc(x:unknown){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function render(title:string,body:string,status=200){
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
:root{color-scheme:light;--navy:#102c43;--gold:#cba664;--midnight:linear-gradient(142deg,#174a6b,#0b2944 46%,#081d33);--champagne:linear-gradient(125deg,#fffefa,#fff9ed 51%,#f8ebd7);--satin:radial-gradient(ellipse at 92% 0%,#fffaf0,transparent 50%),linear-gradient(144deg,#f1dfc2,#fffaf1 25%,#f4e7d2 43%,#fffcf5 62%,#f0dfc2);--shadow:0 14px 35px -22px #7d5c3190,0 2px 6px #8c703211}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--satin) fixed;color:var(--navy);font:16px/1.55 system-ui,sans-serif}main{max-width:700px;margin:auto;padding:24px 16px 40px}header{display:flex;gap:12px;align-items:center;border-bottom:1px solid #d4b67f;padding-bottom:18px;margin-bottom:18px}.mark{display:grid;place-items:center;flex:none;width:48px;height:48px;border-radius:12px;border:1px solid var(--gold);background:var(--midnight);color:#fff9e9;font-size:26px;font-weight:800}header b{display:block;font-size:19px;font-weight:800;letter-spacing:-.5px}header small{display:block;font-size:11px;letter-spacing:1px;font-weight:650;color:#536174}nav{margin-bottom:25px;display:flex;gap:10px;flex-wrap:wrap}nav a{padding:10px 14px;border:1px solid #d4b67f;border-radius:9px;background:#fffaf0;text-decoration:none}a{color:#174d70;font-weight:650;text-underline-offset:3px;overflow-wrap:anywhere}h1{font-size:29px;line-height:1.2;margin:0 0 10px;letter-spacing:-.6px}h2{font-size:20px;margin:0 0 12px;line-height:1.3}p{color:#506075;margin:0 0 14px}.panel{margin:18px 0;padding:20px;border:1px solid #d0b279;border-radius:15px;background:var(--champagne);box-shadow:var(--shadow);min-width:0}.info{background:#fff1d5;color:#73501c;padding:14px 16px;border:1px solid #cda76b;border-radius:10px;margin:14px 0}.error{color:#922d43;background:#fbe8eb;border-color:#cc98a3}.success{color:#195b43;background:#e2f4e9;border-color:#8bb99f}dl{margin:0}dt{font-size:13px;color:#536174;margin-top:14px;font-weight:650}dd{margin:4px 0 12px;font-weight:650;overflow-wrap:anywhere}dd:last-child{margin-bottom:0}label{display:block;margin:14px 0 7px;font-size:14px;font-weight:650}input{width:100%;min-height:46px;padding:12px;color:var(--navy);background:#fffdf8;border:1px solid #bda77f;border-radius:9px;font:inherit;font-size:16px}input[type=checkbox]{width:auto;min-height:0;accent-color:#174a6b;margin:4px 0 0;flex:none}.check{display:flex;align-items:flex-start;gap:10px;font-size:14px;font-weight:500}button,.btn{border:1px solid var(--gold);background:var(--midnight);color:#fff9eb;display:inline-block;padding:13px 16px;border-radius:10px;cursor:pointer;font:650 15px system-ui,sans-serif;text-decoration:none;min-height:46px;text-align:center;width:100%;margin-top:12px}.secondary{background:#f5e5c7;color:#15374f}a:focus-visible,button:focus-visible,input:focus{outline:2px solid #1e6087;outline-offset:2px}.hint,footer{font-size:13px;color:#536174}.hint{margin-top:7px}.chip{display:inline-block;background:#e1f3e8;border:1px solid #8bb99f;color:#195b43;border-radius:40px;padding:4px 11px;font-size:12px;font-weight:650}footer{margin-top:25px}@media(max-width:420px){main{padding:18px 14px 35px}.panel{padding:16px}h1{font-size:26px}}
</style></head><body><main><header><span class="mark" aria-hidden="true">S</span><div><b>socmed-boost</b><small>ACCOUNT · SECURITY</small></div></header><nav aria-label="Account navigation"><a href="/">Dashboard</a><a href="${BASE}">Account settings</a></nav>${body}<footer>Private testing · Philippine time · No real order, payment or wallet changes.</footer></main></body></html>`,{status,headers:HEADERS});
}
function redirect(path:string){return new Response(null,{status:303,headers:{...HEADERS,Location:path}});}
function result(title:string,message:string,status:number,kind:'error'|'success'|'info'='error',back=BASE,button='Return to account settings'){
  return render(title,`<h1>${esc(title)}</h1><p class="info ${kind}" role="${kind==='error'?'alert':'status'}">${esc(message)}</p><a class="btn secondary" href="${esc(back)}">${esc(button)}</a>`,status);
}
async function authorize():Promise<Account|Response>{
  if(!authConfigured())return result('Account unavailable','Account access is not configured.',503);
  try{
    const db=await createServerSupabase();
    const {data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    if(!allowsAccess(await readMfaState(db)))return redirect('/mfa');
    let name=user.email.split('@')[0];
    try{
      const {data:profile,error:profileError}=await db.from('socmed_profiles').select('display_name').eq('user_id',user.id).maybeSingle();
      if(!profileError&&typeof profile?.display_name==='string'&&profile.display_name.trim())name=profile.display_name.trim().slice(0,80);
    }catch{/* A missing optional display name must not change authorization. */}
    return {db,id:user.id,email:user.email,name,owner:!!process.env.SOCMED_ADMIN_USER_ID&&user.id===process.env.SOCMED_ADMIN_USER_ID};
  }catch{return result('Account unavailable','Could not verify your account. Please try again.',503);}
}
function accountPage(a:Account){
  const binding=`<input type="hidden" name="account" value="${esc(a.id)}">`;
  return render('Account settings',`<h1>Account settings</h1><p>Manage your verified account and sign-in security.</p>
<section class="panel"><h2>Account information</h2><span class="chip">Email verified</span><dl><dt>Display name</dt><dd>${esc(a.name)}</dd><dt>Email address</dt><dd>${esc(a.email)}</dd><dt>Workspace role</dt><dd>${a.owner?'Owner':'Customer'}</dd><dt>Currency</dt><dd>PHP — Philippine Peso</dd><dt>Timezone</dt><dd>Asia/Manila (UTC+8)</dd></dl></section>
<section class="panel"><h2>Change password</h2><p>Use your current password to choose a new one. No reset email is required for this form. If your sign-in is older than 24 hours, sign in again first.</p>
<div class="info">Save your new password securely before submitting. Forgotten-password recovery is not yet available in this private test.</div>
<form method="post" action="${BASE}" enctype="application/x-www-form-urlencoded" accept-charset="UTF-8">
<input type="hidden" name="action" value="password">${binding}
<label for="current">Current password</label><input id="current" name="current" type="password" autocomplete="current-password" required maxlength="128">
<label for="new">New password</label><input id="new" name="new" type="password" autocomplete="new-password" required minlength="12" maxlength="72" aria-describedby="password-hint">
<p class="hint" id="password-hint">At least 12 characters, maximum 72 UTF-8 bytes. Use a unique password or a password manager.</p>
<label for="confirmation">Confirm new password</label><input id="confirmation" name="confirmation" type="password" autocomplete="new-password" required minlength="12" maxlength="72">
<button type="submit">Change password and sign out</button></form></section>
<section class="panel"><h2>Sign out all devices</h2><p>End your current sign-in and revoke refresh tokens for your other sessions. Already-issued access tokens may remain valid until they expire.</p>
<form method="post" action="${BASE}" enctype="application/x-www-form-urlencoded"><input type="hidden" name="action" value="global-signout">${binding}<label class="check"><input type="checkbox" name="confirm" value="yes" required> I want to sign out of every device, including this one.</label><button type="submit" class="secondary">Sign out all devices</button></form></section>
<section class="panel"><h2>Additional security</h2><p>Protect your sign-in with Google Authenticator (private testing).</p><a class="btn secondary" href="/mfa">Two-factor authentication</a><p class="hint">Email address updates and forgotten-password recovery are not yet available. Use <a href="/support">private support</a> for account questions. Never include your password or security codes.</p></section>`);
}
async function parseBody(req:NextRequest):Promise<URLSearchParams|null>{
  const type=req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const len=req.headers.get('content-length');
  if(type!=='application/x-www-form-urlencoded'||!req.body||(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BODY)))return null;
  const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let body='',size=0;
  try{
    while(true){
      const chunk=await reader.read();
      if(chunk.done)break;
      size+=chunk.value.byteLength;
      if(size>MAX_BODY){await reader.cancel();return null;}
      body+=decoder.decode(chunk.value,{stream:true});
    }
    body+=decoder.decode();
    // URLSearchParams is tolerant of malformed percent-encoding. Reject it explicitly.
    for(const part of body.split('&'))for(const segment of part.split('='))decodeURIComponent(segment.replace(/\+/g,' '));
    const fields=new URLSearchParams(body),seen=new Set<string>();
    for(const key of fields.keys()){if(seen.has(key))return null;seen.add(key);}
    return fields;
  }catch{return null;}finally{reader.releaseLock();}
}
function exact(fields:URLSearchParams,keys:string[]){return Array.from(fields.keys()).length===keys.length&&keys.every(key=>fields.has(key));}
function validPassword(p:string){return Array.from(p).length>=12&&Buffer.byteLength(p,'utf8')<=72&&!/\x00/.test(p)&&p.trim().length>0;}
export async function GET(){
  const a=await authorize();
  return a instanceof Response?a:accountPage(a);
}
export async function POST(req:NextRequest){
  const fetchSite=req.headers.get('sec-fetch-site');
  if(new URL(req.url).search||req.headers.get('origin')!==new URL(siteUrl).origin||(fetchSite!==null&&fetchSite!=='same-origin'))return result('Request denied','Open the configured Socmed-Boost website directly and try again.',403);
  const fields=await parseBody(req);
  if(!fields)return result('Invalid request','The submitted form was invalid. Open account settings and try again.',400);
  const action=fields.get('action');
  if(action==='password'?!exact(fields,['action','account','current','new','confirmation']):action==='global-signout'?!exact(fields,['action','account','confirm']):true)return result('Invalid request','Open account settings and submit the correct form.',400);
  const a=await authorize();
  if(a instanceof Response)return a;
  if(fields.get('account')!==a.id)return result('Account changed','You are signed in to a different account. Reopen account settings.',409);
  if(action==='global-signout'){
    if(fields.get('confirm')!=='yes')return result('Confirmation required','Confirm that you want to sign out of all devices.',400);
    try{
      const {error}=await a.db.auth.signOut({scope:'global'});
      if(error)return result('Sign-out not confirmed','Supabase could not confirm session revocation. Try again or contact support.',503);
      return result('Signed out','Your global sign-out request succeeded. Existing access tokens on other devices may remain valid until they expire.',200,'success','/','Return to sign in');
    }catch{return result('Sign-out not confirmed','The connection failed. Check your session before trying again.',503);}
  }
  const current=fields.get('current')!,password=fields.get('new')!,confirmation=fields.get('confirmation')!;
  if(!current||current.length>128||current.includes('\x00')||!validPassword(password)||password!==confirmation||password===current)return result('Check your passwords','Enter your current password and a different new password of at least 12 characters and at most 72 UTF-8 bytes. Make sure both new password fields match.',400);
  try{
    // Native server-side password proof: require_current_password is enabled in
    // Supabase configuration. No email, user ID, service key, cookie or token
    // accepted from the form can select a different user.
    const {data,error}=await a.db.auth.updateUser({current_password:current,password});
    if(error){
      if(error.code==='reauthentication_needed'||error.code==='reauthentication_not_valid'||error.code==='session_not_found')return result('Recent sign-in required','You must be signed in recently to change your password. Sign out and sign in with your current password, then retry.',403);
      if(error.code==='weak_password'||error.code==='same_password'||error.code==='validation_failed')return result('Choose a different password','Supabase rejected the new password. Use a new unique password meeting the password requirements.',400);
      if(error.code==='invalid_credentials'||error.code==='current_password_required'||error.code==='invalid_current_password')return result('Password change rejected','Check your current password and try again.',400);
      if(error.status===429)return result('Try again later','Too many requests. Wait before retrying.',429);
      return result('Password change not confirmed','Supabase did not confirm the change. If necessary, test the new password in a separate private tab before retrying. Do not lose your saved passwords.',503);
    }
    if(!data.user||data.user.id!==a.id)return result('Password change not confirmed','The account response could not be verified. Check your new password privately in a separate browser tab before retrying.',503);
  }catch{return result('Password change not confirmed','The connection failed. The change may have completed; test the new password in a separate private tab before retrying.',503);}
  // The password update has succeeded. A later logout failure is not a failed
  // password change and must never be reported as such.
  try{
    const {error}=await a.db.auth.signOut({scope:'global'});
    if(!error)return result('Password changed','Your new password was saved and the global sign-out request succeeded. Sign in again with the new password. Other devices’ existing access tokens may remain valid until expiry.',200,'success','/','Sign in with new password');
  }catch{/* Report the separate unconfirmed sign-out below. */}
  return result('Password changed','Your new password was saved, but we could not confirm global sign-out. Keep the new password and use Sign out all devices again when available.',503,'info');
}
