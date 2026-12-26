import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const API_URL = 'https://my.smmgen.com/api/v2';
const BASE = '/admin/catalog';
const PAGE_SIZE = 25;
const MAX_RESPONSE = 16 * 1024 * 1024;
const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

type Db = Awaited<ReturnType<typeof createServerSupabase>>;
type PriceSettings = { fx_php_per_usd: number | string | null; markup_pct: number | string | null };
type ProviderRow = { service_id: number; provider_name: string; provider_category: string; provider_type: string; provider_rate_usd: string; min_qty: number | null; max_qty: number | null; refill: boolean | null; cancel: boolean | null };
type Service = Omit<ProviderRow, 'provider_rate_usd'> & { provider_rate_usd: number | string; available: boolean; customer_name: string | null; customer_category: string | null; provider_rate_unit: number | null; sale_unit: number | null; sale_price_php: number | string | null; selected: boolean; last_seen_import: string };
const SERVICE_FIELDS = 'service_id,provider_name,provider_category,provider_type,provider_rate_usd,min_qty,max_qty,refill,cancel,available,customer_name,customer_category,provider_rate_unit,sale_unit,sale_price_php,selected,last_seen_import';

function esc(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function cleanText(value: unknown, limit: number): string | null {
  if (typeof value !== 'string') return null;
  const s = value.replace(/\0/g, '').trim();
  return s && s.length <= limit ? s : null;
}
function numberText(value: unknown, maxWhole: number, maxDecimals: number): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const s = String(value).trim();
  return new RegExp(`^\\d{1,${maxWhole}}(?:\\.\\d{1,${maxDecimals}})?$`).test(s) ? s : null;
}
function integer(value: unknown, min = 1, max = Number.MAX_SAFE_INTEGER): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (!/^\d{1,16}$/.test(String(value).trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
}
function flag(value: unknown): boolean | null {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return null;
}
function normalizeCatalog(raw: unknown): { rows: ProviderRow[]; skipped: number } {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 50000) throw new Error('invalid catalog');
  const ids = new Set<number>();
  const rows: ProviderRow[] = [];
  let skipped = 0;
  for (const entry of raw) {
    const e = object(entry);
    const id = integer(e?.service);
    const name = cleanText(e?.name, 1000);
    const category = cleanText(e?.category, 1000);
    const rate = numberText(e?.rate, 18, 12);
    if (id === null || ids.has(id) || !name || !category || rate === null) { skipped++; continue; }
    ids.add(id);
    rows.push({ service_id: id, provider_name: name, provider_category: category, provider_type: cleanText(e?.type, 200) ?? 'Unknown', provider_rate_usd: rate, min_qty: integer(e?.min, 0), max_qty: integer(e?.max, 0), refill: flag(e?.refill), cancel: flag(e?.cancel) });
  }
  if (!rows.length) throw new Error('no recognized services');
  return { rows, skipped };
}

async function readProvider(action: 'balance' | 'services', apiKey: string): Promise<unknown> {
  const response = await fetch(API_URL, { method: 'POST', body: new URLSearchParams({ key: apiKey, action }), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(18000) });
  if (!response.ok || !response.body) throw new Error('provider unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let raw = '', bytes = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > MAX_RESPONSE) throw new Error('provider response too large');
      raw += decoder.decode(result.value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); }
}

function render(title: string, content: string, status = 200) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | Socmed-Boost</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f5eadd;color:#102c43;font:14px/1.48 system-ui,sans-serif}main{max-width:1180px;margin:auto;padding:clamp(16px,4vw,36px)}header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:24px;flex-wrap:wrap}.brand{display:flex;align-items:center;gap:10px}.mark{background:linear-gradient(140deg,#174a6b,#081d33);border-radius:12px;width:42px;height:42px;display:grid;place-items:center;font:bold 24px system-ui}.brand b{font-size:19px;letter-spacing:-.4px}.brand small{display:block;color:#58677a;font-size:10px;letter-spacing:1px}h1{font-size:clamp(25px,4vw,34px);line-height:1.15;margin:0 0 9px;letter-spacing:-.6px}h2{font-size:18px;margin:0 0 12px}h3{font-size:15px;margin:0 0 6px;overflow-wrap:anywhere}p{color:#506075;margin:0 0 12px}a{color:#174d70;text-underline-offset:3px}.panel,.card{background:#fffdf8;border:1px solid #d0b279;border-radius:13px;padding:17px;margin:14px 0}.note{background:#fff2d5;color:#75501c;border:1px solid #cda76b;padding:12px 14px;border-radius:9px;margin:14px 0}.notice{background:#e2f4e9;border:1px solid #8bb99f;color:#195b43;padding:12px 14px;border-radius:9px;margin:14px 0}.error{background:#fbe8eb;border:1px solid #cc98a3;color:#922d43;padding:12px;border-radius:9px;margin:14px 0}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin:20px 0}.stat{margin:0}.stat small{color:#546477;display:block}.stat b{font-size:26px;display:block;margin-top:6px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.grid>*{min-width:0}.service-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}.service-list article{margin:0;display:flex;flex-direction:column;min-width:0}.service-list .edit{margin-top:auto}.meta{font-size:12px;color:#546477;overflow-wrap:anywhere}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.between{justify-content:space-between}label{display:block;color:#253f56;font-size:12px;font-weight:600;margin:12px 0 6px}input,select{width:100%;border:1px solid #bda77f;background:#fffdf8;color:#102c43;padding:11px 12px;border-radius:8px;font:inherit}input[type=checkbox]{width:auto;accent-color:#174a6b}.check{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:500;margin:18px 0}.btn,button{display:inline-block;background:linear-gradient(135deg,#174a6b,#081d33);border:none;color:white;border-radius:8px;padding:12px 16px;font:700 13px system-ui;cursor:pointer;text-decoration:none;text-align:center}.btn.secondary,button.secondary{background:#f5e5c7;color:#15374f;border:1px solid #b88c46}.full{width:100%}.pill{display:inline-block;border:1px solid #bda77f;border-radius:20px;color:#506075;padding:4px 8px;font-size:11px}.pill.good{background:#ddf3e6;color:#175d43;border-color:#8bb99f}.pill.warn{background:#fff1d0;color:#75501c;border-color:#cda76b}.muted{color:#536174;font-size:12px}.data{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 14px}.data>div{background:#fffdf8;border-radius:8px;padding:9px;overflow-wrap:anywhere}.data small{display:block;color:#58677a}.data b{font-size:13px}.pager{display:flex;justify-content:space-between;gap:10px;align-items:center;margin:20px 0}.footer{color:#536174;margin-top:24px;font-size:12px}.spacer{margin-top:14px}.empty{padding:24px;text-align:center;color:#536174}details summary{cursor:pointer;color:#174d70;font-weight:650}.help{font-size:12px;color:#546477;margin:8px 0 0}@media(max-width:620px){.grid{grid-template-columns:1fr}.panel{padding:15px}header nav{width:100%}.row .btn{flex:1}.stats{grid-template-columns:1fr 1fr}}
  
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

header{padding-bottom:16px;border-bottom:1px solid #d4b67f}
nav a{color:#17425f}
.data>div{background:#f4e8d1;border:1px solid #e0cda8}
.stat{border-top:2px solid #c99e54}
</style></head><body><main><header><div class="brand"><span class="mark">S</span><div><b>socmed-boost</b><small>ADMIN • SERVICE MANAGER</small></div></div><nav class="row"><a href="${BASE}">Catalog</a><a href="/admin/provider">Provider test</a><a href="/">Customer dashboard</a></nav></header>${content}<footer class="footer">Private workspace. No order placement, customer visibility or payment changes.</footer></main></body></html>`, { status, headers: HEADERS });
}
function redirect(path: string) { return new Response(null, { status: 303, headers: { ...HEADERS, Location: path } }); }
function errorPage(message: string, status = 400) { return render('Catalog unavailable', `<h1>Catalog unavailable</h1><p class="error">${esc(message)}</p><a class="btn secondary" href="${BASE}">Back to service manager</a>`, status); }

async function authorize(): Promise<Db | Response> {
  if (!authConfigured()) return errorPage('Account access is temporarily unavailable.', 503);
  try {
    const db = await createServerSupabase();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user?.email || !user.email_confirmed_at) return redirect('/');
    if (!process.env.SOCMED_ADMIN_USER_ID || user.id !== process.env.SOCMED_ADMIN_USER_ID) return errorPage('Administrator access required.', 403);
    const gate = await db.from('socmed_catalog_pricing').select('id').eq('id', 1).maybeSingle();
    if (gate.error || !gate.data) return errorPage('Private catalog database is not configured for this owner. Run the supplied catalog SQL in Supabase.', 503);
    return db;
  } catch { return errorPage('Authentication could not be verified.', 503); }
}

async function importCatalog(db: Db) {
  const apiKey = process.env.SMMGEN_API_KEY?.trim();
  if (!apiKey) return errorPage('Provider API key is missing.', 503);
  let runId: string | null = null;
  try {
    const [balance, raw] = await Promise.all([readProvider('balance', apiKey), readProvider('services', apiKey)]);
    // Do not assume provider currency from the local dashboard's display currency.
    if (object(balance)?.currency !== 'USD') return errorPage('The provider API did not confirm USD. No catalog changes were made.', 400);
    const { rows, skipped } = normalizeCatalog(raw);
    const start = await db.rpc('socmed_catalog_begin', { p_expected: rows.length, p_skipped: skipped, p_currency: 'USD' });
    if (start.error || typeof start.data !== 'string') return errorPage('Could not start an import. Check the database setup or wait for the previous import to finish (an interrupted run expires after 15 minutes).', 409);
    runId = start.data;
    const batches: ProviderRow[][] = [];
    for (let i = 0; i < rows.length; i += 400) batches.push(rows.slice(i, i + 400));
    // Bound concurrency. A failure is handled only after the current wave has settled.
    for (let offset = 0; offset < batches.length; offset += 4) {
      const group = batches.slice(offset, offset + 4);
      const results = await Promise.allSettled(group.map(batch => db.from('socmed_catalog_stage').insert(batch.map(row => ({ ...row, import_id: runId })))));
      if (results.some(result => result.status === 'rejected' || result.value.error)) throw new Error('staging failed');
    }
    const finalized = await db.rpc('socmed_catalog_finalize', { p_id: runId });
    if (finalized.error || Number(finalized.data) !== rows.length) throw new Error('finalization unverified');
    return redirect(`${BASE}?notice=imported`);
  } catch {
    if (runId) { try { await db.rpc('socmed_catalog_fail', { p_id: runId }); } catch { /* No provider data or secrets are logged. */ } }
    return errorPage('Import could not be confirmed. Reopen the catalog to check the last completed import. The catalog replacement is transactional; nothing was published or ordered. Try again after the connection or database issue is resolved.', 503);
  }
}

function formString(form: FormData, key: string): string { const v = form.get(key); return typeof v === 'string' ? v.trim() : ''; }
function valueField(name: string, label: string, value: unknown, attrs = '') { return `<label for="${name}">${esc(label)}</label><input id="${name}" name="${name}" value="${esc(value)}" ${attrs}>`; }
function queryPattern(text: string) { return `%${text.replace(/[\\%_]/g, '\\$&')}%`; }
function countLabel(n: number | null) { return n === null ? '—' : n.toLocaleString('en-US'); }
function php(value: unknown) { const n = Number(value); return Number.isFinite(n) && value !== null && value !== undefined ? `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not priced'; }
function computeEstimate(rate: number | string, rateUnit: number, saleUnit: number, settings: PriceSettings) {
  // These are only user-reviewed estimates, never amounts charged to a customer.
  if (settings.fx_php_per_usd === null || settings.markup_pct === null) return null;
  const cost = Number(rate) * Number(settings.fx_php_per_usd) * saleUnit / rateUnit;
  const price = Math.ceil(cost * (1 + Number(settings.markup_pct) / 100) * 100) / 100;
  return Number.isFinite(cost) && Number.isFinite(price) && cost >= 0 && price <= 999999999999.99 ? { cost, price } : null;
}
async function loadPricing(db: Db): Promise<PriceSettings | null> {
  const r = await db.from('socmed_catalog_pricing').select('fx_php_per_usd,markup_pct').eq('id',1).maybeSingle();
  return r.error || !r.data ? null : r.data as PriceSettings;
}
async function savePricing(db: Db, f: FormData) {
  const fx = numberText(formString(f,'fx'), 5, 6), markup = numberText(formString(f,'markup'), 5, 2);
  if (!fx || Number(fx) <= 0 || Number(fx) > 10000 || markup === null || Number(markup) > 10000) return errorPage('Enter a valid positive PHP-per-USD conversion rate and nonnegative markup percentage.');
  const r = await db.from('socmed_catalog_pricing').update({ fx_php_per_usd: fx, markup_pct: markup }).eq('id',1).select('id').maybeSingle();
  return r.error || !r.data ? errorPage('Pricing preferences could not be saved.',503) : redirect(`${BASE}?notice=pricing`);
}
async function loadService(db: Db, id: number): Promise<Service | null> {
  const r = await db.from('socmed_catalog_services').select(SERVICE_FIELDS).eq('service_id',id).maybeSingle();
  return r.error || !r.data ? null : r.data as unknown as Service;
}
function supportsSelection(s: Service) { return s.available && s.provider_type === 'Default' && !!s.min_qty && s.max_qty !== null && s.max_qty >= s.min_qty; }
async function saveService(db: Db, f: FormData) {
  const id = integer(formString(f,'service_id'));
  if (!id) return errorPage('Invalid service ID.');
  const service = await loadService(db,id);
  if (!service) return errorPage('Service not found.',404);
  if (service.last_seen_import !== formString(f,'import_id')) return errorPage('The provider catalog changed. Reopen the service and review the current details.',409);
  const ownerName = formString(f,'customer_name'), ownerCategory = formString(f,'customer_category');
  const rateRaw = formString(f,'provider_rate_unit'), saleRaw = formString(f,'sale_unit'), priceRaw = formString(f,'sale_price_php');
  const rateUnit = rateRaw ? integer(rateRaw,1,1000000) : null, saleUnit = saleRaw ? integer(saleRaw,1,1000000) : null;
  let price = priceRaw ? numberText(priceRaw,12,2) : null;
  if (ownerName.length > 160 || ownerCategory.length > 120 || (rateRaw && !rateUnit) || (saleRaw && !saleUnit) || (priceRaw && (price === null || Number(price) <= 0))) return errorPage('Check your name, category, quantity units and positive PHP price (at most two decimal places).');
  const settings = await loadPricing(db);
  if (!settings) return errorPage('Pricing configuration could not be loaded.',503);
  const estimate = rateUnit && saleUnit ? computeEstimate(service.provider_rate_usd,rateUnit,saleUnit,settings) : null;
  if (formString(f,'save_mode') === 'suggest') {
    if (!estimate || estimate.price <= 0) return errorPage('Set your conversion rate, markup and verified quantity units before calculating a suggested price.');
    price = estimate.price.toFixed(2);
  }
  const selected = f.get('selected') === 'yes';
  if (selected && (!supportsSelection(service) || !rateUnit || !saleUnit || !price || !estimate || Number(price) < estimate.cost)) return errorPage('Selection requires an available supported service, verified rate unit, valid quantity limits, configured conversion rate/markup and a selling price covering the estimated provider cost.');
  // Provider values are never editable through this form or database column grants.
  const r = await db.from('socmed_catalog_services').update({ customer_name: ownerName || null, customer_category: ownerCategory || null, provider_rate_unit: rateUnit, sale_unit: saleUnit, sale_price_php: price, selected }).eq('service_id',id).eq('last_seen_import',formString(f,'import_id')).select('service_id').maybeSingle();
  if (r.error || !r.data) return errorPage('The service may have changed during import. Reopen its settings and confirm the current provider details.',409);
  return redirect(`${BASE}?service=${id}&notice=saved`);
}

function noticeText(code: string | null) { return code === 'imported' ? '<p class="notice">Catalog import confirmed. New services are private and unselected by default.</p>' : code === 'pricing' ? '<p class="notice">Pricing preferences saved. Existing selling prices did not change automatically.</p>' : code === 'saved' ? '<p class="notice">Service settings saved. Nothing is published to customers.</p>' : ''; }
async function servicePage(db: Db, id: number, notice: string | null) {
  const [service, settings] = await Promise.all([loadService(db,id),loadPricing(db)]);
  if (!service || !settings) return errorPage('Service not available.',404);
  const s = service;
  const canSelect = supportsSelection(s);
  const estimate = s.provider_rate_unit && s.sale_unit ? computeEstimate(s.provider_rate_usd,s.provider_rate_unit,s.sale_unit,settings) : null;
  const p = `<a href="${BASE}">‹ Back to catalog</a><h1 class="spacer">Edit service #${s.service_id}</h1><p>${esc(s.provider_name)}</p>${noticeText(notice)}<div class="grid"><section class="panel"><h2>Provider details</h2><p class="meta">${esc(s.provider_category)} · ${esc(s.provider_type)}</p><div class="data"><div><small>Raw API rate</small><b>USD ${esc(s.provider_rate_usd)}</b></div><div><small>Availability</small><b>${s.available?'Available':'Unavailable'}</b></div><div><small>Minimum</small><b>${esc(s.min_qty ?? 'Unknown')}</b></div><div><small>Maximum</small><b>${esc(s.max_qty ?? 'Unknown')}</b></div><div><small>Refill</small><b>${s.refill===null?'Unknown':s.refill?'Yes':'No'}</b></div><div><small>Cancel</small><b>${s.cancel===null?'Unknown':s.cancel?'Yes':'No'}</b></div></div><p class="note">Provider rate unit is not specified in the API response. Verify the unit in SMMGen before setting it. Only standard Default services with valid limits can be selected for future review.</p></section><section class="panel"><h2>Customer-facing settings (draft)</h2><form method="post" action="${BASE}"><input type="hidden" name="action" value="save-service"><input type="hidden" name="service_id" value="${s.service_id}"><input type="hidden" name="import_id" value="${esc(s.last_seen_import)}">${valueField('customer_name','Custom service name (optional)',s.customer_name,'maxlength="160"')}${valueField('customer_category','Custom customer category (optional)',s.customer_category,'maxlength="120"')}${valueField('provider_rate_unit','Verified provider rate quantity',s.provider_rate_unit,'inputmode="numeric" placeholder="e.g. 1000 only if verified"')}${valueField('sale_unit','Customer price quantity',s.sale_unit,'inputmode="numeric" placeholder="e.g. 1000"')}${valueField('sale_price_php','Your price (PHP per customer price quantity)',s.sale_price_php,'inputmode="decimal" placeholder="Set your own price"')}<p class="help">${estimate ? `Estimated provider cost: ${php(estimate.cost)}; price with markup: ${php(estimate.price)} (using saved units and preferences).` : 'Save your verified rate and sale quantity and set pricing preferences before calculating an estimate.'}</p><label class="check"><input type="checkbox" name="selected" value="yes" ${s.selected?'checked':''} ${canSelect?'':'disabled'}> Select for future customer catalog</label>${canSelect?'':'<p class="help">Not eligible for selection: unavailable, unsupported type, or unknown limits.</p>'}<p class="help">Selection is private. This does not make the service visible or orderable.</p><div class="row spacer"><button type="submit" name="save_mode" value="manual">Save settings</button><button class="secondary" type="submit" name="save_mode" value="suggest">Calculate &amp; save price</button></div></form></section></div>`;
  return render('Edit service',p);
}

async function listPage(db: Db, params: URLSearchParams) {
  const search = (params.get('q') ?? '').trim().slice(0,120);
  const category = (params.get('category') ?? '').trim().slice(0,120);
  const filter = ['all','selected','unavailable','available'].includes(params.get('filter') ?? '') ? params.get('filter')! : 'all';
  const page = integer(params.get('page'),1,2000) ?? 1;
  let list = db.from('socmed_catalog_services').select(SERVICE_FIELDS,{count:'exact'});
  if (search) list = list.ilike('search_text',queryPattern(search));
  if (category) list = list.ilike('provider_category',queryPattern(category));
  if (filter==='selected') list = list.eq('selected',true);
  if (filter==='unavailable') list = list.eq('available',false);
  if (filter==='available') list = list.eq('available',true);
  const [r, total, selected, available, pricing, last] = await Promise.all([
    list.order('service_id',{ascending:true}).range((page-1)*PAGE_SIZE,page*PAGE_SIZE-1),
    db.from('socmed_catalog_services').select('service_id',{count:'exact',head:true}),
    db.from('socmed_catalog_services').select('service_id',{count:'exact',head:true}).eq('selected',true),
    db.from('socmed_catalog_services').select('service_id',{count:'exact',head:true}).eq('available',true),
    loadPricing(db), db.from('socmed_catalog_imports').select('finished_at,expected_count,skipped_count').eq('status','complete').order('finished_at',{ascending:false}).limit(1).maybeSingle(),
  ]);
  if (r.error || total.error || selected.error || available.error || !pricing || last.error) return errorPage('The catalog database could not be read. Check the setup SQL and owner UID.',503);
  const rows = (r.data ?? []) as unknown as Service[];
  const totalPages = Math.max(1,Math.ceil((r.count ?? 0)/PAGE_SIZE));
  const query = (nextPage: number) => `${BASE}?${new URLSearchParams({q:search,category,filter,page:String(nextPage)})}`;
  const cards = rows.map(s => `<article class="card"><div class="row between"><span class="meta">#${s.service_id}</span>${!s.available?'<span class="pill warn">Unavailable</span>':s.selected?'<span class="pill good">Selected draft</span>':'<span class="pill">Private</span>'}</div><h3 class="spacer">${esc(s.customer_name || s.provider_name)}</h3><p class="meta">${esc(s.customer_category || s.provider_category)}</p><p class="meta">${esc(s.provider_type)} · ${esc(s.min_qty ?? '?')}–${esc(s.max_qty ?? '?')}</p><div class="data"><div><small>Raw provider rate</small><b>USD ${esc(s.provider_rate_usd)}</b></div><div><small>Your draft price</small><b>${php(s.sale_price_php)}${s.sale_unit?` / ${s.sale_unit}`:''}</b></div></div><a class="btn secondary full edit" href="${BASE}?service=${s.service_id}">Manage service</a></article>`).join('');
  const status = last.data ? `<p class="muted">Last complete import: ${esc(new Date(last.data.finished_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'}))} PHT · ${esc(last.data.expected_count)} rows · ${esc(last.data.skipped_count)} skipped.</p>` : '<p class="muted">No complete catalog import yet.</p>';
  const pageContent = `<h1>Service manager</h1><p>Import SMMGen services, review provider rates, organize your private catalog and create draft customer pricing.</p>${noticeText(params.get('notice'))}<div class="stats"><div class="panel stat"><small>Imported services</small><b>${countLabel(total.count)}</b></div><div class="panel stat"><small>Available at last import</small><b>${countLabel(available.count)}</b></div><div class="panel stat"><small>Selected drafts</small><b>${countLabel(selected.count)}</b></div></div><section class="panel"><div class="row between"><div><h2>Provider catalog</h2>${status}</div><form method="post" action="${BASE}"><input type="hidden" name="action" value="import"><button type="submit">Import / refresh catalog</button></form></div><p class="help">The full import may take up to a minute. Do not submit twice; new services are private. Services missing from the latest successful snapshot are disabled. Provider changes remove affected services from the selected drafts without overwriting your custom prices.</p></section><section class="panel"><details ${pricing.fx_php_per_usd===null?'open':''}><summary>PHP conversion and markup settings</summary><form method="post" action="${BASE}"><input type="hidden" name="action" value="pricing"><div class="grid">${`<div>${valueField('fx','PHP per 1 USD (enter your rate)',pricing.fx_php_per_usd,'inputmode="decimal" required placeholder="Enter rate"')}</div>`}${`<div>${valueField('markup','Markup percentage on estimated cost',pricing.markup_pct,'inputmode="decimal" required placeholder="Enter percentage"')}</div>`}</div><p class="help">Manual conversion assumptions only. Estimates do not automatically change stored prices and do not guarantee profit after fees.</p><button class="secondary spacer" type="submit">Save pricing preferences</button></form></details></section><section class="panel"><h2>Find services</h2><form method="get" action="${BASE}"><div class="grid"><div>${valueField('q','Search name, category or ID',search,'maxlength="120" placeholder="Search catalog"')}</div><div>${valueField('category','Provider category contains',category,'maxlength="120" placeholder="e.g. Facebook"')}</div></div><label for="filter">Availability / selection</label><select name="filter" id="filter">${[['all','All services'],['available','Available'],['selected','Selected drafts'],['unavailable','Unavailable']].map(([v,l])=>`<option value="${v}" ${filter===v?'selected':''}>${l}</option>`).join('')}</select><button class="spacer" type="submit">Search</button></form></section><p class="muted">${countLabel(r.count)} matching services</p>${cards?`<div class="service-list">${cards}</div>`:'<div class="panel empty">No matching services. Import the provider catalog first or change the filters.</div>'}<div class="pager">${page>1?`<a class="btn secondary" href="${esc(query(page-1))}">Previous</a>`:'<span></span>'}<span class="muted">Page ${page} of ${totalPages}</span>${page<totalPages?`<a class="btn secondary" href="${esc(query(page+1))}">Next</a>`:'<span></span>'}</div>`;
  return render('Service manager',pageContent);
}

export async function GET(request: NextRequest) {
  const db = await authorize();
  if (db instanceof Response) return db;
  try {
    const p = new URL(request.url).searchParams;
    const id = integer(p.get('service'));
    return await (id ? servicePage(db,id,p.get('notice')) : listPage(db,p));
  } catch { return errorPage('Catalog could not be loaded. Try again.',503); }
}
export async function POST(request: NextRequest) {
  const db = await authorize();
  if (db instanceof Response) return db;
  // A regular same-origin form submission emits Origin with our same-origin policy.
  // Require the configured public website origin, rather than accepting proxy-supplied host values.
  if (request.headers.get('origin') !== new URL(siteUrl).origin) return errorPage('Open the administrator page on the configured production website and try again.',403);
  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > 32768 || !(request.headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded')) return errorPage('Invalid form request.',400);
  try {
    const body = await request.text();
    if (body.length > 32768) return errorPage('Form is too large.',400);
    const fields = new FormData(); new URLSearchParams(body).forEach((v,k)=>fields.append(k,v));
    const action = formString(fields,'action');
    if (action === 'import') return await importCatalog(db);
    if (action === 'pricing') return await savePricing(db,fields);
    if (action === 'save-service') return await saveService(db,fields);
    return errorPage('Unknown action.');
  } catch { return errorPage('Could not process the administrator request.',503); }
}
