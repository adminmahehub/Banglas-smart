'use client';
import React from 'react';
import type { SiteContent } from '../lib/siteContent';

// "More Services" tiles (like the bKash super-app). The admin adds name + icon + link in the Website Editor.
export default function ServicesGrid({ sc, dark, onLink }: { sc: SiteContent; dark: boolean; onLink?: (url: string) => void }) {
  const s = sc.services;
  if (!s || s.on === false || !s.items || !s.items.length) return null;
  const open = (u: string) => { if (onLink) onLink(u); else window.open(u, '_blank', 'noopener,noreferrer'); };
  return (
    <section className="mb-5">
      <div className={`mb-3 px-1 text-lg font-black ${dark ? 'text-white' : 'text-slate-900'}`}>{s.title || 'More Services'}</div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {s.items.map((it, k) => (
          <button key={k} type="button" onClick={() => open(it.url)} className={`group flex flex-col items-center gap-2 rounded-3xl border p-3 text-center shadow-sm transition active:scale-95 ${dark ? 'border-slate-700/70 bg-gradient-to-b from-[#101a3d] to-[#0a122e]' : 'border-slate-200 bg-gradient-to-b from-white to-slate-50'}`}>
            {it.icon
              ? <img src={it.icon} alt="" loading="lazy" className="h-14 w-14 rounded-2xl object-cover shadow-md ring-2 ring-white/20" />
              : <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-2xl font-black text-white shadow-md">{it.name.slice(0, 1).toUpperCase()}</span>}
            <span className={`line-clamp-2 text-xs font-extrabold leading-tight ${dark ? 'text-slate-100' : 'text-slate-800'}`}>{it.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
