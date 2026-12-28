// ===== geist.js – aufgezeichnete Runden: alle 0,1 s Meter, Ort und Lage des Autos, gepackt als kurzer Text =====
'use strict';
(() => {
  const { V, klemm } = R, W = 7, DT = .1, SK = [10, 80, 400, 80, 10000, 20000, 20000]; // je Bild: Meter ab der Startlinie, x, y, z, Richtung, Nase hoch, Seitenneigung
  R.Geist = {
    // ein Bild anhängen; L = Liste aus Zahlen, m = Meter ab der Startlinie, a = Auto
    merke(L, m, a) { const Z = a.Z, X = a.X; L.push(m, a.p[0], a.p[1], a.p[2], Math.atan2(Z[0], Z[2]), Math.asin(klemm(Z[1], -1, 1)), Math.asin(klemm(X[1], -1, 1))); },
    packe(L) { const n = L.length, b = new Uint8Array(n * 2), d = new DataView(b.buffer); for (let i = 0; i < n; i++) d.setInt16(i * 2, klemm(Math.round(L[i] * SK[i % W]), -32768, 32767), true); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); },
    lies(t, zeit, name) { try { if (typeof t != 'string' || t.length < 400 || t.length > 40000) return null; const s = atob(t), n = s.length >> 1, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = ((s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8) << 16 >> 16) / SK[i % W]; return { d, n: Math.floor(n / W), zeit, name }; } catch { return null; } },
    // Lage zur Zeit t (Sekunden seit dem Start); nach dem letzten Bild null
    lage(G, t) { const f = t / DT, i = Math.floor(f); if (!G || i < 0 || i >= G.n - 1) return null; const u = f - i, a = i * W, d = G.d, m = k => d[a + k] + (d[a + W + k] - d[a + k]) * u; let dw = d[a + W + 4] - d[a + 4]; dw -= Math.round(dw / (2 * Math.PI)) * 2 * Math.PI; const w = d[a + 4] + dw * u, ho = m(5), se = m(6);
      const Z = [Math.sin(w) * Math.cos(ho), Math.sin(ho), Math.cos(w) * Math.cos(ho)], X = V.norm([Math.cos(w) * Math.cos(se), Math.sin(se), -Math.sin(w) * Math.cos(se)]), Y = V.norm(V.kreuz(Z, X)); return { m: m(0), p: [m(1), m(2), m(3)], X: V.norm(V.kreuz(Y, Z)), Y, Z }; },
    // Wann war der Geist an diesem Meter?
    zeitBei(G, m) { if (!G) return null; const d = G.d; let a = 0, b = G.n - 1; if (m < d[0] || m > d[b * W]) return null; while (b - a > 1) { const c = (a + b) >> 1; if (d[c * W] < m) a = c; else b = c; } const x = d[a * W], y = d[b * W]; return (a + (y > x ? (m - x) / (y - x) : 0)) * DT; },
    BILD: DT,
  };
})();
