'use client';
import { useEffect } from 'react';

// Stable link to the real MaheHub Android app (built by GitHub Actions and published to the "app-latest" release).
export const APK_URL = 'https://github.com/adminmahehub/banglas-smart/releases/download/app-latest/MaheHub.apk';

export default function AppDownload() {
  useEffect(() => { window.location.replace(APK_URL); }, []);
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1226', color: '#fff', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center' }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 900 }}>MaheHub Android App</h1>
        <p style={{ opacity: 0.7, fontSize: 14, margin: '8px 0 20px' }}>Your download should start by itself.</p>
        <a href={APK_URL} style={{ display: 'inline-block', background: 'linear-gradient(90deg,#10b981,#16a34a)', color: '#fff', padding: '14px 28px', borderRadius: 14, fontWeight: 900, textDecoration: 'none' }}>⬇ Download the app (APK)</a>
        <p style={{ opacity: 0.6, fontSize: 12, marginTop: 20 }}>If Android shows a warning, tap “Download anyway” / “Install anyway”.</p>
      </div>
    </main>
  );
}
