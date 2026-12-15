'use client'
export function FullscreenButton() {
  return <button className="btn ghost" onClick={() => { const d = document; if (d.fullscreenElement) void d.exitFullscreen(); else void d.documentElement.requestFullscreen?.().catch(() => {}) }}>Full screen</button>
}
