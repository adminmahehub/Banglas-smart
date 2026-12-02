'use client';
import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Users, Network, PlusCircle, Activity, KeyRound, UserCircle, LogOut, Search,
  Menu, X, Copy, Moon, Sun, Home, Trash2, RefreshCw, Ban, Download, UserPlus, Wallet, Server, Check, Link2, MessageCircle, Pencil, Megaphone, ShieldCheck, QrCode, Share2, Smartphone, LayoutPanelTop,
} from 'lucide-react';
import NoticeCard from './NoticeCard';
import SiteEditor from './SiteEditor';
import { B2BAdminCard, TrialResetCard, B2BKeysCard, B2BRequestForm, B2BDocs } from './B2BRequest';
import type { VpnAccount } from '../lib/suauthData';
import { supabase } from '../lib/supabase';
import { COUNTRIES } from '../lib/countries';
import QrModal from './QrModal';
import { siteOrigin } from '../lib/siteOrigin';
import { openLink, saveTextFile, shareTextFile } from '../lib/nativeBridge';

type Tab = 'dashboard' | 'users' | 'resellers' | 'credit' | 'site' | 'editor' | 'activity' | 'api' | 'profile';
const NAV: { id: Tab; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'resellers', label: 'Resellers', icon: Network },
  { id: 'credit', label: 'Add Credit', icon: PlusCircle },
  { id: 'site', label: 'Site & Notices', icon: Megaphone },
  { id: 'editor', label: 'Website Editor', icon: LayoutPanelTop },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'api', label: 'API', icon: KeyRound },
  { id: 'profile', label: 'User Profile', icon: UserCircle },
];
const LIGHT = { '--bg': '#f4f6fb', '--card': '#ffffff', '--ink': '#1b2140', '--mut': '#7b83a6', '--line': '#e6e9f4', '--soft': '#eef1fb' };
const DARK = { '--bg': '#0c1226', '--card': '#141c38', '--ink': '#eef1ff', '--mut': '#97a0c8', '--line': '#232c52', '--soft': '#1b2547' };
const PRICE: Record<string, Record<string, number>> = {
  Normal: { '10': 40, '30': 60, '200': 140, Unlimited: 180 },
  VIP: { '10': 70, '30': 120, '200': 300, Unlimited: 240 },
};
const VPN_GB = ['10', '30', '50', '100', '200', '500'];
const PER_CREDIT = 200; // 10 credits = ৳2000
import { parsePlans, AccountTypeSelect } from './Storefront';
const card = 'rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-[0_8px_30px_rgba(60,72,140,0.07)]';
const inp = 'w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-indigo-400';
const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition active:scale-95';
const primary = `${btn} bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25 hover:brightness-110`;
const ghost = `${btn} border border-[var(--line)] bg-[var(--card)] text-[var(--ink)] hover:bg-[var(--soft)]`;

function waNumber(p: string) { const d = String(p).replace(/\D/g, ''); return d.startsWith('0') ? '880' + d.slice(1) : d; }
function validWa(s: string) { return /^\+[1-9][0-9]{7,14}$/.test(String(s).replace(/[\s()-]/g, '')); }
async function shrinkImage(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read the image')); i.src = url; });
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
    const blob: Blob | null = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Could not process the image');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
function copy(t: string) { try { navigator.clipboard?.writeText(t); } catch { /* ignore */ } }

/** "Mozilla/5.0 (Linux; Android 17; SM-A366B Build/...; wv) ..." -> "Samsung SM-A366B (Android, app)" */
function phoneLabel(ua?: string | null): string {
  const u = String(ua || '');
  if (!u) return 'Unknown device';
  const inApp = /;\s*wv\)/.test(u) || /\bwv\b/.test(u);
  if (/iPhone|iPad|iPod/.test(u)) return `${/iPad/.test(u) ? 'iPad' : 'iPhone'} (iOS${inApp ? ', app' : ''})`;
  const a = u.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/);
  if (a) {
    let m = a[1].trim();
    if (/^SM-/i.test(m)) m = 'Samsung ' + m;
    else if (/^(Pixel)/i.test(m)) m = 'Google ' + m;
    else if (/^(CPH|RMX)/i.test(m)) m = (/^CPH/i.test(m) ? 'Oppo ' : 'Realme ') + m;
    else if (/^(M\d{4}|2\d{7}|Redmi|POCO)/i.test(m)) m = 'Xiaomi ' + m;
    return `${m} (Android${inApp ? ', app' : ''})`;
  }
  if (/Windows/.test(u)) return 'Windows computer';
  if (/Macintosh/.test(u)) return 'Mac computer';
  if (/Linux/.test(u)) return 'Linux / Android device';
  return u.slice(0, 40);
}

export default function ResellerPanel({ onLogout, onStorefront, startSignup, adminOnly, onAccountType, initialDark }: { onLogout: () => void; onStorefront: () => void; startSignup?: boolean; adminOnly?: boolean; onAccountType?: (v: 'reseller' | 'customer') => void; initialDark?: boolean }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [dark, setDark] = useState(!!initialDark);
  const [menu, setMenu] = useState(false);
  const [acctMenu, setAcctMenu] = useState(false);
  const [accounts, setAccounts] = useState<VpnAccount[]>([]);
  const [mode, setMode] = useState<'dns' | 'vpn'>('dns');
  const [vpnForm, setVpnForm] = useState({ username: '', months: 1, bw: 'Unlimited' });
  const [user, setUser] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [prof, setProf] = useState<any>(null);
  const [auth, setAuth] = useState({ email: '', password: '', name: '', whatsapp: '', signup: !!startSignup });
  const [msg, setMsg] = useState('');
  const [info, setInfo] = useState('');
  const [forgot, setForgot] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [pw, setPw] = useState({ a: '', b: '', busy: false });
  const [creditTo, setCreditTo] = useState('');
  const [addTab, setAddTab] = useState<'id' | 'new'>('id');
  const [actCode, setActCode] = useState('');
  const [actMonths, setActMonths] = useState(1);
  const [actInfo, setActInfo] = useState<any>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actErr, setActErr] = useState('');
  const [pName, setPName] = useState('');
  const [pWa, setPWa] = useState('');
  const dnsCredits = Number(prof?.credits ?? 0);
  const vpnCredits = Number(prof?.vpn_credits ?? 0);
  const credits = mode === 'vpn' ? vpnCredits : dnsCredits; // balance of the panel you are in (DNS and VPN credits are separate)
  const [ck, setCk] = useState<'dns' | 'vpn'>('dns'); // which balance Add Credit tops up
  const isAdmin = prof?.role === 'admin';
  const [q, setQ] = useState('');
  const [sf, setSf] = useState<'all' | 'active' | 'expired' | 'suspended'>('all');
  const [dq, setDq] = useState('');
  const [lk, setLk] = useState('');
  const [lkRes, setLkRes] = useState<any>(null);
  const [lkBusy, setLkBusy] = useState(false);
  const [rsBusy, setRsBusy] = useState('');
  const [log, setLog] = useState<{ t: string; m: string }[]>([]);
  const [modal, setModal] = useState(false);
  const [rsModal, setRsModal] = useState(false);
  const [rsForm, setRsForm] = useState({ name: '', country: 'BD', phone: '', email: '', password: '' });
  const [rsErr, setRsErr] = useState('');
  const [rsCreating, setRsCreating] = useState(false);
  const [rsDone, setRsDone] = useState<{ email: string; password: string; phone: string } | null>(null);
  const [slip, setSlip] = useState<VpnAccount | null>(null);
  const [resellers, setResellers] = useState<any[]>([]);
  const [form, setForm] = useState({ country: 'BD', phone: '', months: 1 });
  const [trial, setTrial] = useState(false);
  const [notices, setNotices] = useState<any[]>([]);
  const [renewFor, setRenewFor] = useState<VpnAccount | null>(null);
  const [dnsLink, setDnsLink] = useState<{ username: string; url: string } | null>(null);
  const [renewMonths, setRenewMonths] = useState(1);
  const [renewGb, setRenewGb] = useState(0);
  const [cpIn, setCpIn] = useState('');
  const [cpApplied, setCpApplied] = useState<{ code: string; pct: number } | null>(null);
  const [cpForm, setCpForm] = useState({ kind: 'credits', value: '10', uses: '1', days: '0', code: '' });
  const [coupons, setCoupons] = useState<any[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newPct, setNewPct] = useState(10);
  const [err, setErr] = useState('');
  const [topup, setTopup] = useState<number>(0);
  const [copied, setCopied] = useState('');
  const [reqs, setReqs] = useState<any[]>([]);
  const [pay, setPay] = useState({ method: 'bKash', number: '', price: 200, vpn: 200 });
  const unit = ck === 'vpn' ? pay.vpn : pay.price;
  useEffect(() => { setCk(mode); }, [mode]); // Add Credit follows the panel you are in
  const [reqCredits, setReqCredits] = useState<number>(10);
  const [trx, setTrx] = useState('');
  const [siteCfg, setSiteCfg] = useState<Record<string, string>>({});
  const [siteForm, setSiteForm] = useState({ support_whatsapp_bd: '', support_whatsapp_my: '', support_email: '', facebook_url: '', telegram_url: '', store_headline: '', store_subline: '', store_note: '', reseller_headline: '', reseller_subline: '', reseller_note: '' });
  const [planRows, setPlanRows] = useState<{ label: string; price: string; note: string; hot: boolean }[]>([]);
  const [resPlanRows, setResPlanRows] = useState<{ label: string; price: string; note: string; hot: boolean }[]>([]);
  const [annList, setAnnList] = useState<any[]>([]);
  const [allNotices, setAllNotices] = useState<any[]>([]);
  const [nForm, setNForm] = useState({ kind: 'notice', title: '', body: '', days: '0' });
  const [topStep, setTopStep] = useState<'amount' | 'method' | 'pay'>('amount');
  const [senderNo, setSenderNo] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [topBusy, setTopBusy] = useState(false);
  const [payEdit, setPayEdit] = useState({ method: '', number: '', price: '', vpn: '' });
  const [refCode, setRefCode] = useState('');
  const [inviter, setInviter] = useState('');
  const [payAccounts, setPayAccounts] = useState<any[]>([]);
  const [payPick, setPayPick] = useState('');
  const [paForm, setPaForm] = useState({ id: '', method: 'bKash', kind: 'Personal', number: '' });
  const [phoneFor, setPhoneFor] = useState<VpnAccount | null>(null);
  const [newPhone, setNewPhone] = useState('');
  const [servers, setServers] = useState<any[]>([]);
  const [srvStatus, setSrvStatus] = useState<any>(null);
  const [dnsServers, setDnsServers] = useState<any[]>([]);
  const [dnsLoad, setDnsLoad] = useState<Record<string, number>>({});
  const [dsForm, setDsForm] = useState({ name: '', country: 'SA', ip: '', capacity: 300, hostname: '' });
  const [dsBusy, setDsBusy] = useState(false);
  const [moveFor, setMoveFor] = useState<VpnAccount | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [srvBusy, setSrvBusy] = useState('');
  const [inactive, setInactive] = useState<any[]>([]);
  const [inactiveMonths, setInactiveMonths] = useState(6);
  const [cleaning, setCleaning] = useState(false);
  const [svForm, setSvForm] = useState({ name: '', host: '', tier: 'Normal', region: '' });
  const [stats, setStats] = useState<any>(null);
  const [ownerNames, setOwnerNames] = useState<Record<string, string>>({});
  const [team, setTeam] = useState<any[]>([]);
  const [live, setLive] = useState<Record<string, any>>({});
  const [refInfo, setRefInfo] = useState<{ code: string; share_code?: string; direct_count: number; bonus_credits: number } | null>(null);
  const toAcc = (r: any, pool: string[] = []): VpnAccount => ({
    id: r.id, username: r.username, password: r.password, server: r.server_tier === 'VIP' ? 'VIP Brilliant' : 'Normal Dhaka',
    serverHost: r.server_host, days: r.days, bandwidthType: r.bandwidth_type, bandwidthGb: r.bandwidth_gb, usedMb: Number(r.used_mb),
    totalPriceBdt: Number(r.price_bdt), startDate: r.start_date,
    expiryDate: new Date(r.expiry_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase(),
    status: r.status, importLink: `${siteOrigin()}/?view=user_import&user=${encodeURIComponent(r.username)}`,
    multiServerFailover: pool.length ? pool : (r.server_host ? [r.server_host] : []),
    service: r.service === 'vpn' ? 'vpn' : 'dns',
    wgLocked: !!r.wg_locked, wgSeen: r.wg_last_handshake ?? null, wgNote: r.wg_lock_note ?? null,
    ownerId: r.owner_id, customerCode: r.customer_code ?? null,
  });
  const [pendTrials, setPendTrials] = useState<any[]>([]);
  const [trialBusyId, setTrialBusyId] = useState('');
  const loadPendTrials = async () => {
    const { data } = await supabase.rpc('pending_trials');
    setPendTrials(Array.isArray(data) ? data : []);
  };
  const trialDecide = async (t: any, what: 'approve' | 'reject') => {
    if (what === 'reject' && !window.confirm(`Reject the trial request of ${t.username}?`)) return;
    setTrialBusyId(t.username);
    const { error } = await supabase.rpc(what === 'approve' ? 'approve_trial' : 'reject_trial', { p_username: t.username });
    setTrialBusyId('');
    if (error) { window.alert(error.message); return; }
    await loadPendTrials();
  };
  useEffect(() => {
    if (!user || !isAdmin) { setPendTrials([]); return; }
    loadPendTrials();
    const id = setInterval(loadPendTrials, 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAdmin]);
  const resellerAction = async (r: any, action: 'suspend' | 'ban' | 'activate' | 'delete') => {
    const label = { suspend: 'Suspend', ban: 'Permanently BAN', activate: 'Activate', delete: 'DELETE' }[action];
    if (!window.confirm(`${label} reseller "${r.name || r.whatsapp}"?${action === 'delete' ? ' This cannot be undone.' : ''}`)) return;
    setRsBusy(r.id + action);
    const { data, error } = await supabase.functions.invoke('admin-reseller-action', { body: { reseller_id: r.id, action } });
    setRsBusy('');
    let err = error ? (error.message || 'failed') : (data && data.ok === false ? data.error : '');
    if (error) {
      try { const j = await (error as any).context?.json?.(); if (j?.error) err = String(j.error); } catch { /* keep generic text */ }
    }
    if (err) { window.alert(err === 'has_customers' ? 'This reseller still has customers. Use Ban instead of Delete.' : `Failed: ${err}`); return; }
    await load();
  };
  const load = async () => {
    const [p, v, a] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('vpn_accounts').select('*').order('created_at', { ascending: false }),
      supabase.from('activity_log').select('message,created_at').order('created_at', { ascending: false }).limit(100),
    ]);
    const rows: any[] = p.data || [];
    const me = rows.find((x) => x.id === user?.id) || null;
    setProf(me); setPName(me?.name || ''); setPWa(me?.whatsapp || '');
    setResellers(me?.role === 'admin' ? rows.filter((x) => x.role === 'reseller') : []);
    setOwnerNames(Object.fromEntries(rows.map((x: any) => [x.id, String(x.name || x.whatsapp || 'Reseller')])));
    const pl = await supabase.rpc('pool_hosts');
    const pool: string[] = Array.isArray(pl.data) ? (pl.data as string[]) : [];
    setAccounts((v.data || []).map((r: any) => toAcc(r, pool)));
    const cp = await supabase.from('reseller_coupons').select('*').order('created_at', { ascending: false });
    setCoupons(cp.data || []);
    const cr = await supabase.from('credit_requests').select('*').order('created_at', { ascending: false }).limit(100);
    setReqs(cr.data || []);
    if (me?.role === 'admin') { const ds = await supabase.rpc('admin_dashboard_stats', { p_service: mode }); setStats(ds.data || null); } else setStats(null);
    const lv = await supabase.rpc('customer_live_status');
    const lm: Record<string, any> = {}; ((lv.data as any[]) || []).forEach((x: any) => { lm[x.username] = x; });
    setLive(lm);
    const tm = await supabase.rpc('my_team');
    setTeam(tm.data || []);
    const ri = await supabase.rpc('my_referral_info');
    setRefInfo(ri.data || null);
    const nt = await supabase.rpc('pending_expiry_notices');
    setNotices(nt.data || []);
    const an = await supabase.rpc('active_announcements');
    setAnnList(Array.isArray(an.data) ? an.data : []);
    const aa = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
    setAllNotices(aa.data || []);
    const st = await supabase.from('app_settings').select('key,value');
    const sm: Record<string, string> = {}; (st.data || []).forEach((x: any) => { sm[x.key] = x.value; });
    setSiteCfg(sm);
    setSiteForm({ support_whatsapp_bd: sm.support_whatsapp_bd || '', support_whatsapp_my: sm.support_whatsapp_my || '', support_email: sm.support_email || '', facebook_url: sm.facebook_url || '', telegram_url: sm.telegram_url || '', store_headline: sm.store_headline || '', store_subline: sm.store_subline || '', store_note: sm.store_note || '', reseller_headline: sm.reseller_headline || '', reseller_subline: sm.reseller_subline || '', reseller_note: sm.reseller_note || '' });
    setPlanRows(parsePlans(sm.store_plans).map((p) => ({ label: p.label, price: p.price, note: p.note || '', hot: !!p.hot })));
    setResPlanRows(parsePlans(sm.reseller_plans).map((p) => ({ label: p.label, price: p.price, note: p.note || '', hot: !!p.hot })));
    setPay({ method: sm.pay_method || 'bKash', number: sm.pay_number || '', price: Number(sm.price_per_credit) || PER_CREDIT, vpn: Number(sm.vpn_price_per_credit) || Number(sm.price_per_credit) || PER_CREDIT });
    setPayEdit({ method: sm.pay_method || 'bKash', number: sm.pay_number || '', price: String(Number(sm.price_per_credit) || PER_CREDIT), vpn: String(Number(sm.vpn_price_per_credit) || Number(sm.price_per_credit) || PER_CREDIT) });
    const pa = await supabase.from('payment_accounts').select('*').order('created_at', { ascending: true });
    setPayAccounts(pa.data || []);
    if (me?.role === 'admin') { const sv = await supabase.from('servers').select('*').order('created_at', { ascending: true }); setServers(sv.data || []); loadServerStatus(); loadDnsServers(); } else { setServers([]); setDnsServers([]); }
    setLog((a.data || []).map((x: any) => ({ t: new Date(x.created_at).toLocaleString(), m: x.message })));
  };
  useEffect(() => {
    try {
      const c = (new URLSearchParams(window.location.search).get('ref') || sessionStorage.getItem('mh_ref') || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
      if (c && !adminOnly) { setRefCode(c); setAuth((a) => ({ ...a, signup: true })); }
    } catch { /* ignore */ }
    try { if (/type=recovery/.test(window.location.hash)) setRecovery(true); } catch { /* ignore */ }
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((e, sess) => { if (e === 'PASSWORD_RECOVERY') setRecovery(true); setUser(sess?.user ?? null); });
    return () => sub.subscription.unsubscribe();
  }, []);
  function closeAct() { setActCode(''); setActInfo(null); setActErr(''); setActMonths(1); }
  function closeAdd() { setModal(false); closeAct(); }
  async function findCustomer() {
    setActErr(''); setActInfo(null); setActBusy(true);
    const { data, error } = await supabase.rpc('preview_customer', { p_code: actCode });
    setActBusy(false);
    if (error) setActErr(error.message); else { setActInfo(data); setActMonths(data?.status === 'pending' ? 0 : 1); }
  }
  async function activateCustomer() {
    setActErr(''); setActBusy(true);
    const trial = actMonths === 0;
    const { data, error } = trial
      ? await supabase.rpc('approve_trial_by_code', { p_code: actCode })
      : await supabase.rpc('activate_customer', { p_code: actCode, p_months: actMonths });
    setActBusy(false);
    if (error) { setActErr(error.message); return; }
    alert(trial
      ? `Free trial approved for ${data?.username || ''} (1 hour, no credit used). Tell the customer to press "Check status". The customer is now in your list.`
      : `Customer ${data?.username || ''} activated for ${actMonths} month(s). Valid until ${data?.expiry_date}. The customer is now in your list.`);
    closeAdd(); load();
  }
  useEffect(() => { if (user) load(); else { setProf(null); setAccounts([]); } }, [user]);
  // while the side menu is open on a phone, the page behind it must stay exactly where it is
  useEffect(() => {
    if (!menu) return;
    const h = document.documentElement, b = document.body;
    const prev = { h: h.style.overflow, b: b.style.overflow };
    h.style.overflow = 'hidden'; b.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => { h.style.overflow = prev.h; b.style.overflow = prev.b; window.removeEventListener('keydown', onKey); };
  }, [menu]);
  // the admin page is for admins only: any other account is signed out again
  useEffect(() => {
    if (adminOnly && user && prof && prof.role !== 'admin') { supabase.auth.signOut(); setMsg('This page is for the admin only. Resellers: please use Account on the main website.'); }
  }, [adminOnly, user, prof]);
  useEffect(() => { if (user && tab === 'users') loadInactive(inactiveMonths); }, [user, tab, inactiveMonths]);
  useEffect(() => {
    if (!isAdmin || tab !== 'dashboard') return;
    const t = setInterval(loadServerStatus, 20000);
    return () => clearInterval(t);
  }, [isAdmin, tab]);
  useEffect(() => {
    if (!refCode) { setInviter(''); return; }
    supabase.rpc('referral_inviter_name', { p_code: refCode }).then(({ data }) => setInviter(typeof data === 'string' ? data : ''));
  }, [refCode]);

  const modeAccounts = useMemo(() => accounts.filter((a) => (a.service || 'dns') === mode), [accounts, mode]);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    const base = sf === 'all' ? modeAccounts : modeAccounts.filter((a) => a.status === sf);
    if (!k) return base;
    return base.filter((a) =>
      a.username.toLowerCase().includes(k)
      || (a.customerCode || '').toLowerCase().includes(k)
      || (isAdmin && (ownerNames[a.ownerId || ''] || '').toLowerCase().includes(k)));
  }, [modeAccounts, q, sf, isAdmin, ownerNames]);
  const active = modeAccounts.filter((a) => a.status === 'active').length;
  const switchMode = (m: 'dns' | 'vpn') => { setMode(m); setTab('dashboard'); setMenu(false); setQ(''); setErr(''); setModal(false); };
  useEffect(() => { if (user && isAdmin) supabase.rpc('admin_dashboard_stats', { p_service: mode }).then(({ data }) => setStats(data || null)); }, [mode]);
  const flash = (k: string, t: string) => { copy(t); setCopied(k); setTimeout(() => setCopied(''), 1200); };

  async function doAuth() {
    setMsg('');
    if (auth.signup && !validWa(auth.whatsapp)) return setMsg('Enter your WhatsApp number with country code, starting with + (example +966501234567)');
    const r = auth.signup
      ? await supabase.auth.signUp({ email: auth.email, password: auth.password, options: { data: { name: auth.name, whatsapp: auth.whatsapp.replace(/[\s()-]/g, ''), ...(refCode ? { ref: refCode } : {}) } } })
      : await supabase.auth.signInWithPassword({ email: auth.email, password: auth.password });
    if (r.error) return setMsg(r.error.message);
    if (auth.signup && !r.data.session) setMsg('Account created. Check your email to confirm, then log in.');
  }
  async function sendReset() {
    setMsg(''); setInfo('');
    const em = auth.email.trim();
    if (!/^\S+@\S+\.\S+$/.test(em)) return setMsg('Enter the email you registered with');
    const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: process.env.NEXT_PUBLIC_APP_MODE === 'native' ? siteOrigin() + '/reseller/' : window.location.origin + window.location.pathname });
    if (error) return setMsg(/rate|seconds|too many/i.test(error.message) ? 'Please wait a minute and try again.' : error.message);
    setInfo('If this email has an account, a reset link was sent. Check your inbox and spam folder, then open the link.');
  }
  async function savePassword() {
    if (pw.a.length < 8) { alert('Password must be at least 8 characters.'); return; }
    if (pw.a !== pw.b) { alert('The two passwords do not match.'); return; }
    setPw((x) => ({ ...x, busy: true }));
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    setPw({ a: '', b: '', busy: false });
    if (error) { alert(error.message); return; }
    setRecovery(false);
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* ignore */ }
    alert('Password changed. Use the new password next time you log in.');
  }
  async function resetResellerPassword(r: any) {
    const np = window.prompt(`New password for "${r.name || r.whatsapp}" (min 8 characters). Tell it to the reseller on WhatsApp.`);
    if (!np) return;
    if (np.length < 8) { window.alert('Password must be at least 8 characters.'); return; }
    setRsBusy(r.id + 'pw');
    const { data, error } = await supabase.functions.invoke('admin-reseller-action', { body: { reseller_id: r.id, action: 'set_password', new_password: np } });
    setRsBusy('');
    let err = error ? (error.message || 'failed') : (data && data.ok === false ? data.error : '');
    if (error) { try { const j = await (error as any).context?.json?.(); if (j?.error) err = String(j.error); } catch { /* keep */ } }
    if (err) { window.alert(`Failed: ${err}`); return; }
    window.alert('Password changed. The reseller can log in with the new password now.');
  }
  async function create() {
    setErr('');
    const local = form.phone.replace(/\D/g, '').replace(/^0+/, '');
    if (local.length < 6) return setErr('Enter the phone number');
    const full = (COUNTRIES.find((c) => c.id === form.country)?.cc || '880') + local;
    const { data, error } = trial
      ? await supabase.rpc('create_trial_customer', { p_phone: full })
      : await supabase.rpc('create_customer', { p_phone: full, p_months: form.months, p_bw: 'Unlimited' });
    if (error) return setErr(error.message);
    await load(); setModal(false); setTrial(false); setForm({ country: form.country, phone: '', months: 1 });
    const lk = await supabase.rpc('generate_customer_link', { p_username: data.username });
    if (lk.error || !lk.data) { alert('Account created, but the link could not be made: ' + (lk.error?.message || 'unknown error') + '. Use the Customer link button in the Users list.'); return; }
    setDnsLink({ username: data.username, url: `${siteOrigin()}/c/?t=${lk.data}` });
  }
  async function createVpn() {
    setErr('');
    const { data, error } = await supabase.rpc('create_vpn_customer', { p_username: vpnForm.username, p_months: vpnForm.months, p_bw: vpnForm.bw });
    if (error) return setErr(error.message);
    await load(); setModal(false); setVpnForm({ username: '', months: vpnForm.months, bw: vpnForm.bw });
    if (data) setSlip(toAcc(data));
  }
  async function submitTopup() {
    const n = Math.floor(Number(reqCredits));
    const acct = payAccounts.find((x) => x.id === payPick);
    const sn = senderNo.replace(/\D/g, '');
    if (!n || n < 10) { alert('Minimum package is 10 credits.'); return; }
    if (sn.length < 6) { alert('Enter the number you paid from.'); return; }
    if (trx.trim().length < 6) { alert('Enter the Transaction ID (TrxID) of your payment.'); return; }
    if (!proofFile) { alert('Upload the payment screenshot.'); return; }
    if (!user?.id) { alert('Please log in again.'); return; }
    setTopBusy(true);
    try {
      const blob = await shrinkImage(proofFile);
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const up = await supabase.storage.from('payment-proofs').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { alert('Screenshot upload failed: ' + up.error.message); return; }
      const { error } = await supabase.rpc('request_credit_topup', { p_credits: n, p_trx: trx, p_method: acct ? `${acct.method} (${acct.kind})` : pay.method, p_coupon: cpApplied?.code || null, p_sender: sn, p_proof: path, p_kind: ck });
      if (error) { alert(error.message); return; }
      alert('Submitted. Your credits will be added after the admin verifies the payment.');
      setTrx(''); setSenderNo(''); setProofFile(null); setCpIn(''); setCpApplied(null); setTopStep('amount'); load();
    } catch (e: any) { alert(e?.message || 'Something went wrong'); } finally { setTopBusy(false); }
  }
  useEffect(() => {
    if (!user?.id || isAdmin) return;
    let order = '';
    try { order = new URLSearchParams(window.location.search).get('pay') || ''; } catch { /* ignore */ }
    if (!order) { try { order = sessionStorage.getItem('mh_pay_order') || ''; } catch { /* ignore */ } }
    if (!/^[0-9a-f-]{36}$/i.test(order)) return;
    try { sessionStorage.removeItem('mh_pay_order'); } catch { /* ignore */ }
    setTab('credit');
    checkOnlinePayment(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  async function payOnline() {
    const n = Math.floor(Number(reqCredits));
    if (!n || n < 10) { alert('Minimum package is 10 credits.'); return; }
    setTopBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('piprapay-create', { body: { action: 'create', credits: n, kind: ck, return_url: siteOrigin() + '/reseller/' } });
      let m = (data as any)?.error || '';
      if (error && !m) { try { m = (await (error as any).context?.json?.())?.error || ''; } catch { /* ignore */ } }
      if (m === 'gateway_not_configured') { alert('Online payment is not switched on yet. Please use the manual method or ask the admin.'); return; }
      if (error || !(data as any)?.url) { alert('Could not start the payment' + (m ? ': ' + m : '.')); return; }
      const url = String((data as any).url);
      if (typeof window !== 'undefined' && !/^https:\/\//.test(url)) { alert('Invalid payment link.'); return; }
      try { sessionStorage.setItem('mh_pay_order', String((data as any).order || '')); } catch { /* ignore */ }
      if (process.env.NEXT_PUBLIC_APP_MODE === 'native') openLink(url); else window.location.href = url;
    } catch (e: any) { alert(e?.message || 'Something went wrong'); } finally { setTopBusy(false); }
  }
  async function checkOnlinePayment(order: string, silent?: boolean) {
    const { data, error } = await supabase.functions.invoke('piprapay-create', { body: { action: 'check', order } });
    const st = (data as any)?.status;
    if (!silent) alert(error ? 'Could not check the payment.' : st === 'paid' ? 'Payment received. Your credits were added.' : 'Payment not confirmed yet. If you already paid, wait a minute and press Refresh.');
    if (st === 'paid') load();
    return st;
  }
  async function viewProof(path: string) {
    const { data, error } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { alert(error?.message || 'Could not open the screenshot'); return; }
    openLink(data.signedUrl);
  }
  async function createReseller() {
    setRsErr('');
    const local = rsForm.phone.replace(/\D/g, '').replace(/^0+/, '');
    const cc = COUNTRIES.find((c) => c.id === rsForm.country)?.cc || '880';
    if (rsForm.name.trim().length < 2) return setRsErr('Enter the reseller name');
    if (local.length < 6) return setRsErr('Enter the WhatsApp number');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rsForm.email.trim())) return setRsErr('Enter a valid email');
    if (rsForm.password.length < 6) return setRsErr('Password must be at least 6 characters');
    setRsCreating(true);
    const { data, error } = await supabase.functions.invoke('create-reseller', { body: { name: rsForm.name, whatsapp: cc + local, email: rsForm.email, password: rsForm.password } });
    setRsCreating(false);
    let m = (data as any)?.error || '';
    if (!m && error) { try { m = (await (error as any).context?.json?.())?.error || ''; } catch { /* ignore */ } m = m || error.message; }
    if (m) return setRsErr(m);
    setRsDone({ email: rsForm.email.trim(), password: rsForm.password, phone: cc + local });
    setRsForm({ name: '', country: rsForm.country, phone: '', email: '', password: '' });
    load();
  }
  async function saveSite() {
    for (const [k, v] of Object.entries(siteForm)) {
      if ((v || '') === (siteCfg[k] || '')) continue;
      const { error } = await supabase.rpc('admin_set_setting', { p_key: k, p_value: v });
      if (error) { alert(error.message); return; }
    }
    alert('Saved. The website now shows the new details.'); load();
  }
  async function saveStore() {
    const rows = planRows.filter((r) => r.label.trim() && r.price.trim()).map((r) => ({ label: r.label.trim(), price: r.price.trim(), note: r.note.trim(), hot: r.hot }));
    for (const [k, v] of [['store_headline', siteForm.store_headline], ['store_subline', siteForm.store_subline], ['store_note', siteForm.store_note], ['store_plans', JSON.stringify(rows)]] as const) {
      if ((v || '') === (siteCfg[k] || '')) continue;
      const { error } = await supabase.rpc('admin_set_setting', { p_key: k, p_value: v });
      if (error) { alert(error.message); return; }
    }
    alert('Saved. The customer home page now shows the new rates and text.'); load();
  }
  async function saveResellerHome() {
    const rows = resPlanRows.filter((r) => r.label.trim() && r.price.trim()).map((r) => ({ label: r.label.trim(), price: r.price.trim(), note: r.note.trim(), hot: r.hot }));
    for (const [k, v] of [['reseller_headline', siteForm.reseller_headline], ['reseller_subline', siteForm.reseller_subline], ['reseller_note', siteForm.reseller_note], ['reseller_plans', JSON.stringify(rows)]] as const) {
      if ((v || '') === (siteCfg[k] || '') || (k === 'reseller_plans' && rows.length === 0 && !siteCfg[k])) continue;
      const { error } = await supabase.rpc('admin_set_setting', { p_key: k, p_value: k === 'reseller_plans' && rows.length === 0 ? '' : v });
      if (error) { alert(error.message); return; }
    }
    alert('Saved. The reseller home page now shows the new rates and text.'); load();
  }
  async function saveNotice() {
    const { error } = await supabase.rpc('admin_save_announcement', { p_id: null, p_kind: nForm.kind, p_title: nForm.title, p_body: nForm.body, p_active: true, p_days: Math.floor(Number(nForm.days) || 0) });
    if (error) { alert(error.message); return; }
    setNForm({ ...nForm, title: '', body: '' }); load();
  }
  async function toggleNotice(n: any) {
    const { error } = await supabase.rpc('admin_save_announcement', { p_id: n.id, p_kind: n.kind, p_title: n.title, p_body: n.body, p_active: !n.active, p_days: 0 });
    if (error) alert(error.message); else load();
  }
  async function delNotice(n: any) {
    if (!confirm(`Delete "${n.title}"?`)) return;
    const { error } = await supabase.rpc('admin_delete_announcement', { p_id: n.id });
    if (error) alert(error.message); else load();
  }
  async function savePay() {
    for (const [k, v] of [['pay_method', payEdit.method], ['pay_number', payEdit.number], ['price_per_credit', payEdit.price], ['vpn_price_per_credit', payEdit.vpn]] as const) {
      const { error } = await supabase.rpc('admin_set_setting', { p_key: k, p_value: v });
      if (error) { alert(error.message); return; }
    }
    alert('Payment details saved.'); load();
  }
  async function savePayAccount() {
    if (!paForm.method.trim() || paForm.number.trim().length < 5) { alert('Enter the method and the account number.'); return; }
    const { error } = await supabase.rpc('admin_save_payment_account', { p_id: paForm.id || null, p_method: paForm.method.trim(), p_kind: paForm.kind, p_number: paForm.number.trim(), p_active: true });
    if (error) { alert(error.message); return; }
    setPaForm({ id: '', method: paForm.method, kind: paForm.kind, number: '' }); load();
  }
  async function togglePayAccount(a: any) {
    const { error } = await supabase.rpc('admin_save_payment_account', { p_id: a.id, p_method: a.method, p_kind: a.kind, p_number: a.number, p_active: !a.active });
    if (error) alert(error.message); else load();
  }
  async function removePayAccount(id: string) {
    if (!confirm('Delete this payment account?')) return;
    const { error } = await supabase.rpc('admin_delete_payment_account', { p_id: id });
    if (error) alert(error.message); else load();
  }
  async function savePhone() {
    if (!phoneFor) return;
    // accept 96552437219, 0096552437219 and +96552437219: always send +<country code><number>
    const raw = String(newPhone).replace(/[\s()-]/g, '');
    const norm = raw.startsWith('+') ? raw : '+' + raw.replace(/^00/, '');
    if (!validWa(norm)) { alert('Enter the number with the country code (example 966501234567 or +966501234567)'); return; }
    const { data, error } = await supabase.rpc('edit_customer_phone', { p_username: phoneFor.username, p_new_phone: norm });
    if (error) { alert(error.message); return; }
    alert('Phone number changed to ' + data + '. If you sent a customer link before, it still works.'); setPhoneFor(null); setNewPhone(''); load();
  }
  async function lookupAccount() {
    const v = lk.trim();
    if (v.length < 4) { alert('Paste a customer ID, phone number or DNS link.'); return; }
    setLkBusy(true); setLkRes(null);
    const { data, error } = await supabase.rpc('admin_account_lookup', { p_query: v });
    setLkBusy(false);
    if (error) { alert(error.message); return; }
    setLkRes(data || { found: false });
  }
  async function setAllowedDevices(a: any) {
    const v = prompt('How many phones may use this customer link? (1, 2 or 3)', '2');
    if (v === null) return;
    const n = Math.floor(Number(v));
    if (!(n >= 1 && n <= 3)) { alert('Enter 1, 2 or 3.'); return; }
    const { error } = await supabase.rpc('set_allowed_devices', { p_username: a.username, p_max: n });
    if (error) { alert(error.message); return; }
    alert('Allowed phones for ' + a.username + ' is now ' + n + '.');
  }
  async function addServer() {
    if (!svForm.name.trim() || !svForm.host.trim()) { alert('Enter the server name and host.'); return; }
    const { error } = await supabase.from('servers').insert({ name: svForm.name.trim(), host: svForm.host.trim(), tier: svForm.tier, region: svForm.region.trim() });
    if (error) { alert(error.message); return; }
    setSvForm({ name: '', host: '', tier: 'Normal', region: '' }); load();
  }
  async function toggleServer(s: any) {
    const { error } = await supabase.from('servers').update({ active: !s.active }).eq('id', s.id);
    if (error) alert(error.message); else load();
  }
  async function removeServer(id: string) {
    if (!confirm('Remove this server from the pool?')) return;
    const { error } = await supabase.from('servers').delete().eq('id', id);
    if (error) alert(error.message); else load();
  }
  async function resolveReq(id: string, ok: boolean) {
    if (!confirm(ok ? 'Approve this request and add the credits?' : 'Reject this request?')) return;
    const { error } = await supabase.rpc('resolve_credit_request', { p_id: id, p_approve: ok });
    if (error) alert(error.message); else load();
  }
  async function makeLink(a: VpnAccount) {
    if (!confirm('Create a new customer link for ' + a.username + '? If a link was sent before, it will stop working.')) return;
    const { data, error } = await supabase.rpc('generate_customer_link', { p_username: a.username });
    if (error || !data) { alert('Could not create the link: ' + (error?.message || 'unknown error')); return; }
    setDnsLink({ username: a.username, url: `${siteOrigin()}/c/?t=${data}` });
  }
  async function loadDnsServers() {
    const [sv, ld] = await Promise.all([
      supabase.from('dns_servers').select('*').order('created_at', { ascending: true }),
      supabase.rpc('admin_dns_server_load'),
    ]);
    setDnsServers(sv.data || []);
    const m: Record<string, number> = {}; ((ld.data as any[]) || []).forEach((x: any) => { m[x.server_id] = Number(x.customers); });
    setDnsLoad(m);
  }
  async function addDnsServer() {
    const c = COUNTRIES.find((x) => x.id === dsForm.country);
    if (!dsForm.name.trim() || !dsForm.ip.trim() || !c) { alert('Enter the server name, country and IPv4 address.'); return; }
    setDsBusy(true);
    const { data, error } = await supabase.rpc('admin_add_dns_server', { p_name: dsForm.name, p_country: c.n, p_dial_codes: [c.cc], p_ip: dsForm.ip, p_capacity: Number(dsForm.capacity) || 300 });
    if (error) { alert(error.message); setDsBusy(false); return; }
    const row: any = Array.isArray(data) ? data[0] : data;
    if (dsForm.hostname.trim() && row?.id) {
      const h = await supabase.rpc('admin_set_dns_server_hostname', { p_id: row.id, p_hostname: dsForm.hostname });
      if (h.error) alert('Server added, but the hostname was not saved: ' + h.error.message);
    }
    setDsForm({ name: '', country: dsForm.country, ip: '', capacity: 300, hostname: '' });
    setDsBusy(false); loadDnsServers();
    alert('Server added. The installer sets it up automatically and the status turns live when it is ready (a few minutes). Make sure the server accepts the installer SSH key.');
  }
  async function retryDnsInstall(sv: any) {
    const { error } = await supabase.rpc('admin_retry_dns_install', { p_id: sv.id });
    if (error) alert(error.message); else { alert('Queued again. The installer will pick it up within a minute.'); loadDnsServers(); }
  }
  async function setDnsStatus(sv: any, status: 'live' | 'off' | 'pending') {
    const { error } = await supabase.rpc('admin_set_dns_server', { p_id: sv.id, p_status: status, p_capacity: null });
    if (error) alert(error.message); else loadDnsServers();
  }
  async function deleteDnsServer(sv: any) {
    if (!confirm(`Delete "${sv.name}"? Its customers move back to the main server.`)) return;
    const { error } = await supabase.rpc('admin_delete_dns_server', { p_id: sv.id });
    if (error) alert(error.message); else { loadDnsServers(); load(); }
  }
  async function copyDnsToken(sv: any) {
    try { await navigator.clipboard.writeText(sv.install_token); alert('Token copied. Use it as the Bearer token for this server\'s agent. Do not share it.'); }
    catch { alert('Could not copy automatically.'); }
  }
  async function moveCustomer() {
    if (!moveFor) return;
    const { error } = await supabase.rpc('admin_move_customer_server', { p_username: moveFor.username, p_server_id: moveTo || null });
    if (error) { alert(error.message); return; }
    alert('Customer moved. Ask them to open their link again and re-install the DNS settings.');
    setMoveFor(null); setMoveTo(''); loadDnsServers();
  }
  async function loadServerStatus() {
    const { data } = await supabase.rpc('admin_server_status');
    setSrvStatus(data || null);
  }
  async function runServerAction(cmd: 'restart_dns' | 'reload_dns' | 'check_status') {
    if (cmd === 'restart_dns' && !confirm('Restart the DNS service now? DNS will be down for a few seconds.')) return;
    setSrvBusy(cmd);
    const { error } = await supabase.rpc('admin_queue_server_command', { p_command: cmd });
    if (error) { alert(error.message); setSrvBusy(''); return; }
    // the server picks the command up within about a minute and reports back
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const { data } = await supabase.rpc('admin_server_status');
      setSrvStatus(data || null);
      const last = (data?.commands || []).find((c: any) => c.command === cmd);
      if (last && (last.status === 'done' || last.status === 'failed')) break;
    }
    setSrvBusy('');
  }
  async function loadInactive(m = inactiveMonths) {
    const { data } = await supabase.rpc('admin_inactive_accounts', { p_months: m });
    setInactive(Array.isArray(data) ? data : []);
  }
  async function deleteInactive(rows: any[]) {
    if (rows.length === 0) return;
    if (!confirm(`Delete ${rows.length} account(s) that have been expired for ${inactiveMonths}+ months? This cannot be undone.`)) return;
    setCleaning(true);
    let ok = 0; const failed: string[] = [];
    for (const r of rows) {
      try { await supabase.functions.invoke('wg-provision', { body: { username: r.username, action: 'revoke' } }); } catch { /* the sync removes the peer anyway */ }
      const { data: gone, error } = await supabase.from('vpn_accounts').delete().eq('id', r.id).select('id');
      if (error || !gone || gone.length === 0) { failed.push(r.username); continue; }
      ok++;
    }
    setCleaning(false);
    alert(`Deleted: ${ok}${failed.length ? `\nCould not delete (${failed.length}): ${failed.slice(0, 10).join(', ')}` : ''}`);
    await load(); loadInactive();
  }
  async function dnsAction(kind: 'clear' | 'unblock', username: string) {
    const { error } = await supabase.rpc(kind === 'clear' ? 'dns_clear_ip' : 'dns_unblock', { p_username: username });
    alert(error ? error.message : (kind === 'clear' ? 'Device lock cleared. The customer can now log in or activate on the new phone.' : 'Customer unblocked.'));
  }
  async function renew() {
    if (!renewFor) return;
    const { error } = await supabase.rpc('renew_customer', { p_username: renewFor.username, p_months: renewMonths, p_add_gb: renewGb });
    if (error) { alert(error.message); return; }
    alert('Renewed successfully.'); setRenewFor(null); setRenewMonths(1); setRenewGb(0); load();
  }
  async function checkCoupon() {
    const code = cpIn.trim();
    if (!code) return;
    const { data, error } = await supabase.rpc('check_coupon', { p_code: code });
    if (error) { alert(error.message); setCpApplied(null); return; }
    const d = data as any;
    if (d.kind === 'credits') {
      if (!confirm(`This coupon gives ${d.value} free credits. Redeem it now?`)) return;
      const r = await supabase.rpc('redeem_gift_coupon', { p_code: code });
      if (r.error) { alert(r.error.message); return; }
      alert(`${d.value} credits added to your account.`); setCpIn(''); setCpApplied(null); load();
    } else {
      setCpApplied({ code: code.toUpperCase(), pct: Number(d.value) });
    }
  }
  async function saveCoupon() {
    const v = Math.floor(Number(cpForm.value)), u = Math.floor(Number(cpForm.uses)), d = Math.floor(Number(cpForm.days) || 0);
    if (!v || !u) { alert('Enter the value and how many times it can be used.'); return; }
    const { data, error } = await supabase.rpc('admin_create_coupon', { p_code: cpForm.code.trim() || null, p_kind: cpForm.kind, p_value: v, p_max_uses: u, p_days: d });
    if (error) { alert(error.message); return; }
    alert(`Coupon created: ${(data as any).code}`); setCpForm({ ...cpForm, code: '' }); load();
  }
  async function toggleCoupon(id: string, active: boolean) {
    const { error } = await supabase.rpc('admin_set_coupon_active', { p_id: id, p_active: active });
    if (error) alert(error.message); else load();
  }
  async function setStatus(id: string, status: VpnAccount['status'], username: string) {
    const { data: upd, error } = await supabase.from('vpn_accounts').update({ status }).eq('id', id).select('id');
    if (error) { alert('Update failed: ' + error.message); return; }
    if (!upd || upd.length === 0) { alert('Nothing was changed. The database did not allow this update for your account (permission rule). Send this message to your developer.'); return; }
    // WireGuard peers of suspended/expired accounts are removed by the server sync (wg-sync)
    load();
  }
  async function del(a: VpnAccount) {
    if (!confirm(`Delete ${a.username}?`)) return;
    if (a.service === 'vpn') {
      const rv = await supabase.functions.invoke('wg-provision', { body: { username: a.username, action: 'revoke' } });
      if (rv.error) {
        let detail = rv.error.message;
        try { const ctx = (rv.error as any)?.context; if (ctx?.text) detail = `${ctx.status}: ${await ctx.text()}`; } catch {}
        if (!confirm('The VPN server could not revoke this account (' + detail + '). Delete the account from the panel anyway?')) return;
      }
    } else {
      try { await supabase.functions.invoke('wg-provision', { body: { username: a.username, action: 'revoke' } }); } catch { /* the sync removes the peer anyway */ }
    }
    const { data: gone, error } = await supabase.from('vpn_accounts').delete().eq('id', a.id).select('id');
    if (error) { alert('Delete failed: ' + error.message); return; }
    if (!gone || gone.length === 0) { alert('Nothing was deleted. The database did not allow this delete for your account (permission rule). Send this message to your developer.'); return; }
    load();
  }
  async function addCredit() {
    const n = Math.floor(Number(topup));
    if (!creditTo) { alert('Select an account first.'); return; }
    if (!n || n <= 0) { alert('Enter the number of credits (1 credit = 1 month).'); return; }
    const payable = Math.round(n * (ck === 'vpn' ? pay.vpn : pay.price));
    if (!confirm(`Add ${n} ${ck.toUpperCase()} credits? Payable: ৳${payable}`)) return;
    const { error } = await supabase.rpc('admin_add_credits', { p_user: creditTo, p_credits: n, p_coupon: null, p_kind: ck });
    if (error) alert(error.message); else { alert(`Added ${n} credits. Payable was ৳${payable}`); setTopup(0); load(); }
  }
  async function saveProfile() {
    if (!validWa(pWa)) return alert('WhatsApp number must start with + and the country code (example +966501234567)');
    const { error } = await supabase.from('profiles').update({ name: pName, whatsapp: pWa.replace(/[\s()-]/g, '') }).eq('id', user.id);
    if (error) alert(error.message); else { alert('Saved'); load(); }
  }

  const fetchProfile = async (a: VpnAccount, forceWg = false): Promise<string | null> => {
    if (a.status !== 'active') {
      alert(`${a.username} is ${a.status}. Renew the account first (Renew button), then Copy / Download / QR will work.`);
      return null;
    }
    const { data, error } = await supabase.functions.invoke('wg-provision', { body: { username: a.username } });
    if (error || !data) {
      let detail = error?.message || 'the server is not responding';
      try { const ctx = (error as any)?.context; if (ctx?.text) detail = `${ctx.status}: ${await ctx.text()}`; } catch {}
      if (/not active/i.test(detail)) { alert(`${a.username} has expired. Renew the account first (Renew button), then Copy / Download / QR will work.`); return null; }
      alert('Could not create the profile: ' + detail); return null;
    }
    return data instanceof Blob ? await data.text() : (typeof data === 'string' ? data : JSON.stringify(data));
  };
  const copyConf = async (a: VpnAccount, forceWg = false) => { const text = await fetchProfile(a, forceWg); if (text) flash('conf-' + a.id, text); };
  const [qr, setQr] = useState<{ title: string; text: string } | null>(null);
  const showQr = async (a: VpnAccount, forceWg = false) => { const text = await fetchProfile(a, forceWg); if (text) setQr({ title: a.username, text }); };
  const download = async (a: VpnAccount, forceWg = false) => {
    const text = await fetchProfile(a, forceWg);
    if (text === null) return;
    try { const m = await saveTextFile(`${a.username.slice(0, 15)}.conf`, text); if (m) alert(m); } catch { alert('Could not save the file.'); }
  };

  const shareConf = async (a: VpnAccount, forceWg = false) => {
    const text = await fetchProfile(a, forceWg);
    if (text === null) return;
    try { await shareTextFile(`${a.username.slice(0, 15)}.conf`, text); } catch (e: any) { if (!/abort|cancel/i.test(String(e?.name || e?.message || ''))) alert('Sharing is not available here. Use Copy or Download instead.'); }
  };
  const Stat = ({ icon: I, label, value, tone }: { icon: any; label: string; value: string | number; tone: string }) => (
    <div className={`${card} p-5 flex items-center gap-4`}>
      <div className={`h-12 w-12 rounded-2xl flex items-center justify-center text-white ${tone}`}><I className="h-5 w-5" /></div>
      <div><div className="text-xs font-semibold text-[var(--mut)]">{label}</div><div className="text-2xl font-black text-[var(--ink)]">{value}</div></div>
    </div>
  );
  const Head = ({ t, s, children }: { t: string; s?: string; children?: any }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div><h2 className="text-xl font-black text-[var(--ink)]">{t}</h2>{s && <p className="text-sm text-[var(--mut)]">{s}</p>}</div>{children}
    </div>
  );

  const Reminders = () => notices.length === 0 ? null : (
    <div className={`${card} p-5 mb-5`}>
      <div className="flex items-center gap-2 mb-1"><MessageCircle className="h-5 w-5 text-emerald-500" /><h3 className="font-black text-[var(--ink)]">Expired customers ({notices.length})</h3></div>
      <p className="text-sm text-[var(--mut)] mb-3">Send a renewal reminder on WhatsApp. A customer leaves this list once you send it.</p>
      <div className="space-y-2">{notices.map((n: any) => (
        <div key={`${n.account_id}-${n.expiry_marker}`} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--soft)] px-3.5 py-2.5">
          <div className="text-sm font-bold">{n.phone}</div>
          <a className={`${primary} !py-1.5`} target="_blank" rel="noreferrer" href={`https://wa.me/${waNumber(n.phone)}?text=${encodeURIComponent(n.message)}`}
            onClick={async () => { await supabase.rpc('mark_expiry_notice_sent', { p_account_id: n.account_id, p_expiry_marker: n.expiry_marker }); setTimeout(load, 800); }}>
            <MessageCircle className="h-4 w-4" /> Send on WhatsApp</a>
        </div>))}</div>
    </div>
  );

  async function clearWgLock(a: VpnAccount) {
    if (!confirm(`Clear the device lock for ${a.username}?\nThe old WireGuard config stops working and a NEW config is issued on the next download. Send the new config only to the customer.`)) return;
    const { error } = await supabase.functions.invoke('wg-provision', { body: { username: a.username, action: 'reset' } });
    if (error) {
      let detail = error.message;
      try { const ctx = (error as any)?.context; if (ctx?.text) detail = `${ctx.status}: ${await ctx.text()}`; } catch {}
      alert('Could not clear the lock: ' + detail); return;
    }
    alert('Lock cleared. Download a new WireGuard config for this customer.'); load();
  }
  const wgBadge = (a: VpnAccount) => {
    const ago = (t: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
    if (a.wgLocked) return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span title={a.wgNote || ''} className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-500">🔒 Locked: 2+ devices</span>
        {isAdmin && <button type="button" className={`${ghost} !px-2 !py-1 text-[11px]`} onClick={() => clearWgLock(a)}>Clear lock</button>}
      </div>);
    if (!a.wgSeen) return null;
    const online = Date.now() - new Date(a.wgSeen).getTime() < 3 * 60000;
    return <div className="mt-1"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${online ? 'bg-emerald-500/15 text-emerald-600' : 'bg-sky-500/15 text-sky-600'}`}>WG {online ? 'online now' : 'last seen ' + ago(a.wgSeen)}</span></div>;
  };
  const connBadge = (u: string, status: string) => {
    const l = live[u];
    const ago = (t: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
    let t = '-', c = 'bg-slate-500/15 text-slate-500';
    if (!l) return <span className="text-xs text-[var(--mut)]">-</span>;
    if (status !== 'active') { t = 'Expired / off'; c = 'bg-rose-500/15 text-rose-500'; }
    else if (l.blocked) { t = 'Blocked'; c = 'bg-rose-500/15 text-rose-500'; }
    else if (!l.has_link) { t = 'No link sent'; }
    else if (!l.bound_ip) { t = 'Not activated yet'; c = 'bg-amber-500/15 text-amber-600'; }
    else if (l.last_seen && Date.now() - new Date(l.last_seen).getTime() < 5 * 60000) { t = 'Online now'; c = 'bg-emerald-500/15 text-emerald-600'; }
    else if (l.last_seen) { t = `Last seen ${ago(l.last_seen)}`; c = 'bg-sky-500/15 text-sky-600'; }
    else { t = `Activated${l.bound_at ? ' · ' + ago(l.bound_at) : ''}, not seen yet`; c = 'bg-amber-500/15 text-amber-600'; }
    return <div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${c}`}>{t}</span>{l?.bound_ip && status === 'active' && <div className="mt-1 text-[10px] text-[var(--mut)] font-mono">{l.bound_ip}{l.trial ? ' · trial' : ''}</div>}</div>;
  };
  const DnsUsersTable = ({ rows, compact }: { rows: VpnAccount[]; compact?: boolean }) => (
    <div className={`${card} overflow-hidden`}>
      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--mut)] bg-[var(--soft)]">
          {['Phone number', 'Start date', 'Expire date', 'Status', 'Connection', ...(compact ? [] : ['Actions'])].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((a) => (
          <tr key={a.id} className="border-t border-[var(--line)] text-[var(--ink)]">
            <td className="px-4 py-3"><div className="font-bold">{a.username}</div>
              {a.customerCode && <div className="text-[10px] font-mono text-[var(--mut)]">ID {a.customerCode}</div>}
              {isAdmin && a.ownerId && <div className="mt-0.5 text-[10px] font-bold text-indigo-500">Created by: {ownerNames[a.ownerId] || 'Reseller'}</div>}
              {wgBadge(a)}</td>
            <td className="px-4 py-3 text-xs font-semibold">{a.startDate ? new Date(a.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</td>
            <td className="px-4 py-3 text-xs font-semibold">{a.expiryDate}</td>
            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${a.status === 'active' ? 'bg-emerald-500/15 text-emerald-600' : a.status === 'suspended' ? 'bg-amber-500/15 text-amber-600' : 'bg-rose-500/15 text-rose-500'}`}>{a.status}</span></td>
            <td className="px-4 py-3">{connBadge(a.username, a.status)}</td>
            {!compact && <td className="px-4 py-3"><div className="flex gap-1.5">
              <button title="1. Copy WireGuard config" onClick={() => copyConf(a, true)} className={`${ghost} !p-2`}>{copied === 'conf-' + a.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
              <button title="2. Download WireGuard .conf" onClick={() => download(a, true)} className={`${ghost} !p-2`}><Download className="h-4 w-4" /></button>
<button title="Share WireGuard .conf (WhatsApp, Telegram…)" onClick={() => shareConf(a, true)} className={`${ghost} !p-2`}><Share2 className="h-4 w-4" /></button>
              <button title="WireGuard QR code (customer scans it)" onClick={() => showQr(a, true)} className={`${ghost} !p-2`}><QrCode className="h-4 w-4" /></button>
              <button title="3. Copy DNS link (bKash)" onClick={() => makeLink(a)} className={`${ghost} !p-2`}><Link2 className="h-4 w-4" /></button>
              <button title="4. Edit phone number" onClick={() => { setPhoneFor(a); setNewPhone('+' + a.username); }} className={`${ghost} !p-2`}><Pencil className="h-4 w-4" /></button>
              {isAdmin && <button title="Allowed phones (1-3)" onClick={() => setAllowedDevices(a)} className={`${ghost} !p-2`}><Smartphone className="h-4 w-4" /></button>}
              {isAdmin && mode === 'dns' && <button title="Clear app / phone lock (customer can log in on a new phone)" onClick={() => { if (confirm('Clear the phone lock of ' + a.username + '? The customer can then log in on a new phone.')) dnsAction('clear', a.username); }} className={`${ghost} !p-2`}><KeyRound className="h-4 w-4" /></button>}
              {isAdmin && dnsServers.length > 1 && <button title="Move to another DNS server" onClick={() => { setMoveFor(a); setMoveTo(''); }} className={`${ghost} !p-2`}><Server className="h-4 w-4" /></button>}
              <button title="5. Renew (choose months)" onClick={() => { setRenewFor(a); setRenewMonths(1); setRenewGb(0); }} className={`${ghost} !p-2`}><RefreshCw className="h-4 w-4" /></button>
              <button title="Suspend" onClick={() => setStatus(a.id, 'suspended', a.username)} className={`${ghost} !p-2`}><Ban className="h-4 w-4" /></button>
              <button title="Delete" onClick={() => del(a)} className={`${ghost} !p-2 text-rose-500`}><Trash2 className="h-4 w-4" /></button></div></td>}
          </tr>))}
          {rows.length === 0 && <tr><td colSpan={compact ? 5 : 6} className="px-4 py-10 text-center text-[var(--mut)]">No users found</td></tr>}
        </tbody></table></div>
    </div>
  );

  const VpnUsersTable = ({ rows, compact }: { rows: VpnAccount[]; compact?: boolean }) => (
    <div className={`${card} overflow-hidden`}>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--mut)] bg-[var(--soft)]">
          {['Username', 'Bandwidth', 'Start date', 'Expire date', 'Status', ...(compact ? [] : ['Actions'])].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((a) => {
          const limited = a.bandwidthType === 'Limited' && a.bandwidthGb > 0;
          const usedGb = a.usedMb / 1024;
          const pct = limited ? Math.min(100, (usedGb / a.bandwidthGb) * 100) : 0;
          return (
            <tr key={a.id} className="border-t border-[var(--line)] text-[var(--ink)]">
              <td className="px-4 py-3"><div className="font-bold">{a.username}</div>{wgBadge(a)}</td>
              <td className="px-4 py-3 min-w-[170px]">
                <div className="text-xs font-semibold">{limited ? `${usedGb.toFixed(2)} / ${a.bandwidthGb} GB` : `${usedGb.toFixed(2)} GB used · Unlimited`}</div>
                {limited && <div className="mt-1 h-1.5 w-full rounded-full bg-[var(--soft)]"><div className={`h-1.5 rounded-full ${pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} /></div>}
              </td>
              <td className="px-4 py-3 text-xs font-semibold">{a.startDate ? new Date(a.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</td>
              <td className="px-4 py-3 text-xs font-semibold">{a.expiryDate}</td>
              <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${a.status === 'active' ? 'bg-emerald-500/15 text-emerald-600' : a.status === 'suspended' ? 'bg-amber-500/15 text-amber-600' : 'bg-rose-500/15 text-rose-500'}`}>{a.status}</span></td>
              {!compact && <td className="px-4 py-3"><div className="flex gap-1.5">
                <button title="1. Copy WireGuard config" onClick={() => copyConf(a)} className={`${ghost} !p-2`}>{copied === 'conf-' + a.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
                <button title="2. Download WireGuard .conf" onClick={() => download(a)} className={`${ghost} !p-2`}><Download className="h-4 w-4" /></button>
<button title="Share WireGuard .conf (WhatsApp, Telegram…)" onClick={() => shareConf(a)} className={`${ghost} !p-2`}><Share2 className="h-4 w-4" /></button>
                <button title="WireGuard QR code (customer scans it)" onClick={() => showQr(a)} className={`${ghost} !p-2`}><QrCode className="h-4 w-4" /></button>
                <button title="Account details" onClick={() => setSlip(a)} className={`${ghost} !p-2`}><Link2 className="h-4 w-4" /></button>
                <button title="Renew / add bandwidth" onClick={() => { setRenewFor(a); setRenewMonths(1); setRenewGb(0); }} className={`${ghost} !p-2`}><RefreshCw className="h-4 w-4" /></button>
                <button title="Suspend" onClick={() => setStatus(a.id, 'suspended', a.username)} className={`${ghost} !p-2`}><Ban className="h-4 w-4" /></button>
                <button title="Delete" onClick={() => del(a)} className={`${ghost} !p-2 text-rose-500`}><Trash2 className="h-4 w-4" /></button></div></td>}
            </tr>);
        })}
          {rows.length === 0 && <tr><td colSpan={compact ? 5 : 6} className="px-4 py-10 text-center text-[var(--mut)]">No VPN users yet</td></tr>}
        </tbody></table></div>
    </div>
  );
  const UsersTable = (props: { rows: VpnAccount[]; compact?: boolean }) => (mode === 'vpn' ? VpnUsersTable(props) : DnsUsersTable(props));

  const themeVars = (dark ? DARK : LIGHT) as any;
  if (!ready) return <div style={themeVars} className="min-h-screen grid place-items-center bg-[var(--bg)] text-[var(--mut)]">Loading…</div>;
  if (recovery && user) return (
    <div style={themeVars} className="min-h-screen grid place-items-center bg-[var(--bg)] p-4 text-[var(--ink)]">
      <div className={`${card} w-full max-w-sm p-7`}>
        <div className="mb-5 flex items-center gap-3"><img src="/icon-512.png" alt="MaheHub" className="h-10 w-10 rounded-xl" /><div><div className="font-black">MAHEHUB</div><div className="text-[10px] font-bold text-indigo-500 tracking-widest">SET NEW PASSWORD</div></div></div>
        <input className={`${inp} mb-3`} type="password" placeholder="New password (min 8)" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
        <input className={`${inp} mb-3`} type="password" placeholder="Repeat new password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
        <button className={`${primary} w-full disabled:opacity-50`} disabled={pw.busy} onClick={savePassword}>{pw.busy ? 'Please wait…' : 'Save new password'}</button>
      </div>
    </div>
  );
  if (!user) return (
    <div style={themeVars} className="min-h-screen grid place-items-center bg-[var(--bg)] p-4 text-[var(--ink)]">
      <div className={`${card} w-full max-w-sm p-7`}>
        <div className="mb-5 flex items-center gap-3"><img src="/icon-512.png" alt="MaheHub" className="h-10 w-10 rounded-xl" /><div><div className="font-black">MAHEHUB</div><div className="text-[10px] font-bold text-indigo-500 tracking-widest">RESELLER LOGIN</div></div></div>
        {onAccountType && !adminOnly && <AccountTypeSelect value="reseller" onChange={onAccountType} className={inp} />}
        {auth.signup && refCode && <div className="mb-3 rounded-xl bg-[var(--soft)] px-3.5 py-2.5 text-xs text-[var(--mut)]">Invited by: <b className="text-[var(--ink)]">{inviter || 'a MaheHub reseller'}</b></div>}
        {auth.signup && <input className={`${inp} mb-3`} placeholder="Name" value={auth.name} onChange={(e) => setAuth({ ...auth, name: e.target.value })} />}
        {auth.signup && <input className={`${inp} mb-3`} inputMode="tel" placeholder="WhatsApp number with country code" value={auth.whatsapp} onChange={(e) => setAuth({ ...auth, whatsapp: e.target.value })} />}
        <input className={`${inp} mb-3`} type="email" placeholder="Email" value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} />
        {!forgot && <input className={`${inp} mb-3`} type="password" placeholder="Password (min 6)" value={auth.password} onChange={(e) => setAuth({ ...auth, password: e.target.value })} />}
        {msg && <div className="mb-3 text-sm font-semibold text-rose-500">{msg}</div>}
        {info && <div className="mb-3 text-sm font-semibold text-emerald-500">{info}</div>}
        {forgot
          ? <><button className={`${primary} w-full`} onClick={sendReset}>Send reset link</button>
              <button className="mt-3 w-full text-sm font-semibold text-indigo-500" onClick={() => { setForgot(false); setMsg(''); setInfo(''); }}>← Back to login</button></>
          : <button className={`${primary} w-full`} onClick={doAuth}>{auth.signup ? 'Create account' : 'Login'}</button>}
        {!forgot && !auth.signup && <button className="mt-3 w-full text-sm font-semibold text-indigo-500" onClick={() => { setForgot(true); setMsg(''); setInfo(''); }}>Forgot password?</button>}
        {!adminOnly && !forgot && <button className="mt-3 w-full text-sm font-semibold text-indigo-500" onClick={() => { setMsg(''); setAuth({ ...auth, signup: !auth.signup }); }}>{auth.signup ? 'Already have an account? Log in' : 'Create a new reseller account'}</button>}
        <button className="mt-1 w-full text-xs text-[var(--mut)]" onClick={onStorefront}>← Storefront</button>
      </div>
    </div>
  );

  return (
    <div style={(dark ? DARK : LIGHT) as any} className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex">
      {menu && <div className="fixed inset-0 z-[55] bg-black/50 backdrop-blur-[1px] lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={`fixed inset-y-0 left-0 lg:sticky lg:top-0 z-[60] lg:z-40 h-[100dvh] lg:h-screen overflow-y-auto overscroll-contain w-64 max-w-[85vw] lg:max-w-none shrink-0 will-change-transform bg-[var(--card)] border-r border-[var(--line)] p-5 flex flex-col transition-transform ${menu ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="flex items-center gap-3 mb-8">
          <img src="/icon-512.png" alt="MaheHub" className="h-10 w-10 rounded-xl" />
          <div className="leading-tight"><div className="font-black tracking-tight">MAHEHUB</div><div className="text-[10px] font-bold text-indigo-500 tracking-widest">{mode === 'vpn' ? 'VPN PANEL' : 'DNS PANEL'}</div></div>
          <button className="ml-auto lg:hidden" onClick={() => setMenu(false)}><X className="h-5 w-5" /></button>
        </div>
        <nav className="space-y-1 flex-1">{NAV.filter((n) => (n.id !== 'site' && n.id !== 'editor') || isAdmin).map(({ id, label, icon: I }) => (
          <button key={id} onClick={() => { setTab(id); setMenu(false); }}
            className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${tab === id ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25' : 'text-[var(--mut)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'}`}>
            <I className="h-[18px] w-[18px]" />{label}</button>))}
          <div className="my-2 border-t border-[var(--line)]" />
          <button onClick={() => switchMode(mode === 'dns' ? 'vpn' : 'dns')}
            className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20">
            <ShieldCheck className="h-[18px] w-[18px]" />{mode === 'dns' ? 'VPN Panel' : 'Back to DNS Panel'}</button>
        </nav>
        <button onClick={onStorefront} className={`${ghost} w-full mb-2`}><Home className="h-4 w-4" />Storefront</button>
        <button onClick={async () => { await supabase.auth.signOut(); onLogout(); }} className={`${btn} w-full text-rose-500 hover:bg-rose-500/10`}><LogOut className="h-4 w-4" />Logout</button>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--line)] bg-[var(--bg)] px-4 sm:px-8 pb-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
          <button className="lg:hidden" onClick={() => setMenu(true)}><Menu className="h-6 w-6" /></button>
          <div className="text-sm text-[var(--mut)] hidden sm:block">MaheHub / {mode === 'vpn' ? 'VPN / ' : 'DNS / '}<span className="font-bold text-[var(--ink)] capitalize">{tab}</span></div>
          <div className="ml-auto flex items-center gap-2">
            <div className={`${ghost} !py-1.5 cursor-default`}><Wallet className="h-4 w-4 text-indigo-500" />{credits} {mode === 'vpn' ? 'VPN ' : ''}credits</div>
            <button onClick={() => setDark(!dark)} className={`${ghost} !p-2.5`} title="Theme">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
            <div className="relative">
              <button onClick={() => setAcctMenu(!acctMenu)} aria-label="Account" className="h-9 w-9 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-white grid place-items-center text-sm font-black">{(prof?.name || user?.email || '?').charAt(0).toUpperCase()}</button>
              {acctMenu && (<>
                <div className="fixed inset-0 z-30" onClick={() => setAcctMenu(false)} />
                <div className="absolute right-0 top-11 z-40 w-60 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-2 shadow-2xl">
                  <div className="px-3 py-2"><div className="truncate text-sm font-black">{prof?.name || 'Account'}</div><div className="truncate text-xs text-[var(--mut)]">{user?.email}</div><div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-indigo-500">{isAdmin ? 'Admin' : 'Reseller'}</div></div>
                  <button onClick={() => { setAcctMenu(false); onStorefront(); }} className={`${btn} w-full justify-start`}><Home className="h-4 w-4" />Storefront</button>
                  <button onClick={async () => { setAcctMenu(false); await supabase.auth.signOut(); onLogout(); }} className={`${btn} w-full justify-start text-rose-500 hover:bg-rose-500/10`}><LogOut className="h-4 w-4" />Logout</button>
                </div>
              </>)}
            </div>
          </div>
        </header>

        <div className="p-4 sm:p-8 max-w-6xl mx-auto">
          {tab === 'dashboard' && (<>
            {isAdmin && <B2BAdminCard cls={{ card, primary, ghost }} />}
            {isAdmin && <TrialResetCard cls={{ card, primary, ghost }} />}
            {isAdmin && <B2BKeysCard cls={{ card, primary, ghost }} />}
            {isAdmin && pendTrials.length > 0 && (
              <div className={`${card} p-4 mb-5 border-amber-500/40`}>
                <div className="mb-2 text-sm font-black text-amber-500">Pending free trials ({pendTrials.length})</div>
                <div className="space-y-2">{pendTrials.map((t: any) => (
                  <div key={t.username} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--soft)] px-3 py-2.5">
                    <div className="min-w-0 basis-full"><div className="break-words text-sm font-black">{t.name || 'Customer'}</div><div className="break-all text-xs font-bold">{t.username}</div><div className="text-xs text-[var(--mut)]">ID {t.code}{t.created_at ? ` · ${new Date(t.created_at).toLocaleString()}` : ''}{t.ip ? ` · IP ${t.ip}` : ''}</div></div>
                    <a href={`https://wa.me/${String(t.username).replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className={`${ghost} !px-3 !py-1.5 text-xs`}><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
                    <button type="button" disabled={!!trialBusyId} onClick={() => trialDecide(t, 'approve')} className={`${primary} !px-3 !py-1.5 text-xs`}>Approve</button>
                    <button type="button" disabled={!!trialBusyId} onClick={() => trialDecide(t, 'reject')} className={`${ghost} !px-3 !py-1.5 text-xs !text-rose-500`}>Reject</button>
                  </div>))}</div>
              </div>
            )}
            <div className={`${card} p-4 mb-5`}>
              <div className="relative"><Search className="absolute left-3.5 top-3.5 h-5 w-5 text-[var(--mut)]" /><input value={dq} onChange={(e) => setDq(e.target.value)} inputMode="search" placeholder="Find customer: phone number or 6-digit ID" className={`${inp} !pl-11 !py-3 text-base`} />{dq && <button type="button" onClick={() => setDq('')} className="absolute right-3 top-3.5"><X className="h-5 w-5 text-[var(--mut)]" /></button>}</div>
              {dq.trim().length >= 3 && (() => {
                const k = dq.trim().toLowerCase();
                const kd = k.replace(/\D/g, '');
                const hits = accounts.filter((a) => a.username.toLowerCase().includes(k) || (kd.length >= 3 && a.username.replace(/\D/g, '').includes(kd)) || (a.customerCode || '').toLowerCase() === k).slice(0, 6);
                if (!hits.length) return <div className="mt-3 text-sm text-[var(--mut)] text-center py-3">No customer found</div>;
                return <div className="mt-3 space-y-2">{hits.map((a) => (
                  <div key={a.username + a.service} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--soft)] px-3 py-3">
                    <div className="min-w-0 flex-1"><div className="font-black truncate">{a.username}{a.customerCode ? <span className="ml-2 text-xs font-bold text-[var(--mut)]">ID {a.customerCode}</span> : null}</div>
                      <div className="text-xs text-[var(--mut)]">{String(a.status)} · Expires {a.expiryDate}{isAdmin && a.ownerId ? ` · ${ownerNames[a.ownerId] || ''}` : ''}</div></div>
                    <button type="button" className={`${primary} !px-4 !py-2 text-sm`} onClick={() => { setMode(a.service === 'vpn' ? 'vpn' : 'dns'); setRenewFor(a); }}><RefreshCw className="h-4 w-4" />Renew</button>
                  </div>))}</div>;
              })()}
              <div className="mt-4 border-t border-[var(--line)] pt-4">
                <div className="mb-2 text-xs font-bold text-[var(--mut)]">Whose customer is this? Paste a customer ID, phone, or the customer's DNS link</div>
                <div className="flex gap-2">
                  <input value={lk} onChange={(e) => setLk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') lookupAccount(); }} placeholder="Customer ID, phone, or DNS link" className={`${inp} !py-3`} />
                  <button type="button" disabled={lkBusy} onClick={lookupAccount} className={`${primary} !px-4 !py-2 text-sm`}>{lkBusy ? '...' : 'Check'}</button>
                </div>
                {lkRes && (lkRes.found === false
                  ? <div className="mt-3 text-sm text-[var(--mut)] text-center py-2">No customer found for this link or ID.</div>
                  : <div className="mt-3 space-y-2 rounded-xl border border-[var(--line)] bg-[var(--soft)] p-3 text-sm">
                      <div className="font-black">{lkRes.username}{lkRes.customer_code ? <span className="ml-2 text-xs font-bold text-[var(--mut)]">ID {lkRes.customer_code}</span> : null}</div>
                      <div className="text-xs text-[var(--mut)]">{String(lkRes.service).toUpperCase()} · {String(lkRes.status)} · Expires {lkRes.expiry}</div>
                      <div className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-0.5 text-xs">
                        <span className="text-[var(--mut)]">Seller</span><b>{lkRes.owner_id ? (ownerNames[lkRes.owner_id] || 'Admin') : '—'}</b>
                        <span className="text-[var(--mut)]">Approved by</span><b>{lkRes.approved_by_name ? `${lkRes.approved_by_name}${lkRes.approved_at ? ' · ' + new Date(lkRes.approved_at).toLocaleString() : ''}` : (lkRes.plan && /instant/i.test(String(lkRes.plan)) ? 'Nobody (instant trial from the app/website)' : '—')}</b>
                        <span className="text-[var(--mut)]">Plan</span><b>{lkRes.plan || '—'}</b>
                      </div>
                      <div className="text-xs">Linked IP: <b>{lkRes.bound_ip || 'none'}</b> · Allowed phones: <b>{lkRes.max_devices}</b></div>
                      {isAdmin && String(lkRes.service) === 'dns' && <div className="grid grid-cols-2 gap-2"><button className={ghost} onClick={() => dnsAction('clear', lkRes.username)}>Clear app / device lock</button><button className={ghost} onClick={() => dnsAction('unblock', lkRes.username)}>Unblock</button></div>}
                      {(lkRes.devices || []).length > 0 && <div className="text-xs"><div className="font-bold">Phones</div>{(lkRes.devices || []).map((d: any, i: number) => (<div key={i} className="mt-1 rounded-lg bg-[var(--card)] px-2.5 py-2"><div className="font-bold">{phoneLabel(d.ua)}</div><div className="text-[var(--mut)]">Country: <b className="text-[var(--ink)]">{d.country || 'Unknown'}</b> · IP: <b className="text-[var(--ink)]">{d.ip || '—'}</b></div><div className="text-[var(--mut)]">Last seen {d.last_seen ? new Date(d.last_seen).toLocaleString() : '—'}</div></div>))}</div>}
                      {(lkRes.log || []).length > 0 && <div className="text-xs"><div className="font-bold">Recent activity</div>{(lkRes.log || []).map((l: any, i: number) => (<div key={i} className="text-[var(--mut)] break-words">{l.at ? new Date(l.at).toLocaleString() : ''} · {({ trial: 'Trial request', activate: 'Opened on phone' } as Record<string, string>)[l.event] || l.event} · {l.ip || ''}{l.country ? ` · ${l.country}` : ''}</div>))}</div>}
                    </div>)}
              </div>
            </div>
            {annList.length > 0 && (<div className="mb-5 space-y-3">{annList.map((n) => (<NoticeCard key={n.id} kind={n.kind} title={n.title} body={n.body} />))}</div>)}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 p-7 sm:p-9 text-white shadow-xl shadow-indigo-500/25">
              <svg className="absolute right-0 bottom-0 h-full opacity-25" viewBox="0 0 400 200" preserveAspectRatio="xMaxYMax slice"><path d="M0 200 L90 70 L150 140 L240 30 L340 150 L400 90 V200Z" fill="#fff" /><circle cx="330" cy="40" r="22" fill="#fff" /></svg>
              <div className="relative max-w-lg"><div className="text-xs font-bold uppercase tracking-widest opacity-80">Welcome back</div>
                <h1 className="text-2xl sm:text-3xl font-black mt-1">Welcome {prof?.name || user?.email?.split('@')[0] || ''}</h1>
                <p className="mt-1 text-sm opacity-90">All systems are running smoothly. Here&apos;s what&apos;s happening with your panel today.</p>
                <div className="mt-5 flex flex-wrap gap-2"><button onClick={() => { setTab('users'); setAddTab('id'); setModal(true); }} className={`${btn} bg-white text-indigo-600 hover:bg-indigo-50`}><UserPlus className="h-4 w-4" />Add User</button>
                  <button onClick={() => setTab('credit')} className={`${btn} bg-white/20 text-white hover:bg-white/30`}><PlusCircle className="h-4 w-4" />Add Credit</button></div></div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
              <Stat icon={Users} label={mode === 'vpn' ? 'VPN Accounts' : 'Total Accounts'} value={modeAccounts.length} tone="bg-indigo-500" />
              <Stat icon={Check} label="Active" value={active} tone="bg-emerald-500" />
              <Stat icon={Network} label="Total Resellers" value={resellers.length} tone="bg-violet-500" />
              <Stat icon={Wallet} label={mode === 'vpn' ? 'VPN credits' : 'Credits'} value={credits} tone="bg-amber-500" />
            </div>
            {mode === 'vpn' && (() => {
              const used = modeAccounts.reduce((sum, a) => sum + a.usedMb, 0) / 1024;
              const lim = modeAccounts.filter((a) => a.bandwidthType === 'Limited' && a.bandwidthGb > 0);
              const near = lim.filter((a) => a.status === 'active' && a.usedMb / 1024 >= a.bandwidthGb * 0.8).length;
              return (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                  <Stat icon={Activity} label="Bandwidth used (GB)" value={used.toFixed(1)} tone="bg-sky-500" />
                  <Stat icon={Network} label="Limited accounts" value={lim.length} tone="bg-violet-500" />
                  <Stat icon={Check} label="Unlimited accounts" value={modeAccounts.length - lim.length} tone="bg-emerald-500" />
                  <Stat icon={Ban} label="Near limit (80%+)" value={near} tone="bg-rose-500" />
                </div>);
            })()}
            {isAdmin && stats && (<>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <Stat icon={Wallet} label="Total Sales (৳)" value={Number(stats.total_sales_bdt).toLocaleString()} tone="bg-emerald-500" />
                <Stat icon={Wallet} label="This Month (৳)" value={Number(stats.month_sales_bdt).toLocaleString()} tone="bg-indigo-500" />
                <Stat icon={Activity} label="Expiring in 7 days" value={stats.expiring_7d} tone="bg-amber-500" />
                <Stat icon={Download} label="Pending Top-ups" value={stats.pending_topups} tone="bg-rose-500" />
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <Stat icon={Users} label="Customers" value={stats.customers} tone="bg-violet-500" />
                <Stat icon={Check} label="Active Customers" value={stats.active_customers} tone="bg-emerald-500" />
                <Stat icon={Ban} label="Expired" value={stats.expired_customers} tone="bg-slate-500" />
                <Stat icon={Wallet} label="Credits Sold" value={stats.total_credits_sold} tone="bg-amber-500" />
              </div>
              <div className={`${card} p-5 mt-6`}>
                <div className="font-black mb-3">Sales by month (last 6 months)</div>
                {(() => { const mx = Math.max(1, ...stats.monthly.map((m: any) => Number(m.sales_bdt))); return (
                  <div className="flex items-end gap-3 h-36">{stats.monthly.map((m: any) => (
                    <div key={m.month} className="flex-1 flex flex-col items-center justify-end h-full">
                      <div className="text-[10px] text-[var(--mut)] mb-1">{Number(m.sales_bdt) ? Number(m.sales_bdt).toLocaleString() : ''}</div>
                      <div className="w-full rounded-t-lg bg-gradient-to-t from-indigo-500 to-violet-400" style={{ height: `${Math.max(3, (Number(m.sales_bdt) / mx) * 100)}%` }} />
                      <div className="text-[10px] mt-1 text-[var(--mut)]">{m.month}</div>
                    </div>))}</div>); })()}
              </div>
              <div className={`${card} mt-6 overflow-x-auto`}>
                <div className="px-5 pt-4 font-black">Sales by reseller</div>
                <table className="w-full min-w-[560px] text-sm mt-2"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--mut)] bg-[var(--soft)]">{['Reseller', 'Own sales ৳', 'Team sales ৳', 'Customers'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
                  <tbody>{stats.per_reseller.map((r: any) => <tr key={r.id} className="border-t border-[var(--line)]"><td className="px-4 py-3 font-bold">{r.name}</td><td className="px-4 py-3">{Number(r.own_sales_bdt).toLocaleString()}</td><td className="px-4 py-3">{Number(r.team_sales_bdt).toLocaleString()}</td><td className="px-4 py-3">{r.active_customers}/{r.customers}</td></tr>)}
                    {stats.per_reseller.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-[var(--mut)]">No resellers yet</td></tr>}</tbody></table>
              </div>
            </>)}
            <div className="mt-8"><Reminders /><Head t="Recent Users" s="Latest subscribers"><button onClick={() => setTab('users')} className={ghost}>View all</button></Head><UsersTable rows={modeAccounts.slice(0, 5)} compact /></div>
            {isAdmin && <div className={`${card} p-5 mt-6 space-y-3`}>
              <div className="flex items-center gap-2"><Server className="h-5 w-5 text-indigo-500" /><b className="text-sm">Servers (Failover Pool)</b></div>
              {servers.length === 0 && <div className="text-sm text-[var(--mut)]">No servers added yet.</div>}
              {servers.map((sv) => <div key={sv.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
                <span><b>{sv.name}</b> · {sv.host} · {sv.tier}{sv.region ? ' · ' + sv.region : ''} <span className={`text-xs font-bold ${sv.active ? 'text-emerald-500' : 'text-amber-500'}`}>{sv.active ? 'active' : 'off'}</span></span>
                <span className="flex gap-1.5"><button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => toggleServer(sv)}>{sv.active ? 'Disable' : 'Enable'}</button><button type="button" className={`${ghost} !p-2 text-rose-500`} onClick={() => removeServer(sv.id)}><Trash2 className="h-4 w-4" /></button></span></div>)}
              <div className="grid grid-cols-2 gap-2">
                <input className={inp} placeholder="Name (Server 1)" value={svForm.name} onChange={(e) => setSvForm({ ...svForm, name: e.target.value })} />
                <input className={inp} placeholder="Host / IP" value={svForm.host} onChange={(e) => setSvForm({ ...svForm, host: e.target.value })} />
                <select className={inp} value={svForm.tier} onChange={(e) => setSvForm({ ...svForm, tier: e.target.value })}><option>Normal</option><option>VIP</option></select>
                <input className={inp} placeholder="Region (optional)" value={svForm.region} onChange={(e) => setSvForm({ ...svForm, region: e.target.value })} />
              </div>
              <button type="button" className={`${primary} w-full`} onClick={addServer}>Add server</button>
            </div>}
            {isAdmin && (() => {
              const st = srvStatus; const online = !!st?.online;
              const cmdName: Record<string, string> = { restart_dns: 'Restart DNS', reload_dns: 'Reload DNS', check_status: 'Check status' };
              const up = st?.uptime_s ? (st.uptime_s > 86400 ? `${Math.floor(st.uptime_s / 86400)} d` : `${Math.floor(st.uptime_s / 3600)} h`) : '-';
              return (<div className={`${card} p-5 mt-6 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-indigo-500" /><b className="text-sm">Server Quick Actions &amp; Health</b></div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${online ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-500'}`}>{online ? 'Server online' : 'No report yet'}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-[var(--soft)] px-3 py-2"><div className="text-[var(--mut)]">DNS service</div><b>{st?.dns_running == null ? '-' : st.dns_running ? 'Running' : 'Stopped'}</b></div>
                  <div className="rounded-xl bg-[var(--soft)] px-3 py-2"><div className="text-[var(--mut)]">Load</div><b>{st?.load_avg ?? '-'}</b></div>
                  <div className="rounded-xl bg-[var(--soft)] px-3 py-2"><div className="text-[var(--mut)]">Disk used</div><b>{st?.disk_used_pct != null ? st.disk_used_pct + '%' : '-'}</b></div>
                  <div className="rounded-xl bg-[var(--soft)] px-3 py-2"><div className="text-[var(--mut)]">Uptime</div><b>{up}</b></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button type="button" disabled={!!srvBusy} className={`${primary} disabled:opacity-60`} onClick={() => runServerAction('restart_dns')}><RefreshCw className="h-4 w-4" />{srvBusy === 'restart_dns' ? 'Waiting…' : 'Restart DNS'}</button>
                  <button type="button" disabled={!!srvBusy} className={`${ghost} disabled:opacity-60`} onClick={() => runServerAction('reload_dns')}>{srvBusy === 'reload_dns' ? 'Waiting…' : 'Reload DNS'}</button>
                  <button type="button" disabled={!!srvBusy} className={`${ghost} disabled:opacity-60`} onClick={() => runServerAction('check_status')}>{srvBusy === 'check_status' ? 'Waiting…' : 'Check status'}</button>
                </div>
                <div className="text-[11px] text-[var(--mut)]">Unblock IP and Reset Device Lock are in <b>Users</b> (per customer). Commands run within about a minute.</div>
                {(st?.commands || []).slice(0, 4).map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-xs">
                    <span><b>{cmdName[c.command] || c.command}</b> · {new Date(c.requested_at).toLocaleTimeString()}{c.result ? <span className="text-[var(--mut)]"> · {String(c.result).slice(0, 60)}</span> : null}</span>
                    <span className={`rounded-full px-2 py-0.5 font-bold ${c.status === 'done' ? 'bg-emerald-500/15 text-emerald-600' : c.status === 'failed' ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-600'}`}>{c.status}</span>
                  </div>))}
              </div>);
            })()}
            {isAdmin && (<div className={`${card} p-5 mt-6 space-y-3`}>
              <div className="flex items-center gap-2"><Server className="h-5 w-5 text-indigo-500" /><b className="text-sm">DNS Servers</b></div>
              <div className="text-[11px] text-[var(--mut)]">New customers get the server for their country automatically (by phone code). Add a server here, install the agent on it, then press Go live.</div>
              {dnsServers.map((sv: any) => (
                <div key={sv.id} className="rounded-xl bg-[var(--soft)] px-3.5 py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span><b>{sv.name}</b>{sv.is_primary ? ' · main' : ''} · {sv.country} · <span className="font-mono text-xs">{sv.ip}</span></span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${sv.status === 'live' ? 'bg-emerald-500/15 text-emerald-600' : sv.status === 'off' ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-600'}`}>{sv.status}</span>
                  </div>
                  <div className="text-[11px] text-[var(--mut)]">{dnsLoad[sv.id] ?? 0} / {sv.capacity} customers · +{(sv.dial_codes || []).join(', +')}{sv.hostname ? ' · ' + sv.hostname : ''} · {sv.last_report_at ? 'last report ' + new Date(sv.last_report_at).toLocaleString() : 'no report yet'}{!sv.is_primary ? ' · setup: ' + ({ queued: 'waiting for the installer', installing: 'installing…', installed: 'installed', failed: 'FAILED' } as Record<string, string>)[sv.install_state] + (sv.install_state === 'failed' && sv.install_note ? ' (' + sv.install_note + ')' : '') : ''}</div>
                  {!sv.is_primary && (<div className="flex flex-wrap gap-1.5">
                    {sv.install_state === 'failed' && <button type="button" className={`${primary} !py-1.5 text-xs`} onClick={() => retryDnsInstall(sv)}>Retry install</button>}
                    {sv.status !== 'live' && <button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => setDnsStatus(sv, 'live')}>Go live</button>}
                    {sv.status === 'live' && <button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => setDnsStatus(sv, 'off')}>Turn off</button>}
                    <button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => copyDnsToken(sv)}>Copy agent token</button>
                    <button type="button" className={`${ghost} !py-1.5 text-xs text-rose-500`} onClick={() => deleteDnsServer(sv)}>Delete</button>
                  </div>)}
                </div>))}
              <div className="grid grid-cols-2 gap-2">
                <input className={inp} placeholder="Name (Saudi 1)" value={dsForm.name} onChange={(e) => setDsForm({ ...dsForm, name: e.target.value })} />
                <input className={inp} placeholder="Server IPv4" value={dsForm.ip} onChange={(e) => setDsForm({ ...dsForm, ip: e.target.value })} />
                <select className={inp} value={dsForm.country} onChange={(e) => setDsForm({ ...dsForm, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.n} +{c.cc}</option>)}</select>
                <input className={inp} type="number" min={1} placeholder="Capacity" value={dsForm.capacity} onChange={(e) => setDsForm({ ...dsForm, capacity: Number(e.target.value) })} />
                <input className={`${inp} col-span-2`} placeholder="Hostname (optional, e.g. dns2.mahehub.com)" value={dsForm.hostname} onChange={(e) => setDsForm({ ...dsForm, hostname: e.target.value })} />
              </div>
              <button type="button" disabled={dsBusy} className={`${primary} w-full disabled:opacity-60`} onClick={addDnsServer}>{dsBusy ? 'Adding…' : 'Add DNS server'}</button>
            </div>)}
          </>)}

          {tab === 'users' && (<>
            <Head t={mode === 'vpn' ? 'VPN Users' : 'Users'} s={mode === 'vpn' ? 'WireGuard accounts with bandwidth' : 'Customers by phone number'}><div className="flex gap-2"><button onClick={() => { setAddTab('id'); setModal(true); }} className={primary}><UserPlus className="h-4 w-4" />Add User</button></div></Head>
            <div className="relative mb-4"><Search className="absolute left-3.5 top-3 h-4 w-4 text-[var(--mut)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={mode === 'vpn' ? 'Search username…' : (isAdmin ? 'Search phone, customer ID or reseller…' : 'Search phone or customer ID…')} className={`${inp} pl-10`} /></div>
            <div className="flex gap-2 mb-4 overflow-x-auto">{(['all', 'active', 'expired', 'suspended'] as const).map((f) => { const n = f === 'all' ? modeAccounts.length : modeAccounts.filter((a) => a.status === f).length; return <button key={f} type="button" onClick={() => setSf(f)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-black capitalize border ${sf === f ? 'bg-[var(--accent,#2563eb)] text-white border-transparent' : 'border-[var(--line,#ffffff22)] text-[var(--mut)]'}`}>{f} ({n})</button>; })}</div>
            <Reminders />
            <UsersTable rows={list} />
            <div className={`${card} p-5 mt-6 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Trash2 className="h-5 w-5 text-rose-500" /><b className="text-sm">Old inactive accounts</b></div>
                <select className={`${inp} !w-auto`} value={inactiveMonths} onChange={(e) => setInactiveMonths(Number(e.target.value))}>
                  {[3, 4, 5, 6, 9, 12].map((m) => <option key={m} value={m}>Expired {m}+ months</option>)}
                </select>
              </div>
              {inactive.length === 0 ? <div className="text-sm text-[var(--mut)]">No accounts have been expired for {inactiveMonths}+ months.</div> : (<>
                <div className="text-xs text-[var(--mut)]">{inactive.length} account(s) were not renewed. Deleting also frees the server (certificate is revoked).</div>
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {inactive.map((r: any) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] py-2 text-sm">
                      <span><b>{r.username}</b><span className="text-xs text-[var(--mut)]"> · expired {r.expiry_date}{isAdmin && r.owner_name ? ' · ' + r.owner_name : ''} · {r.months_inactive} mo</span></span>
                      <button type="button" disabled={cleaning} className={`${ghost} !p-2 text-rose-500`} onClick={() => deleteInactive([r])}><Trash2 className="h-4 w-4" /></button>
                    </div>))}
                </div>
                <button type="button" disabled={cleaning} className={`${primary} w-full disabled:opacity-60`} onClick={() => deleteInactive(inactive)}>{cleaning ? 'Deleting…' : `Delete all ${inactive.length}`}</button>
              </>)}
            </div>
          </>)}

          {tab === 'resellers' && (<>
            <Head t={isAdmin ? 'Resellers' : 'My Team'} s={isAdmin ? 'All reseller accounts, who invited them and their team sales' : 'Resellers who joined through your referral link'}><button className={primary} onClick={() => { setRsDone(null); setRsErr(''); setRsModal(true); }}><UserPlus className="h-4 w-4" />Add Reseller</button></Head>
            {isAdmin ? (
              <div className={`${card} overflow-x-auto`}><table className="w-full min-w-[900px] text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--mut)] bg-[var(--soft)]">{['Name', 'WhatsApp', 'Credits', 'Invited by', 'Team', 'Team sales ৳', 'Joined', 'Status', ''].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
                <tbody>{[...(prof ? [{ ...prof, name: (prof.name || 'Me') + ' (you)', _me: true }] : []), ...((stats?.per_reseller || resellers) as any[])].map((r: any) => <tr key={r.id} className="border-t border-[var(--line)]"><td className="px-4 py-3 font-bold">{r.name}</td><td className="px-4 py-3">{r.whatsapp || '-'}</td><td className="px-4 py-3">{r.credits ?? 0}</td><td className="px-4 py-3">{r._me ? '-' : (r.upline_name || 'Admin')}</td><td className="px-4 py-3">{r._me ? '-' : `${r.direct_count ?? 0} direct · ${r.team_count ?? 0} total`}</td><td className="px-4 py-3">{r._me ? '-' : Number(r.team_sales_bdt ?? 0).toLocaleString()}</td><td className="px-4 py-3">{new Date(r.created_at).toLocaleDateString()}</td><td className="px-4 py-3">{(() => { const st = r._me ? 'active' : (resellers.find((x: any) => x.id === r.id)?.status || 'active'); return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${st === 'active' ? 'bg-emerald-500/15 text-emerald-500' : st === 'suspended' ? 'bg-amber-500/15 text-amber-500' : 'bg-rose-500/15 text-rose-500'}`}>{st}</span>; })()}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><button onClick={() => { setCreditTo(r.id); setTopup(0); setTab('credit'); }} className={`${ghost} !px-3 !py-1.5 text-xs`}>Add credit</button>{!r._me && (() => { const st = resellers.find((x: any) => x.id === r.id)?.status || 'active'; const b = `${ghost} !px-3 !py-1.5 text-xs disabled:opacity-50`; return <>{st === 'active' ? <button disabled={!!rsBusy} onClick={() => resellerAction(r, 'suspend')} className={b}>Suspend</button> : <button disabled={!!rsBusy} onClick={() => resellerAction(r, 'activate')} className={b}>Activate</button>}<button disabled={!!rsBusy} onClick={() => resetResellerPassword(r)} className={b}>Reset password</button>{st !== 'banned' && <button disabled={!!rsBusy} onClick={() => resellerAction(r, 'ban')} className={`${b} !text-rose-500`}>Ban</button>}<button disabled={!!rsBusy} onClick={() => resellerAction(r, 'delete')} className={`${b} !text-rose-500`}><Trash2 className="h-3.5 w-3.5" /></button></>; })()}</div></td></tr>)}
                  {resellers.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[var(--mut)]">No resellers</td></tr>}</tbody></table></div>
            ) : (<>
              {refInfo?.code && <div className={`${card} p-4 mb-4 flex flex-wrap items-center gap-3 text-sm`}><Link2 className="h-4 w-4 text-indigo-500" /><span className="text-[var(--mut)]">Your invite link:</span><b className="break-all">{typeof window !== 'undefined' ? siteOrigin() : ''}/?ref={refInfo.share_code || refInfo.code}</b><button className={`${ghost} !py-1.5 ml-auto`} onClick={() => flash('ref2', `${siteOrigin()}/?ref=${refInfo.share_code || refInfo.code}`)}>{copied === 'ref2' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button></div>}
              <div className={`${card} overflow-x-auto`}><table className="w-full min-w-[560px] text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-[var(--mut)] bg-[var(--soft)]">{['Name', 'WhatsApp', 'Level', 'Credits bought', 'Customers', 'Joined'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
                <tbody>{team.map((r: any) => <tr key={r.id} className="border-t border-[var(--line)]"><td className="px-4 py-3 font-bold">{r.name}</td><td className="px-4 py-3">{r.whatsapp || '-'}</td><td className="px-4 py-3">{r.level === 1 ? 'Direct' : `Level ${r.level}`}</td><td className="px-4 py-3">{r.credits_bought}</td><td className="px-4 py-3">{r.customers}</td><td className="px-4 py-3">{new Date(r.joined).toLocaleDateString()}</td></tr>)}
                  {team.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-[var(--mut)]">No one has joined through your link yet</td></tr>}</tbody></table></div>
            </>)}
          </>)}

          {tab === 'credit' && (<>
            <div className="mb-4 flex gap-2">{(['dns', 'vpn'] as const).map((k) => (<button key={k} type="button" onClick={() => setCk(k)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-black ${ck === k ? 'border-indigo-500 bg-indigo-500/10' : 'border-[var(--line)] text-[var(--mut)]'}`}>{k === 'dns' ? 'DNS credits' : 'VPN credits'} · ৳{k === 'vpn' ? pay.vpn : pay.price}</button>))}</div>
            <Head t="Add Credit" s={isAdmin ? 'Add credit to a reseller balance' : 'Buy credits and send the TrxID'} />
            {!isAdmin ? (<div className="space-y-4">
              <div className={`${card} p-6 text-sm space-y-4`}>
                <div>Your DNS credits: <b>{dnsCredits}</b> · Your VPN credits: <b>{vpnCredits}</b> (1 credit = 1 month)</div>
                {topStep === 'amount' && <>
                  <div className="font-black text-base">Choose amount</div>
                  <div className="grid grid-cols-3 gap-2">{[10, 20, 30, 50, 100].map((v) => (
                    <button key={v} type="button" onClick={() => setReqCredits(v)} className={`rounded-xl border px-2 py-2 text-center ${reqCredits === v ? 'border-indigo-500 bg-indigo-500/10' : 'border-[var(--line)]'}`}><div className="font-black">{v}</div><div className="text-[10px] text-[var(--mut)]">credits · ৳{v * unit}</div></button>))}</div>
                  <input type="number" inputMode="numeric" min={10} value={reqCredits || ''} onChange={(e) => setReqCredits(Number(e.target.value))} className={inp} placeholder="Or type credits (minimum 10)" />
                  <div className="flex gap-2"><input value={cpIn} onChange={(e) => { setCpIn(e.target.value); setCpApplied(null); }} placeholder="Coupon code (optional)" className={inp} /><button type="button" className={ghost} onClick={checkCoupon}>Apply</button></div>
                  {cpApplied && <div className="text-xs font-bold text-emerald-500">Coupon {cpApplied.code}: {cpApplied.pct}% off applied</div>}
                  <div className="flex items-center justify-between rounded-xl bg-[var(--soft)] px-4 py-3"><span className="text-[var(--mut)]">Total price</span><b className="text-lg">৳{Math.round(Math.max(0, Math.floor(reqCredits || 0)) * unit * (100 - (cpApplied?.pct || 0)) / 100)}</b></div>
                  <button type="button" disabled={!reqCredits || reqCredits < 10 || topBusy} className={`${primary} w-full disabled:opacity-50`} onClick={payOnline}><Wallet className="h-4 w-4" />{topBusy ? 'Please wait…' : 'Pay online (bKash / Nagad / Card)'}</button>
                  <button type="button" disabled={!reqCredits || reqCredits < 10} className={`${ghost} w-full disabled:opacity-50`} onClick={() => setTopStep('method')}>Pay manually (send money + TrxID)</button>
                  <div className="text-center text-[11px] text-[var(--mut)]">Online payment adds the credits automatically within a minute. Coupons work with manual payment.</div>
                </>}
                {topStep === 'method' && <>
                  <div className="text-center"><div className="font-black text-base">Choose payment method</div><div className="mt-1 inline-block rounded-full bg-indigo-500/10 px-4 py-1 font-black text-indigo-500">{Math.floor(reqCredits)} credits · ৳{Math.round(Math.floor(reqCredits || 0) * pay.price * (100 - (cpApplied?.pct || 0)) / 100)}</div></div>
                  {payAccounts.filter((x) => x.active).length === 0 && <div className="text-center text-[var(--mut)]">No payment method yet. Ask the admin.</div>}
                  <div className="grid grid-cols-2 gap-3">{payAccounts.filter((x) => x.active).map((x) => (
                    <button key={x.id} type="button" onClick={() => setPayPick(x.id)} className={`relative rounded-2xl border-2 px-3 py-5 text-center ${payPick === x.id ? 'border-indigo-500 bg-indigo-500/10' : 'border-[var(--line)]'}`}>
                      <span className="absolute right-2 top-2 rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-white">ONLINE</span>
                      <div className="text-lg font-black">{x.method}</div><div className="text-xs text-[var(--mut)]">{x.kind}</div></button>))}</div>
                  <button type="button" disabled={!payPick || !payAccounts.some((x) => x.id === payPick && x.active)} className={`${primary} w-full disabled:opacity-50`} onClick={() => setTopStep('pay')}>{(() => { const a = payAccounts.find((x) => x.id === payPick); return a ? `Recharge with ${a.method} (${a.kind})` : 'Select a method'; })()}</button>
                  <button type="button" className={`${ghost} w-full`} onClick={() => setTopStep('amount')}>Cancel</button>
                </>}
                {topStep === 'pay' && (() => {
                  const a = payAccounts.find((x) => x.id === payPick);
                  const total = Math.round(Math.floor(reqCredits || 0) * unit * (100 - (cpApplied?.pct || 0)) / 100);
                  return <>
                    <div className="text-center font-black text-base">{a?.method} · {a?.kind}</div>
                    <div className="space-y-2 rounded-xl bg-[var(--soft)] px-4 py-3 text-xs">
                      <div><b>1.</b> Open the {a?.method} app{a?.method?.toLowerCase().includes('bkash') ? ' or dial *247#' : ''} and choose Send Money / Payment.</div>
                      <div><b>2.</b> Send exactly <b>৳{total}</b> to this number:</div>
                      <div className="flex items-center gap-2 rounded-lg bg-[var(--card)] px-3 py-2"><b className="flex-1 text-center text-base break-all">{a?.number}</b><button type="button" className={`${ghost} !p-2`} onClick={() => a && flash('paynum', a.number)}>{copied === 'paynum' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button></div>
                      <div><b>3.</b> Then enter your number, the TrxID and upload the payment screenshot.</div>
                    </div>
                    <div><label className="text-xs font-bold text-[var(--mut)]">Amount (৳)</label><input readOnly value={total} className={`${inp} mt-1 opacity-70`} /></div>
                    <div><label className="text-xs font-bold text-[var(--mut)]">Your {a?.method} number</label><input inputMode="tel" value={senderNo} onChange={(e) => setSenderNo(e.target.value)} className={`${inp} mt-1`} placeholder="01XXXXXXXXX" /></div>
                    <div><label className="text-xs font-bold text-[var(--mut)]">TrxID</label><input value={trx} onChange={(e) => setTrx(e.target.value)} className={`${inp} mt-1`} placeholder="Example: TX1234567" /></div>
                    <div><label className="text-xs font-bold text-[var(--mut)]">Your email</label><input readOnly value={user?.email || ''} className={`${inp} mt-1 opacity-70`} /></div>
                    <div><label className="text-xs font-bold text-[var(--mut)]">Payment proof (screenshot)</label><input type="file" accept="image/*" onChange={(e) => setProofFile(e.target.files?.[0] || null)} className={`${inp} mt-1`} />{proofFile && <div className="mt-1 text-xs text-emerald-500">{proofFile.name}</div>}</div>
                    <button type="button" disabled={topBusy} className={`${primary} w-full disabled:opacity-50`} onClick={submitTopup}>{topBusy ? 'Please wait…' : 'VERIFY & SUBMIT'}</button>
                    <button type="button" disabled={topBusy} className={`${ghost} w-full`} onClick={() => setTopStep('method')}>CANCEL</button>
                    <div className="text-center text-[11px] text-[var(--mut)]">Minimum recharge: 10 credits. Fill all the details and upload a clear screenshot, otherwise the request may be rejected.</div>
                  </>;
                })()}
              </div>
              <div className={`${card} overflow-hidden`}>
                <div className="px-5 py-3 font-black text-sm">Transactions</div>
                {reqs.length === 0 ? <div className="px-5 pb-6 pt-2 text-center text-xs text-[var(--mut)]">No transactions yet</div> : <div className="divide-y divide-[var(--line)]">{reqs.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0"><div><b>{r.credits}</b> credits · ৳{Number(r.amount_bdt)}</div><div className="text-[11px] text-[var(--mut)] break-all">{r.method} · {r.trx_id} · {new Date(r.created_at).toLocaleString()}</div></div>
                    <span className={`shrink-0 text-xs font-bold ${r.status === 'approved' ? 'text-emerald-500' : r.status === 'rejected' ? 'text-rose-500' : 'text-amber-500'}`}>{r.status}</span>
                  </div>))}</div>}
              </div>
            </div>) : (<>
              <div className={`${card} p-5 mb-6 space-y-3`}>
                <div className="font-black">Payment accounts shown to resellers</div>
                {payAccounts.map((x) => <div key={x.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
                  <span><b>{x.method}</b> ({x.kind}) · {x.number} <span className={`text-xs font-bold ${x.active ? 'text-emerald-500' : 'text-amber-500'}`}>{x.active ? 'active' : 'hidden'}</span></span>
                  <span className="flex gap-1.5"><button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => setPaForm({ id: x.id, method: x.method, kind: x.kind, number: x.number })}>Edit</button><button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => togglePayAccount(x)}>{x.active ? 'Hide' : 'Show'}</button><button type="button" className={`${ghost} !p-2 text-rose-500`} onClick={() => removePayAccount(x.id)}><Trash2 className="h-4 w-4" /></button></span></div>)}
                <div className="grid grid-cols-2 gap-2">
                  <input className={inp} value={paForm.method} onChange={(e) => setPaForm({ ...paForm, method: e.target.value })} placeholder="Method (bKash / Nagad / Bank)" />
                  <select className={inp} value={paForm.kind} onChange={(e) => setPaForm({ ...paForm, kind: e.target.value })}>{['Personal', 'Merchant', 'Agent', 'Bank'].map((k) => <option key={k}>{k}</option>)}</select>
                </div>
                <input className={inp} value={paForm.number} onChange={(e) => setPaForm({ ...paForm, number: e.target.value })} placeholder="Account number" />
                <button type="button" className={`${primary} w-full`} onClick={savePayAccount}>{paForm.id ? 'Update account' : 'Add account'}</button>
                <div className="text-xs font-bold text-[var(--mut)] pt-2">Credit rate</div>
                <input className={inp} inputMode="numeric" value={payEdit.price} onChange={(e) => setPayEdit({ ...payEdit, price: e.target.value.replace(/\D/g, '') })} placeholder="Price per credit (BDT)" />
                <input className={inp} inputMode="numeric" value={payEdit.vpn} onChange={(e) => setPayEdit({ ...payEdit, vpn: e.target.value.replace(/\D/g, '') })} placeholder="VPN price per credit (BDT)" />
                <button type="button" className={`${primary} w-full`} onClick={savePay}>Save credit rate</button>
              </div>
              {reqs.some((r) => r.status === 'pending') && <div className={`${card} p-5 mb-6`}>
                <div className="font-black mb-3">Payment requests</div>
                {reqs.filter((r) => r.status === 'pending').map((r) => (
                  <div key={r.id} className="border-t border-[var(--line)] py-3 text-sm">
                    <div><b>{resellers.find((x: any) => x.id === r.owner_id)?.name || 'Reseller'}</b> · {r.credits} credits · ৳{Number(r.amount_bdt)}</div>
                    <div className="text-xs text-[var(--mut)] mb-2">{r.method} · TrxID <b>{r.trx_id}</b>{r.sender_number ? ` · from ${r.sender_number}` : ''}{r.discount_percent > 0 ? ` · coupon ${r.coupon_code} (-${r.discount_percent}%)` : ''} · {new Date(r.created_at).toLocaleString()}</div>
                    <div className="flex gap-2"><button type="button" className={`${primary} !py-1.5 text-xs`} onClick={() => resolveReq(r.id, true)}>Approve</button>{r.proof_path && <button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => viewProof(r.proof_path)}>View screenshot</button>}<button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => resolveReq(r.id, false)}>Reject</button></div>
                  </div>))}
              </div>}
              <select className={`${inp} mb-4`} value={creditTo} onChange={(e) => setCreditTo(e.target.value)}><option value="">Select reseller</option>{[...(prof ? [{ ...prof, name: (prof.name || 'Me') + ' (my account)' }] : []), ...resellers].map((r: any) => <option key={r.id} value={r.id}>{r.name} (DNS {r.credits ?? 0} · VPN {r.vpn_credits ?? 0})</option>)}</select>
              <label className="text-xs font-bold text-[var(--mut)]">Credits to add (1 credit = 1 month)</label>
              <input type="number" inputMode="numeric" min={1} placeholder="Type credits, e.g. 10" value={topup || ''} onChange={(e) => setTopup(Number(e.target.value))} className={`${inp} mb-3`} />
              <div className="flex flex-wrap gap-2 mb-4">{[10, 20, 50, 100].map((v) => (
                <button key={v} type="button" onClick={() => setTopup(v)} className={`${ghost} !px-3 !py-1.5 text-xs`}>{v}</button>))}</div>
              <div className="flex items-center justify-between rounded-xl bg-[var(--soft)] px-4 py-3 text-sm"><span className="text-[var(--mut)]">Payable (10 credits = ৳{unit * 10})</span><b className="text-lg">৳{Math.round((topup || 0) * unit)}</b></div>
              <button disabled={!creditTo || !topup} className={`${primary} mt-5 disabled:opacity-50`} onClick={addCredit}><Wallet className="h-4 w-4" />Add {topup || 0} Credits</button>
              <div className={`${card} p-5 mt-8 space-y-3`}>
                <div className="font-black">Coupon codes</div>
                <div className="text-xs text-[var(--mut)]">Gift = free credits when the reseller redeems it. Discount = percent off when the reseller buys credits.</div>
                <div className="grid grid-cols-2 gap-2">
                  <select className={inp} value={cpForm.kind} onChange={(e) => setCpForm({ ...cpForm, kind: e.target.value, value: e.target.value === 'credits' ? '10' : '5' })}><option value="credits">Gift credits</option><option value="discount">Discount %</option></select>
                  <input className={inp} inputMode="numeric" value={cpForm.value} onChange={(e) => setCpForm({ ...cpForm, value: e.target.value.replace(/\D/g, '') })} placeholder={cpForm.kind === 'credits' ? 'Credits' : 'Percent'} />
                  <input className={inp} inputMode="numeric" value={cpForm.uses} onChange={(e) => setCpForm({ ...cpForm, uses: e.target.value.replace(/\D/g, '') })} placeholder="Max uses" />
                  <input className={inp} inputMode="numeric" value={cpForm.days} onChange={(e) => setCpForm({ ...cpForm, days: e.target.value.replace(/\D/g, '') })} placeholder="Valid days (0 = no expiry)" />
                </div>
                <input className={inp} value={cpForm.code} onChange={(e) => setCpForm({ ...cpForm, code: e.target.value.toUpperCase() })} placeholder="Code (leave empty to auto-generate)" />
                <button type="button" className={`${primary} w-full`} onClick={saveCoupon}>Create coupon</button>
                {coupons.length === 0 && <div className="text-sm text-[var(--mut)]">No coupons yet.</div>}
                {coupons.map((c) => <div key={c.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
                  <div className="min-w-0"><div className="flex items-center gap-2"><b className="break-all">{c.code}</b><button type="button" className={`${ghost} !p-1.5`} onClick={() => flash('cp' + c.id, c.code)}>{copied === 'cp' + c.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}</button></div>
                    <div className="text-xs text-[var(--mut)]">{c.kind === 'credits' ? `${c.value} free credits` : `${c.value}% off`} · used {c.used_count}/{c.max_uses}{c.expires_at ? ` · until ${new Date(c.expires_at).toLocaleDateString('en-GB')}` : ''}</div></div>
                  <button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => toggleCoupon(c.id, !c.active)}>{c.active ? 'Disable' : 'Enable'}</button>
                </div>)}
              </div></>)}</>)}

          {tab === 'editor' && isAdmin && (<>
            <Head t="Website Editor" s="Change colours, pictures, videos, texts and sections of the public website" />
            <SiteEditor cls={{ inp, card, primary, ghost }} />
          </>)}
          {tab === 'activity' && (<><Head t="Activity" s="Recent panel activity" />
            <div className={`${card} divide-y divide-[var(--line)]`}>{log.map((l, i) => <div key={i} className="flex gap-4 px-5 py-3.5 text-sm"><span className="w-44 shrink-0 text-xs text-[var(--mut)]">{l.t}</span><span className="font-semibold">{l.m}</span></div>)}</div></>)}

          {tab === 'site' && isAdmin && (<>
            <Head t="Site & Notices" s="Control the website numbers, links and announcements from here" />
            <div className={`${card} p-5 mb-6 space-y-3`}>
              <div className="font-black">Website contact details</div>
              <div className="text-xs text-[var(--mut)]">Credit price is set in Add Credit (now ৳{pay.price} per credit). It also updates the website.</div>
              <label className="text-xs font-bold text-[var(--mut)]">WhatsApp Bangladesh (country code + number, digits only)</label>
              <input className={inp} inputMode="numeric" value={siteForm.support_whatsapp_bd} onChange={(e) => setSiteForm({ ...siteForm, support_whatsapp_bd: e.target.value })} placeholder="8801XXXXXXXXX" />
              <label className="text-xs font-bold text-[var(--mut)]">WhatsApp Malaysia</label>
              <input className={inp} inputMode="numeric" value={siteForm.support_whatsapp_my} onChange={(e) => setSiteForm({ ...siteForm, support_whatsapp_my: e.target.value })} placeholder="601XXXXXXXX" />
              <label className="text-xs font-bold text-[var(--mut)]">Support email</label>
              <input className={inp} type="email" value={siteForm.support_email} onChange={(e) => setSiteForm({ ...siteForm, support_email: e.target.value })} placeholder="name@example.com" />
              <label className="text-xs font-bold text-[var(--mut)]">Facebook link</label>
              <input className={inp} value={siteForm.facebook_url} onChange={(e) => setSiteForm({ ...siteForm, facebook_url: e.target.value })} placeholder="https://..." />
              <label className="text-xs font-bold text-[var(--mut)]">Telegram link</label>
              <input className={inp} value={siteForm.telegram_url} onChange={(e) => setSiteForm({ ...siteForm, telegram_url: e.target.value })} placeholder="https://t.me/..." />
              <button type="button" className={`${primary} w-full`} onClick={saveSite}>Save website details</button>
            </div>
            <div className={`${card} p-5 mb-6 space-y-3`}>
              <div className="font-black">Customer home page (rates and text)</div>
              <div className="text-xs text-[var(--mut)]">This is what customers see on the main website. Write prices exactly as you want them shown, for example ৳1,000.</div>
              <label className="text-xs font-bold text-[var(--mut)]">Headline</label>
              <input className={inp} value={siteForm.store_headline} onChange={(e) => setSiteForm({ ...siteForm, store_headline: e.target.value })} placeholder="Fast • Secure • Private Smart DNS" />
              <label className="text-xs font-bold text-[var(--mut)]">Short description</label>
              <textarea className={`${inp} min-h-[70px]`} value={siteForm.store_subline} onChange={(e) => setSiteForm({ ...siteForm, store_subline: e.target.value })} />
              <label className="text-xs font-bold text-[var(--mut)]">Rates (up to 8)</label>
              {planRows.map((r, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--line)] p-2.5">
                  <input className={inp} value={r.label} onChange={(e) => setPlanRows(planRows.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} placeholder="Name (3 Months)" />
                  <input className={inp} value={r.price} onChange={(e) => setPlanRows(planRows.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} placeholder="Price (৳2,500)" />
                  <input className={`${inp} col-span-2`} value={r.note} onChange={(e) => setPlanRows(planRows.map((x, j) => j === i ? { ...x, note: e.target.value } : x))} placeholder="Small note (optional)" />
                  <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={r.hot} onChange={(e) => setPlanRows(planRows.map((x, j) => j === i ? { ...x, hot: e.target.checked } : x))} />Most popular</label>
                  <button type="button" className={`${ghost} !py-1.5 text-xs text-rose-500`} onClick={() => setPlanRows(planRows.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              {planRows.length < 8 && <button type="button" className={`${ghost} w-full text-xs`} onClick={() => setPlanRows([...planRows, { label: '', price: '', note: '', hot: false }])}>+ Add a rate</button>}
              <label className="text-xs font-bold text-[var(--mut)]">Note under the rates (optional)</label>
              <input className={inp} value={siteForm.store_note} onChange={(e) => setSiteForm({ ...siteForm, store_note: e.target.value })} placeholder="e.g. Pay by bKash or Nagad, then send the screenshot on WhatsApp" />
              <button type="button" className={`${primary} w-full`} onClick={saveStore}>Save customer home page</button>
            </div>
            <div className={`${card} p-5 mb-6 space-y-3`}>
              <div className="font-black">Reseller home page (rates and text)</div>
              <div className="text-xs text-[var(--mut)]">This is what resellers see on the reseller page (before they log in). Leave the rates empty to show the standard reseller rates. Write prices exactly as you want them shown.</div>
              <label className="text-xs font-bold text-[var(--mut)]">Headline</label>
              <input className={inp} value={siteForm.reseller_headline} onChange={(e) => setSiteForm({ ...siteForm, reseller_headline: e.target.value })} placeholder="Become a MaheHub reseller" />
              <label className="text-xs font-bold text-[var(--mut)]">Short description</label>
              <textarea className={`${inp} min-h-[70px]`} value={siteForm.reseller_subline} onChange={(e) => setSiteForm({ ...siteForm, reseller_subline: e.target.value })} />
              <label className="text-xs font-bold text-[var(--mut)]">Reseller rates (up to 8)</label>
              {resPlanRows.map((r, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--line)] p-2.5">
                  <input className={inp} value={r.label} onChange={(e) => setResPlanRows(resPlanRows.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} placeholder="Name (100 credits)" />
                  <input className={inp} value={r.price} onChange={(e) => setResPlanRows(resPlanRows.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} placeholder="Price (৳20,000)" />
                  <input className={`${inp} col-span-2`} value={r.note} onChange={(e) => setResPlanRows(resPlanRows.map((x, j) => j === i ? { ...x, note: e.target.value } : x))} placeholder="Small note (optional)" />
                  <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={r.hot} onChange={(e) => setResPlanRows(resPlanRows.map((x, j) => j === i ? { ...x, hot: e.target.checked } : x))} />Most popular</label>
                  <button type="button" className={`${ghost} !py-1.5 text-xs text-rose-500`} onClick={() => setResPlanRows(resPlanRows.filter((_, j) => j !== i))}>Remove</button>
                </div>
              ))}
              {resPlanRows.length < 8 && <button type="button" className={`${ghost} w-full text-xs`} onClick={() => setResPlanRows([...resPlanRows, { label: '', price: '', note: '', hot: false }])}>+ Add a rate</button>}
              <label className="text-xs font-bold text-[var(--mut)]">Note under the rates (optional)</label>
              <input className={inp} value={siteForm.reseller_note} onChange={(e) => setSiteForm({ ...siteForm, reseller_note: e.target.value })} placeholder="e.g. Buy credit from the admin and get a bigger discount" />
              <button type="button" className={`${primary} w-full`} onClick={saveResellerHome}>Save reseller home page</button>
            </div>
            <div className={`${card} p-5 space-y-3`}>
              <div className="font-black">Notices & offers</div>
              <div className="text-xs text-[var(--mut)]">Shown on the website and on every reseller dashboard until you disable or delete them.</div>
              <div className="grid grid-cols-2 gap-2">
                <select className={inp} value={nForm.kind} onChange={(e) => setNForm({ ...nForm, kind: e.target.value })}><option value="notice">Notice</option><option value="offer">Offer</option></select>
                <input className={inp} inputMode="numeric" value={nForm.days} onChange={(e) => setNForm({ ...nForm, days: e.target.value.replace(/\D/g, '') })} placeholder="Valid days (0 = until removed)" />
              </div>
              <input className={inp} value={nForm.title} onChange={(e) => setNForm({ ...nForm, title: e.target.value })} placeholder="Title" />
              <textarea className={`${inp} min-h-[84px]`} value={nForm.body} onChange={(e) => setNForm({ ...nForm, body: e.target.value })} placeholder="Message (optional)" />
              <button type="button" className={`${primary} w-full`} onClick={saveNotice}>Publish</button>
              {allNotices.length === 0 && <div className="text-sm text-[var(--mut)]">Nothing published yet.</div>}
              {allNotices.map((n) => <div key={n.id} className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
                <div className="min-w-0"><div className={n.active ? 'font-bold' : 'font-bold opacity-50'}>{n.kind === 'offer' ? '🎁 ' : '📢 '}{n.title}</div>{n.body && <div className="text-xs text-[var(--mut)] line-clamp-2">{n.body}</div>}{n.ends_at && <div className="text-[11px] text-[var(--mut)]">until {new Date(n.ends_at).toLocaleDateString('en-GB')}</div>}</div>
                <div className="flex gap-2 shrink-0"><button type="button" className={`${ghost} !py-1.5 text-xs`} onClick={() => toggleNotice(n)}>{n.active ? 'Disable' : 'Enable'}</button><button type="button" className={`${ghost} !p-2 text-rose-500`} onClick={() => delNotice(n)}><Trash2 className="h-4 w-4" /></button></div>
              </div>)}
            </div>
          </>)}

          {tab === 'api' && (<><Head t="API" s="Connect your own website or bot to MaheHub" />
            <div className={`${card} p-5 mb-4 text-sm space-y-2`}>
              <div className="font-black">How it works</div>
              <p className="text-[var(--mut)]">The API lets your own system create DNS customers and check their status automatically. Each key is issued by the admin after a partnership request, and it is linked to your credits (1 credit = 1 month). The key is shown once when it is created.</p>
              <p className="text-[var(--mut)]">No key yet? Send a request below. The admin will review it and send you the key.</p>
            </div>
            {isAdmin && <div className="mb-4"><B2BKeysCard cls={{ card, primary, ghost }} /></div>}
            <div className="mb-4"><B2BRequestForm dark={dark} waNumber={String(siteForm?.support_whatsapp_bd || '')} /></div>
            <B2BDocs dark={dark} /></>)}

          {tab === 'profile' && (<><Head t="User Profile" s={user?.email} />
            <div className={`${card} p-6 max-w-lg space-y-3`}>
              <div><label className="text-xs font-bold text-[var(--mut)]">Name</label><input value={pName} onChange={(e) => setPName(e.target.value)} className={inp} /></div>
              <div><label className="text-xs font-bold text-[var(--mut)]">WhatsApp</label><input value={pWa} onChange={(e) => setPWa(e.target.value)} placeholder="+880…" className={inp} /></div>
              <div className="text-xs text-[var(--mut)]">Role: <b>{prof?.role}</b></div>
              <button className={primary} onClick={saveProfile}>Save</button></div>
            <div className={`${card} p-6 max-w-lg mt-4 space-y-3`}>
              <h3 className="font-black text-[var(--ink)]">Change password</h3>
              <input className={inp} type="password" placeholder="New password (min 8)" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
              <input className={inp} type="password" placeholder="Repeat new password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
              <button className={`${primary} disabled:opacity-50`} disabled={pw.busy} onClick={savePassword}>{pw.busy ? 'Please wait…' : 'Change password'}</button>
            </div>
            {refInfo?.code && (
              <div className={`${card} p-6 max-w-lg mt-4 space-y-3`}>
                <h3 className="font-black text-[var(--ink)]">Refer & earn</h3>
                <div className="text-xs text-[var(--mut)]">Share your link. When a reseller you invite makes their first top-up of 20+ credits, you get 10% of it as free credits (20 → 2, 50 → 5, 100 → 10).</div>
                <div className="flex items-center gap-2">
                  <input readOnly className={inp} value={`${typeof window !== 'undefined' ? siteOrigin() : ''}/?ref=${refInfo.share_code || refInfo.code}`} />
                  <button className={ghost} onClick={() => flash('ref', `${siteOrigin()}/?ref=${refInfo.share_code || refInfo.code}`)}>{copied === 'ref' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
                </div>
                <div className="flex gap-3 text-sm">
                  <div className="flex-1 rounded-xl bg-[var(--soft)] px-4 py-3"><div className="text-[11px] text-[var(--mut)]">Code</div><b className="break-all">{refInfo.share_code || refInfo.code}</b></div>
                  <div className="flex-1 rounded-xl bg-[var(--soft)] px-4 py-3"><div className="text-[11px] text-[var(--mut)]">Joined</div><b>{refInfo.direct_count}</b></div>
                  <div className="flex-1 rounded-xl bg-[var(--soft)] px-4 py-3"><div className="text-[11px] text-[var(--mut)]">Bonus credits</div><b>{refInfo.bonus_credits}</b></div>
                </div>
              </div>
            )}</>)}
        </div>
      </main>

      {modal && mode === 'vpn' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setModal(false)}>
          <div className={`${card} w-full max-w-md p-6`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-black">Add VPN User</h3><button onClick={() => setModal(false)}><X className="h-5 w-5" /></button></div>
            <div className="space-y-3">
              <input className={inp} placeholder="Username (letters, numbers, - or _)" value={vpnForm.username} onChange={(e) => setVpnForm({ ...vpnForm, username: e.target.value.replace(/[^A-Za-z0-9_-]/g, '') })} />
              <select className={inp} value={vpnForm.months} onChange={(e) => setVpnForm({ ...vpnForm, months: Number(e.target.value) })}>{[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}</select>
              <select className={inp} value={vpnForm.bw} onChange={(e) => setVpnForm({ ...vpnForm, bw: e.target.value })}><option value="Unlimited">Unlimited bandwidth</option>{VPN_GB.map((g) => <option key={g} value={g}>{g} GB</option>)}</select>
              <div className="flex items-center justify-between rounded-xl bg-[var(--soft)] px-4 py-3 text-sm"><span className="text-[var(--mut)]">{isAdmin ? 'Admin account: no credits are used' : 'Credits used (1 credit = 1 month)'}</span><b className="text-lg">{isAdmin ? 0 : vpnForm.months}</b></div>
              <div className="text-xs text-[var(--mut)]">After Create you can download the WireGuard .conf file (or copy its text) and send it to the customer. The customer imports it in the free WireGuard app.</div>
              {err && <div className="text-sm font-semibold text-rose-500">{err}</div>}
              <button className={`${primary} w-full`} onClick={createVpn}>Create VPN account</button>
            </div>
          </div>
        </div>
      )}

      {modal && mode === 'dns' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={closeAdd}>
          <div className={`${card} w-full max-w-md p-6 max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-black">Add User</h3><button onClick={closeAdd}><X className="h-5 w-5" /></button></div>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[var(--soft)] p-1">
              {([['id', 'Activate by Customer ID'], ['new', 'Create New Account']] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setAddTab(k)} className={`rounded-lg px-2 py-2 text-xs font-bold transition ${addTab === k ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'text-[var(--mut)]'}`}>{l}</button>))}
            </div>
            {addTab === 'id' ? (
            <div>
            <div className="text-xs text-[var(--mut)] mb-3">Ask the customer for the 6-digit ID shown on their page. 1 credit = 1 month.</div>
            <div className="flex gap-2 mb-3">
              <input className={`${inp} font-mono tracking-[0.2em]`} inputMode="numeric" maxLength={6} placeholder="6-digit ID" value={actCode} onChange={(e) => { setActCode(e.target.value.replace(/\D/g, '')); setActInfo(null); setActErr(''); }} />
              <button disabled={actBusy || actCode.length !== 6} className={`${ghost} shrink-0 disabled:opacity-50`} onClick={findCustomer}>Find</button>
            </div>
            {actInfo && (
              <div className="space-y-3">
                <div className="rounded-xl bg-[var(--soft)] px-3 py-2 text-sm">
                  <div className="font-bold">Phone ending •••• {actInfo.phone_hint}</div>
                  <div className="text-xs text-[var(--mut)]">{actInfo.mine ? 'Already your customer' : actInfo.trial ? 'Free trial customer' : 'New customer'} · status: {actInfo.status}</div>
                </div>
                <select className={inp} value={actMonths} onChange={(e) => setActMonths(Number(e.target.value))}>
                  {actInfo.status === 'pending' && <option value={0}>Free trial · 1 hour (0 credit)</option>}
                  {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''} ({isAdmin ? 'free for admin' : `${m} credit${m > 1 ? 's' : ''}`})</option>)}
                </select>
                {!isAdmin && actMonths > 0 && <div className="text-xs text-[var(--mut)]">Your credits: {dnsCredits}{dnsCredits < actMonths ? ' — not enough for this plan' : ''}</div>}
                {actMonths === 0 && <div className="text-xs text-[var(--mut)]">The customer becomes yours. No credit is used.</div>}
                <button disabled={actBusy || (!isAdmin && actMonths > 0 && dnsCredits < actMonths)} className={`${primary} w-full disabled:opacity-50`} onClick={activateCustomer}>{actBusy ? 'Please wait…' : actMonths === 0 ? 'Approve free trial' : 'Activate customer'}</button>
              </div>
            )}
            {actErr && <div className="mt-3 text-xs font-bold text-rose-500">{actErr}</div>}
            </div>
            ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <select className={`${inp} !w-36 shrink-0`} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.n} +{c.cc}</option>)}</select>
                <input className={inp} inputMode="tel" placeholder="WhatsApp number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <select className={inp} value={trial ? 'trial' : form.months} onChange={(e) => { if (e.target.value === 'trial') setTrial(true); else { setTrial(false); setForm({ ...form, months: Number(e.target.value) }); } }}><option value="trial">Trial (1 hour)</option>{[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}</select>
              <div className="flex items-center justify-between rounded-xl bg-[var(--soft)] px-4 py-3 text-sm"><span className="text-[var(--mut)]">{isAdmin ? 'Admin account: no credits are used' : trial ? 'Trial: free, ends after 1 hour' : 'Credits used (1 credit = 1 month)'}</span><b className="text-lg">{isAdmin || trial ? 0 : form.months}</b></div>
              <div className="text-xs text-[var(--mut)]">One account per phone number. A private DNS link is made right after Create.</div>
              {err && <div className="text-sm font-semibold text-rose-500">{err}</div>}
              <button className={`${primary} w-full`} onClick={create}>Create & get link</button>
            </div>
            )}
          </div>
        </div>
      )}

      {rsModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setRsModal(false)}>
          <div className={`${card} w-full max-w-md p-6 max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-black">Add Reseller</h3><button onClick={() => setRsModal(false)}><X className="h-5 w-5" /></button></div>
            {rsDone ? (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-emerald-500/15 px-4 py-3 font-bold text-emerald-500">Reseller account created.</div>
                <div className="rounded-xl bg-[var(--soft)] px-4 py-3 space-y-1"><div>Email: <b className="break-all">{rsDone.email}</b></div><div>Password: <b className="break-all">{rsDone.password}</b></div></div>
                <a className={`${primary} w-full`} target="_blank" rel="noreferrer" href={`https://wa.me/${rsDone.phone}?text=${encodeURIComponent(`Your MaheHub reseller account is ready.\nLogin: ${typeof window !== 'undefined' ? siteOrigin() : ''}\nEmail: ${rsDone.email}\nPassword: ${rsDone.password}\nPlease change your password after the first login.`)}`}><MessageCircle className="h-4 w-4" /> Send on WhatsApp</a>
                <button className={`${ghost} w-full`} onClick={() => setRsDone(null)}>Add another reseller</button>
              </div>
            ) : (
              <div className="space-y-3">
                <input className={inp} placeholder="Reseller name" value={rsForm.name} onChange={(e) => setRsForm({ ...rsForm, name: e.target.value })} />
                <div className="flex gap-2">
                  <select className={`${inp} !w-36 shrink-0`} value={rsForm.country} onChange={(e) => setRsForm({ ...rsForm, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.n} +{c.cc}</option>)}</select>
                  <input className={inp} inputMode="tel" placeholder="WhatsApp number" value={rsForm.phone} onChange={(e) => setRsForm({ ...rsForm, phone: e.target.value })} />
                </div>
                <input className={inp} type="email" placeholder="Email (used to log in)" value={rsForm.email} onChange={(e) => setRsForm({ ...rsForm, email: e.target.value })} />
                <input className={inp} placeholder="Password (min 6)" value={rsForm.password} onChange={(e) => setRsForm({ ...rsForm, password: e.target.value })} />
                <div className="text-xs text-[var(--mut)]">{isAdmin ? 'The new reseller works directly under you.' : 'The new reseller joins your team (same as your invite link).'}</div>
                {rsErr && <div className="text-sm font-semibold text-rose-500">{rsErr}</div>}
                <button className={`${primary} w-full disabled:opacity-50`} disabled={rsCreating} onClick={createReseller}>{rsCreating ? 'Please wait…' : 'Create reseller'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {moveFor && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setMoveFor(null)}>
          <div className={`${card} w-full max-w-sm p-5`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3"><h3 className="text-lg font-black">Move to another server</h3><button onClick={() => setMoveFor(null)}><X className="h-5 w-5" /></button></div>
            <div className="text-xs text-[var(--mut)] mb-3">Customer: {moveFor.username}. Only live servers are listed.</div>
            <select className={inp} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value="">Choose a server…</option>
              {dnsServers.filter((x: any) => x.status === 'live').map((x: any) => <option key={x.id} value={x.id}>{x.name} · {x.country} ({dnsLoad[x.id] ?? 0}/{x.capacity})</option>)}
            </select>
            <button type="button" disabled={!moveTo} className={`${primary} w-full mt-4 disabled:opacity-60`} onClick={moveCustomer}>Move customer</button>
          </div>
        </div>
      )}
      {phoneFor && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setPhoneFor(null)}>
          <div className={`${card} w-full max-w-sm p-6`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-3"><h3 className="text-lg font-black">Edit phone number</h3><button onClick={() => setPhoneFor(null)}><X className="h-5 w-5" /></button></div>
            <div className="text-xs text-[var(--mut)] mb-3">Current: {phoneFor.username}. Use this if the number was typed wrong.</div>
            <input className={`${inp} mb-4`} inputMode="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+966501234567" />
            <button className={`${primary} w-full`} onClick={savePhone}>Save</button>
          </div>
        </div>
      )}

      {renewFor && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setRenewFor(null)}>
          <div className={`${card} w-full max-w-sm p-6`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-3"><h3 className="text-lg font-black">Renew {renewFor.username}</h3><button onClick={() => setRenewFor(null)}><X className="h-5 w-5" /></button></div>
            <div className="text-xs text-[var(--mut)] mb-3">Start: {renewFor.startDate || '-'} · Expires: {renewFor.expiryDate}</div>
            <select className={`${inp} mb-3`} value={renewMonths} onChange={(e) => setRenewMonths(Number(e.target.value))}>{[0, 1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m === 0 ? 'No extra months' : `${m} month${m > 1 ? 's' : ''}`}</option>)}</select>
            {mode === 'vpn' && renewFor.bandwidthType === 'Limited' && (
              <select className={`${inp} mb-3`} value={renewGb} onChange={(e) => setRenewGb(Number(e.target.value))}>{[0, 10, 30, 50, 100, 200].map((g) => <option key={g} value={g}>{g === 0 ? 'No extra bandwidth' : `+${g} GB`}</option>)}</select>)}
            <div className="flex items-center justify-between rounded-xl bg-[var(--soft)] px-4 py-3 text-sm mb-4"><span className="text-[var(--mut)]">{isAdmin ? 'Admin: no credits used' : 'Credits deducted'}</span><b className="text-lg">{isAdmin ? 0 : renewMonths}</b></div>
            <button className={`${primary} w-full`} onClick={renew}>Renew</button>
          </div>
        </div>
      )}

      {dnsLink && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setDnsLink(null)}>
          <div className={`${card} w-full max-w-md p-6`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-1"><h3 className="text-lg font-black">Customer link</h3><button onClick={() => setDnsLink(null)}><X className="h-5 w-5" /></button></div>
            <p className="text-sm text-[var(--mut)] mb-4">Send this private link to {dnsLink.username}. They can download the iPhone profile, copy the Android DNS hostname and activate their IP from it.</p>
            <div className="mb-3 rounded-xl bg-[var(--soft)] px-3.5 py-2.5"><div className="break-all text-xs font-semibold">{dnsLink.url}</div></div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button className={ghost} onClick={() => flash('dnslink', dnsLink.url)}>{copied === 'dnslink' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy link</button>
              <a className={primary} target="_blank" rel="noreferrer" href={`https://wa.me/${waNumber(dnsLink.username)}?text=${encodeURIComponent('Your MaheHub DNS is ready. Open this link to set it up: ' + dnsLink.url)}`}><MessageCircle className="h-4 w-4" /> Send on WhatsApp</a>
            </div>
            {isAdmin && <div className="grid grid-cols-2 gap-2">
              <button className={ghost} onClick={() => dnsAction('clear', dnsLink.username)}>Clear device lock</button>
              <button className={ghost} onClick={() => dnsAction('unblock', dnsLink.username)}>Unblock</button>
            </div>}
          </div>
        </div>
      )}

      {slip && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setSlip(null)}>
          <div className={`${card} w-full max-w-md p-6`} onClick={(e) => e.stopPropagation()} style={dark ? DARK as any : LIGHT as any}>
            <div className="flex items-center justify-between mb-1"><h3 className="text-lg font-black">Your account is ready</h3><button onClick={() => setSlip(null)}><X className="h-5 w-5" /></button></div>
            <p className="text-sm text-[var(--mut)] mb-4">Send these details to the customer on WhatsApp</p>
            {((slip.service === 'vpn' ? [['Username', slip.username], ['Bandwidth', slip.bandwidthType === 'Limited' ? `${slip.bandwidthGb} GB` : 'Unlimited'], ['Expires', slip.expiryDate]] : [['Phone number', slip.username], ['Expires', slip.expiryDate], ['Import Link', slip.importLink]]) as [string, string][]).map(([k, v]) => (
              <div key={k} className="mb-2 flex items-center gap-2 rounded-xl bg-[var(--soft)] px-3.5 py-2.5"><div className="min-w-0 flex-1"><div className="text-[10px] font-bold uppercase text-[var(--mut)]">{k}</div><div className="truncate text-sm font-semibold">{v}</div></div>
                <button className={`${ghost} !p-2`} onClick={() => flash(k, v)}>{copied === k ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button></div>))}
            {slip.service === 'vpn' && <div className="grid grid-cols-3 gap-2 mt-3"><button className={ghost} onClick={() => download(slip)}><Download className="h-4 w-4" />Download .conf</button><button className={ghost} onClick={() => showQr(slip)}><QrCode className="h-4 w-4" />QR</button><button className={ghost} onClick={() => copyConf(slip)}>{copied === 'conf-' + slip.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy config</button></div>}
            <button className={`${primary} w-full mt-3`} onClick={() => flash('all', slip.service === 'vpn' ? `Username: ${slip.username}\nBandwidth: ${slip.bandwidthType === 'Limited' ? slip.bandwidthGb + ' GB' : 'Unlimited'}\nExpires: ${slip.expiryDate}` : `Phone: ${slip.username}\nExpires: ${slip.expiryDate}\nImport Link: ${slip.importLink}`)}>{copied === 'all' ? 'Copied!' : 'COPY ALL'}</button>
          </div>
        </div>
      )}

      {qr && <QrModal title={qr.title} text={qr.text} onClose={() => setQr(null)} style={dark ? DARK as any : LIGHT as any} />}
    </div>
  );
}
