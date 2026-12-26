'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export type OrderStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'partial' | 'failed';
export type CustomerOrder = {
  id: string;
  service_name: string;
  quantity: number;
  charge_minor: number;
  status: OrderStatus;
  created_at: string;
};
export type CustomerDashboardData = {
  wallet_balance_minor: number;
  total_orders: number;
  active_orders: number;
  completed_orders: number;
  total_spent_minor: number;
  orders: CustomerOrder[];
};

type Page = 'Dashboard' | 'New Order' | 'Services' | 'Order History' | 'Add Funds' | 'Support' | 'Account Settings';
const nav: { label: Page; icon: string; group: 'WORKSPACE' | 'ACCOUNT' }[] = [
  { label: 'Dashboard', icon: '▦', group: 'WORKSPACE' },
  { label: 'New Order', icon: '＋', group: 'WORKSPACE' },
  { label: 'Services', icon: '◈', group: 'WORKSPACE' },
  { label: 'Order History', icon: '◷', group: 'WORKSPACE' },
  { label: 'Add Funds', icon: '↗', group: 'ACCOUNT' },
  { label: 'Support', icon: '◇', group: 'ACCOUNT' },
  { label: 'Account Settings', icon: '⚙', group: 'ACCOUNT' },
];
const descriptions: Record<Page, string> = {
  Dashboard: 'Your account activity and wallet balance.',
  'New Order': 'Order submission is not available yet.',
  Services: 'Customer services are not published yet.',
  'Order History': 'Review orders associated with your account.',
  'Add Funds': 'Check your real wallet and try automatic top-ups in the sandbox.',
  Support: 'Customer support is being prepared.',
  'Account Settings': 'Your verified account information.',
};
const statusLabels: Record<OrderStatus, string> = {
  pending: 'Pending', in_progress: 'In progress', completed: 'Completed',
  cancelled: 'Cancelled', partial: 'Partial', failed: 'Failed',
};
const peso = (minor: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
const count = (n: number) => n.toLocaleString('en-PH');
const date = (iso: string) => new Intl.DateTimeFormat('en-PH', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila'}).format(new Date(iso));

export default function Dashboard({name,email,data,isAdmin,logoutAction}: {
  name: string;
  email: string;
  data: CustomerDashboardData | null;
  isAdmin: boolean;
  logoutAction: () => Promise<void>;
}) {
  const router = useRouter();
  const [page,setPage] = useState<Page>('Dashboard');
  const [mobileOpen,setMobileOpen] = useState(false);
  const [filter,setFilter] = useState('All');
  const [search,setSearch] = useState('');
  const initials = name.trim().split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase() || 'SB';
  const wallet = data ? peso(data.wallet_balance_minor) : 'Unavailable';
  const history = data?.orders ?? [];
  const matches = history.filter(o => (filter === 'All' || o.status === filter) &&
    (o.id + ' ' + o.service_name).toLowerCase().includes(search.trim().toLowerCase()));
  function go(next:Page) { setPage(next); setMobileOpen(false); setSearch(''); setFilter('All'); }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen?'open':''}`} style={{overflowY:'auto'}}>
      <div className="brand">
        <div className="brand-mark">S<span>.</span></div>
        <div><strong>socmed<span>-boost</span></strong><small>CUSTOMER PORTAL</small></div>
        <button className="close-menu" aria-label="Close menu" onClick={()=>setMobileOpen(false)}>×</button>
      </div>
      <div className="profile-mini">
        <div className="avatar">{initials}</div>
        <div style={{minWidth:0}}><b style={{overflowWrap:'anywhere'}}>{name}</b><small>Verified account</small></div>
        <span className="online-dot"/>
      </div>
      {(['WORKSPACE','ACCOUNT'] as const).map(group=><div className="nav-group" key={group}>
        <p>{group}</p>{nav.filter(n=>n.group===group).map(item=><button key={item.label} onClick={()=>go(item.label)} className={`nav-item ${page===item.label?'active':''}`} aria-current={page===item.label?'page':undefined}>
          <span className="nav-icon" aria-hidden>{item.icon}</span>{item.label}
        </button>)}
        {group==='ACCOUNT'&&<a href="/wallet" className="nav-item"><span className="nav-icon" aria-hidden>◈</span>Test credits</a>}
        {group==='ACCOUNT'&&<a href="/test-payments" className="nav-item"><span className="nav-icon" aria-hidden>↗</span>Test payments</a>}
        {group==='WORKSPACE'&&<a href="/test-orders" className="nav-item"><span className="nav-icon" aria-hidden>◷</span>Test orders</a>}
      </div>)}
      {isAdmin&&<div className="nav-group"><p>ADMIN</p><a className="nav-item" href="/admin/catalog"><span className="nav-icon" aria-hidden>▤</span>Service manager</a><a className="nav-item" href="/admin/provider"><span className="nav-icon" aria-hidden>◈</span>Provider connection</a><a className="nav-item" href="/wallet?mode=admin"><span className="nav-icon" aria-hidden>◈</span>Wallet manager</a><a className="nav-item" href="/test-orders?mode=admin"><span className="nav-icon" aria-hidden>▤</span>Test order manager</a><a className="nav-item" href="/test-payments?mode=admin"><span className="nav-icon" aria-hidden>▤</span>Test payment manager</a></div>}
      <div className="sidebar-bottom">
        <form action={logoutAction}><button type="submit" className="outline-btn" style={{width:'100%',marginTop:12}}>Sign out</button></form>
        <small>Socmed-Boost · Testing</small>
      </div>
    </aside>
    {mobileOpen&&<button className="scrim" aria-label="Close menu" onClick={()=>setMobileOpen(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <div className="top-left"><button className="menu-toggle" aria-label="Open menu" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}>☰</button><span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><b>{page}</b></div>
        <div className="top-actions"><div className="balance"><span>Wallet balance</span><b>{wallet}</b></div><div className="top-avatar" aria-label="Your account">{initials}</div></div>
      </header>
      <div className="content">
        <div className="demo-warning" role="status" style={{marginBottom:18}}>Account records are real. Real orders, deposits and customer services are disabled. Simulated orders are kept separately. Do not send money.</div>
        {!data&&<div className="notice" role="alert" style={{display:'block'}}>
          Account activity is temporarily unavailable. A missing record or connection error is not treated as a zero balance. <button type="button" className="underline text-blue-300" onClick={()=>router.refresh()}>Reload account</button>.
        </div>}
        <div className="welcome-row" style={{gap:12,flexWrap:'wrap'}}>
          <div style={{minWidth:0,overflowWrap:'anywhere'}}><h1>{page==='Dashboard'?('Welcome back, '+name):page}</h1><p>{descriptions[page]}</p></div>
          {page==='Dashboard'&&<button className="outline-btn" style={{width:'auto',padding:'10px 14px'}} onClick={()=>go('Order History')}>View order history →</button>}
          {page==='Dashboard'&&<a className="outline-btn" style={{width:'auto',padding:'10px 14px'}} href="/test-orders?view=new">Try new test order →</a>}
        </div>
        {page==='Dashboard'&&<>
          <div className="stats-grid">
            <Stat label="Real orders" value={data?count(data.total_orders):'—'} detail="All recorded orders" icon="▤"/>
            <Stat label="Total spent" value={data?peso(data.total_spent_minor):'—'} detail="Recorded charges" icon="₱"/>
            <Stat label="In progress" value={data?count(data.active_orders):'—'} detail="Pending and active" icon="◷"/>
            <Stat label="Wallet balance" value={data?wallet:'—'} detail="Deposits disabled" icon="◈"/>
          </div>
          <div className="dashboard-grid">
            <section className="panel overview-panel">
              <div className="panel-heading"><div><h2>Order overview</h2><p>All-time real account activity</p></div></div>
              {data ? data.total_orders === 0 ?
                <Empty icon="◷" title="No orders yet" detail="Your order history is empty."/> :
                <div style={{marginTop:20}}>
                  <Breakdown label="Completed" value={data.completed_orders} total={data.total_orders} color="#3ac99a"/>
                  <Breakdown label="Pending and in progress" value={data.active_orders} total={data.total_orders} color="#5798ff"/>
                  <Breakdown label="Other statuses" value={data.total_orders-data.completed_orders-data.active_orders} total={data.total_orders} color="#8492aa"/>
                </div> : <Empty icon="!" title="Activity unavailable" detail="Reload the page to try again."/>}
            </section>
            <section className="panel quick-panel">
              <div className="panel-heading"><div><h2>Account tools</h2><p>Manage your workspace</p></div></div>
              <QuickAction icon="▤" title="Order history" desc="View your recorded orders" onClick={()=>go('Order History')}/>
              <QuickAction icon="◈" title="Wallet" desc="Check your balance" onClick={()=>go('Add Funds')}/>
              <QuickAction icon="⚙" title="Account settings" desc="View your account details" onClick={()=>go('Account Settings')}/>
            </section>
          </div>
          <section className="panel recent-panel"><div className="panel-heading"><div><h2>Recent orders</h2><p>Latest account records</p></div><button className="text-btn" onClick={()=>go('Order History')}>View all <span>→</span></button></div>
            {data?<OrderTable rows={history.slice(0,5)} emptyTitle="No orders yet"/>:<Empty icon="!" title="Order history unavailable" detail="Reload the page to try again."/>}
          </section>
        </>}
        {page==='New Order'&&<section className="panel"><Empty icon="◷" title="Ordering is disabled" detail="Real ordering is disabled. You can safely try a separate simulated order."/><button className="outline-btn" style={{width:'auto'}} onClick={()=>go('Order History')}>View real order history</button><a href="/test-orders?view=new" className="outline-btn" style={{display:'inline-block',width:'auto',marginLeft:8}}>Try new test order</a></section>}
        {page==='Services'&&<section className="panel"><Empty icon="◈" title="No services published" detail="The customer catalog is awaiting review. No services are available to order."/></section>}
        {page==='Order History'&&<section className="panel table-panel">
          <div className="panel-heading"><div><h2>Order history</h2><p>{data?('Latest '+count(history.length)+' of '+count(data.total_orders)+' recorded orders'):'Could not load your records'}</p></div><span className="count-pill">{data?count(data.total_orders)+' total':'Unavailable'}</span></div>
          {data&&history.length>0&&<div className="toolbar"><input className="search-input" aria-label="Search your latest orders" placeholder="Search order ID or service" value={search} onChange={e=>setSearch(e.target.value)}/><select className="select" aria-label="Order status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="All">All statuses</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>}
          {data?<OrderTable rows={matches} emptyTitle={history.length?'No matching orders':'No orders yet'}/>:<Empty icon="!" title="Order history unavailable" detail="Reload the page to try again."/>}
          {data&&data.total_orders>history.length&&<p className="muted" style={{padding:'12px 20px'}}>Showing up to the latest 50 orders. Older history is not available in this testing version.</p>}
        </section>}
        {page==='Add Funds'&&<section className="panel summary-panel" style={{maxWidth:580}}>
          <h2>Wallet overview</h2><p className="muted">Balance recorded for your account</p>
          <div className="wallet-total" style={{overflowWrap:'anywhere'}}>{wallet}</div><span className="wallet-caption">PHP wallet</span>
          <div className="wallet-divider"/><Empty icon="↗" title="Real deposits are disabled" detail="Do not transfer money. Real payment processing is not available yet. You can try automatic Add Funds with a mock payment instead."/><div className="summary-note" style={{fontSize:11}}><b>Automatic Add Funds — sandbox</b><p style={{margin:'6px 0 10px'}}>Use a fictional payment to add test credits automatically. No real payment or e-wallet is connected. Test credits cannot pay for orders or be withdrawn.</p><a className="outline-btn" style={{display:'block',textAlign:'center',marginBottom:12}} href="/test-payments?view=new">Try automatic Add Funds →</a><div style={{display:'flex',flexWrap:'wrap',gap:12}}><a href="/test-payments" className="text-blue-300 underline">Test payment history</a><a href="/wallet" className="text-blue-300 underline">View my test credits →</a></div></div>
        </section>}
        {page==='Support'&&<section className="panel"><Empty icon="◇" title="Support tickets are disabled" detail="The support centre is not connected yet. No ticket will be submitted."/></section>}
        {page==='Account Settings'&&<section className="panel form-panel settings-panel">
          <div className="panel-heading"><div><h2>Profile information</h2><p>Your verified account details.</p></div></div>
          <div className="settings-avatar"><div className="avatar large">{initials}</div><div style={{minWidth:0,overflowWrap:'anywhere'}}><b>{name}</b><small>Verified account</small></div></div>
          <div className="settings-fields"><div><label className="field-label" htmlFor="account-name">Name</label><input id="account-name" className="input" value={name} readOnly/></div><div><label className="field-label" htmlFor="account-email">Email address</label><input id="account-email" className="input" value={email} readOnly/></div><div><label className="field-label" htmlFor="account-currency">Currency</label><input id="account-currency" className="input" value="PHP — Philippine Peso" readOnly/></div><div><label className="field-label" htmlFor="account-timezone">Timezone</label><input id="account-timezone" className="input" value="Asia/Manila (UTC+8)" readOnly/></div></div>
          <div className="demo-warning">Profile editing and password reset are not available yet.</div><form action={logoutAction}><button type="submit" className="outline-btn" style={{width:'auto'}}>Sign out</button></form>
        </section>}
        <footer className="footer"><span>© Socmed-Boost</span><span>Private testing · Real account records and separate simulations</span></footer>
      </div>
    </main>
  </div>;
}

function Stat({label,value,detail,icon}:{label:string;value:string;detail:string;icon:string}) {
  return <div className="panel stat-card"><div className="stat-top"><span>{label}</span><i aria-hidden>{icon}</i></div><div className="stat-value" style={{overflowWrap:'anywhere'}}>{value}</div><div className="stat-bottom"><span>{detail}</span></div></div>;
}
function QuickAction({icon,title,desc,onClick}:{icon:string;title:string;desc:string;onClick:()=>void}) {
  return <button className="quick-action" onClick={onClick}><i aria-hidden>{icon}</i><span><b>{title}</b><small>{desc}</small></span><em aria-hidden>→</em></button>;
}
function Empty({icon,title,detail}:{icon:string;title:string;detail?:string}) {
  return <div className="empty-state" style={{padding:'34px 16px'}}>
    <div aria-hidden style={{border:'1px solid #2c4265',background:'#1a3154',borderRadius:13,color:'#8ab7ff',width:44,height:44,display:'grid',placeItems:'center',fontSize:22,margin:'0 auto 15px'}}>{icon}</div>
    <strong style={{color:'#dce5f3',display:'block',fontSize:14,marginBottom:7}}>{title}</strong>
    {detail&&<p style={{margin:0,lineHeight:1.6}}>{detail}</p>}
  </div>;
}
function Breakdown({label,value,total,color}:{label:string;value:number;total:number;color:string}) {
  return <div style={{margin:'14px 0'}}><div className="summary-line" style={{padding:'0 0 7px'}}><span>{label}</span><b>{count(value)}</b></div><div role="img" aria-label={`${label}: ${value} of ${total}`} style={{height:8,borderRadius:8,background:'#0e1729',overflow:'hidden'}}><div style={{width:`${value/total*100}%`,height:'100%',background:color}}/></div></div>;
}
function OrderTable({rows,emptyTitle}:{rows:CustomerOrder[];emptyTitle:string}) {
  if(!rows.length)return <Empty icon="▤" title={emptyTitle}/>;
  return <div className="table-wrap"><table><thead><tr><th>ORDER ID</th><th>SERVICE</th><th>QUANTITY</th><th>CHARGE</th><th>STATUS</th><th>DATE (PHT)</th></tr></thead><tbody>{rows.map(o=><tr key={o.id}><td className="order-id">{o.id}</td><td>{o.service_name}</td><td>{count(o.quantity)}</td><td>{peso(o.charge_minor)}</td><td><span className={`badge ${o.status==='in_progress'?'in-progress':o.status==='completed'?'':'pending'}`}>{statusLabels[o.status]}</span></td><td className="date-cell">{date(o.created_at)}</td></tr>)}</tbody></table></div>;
}
