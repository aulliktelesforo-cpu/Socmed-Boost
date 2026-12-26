import { randomUUID } from 'node:crypto';
import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const BASE = '/wallet';
const ADMIN = '/wallet?mode=admin';
const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
type Db = Awaited<ReturnType<typeof createServerSupabase>>;
type Entry = {id:string;entry_no:number;delta_minor:number;balance_after_minor:number;reason:string;created_at:string};
type Ledger = {balance_minor:number;entry_count:number;entries:Entry[]};
type Account = {user_id:string;display_name:string;email:string};

function esc(x:unknown) { return String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!)); }
function obj(x:unknown):Record<string,unknown>|null { return x!==null && typeof x==='object' && !Array.isArray(x)?x as Record<string,unknown>:null; }
function uuid(x:unknown):x is string { return typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x); }
function integer(x:unknown,min:number,max:number):x is number { return typeof x==='number' && Number.isSafeInteger(x) && x>=min && x<=max; }
function validBalance(x:unknown):x is number { return integer(x,0,10000000); }
function credit(minor:number) { return (minor/100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2})+' TC'; }
function time(iso:string) { return new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(new Date(iso)); }
function decodeLedger(value:unknown):Ledger|null {
  const d=obj(value);
  if(!d||!validBalance(d.balance_minor)||!integer(d.entry_count,0,Number.MAX_SAFE_INTEGER)||
      !Array.isArray(d.entries)||d.entries.length!==Math.min(50,d.entry_count))return null;
  if(!d.entry_count && d.balance_minor!==0)return null;
  const entries:Entry[]=[];
  let expectBalance=d.balance_minor;
  let expectNo=d.entry_count;
  for(const value of d.entries) {
    const e=obj(value);
    if(!e||!uuid(e.id)||e.entry_no!==expectNo||!integer(e.delta_minor,-1000000,1000000)||e.delta_minor===0||
      !validBalance(e.balance_after_minor)||e.balance_after_minor!==expectBalance||
      typeof e.reason!=='string'||!e.reason.trim()||e.reason.length>320||
      typeof e.created_at!=='string'||!Number.isFinite(Date.parse(e.created_at)))return null;
    entries.push({id:e.id,entry_no:expectNo,delta_minor:e.delta_minor,balance_after_minor:e.balance_after_minor,reason:e.reason,created_at:e.created_at});
    expectBalance-=e.delta_minor;
    if(!validBalance(expectBalance))return null;
    expectNo--;
  }
  if(expectNo===0&&expectBalance!==0)return null;
  return {balance_minor:d.balance_minor,entry_count:d.entry_count,entries};
}
function decodeAccount(value:unknown):Account|null {
  const d=obj(value);
  return d&&uuid(d.user_id)&&typeof d.display_name==='string'&&typeof d.email==='string'?
    {user_id:d.user_id,display_name:d.display_name,email:d.email}:null;
}
function render(title:string,body:string,status=200,owner=false) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5eadd;color:#102c43;font:14px/1.5 system-ui,sans-serif}main{max-width:850px;padding:24px 16px 40px;margin:auto}header{display:flex;align-items:center;gap:12px;margin-bottom:20px}.mark{display:grid;place-items:center;width:46px;height:46px;color:white;font-size:26px;font-weight:800;background:linear-gradient(135deg,#174a6b,#081d33);border-radius:12px}header b{display:block;font-size:18px}header small{color:#58677a;font-size:11px;letter-spacing:1px}nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:28px}a{color:#174d70}h1{font-size:26px;line-height:1.2;letter-spacing:-.6px;margin:0 0 8px}h2{font-size:17px;margin:0 0 9px}p{margin:0 0 14px;color:#506075}.panel{padding:18px;margin:16px 0;border:1px solid #d0b279;border-radius:14px;background:#fffdf8}.warning,.notice,.error{padding:13px;border-radius:10px;margin:14px 0;line-height:1.5}.warning{color:#73501c;background:#fff2d5;border:1px solid #cda76b}.notice{color:#195b43;background:#e2f4e9;border:1px solid #8bb99f}.error{color:#922d43;background:#fbe8eb;border:1px solid #cc98a3}.muted{color:#546477;font-size:12px}.balance{font-size:31px;font-weight:750;letter-spacing:-.8px;overflow-wrap:anywhere;color:#102c43}.row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.number{font-variant-numeric:tabular-nums}.account{padding:15px 0;border-top:1px solid #dfcaa5;overflow-wrap:anywhere}.account:first-of-type{margin-top:12px}.account p{margin:4px 0 10px}.account strong{font-size:14px}.btn,button{display:inline-block;border:0;padding:12px 16px;border-radius:9px;font:600 14px system-ui,sans-serif;background:linear-gradient(135deg,#174a6b,#081d33);color:white;text-decoration:none;cursor:pointer;text-align:center}.secondary{background:#f5e5c7;border:1px solid #b88c46;color:#15374f}input,select{width:100%;padding:12px;color:#102c43;background:#fffdf8;border:1px solid #bda77f;border-radius:8px;font:inherit}input[type=checkbox]{width:auto;accent-color:#174a6b}label{display:block;font-size:13px;color:#253f56;margin:15px 0 8px;font-weight:650}.check{display:flex;align-items:flex-start;gap:10px;line-height:1.45;margin:18px 0;font-weight:500}.full{width:100%}.history-item{padding:13px 0;border-top:1px solid #d0b279;overflow-wrap:anywhere}.history-item:first-of-type{margin-top:12px}.plus{color:#176c50}.minus{color:#855719}.amount{font-weight:750;font-size:16px}.empty{text-align:center;padding:24px 10px;color:#506075}footer{font-size:12px;color:#536174;margin-top:28px}code{font-family:ui-monospace,monospace;font-size:11px;overflow-wrap:anywhere}

:root{color-scheme:light;--midnight:linear-gradient(142deg,#174a6b 0%,#0b2944 46%,#081d33 100%);--champagne:linear-gradient(125deg,#fffefa 0%,#fff9ed 51%,#f8ebd7 100%);--satin:radial-gradient(ellipse at 92% 0%,#fffaf0 0%,transparent 50%),linear-gradient(144deg,#f1dfc2 0%,#fffaf1 25%,#f4e7d2 43%,#fffcf5 62%,#f0dfc2 100%);--shadow:0 14px 35px -22px #7d5c3190,0 2px 6px #8c703211}
body{min-height:100vh;background-image:var(--satin);background-attachment:fixed}
.mark{flex:none;color:#fff6e5;background:var(--midnight);border:1px solid #d7b46d;box-shadow:0 5px 13px #0a274a24,inset 0 1px 0 #ffffff30}
header b{color:#102c43;font-weight:800;letter-spacing:-.4px}
header small{font-weight:650;overflow-wrap:anywhere}
a{font-weight:650;text-underline-offset:3px;overflow-wrap:anywhere}
h1{font-weight:800}
.panel,.card{background:var(--champagne);border-color:#d0b279;border-radius:15px;box-shadow:var(--shadow);min-width:0}
.btn,button{background:var(--midnight);border:1px solid #cba664;border-radius:9px;color:#fff9eb;box-shadow:0 5px 12px #122d4622;min-height:44px;line-height:1.4}
.btn:hover,button:hover{filter:brightness(1.1)}
.btn.secondary,button.secondary,.secondary{background:#f5e5c7;color:#15374f;border:1px solid #b88c46;box-shadow:none}
input,select{min-height:44px;color:#102c43;background:#fffdf8;font-size:16px}
input::placeholder{color:#647180}
input[type=checkbox]{min-height:0;flex:none;margin-top:3px;accent-color:#174d70}
input:focus,select:focus,button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid #1e6087;outline-offset:2px}
footer{color:#536174}
@media(max-width:420px){main{padding-left:14px;padding-right:14px}header{gap:10px}.panel,.card{padding:16px}.row{gap:8px}code{font-size:11px}.actions{align-items:stretch}.actions .btn{flex:1}}

main{padding-top:24px}
header{margin-bottom:15px;padding:0 0 16px;border-bottom:1px solid #d4b67f}
nav{gap:6px 10px;margin-bottom:25px}
nav a{display:inline-flex;align-items:center;min-height:40px;padding:8px 10px;border:1px solid #d4b67f;border-radius:8px;background:#fffaf0;color:#17425f;text-decoration:none;font-size:13px}
nav a:hover{background:#f3e5c8}
</style></head><body><main><header><span class="mark">S</span><div><b>socmed-boost</b><small>${owner?'ADMIN · TEST CREDIT MANAGER':'CUSTOMER · TEST CREDITS'}</small></div></header><nav><a href="/">Dashboard</a><a href="${BASE}">My test credits</a>${owner?`<a href="${ADMIN}">Wallet manager</a><a href="/admin/catalog">Service manager</a>`:''}</nav>${body}<footer>Testing only. No cash value, withdrawal, deposits or order placement.</footer></main></body></html>`,{status,headers:HEADERS});
}
function redirect(path:string) { return new Response(null,{status:303,headers:{...HEADERS,Location:path}}); }
function fail(message:string,status=400,owner=false) {return render('Test credits unavailable',`<h1>Test credits unavailable</h1><p class="error">${esc(message)}</p><a class="btn secondary" href="${owner?ADMIN:BASE}">Return</a>`,status,owner);}
async function authorize():Promise<{db:Db;owner:boolean}|Response> {
  if(!authConfigured())return fail('Account access is temporarily unavailable.',503);
  try {
    const db=await createServerSupabase();
    const {data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    return {db,owner:!!process.env.SOCMED_ADMIN_USER_ID&&user.id===process.env.SOCMED_ADMIN_USER_ID};
  } catch {return fail('Account access could not be verified.',503);}
}
function detailsUrl(id:string,notice='') {return ADMIN+'&user='+encodeURIComponent(id)+(notice?'&notice='+encodeURIComponent(notice):'');}
function ledgerBody(ledger:Ledger) {
  return `<section class="panel"><div class="muted">Test credit balance · not money</div><div class="balance number">${esc(credit(ledger.balance_minor))}</div><p class="muted">${ledger.entry_count.toLocaleString('en-PH')} recorded adjustments</p></section><section class="panel"><h2>Test transaction history</h2><p class="muted">Latest ${ledger.entries.length} of ${ledger.entry_count.toLocaleString('en-PH')} adjustments · Philippine time</p>${ledger.entries.length?ledger.entries.map(e=>`<article class="history-item"><div class="row"><div><strong>${e.delta_minor>0?'Credit added':'Credit removed'}</strong><div class="muted">${esc(time(e.created_at))}</div></div><div class="amount number ${e.delta_minor>0?'plus':'minus'}">${e.delta_minor>0?'+':'−'}${esc(credit(Math.abs(e.delta_minor)))}</div></div><p style="margin:8px 0">${esc(e.reason)}</p><div class="row muted"><span>Balance after: ${esc(credit(e.balance_after_minor))}</span><span>#${e.entry_no}</span></div><code class="muted">${esc(e.id)}</code></article>`).join(''):'<div class="empty">No test transactions yet.</div>'}</section>`;
}
const warning='<p class="warning">Test credits (TC) are simulated units. They are not Philippine pesos, have no cash value and cannot be used to place orders or make withdrawals. Your real wallet is unchanged.</p>';
async function customerPage(db:Db,owner:boolean) {
  const {data,error}=await db.rpc('socmed_test_wallet_snapshot');
  const ledger=!error?decodeLedger(data):null;
  if(!ledger)return fail('Your test credit records could not be loaded. No balance has been assumed.',503,owner);
  return render('My test credits',`<h1>My test credits</h1><p>View your own testing balance and adjustment history.</p>${warning}${ledgerBody(ledger)}`,200,owner);
}
async function directory(db:Db,query:string) {
  const {data,error}=await db.rpc('socmed_test_wallet_admin_list',{p_query:query});
  if(error||!Array.isArray(data)||data.length>50)return fail('Owner authorization or test credit database is unavailable.',503,true);
  const rows:string[]=[];
  for(const raw of data){
    const account=decodeAccount(raw),entry=obj(raw);
    if(!account||!entry||!validBalance(entry.balance_minor))return fail('The account directory could not be verified.',503,true);
    rows.push(`<article class="account"><div class="row"><div><strong>${esc(account.display_name)}</strong><p class="muted">${esc(account.email)}</p></div><b class="number">${esc(credit(entry.balance_minor))}</b></div><a class="btn secondary" href="${esc(detailsUrl(account.user_id))}">Manage test credits</a></article>`);
  }
  return render('Wallet manager',`<h1>Wallet manager</h1><p>Review confirmed accounts and adjust test credits only.</p>${warning}<section class="panel"><h2>Find account</h2><form method="get" action="${BASE}"><input type="hidden" name="mode" value="admin"><label for="q">Search by name, email or account ID</label><input id="q" name="q" maxlength="100" value="${esc(query)}" placeholder="Search accounts"><button style="margin-top:12px" type="submit">Search</button></form></section><section class="panel"><h2>Accounts</h2><p class="muted">Showing up to 50 confirmed accounts. Search to find more.</p>${rows.join('')||'<div class="empty">No matching accounts.</div>'}</section>`,200,true);
}
async function adminDetail(db:Db,id:string,notice:string|null) {
  const {data,error}=await db.rpc('socmed_test_wallet_admin_get',{p_user_id:id});
  const a=!error?decodeAccount(data):null, raw=obj(data);
  const ledger=raw?decodeLedger(raw.ledger):null;
  if(error)return fail('Owner authorization or test credit database is unavailable.',503,true);
  if(!a||!ledger||a.user_id!==id)return fail('The account or its test credit records are unavailable.',404,true);
  return render('Manage test credits',`<a href="${ADMIN}">‹ Back to accounts</a><h1 style="margin-top:16px">Manage test credits</h1><p>${esc(a.display_name)} · ${esc(a.email)}</p>${warning}${notice==='saved'?'<p class="notice">Test credit adjustment recorded.</p>':notice==='replayed'?'<p class="notice">This request was already recorded. No duplicate adjustment was made.</p>':''}<section class="panel"><h2>Record an adjustment</h2><p>Current test balance: <b>${esc(credit(ledger.balance_minor))}</b></p><form method="post" action="${ADMIN}"><input type="hidden" name="user_id" value="${esc(a.user_id)}"><input type="hidden" name="request_id" value="${randomUUID()}"><input type="hidden" name="expected_entry_no" value="${ledger.entry_count}"><label for="direction">Adjustment type</label><select name="direction" id="direction" required><option value="add">Add test credits</option><option value="remove">Remove test credits</option></select><label for="amount">Amount in test credits (TC)</label><input id="amount" name="amount" inputmode="decimal" placeholder="100.00" required maxlength="8" autocomplete="off"><p class="muted">0.01–10,000.00 TC per adjustment. Balance limit: 100,000.00 TC.</p><label for="reason">Reason (visible to the account holder)</label><input name="reason" id="reason" minlength="3" maxlength="160" required placeholder="Wallet feature test" autocomplete="off"><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>I confirm this adjustment is for test credits only, not money.</span></label><button class="full" type="submit">Record test adjustment</button></form></section>${ledgerBody(ledger)}`,200,true);
}
const safeErrors:Record<string,string>={
 TEST_WALLET_DENIED:'Administrator access required.',
 TEST_WALLET_INVALID:'Invalid adjustment. Check the amount, account and reason.',
 TEST_WALLET_NOT_FOUND:'The confirmed customer account was not found.',
 TEST_WALLET_REQUEST_CONFLICT:'This request token belongs to another adjustment. Check the account history.',
 TEST_WALLET_STALE:'The balance changed after this form opened. Review the latest history and try again.',
 TEST_WALLET_INSUFFICIENT:'Not enough test credits. No adjustment was made.',
 TEST_WALLET_LIMIT:'The adjustment would exceed the test balance limit. No adjustment was made.',
};
export async function GET(request:NextRequest) {
  const auth=await authorize(); if(auth instanceof Response)return auth;
  const url=new URL(request.url), mode=url.searchParams.get('mode');
  try {
    if(mode!=='admin')return await customerPage(auth.db,auth.owner);
    if(!auth.owner)return fail('Administrator access required.',403);
    const id=url.searchParams.get('user');
    if(id!==null)return uuid(id)?await adminDetail(auth.db,id,url.searchParams.get('notice')):fail('Invalid account ID.',400,true);
    const query=(url.searchParams.get('q')??'').trim();
    return query.length<=100?await directory(auth.db,query):fail('Search is too long.',400,true);
  } catch {return fail('The records could not be loaded. Try again.',503,auth.owner);}
}
export async function POST(request:NextRequest) {
  const auth=await authorize();if(auth instanceof Response)return auth;
  if(!auth.owner)return fail('Administrator access required.',403);
  const url=new URL(request.url);
  if(url.searchParams.get('mode')!=='admin'||request.headers.get('origin')!==new URL(siteUrl).origin||
    !request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded'))
    return fail('Request not allowed. Open the wallet manager directly.',403,true);
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))return fail('Invalid request size.',400,true);
  try {
    const body=await request.text();
    if(body.length>4096)return fail('Invalid request size.',400,true);
    const form=new URLSearchParams(body);
    const keys=['user_id','request_id','expected_entry_no','direction','amount','reason','confirm'];
    if([...form.keys()].length!==keys.length||keys.some(k=>form.getAll(k).length!==1))return fail('Invalid adjustment form.',400,true);
    const id=form.get('user_id'), token=form.get('request_id'), expected=form.get('expected_entry_no')??'', direction=form.get('direction');
    const amount=(form.get('amount')??'').trim(), reason=(form.get('reason')??'').trim();
    if(!uuid(id)||!uuid(token)||!/^\d{1,16}$/.test(expected)||!integer(Number(expected),0,Number.MAX_SAFE_INTEGER)||
      (direction!=='add'&&direction!=='remove')||!/^\d{1,5}(?:\.\d{1,2})?$/.test(amount)||
      reason.length<3||reason.length>160||/[\x00-\x1f\x7f]/.test(reason)||form.get('confirm')!=='yes')
      return fail('Check the account, amount, reason and confirmation.',400,true);
    const [whole,fraction='']=amount.split('.');
    const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
    if(!integer(minor,1,1000000))return fail('Enter 0.01 to 10,000.00 test credits.',400,true);
    const {data,error}=await auth.db.rpc('socmed_test_wallet_adjust',{
      p_user_id:id,p_request_id:token,p_expected_entry_no:Number(expected),p_delta_minor:direction==='add'?minor:-minor,p_reason:reason
    });
    if(error){
      const message=Object.hasOwn(safeErrors,error.message)?safeErrors[error.message]:'The adjustment could not be confirmed. Check the latest account history before retrying.';
      return render('Adjustment not confirmed',`<h1>Adjustment not confirmed</h1><p class="error">${esc(message)}</p><a class="btn" href="${esc(detailsUrl(id))}">Review account history</a>`,400,true);
    }
    const result=obj(data);
    if(!result||!uuid(result.entry_id)||typeof result.replayed!=='boolean')return fail('The outcome could not be confirmed. Review account history before retrying.',503,true);
    return redirect(detailsUrl(id,result.replayed?'replayed':'saved'));
  } catch {return fail('The outcome could not be confirmed. Review account history before retrying.',503,true);}
}
