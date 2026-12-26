import { randomUUID } from 'node:crypto';
import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const BASE = '/test-orders';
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
const labels = {pending:'Pending',in_progress:'In progress',completed:'Completed',cancelled:'Cancelled',failed:'Failed'} as const;
type Status = keyof typeof labels;
type Service = {service_code:string;service_name:string;unit_quote_minor:number;min_qty:number;max_qty:number};
type Event = {version:number;status:Status;created_at:string};
type Order = {id:string;service_name:string;quantity:number;unit_quote_minor:number;quote_minor:number;status:Status;version:number;created_at:string;updated_at:string;events:Event[];account_name?:string;account_email?:string};
function esc(x:unknown) {return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function obj(x:unknown):Record<string,unknown>|null {return x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;}
function uuid(x:unknown):x is string {return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);}
function integer(x:unknown,min:number,max:number):x is number {return typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;}
function str(x:unknown,max:number):x is string {return typeof x==='string'&&x.trim().length>0&&x.length<=max;}
function iso(x:unknown):x is string {return typeof x==='string'&&Number.isFinite(Date.parse(x));}
function isStatus(x:unknown):x is Status {return typeof x==='string'&&Object.hasOwn(labels,x);}
function allowed(s:Status):Status[] {return s==='pending'?['in_progress','cancelled']:s==='in_progress'?['completed','cancelled','failed']:[];}
function peso(minor:number){return new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(minor/100);}
function time(d:string){return new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(new Date(d));}
const warning='<p class="warning"><b>Simulation only.</b> These are fictional services and demo price quotes. Nothing is sent to SMMGen. Neither your PHP wallet nor your test credits (TC) are charged. Do not send money.</p>';

function services(value:unknown):Service[]|null {
  if(!Array.isArray(value)||!value.length||value.length>20)return null;
  const out:Service[]=[];
  for(const item of value){
    const s=obj(item);
    if(!s||!str(s.service_code,40)||!str(s.service_name,160)||!integer(s.unit_quote_minor,1,100000)||
      !integer(s.min_qty,1,100)||!integer(s.max_qty,s.min_qty,100)||out.some(v=>v.service_code===s.service_code))return null;
    out.push({service_code:s.service_code,service_name:s.service_name,unit_quote_minor:s.unit_quote_minor,min_qty:s.min_qty,max_qty:s.max_qty});
  }return out;
}
function orders(value:unknown,admin:boolean):Order[]|null {
  if(!Array.isArray(value)||value.length>50)return null;
  const out:Order[]=[];
  for(const item of value){
    const o=obj(item);
    if(!o||!uuid(o.id)||out.some(v=>v.id===o.id)||!str(o.service_name,160)||!integer(o.quantity,1,100)||
       !integer(o.unit_quote_minor,1,100000)||o.quote_minor!==o.quantity*o.unit_quote_minor||!isStatus(o.status)||
       !integer(o.version,1,3)||!iso(o.created_at)||!iso(o.updated_at)||!Array.isArray(o.events)||o.events.length!==o.version)return null;
    const events:Event[]=[];
    for(const item of o.events){
      const e=obj(item);
      if(!e||e.version!==events.length+1||!isStatus(e.status)||!iso(e.created_at)||
         (!events.length?e.status!=='pending':!allowed(events[events.length-1].status).includes(e.status)))return null;
      events.push({version:e.version as number,status:e.status,created_at:e.created_at});
    }
    if(events[events.length-1].status!==o.status)return null;
    const order:Order={id:o.id,service_name:o.service_name,quantity:o.quantity,unit_quote_minor:o.unit_quote_minor,
      quote_minor:o.quote_minor as number,status:o.status,version:o.version,created_at:o.created_at,updated_at:o.updated_at,events};
    if(admin){if(!str(o.account_name,160)||!str(o.account_email,320))return null;order.account_name=o.account_name;order.account_email=o.account_email;}
    out.push(order);
  }return out;
}
function render(title:string,body:string,code=200,owner=false,admin=false){
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5eadd;color:#102c43;font:14px/1.5 system-ui,sans-serif}main{max-width:850px;padding:24px 16px 40px;margin:auto}header{display:flex;align-items:center;gap:12px;margin-bottom:20px}.mark{display:grid;place-items:center;flex:none;width:46px;height:46px;color:white;font-size:26px;font-weight:800;background:linear-gradient(135deg,#174a6b,#081d33);border-radius:12px}header b{display:block;font-size:18px}header small{color:#58677a;font-size:11px;letter-spacing:1px}nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:28px}a{color:#174d70}h1{font-size:26px;line-height:1.2;letter-spacing:-.6px;margin:0 0 8px}h2{font-size:18px;margin:0 0 9px}p{margin:0 0 14px;color:#506075}.panel{padding:18px;margin:16px 0;border:1px solid #d0b279;border-radius:14px;background:#fffdf8}.warning,.notice,.error{padding:13px;border-radius:10px;margin:14px 0;line-height:1.5}.warning{color:#73501c;background:#fff2d5;border:1px solid #cda76b}.notice{color:#195b43;background:#e2f4e9;border:1px solid #8bb99f}.error{color:#922d43;background:#fbe8eb;border:1px solid #cc98a3}.muted{color:#546477;font-size:12px}.total{font-size:30px;font-weight:750;letter-spacing:-.8px;color:#102c43}.row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.number{font-variant-numeric:tabular-nums}.btn,button{display:inline-block;border:0;padding:12px 16px;border-radius:9px;font:600 14px system-ui,sans-serif;background:linear-gradient(135deg,#174a6b,#081d33);color:white;text-decoration:none;cursor:pointer;text-align:center}.secondary{background:#f5e5c7;border:1px solid #b88c46;color:#15374f}input,select{width:100%;padding:12px;color:#102c43;background:#fffdf8;border:1px solid #bda77f;border-radius:8px;font:inherit}input[type=checkbox]{width:auto;accent-color:#174a6b}label{display:block;font-size:13px;color:#253f56;margin:15px 0 8px;font-weight:650}.check{display:flex;align-items:flex-start;gap:10px;line-height:1.45;margin:18px 0;font-weight:500}.full{width:100%}.empty{text-align:center;padding:24px 10px;color:#506075}footer{font-size:12px;color:#536174;margin-top:28px}code{font-family:ui-monospace,monospace;font-size:11px;overflow-wrap:anywhere}.pill{font-size:12px;padding:5px 10px;border-radius:100px;background:#e2eaf1;color:#244d70;border:1px solid #9db4c7}.completed{color:#175d43;background:#ddf3e6;border-color:#8bb99f}.cancelled,.failed{color:#922d43;background:#fbe8eb;border-color:#cc98a3}.pending{color:#75501c;background:#fff1d0;border-color:#cda76b}.line{padding:10px 0;border-bottom:1px solid #dfcaa5}.event{padding:7px 0;color:#40526a}.amount{font-weight:750;font-size:17px}.break{overflow-wrap:anywhere}summary{cursor:pointer;color:#174d70;margin:12px 0}input:focus,select:focus,button:focus-visible,a:focus-visible{outline:2px solid #1e6087;outline-offset:2px}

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
</style></head><body><main><header><span class="mark">S</span><div><b>socmed-boost</b><small>${admin?'ADMIN · SIMULATED ORDERS':'CUSTOMER · SIMULATED ORDERS'}</small></div></header><nav><a href="/">Dashboard</a><a href="${NEW}">New test order</a><a href="${BASE}">My test orders</a>${owner?`<a href="${ADMIN}">Test order manager</a>`:''}</nav>${body}<footer>Private testing only · No real orders, payments, provider requests or wallet charges.</footer></main></body></html>`,{status:code,headers:HEADERS});
}
function fail(message:string,code=400,owner=false,admin=false){
  return render('Test orders unavailable',`<h1>Test orders unavailable</h1><p class="error">${esc(message)}</p><a class="btn secondary" href="${admin?ADMIN:BASE}">Review test orders</a>`,code,owner,admin);
}
function redirect(path:string){return new Response(null,{status:303,headers:{...HEADERS,Location:path}});}
async function authorize():Promise<{db:Db;owner:boolean}|Response>{
  if(!authConfigured())return fail('Account access is temporarily unavailable.',503);
  try{
    const db=await createServerSupabase();
    const {data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    return {db,owner:!!process.env.SOCMED_ADMIN_USER_ID&&user.id===process.env.SOCMED_ADMIN_USER_ID};
  }catch{return fail('Account access could not be verified.',503);}
}
const errors:Record<string,string>={
 DEMO_ORDER_DENIED:'Access denied.',
 DEMO_ORDER_INVALID:'Check the service, quantity and form.',
 DEMO_ORDER_CONFLICT:'The request was already used with different order details. Review your history.',
 DEMO_ORDER_QUOTE_CHANGED:'The quote changed. Return to New test order and preview it again.',
 DEMO_ORDER_LIMIT:'This account has reached the 100 simulated order limit.',
 DEMO_ORDER_NOT_FOUND:'The simulated order no longer exists.',
 DEMO_ORDER_STALE:'The status changed since this form opened. Review the latest history.',
 DEMO_ORDER_TRANSITION:'That status change is not allowed.',
};
async function newOrder(db:Db,owner:boolean,url:URL){
  const {data,error}=await db.rpc('socmed_demo_order_catalog');
  const catalog=!error?services(data):null;
  if(!catalog)return fail('The demo catalog could not be loaded.',503,owner);
  const preview=url.searchParams.get('view')==='preview';
  const selected=url.searchParams.get('service')??catalog[0].service_code;
  const raw=url.searchParams.get('quantity')??'1';
  const service=catalog.find(s=>s.service_code===selected);
  if(!service||!/^\d{1,3}$/.test(raw)||!integer(Number(raw),service.min_qty,service.max_qty))
    return render('Invalid simulated order',`<h1>Check your simulated order</h1><p class="error">Choose a demo service and enter a quantity between its listed minimum and maximum.</p><a class="btn" href="${NEW}">Start again</a>`,400,owner);
  const quantity=Number(raw);
  if(!preview)return render('New test order',`<h1>New test order</h1><p>Choose a fictional service and preview its sample price.</p>${warning}<section class="panel"><h2>Order details</h2><form method="get" action="${BASE}"><input type="hidden" name="view" value="preview"><label for="service">Demo service</label><select name="service" id="service" required>${catalog.map(s=>`<option value="${esc(s.service_code)}" ${s.service_code===selected?'selected':''}>${esc(s.service_name)} · ${esc(peso(s.unit_quote_minor))}/unit</option>`).join('')}</select><label for="quantity">Quantity (1–100)</label><input type="number" inputmode="numeric" min="1" max="100" step="1" id="quantity" name="quantity" value="${quantity}" required><p class="muted">Example price per unit. No real service will be delivered.</p><button class="full" type="submit">Preview test order</button></form></section>`,200,owner);
  const quote=quantity*service.unit_quote_minor;
  return render('Confirm test order',`<h1>Confirm test order</h1><p>Review the simulated quote before saving.</p>${warning}<section class="panel"><h2>${esc(service.service_name)}</h2><div class="row line"><span>Quantity</span><b>${quantity}</b></div><div class="row line"><span>Demo price per unit</span><b>${esc(peso(service.unit_quote_minor))}</b></div><div style="margin:18px 0"><span class="muted">Demo quote · not a charge</span><div class="total number">${esc(peso(quote))}</div></div><div class="row line"><span>Actual charge</span><b>₱0.00</b></div><div class="row line"><span>Test-credit debit</span><b>0.00 TC</b></div><form method="post" action="${BASE}"><input type="hidden" name="request_id" value="${randomUUID()}"><input type="hidden" name="service" value="${esc(service.service_code)}"><input type="hidden" name="quantity" value="${quantity}"><input type="hidden" name="expected_quote_minor" value="${quote}"><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>I understand this is only a simulated order.</span></label><button class="full" type="submit">Save simulated order</button></form><a class="btn secondary" style="margin-top:12px" href="${NEW}&service=${encodeURIComponent(service.service_code)}&quantity=${quantity}">Edit order</a></section>`,200,owner);
}
function orderCard(o:Order,admin:boolean){
  const next=allowed(o.status);
  return `<article class="panel break"><div class="row"><h2>${esc(o.service_name)}</h2><span class="pill ${o.status}">${labels[o.status]}</span></div><p class="muted"><code>${esc(o.id)}</code><br>${esc(time(o.created_at))} PHT</p>${admin?`<p><b>${esc(o.account_name)}</b><br><span class="muted">${esc(o.account_email)}</span></p>`:''}<div class="row line"><span>Quantity</span><b>${o.quantity}</b></div><div class="row line"><span>Demo unit price</span><b>${esc(peso(o.unit_quote_minor))}</b></div><div class="row line"><span>Demo quote</span><b class="amount">${esc(peso(o.quote_minor))}</b></div><p style="margin-top:12px" class="muted">Actual charge ₱0.00 · TC debit 0.00</p><details><summary>Status history (${o.events.length})</summary>${o.events.map(e=>`<div class="event"><b>${labels[e.status]}</b> · ${esc(time(e.created_at))} PHT</div>`).join('')}</details>${admin&&next.length?`<form method="post" action="${ADMIN}"><input type="hidden" name="id" value="${esc(o.id)}"><input type="hidden" name="version" value="${o.version}"><label for="status-${esc(o.id)}">Simulate next status</label><select id="status-${esc(o.id)}" name="status" required><option value="">Choose status</option>${next.map(s=>`<option value="${s}">${labels[s]}</option>`).join('')}</select><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>Change the simulated status only.</span></label><button type="submit" class="full secondary">Update test status</button></form>`:''}</article>`;
}
async function listOrders(db:Db,owner:boolean,admin:boolean,url:URL){
  const status=url.searchParams.get('status')??'all',query=(url.searchParams.get('q')??'').trim();
  if((status!=='all'&&!isStatus(status))||query.length>100)return fail('Invalid search filter.',400,owner,admin);
  const {data,error}=await db.rpc('socmed_demo_order_list',{p_status:status,p_query:query,p_admin:admin});
  if(error)return fail(error.message==='DEMO_ORDER_DENIED'?'Access denied.':'Test order records could not be loaded.',error.message==='DEMO_ORDER_DENIED'?403:503,owner,admin);
  const rows=orders(data,admin);
  if(!rows)return fail('Test order records could not be verified.',503,owner,admin);
  const title=admin?'Test order manager':'My test orders';
  const matches=uuid(query)&&rows.length===1&&rows[0].id===query;
  return render(title,`<div class="row"><div><h1>${title}</h1><p>${admin?'Review and simulate order status changes.':'Review your saved simulations and status history.'}</p></div>${admin?'':`<a class="btn" href="${NEW}">New test order</a>`}</div>${warning}${matches?`<p class="notice">Saved simulated order · ${labels[rows[0].status]}</p>`:''}<section class="panel"><h2>Find orders</h2><form method="get" action="${BASE}">${admin?'<input type="hidden" name="mode" value="admin">':''}<label for="q">Search ${admin?'ID, service or account':'ID or service'}</label><input id="q" name="q" maxlength="100" value="${esc(query)}" placeholder="Search test orders"><label for="status">Status</label><select name="status" id="status"><option value="all">All statuses</option>${Object.entries(labels).map(([s,l])=>`<option value="${s}" ${status===s?'selected':''}>${l}</option>`).join('')}</select><div class="actions" style="margin-top:12px"><button type="submit">Search</button><a href="${admin?ADMIN:BASE}">Clear filters</a></div></form></section><p class="muted">Showing ${rows.length} matching simulated orders (latest 50 maximum).</p>${rows.length?rows.map(o=>orderCard(o,admin)).join(''):'<section class="panel empty">No matching simulated orders.</section>'}`,200,owner,admin);
}

export async function GET(request:NextRequest){
  const auth=await authorize();if(auth instanceof Response)return auth;
  const url=new URL(request.url),mode=url.searchParams.get('mode'),view=url.searchParams.get('view');
  const admin=mode==='admin';
  if(admin&&!auth.owner)return fail('Administrator access required.',403);
  if(mode!==null&&!admin)return fail('Invalid view.',400,auth.owner);
  try{
    if(!admin&&(view==='new'||view==='preview'))return await newOrder(auth.db,auth.owner,url);
    if(view!==null)return fail('Invalid view.',400,auth.owner,admin);
    return await listOrders(auth.db,auth.owner,admin,url);
  }catch{return fail('The records could not be loaded. Try again.',503,auth.owner,admin);}
}
export async function POST(request:NextRequest){
  const auth=await authorize();if(auth instanceof Response)return auth;
  const url=new URL(request.url),mode=url.searchParams.get('mode'),admin=mode==='admin';
  if(admin&&!auth.owner)return fail('Administrator access required.',403);
  if((mode!==null&&!admin)||request.headers.get('origin')!==new URL(siteUrl).origin||
    !request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded'))
    return fail('Request not allowed. Open the test orders page directly.',403,auth.owner,admin);
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))return fail('Invalid request size.',400,auth.owner,admin);
  try{
    const body=await request.text();if(body.length>4096)return fail('Invalid request size.',400,auth.owner,admin);
    const form=new URLSearchParams(body),keys=admin?['id','version','status','confirm']:['request_id','service','quantity','expected_quote_minor','confirm'];
    if([...form.keys()].length!==keys.length||keys.some(k=>form.getAll(k).length!==1)||form.get('confirm')!=='yes')
      return fail('Invalid form or missing confirmation.',400,auth.owner,admin);
    if(admin){
      const id=form.get('id'),ver=form.get('version')??'',status=form.get('status');
      if(!uuid(id)||!/^\d$/.test(ver)||!integer(Number(ver),1,3)||!isStatus(status)||status==='pending')
        return fail('Invalid status change.',400,auth.owner,true);
      const {data,error}=await auth.db.rpc('socmed_demo_order_transition',{p_id:id,p_expected_version:Number(ver),p_status:status});
      if(error)return fail(Object.hasOwn(errors,error.message)?errors[error.message]:'Status change could not be confirmed. Review the latest history before retrying.',error.message==='DEMO_ORDER_DENIED'?403:400,auth.owner,true);
      const result=obj(data);
      if(!result||result.id!==id||result.version!==Number(ver)+1)return fail('Status change could not be confirmed. Review the latest history.',503,auth.owner,true);
      return redirect(ADMIN+'&q='+encodeURIComponent(id));
    }
    const id=form.get('request_id'),service=form.get('service'),qty=form.get('quantity')??'',quote=form.get('expected_quote_minor')??'';
    if(!uuid(id)||!str(service,40)||!/^\d{1,3}$/.test(qty)||!integer(Number(qty),1,100)||!/^\d{1,8}$/.test(quote)||!integer(Number(quote),1,10000000))
      return fail('Invalid order details.',400,auth.owner);
    const {data,error}=await auth.db.rpc('socmed_demo_order_create',{p_request_id:id,p_service_code:service,p_quantity:Number(qty),p_expected_quote_minor:Number(quote)});
    if(error)return fail(Object.hasOwn(errors,error.message)?errors[error.message]:'Order could not be confirmed. Check your test order history before retrying.',error.message==='DEMO_ORDER_DENIED'?403:400,auth.owner);
    const result=obj(data);
    if(!result||!uuid(result.id)||typeof result.replayed!=='boolean')return fail('Order outcome could not be confirmed. Check your test order history before retrying.',503,auth.owner);
    return redirect(BASE+'?q='+encodeURIComponent(result.id));
  }catch{return fail('The outcome could not be confirmed. Review the latest test order history before retrying.',503,auth.owner,admin);}
}
