// ===== pilot.js – der Computerfahrer: fährt die Ideallinie so schnell, wie Reifen und Abtrieb es hergeben =====
// Mit ihm sind die Zeiten der Computerfahrer entstanden (werkzeug/geister_fahren.js). Im Spiel lässt er das Auto nach dem Ziel weiterrollen.
'use strict';
(() => {
  const { V, klemm, misch } = R;
  // Wunschtempo je Meter: mu = Haftung in der Kurve, mub = Haftung beim Bremsen, ab = wie viel der Abtrieb hilft
  R.pilotTempo = (o = {}) => { const S = R.strecke, n = S.n, X = new Float64Array(n), Z = new Float64Array(n), k = new Float32Array(n), v = new Float64Array(n), mu = o.mu ?? 1.42, g = 9.81, ab = (o.ab ?? .9) / 1200;
    for (let i = 0; i < n; i++) { X[i] = S.x[i] + Math.cos(S.w[i]) * S.linie[i]; Z[i] = S.z[i] - Math.sin(S.w[i]) * S.linie[i]; }
    for (let i = 0; i < n; i++) { const a = (i - 5 + n) % n, b = (i + 5) % n, ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i], cx = X[b] - X[a], cz = Z[b] - Z[a], l = Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz) || 1; k[i] = Math.abs(2 * (ax * bz - az * bx) / l); }
    const ks = S.glatt(k, 3); for (let i = 0; i < n; i++) { const c = Math.max(ks[i], 1e-5), q = 1 - mu * ab / c; v[i] = q > .02 ? Math.min(95, Math.sqrt(mu * g / c / q)) : 95; }
    for (let r = 0; r < 2; r++) for (let i = 2 * n - 2; i >= 0; i--) { const a = i % n, b = (i + 1) % n, w = v[b], voll = (o.mub ?? 1.65) * (g + ab * w * w), quer = w * w * ks[b], d = (o.br ?? .9) * voll * Math.sqrt(Math.max(.05, 1 - Math.min(1, quer / voll) ** 2)); v[a] = Math.min(v[a], Math.sqrt(w * w + 2 * d)); }
    return { v, X, Z }; };
  R.Pilot = class {
    // blick0/blick: wie weit er vorausschaut (m, m je m/s) · gier: wie fest er die Drehung nachregelt · unter: mehr Lenkung bei hohem Tempo
    constructor(auto, tempo, staerke = 1, o = {}) { this.a = auto; this.P = tempo; this.st = staerke; this.e = {}; this.o = { blick0: 5, blick: .30, gier: .10, unter: .0006, ...o }; }
    steuer(dt, los) { const S = R.strecke, a = this.a, P = this.P, i = a.index, v = a.tempo, e = this.e, o = this.o, D = R.autodaten;
      // Lenken: Bogen zu einem Punkt weiter vorn auf der Linie, dazu die Drehung des Autos auf genau diesen Bogen regeln
      const j = S.wrap(i + o.blick0 + v * o.blick), zx = P.X[j] - a.p[0], zz = P.Z[j] - a.p[2], lx = zx * a.X[0] + zz * a.X[2], lz = zx * a.Z[0] + zz * a.Z[2], l2 = Math.max(lx * lx + lz * lz, 4), k = 2 * lx / l2;
      const h = .5, maxL = a.maxLenk(v), gier = V.dot(a.om, a.Y), soll = D.radstand * k + o.unter * k * v * v * D.radstand + o.gier * (k * v - gier);
      e.lenk = klemm((soll - a.beta * h * 1.3 * klemm((v - 2) / 8, 0, 1)) / maxL, -1, 1); e.analog = true; e.hilfe = h; e.hand = 0; e.tc = 1;
      // Gas und Bremse: Wunschtempo halten; was die Reifen seitlich brauchen, fehlt beim Gasgeben und Bremsen
      const w = P.v[S.wrap(i + 2 + v * .10)] * this.st, dv = w - v, quer = klemm(Math.abs(gier) * v / (15 + v * v * .003), 0, 1), frei = Math.sqrt(1 - quer * quer * .9);
      e.gas = klemm(dv * .8 + .45, 0, 1) * klemm(frei * 1.7, .25, 1) * (Math.abs(a.beta) > .2 ? .4 : 1); e.bremse = dv < -.35 ? klemm(-dv * .45, 0, 1) * klemm(frei * 1.3, .2, 1) : 0; if (e.bremse) e.gas = 0;
      if (Math.abs(a.quer) > S.q[S.wrap(i)] + 2 && v > 20) e.gas = 0;
      if (!los) { e.gas = .55; e.bremse = 0; e.startet = true; e.hand = 1; e.lenk = 0; } else e.startet = false; return e; }
  };
})();
