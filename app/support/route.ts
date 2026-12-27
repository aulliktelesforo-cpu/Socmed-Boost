import { randomUUID } from 'node:crypto';
import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const BASE = '/support';
const ADMIN = BASE+'?mode=admin';
const NEW = BASE+'?view=new';
const MAX_BODY = 32768;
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
const statuses = {open:'Open',awaiting_customer:'Awaiting customer',closed:'Closed'} as const;
const categories = {account:'Account access',test_credits:'Test credits',test_orders:'Simulated orders',test_payments:'Mock top-ups',website:'Website issue',other:'Other'} as const;
type Status = keyof typeof statuses;
type Category = keyof typeof categories;
type Ticket = {id:string;subject:string;category:Category;status:Status;version:number;created_at:string;updated_at:string;account_name?:string};
type Event = {version:number;actor_role:'customer'|'admin';kind:'message'|'closed';body:string|null;created_at:string};
const warning = '<p class="warning"><b>Private testing only.</b> Use sample details only. Do not include passwords, verification codes, payment details, government IDs, API keys or other sensitive information. Tickets cannot change balances, payments or orders. No email notifications are sent.</p>';
function esc(x:unknown){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function obj(x:unknown):Record<string,unknown>|null{return x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;}
function uuid(x:unknown):x is string{return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);}
function int(x:unknown,min:number,max:number):x is number{return typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;}
function str(x:unknown,min:number,max:number):x is string{return typeof x==='string'&&Array.from(x).length>=min&&Array.from(x).length<=max;}
function isStatus(x:unknown):x is Status{return typeof x==='string'&&Object.hasOwn(statuses,x);}
function isCategory(x:unknown):x is Category{return typeof x==='string'&&Object.hasOwn(categories,x);}
function iso(x:unknown):x is string{return typeof x==='string'&&Number.isFinite(Date.parse(x));}
function time(x:string){return new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(new Date(x))+' PHT';}
function detailUrl(id:string,admin:boolean){return BASE+'?'+(admin?'mode=admin&':'')+'view=ticket&id='+encodeURIComponent(id);}
function decodeTicket(raw:unknown,admin:boolean):Ticket|null{
  const t=obj(raw);
  if(!t||!uuid(t.id)||!str(t.subject,3,100)||!isCategory(t.category)||!isStatus(t.status)||!int(t.version,1,51)||!iso(t.created_at)||!iso(t.updated_at)||Date.parse(t.updated_at)<Date.parse(t.created_at))return null;
  const ticket:Ticket={id:t.id,subject:t.subject,category:t.category,status:t.status,version:t.version,created_at:t.created_at,updated_at:t.updated_at};
  if(admin){if(!str(t.account_name,1,80))return null;ticket.account_name=t.account_name;}
  return ticket;
}
function decodeDetail(raw:unknown,admin:boolean):{ticket:Ticket;events:Event[]}|null{
  const t=decodeTicket(raw,admin),r=obj(raw);
  if(!t||!r||!Array.isArray(r.events)||r.events.length!==t.version)return null;
  const events:Event[]=[];
  for(const rawEvent of r.events){
    const e=obj(rawEvent);
    if(!e||e.version!==events.length+1||(e.actor_role!=='customer'&&e.actor_role!=='admin')||!iso(e.created_at)||
       (e.kind!=='message'&&e.kind!=='closed')||(e.kind==='message'?!str(e.body,1,2000):e.body!==null)||
       (events.length===0&&(e.kind!=='message'||e.actor_role!=='customer'))||
       (events.length>0&&events[events.length-1].kind==='closed'))return null;
    events.push({version:e.version,actor_role:e.actor_role,kind:e.kind,body:e.body as string|null,created_at:e.created_at});
  }
  const last=events[events.length-1];
  if(!last||t.status!==(last.kind==='closed'?'closed':last.actor_role==='admin'?'awaiting_customer':'open'))return null;
  return {ticket:t,events};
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

textarea{display:block;width:100%;padding:12px;min-height:140px;resize:vertical;color:#102c43;background:#fffdf8;border:1px solid #bda77f;border-radius:8px;font:inherit;font-size:16px}textarea:focus{outline:2px solid #1e6087;outline-offset:2px}
.ticket-list{display:grid;gap:12px}.ticket-card{display:block;margin:0;padding:17px;text-decoration:none;color:#102c43}.ticket-card:hover{border-color:#a8803b;background:#fffaf0}.ticket-card h2{overflow-wrap:anywhere;margin:0}.ticket-card p{margin:8px 0 0}.pill.open{color:#73501c;background:#fff1d0;border-color:#cda76b}.pill.awaiting_customer{color:#214c72;background:#e0eef7;border-color:#9db4c7}.pill.closed{color:#175d43;background:#ddf3e6;border-color:#8bb99f}
.thread{display:grid;gap:12px}.event{padding:14px 16px;border:1px solid #dfcaa5;border-radius:12px;background:#fffdf8;min-width:0}.event.admin{background:#edf3f7;border-color:#a9bfd1}.event .message{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;color:#102c43}.event.closed{background:#f1eee4;text-align:center;font-size:13px}.event .by{font-weight:750}.event .date{font-size:12px;color:#536174}.hint{font-size:12px;color:#536174;margin:6px 0 0}.close-form{border-top:1px solid #dfcaa5;margin-top:20px;padding-top:4px}.section-title{margin:0 0 12px}.actions{gap:10px}main{max-width:780px}button:disabled{opacity:.65}a:focus-visible{outline:2px solid #1e6087;outline-offset:2px}
</style></head><body><main><header><span class="mark">S</span><div><b>socmed-boost</b><small>${admin?'ADMIN · SUPPORT TICKETS':'CUSTOMER · SUPPORT CENTRE'}</small></div></header><nav aria-label="Support navigation"><a href="/">Dashboard</a><a href="${BASE}">My tickets</a><a href="${NEW}">New ticket</a>${owner? `<a href="${ADMIN}">Ticket manager</a>`:''}</nav>${body}<footer>Private support sandbox · Philippine time · No real payment, wallet or order changes.</footer></main></body></html>`,{status:code,headers:HEADERS});
}
function fail(message:string,code=400,owner=false,admin=false,id?:string){
  const back=id?detailUrl(id,admin):admin?ADMIN:BASE;
  return render('Support unavailable',`<h1>Support unavailable</h1><p role="alert" class="error">${esc(message)}</p><div class="actions"><a class="btn secondary" href="${back}">Return to tickets</a><a href="/">Dashboard</a></div>`,code,owner,admin);
}
function redirect(path:string){return new Response(null,{status:303,headers:{...HEADERS,Location:path}});}
async function authorize():Promise<{db:Db;owner:boolean}|Response>{
  if(!authConfigured())return fail('Account access is temporarily unavailable.',503);
  try{
    const db=await createServerSupabase(),{data:{user},error}=await db.auth.getUser();
    if(error||!user?.email||!user.email_confirmed_at)return redirect('/');
    return {db,owner:!!process.env.SOCMED_ADMIN_USER_ID&&user.id===process.env.SOCMED_ADMIN_USER_ID};
  }catch{return fail('Account access could not be verified.',503);}
}
const errors:Record<string,[string,number]>={
  SUPPORT_DENIED:['Access is restricted to approved test accounts and the authorized administrator.',403],
  SUPPORT_NOT_FOUND:['Ticket not found or unavailable for your account.',404],
  SUPPORT_INVALID:['Check the required fields and try again.',400],
  SUPPORT_CONFLICT:['This submission reference has already been used for different content. Review your ticket history.',409],
  SUPPORT_TICKET_LIMIT:['The 50-ticket testing limit has been reached.',409],
  SUPPORT_OPEN_LIMIT:['You already have five active tickets. Close a resolved ticket before opening another.',409],
  SUPPORT_CLOSED:['This ticket has already been closed. Start a new ticket if you need further help.',409],
  SUPPORT_STALE:['This conversation changed. Open the latest ticket and review it before replying or closing.',409],
  SUPPORT_MESSAGE_LIMIT:['The conversation reached its 50-message testing limit. Close it and open a new ticket if needed.',409],
};
function rpcError(message:string,owner:boolean,admin=false,id?:string){
  const match=Object.hasOwn(errors,message)?errors[message]:undefined;
  return match?fail(match[0],match[1],owner,admin,id):fail('The support request could not be confirmed. Review your tickets before trying again.',503,owner,admin,id);
}
function hidden(name:string,value:string|number){return `<input type="hidden" name="${esc(name)}" value="${esc(value)}">`;}
function badge(s:Status,admin:boolean){return `<span class="pill ${s}">${esc(s==='awaiting_customer'&&!admin?'Awaiting your reply':statuses[s])}</span>`;}
function ticketMeta(t:Ticket,admin:boolean){return `<p class="muted break">${esc(categories[t.category])} · Updated ${esc(time(t.updated_at))}<br><code>${esc(t.id)}</code></p>${admin?`<p class="break"><b>Customer:</b> ${esc(t.account_name)}</p>`:''}`;}
async function listPage(db:Db,owner:boolean,admin:boolean,url:URL){
  const status=url.searchParams.get('status')??'all',q=(url.searchParams.get('q')??'').trim();
  if((status!=='all'&&!isStatus(status))||!str(q,0,100))return fail('Invalid ticket filters.',400,owner,admin);
  const {data,error}=await db.rpc('socmed_support_list',{p_admin:admin,p_status:status,p_q:q});
  if(error)return rpcError(error.message,owner,admin);
  if(!Array.isArray(data)||data.length>50)return fail('Ticket history could not be verified.',503,owner,admin);
  const tickets:Ticket[]=[];
  for(const t of data){const ticket=decodeTicket(t,admin);if(!ticket||tickets.some(x=>x.id===ticket.id))return fail('Ticket history could not be verified.',503,owner,admin);tickets.push(ticket);}
  const title=admin?'Support ticket manager':'My support tickets';
  return render(title,`<div class="row"><div><h1>${title}</h1><p>${admin?'Review and respond to private customer tickets.':'Send a concern and check replies here.'}</p></div>${!admin?`<a class="btn" href="${NEW}">+ New ticket</a>`:''}</div>${warning}<section class="panel"><h2>Find tickets</h2><form action="${BASE}" method="get">${admin?hidden('mode','admin'):''}<label for="q">Subject or ticket ID</label><input id="q" name="q" maxlength="100" value="${esc(q)}" placeholder="Search tickets"><label for="status">Status</label><select id="status" name="status"><option value="all">All statuses</option>${Object.entries(statuses).map(([key,label])=>`<option value="${key}" ${status===key?'selected':''}>${key==='awaiting_customer'&&!admin?'Awaiting your reply':label}</option>`).join('')}</select><div class="actions" style="margin-top:14px"><button type="submit">Search</button><a href="${admin?ADMIN:BASE}">Clear filters</a></div></form></section><p class="muted">Showing ${tickets.length} matching tickets · latest 50 maximum.</p><div class="ticket-list">${tickets.length?tickets.map(t=>`<a class="panel ticket-card" href="${detailUrl(t.id,admin)}"><div class="row"><h2>${esc(t.subject)}</h2>${badge(t.status,admin)}</div>${ticketMeta(t,admin)}<p><b>Open conversation →</b></p></a>`).join(''):'<section class="panel empty">No matching support tickets.</section>'}</div>`,200,owner,admin);
}
async function newTicket(db:Db,owner:boolean){
  // Check the database allowlist even before displaying a submission form.
  const {error}=await db.rpc('socmed_support_list',{p_admin:false,p_status:'all',p_q:''});
  if(error)return rpcError(error.message,owner);
  return render('New support ticket',`<h1>New support ticket</h1><p>Tell us what you need help with.</p>${warning}<section class="panel"><form method="post" action="${BASE}" accept-charset="UTF-8">${hidden('action','create')}${hidden('request_id',randomUUID())}<label for="category">Category</label><select id="category" name="category" required><option value="">Choose category</option>${Object.entries(categories).map(([key,label])=>`<option value="${key}">${esc(label)}</option>`).join('')}</select><label for="subject">Subject</label><input id="subject" name="subject" minlength="3" maxlength="100" required placeholder="Short description"><label for="body">Message</label><textarea id="body" name="body" maxlength="2000" required placeholder="Describe the testing issue"></textarea><p class="hint">Up to 2,000 characters. Text only, no attachments.</p><label class="check"><input type="checkbox" name="confirm" value="yes" required>I have not included sensitive information.</label><button class="full" type="submit">Submit ticket</button></form></section>`,200,owner);
}
async function detailPage(db:Db,owner:boolean,admin:boolean,id:string){
  const {data,error}=await db.rpc('socmed_support_get',{p_id:id,p_admin:admin});
  if(error)return rpcError(error.message,owner,admin);
  const d=decodeDetail(data,admin);if(!d||d.ticket.id!==id)return fail('Conversation could not be verified.',503,owner,admin);
  const t=d.ticket,back=admin?ADMIN:BASE;
  const fields=(action:string)=>hidden('action',action)+hidden('admin',admin?'yes':'no')+hidden('id',id)+hidden('version',t.version)+hidden('request_id',randomUUID());
  const thread=d.events.map(e=>e.kind==='closed'? `<div class="event closed"><b>Ticket closed by ${e.actor_role==='admin'?'support':'customer'}</b><br><span class="date">${esc(time(e.created_at))}</span></div>`: `<article class="event ${e.actor_role}"><div class="row"><span class="by">${e.actor_role==='admin'?'Support team':admin?'Customer':'You'}</span><time class="date" datetime="${esc(e.created_at)}">${esc(time(e.created_at))}</time></div><p class="message">${esc(e.body)}</p></article>`).join('');
  return render('Support ticket',`<a href="${back}">← Back to tickets</a><section class="panel"><div class="row"><h1 class="break">${esc(t.subject)}</h1>${badge(t.status,admin)}</div>${ticketMeta(t,admin)}</section>${warning}<section class="panel"><h2 class="section-title">Conversation</h2><div class="thread">${thread}</div></section>${t.status==='closed'?'<p class="notice">This ticket is closed. Open a new ticket if further help is needed.</p>':`<section class="panel"><h2>Reply</h2>${t.version>=50?'<p class="warning">Message limit reached. Close this ticket and start another if needed.</p>':`<form action="${BASE}" method="post" accept-charset="UTF-8">${fields('reply')}<label for="reply">Message</label><textarea id="reply" name="body" maxlength="2000" required></textarea><label class="check"><input type="checkbox" name="confirm" value="yes" required>I have not included sensitive information.</label><button class="full" type="submit">Send reply</button></form>`}<form class="close-form" action="${BASE}" method="post">${fields('close')}<label class="check"><input type="checkbox" name="confirm" value="yes" required>Confirm this issue is resolved. Closing cannot be undone.</label><button class="secondary full" type="submit">Close ticket</button></form></section>`}`,200,owner,admin);
}
export async function GET(request:NextRequest){
  const a=await authorize();if(a instanceof Response)return a;
  const url=new URL(request.url),mode=url.searchParams.get('mode'),admin=mode==='admin',view=url.searchParams.get('view');
  if(admin&&!a.owner)return fail('Administrator access required.',403);
  if(mode!==null&&!admin)return fail('Invalid ticket view.',400,a.owner);
  try{
    if(view==='new'&&!admin)return await newTicket(a.db,a.owner);
    if(view==='ticket'){const id=url.searchParams.get('id');return uuid(id)?await detailPage(a.db,a.owner,admin,id.toLowerCase()):fail('Invalid ticket ID.',400,a.owner,admin);}
    if(view!==null)return fail('Invalid ticket view.',400,a.owner,admin);
    return await listPage(a.db,a.owner,admin,url);
  }catch{return fail('Support tickets could not be loaded. Try again.',503,a.owner,admin);}
}
async function boundedBody(request:NextRequest){
  const len=request.headers.get('content-length');
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BODY))return null;
  const reader=request.body?.getReader();if(!reader)return null;
  let size=0;const decoder=new TextDecoder('utf-8',{fatal:true});let body='';
  try{
    while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>MAX_BODY){await reader.cancel();return null;}body+=decoder.decode(chunk.value,{stream:true});}
    return body+decoder.decode();
  }catch{return null;}
}
export async function POST(request:NextRequest){
  const a=await authorize();if(a instanceof Response)return a;
  if(new URL(request.url).search||request.headers.get('origin')!==new URL(siteUrl).origin||
    !/^application\/x-www-form-urlencoded(?:\s*;.*)?$/i.test(request.headers.get('content-type')??''))
    return fail('Request not allowed. Open the configured website directly.',403,a.owner);
  try{
    const body=await boundedBody(request);if(body===null)return fail('Invalid request size or encoding.',400,a.owner);
    const f=new URLSearchParams(body),action=f.get('action');
    const keys=action==='create'?['action','request_id','category','subject','body','confirm']:action==='reply'?['action','admin','id','version','request_id','body','confirm']:action==='close'?['action','admin','id','version','request_id','confirm']:null;
    const rid=f.get('request_id');
    if(!keys||[...f.keys()].length!==keys.length||keys.some(k=>f.getAll(k).length!==1)||f.get('confirm')!=='yes'||!uuid(rid))
      return fail('Invalid form or confirmation.',400,a.owner);
    const message=(f.get('body')??'').replace(/\r\n?/g,'\n').trim();
    const validMessage=str(message,1,2000)&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(message);
    if(action==='create'){
      const subject=(f.get('subject')??'').trim(),category=f.get('category');
      if(!isCategory(category)||!str(subject,3,100)||/[\u0000-\u001f\u007f]/.test(subject)||!validMessage)return fail('Enter a valid category, subject and message.',400,a.owner);
      const {data,error}=await a.db.rpc('socmed_support_create',{p_request_id:rid,p_category:category,p_subject:subject,p_body:message});
      if(error)return rpcError(error.message,a.owner);
      const r=obj(data);if(!r||!uuid(r.id)||typeof r.replayed!=='boolean')return fail('Ticket creation could not be confirmed. Review your ticket history.',503,a.owner);
      return redirect(detailUrl(r.id,false));
    }
    const admin=f.get('admin')==='yes',id=f.get('id'),version=f.get('version');
    if(admin&&!a.owner)return fail('Administrator access required.',403);
    if((!admin&&f.get('admin')!=='no')||!uuid(id)||!version||!/^\d{1,2}$/.test(version)||!int(Number(version),1,51)||(action==='reply'&&!validMessage))return fail('Invalid ticket reply or closure.',400,a.owner,admin);
    const cleanId=id.toLowerCase();
    const {data,error}=await a.db.rpc('socmed_support_respond',{p_id:cleanId,p_admin:admin,p_request_id:rid,p_expected_version:Number(version),p_kind:action==='reply'?'message':'closed',p_body:action==='reply'?message:null});
    if(error)return rpcError(error.message,a.owner,admin,cleanId);
    const r=obj(data);if(!r||r.id!==cleanId||typeof r.replayed!=='boolean')return fail('Ticket update could not be confirmed. Review the conversation.',503,a.owner,admin,cleanId);
    return redirect(detailUrl(cleanId,admin));
  }catch{return fail('Support request could not be completed. Review your tickets before trying again.',503,a.owner);}
}
