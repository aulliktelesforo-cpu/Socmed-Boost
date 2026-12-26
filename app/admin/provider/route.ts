import { type NextRequest } from 'next/server';
import { authConfigured, createServerSupabase, siteUrl } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Read-only integration diagnostics. Do not add order submission actions here.
const ENDPOINT = 'https://my.smmgen.com/api/v2';
const MAX_BYTES = 16 * 1024 * 1024;
const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

type ReadAction = 'balance' | 'services';
type CheckResult = { ok: true; title: string; detail: string } | { ok: false; title: string; detail: string };

function html(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

function render(status: number, title: string, body: string) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${html(title)} | Socmed-Boost</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f5eadd;color:#102c43;font:15px/1.55 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:20px}main{width:100%;max-width:670px;border:1px solid #d0b279;border-radius:16px;background:#fffdf8;padding:clamp(20px,5vw,36px)}header{display:flex;align-items:center;gap:12px;margin-bottom:28px}.mark{background:linear-gradient(140deg,#174a6b,#081d33);border-radius:12px;width:44px;height:44px;display:grid;place-items:center;font:bold 24px system-ui}header b{font-size:18px}header small{display:block;letter-spacing:1px;color:#58677a;font-size:10px}h1{font-size:26px;line-height:1.2;margin:0 0 10px}p{color:#506075;margin:0 0 15px}.note{background:#fff2d5;color:#75501c;border:1px solid #cda76b;padding:12px 14px;border-radius:9px;margin:18px 0}.result{border:1px solid #d0b279;border-radius:10px;padding:15px;margin:12px 0}.result strong{display:block;font-size:14px;margin-bottom:6px}.result p{margin:0;overflow-wrap:anywhere}.good{color:#176c50}.bad{color:#922d43}button{display:block;width:100%;border:none;border-radius:9px;background:linear-gradient(135deg,#174a6b,#081d33);color:#fff;padding:14px 18px;font:700 15px system-ui;cursor:pointer;margin:20px 0 15px}a{color:#174d70}footer{margin-top:22px;color:#58677a;font-size:12px}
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

main{background:var(--champagne);border-color:#d0b279;box-shadow:var(--shadow)}
header{padding-bottom:16px;margin-bottom:24px;border-bottom:1px solid #d4b67f}
.result{background:#fffaf0}
@media(max-width:420px){body{padding:14px}main{padding:20px 16px}}
</style></head><body><main><header><span class="mark">S</span><div><b>socmed-boost</b><small>ADMIN • PROVIDER CONNECTION</small></div></header><h1>${html(title)}</h1>${body}<footer><a href="/">Return to customer dashboard</a></footer></main></body></html>`, { status, headers: HEADERS });
}

function redirectHome() {
  return new Response(null, { status: 303, headers: { ...HEADERS, Location: '/' } });
}

async function authorize() {
  if (!authConfigured()) return { state: 'unavailable' } as const;
  try {
    const supabase = await createServerSupabase();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user?.email || !user.email_confirmed_at) return { state: 'signed-out' } as const;
    const allowed = process.env.SOCMED_ADMIN_USER_ID;
    if (!allowed || user.id !== allowed) return { state: 'not-admin' } as const;
    // Match the service manager's database-level owner gate before using the
    // server-only provider credential. An unavailable gate fails closed.
    const gate = await supabase.from('socmed_catalog_pricing').select('id').eq('id', 1).maybeSingle();
    if (gate.error || !gate.data) return { state: 'unavailable' } as const;
    return { state: 'authorized' } as const;
  } catch {
    return { state: 'unavailable' } as const;
  }
}

function denied(state: string) {
  if (state === 'signed-out') return redirectHome();
  if (state === 'not-admin') return render(403, 'Admin access required', '<p>This page is restricted to the authorized owner account.</p>');
  return render(503, 'Account access unavailable', '<p>Authentication could not be verified. Try again later.</p>');
}

async function readProvider(action: ReadAction, key: string): Promise<unknown> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    body: new URLSearchParams({ key, action }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(18000),
  });
  if (!response.ok || !response.body) throw new Error('provider response unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = '';
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_BYTES) throw new Error('provider response too large');
      raw += decoder.decode(next.value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw) as unknown;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function decimal(value: unknown) {
  const str = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  return /^\d{1,18}(?:\.\d{1,12})?$/.test(str) ? str : null;
}

function serviceId(value: unknown) {
  const str = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  return /^[1-9]\d{0,15}$/.test(str) && Number.isSafeInteger(Number(str)) ? str : null;
}

function interpretBalance(data: unknown): CheckResult {
  const item = asObject(data);
  const balance = decimal(item?.balance);
  const currency = item?.currency;
  if (balance === null || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) throw new Error('unexpected balance data');
  return { ok: true, title: 'Balance retrieved', detail: `${currency} ${balance} — provider balance, not a customer wallet.` };
}

function interpretCatalog(data: unknown): CheckResult {
  if (!Array.isArray(data) || !data.length) throw new Error('unexpected services data');
  const ids = new Set<string>();
  const categories = new Set<string>();
  let skipped = 0;
  for (const entry of data) {
    const item = asObject(entry);
    const id = serviceId(item?.service);
    if (!id || ids.has(id) || typeof item?.name !== 'string' || !item.name.trim() || typeof item.category !== 'string' || !item.category.trim() || decimal(item.rate) === null) {
      skipped++;
      continue;
    }
    ids.add(id);
    categories.add(item.category.trim());
  }
  if (!ids.size) throw new Error('no recognized services');
  return { ok: true, title: 'Service catalog retrieved', detail: `${ids.size.toLocaleString('en-US')} unique services across ${categories.size.toLocaleString('en-US')} categories. ${skipped ? `${skipped.toLocaleString('en-US')} duplicate or unrecognized rows skipped. ` : ''}Nothing was imported or published.` };
}

async function check(action: ReadAction, key: string): Promise<CheckResult> {
  try {
    const data = await readProvider(action, key);
    return action === 'balance' ? interpretBalance(data) : interpretCatalog(data);
  } catch {
    // Never expose raw provider errors, request bodies, or credentials.
    return { ok: false, title: action === 'balance' ? 'Balance check failed' : 'Catalog check failed', detail: 'The provider returned an error, unexpected response, or timed out. Verify the configured key and API access, then retry.' };
  }
}

const form = '<form method="post" action="/admin/provider"><button type="submit">Run read-only connection test</button></form>';
const warning = '<p class="note">Only the balance and services API actions are used. No orders, refills, cancellations, customer wallet changes or catalog imports occur.</p>';

export async function GET() {
  const auth = await authorize();
  if (auth.state !== 'authorized') return denied(auth.state);
  if (!process.env.SMMGEN_API_KEY?.trim()) return render(503, 'Provider not configured', '<p>The production SMMGEN_API_KEY variable is missing.</p>');
  return render(200, 'SMMGen connection test', '<p>Check the account currency, provider balance and available catalog.</p>' + warning + form);
}

export async function POST(request: NextRequest) {
  const auth = await authorize();
  if (auth.state !== 'authorized') return denied(auth.state);
  // Refuse cross-origin submissions. The page only uses a normal same-origin HTML form.
  if (request.headers.get('origin') !== new URL(siteUrl).origin) return render(403, 'Request not allowed', '<p>Please open the connection test page directly and try again.</p>');
  const key = process.env.SMMGEN_API_KEY?.trim();
  if (!key) return render(503, 'Provider not configured', '<p>The production SMMGEN_API_KEY variable is missing.</p>');
  const results = await Promise.all([check('balance', key), check('services', key)]);
  const cards = results.map(result => `<section class="result"><strong class="${result.ok ? 'good' : 'bad'}">${html(result.title)}</strong><p>${html(result.detail)}</p></section>`).join('');
  return render(200, 'SMMGen connection results', warning + cards + form);
}
