'use client';
import React from 'react';
import type { SiteContent } from '../lib/siteContent';

// Posters / banners (for example visa offers). The admin adds pictures (and an optional link) in the Website Editor.
export default function PromoStrip({ sc, dark, onLink }: { sc: SiteContent; dark: boolean; onLink?: (url: string) => void }) {
  const p = sc.promos;
  if (!p || p.on === false || !p.items || !p.items.length) return null;
  const open = (u: string) => { if (onLink) onLink(u); else window.open(u, '_blank', 'noopener,noreferrer'); };
  return (
    <section className="mb-5">
      {p.title ? <div className={`mb-3 px-1 text-lg font-black ${dark ? 'text-white' : 'text-slate-900'}`}>{p.title}</div> : null}
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
        {p.items.map((it, k) => {
          const img = <img src={it.image} alt={it.title || ''} loading="lazy" className="block w-full rounded-2xl object-cover shadow-md" />;
          const head = it.title ? <div className={`mb-2 px-1 text-sm font-black ${dark ? 'text-white' : 'text-slate-900'}`}>{it.title}</div> : null;
          return (
            <div key={k} className="w-[88%] shrink-0 snap-center sm:w-[360px]">
              {head}
              {it.url
                ? <button type="button" onClick={() => open(it.url!)} className="block w-full text-left active:scale-[0.99]">{img}</button>
                : img}
            </div>
          );
        })}
      </div>
    </section>
  );
}
