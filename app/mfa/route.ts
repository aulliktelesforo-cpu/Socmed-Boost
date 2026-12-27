import type { NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

import { readMfaState, allowsAccess } from '@/lib/mfa';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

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
function esc(x:unknown){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function render(title:string,body:string,status=200){
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
:root{color-scheme:light;--navy:#102c43;--gold:#cba664;--midnight:linear-gradient(142deg,#174a6b,#0b2944 46%,#081d33);--champagne:linear-gradient(125deg,#fffefa,#fff9ed 51%,#f8ebd7);--satin:radial-gradient(ellipse at 92% 0%,#fffaf0,transparent 50%),linear-gradient(144deg,#f1dfc2,#fffaf1 25%,#f4e7d2 43%,#fffcf5 62%,#f0dfc2);--shadow:0 14px 35px -22px #7d5c3190,0 2px 6px #8c703211}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--satin) fixed;color:var(--navy);font:16px/1.55 system-ui,sans-serif}main{max-width:700px;margin:auto;padding:24px 16px 40px}header{display:flex;gap:12px;align-items:center;border-bottom:1px solid #d4b67f;padding-bottom:18px;margin-bottom:18px}.mark{display:grid;place-items:center;flex:none;width:48px;height:48px;border-radius:12px;border:1px solid var(--gold);background:var(--midnight);color:#fff9e9;font-size:26px;font-weight:800}header b{display:block;font-size:19px;font-weight:800;letter-spacing:-.5px}header small{display:block;font-size:11px;letter-spacing:1px;font-weight:650;color:#536174}nav{margin-bottom:25px;display:flex;gap:10px;flex-wrap:wrap}nav a{padding:10px 14px;border:1px solid #d4b67f;border-radius:9px;background:#fffaf0;text-decoration:none}a{color:#174d70;font-weight:650;text-underline-offset:3px;overflow-wrap:anywhere}h1{font-size:29px;line-height:1.2;margin:0 0 10px;letter-spacing:-.6px}h2{font-size:20px;margin:0 0 12px;line-height:1.3}p{color:#506075;margin:0 0 14px}.panel{margin:18px 0;padding:20px;border:1px solid #d0b279;border-radius:15px;background:var(--champagne);box-shadow:var(--shadow);min-width:0}.info{background:#fff1d5;color:#73501c;padding:14px 16px;border:1px solid #cda76b;border-radius:10px;margin:14px 0}.error{color:#922d43;background:#fbe8eb;border-color:#cc98a3}.success{color:#195b43;background:#e2f4e9;border-color:#8bb99f}dl{margin:0}dt{font-size:13px;color:#536174;margin-top:14px;font-weight:650}dd{margin:4px 0 12px;font-weight:650;overflow-wrap:anywhere}dd:last-child{margin-bottom:0}label{display:block;margin:14px 0 7px;font-size:14px;font-weight:650}input{width:100%;min-height:46px;padding:12px;color:var(--navy);background:#fffdf8;border:1px solid #bda77f;border-radius:9px;font:inherit;font-size:16px}input[type=checkbox]{width:auto;min-height:0;accent-color:#174a6b;margin:4px 0 0;flex:none}.check{display:flex;align-items:flex-start;gap:10px;font-size:14px;font-weight:500}button,.btn{border:1px solid var(--gold);background:var(--midnight);color:#fff9eb;display:inline-block;padding:13px 16px;border-radius:10px;cursor:pointer;font:650 15px system-ui,sans-serif;text-decoration:none;min-height:46px;text-align:center;width:100%;margin-top:12px}.secondary{background:#f5e5c7;color:#15374f}a:focus-visible,button:focus-visible,input:focus{outline:2px solid #1e6087;outline-offset:2px}.hint,footer{font-size:13px;color:#536174}.hint{margin-top:7px}.chip{display:inline-block;background:#e1f3e8;border:1px solid #8bb99f;color:#195b43;border-radius:40px;padding:4px 11px;font-size:12px;font-weight:650}footer{margin-top:25px}@media(max-width:420px){main{padding:18px 14px 35px}.panel{padding:16px}h1{font-size:26px}}
</style></head><body><main><header><span class="mark" aria-hidden="true">S</span><div><b>socmed-boost</b><small>ACCOUNT · AUTHENTICATOR</small></div></header><nav aria-label="Account navigation"><a href="/">Dashboard</a><a href="/account">Account settings</a></nav>${body}<footer>Private testing · Philippine time · No real order, payment or wallet changes.</footer></main></body></html>`,{status,headers:HEADERS});
}
function redirect(path:string){return new Response(null,{status:303,headers:{...HEADERS,Location:path}});}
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

type Factor = { id:string; factor_type:string; status:'verified'|'unverified'; name?:string };
type Account = { db:Db; id:string; email:string; state:NonNullable<Awaited<ReturnType<typeof readMfaState>>>; verified:Factor[]; pending:Factor[]; enrollmentAllowed:boolean; owner:boolean };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function notice(title:string,message:string,status=400){
  return render(title,`<h1>${esc(title)}</h1><p class="info error" role="alert">${esc(message)}</p><a class="btn secondary" href="/mfa">Return to authenticator settings</a><a class="btn secondary" href="/">Sign in / dashboard</a>`,status);
}
function unavailable(){return notice('Authenticator unavailable','Could not verify your sign-in security. Try again later.',503);}
async function authorize():Promise<Account|Response>{
  if(!authConfigured())return unavailable();
  try{
    const db=await createServerSupabase();
    const {data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    const state=await readMfaState(db);
    if(!state)return unavailable();
    const factors=await db.auth.mfa.listFactors();
    if(factors.error||!Array.isArray(factors.data?.all))return unavailable();
    const all:Factor[]=[];
    for(const f of factors.data.all){
      if(!uuid.test(f.id)||typeof f.factor_type!=='string'||(f.status!=='verified'&&f.status!=='unverified'))return unavailable();
      all.push({id:f.id,factor_type:f.factor_type,status:f.status,name:typeof f.friendly_name==='string'?f.friendly_name.slice(0,80):undefined});
    }
    const verified=all.filter(f=>f.status==='verified');
    const pending=all.filter(f=>f.status==='unverified');
    // A race or mismatched factor response must not open the enrollment flow.
    if((state.nextLevel==='aal2') !== (verified.length>0))return unavailable();
    // Enrollment stays within the database-approved sandbox accounts.
    // For the owner, also require the exact server-configured ID and the
    // existing database owner pricing gate. AAL1 with any verified factor
    // cannot enroll, confirm pending setup, or discard any factor.
    let enrollmentAllowed=false;
    const ownerId=process.env.SOCMED_ADMIN_USER_ID;
    const owner=!!ownerId&&uuid.test(ownerId)&&ownerId===user.id;
    if(ownerId&&uuid.test(ownerId)&&allowsAccess(state)){
      const gate=await db.rpc('socmed_demo_order_catalog');
      enrollmentAllowed=!gate.error&&Array.isArray(gate.data);
      if(enrollmentAllowed){
        const pricing=await db.from('socmed_catalog_pricing').select('id').eq('id',1).maybeSingle();
        // The configured owner identity and database owner role must agree.
        enrollmentAllowed=!pricing.error&&(owner?pricing.data?.id===1:pricing.data===null);
      }
    }
    return {db,id:user.id,email:user.email,state,verified,pending,enrollmentAllowed,owner};
  }catch{return unavailable();}
}
function form(a:Account,action:string,body:string,factor?:string){
  return `<form method="post" action="/mfa" enctype="application/x-www-form-urlencoded"><input type="hidden" name="action" value="${esc(action)}"><input type="hidden" name="account" value="${esc(a.id)}">${factor?`<input type="hidden" name="factor" value="${esc(factor)}">`:''}${body}</form>`;
}
function codeForm(a:Account,f:Factor,action:'verify'|'confirm',label:string){
  return form(a,action,`<label>6-digit authenticator code<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" minlength="6" required></label><button type="submit">${esc(label)}</button>`,f.id);
}
function signout(a:Account){return form(a,'signout','<button type="submit" class="secondary">Sign out of this device</button>');}
function canEnroll(a:Account){
  return a.enrollmentAllowed&&allowsAccess(a.state)&&a.verified.length<2&&a.verified.every(f=>f.factor_type==='totp');
}
function settings(a:Account){
  const active=a.verified.filter(f=>f.factor_type==='totp');
  if(!allowsAccess(a.state)){
    const forms=active.map((f,i)=>`<section class="panel"><h2>${esc(f.name||'Authenticator '+(i+1))}</h2>${codeForm(a,f,'verify','Verify and continue')}</section>`).join('');
    return render('Verify your sign-in',`<h1>Verify your sign-in</h1><p>Open Google Authenticator and enter the current code for Socmed-Boost.</p>${forms||'<p class="info error">No supported TOTP factor is available. Contact the site owner privately. Do not share your codes.</p>'}${signout(a)}`);
  }
  let enrollment='';
  if(canEnroll(a)){
    const pending=a.pending.filter(f=>f.factor_type==='totp');
    if(a.pending.length){
      enrollment=pending.map((f,i)=>`<section class="panel"><h2>Unfinished setup ${i+1}</h2><p>If you saved the setup key, enter the code from that entry. If not, discard this unfinished setup and start again. This cannot remove a verified authenticator.</p>${codeForm(a,f,'confirm','Finish setup')}${form(a,'discard','<button type="submit" class="secondary">Discard unfinished setup</button>',f.id)}</section>`).join('')||'<p class="info">An unsupported unfinished factor exists. Enrollment is paused.</p>';
    }else{
      enrollment=`<section class="panel"><h2>${active.length?'Add backup authenticator':'Set up Google Authenticator'}</h2><p>${active.length?'Use a separate device for the backup.':'Install Google Authenticator on your phone first.'} Keep a secure offline copy of each setup key. There is no email recovery or recovery-code feature in this test.</p>${form(a,'enroll','<label>Current password<input type="password" name="password" autocomplete="current-password" maxlength="128" required></label><label class="check"><input type="checkbox" name="ack" value="yes" required> I understand that losing access to all authenticators can lock me out. I will save the setup key securely.</label><button type="submit">Generate setup key</button>')}</section>`;
    }
  }else{
    enrollment='<p class="info">Setup is limited to approved private test accounts, with up to two TOTP factors. Removal of verified authenticators and automatic account recovery are not available.</p>';
  }
  return render('Two-factor authentication',`<h1>Two-factor authentication</h1><p>Google Authenticator · time-based codes</p>${a.owner?'<div class="info"><strong>Owner account.</strong> Keep both setup keys offline and add a backup on your second phone before signing out. Never delete a working authenticator.</div>':''}<section class="panel"><h2>Authenticator status</h2><p class="info ${active.length?'success':''}" role="status">${active.length?`Enabled · ${active.length} verified authenticator${active.length===1?'':'s'}`:'Not enabled'}</p><p>${active.length?'Your sign-in will require an authenticator code after your password.':'Your existing password sign-in is unchanged until setup is verified.'}</p></section>${enrollment}<a class="btn secondary" href="/account">Return to account settings</a>${signout(a)}`);
}
function setupPage(a:Account,f:Factor,secret:string){
  return render('Add your authenticator',`<h1>Add Google Authenticator</h1><section class="panel"><h2>1. Save the setup key</h2><p class="info">This secret is shown only now. Save it securely offline. Never share it, screenshot it for support, or send it in chat.</p><label>Setup key<input readonly value="${esc(secret)}" autocomplete="off" spellcheck="false"></label><h2>2. Add the key on your phone</h2><ol><li>Open Google Authenticator.</li><li>Tap +, then Enter a setup key.</li><li>Account name: ${esc(factorName(a))}.</li><li>Enter the key exactly and choose Time based.</li><li>Tap Add. Return here and enter the current six-digit code.</li></ol></section><section class="panel"><h2>3. Confirm setup</h2>${codeForm(a,f,'confirm','Confirm authenticator')}</section><a class="btn secondary" href="/mfa">Return to settings</a>`);
}
function factorName(a:Account){
  return 'Socmed-Boost'+(a.owner?' owner':'')+(a.verified.length?' backup':' primary');
}
async function provePassword(a:Account,password:string){
  // Isolated non-persisting client. Never replace the browser's live session
  // with the temporary AAL1 password-proof session.
  if(!password||password.length>128||password.includes('\x00'))return false;
  try{
    const proof=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const {data,error}=await proof.auth.signInWithPassword({email:a.email,password});
    if(error||!data.session)return false;
    const same=data.user?.id===a.id&&!!data.user.email_confirmed_at;
    const revoked=await proof.auth.signOut({scope:'local'});
    return same&&!revoked.error;
  }catch{return false;}
}
export async function GET(){
  const a=await authorize();
  return a instanceof Response?a:settings(a);
}
export async function POST(req:NextRequest){
  const site=req.headers.get('sec-fetch-site');
  if(new URL(req.url).search||req.headers.get('origin')!==new URL(siteUrl).origin||(site!==null&&site!=='same-origin'))return notice('Request denied','Open the configured Socmed-Boost website directly and try again.',403);
  const fields=await parseBody(req);
  if(!fields)return notice('Invalid form','Open authenticator settings again.');
  const action=fields.get('action');
  const keys=action==='enroll'?['action','account','password','ack']:action==='verify'||action==='confirm'?['action','account','factor','code']:action==='discard'?['action','account','factor']:action==='signout'?['action','account']:null;
  if(!keys||!exact(fields,keys))return notice('Invalid form','Open authenticator settings again.');
  const a=await authorize();
  if(a instanceof Response)return a;
  if(fields.get('account')!==a.id)return notice('Account changed','Reopen authenticator settings for your current account.',409);
  try{
    if(action==='signout'){
      const {error}=await a.db.auth.signOut({scope:'local'});
      return error?unavailable():redirect('/');
    }
    if(action==='enroll'){
      if(!canEnroll(a)||a.pending.length||fields.get('ack')!=='yes')return notice('Setup not allowed','Only eligible private test accounts can begin setup. Complete or discard any unfinished setup first.',403);
      if(!await provePassword(a,fields.get('password')!))return notice('Password not confirmed','Check your current password and try again.',403);
      // Repeat the fresh account/factor checks after the password proof.
      const latest=await authorize();
      if(latest instanceof Response)return latest;
      if(latest.id!==a.id||!canEnroll(latest)||latest.pending.length)return notice('Setup not allowed','Your account or factor status changed. Reopen settings.',409);
      const {data,error}=await latest.db.auth.mfa.enroll({factorType:'totp',friendlyName:factorName(latest)});
      if(error||!data||data.type!=='totp'||!uuid.test(data.id)||typeof data.totp?.secret!=='string'||!(/^[A-Z2-7]{16,128}={0,6}$/i.test(data.totp.secret)))return unavailable();
      return setupPage(latest,{id:data.id,status:'unverified',factor_type:'totp'},data.totp.secret);
    }
    const id=fields.get('factor')!;
    if(!uuid.test(id))return notice('Invalid factor','Reopen authenticator settings.');
    if(action==='discard'){
      if(!canEnroll(a)||!a.pending.some(f=>f.id===id&&f.factor_type==='totp'))return notice('Discard denied','Only an unfinished TOTP setup can be discarded.',403);
      const {error}=await a.db.auth.mfa.unenroll({factorId:id});
      return error?unavailable():redirect('/mfa');
    }
    const code=fields.get('code')!;
    if(!/^[0-9]{6}$/.test(code))return notice('Check your code','Enter exactly six digits from Google Authenticator.');
    const existing=a.verified.some(f=>f.id===id&&f.factor_type==='totp');
    const unfinished=a.pending.some(f=>f.id===id&&f.factor_type==='totp');
    if(action==='verify'?!existing:(!canEnroll(a)||!unfinished))return notice('Verification denied','Reopen authenticator settings and select an available factor.',403);
    const {data,error}=await a.db.auth.mfa.challengeAndVerify({factorId:id,code});
    if(error||!data?.access_token)return notice('Code not confirmed','Open Google Authenticator and try a fresh code. If setup was interrupted, keep your saved key and return to settings.',400);
    const confirmed=await a.db.auth.mfa.getAuthenticatorAssuranceLevel(data.access_token);
    if(confirmed.error||confirmed.data?.currentLevel!=='aal2')return unavailable();
    // Native MFA verification refreshes the SSR session cookies. A new GET
    // rechecks the actual session before any application data is displayed.
    return redirect(action==='confirm'?'/mfa':'/');
  }catch{return unavailable();}
}
