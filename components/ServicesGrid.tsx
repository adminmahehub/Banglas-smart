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
      <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
        {s.items.map((it, i) => (
          <button key={i} type="button" onClick={() => open(it.url)} className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition active:scale-95 ${dark ? 'border-slate-800 bg-[#0a122e]' : 'border-slate-200 bg-white'}`}>
            {it.icon
              ? <img src={it.icon} alt="" loading="lazy" className="h-11 w-11 rounded-xl object-cover" />
              : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-lg font-black text-white">{it.name.slice(0, 1).toUpperCase()}</span>}
            <span className={`line-clamp-2 text-[11px] font-bold leading-tight ${dark ? 'text-slate-200' : 'text-slate-700'}`}>{it.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
