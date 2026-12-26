import { randomUUID } from 'node:crypto';
import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const BASE = '/test-payments';
const ADMIN = BASE+'?mode=admin';
const NEW = BASE+'?view=new';
const HEADERS = {
  'Content-Type':'text/html; charset=utf-8',
  'Cache-Control':'private, no-store, max-age=0',
  'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
type Db = Awaited<ReturnType<typeof createServerSupabase>>;
const labels = {pending:'Pending',succeeded:'Successful',failed:'Failed',cancelled:'Cancelled'} as const;
type Status = keyof typeof labels;
type Payment = {id:string;amount_minor:number;status:Status;created_at:string;processed_at:string|null;credited_entry_id:string|null;credited_balance_after_minor:number|null;account_name?:string;account_email?:string};
function esc(x:unknown){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function obj(x:unknown):Record<string,unknown>|null{return x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;}
function uuid(x:unknown):x is string{return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);}
function integer(x:unknown,min:number,max:number):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;}
function str(x:unknown,max:number):x is string{return typeof x==='string'&&x.trim().length>0&&x.length<=max;}
function iso(x:unknown):x is string{return typeof x==='string'&&Number.isFinite(Date.parse(x));}
function isStatus(x:unknown):x is Status{return typeof x==='string'&&Object.hasOwn(labels,x);}
function credit(x:number){return (x/100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2})+' TC';}
function peso(x:number){return new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(x/100);}
function time(d:string){return new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(new Date(d));}
const warning='<p class="warning"><b>Sandbox only · no real money.</b> This is a mock payment simulator, not GCash, Maya, PayMongo or a real gateway. Successful simulations add noncash test credits (TC) automatically. TC cannot pay for orders, be withdrawn, or be exchanged for money. Never enter financial details or send money.</p>';
function decodePayments(value:unknown,admin:boolean):Payment[]|null{
  if(!Array.isArray(value)||value.length>50)return null;
  const rows:Payment[]=[];
  for(const raw of value){
    const p=obj(raw);
    if(!p||!uuid(p.id)||rows.some(r=>r.id===p.id)||!integer(p.amount_minor,100,100000)||
       !isStatus(p.status)||!iso(p.created_at))return null;
    if(p.status==='pending'?p.processed_at!==null:!iso(p.processed_at))return null;
    if(p.status==='succeeded'){
      if(!uuid(p.credited_entry_id)||!integer(p.credited_balance_after_minor,p.amount_minor,10000000))return null;
    }else if(p.credited_entry_id!==null||p.credited_balance_after_minor!==null)return null;
    const payment:Payment={id:p.id,amount_minor:p.amount_minor,status:p.status,created_at:p.created_at,
      processed_at:p.processed_at as string|null,credited_entry_id:p.credited_entry_id as string|null,
      credited_balance_after_minor:p.credited_balance_after_minor as number|null};
    if(admin){if(!str(p.account_name,160)||!str(p.account_email,320))return null;payment.account_name=p.account_name;payment.account_email=p.account_email;}
    rows.push(payment);
  }return rows;
}
function render(title:string,body:string,code=200,owner=false,admin=false){
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5eadd;color:#102c43;font:14px/1.5 system-ui,sans-serif}main{max-width:850px;padding:24px 16px 40px;margin:auto}header{display:flex;align-items:center;gap:12px;margin-bottom:20px}.mark{display:grid;place-items:center;flex:none;width:46px;height:46px;color:white;font-size:26px;font-weight:800;background:linear-gradient(135deg,#174a6b,#081d33);border-radius:12px}header b{display:block;font-size:18px}header small{color:#58677a;font-size:11px;letter-spacing:1px}nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:28px}a{color:#174d70}h1{font-size:26px;line-height:1.2;letter-spacing:-.6px;margin:0 0 8px}h2{font-size:18px;margin:0 0 9px}p{margin:0 0 14px;color:#506075}.panel{padding:18px;margin:16px 0;border:1px solid #d0b279;border-radius:14px;background:#fffdf8}.warning,.notice,.error{padding:13px;border-radius:10px;margin:14px 0;line-height:1.5}.warning{color:#73501c;background:#fff2d5;border:1px solid #cda76b}.notice{color:#195b43;background:#e2f4e9;border:1px solid #8bb99f}.error{color:#922d43;background:#fbe8eb;border:1px solid #cc98a3}.muted{color:#546477;font-size:12px}.total{font-size:30px;font-weight:750;letter-spacing:-.8px;color:#102c43}.row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.number{font-variant-numeric:tabular-nums}.btn,button{display:inline-block;border:0;padding:12px 16px;border-radius:9px;font:600 14px system-ui,sans-serif;background:linear-gradient(135deg,#174a6b,#081d33);color:white;text-decoration:none;cursor:pointer;text-align:center}.secondary{background:#f5e5c7;border:1px solid #b88c46;color:#15374f}input,select{width:100%;padding:12px;color:#102c43;background:#fffdf8;border:1px solid #bda77f;border-radius:8px;font:inherit}input[type=checkbox]{width:auto;accent-color:#174a6b}label{display:block;font-size:13px;color:#253f56;margin:15px 0 8px;font-weight:650}.check{display:flex;align-items:flex-start;gap:10px;line-height:1.45;margin:18px 0;font-weight:500}.full{width:100%}.empty{text-align:center;padding:24px 10px;color:#506075}footer{font-size:12px;color:#536174;margin-top:28px}code{font-family:ui-monospace,monospace;font-size:11px;overflow-wrap:anywhere}.pill{font-size:12px;padding:5px 10px;border-radius:100px;background:#e2eaf1;color:#244d70;border:1px solid #9db4c7}.succeeded{color:#175d43;background:#ddf3e6;border-color:#8bb99f}.cancelled,.failed{color:#922d43;background:#fbe8eb;border-color:#cc98a3}.pending{color:#75501c;background:#fff1d0;border-color:#cda76b}.line{padding:10px 0;border-bottom:1px solid #dfcaa5}.amount{font-weight:750;font-size:17px}.break{overflow-wrap:anywhere}input:focus,select:focus,button:focus-visible,a:focus-visible{outline:2px solid #1e6087;outline-offset:2px}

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
</style></head><body><main><header><span class="mark">S</span><div><b>socmed-boost</b><small>${admin?'ADMIN · SANDBOX PAYMENTS':'CUSTOMER · SANDBOX PAYMENTS'}</small></div></header><nav><a href="/">Dashboard</a><a href="${NEW}">New test top-up</a><a href="${BASE}">My test payments</a><a href="/wallet">Test credits</a>${owner?`<a href="${ADMIN}">Test payment manager</a>`:''}</nav>${body}<footer>Private sandbox only · No actual payment, payment information, cash value or real wallet changes.</footer></main></body></html>`,{status:code,headers:HEADERS});
}
function fail(message:string,code=400,owner=false,admin=false){
  return render('Test payments unavailable',`<h1>Test payments unavailable</h1><p class="error">${esc(message)}</p><div class="actions"><a class="btn secondary" href="${admin?ADMIN:BASE}">Review test payments</a><a href="/">Dashboard</a></div>`,code,owner,admin);
}
function redirect(path:string){return new Response(null,{status:303,headers:{...HEADERS,Location:path}});}
function checkoutUrl(id:string){return BASE+'?view=checkout&id='+encodeURIComponent(id);}
async function authorize():Promise<{db:Db;owner:boolean}|Response>{
  if(!authConfigured())return fail('Account access is temporarily unavailable.',503);
  try{
    const db=await createServerSupabase(),{data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    return {db,owner:!!process.env.SOCMED_ADMIN_USER_ID&&user.id===process.env.SOCMED_ADMIN_USER_ID};
  }catch{return fail('Account access could not be verified.',503);}
}
const errors:Record<string,string>={
 SANDBOX_PAYMENT_DENIED:'This sandbox is available only to approved test accounts.',
 SANDBOX_PAYMENT_INVALID:'Invalid test amount or checkout outcome.',
 SANDBOX_PAYMENT_CONFLICT:'This request ID already belongs to a different test amount.',
 SANDBOX_PAYMENT_PENDING:'A pending test payment already exists. Resume or cancel it from your history.',
 SANDBOX_PAYMENT_COUNT_LIMIT:'This account has reached the 50 sandbox payment limit.',
 SANDBOX_PAYMENT_NOT_FOUND:'Your test payment was not found.',
 SANDBOX_PAYMENT_FINAL:'This test payment already has a final outcome; no change was made.',
 SANDBOX_PAYMENT_BALANCE_LIMIT:'This credit would exceed the test balance limit. No credit was added. Review your balance or cancel the mock checkout.',
};
function rpcError(message:string,owner:boolean,admin=false){return fail(Object.hasOwn(errors,message)?errors[message]:'The test payment operation could not be confirmed. Review your payment history before retrying.',message==='SANDBOX_PAYMENT_DENIED'?403:Object.hasOwn(errors,message)?400:503,owner,admin);}
function card(p:Payment,admin:boolean,resume=true){
 const credited=p.status==='succeeded';
 return `<article class="panel break"><div class="row"><h2>Mock checkout</h2><span class="pill ${p.status}">${labels[p.status]}</span></div><p class="muted"><code>${esc(p.id)}</code><br>Created: ${esc(time(p.created_at))} PHT</p>${admin?`<p><b>${esc(p.account_name)}</b><br><span class="muted">${esc(p.account_email)}</span></p>`:''}<div class="row line"><span>Demo amount (not charged)</span><b>${esc(peso(p.amount_minor))}</b></div><div class="row line"><span>Actual charge</span><b>₱0.00</b></div><div class="row line"><span>Test credits added</span><b class="amount">${credited?'+'+esc(credit(p.amount_minor)):'0.00 TC'}</b></div>${credited?`<div class="row line"><span>Test balance after credit</span><b>${esc(credit(p.credited_balance_after_minor!))}</b></div><p class="muted" style="margin-top:12px">Ledger entry: <code>${esc(p.credited_entry_id)}</code></p>`:''}${p.processed_at?`<p class="muted" style="margin-top:12px">Finished: ${esc(time(p.processed_at))} PHT</p>`:''}${!admin&&resume&&p.status==='pending'?`<a class="btn" style="margin-top:14px" href="${esc(checkoutUrl(p.id))}">Resume mock checkout</a>`:''}</article>`;
}
async function getRows(db:Db,status:string,q:string,admin:boolean,owner:boolean):Promise<Payment[]|Response>{
 const {data,error}=await db.rpc('socmed_sandbox_payment_list',{p_status:status,p_query:q,p_admin:admin});
 if(error)return rpcError(error.message,owner,admin);
 const rows=decodePayments(data,admin);
 return rows??fail('The test payment records could not be verified.',503,owner,admin);
}
async function newPayment(db:Db,owner:boolean){
 const rows=await getRows(db,'pending','',false,owner);if(rows instanceof Response)return rows;
 if(rows.length)return render('Pending mock checkout',`<h1>Pending test payment</h1><p>Resume your existing simulation or cancel it before creating another.</p>${warning}${card(rows[0],false)}`,200,owner);
 return render('New test top-up',`<h1>Automatic Add Funds · sandbox</h1><p>Practice an automatic wallet top-up without paying money.</p>${warning}<section class="panel"><h2>Choose demo amount</h2><form method="post" action="${BASE}"><input type="hidden" name="action" value="create"><input type="hidden" name="request_id" value="${randomUUID()}"><label for="amount">Mock amount (PHP example only)</label><input type="number" id="amount" name="amount" inputmode="decimal" min="1.00" max="1000.00" step="0.01" value="100.00" required><p class="muted">1.00–1,000.00 per test payment. For this simulation, every ₱1.00 of demo amount corresponds to 1.00 TC; this is not a currency conversion and has no cash value.</p><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>I understand this is a test payment and no money will be collected.</span></label><button type="submit" class="full">Create mock checkout</button></form></section>`,200,owner);
}
async function checkout(db:Db,owner:boolean,id:string){
 const rows=await getRows(db,'all',id,false,owner);if(rows instanceof Response)return rows;
 if(rows.length!==1||rows[0].id!==id)return fail('Your test payment was not found.',404,owner);
 const p=rows[0],pending=p.status==='pending',ok=p.status==='succeeded';
 return render(pending?'Mock checkout':'Test payment result',`<h1>${pending?'Mock checkout':ok?'Test top-up successful':'Test payment '+labels[p.status].toLowerCase()}</h1><p>${pending?'Choose a simulated provider outcome. No account, card or e-wallet is used.':'Your recorded simulation result.'}</p>${warning}${ok?'<p class="notice">Successful mock payment recorded. Test credits were added automatically exactly once.</p>':''}${card(p,false,false)}${pending?`<section class="panel"><h2>Simulate payment outcome</h2><form method="post" action="${BASE}"><input type="hidden" name="action" value="finish"><input type="hidden" name="id" value="${esc(p.id)}"><label for="outcome">Mock provider result</label><select name="outcome" id="outcome" required><option value="">Choose result</option><option value="succeeded">Successful test payment</option><option value="failed">Failed test payment</option><option value="cancelled">Cancel test payment</option></select><p class="muted">A successful outcome automatically adds ${esc(credit(p.amount_minor))}. Failed/cancelled outcomes add nothing.</p><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>Record this simulated outcome only.</span></label><button class="full" type="submit">Simulate payment result</button></form></section>`:'<div class="actions"><a class="btn" href="/wallet">View test credit balance</a><a class="btn secondary" href="'+BASE+'">Payment history</a></div>'}`,200,owner);
}
async function listPage(db:Db,owner:boolean,admin:boolean,url:URL){
 const status=url.searchParams.get('status')??'all',q=(url.searchParams.get('q')??'').trim();
 if((status!=='all'&&!isStatus(status))||q.length>100)return fail('Invalid search filter.',400,owner,admin);
 const rows=await getRows(db,status,q,admin,owner);if(rows instanceof Response)return rows;
 const title=admin?'Test payment manager':'My test payments';
 return render(title,`<div class="row"><div><h1>${title}</h1><p>${admin?'Read-only monitoring of simulated outcomes and linked ledger entries.':'View mock payment requests and automatic test credit results.'}</p></div>${admin?'':`<a class="btn" href="${NEW}">New test top-up</a>`}</div>${warning}<section class="panel"><h2>Find test payments</h2><form method="get" action="${BASE}">${admin?'<input type="hidden" name="mode" value="admin">':''}<label for="q">Search ${admin?'payment ID or account':'payment ID'}</label><input name="q" id="q" maxlength="100" value="${esc(q)}" placeholder="Search payments"><label for="status">Status</label><select id="status" name="status"><option value="all">All statuses</option>${Object.entries(labels).map(([s,l])=>`<option value="${s}" ${status===s?'selected':''}>${l}</option>`).join('')}</select><div class="actions" style="margin-top:12px"><button type="submit">Search</button><a href="${admin?ADMIN:BASE}">Clear filters</a></div></form></section><p class="muted">Showing ${rows.length} matching sandbox records · latest 50 maximum.</p>${rows.length?rows.map(r=>card(r,admin)).join(''):'<section class="panel empty">No matching test payments.</section>'}`,200,owner,admin);
}
export async function GET(request:NextRequest){
 const auth=await authorize();if(auth instanceof Response)return auth;
 const url=new URL(request.url),mode=url.searchParams.get('mode'),admin=mode==='admin',view=url.searchParams.get('view');
 if(admin&&!auth.owner)return fail('Administrator access required.',403);
 if(mode!==null&&!admin)return fail('Invalid view.',400,auth.owner);
 try{
   if(!admin&&view==='new')return await newPayment(auth.db,auth.owner);
   if(!admin&&view==='checkout'){const id=url.searchParams.get('id');return uuid(id)?await checkout(auth.db,auth.owner,id):fail('Invalid payment ID.',400,auth.owner);}
   if(view!==null)return fail('Invalid view.',400,auth.owner,admin);
   return await listPage(auth.db,auth.owner,admin,url);
 }catch{return fail('Test payments could not be loaded. Try again.',503,auth.owner,admin);}
}
function amountMinor(s:string):number|null{
 if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(s))return null;
 const [whole,fraction='']=s.split('.');
 const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return integer(n,100,100000)?n:null;
}
export async function POST(request:NextRequest){
 const auth=await authorize();if(auth instanceof Response)return auth;
 const url=new URL(request.url);
 if(url.search||request.headers.get('origin')!==new URL(siteUrl).origin||
    !request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded'))
   return fail('Request not allowed. Open the sandbox payment page directly.',403,auth.owner);
 const len=request.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>4096))return fail('Invalid request size.',400,auth.owner);
 try{
   const body=await request.text();if(body.length>4096)return fail('Invalid request size.',400,auth.owner);
   const form=new URLSearchParams(body),action=form.get('action');
   const keys=action==='create'?['action','request_id','amount','confirm']:action==='finish'?['action','id','outcome','confirm']:null;
   if(!keys||[...form.keys()].length!==keys.length||keys.some(k=>form.getAll(k).length!==1)||form.get('confirm')!=='yes')
     return fail('Invalid form or missing confirmation.',400,auth.owner);
   if(action==='create'){
     const id=form.get('request_id'),minor=amountMinor((form.get('amount')??'').trim());
     if(!uuid(id)||minor===null)return fail('Enter a valid test amount from 1.00 to 1,000.00.',400,auth.owner);
     const {data,error}=await auth.db.rpc('socmed_sandbox_payment_create',{p_request_id:id,p_amount_minor:minor});
     if(error)return rpcError(error.message,auth.owner);
     const result=obj(data);
     if(!result||!uuid(result.id)||typeof result.replayed!=='boolean')return fail('The test payment could not be confirmed. Check your history.',503,auth.owner);
     return redirect(checkoutUrl(result.id));
   }
   const id=form.get('id'),outcome=form.get('outcome');
   if(!uuid(id)||!isStatus(outcome)||outcome==='pending')return fail('Choose a valid simulated result.',400,auth.owner);
   const {data,error}=await auth.db.rpc('socmed_sandbox_payment_finish',{p_id:id,p_outcome:outcome});
   if(error)return rpcError(error.message,auth.owner);
   const result=obj(data);
   if(!result||result.id!==id||result.status!==outcome||typeof result.replayed!=='boolean')
     return fail('The result could not be confirmed. Review your payment history and test credits before retrying.',503,auth.owner);
   return redirect(checkoutUrl(id));
 }catch{return fail('The result could not be confirmed. Review your payment history and test credits before retrying.',503,auth.owner);}
}
