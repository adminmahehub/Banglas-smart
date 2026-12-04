'use client';
// MaheHub native app (Android + iOS via Capacitor). Used only when built with NEXT_PUBLIC_APP_MODE=native (see app/page.tsx).
// Tabs: Home (everything from the website storefront) · Account (customer login + status) · Setup · Reseller (full reseller panel) · More.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

const MaheNative: any = registerPlugin('MaheNative');
import { App as CapApp } from '@capacitor/app';
import { Device } from '@capacitor/device';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  Briefcase, CheckCircle2, ChevronDown, ChevronRight, Facebook, FileText, Globe, Headphones, Home, LogOut, Mail, Menu, MessageCircle, Moon, MoreHorizontal,
  LayoutGrid, Phone, Power, RefreshCw, Send, Settings, ShieldCheck, Sparkles, Sun, User, UserCircle, X, Youtube, Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { copyText, openLink, saveTextFile } from '../../lib/nativeBridge';
import { cleanPhone, parsePlans } from '../Storefront';
import QrModal from '../QrModal';
import ResellerPanel from '../ResellerPanel';
import NoticeCard from '../NoticeCard';
import TrialPending from '../TrialPending';
import { CustomBlock, MediaView } from '../SiteBlocks';
import PopupNotice from '../PopupNotice';
import ServicesGrid from '../ServicesGrid';
import PromoStrip from '../PromoStrip';
import { parseContent, orderedIds } from '../../lib/siteContent';

const FN = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ssaqdsqopxclkplstpzj.supabase.co') + '/functions/v1';
const BASE = FN + '/dns-portal';
const WG = FN + '/dns-wg';
const ACT = FN + '/dns-activate';
const LOGIN = FN + '/dns-login';
const SITE = 'https://smartdns.mahehub.com';
const TOKEN_KEY = 'mh_token';
const VPNCONF_KEY = 'mh_vpn_conf';
const THEME_KEY = 'mh_theme';
const DEVICE_KEY = 'mh_device';
// The same screens also run on the website for customers (WEB = true): same login, same Home, but no phone ID, no one-tap tunnel.
const WEB = process.env.NEXT_PUBLIC_APP_MODE !== 'native';
const APK_URL = 'https://github.com/adminmahehub/banglas-smart/releases/download/app-latest/MaheHub.apk';
function webId(): string {
  let wd = '';
  try {
    wd = localStorage.getItem('mh_wd') || '';
    if (!/^[A-Za-z0-9_-]{8,60}$/.test(wd)) { wd = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); localStorage.setItem('mh_wd', wd); }
  } catch { /* storage blocked */ }
  return wd;
}

type Theme = 'light' | 'dark';
type Info = {
  found: boolean; valid?: boolean; status?: string; blocked?: boolean; phone_hint?: string; code?: string;
  expiry_date?: string; days_left?: number; bound_ip?: string | null; hostname?: string; per_customer?: boolean; activate_url?: string;
};
type Auto = '' | 'busy' | 'ok' | 'locked' | 'device_locked' | 'ipv6' | 'vpn_on' | 'expired' | 'error';
type Tab = 'home' | 'account' | 'setup' | 'reseller' | 'more' | 'admin' | 'services';

const THEMES: Record<Theme, Record<string, string>> = {
  light: { '--bg': '#f3f5fc', '--card': '#ffffff', '--line': '#e4e8f5', '--ink': '#161c3a', '--mut': '#6f7798', '--soft': '#edf0fb', '--glass': 'rgba(255,255,255,0.82)', '--shadow': '0 10px 30px rgba(70,84,160,0.10)' },
  dark: { '--bg': '#080d1c', '--card': '#121a33', '--line': '#212b50', '--ink': '#eef1ff', '--mut': '#97a0c8', '--soft': '#19244a', '--glass': 'rgba(12,18,38,0.82)', '--shadow': '0 10px 30px rgba(0,0,0,0.45)' },
};

const BRANDS = ['bKash', 'Nagad', 'Rocket', 'Upay', 'Alaap', 'Brilliant', 'WhatsApp Calling'];
const STEPS = [
  { t: 'Start your free trial', d: 'Enter your name and WhatsApp number. Your personal link is ready in seconds.' },
  { t: 'Install the DNS setting', d: 'Follow the short steps for iPhone or Android. It takes about two minutes.' },
  { t: 'Use your apps as usual', d: 'Open bKash, Nagad or WhatsApp. They see a connection from Bangladesh.' },
];
const WHY = [
  { t: 'No VPN app', d: 'A small DNS setting on your phone. Nothing running in the background, no battery drain.' },
  { t: 'One account, one network', d: 'Your account is locked to your own network, so a shared login cannot be passed around.' },
  { t: 'Servers in Dhaka', d: 'Bank and wallet requests are answered from Bangladesh.' },
  { t: 'Help on WhatsApp', d: 'Real people answer in Bangla and English from Bangladesh and Malaysia.' },
];
const FAQ: [string, string][] = [
  ['Do I need a VPN app?', 'No. You install a DNS setting once. On iPhone you install a profile. On Android the Setup tab shows the exact steps.'],
  ['Which apps does it work with?', 'bKash, Nagad, Rocket, Upay, Alaap, Brilliant and WhatsApp calling.'],
  ['Can I use one account on two phones?', 'Each account is locked to one network. If you move to a new Wi-Fi or country, ask your seller to unlock it.'],
  ['How do I pay?', 'Choose a rate and tap Order on WhatsApp. You pay by bKash or Nagad, and your account is activated after payment.'],
  ['Is there a free trial?', 'Yes. Create a customer account and try it before you pay.'],
];
const LEGAL: [string, string][] = [
  ['Privacy Policy', '/privacy/'],
  ['Terms of Service', '/terms/'],
  ['Refund Policy', '/refund/'],
  ['Delete my account', '/account-deletion/'],
];

const CSS = `
@keyframes mhIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes mhShimmer{0%{background-position:-200px 0}100%{background-position:200px 0}}
.mh-in>*{animation:mhIn .38s cubic-bezier(.2,.8,.2,1) both}
.mh-in>*:nth-child(2){animation-delay:.04s}.mh-in>*:nth-child(3){animation-delay:.08s}.mh-in>*:nth-child(4){animation-delay:.12s}
.mh-in>*:nth-child(5){animation-delay:.16s}.mh-in>*:nth-child(6){animation-delay:.2s}.mh-in>*:nth-child(n+7){animation-delay:.24s}
.mh-skel{background:linear-gradient(90deg,var(--soft) 0,var(--line) 50%,var(--soft) 100%);background-size:400px 100%;animation:mhShimmer 1.2s infinite linear}
.mh-press{transition:transform .15s ease}.mh-press:active{transform:scale(.97)}
.mh-scroll{-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
`;

const card = 'rounded-3xl border border-[var(--line)] bg-[var(--card)] p-5 mb-4 shadow-[var(--shadow)]';
const btn = 'mh-press inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold disabled:opacity-60';
const primary = `${btn} bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/30`;
const ghost = `${btn} border border-[var(--line)] bg-[var(--soft)] text-[var(--ink)]`;
const inp = 'w-full rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3.5 text-sm text-[var(--ink)] outline-none focus:border-indigo-400';

export function tokenFromText(v: string): string {
  const s = (v || '').trim();
  if (!s) return '';
  try { const t = new URL(s).searchParams.get('t'); if (t) return t; } catch { /* not a URL */ }
  const m = s.match(/[?&]t=([^&\s]+)/);
  if (m) return decodeURIComponent(m[1]);
  return /^[A-Za-z0-9_-]{8,}$/.test(s) ? s : '';
}
async function tap() { try { await Haptics.impact({ style: ImpactStyle.Light }); } catch { /* not supported */ } }

// The phone's own ID. An account is locked to ONE phone (not to a Wi-Fi), so this is sent with login and activation.
let deviceIdCache = '';
export async function getDeviceId(): Promise<string> {
  if (WEB) return '';
  if (deviceIdCache) return deviceIdCache;
  let id = '';
  try { id = ((await Device.getId()).identifier || '').replace(/[^A-Za-z0-9_-]/g, ''); } catch { /* fall back below */ }
  if (id.length < 8) {
    try { id = (await Preferences.get({ key: DEVICE_KEY })).value || ''; } catch { /* ignore */ }
    if (id.length < 8) {
      id = 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { await Preferences.set({ key: DEVICE_KEY, value: id }); } catch { /* ignore */ }
    }
  }
  deviceIdCache = id.slice(0, 64);
  return deviceIdCache;
}

export default function NativeApp({ onBack, onReseller }: { onBack?: () => void; onReseller?: () => void } = {}) {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const PLAT = WEB ? ((/iPhone|iPad|iPod/i.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) ? 'ios' : 'android') : Capacitor.getPlatform();
  const isIos = PLAT === 'ios';
  const isAnd = !WEB && PLAT === 'android'; // the real Android app: one-tap tunnel inside the app
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<Theme>('light');
  const [token, setToken] = useState('');
  const [info, setInfo] = useState<Info | null>(null);
  const [loading, setLoading] = useState(false);
  const [acct, setAcct] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [updDismissed, setUpdDismissed] = useState(false);
  const [popupDone, setPopupDone] = useState(false);
  const [appVer, setAppVer] = useState('');
  const [staff, setStaff] = useState('');
  const [tab, setTab] = useState<Tab>('home');
  const [site, setSite] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<{ id: string; kind: string; title: string; body: string }[]>([]);
  const [auto, setAuto] = useState<Auto>('');
  const [toast, setToast] = useState('');
  const [qr, setQr] = useState('');
  const [wgBusy, setWgBusy] = useState('');
  const [wgMsg, setWgMsg] = useState('');
  const [wgUp, setWgUp] = useState(false);
  const [dnsSt, setDnsSt] = useState<{ mode: string; host: string; canWrite: boolean } | null>(null);
  const [dnsSheet, setDnsSheet] = useState(false);
  const [dnsBusy, setDnsBusy] = useState(false);
  const [supOpen, setSupOpen] = useState('');
  const [vpnConf, setVpnConf] = useState('');
  useEffect(() => { Preferences.get({ key: VPNCONF_KEY }).then((r) => { if (r.value) setVpnConf(r.value); }).catch(() => { /* ignore */ }); }, []);
  const saveVpn = async (text: string) => { setVpnConf(text); try { await Preferences.set({ key: VPNCONF_KEY, value: text }); } catch { /* ignore */ } };
  const removeVpn = async () => {
    try { if (wgUp) { await MaheNative.wgDisconnect(); setWgUp(false); } } catch { /* ignore */ }
    setVpnConf(''); try { await Preferences.remove({ key: VPNCONF_KEY }); } catch { /* ignore */ }
  };
  useEffect(() => { if (isAnd) MaheNative.wgStatus().then((r: any) => setWgUp(!!r?.up)).catch(() => { /* old build: no tunnel */ }); }, []);
  async function wgToggle() {
    setWgBusy('toggle'); setWgMsg('');
    try {
      if (wgUp) { await MaheNative.wgDisconnect(); setWgUp(false); setWgMsg('VPN disconnected.'); return; }
      const t = (!token && vpnConf) ? vpnConf : await wgConf();
      if (!t) return;
      await MaheNative.wgConnect({ text: t });
      setWgUp(true); setWgMsg('VPN connected. A key icon shows at the top of your phone.');
    } catch (e: any) {
      const m = String(e?.message || e?.code || e || '');
      setWgMsg(/denied/i.test(m) ? 'Allow the VPN permission to connect.' : 'Could not connect inside the app. Use "Open in WireGuard" below instead.');
    } finally { setWgBusy(''); }
  }
  const [faqOpen, setFaqOpen] = useState(-1);
  const [legalOpen, setLegalOpen] = useState(-1);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const say = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }, []);

  const applyBars = useCallback(async (t: Theme) => {
    try { await StatusBar.setStyle({ style: t === 'dark' ? Style.Dark : Style.Light }); await StatusBar.setBackgroundColor({ color: THEMES[t]['--bg'] }); } catch { /* iOS or web */ }
  }, []);
  const changeTheme = useCallback(async (t: Theme) => {
    setTheme(t); applyBars(t);
    try { await Preferences.set({ key: THEME_KEY, value: t }); } catch { /* ignore */ }
  }, [applyBars]);

  const saveToken = useCallback(async (t: string) => {
    setToken(t);
    try { await Preferences.set({ key: TOKEN_KEY, value: t }); } catch { /* ignore */ }
  }, []);
  const logout = useCallback(async () => {
    setToken(''); setInfo(null); setAuto(''); setTab('home'); setPopupDone(false);
    try { await Preferences.remove({ key: TOKEN_KEY }); } catch { /* ignore */ }
  }, []);
  useEffect(() => { CapApp.getInfo().then((i) => setAppVer(i.version || '')).catch(() => {}); }, []);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setStaff(data.session?.user?.email || ''));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => setStaff(sess?.user?.email || ''));
    return () => sub.subscription.unsubscribe();
  }, []);
  const go = useCallback((t: Tab) => { tap(); setTab(t); mainRef.current?.scrollTo({ top: 0 }); }, []);

  const refreshSite = useCallback(async () => {
    try { const { data } = await supabase.rpc('public_site_settings'); if (data) setSite(data as Record<string, string>); } catch { /* offline */ }
    try { const { data } = await supabase.rpc('active_announcements'); if (Array.isArray(data)) setNotices(data as any); } catch { /* offline */ }
  }, []);
  // Boot: saved theme + login, link that opened the app, splash
  useEffect(() => {
    let off = false;
    let sub: { remove: () => void } | null = null;
    (async () => {
      let th: Theme = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      try { const v = (await Preferences.get({ key: THEME_KEY })).value; if (v === 'light' || v === 'dark') th = v; } catch { /* ignore */ }
      setTheme(th); applyBars(th);
      let t = '';
      try { t = (await Preferences.get({ key: TOKEN_KEY })).value || ''; } catch { /* ignore */ }
      try { const l = await CapApp.getLaunchUrl(); const lt = tokenFromText(l?.url || ''); if (lt) { t = lt; setTab('account'); } } catch { /* ignore */ }
      if (off) return;
      if (t) await saveToken(t);
      setReady(true);
      try { await SplashScreen.hide(); } catch { /* ignore */ }
      try { sub = await CapApp.addListener('appUrlOpen', (e) => { const nt = tokenFromText(e.url || ''); if (nt) { saveToken(nt); setTab('account'); } }); } catch { /* ignore */ }
    })();
    refreshSite();
    let resume: { remove: () => void } | null = null;
    CapApp.addListener('resume', () => refreshSite()).then((h) => { resume = h; }).catch(() => { /* web */ });
    return () => { off = true; sub?.remove(); resume?.remove(); };
  }, [saveToken, applyBars, refreshSite]);

  // Android back button: go to Home first, then exit
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    CapApp.addListener('backButton', () => { if (tab !== 'home') setTab('home'); else CapApp.exitApp(); }).then((h) => { sub = h; }).catch(() => {});
    return () => { sub?.remove(); };
  }, [tab]);

  const loadInfo = useCallback(async (t: string) => {
    setLoading(true);
    try {
      const r = await fetch(`${BASE}?t=${encodeURIComponent(t)}`, { cache: 'no-store' });
      setInfo(r.ok ? await r.json() : { found: false });
    } catch { setInfo({ found: false }); }
    setLoading(false);
  }, []);
  const activate = useCallback(async (t: string) => {
    setAuto('busy');
    try {
      const idq = WEB ? (webId() ? `&wd=${encodeURIComponent(webId())}` : '') : `&d=${encodeURIComponent(await getDeviceId())}`;
      const r = await fetch(`${ACT}?t=${encodeURIComponent(t)}${idq}`, { cache: 'no-store' });
      const d = await r.json().catch(() => ({ ok: false, error: 'error' }));
      if (d?.ok) { setAuto('ok'); setInfo((i) => (i ? { ...i, bound_ip: d.ip || i.bound_ip } : i)); }
      else setAuto(d?.error === 'device_locked' ? 'device_locked' : d?.error === 'locked' ? 'locked' : d?.error === 'ipv6' ? 'ipv6' : d?.error === 'vpn_on' ? 'vpn_on' : d?.error === 'expired' ? 'expired' : 'error');
    } catch { setAuto('error'); }
  }, []);
  useEffect(() => { if (token) loadInfo(token); }, [token, loadInfo]);
  useEffect(() => { if (token && info?.found && info.valid && !info.blocked) activate(token); }, [token, info?.found, info?.valid, info?.blocked, activate]);
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    CapApp.addListener('appStateChange', (s) => { if (s.isActive && token) loadInfo(token); }).then((h) => { sub = h; }).catch(() => {});
    return () => { sub?.remove(); };
  }, [token, loadInfo]);

  const copy = async (text: string, msg = 'Copied') => { await copyText(text); say(msg); };

  // ---- Private DNS ON/OFF (Android app only) ----
  const dnsPlugin = useCallback(async () => { const { registerPlugin } = await import('@capacitor/core'); return registerPlugin('MaheNative') as any; }, []);
  const dnsRefresh = useCallback(async () => {
    if (!isAnd) return;
    try { const r = await (await dnsPlugin()).dnsStatus(); setDnsSt({ mode: String(r?.mode || ''), host: String(r?.host || ''), canWrite: !!r?.canWrite }); } catch { /* old app build */ }
  }, [dnsPlugin]);
  useEffect(() => {
    if (!isAnd) return;
    dnsRefresh();
    let sub: { remove: () => void } | null = null;
    CapApp.addListener('appStateChange', (st) => { if (st.isActive) dnsRefresh(); }).then((h) => { sub = h; }).catch(() => {});
    return () => { sub?.remove(); };
  }, [dnsRefresh]);
  const dnsOn = !!dnsSt && dnsSt.mode === 'hostname' && !!info?.hostname && dnsSt.host.toLowerCase() === (info.hostname || '').toLowerCase();
  async function dnsToggle() {
    const host = info?.hostname || '';
    if (!host) return;
    if (!dnsSt?.canWrite) { setDnsSheet(true); return; }
    setDnsBusy(true);
    try { await (await dnsPlugin()).dnsSet({ host, on: !dnsOn }); say(dnsOn ? 'Private DNS: OFF (Automatic)' : 'Private DNS: ON'); }
    catch { setDnsSheet(true); }
    await dnsRefresh();
    setDnsBusy(false);
  }
  async function dnsManual() {
    await copy(info?.hostname || '', 'DNS copied. Open Private DNS, paste and save.');
    try { await (await dnsPlugin()).openDnsSettings(); } catch { /* ignore */ }
    setDnsSheet(false);
  }

  async function wgConf(): Promise<string | null> {
    setWgMsg('');
    try {
      const r = await fetch(`${WG}?t=${encodeURIComponent(token)}`, { cache: 'no-store' });
      if (!r.ok) {
        let code = ''; try { code = (await r.json())?.error || ''; } catch { /* not JSON */ }
        setWgMsg(code === 'device_locked' ? 'This WireGuard config is locked because it was used on 2 or more devices. Please contact support to unlock it.'
          : r.status === 403 ? 'Your subscription is not active.'
          : r.status === 404 ? 'Account not found. Please log in again.'
          : 'WireGuard is not ready right now. Please try again later or contact support.');
        return null;
      }
      return await r.text();
    } catch { setWgMsg('Could not connect. Please check your internet and try again.'); return null; }
  }
  function wgFileName() {
    const hint = String(info?.phone_hint || '').replace(/[^0-9A-Za-z]/g, '').slice(0, 6);
    return `mh${hint}-${Math.random().toString(36).slice(2, 5)}`.slice(0, 15);
  }
  async function wgShare() {
    setWgBusy('share'); const t = await wgConf(); setWgBusy('');
    if (!t) return;
    const name = wgFileName();
    try {
      const f = await Filesystem.writeFile({ path: `${name}.conf`, data: t, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: 'MaheHub WireGuard', dialogTitle: 'Open with WireGuard', url: f.uri });
      setWgMsg(`Choose WireGuard in the list. If it is not listed, open WireGuard → + → Import from file → ${name}.conf, or use the QR code.`);
    } catch (e: any) {
      if (!/cancel/i.test(String(e?.message || ''))) setWgMsg('Could not share the file. Use "Show QR code" instead.');
    }
  }
  // Save the .conf with the Android "Save as" picker (works with any file manager)
  async function wgSave() {
    setWgBusy('save'); const t = await wgConf(); setWgBusy('');
    if (!t) return;
    const name = `${wgFileName()}.conf`;
    try {
      await MaheNative.saveToDownloads({ name, text: t });
      setWgMsg(`Saved in your Downloads folder as ${name}. Now open WireGuard → + → Import from file or archive → Downloads → ${name}.`);
      return;
    } catch { /* older Android or blocked: use the Save-as window */ }
    try {
      await MaheNative.saveFile({ name, text: t });
      setWgMsg(`Saved ${name}. Now open WireGuard → + → Import from file or archive → pick ${name}.`);
    } catch (e: any) {
      const m = String(e?.message || e?.code || '');
      if (/cancel/i.test(m)) return;
      setWgMsg('Could not save here on this phone. Use "Open in WireGuard" or "Show QR code".');
    }
  }
  // Send the .conf straight into the WireGuard app
  async function wgDirect() {
    setWgBusy('direct'); const t = await wgConf(); setWgBusy('');
    if (!t) return;
    const name = `${wgFileName()}.conf`;
    try {
      await MaheNative.openInWireGuard({ name, text: t });
      setWgMsg('WireGuard opened. Confirm the import there.');
    } catch (e: any) {
      // WireGuard did not take the file directly: save it with the Android "Save as" window instead
      try {
        await MaheNative.saveFile({ name, text: t });
        setWgMsg(`Saved ${name}. Now open WireGuard → + → Import from file or archive → pick ${name}. (If WireGuard is not installed, install it from the Play Store first.)`);
      } catch (e2: any) {
        if (!/cancel/i.test(String(e2?.message || e2?.code || ''))) setWgMsg('Could not save the file. Use "Show QR code" in WireGuard (+ → Scan from QR code).');
      }
    }
  }
  async function wgQr() { setWgBusy('qr'); const t = await wgConf(); setWgBusy(''); if (t) setQr(t); }
  // Website: no tunnel can be started from a browser. We hand the config to the WireGuard app (share sheet) or download it.
  async function wgWebOpen(confText?: string) {
    setWgBusy('web');
    const t = confText ?? await wgConf();
    setWgBusy('');
    if (!t) return;
    const name = `${wgFileName()}.conf`;
    try {
      const file = new File([t], name, { type: 'text/plain' });
      const nav: any = navigator;
      if (nav.canShare && nav.canShare({ files: [file] })) { await nav.share({ files: [file], title: 'MaheHub VPN' }); setWgMsg('Choose WireGuard in the list, tap Add, then switch the tunnel on.'); return; }
    } catch (e: any) { if (/abort|cancel/i.test(String(e?.name || e?.message || ''))) return; }
    try { await saveTextFile(name, t); setWgMsg(`Downloaded ${name}. Open WireGuard → + → Import from file → pick it, then switch the tunnel on.`); } catch { setWgMsg('Could not download the file. Use "Show QR code" and scan it from WireGuard.'); }
  }
  function dlProfile() { window.location.href = `${BASE}?t=${encodeURIComponent(token)}&download=profile`; }

  const waBd = site.support_whatsapp_bd || '8801614082537';
  const waMy = site.support_whatsapp_my || '60173103546';
  const supportEmail = site.support_email || 'b2b@mahehub.com';
  const fbUrl = site.facebook_url || 'https://www.facebook.com/share/1DQkYhY8hY/?mibextid=wwXIfr';
  const tgUrl = site.telegram_url || 'https://t.me/+5v_WpMb2pjwwNDFl';
  const ttUrl = 'https://www.tiktok.com/@maheinternationaltravels?_r=1&_t=ZS-9ABtGvkGcBJ';
  const ytUrl = 'https://youtube.com/@mdhemayetuddin-officialbd?si=rXjpWheCiAKcOWH-';
  const plans = parsePlans(site.store_plans);
  const idTxt = info?.code ? ` My customer ID: ${info.code}` : '';
  const wa = (num: string, text: string) => openLink(`https://wa.me/${num}?text=${encodeURIComponent(text)}`);

  const vars = THEMES[theme] as React.CSSProperties;
  if (!ready) return <div style={vars} className="h-[100dvh] bg-[var(--bg)]" />;

  const logged = !!token;
  const vpnOnly = !token && !!vpnConf && (isAnd || WEB); // VPN-panel customer: no DNS login, only a WireGuard config
  const customerOnly = WEB || (logged && !staff); // a customer must not see the Reseller tab
  const tabs: [Tab, string, React.ReactNode][] = [
    ['home', 'Home', <Home key="h" className="h-[22px] w-[22px]" />],
    ['account', 'Account', <User key="a" className="h-[22px] w-[22px]" />],
    ['setup', 'Setup', <Settings key="s" className="h-[22px] w-[22px]" />],
    ...(customerOnly ? ([['services', 'Services', <LayoutGrid key="sv" className="h-[22px] w-[22px]" />]] as [Tab, string, React.ReactNode][]) : ([['reseller', 'Reseller', <Briefcase key="r" className="h-[22px] w-[22px]" />]] as [Tab, string, React.ReactNode][])),
    ['more', 'More', <MoreHorizontal key="m" className="h-[22px] w-[22px]" />],
  ];
  const active = !!(info?.found && info.valid && !info.blocked);

  // ---------- pieces ----------
  const AutoNote = () => (
    <>
      {auto === 'busy' && <p className="text-sm text-[var(--mut)]">Activating your network…</p>}
      {auto === 'ok' && <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-500"><CheckCircle2 className="h-4 w-4" />Active{info?.bound_ip ? ` for ${info.bound_ip}` : ''}. Changed Wi-Fi or mobile data? Tap activate again.</p>}
      {auto === 'vpn_on' && <p className="text-sm text-amber-500">WireGuard is on. Turn WireGuard off, then tap activate again.</p>}
      {auto === 'device_locked' && <p className="text-sm text-amber-500">This account is locked to another phone. Please contact support to unlock it.</p>}
      {auto === 'locked' && <p className="text-sm text-amber-500">This account is locked to another network or device. Please contact support to unlock it.</p>}
      {auto === 'expired' && <p className="text-sm text-amber-500">Your subscription is not active. Please renew.</p>}
      {(auto === 'ipv6' || auto === 'error') && <p className="text-sm text-amber-500">Automatic activation did not work on this network. Try again on another Wi-Fi or mobile data.</p>}
    </>
  );

  const setupVideoUrl = (() => { const sv = parseContent(site.site_content).setup; return (isIos ? sv?.ios_video : sv?.android_video) || sv?.android_video || sv?.ios_video || ''; })();
  const SetupVideoCard = setupVideoUrl ? (
    <div className={`${card} mb-4`}>
      <div className="mb-2 text-sm font-black">How to set up (video)</div>
      <MediaView item={{ kind: 'video', url: setupVideoUrl }} className="w-full rounded-2xl bg-black/20" />
    </div>
  ) : null;
  const HomeTab = (
    <div className="mh-in">
      {vpnOnly ? (
        <div className="mb-4 overflow-hidden rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-5 text-center shadow-[var(--shadow)]">
          <div className="text-left"><div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">MaheHub VPN</div><div className="text-sm font-black">Your VPN account is saved on this phone</div></div>
          <button
            aria-label={wgUp ? 'Disconnect VPN' : 'Connect VPN'}
            disabled={wgBusy === 'toggle'}
            onClick={() => { tap(); if (WEB) wgWebOpen(vpnConf); else wgToggle(); }}
            className={`mx-auto mt-6 grid h-44 w-44 place-items-center rounded-full text-white transition active:scale-95 disabled:opacity-60 ${wgUp ? 'bg-gradient-to-br from-emerald-400 to-green-600 shadow-[0_0_0_10px_rgba(16,185,129,0.15),0_18px_40px_rgba(16,185,129,0.45)]' : 'bg-gradient-to-br from-sky-400 to-indigo-600 shadow-[0_0_0_10px_rgba(99,102,241,0.15),0_18px_40px_rgba(79,70,229,0.45)]'}`}
          >
            <span className="flex flex-col items-center gap-2"><Power className="h-16 w-16" strokeWidth={2.4} /><span className="text-sm font-black tracking-wide">{wgBusy === 'toggle' ? 'Please wait…' : wgUp ? 'CONNECTED' : 'TAP TO CONNECT'}</span></span>
          </button>
          <div className="mt-4 text-xs font-semibold text-[var(--mut)]">{wgMsg || (wgUp ? 'Tap the button to disconnect.' : 'Allow the VPN permission the first time.')}</div>
          <button className="mt-4 text-xs font-bold text-rose-500" onClick={() => { tap(); removeVpn(); }}>Remove this VPN account</button>
        </div>
      ) : logged && info?.found && WEB ? (
        <div className="mb-4 overflow-hidden rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-5 text-center shadow-[var(--shadow)]">
          <div className="flex items-center justify-between gap-2 text-left">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">•••• {info.phone_hint}</div>
              <div className="text-sm font-black">{info.valid ? <><span className="text-lg">{info.days_left}</span> days left</> : 'Not active'} <span className="font-semibold text-[var(--mut)]">· ends {info.expiry_date}</span></div>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-black ${active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>{info.blocked ? 'blocked' : info.status}</span>
          </div>
          <button
            aria-label="Connect VPN"
            disabled={!active || wgBusy === 'web'}
            onClick={() => { tap(); wgWebOpen(); }}
            className="mx-auto mt-6 grid h-44 w-44 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_18px_50px_-8px_rgba(99,102,241,0.7)] transition active:scale-95 disabled:opacity-60"
          >
            <span className="flex flex-col items-center gap-2"><Power className="h-16 w-16" strokeWidth={2.4} /><span className="text-sm font-black tracking-wide">{wgBusy === 'web' ? 'Please wait…' : 'CONNECT VPN'}</span></span>
          </button>
          <div className="mt-4 text-xs font-semibold text-[var(--mut)]">{wgMsg || (active ? 'Sends your VPN to the WireGuard app. Switch it on there (first time only).' : 'Your subscription is not active. Please renew.')}</div>
          {active && <button className="mt-2 text-xs font-bold text-indigo-500" onClick={() => { tap(); wgQr(); }}>Show QR code instead</button>}
          {!active && <button className={`${primary} mt-3`} onClick={() => wa(waBd, `Hello, I want to renew.${idTxt}`)}><MessageCircle className="h-4 w-4" />Renew on WhatsApp</button>}
          {info.hostname && active && (
            <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--soft)] p-3 text-left">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--mut)]">Smart DNS</div>
              {isIos ? (
                <>
                  <div className="mt-1 text-xs text-[var(--mut)]">iPhone: install the DNS profile once. Safari downloads it, then Settings → Profile Downloaded → Install.</div>
                  <button className={`${primary} mt-3`} onClick={() => { tap(); dlProfile(); }}>Download DNS profile</button>
                </>
              ) : (
                <>
                  <div className="mt-1 break-all font-mono text-xs">{info.hostname}</div>
                  <button className={`${primary} mt-3`} onClick={() => copy(info.hostname || '', 'DNS hostname copied')}>Copy DNS</button>
                  <div className="mt-2 text-[11px] text-[var(--mut)]">Paste it in Settings → Network &amp; internet → Private DNS → “provider hostname” → Save.</div>
                </>
              )}
            </div>
          )}
          {!isIos && <button className={`${ghost} mt-3`} onClick={() => openLink(APK_URL)}>⬇ Get the Android app for one-tap connect</button>}
        </div>
      ) : logged && info?.found && isAnd ? (
        <div className="mb-4 overflow-hidden rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-5 text-center shadow-[var(--shadow)]">
          <div className="flex items-center justify-between gap-2 text-left">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">•••• {info.phone_hint}</div>
              <div className="text-sm font-black">{info.valid ? <><span className="text-lg">{info.days_left}</span> days left</> : 'Not active'} <span className="font-semibold text-[var(--mut)]">· ends {info.expiry_date}</span></div>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-black ${active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>{info.blocked ? 'blocked' : info.status}</span>
          </div>
          <button
            aria-label={wgUp ? 'Disconnect VPN' : 'Connect VPN'}
            disabled={!active || wgBusy === 'toggle'}
            onClick={() => { tap(); wgToggle(); }}
            className={`mx-auto mt-6 grid h-44 w-44 place-items-center rounded-full text-white transition active:scale-95 disabled:opacity-60 ${wgUp ? 'bg-gradient-to-br from-emerald-400 to-green-600 shadow-[0_0_0_10px_rgba(16,185,129,0.15),0_18px_40px_rgba(16,185,129,0.45)]' : 'bg-gradient-to-br from-sky-400 to-indigo-600 shadow-[0_0_0_10px_rgba(99,102,241,0.15),0_18px_40px_rgba(79,70,229,0.45)]'}`}
          >
            <span className="flex flex-col items-center gap-2"><Power className="h-16 w-16" strokeWidth={2.4} /><span className="text-sm font-black tracking-wide">{wgBusy === 'toggle' ? 'Please wait…' : wgUp ? 'CONNECTED' : 'TAP TO CONNECT'}</span></span>
          </button>
          <div className="mt-4 text-xs font-semibold text-[var(--mut)]">{wgMsg || (active ? (wgUp ? 'Tap the button to disconnect.' : 'Allow the VPN permission the first time.') : 'Your subscription is not active. Please renew.')}</div>
          {!active && <button className={`${primary} mt-3`} onClick={() => wa(waBd, `Hello, I want to renew.${idTxt}`)}><MessageCircle className="h-4 w-4" />Renew on WhatsApp</button>}
          {info.hostname && (
            <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--soft)] p-3 text-left">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--mut)]">Smart DNS</div>
              <div className="mt-1 break-all font-mono text-xs">{info.hostname}</div>
              <div className={`mt-3 flex items-center justify-between gap-3 rounded-2xl border p-3 ${dnsOn ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-[var(--line)] bg-[var(--card)]'}`}>
                <div className="min-w-0 text-left">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--mut)]">Private DNS</div>
                  <div className={`text-sm font-black ${dnsOn ? 'text-emerald-500' : ''}`}>{dnsOn ? 'ON (Connected)' : 'OFF (Automatic)'}</div>
                </div>
                <button
                  aria-label={dnsOn ? 'Turn Private DNS off' : 'Turn Private DNS on'}
                  disabled={dnsBusy}
                  onClick={() => { tap(); dnsToggle(); }}
                  className={`relative h-9 w-16 shrink-0 rounded-full transition disabled:opacity-60 ${dnsOn ? 'bg-emerald-500' : 'bg-slate-400/60'}`}
                ><span className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-all ${dnsOn ? 'left-8' : 'left-1'}`} /></button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className={ghost} onClick={() => copy(info.hostname || '', 'DNS hostname copied')}>Copy DNS</button>
                <button className={ghost} onClick={() => openLink('https://dnscheck.tools')}>Check DNS status</button>
              </div>
              <div className="mt-2 text-[11px] text-[var(--mut)]">{dnsSt?.canWrite ? 'One tap switches Private DNS on or off.' : 'First time: tap the switch and follow the steps (or use Set DNS manually).'}</div>
              {dnsSheet && (
                <div className="fixed inset-0 z-[120] flex items-end bg-black/50" onClick={() => setDnsSheet(false)}>
                  <div className="w-full rounded-t-3xl bg-[var(--card)] p-5 text-left shadow-2xl" onClick={(e) => e.stopPropagation()}>
                    <div className="text-base font-black">Turn on Private DNS</div>
                    <div className="mt-1 text-xs text-[var(--mut)]">Android only lets an app switch Private DNS after a one-time permission. Choose one:</div>
                    <div className="mt-3 rounded-2xl border border-[var(--line)] p-3">
                      <div className="text-sm font-black">Option A: Set it now (works on every phone)</div>
                      <div className="mt-1 text-xs text-[var(--mut)]">We copy your DNS and open Network settings. Open Private DNS → “provider hostname” → paste → Save.</div>
                      <button className={`${primary} mt-2`} onClick={() => { tap(); dnsManual(); }}>Copy DNS and open settings</button>
                    </div>
                    <div className="mt-3 rounded-2xl border border-[var(--line)] p-3">
                      <div className="text-sm font-black">Option B: One-tap switch (one-time setup with a PC)</div>
                      <div className="mt-1 text-xs text-[var(--mut)]">Turn on USB debugging, connect to a PC, run this command once, then reopen the app:</div>
                      <div className="mt-2 break-all rounded-xl bg-[var(--soft)] p-2 font-mono text-[11px]">adb shell pm grant com.mahehub.app android.permission.WRITE_SECURE_SETTINGS</div>
                      <button className={`${ghost} mt-2`} onClick={() => copy('adb shell pm grant com.mahehub.app android.permission.WRITE_SECURE_SETTINGS', 'Command copied')}>Copy command</button>
                    </div>
                    <button className={`${ghost} mt-3`} onClick={() => setDnsSheet(false)}>Close</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
      <div className="relative mb-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-xl shadow-indigo-500/30">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-cyan-300/20 blur-2xl" />
        {logged && info?.found ? (
          <div className="relative">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-white/80">Welcome back •••• {info.phone_hint}</div>
              <span className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold backdrop-blur">{info.blocked ? 'blocked' : info.status}</span>
            </div>
            <div className="mt-3 text-4xl font-black leading-none">{info.valid ? info.days_left : 0}<span className="ml-2 text-lg font-bold text-white/80">days left</span></div>
            <div className="mt-1 text-xs text-white/75">Expires {info.expiry_date}</div>
            {info.per_customer
              ? <div className="mt-5 rounded-2xl bg-white/20 px-4 py-3 text-center text-sm font-bold backdrop-blur">✓ Works on any Wi-Fi or mobile data</div>
              : <>
            <button className="mh-press mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-sm font-black text-indigo-700 disabled:opacity-70" disabled={!active || auto === 'busy'} onClick={() => { tap(); activate(token); }}>
              <Zap className="h-4 w-4" />{auto === 'busy' ? 'Activating…' : 'Activate this network'}
            </button>
            {auto === 'ok' && <div className="mt-2 text-center text-xs font-semibold text-white/90">✓ Active</div>}
              </>}
          </div>
        ) : (
          <div className="relative">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur"><Sparkles className="h-3.5 w-3.5" />Smart DNS · Made for Bangladeshis abroad</div>
            <h1 className="text-[26px] font-black leading-tight">{site.store_headline || 'Use bKash, Nagad and WhatsApp calling from abroad'}</h1>
            <p className="mt-2 text-sm text-white/80">{site.store_subline || 'No VPN app. Made for Bangladeshis in Saudi Arabia, Malaysia and the Gulf.'}</p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button className="mh-press rounded-2xl bg-white px-3 py-3.5 text-sm font-black text-indigo-700" onClick={() => go('account')}>Start free trial</button>
              <button className="mh-press rounded-2xl border border-white/40 bg-white/10 px-3 py-3.5 text-sm font-bold backdrop-blur" onClick={() => go('account')}>I have my link</button>
            </div>
          </div>
        )}
      </div>
      )}

      <div className="mb-3 space-y-3">{notices.slice(0, 2).map((n) => (<NoticeCard key={n.id} kind={n.kind} title={n.title} body={n.body} />))}</div>

      <ServicesGrid sc={parseContent(site.site_content)} dark={theme === 'dark'} onLink={(u) => openLink(u)} />
      <PromoStrip sc={parseContent(site.site_content)} dark={theme === 'dark'} onLink={(u) => openLink(u)} />
      {SetupVideoCard}

      {(() => {
        // sections (text, images, videos, galleries, offers) made by the admin in the Website Editor show here too
        const sc = parseContent(site.site_content);
        const ids = orderedIds(sc);
        const blocks = (sc.custom || []).filter((c) => ids.includes(c.id));
        if (!blocks.length) return null;
        return <div className="mb-4 space-y-6 [&_section]:!px-0">{blocks.map((c) => (<CustomBlock key={c.id} c={c} dark={theme === 'dark'} />))}</div>;
      })()}

      <div className={card}>
        <div className="mb-3 text-sm font-black">Works with</div>
        <div className="flex flex-wrap gap-2">
          {BRANDS.map((b) => <span key={b} className="inline-flex items-center gap-1 rounded-full bg-[var(--soft)] px-3 py-1.5 text-xs font-bold"><span className="text-emerald-500">✓</span>{b}</span>)}
        </div>
      </div>

      {!((logged && info?.found) || vpnOnly) && (<>
      {!isIos && (
        <>
          <div className="mb-2 mt-2 px-1 text-lg font-black">Expat package rates</div>
          {plans.map((p) => (
            <div key={p.label} className={`${card} ${p.hot ? '!border-indigo-400 ring-2 ring-indigo-400/30' : ''}`}>
              <div className="flex items-start justify-between">
                <div><div className="font-black">{p.label}</div>{p.note && <div className="mt-0.5 text-xs text-[var(--mut)]">{p.note}</div>}</div>
                <div className="text-right"><div className="text-2xl font-black">{p.price}</div>{p.hot && <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-[10px] font-black text-white">POPULAR</span>}</div>
              </div>
              <button className={`${p.hot ? primary : ghost} mt-3`} onClick={() => wa(waBd, `Hello, I want the ${p.label} plan (${p.price}).${idTxt}`)}><MessageCircle className="h-4 w-4" />Order on WhatsApp</button>
            </div>
          ))}
          <p className="mb-4 text-center text-xs text-[var(--mut)]">Pay by bKash or Nagad. Your account is activated after payment.</p>
        </>
      )}

      <div className="mb-2 mt-2 px-1 text-lg font-black">How it works</div>
      <div className={card}>
        {STEPS.map((s, i) => (
          <div key={s.t} className={`flex gap-3 ${i ? 'mt-4' : ''}`}>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-sm font-black text-white">{i + 1}</div>
            <div><div className="text-sm font-black">{s.t}</div><div className="mt-0.5 text-xs text-[var(--mut)]">{s.d}</div></div>
          </div>
        ))}
      </div>

      <div className="mb-2 px-1 text-lg font-black">Why MaheHub</div>
      <div className="mb-4 grid grid-cols-2 gap-3">
        {WHY.map((w) => (
          <div key={w.t} className="rounded-3xl border border-[var(--line)] bg-[var(--card)] p-4 shadow-[var(--shadow)]">
            <ShieldCheck className="mb-2 h-5 w-5 text-indigo-500" />
            <div className="text-sm font-black">{w.t}</div><div className="mt-1 text-[11px] leading-snug text-[var(--mut)]">{w.d}</div>
          </div>
        ))}
      </div>

      <div className="mb-2 px-1 text-lg font-black">Questions</div>
      <div className={`${card} !p-2`}>
        {FAQ.map(([q, a], i) => (
          <div key={q} className={i ? 'border-t border-[var(--line)]' : ''}>
            <button className="flex w-full items-center justify-between gap-3 px-3 py-3.5 text-left text-sm font-bold" onClick={() => { tap(); setFaqOpen(faqOpen === i ? -1 : i); }}>
              {q}<ChevronDown className={`h-4 w-4 shrink-0 text-[var(--mut)] transition-transform ${faqOpen === i ? 'rotate-180' : ''}`} />
            </button>
            {faqOpen === i && <p className="px-3 pb-4 text-xs leading-relaxed text-[var(--mut)]">{a}</p>}
          </div>
        ))}
      </div>
      </>)}
    </div>
  );

  const LoginForm = <LoginCard onToken={(t) => { saveToken(t); setTab('home'); }} onVpn={(c) => { saveVpn(c); setTab('home'); }} />;

  const AccountTab = (
    <div className="mh-in">
      {!logged && LoginForm}
      {logged && loading && !info && (<><div className="mh-skel mb-4 h-32 rounded-3xl" /><div className="mh-skel mb-4 h-24 rounded-3xl" /></>)}
      {logged && info && !info.found && (
        <div className={card}>
          <div className="mb-1 font-black">Account not found</div>
          <p className="mb-3 text-sm text-[var(--mut)]">This link is invalid or has been replaced. Please log in again with your new link.</p>
          <button className={primary} onClick={logout}>Log in again</button>
        </div>
      )}
      {logged && info?.found && (
        <>
          <div className={card}>
            <div className="flex items-center justify-between">
              <div className="text-sm text-[var(--mut)]">Account •••• {info.phone_hint}</div>
              <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${info.valid ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>{info.blocked ? 'blocked' : info.status}</span>
            </div>
            <div className="mt-3 text-3xl font-black">{info.valid ? `${info.days_left} days left` : 'Not active'}</div>
            <div className="mt-1 text-sm text-[var(--mut)]">Expires: <b className="text-[var(--ink)]">{info.expiry_date}</b></div>
          </div>
          {info.code && (
            <button type="button" onClick={() => copy(info.code!, 'Customer ID copied')} className={`${card} mh-press block w-full text-center`}>
              <div className="text-xs text-[var(--mut)]">Your customer ID · tap to copy</div>
              <div className="my-1 font-mono text-3xl font-black tracking-[0.25em] text-emerald-500">{info.code}</div>
              <p className="text-xs text-[var(--mut)]">{info.valid ? 'Send this ID to support on WhatsApp when you want to renew.' : 'Send this ID to support on WhatsApp to activate your subscription.'}</p>
            </button>
          )}
          {info.valid ? (
            <div className={card}>
              <div className="mb-2 font-black">{info.per_customer ? 'Network' : 'Network activation'}</div>
              {info.per_customer ? (<>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-500"><CheckCircle2 className="h-4 w-4" />Works on any Wi-Fi or mobile data. Nothing to activate.</p>
              <p className="mt-2 text-xs text-amber-500">Check that Private DNS shows exactly <b className="break-all">{info.hostname}</b>. If you saved an older hostname (for example dns.mahehub.com), replace it with this one.</p>
              </>) : (<>
              <AutoNote />
              <button className={`${ghost} mt-3`} disabled={auto === 'busy'} onClick={() => { tap(); activate(token); }}>Activate this network</button>
              </>)}
            </div>
          ) : (
            <div className={card}><p className="text-sm text-[var(--mut)]">{info.blocked ? 'Your access is blocked. Please contact support.' : 'Your subscription is not active. Please renew with support.'}</p>
              <button className={`${primary} mt-3`} onClick={() => wa(waBd, `Hello, I want to renew.${idTxt}`)}><MessageCircle className="h-4 w-4" />Renew on WhatsApp</button></div>
          )}
          <button className="flex w-full items-center justify-center gap-2 py-3 text-sm text-[var(--mut)]" onClick={logout}><LogOut className="h-4 w-4" />Log out</button>
          <div className="pb-2 text-center text-[10px] text-[var(--mut)]">App build 17-Nov-2026 · WireGuard save v3</div>
        </>
      )}
    </div>
  );

  const SetupTab = (
    <div className="mh-in">
      {SetupVideoCard}
      {logged && info?.found && info.valid ? (
        <>
          {isIos ? (
            <div className={card}>
              <div className="mb-1 font-black">1. Install DNS profile</div>
              <p className="mb-3 text-sm text-[var(--mut)]">Tap the button. Safari opens and downloads the profile. Then go to Settings → “Profile Downloaded” → Install.</p>
              <button className={primary} onClick={() => (WEB ? dlProfile() : openLink(`${BASE}?t=${encodeURIComponent(token)}&download=profile`))}>Download profile</button>
            </div>
          ) : (
            <div className={card}>
              <div className="mb-1 font-black">1. Private DNS</div>
              <p className="mb-3 text-sm text-[var(--mut)]">Copy the hostname, then go to Settings → Network &amp; internet → Private DNS → “Private DNS provider hostname”, paste it and save.</p>
              <button className={primary} onClick={() => copy(info.hostname || '', 'Hostname copied')}>Copy DNS hostname</button>
              <div className="mt-2 break-all text-center text-xs text-[var(--mut)]">{info.hostname}</div>
            </div>
          )}
          <div className={card}>
            <div className="mb-1 font-black">{info.per_customer ? '2. Network' : '2. Activate your network'}</div>
            {info.per_customer ? (<>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-500"><CheckCircle2 className="h-4 w-4" />Works on any Wi-Fi or mobile data. Nothing to activate.</p>
              <p className="mt-2 text-xs text-amber-500">Check that Private DNS shows exactly <b className="break-all">{info.hostname}</b>. If you saved an older hostname (for example dns.mahehub.com), replace it with this one.</p>
            </>) : (<>
            <p className="mb-3 text-sm text-[var(--mut)]">Tap activate while you are on the Wi-Fi or mobile data you will use.</p>
            <AutoNote />
            <button className={`${ghost} mt-3`} disabled={auto === 'busy'} onClick={() => { tap(); activate(token); }}>Activate this network</button>
            </>)}
          </div>
          <div className={card}>
            <div className="mb-1 font-black">3. WireGuard (full VPN, optional)</div>
            <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-[var(--mut)]">
              <li>Install the <b>WireGuard</b> app from the {isIos ? 'App Store' : 'Play Store'}.</li>
              <li>Tap <b>Send to WireGuard</b>, choose WireGuard in the list, then Allow and switch the tunnel on.</li>
              <li>Or tap <b>Show QR code</b> on another phone/computer and scan it from WireGuard (+ → Scan from QR code).</li>
            </ol>
            <p className="mb-3 text-xs text-[var(--mut)]">Keep this config private. It works on one phone only.</p>
            <div className="space-y-2">
              {isAnd && <button className={`${wgUp ? 'w-full rounded-2xl bg-rose-600 px-4 py-4 text-base font-black text-white' : primary} disabled:opacity-70`} disabled={!!wgBusy} onClick={wgToggle}>{wgBusy === 'toggle' ? 'Please wait…' : wgUp ? '⏻ Disconnect VPN' : '⏻ Connect VPN (one tap)'}</button>}
              <button className={ghost} onClick={() => openLink(isIos ? 'https://apps.apple.com/app/wireguard/id1441195209' : 'https://play.google.com/store/apps/details?id=com.wireguard.android')}>1. Get the WireGuard app ({isIos ? 'App Store' : 'Play Store'})</button>
              <button className={primary} disabled={!!wgBusy} onClick={isAnd ? wgDirect : WEB ? () => wgWebOpen() : wgShare}>{wgBusy === 'direct' || wgBusy === 'share' || wgBusy === 'web' ? 'Please wait…' : WEB ? 'Send VPN to WireGuard' : 'Open in WireGuard'}</button>
              {isAnd && <button className={ghost} disabled={!!wgBusy} onClick={wgSave}>{wgBusy === 'save' ? 'Please wait…' : 'Save file to phone'}</button>}
              <button className={ghost} disabled={!!wgBusy} onClick={wgQr}>{wgBusy === 'qr' ? 'Please wait…' : 'Show QR code'}</button>
            </div>
            {wgMsg && <div className="mt-3 text-center text-xs text-amber-500">{wgMsg}</div>}
          </div>
        </>
      ) : (
        <div className={card}>
          <div className="mb-1 font-black">{logged ? 'Subscription not active' : 'Log in first'}</div>
          <p className="mb-3 text-sm text-[var(--mut)]">{logged ? 'Setup is available once your subscription is active.' : 'Log in with your link or start a free trial to see your setup steps.'}</p>
          <button className={primary} onClick={() => go('account')}>Go to Account</button>
        </div>
      )}
    </div>
  );

  const ServicesTab = (() => {
    const sc = parseContent(site.site_content);
    const ids = orderedIds(sc);
    const blocks = (sc.custom || []).filter((c) => ids.includes(c.id));
    const hasGrid = !!(sc.services && sc.services.on !== false && (sc.services.items || []).length);
    return (
      <div className="mh-in">
        <ServicesGrid sc={sc} dark={theme === 'dark'} onLink={(u) => openLink(u)} />
        <PromoStrip sc={sc} dark={theme === 'dark'} onLink={(u) => openLink(u)} />
        {blocks.length > 0 && <div className="mb-4 space-y-6 [&_section]:!px-0">{blocks.map((c) => (<CustomBlock key={c.id} c={c} dark={theme === 'dark'} />))}</div>}
        {!hasGrid && !blocks.length && <div className={card}><div className="font-black">More services are coming soon</div><p className="mt-1 text-sm text-[var(--mut)]">Ask support on WhatsApp about SIM, NID, passport and other services.</p><button className={`${primary} mt-3`} onClick={() => wa(waBd, `Hello MaheHub, I want to know about your other services.${idTxt}`)}><MessageCircle className="h-4 w-4" />Ask on WhatsApp</button></div>}
      </div>
    );
  })();

  const MoreTab = (() => {
    const Row = ({ icon, color, label, sub, onClick }: { icon: React.ReactNode; color: string; label: string; sub?: string; onClick: () => void }) => (
      <button onClick={() => { tap(); onClick(); }} className="mh-press flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-[var(--soft)]">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color}`}>{icon}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-black">{label}</span>{sub && <span className="block truncate text-xs text-[var(--mut)]">{sub}</span>}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--mut)]" />
      </button>
    );
    return (
      <div className="mh-in">
        {(() => {
          const nums: [string, string, string][] = [
            ['Bangladesh', waBd, 'Hello MaheHub BD Support.'],
            ['Bangladesh 2', site.support_whatsapp_bd2 || '8801862322427', 'Hello MaheHub BD Support.'],
            ['Malaysia', waMy, 'Hello MaheHub Malaysia Support.'],
          ];
          const pretty = (n: string) => '+' + n;
          const Tile = ({ k, icon, color, title, sub, onClick }: { k: string; icon: React.ReactNode; color: string; title: string; sub: string; onClick: () => void }) => (
            <button onClick={() => { tap(); onClick(); }} className={`mh-press flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left ${supOpen === k ? 'border-indigo-500 bg-indigo-500/10' : 'border-[var(--line)] bg-[var(--card)]'}`}>
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}>{icon}</span>
              <span><span className="block text-sm font-black">{title}</span><span className="block text-[11px] text-[var(--mut)]">{sub}</span></span>
            </button>
          );
          return (
            <div className="mb-3">
              <div className="mb-3 rounded-3xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 p-5 text-white shadow-[var(--shadow)]">
                <div className="text-lg font-black">How can we help?</div>
                <div className="mt-1 text-xs opacity-90">Real people, Bangla and English. Pick a way to reach us.</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Tile k="wa" icon={<MessageCircle className="h-5 w-5" />} color="bg-emerald-500/15 text-emerald-500" title="WhatsApp" sub="Chat with support" onClick={() => setSupOpen(supOpen === 'wa' ? '' : 'wa')} />
                <Tile k="call" icon={<Phone className="h-5 w-5" />} color="bg-sky-500/15 text-sky-500" title="Call" sub="Speak to us" onClick={() => setSupOpen(supOpen === 'call' ? '' : 'call')} />
                <Tile k="mail" icon={<Mail className="h-5 w-5" />} color="bg-indigo-500/15 text-indigo-500" title="Email" sub={supportEmail} onClick={() => openLink(`mailto:${supportEmail}`)} />
                <Tile k="tg" icon={<Send className="h-5 w-5" />} color="bg-sky-500/15 text-sky-500" title="Telegram" sub="Updates channel" onClick={() => openLink(tgUrl)} />
                <Tile k="fb" icon={<Facebook className="h-5 w-5" />} color="bg-blue-500/15 text-blue-500" title="Facebook" sub="Our page" onClick={() => openLink(fbUrl)} />
                <Tile k="yt" icon={<Youtube className="h-5 w-5" />} color="bg-rose-500/15 text-rose-500" title="YouTube" sub="Video guides" onClick={() => openLink(ytUrl)} />
                <Tile k="tt" icon={<span className="text-base font-black">♪</span>} color="bg-fuchsia-500/15 text-fuchsia-500" title="TikTok" sub="Follow us" onClick={() => openLink(ttUrl)} />
              </div>
              {supOpen === 'wa' && (
                <div className={`${card} mt-3 !p-2`}>
                  {nums.map(([n, v, msg]) => (
                    <Row key={v} icon={<MessageCircle className="h-5 w-5" />} color="bg-emerald-500/15 text-emerald-500" label={`WhatsApp ${n}`} sub={pretty(v)} onClick={() => wa(v, `${msg}${idTxt}`)} />
                  ))}
                </div>
              )}
              {supOpen === 'call' && (
                <div className={`${card} mt-3 !p-2`}>
                  {nums.map(([n, v]) => (
                    <div key={v} className="flex items-center gap-2 px-2 py-2">
                      <span className="min-w-0 flex-1"><span className="block text-sm font-black">{n}</span><span className="block text-xs text-[var(--mut)]">{pretty(v)}</span></span>
                      <button className="mh-press rounded-xl bg-sky-500/15 px-3 py-2 text-xs font-black text-sky-500" onClick={() => { tap(); openLink(`tel:+${v}`); }}>Call</button>
                      <button className="mh-press rounded-xl bg-[var(--soft)] px-3 py-2 text-xs font-black" onClick={() => copy(`+${v}`, 'Number copied')}>Copy</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
        <div className={card}>
          <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">Appearance</div>
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--soft)] p-1 text-sm font-bold">
            {(['light', 'dark'] as Theme[]).map((t) => (
              <button key={t} onClick={() => { tap(); changeTheme(t); }} className={`mh-press flex items-center justify-center gap-2 rounded-xl py-3 ${theme === t ? 'bg-[var(--card)] text-indigo-500 shadow' : 'text-[var(--mut)]'}`}>
                {t === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{t === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
        </div>
        <div className={`${card} !p-2`}>
          <div className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">Legal</div>
          {LEGAL.map(([t, u]) => (
            <Row key={t} icon={<FileText className="h-5 w-5" />} color="bg-slate-500/15 text-slate-500" label={t} onClick={() => openLink(SITE.replace(/\/$/, '') + u)} />
          ))}
        </div>
        {!WEB && <button className={`${ghost} mb-3`} onClick={() => openLink(SITE)}><Globe className="h-4 w-4" />Open website</button>}
        <p className="pb-2 text-center text-[11px] text-[var(--mut)]">MaheHub · {WEB ? 'Website' : isIos ? 'iOS app' : 'Android app'}</p>
      </div>
    );
  })();

  const titles: Record<Tab, string> = { home: 'MaheHub', account: 'Account', setup: 'Setup', reseller: 'Reseller', more: 'More', admin: 'Admin', services: 'Services' };

  return (
    <div style={vars} className="relative flex h-[100dvh] flex-col bg-[var(--bg)] text-[var(--ink)]">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <header className={`items-center justify-between px-5 pb-2 ${tab === 'reseller' || tab === 'admin' ? 'hidden' : 'flex'}`} style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)' }}>
        <div className="flex items-center gap-2.5">
          <button aria-label="Menu" className="mh-press -ml-2 rounded-xl p-2 text-[var(--ink)]" onClick={() => { tap(); setDrawer(true); }}><Menu className="h-6 w-6" /></button>
          <img src="/icon-512.png" alt="MaheHub" className="h-10 w-10 rounded-xl" />
          <div>
            <div className="text-lg font-black leading-none">{titles[tab]}</div>
            {tab === 'home' && <div className="mt-0.5 text-[10px] font-bold tracking-[0.2em] text-indigo-500">SMART DNS</div>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button aria-label="Refresh" className="mh-press rounded-xl p-2.5 text-[var(--mut)]" onClick={() => { tap(); refreshSite(); if (token) loadInfo(token); say('Refreshed'); }}><RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} /></button>
          <button aria-label="Theme" className="mh-press rounded-xl p-2.5 text-[var(--mut)]" onClick={() => { tap(); changeTheme(theme === 'dark' ? 'light' : 'dark'); }}>{theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</button>
          <button aria-label="Login and logout" className={`mh-press rounded-xl p-2.5 ${logged || staff ? 'text-indigo-500' : 'text-[var(--mut)]'}`} onClick={() => { tap(); setAcct(!acct); }}><UserCircle className="h-6 w-6" /></button>
        </div>
      </header>
      {drawer && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/50" onClick={() => setDrawer(false)} />
          <aside className="fixed bottom-0 left-0 top-0 z-[70] flex w-[78%] max-w-xs flex-col overflow-y-auto bg-[var(--card)] shadow-2xl" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 14px)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
            <div className="flex items-center justify-between px-5 pb-3">
              <div className="flex items-center gap-3"><img src="/icon-512.png" alt="" className="h-10 w-10 rounded-xl" /><div><div className="font-black leading-none">MaheHub</div><div className="mt-1 text-[10px] font-bold tracking-[0.2em] text-indigo-500">SMART DNS</div></div></div>
              <button aria-label="Close menu" className="mh-press rounded-xl p-2 text-[var(--mut)]" onClick={() => setDrawer(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="px-3">
              {([
                ['Home', <Home key="1" className="h-5 w-5" />, () => go('home')],
                ['Account', <User key="2" className="h-5 w-5" />, () => go('account')],
                ['Setup guide', <Settings key="3" className="h-5 w-5" />, () => go('setup')],
                ...(WEB ? ([['Reseller / Admin login', <Briefcase key="4" className="h-5 w-5" />, () => onReseller?.()], ['Back to website', <Globe key="4b" className="h-5 w-5" />, () => onBack?.()]] as [string, React.ReactNode, () => void][]) : ([['Reseller panel', <Briefcase key="4" className="h-5 w-5" />, () => go('reseller')]] as [string, React.ReactNode, () => void][])),
                ['More', <MoreHorizontal key="5" className="h-5 w-5" />, () => go('more')],
              ] as [string, React.ReactNode, () => void][]).map(([l, ic, fn]) => (
                <button key={l} onClick={() => { setDrawer(false); fn(); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-indigo-500">{ic}</span>{l}</button>
              ))}
            </div>
            <div className="mx-5 my-3 border-t border-[var(--line)]" />
            <div className="px-3">
              <div className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">Support</div>
              <button onClick={() => { setDrawer(false); wa(waBd, `Hello MaheHub Support.${idTxt}`); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-emerald-500"><MessageCircle className="h-5 w-5" /></span>WhatsApp Bangladesh</button>
              <button onClick={() => { setDrawer(false); wa(waMy, `Hello MaheHub Malaysia Support.${idTxt}`); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-emerald-500"><MessageCircle className="h-5 w-5" /></span>WhatsApp Malaysia</button>
              <button onClick={() => { setDrawer(false); openLink(tgUrl); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-sky-500"><Send className="h-5 w-5" /></span>Telegram</button>
            </div>
            <div className="mx-5 my-3 border-t border-[var(--line)]" />
            <div className="px-3 pb-4">
              <button onClick={() => { tap(); changeTheme(theme === 'dark' ? 'light' : 'dark'); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-indigo-500">{theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}</span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
              {!WEB && <button onClick={() => { setDrawer(false); openLink(SITE); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold hover:bg-[var(--soft)]"><span className="text-indigo-500"><Globe className="h-5 w-5" /></span>Open website</button>}
              {logged && <button onClick={() => { setDrawer(false); logout(); }} className="mh-press flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-rose-500 hover:bg-rose-500/10"><LogOut className="h-5 w-5" />Customer log out</button>}
            </div>
          </aside>
        </>
      )}
      {acct && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAcct(false)} />
          <div className="absolute right-4 z-50 w-64 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-2 shadow-2xl" style={{ top: 'calc(env(safe-area-inset-top) + 58px)' }}>
            <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">Customer</div>
            {logged
              ? <>
                  <div className="px-3 pb-1 text-xs text-[var(--mut)]">Logged in{info?.phone_hint ? ` •••• ${info.phone_hint}` : ''}</div>
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-rose-500 hover:bg-rose-500/10" onClick={() => { setAcct(false); logout(); }}><LogOut className="h-4 w-4" />Customer logout</button>
                </>
              : <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-[var(--soft)]" onClick={() => { setAcct(false); go('account'); }}><User className="h-4 w-4" />Customer login</button>}
            <div className="my-1 border-t border-[var(--line)]" />
            <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">Reseller / Admin</div>
            {WEB ? <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-[var(--soft)]" onClick={() => { setAcct(false); onReseller?.(); }}><Briefcase className="h-4 w-4" />Reseller / Admin login</button> : staff
              ? <>
                  <div className="truncate px-3 pb-1 text-xs text-[var(--mut)]">{staff}</div>
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-[var(--soft)]" onClick={() => { setAcct(false); go('reseller'); }}><Briefcase className="h-4 w-4" />Open panel</button>
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-rose-500 hover:bg-rose-500/10" onClick={async () => { setAcct(false); await supabase.auth.signOut(); setTab('home'); }}><LogOut className="h-4 w-4" />Reseller / Admin logout</button>
                </>
              : <>
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-[var(--soft)]" onClick={() => { setAcct(false); go('reseller'); }}><Briefcase className="h-4 w-4" />Reseller login</button>
                  <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold hover:bg-[var(--soft)]" onClick={() => { setAcct(false); go('admin'); }}><ShieldCheck className="h-4 w-4" />Admin login</button>
                </>}
          </div>
        </>
      )}

      <main ref={mainRef} className={`mh-scroll flex-1 overflow-y-auto px-4 pb-8 ${tab === 'reseller' || tab === 'admin' ? 'pt-0' : 'pt-2'}`}>
        <div className={`mx-auto w-full ${tab === 'reseller' || tab === 'admin' ? 'max-w-3xl' : 'max-w-md'}`} key={tab}>
          {tab === 'home' && HomeTab}
          {tab === 'account' && AccountTab}
          {tab === 'setup' && SetupTab}
          {tab === 'more' && MoreTab}
          {tab === 'services' && ServicesTab}
          {tab === 'admin' && <div className="-mx-4"><ResellerPanel adminOnly initialDark={theme === 'dark'} onLogout={() => go('more')} onStorefront={() => go('home')} /></div>}
          {tab === 'reseller' && <div className="-mx-4"><ResellerPanel initialDark={theme === 'dark'} onLogout={() => go('home')} onStorefront={() => go('home')} /></div>}
        </div>
      </main>

      <nav className="border-t border-[var(--line)] backdrop-blur-xl" style={{ background: 'var(--glass)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-md px-2 pt-1.5">
          {tabs.map(([id, label, icon]) => (
            <button key={id} onClick={() => go(id)} className="mh-press flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[10.5px] font-bold">
              <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${tab === id || (id === 'more' && tab === 'admin') ? 'bg-indigo-500/15 text-indigo-500' : 'text-[var(--mut)]'}`}>{icon}</span>
              <span className={tab === id || (id === 'more' && tab === 'admin') ? 'text-indigo-500' : 'text-[var(--mut)]'}>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {!popupDone && <PopupNotice popup={parseContent(site.site_content).popup} dark={theme === 'dark'} onClose={() => setPopupDone(true)} onLink={(u) => openLink(u)} />}
      {(() => {
        const latest = (site.app_latest_version || '').trim();
        const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
        if (!latest || !appVer || updDismissed || !newer(latest, appVer)) return null;
        return (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/55 p-6">
            <div className="w-full max-w-sm rounded-3xl border border-[var(--line)] bg-[var(--card)] p-6 text-center shadow-2xl">
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-indigo-500/15 text-indigo-500"><Sparkles className="h-6 w-6" /></div>
              <div className="text-lg font-black">Update available</div>
              <p className="mt-1 text-sm text-[var(--mut)]">A new version ({latest}) of MaheHub is ready. Please update to get the latest features.</p>
              <div className="mt-4 grid gap-2">
                <button className={primary} onClick={() => openLink(site.app_update_url || SITE)}>Update now</button>
                <button className="py-2 text-sm text-[var(--mut)]" onClick={() => setUpdDismissed(true)}>Later</button>
              </div>
            </div>
          </div>
        );
      })()}
      {toast && <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 mx-auto w-fit rounded-full bg-black/85 px-4 py-2 text-xs font-bold text-white">{toast}</div>}
      {qr && <QrModal title={info?.phone_hint ? `•••• ${info.phone_hint}` : 'WireGuard'} text={qr} onClose={() => setQr('')} style={vars} />}
    </div>
  );
}

function LoginCard({ onToken, onVpn }: { onToken: (t: string) => void; onVpn: (conf: string) => void }) {
  const [pendCode, setPendCode] = useState('');
  const [pendPhone, setPendPhone] = useState('');
  const [waNum, setWaNum] = useState('8801614082537');
  useEffect(() => { supabase.from('app_settings').select('value').eq('key', 'support_whatsapp_bd').maybeSingle().then(({ data }) => { if (data?.value) setWaNum(String(data.value)); }); }, []);
  const [mode, setMode] = useState<'phone' | 'new' | 'link' | 'vpn'>('phone');
  const [vconf, setVconf] = useState('');
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function paste() {
    try { const { Clipboard } = await import('@capacitor/clipboard'); const { value } = await Clipboard.read(); if (value) { setLink(value); return; } } catch { /* ignore */ }
    try { const t = await navigator.clipboard.readText(); if (t) setLink(t); } catch { /* ignore */ }
  }
  function loginLink() {
    const t = tokenFromText(link);
    if (!t) return setErr('Paste the full link your seller sent you.');
    onToken(t);
  }
  async function loginPhone() {
    setErr('');
    const ph = cleanPhone(phone);
    const cd = code.replace(/\s/g, '');
    if (!ph && !cd) return setErr('Enter your phone number or your 6-digit customer ID.');
    if (ph && !/^[1-9][0-9]{7,14}$/.test(ph)) return setErr('Enter your phone number with country code, without +. Example: 8801712345678');
    if (cd && !/^[A-Za-z0-9]{6}$/.test(cd)) return setErr('The customer ID has 6 digits.');
    setBusy(true);
    try {
      const r = await fetch(LOGIN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(WEB ? { phone: ph, code: cd, web: true } : { phone: ph, code: cd, device: await getDeviceId() }) });
      const d = await r.json().catch(() => ({ ok: false, error: 'server_error' }));
      if (d?.ok && d.token) { onToken(d.token); return; }
      setErr(d?.error === 'not_found' ? 'Phone number or customer ID is not correct.'
        : d?.error === 'need_id' ? 'Please also enter your 6-digit customer ID.'
        : d?.error === 'device_locked' ? 'This account is locked to another phone. Please ask support to unlock it.'
        : d?.error === 'use_link' ? 'This account has more than one allowed phone. Please use the "My link" tab and paste your customer link.'
        : d?.error === 'too_many' ? 'Too many tries. Please wait 30 minutes and try again.'
        : d?.error === 'invalid' ? 'Please check your phone number and customer ID.'
        : 'Could not log in right now. Please try again.');
    } catch { setErr('Could not connect. Please check your internet and try again.'); }
    setBusy(false);
  }
  async function trial() {
    setErr('');
    const ph = cleanPhone(phone);
    if (name.trim().length < 2) return setErr('Please enter your name');
    if (!/^[1-9][0-9]{7,14}$/.test(ph)) return setErr('Enter country code and number together, without +. Example: 966501234567, 8801712345678, 60123456789');
    setBusy(true);
    const { data, error } = await supabase.rpc('public_free_trial', WEB ? { p_name: name.trim(), p_phone: ph, p_manual: true } : { p_name: name.trim(), p_phone: ph, p_device: await getDeviceId(), p_manual: false });
    setBusy(false);
    if (data?.pending && data?.code) { setPendCode(String(data.code)); setPendPhone(ph); return; }
    if (error || !data?.token) return setErr(error?.message || 'Could not create the trial. Please try again.');
    onToken(data.token);
  }

  const tabBtn = (id: 'phone' | 'new' | 'link' | 'vpn', label: string) => (
    <button onClick={() => { setMode(id); setErr(''); }} className={`rounded-xl py-2.5 ${mode === id ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'text-[var(--mut)]'}`}>{label}</button>
  );

  return (
    <div className={card}>
      <div className="mb-1 text-xl font-black">Customer account</div>
      <p className="mb-4 text-xs text-[var(--mut)]">Log in with your phone number and customer ID, or start a free trial.</p>
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-2xl bg-[var(--soft)] p-1 text-[11px] font-black">
        {tabBtn('phone', 'Phone')}{tabBtn('new', 'Free trial')}{tabBtn('link', 'My link')}{tabBtn('vpn', 'VPN')}
      </div>
      <div className="space-y-3">
        {mode === 'phone' && (
          <>
            <input className={inp} inputMode="tel" placeholder="Phone number with country code, no +" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="text-center text-[11px] font-bold uppercase tracking-widest text-[var(--mut)]">or</div>
            <input className={`${inp} text-center font-mono text-lg tracking-[0.3em]`} inputMode="numeric" maxLength={6} placeholder="Customer ID (6 digits)" value={code} onChange={(e) => setCode(e.target.value)} />
            {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
            <button className={primary} disabled={busy} onClick={loginPhone}>{busy ? 'Please wait…' : 'Log in'}</button>
            <p className="text-center text-xs text-[var(--mut)]">Enter your phone number OR your customer ID (you can use both). Ask your seller if you do not know your ID. Your account works on one phone only.</p>
          </>
        )}
        {mode === 'link' && (
          <>
            <input className={inp} placeholder="Paste your link here" value={link} onChange={(e) => setLink(e.target.value)} autoCapitalize="off" autoCorrect="off" />
            <button className={ghost} onClick={paste}>Paste from clipboard</button>
            {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
            <button className={primary} onClick={loginLink}>Log in</button>
            <p className="text-center text-xs text-[var(--mut)]">Tip: if your seller sent you the link on WhatsApp, just tap it and this app opens.</p>
          </>
        )}
        {mode === 'vpn' && (
          <>
            <p className="text-xs text-[var(--mut)]">Bought a VPN (WireGuard) account? In your seller&apos;s panel tap <b>Copy config</b>, then paste it here. Or paste from the clipboard.</p>
            <textarea className={`${inp} h-32 font-mono text-[11px]`} placeholder={'[Interface]\nPrivateKey = …\n[Peer]\n…'} value={vconf} onChange={(e) => setVconf(e.target.value)} autoCapitalize="off" autoCorrect="off" />
            <button className={ghost} onClick={async () => { setErr(''); try { let t = ''; try { const { Clipboard } = await import('@capacitor/clipboard'); t = (await Clipboard.read()).value || ''; } catch { t = await navigator.clipboard.readText(); } if (t) setVconf(t); else setErr('Clipboard is empty. Copy the config first.'); } catch { setErr('Could not read the clipboard. Long-press the box and paste.'); } }}>Paste from clipboard</button>
            {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
            <button className={primary} onClick={() => {
              setErr('');
              const t = vconf.trim();
              if (!/\[Interface\]/i.test(t) || !/PrivateKey\s*=/i.test(t) || !/\[Peer\]/i.test(t)) return setErr('This does not look like a VPN config. Copy the full config from the panel (it starts with [Interface]).');
              onVpn(t);
            }}>Save VPN account</button>
            <p className="text-center text-[11px] text-[var(--mut)]">Your config is saved only on this phone. After saving, the Home screen shows the Connect button.</p>
          </>
        )}
        {mode === 'new' && pendCode && <TrialPending phone={pendPhone} code={pendCode} name={name.trim()} wa={waNum} onToken={onToken} onOpen={(u) => openLink(u)} />}
        {mode === 'new' && !pendCode && (
          <>
            <input className={inp} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={inp} inputMode="tel" placeholder="WhatsApp number with country code, no +" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {err && <div className="text-xs font-semibold text-rose-500">{err}</div>}
            <button className={primary} disabled={busy} onClick={trial}>{busy ? 'Please wait…' : 'Start free trial'}</button>
          </>
        )}
      </div>
    </div>
  );
}
