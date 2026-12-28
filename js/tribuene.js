// ===== tribuene.js – Haupttribünen: Betonstufen, Treppen, Mundlöcher, einzelne Sitzschalen, Logen, Dach mit Fachwerk, Zuschauer =====
// Alle Tribünen sind gleich gebaut. Darum wird jede Form nur einmal gerechnet und dann an jeden Platz gestellt (spart Speicher und Zeit,
// dafür kann die einzelne Tribüne viel feiner sein). Örtliche Koordinaten: x = weg von der Strecke (0 = Vorderkante), y = oben, z = entlang der Strecke.
'use strict';
(() => {
  const { V, M, klemm, misch } = R, MAT = R.MAT;
  const RE = 20, TIEF = .82, STUFE = .42, Y0 = 1.5, SITZ = .52; // Reihen, Tiefe und Höhe je Reihe, Höhe der ersten Reihe, Sitzabstand
  const BETON = [.62, .63, .62], HELL = [.80, .81, .80], DUNKEL = [.13, .14, .16], STAHL = [.80, .81, .83], NAVY = [.045, .095, .27], ROT = [.60, .035, .04];
  // Baukasten: sammelt Flächen mit eigener Verdeckung (ao) je Ecke. se = +1 / -1: linke oder rechte Streckenseite (spiegelt die Form, Schrift bleibt lesbar)
  class Bau {
    constructor(se) { this.v = []; this.i = []; this.a = []; this.se = se; }
    get n() { return this.v.length / 12; }
    // Viereck a,b,c,d; die Normale zeigt nach "nach" (Punkt, der außen liegt) – so ist die Reihenfolge egal
    q(p, nach, f, m, ao = 1, uv = null) { const P = p.map(k => [k[0] * this.se, k[1], k[2]]), N = [nach[0] * this.se, nach[1], nach[2]]; let n = V.norm(V.kreuz(V.sub(P[1], P[0]), V.sub(P[3], P[0]))); if (V.dot(n, N) < 0) n = V.mul(n, -1); const o = this.n;
      for (let k = 0; k < 4; k++) { this.v.push(...P[k], ...n, uv ? uv[k][0] : 0, uv ? uv[k][1] : 0, ...f, m); this.a.push(Array.isArray(ao) ? ao[k] : ao); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    // Quader von Ecke bis Ecke; ohne = Seiten, die man nie sieht ('u' unten, 'o' oben, 'v' vorne, 'h' hinten, 'l', 'r')
    k(x0, x1, y0, y1, z0, z1, f, m, ao = 1, ohne = '') { const A = Array.isArray(ao) ? ao : [ao, ao]; // [unten, oben]
      if (!ohne.includes('o')) this.q([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], f, m, A[1]); if (!ohne.includes('u')) this.q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], f, m, A[0] * .8);
      const s = [A[0], A[0], A[1], A[1]]; if (!ohne.includes('v')) this.q([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], f, m, s); if (!ohne.includes('h')) this.q([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], f, m, s);
      if (!ohne.includes('l')) this.q([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], f, m, s); if (!ohne.includes('r')) this.q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], f, m, s); }
    // Rohr von a nach b
    r(a, b, r, f, m = MAT.metall, seg = 6, ao = 1) { const A = [a[0] * this.se, a[1], a[2]], B = [b[0] * this.se, b[1], b[2]], ax = V.norm(V.sub(B, A)), h = Math.abs(ax[1]) < .9 ? [0, 1, 0] : [1, 0, 0], x = V.norm(V.kreuz(h, ax)), y = V.kreuz(ax, x), o = this.n;
      for (let i = 0; i <= 1; i++) for (let j = 0; j <= seg; j++) { const t = j / seg * 6.28318, n = V.add(V.mul(x, Math.cos(t)), V.mul(y, Math.sin(t))); this.v.push(...V.add(i ? B : A, V.mul(n, r)), ...n, 0, 0, ...f, m); this.a.push(ao); } for (let j = 0; j < seg; j++) { const p = o + j; this.i.push(p, p + 1, p + seg + 2, p, p + seg + 2, p + seg + 1); } }
    // Schild: Bild uv = [u0, v0, u1, v1] auf einer Fläche quer zur Strecke (Blick von der Strecke aus: links -> rechts)
    s(x, y0, y1, z0, z1, uv) { const li = this.se > 0 ? z0 : z1, re = this.se > 0 ? z1 : z0; this.q([[x, y0, li], [x, y0, re], [x, y1, re], [x, y1, li]], [-1, 0, 0], [1, 1, 1], MAT.schild, 1, [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]]); }
  }
  R.Bau = Bau;
  // Wie viel Himmel sieht eine Stelle unter dem Dach? (vorne viel, hinten wenig)
  const dachAO = (x, y) => { const t = klemm(x / (RE * TIEF), 0, 1); return misch(.95, .46, t * t * (3 - 2 * t)); };
  // --- Form einer Tribüne: L = Länge, se = Streckenseite, wahl = welche Werbung ---
  R.baueTribuene = (L, se, wahl = 0) => {
    const G = new Bau(se), F = new Bau(se), ST = new Bau(se), H = L / 2, UV = R.tex.UV || {}, r = R.zufall(900 + Math.round(L) + se), w = k => UV['w' + (((k % 8) + 8) % 8)] || UV['w' + (k % 4)] || [0, 0, 1, 1];
    const gang = [-L / 4, 0, L / 4], gb = .7, tor = L > 40 ? [-L / 8 * 3, -L / 8, L / 8, L / 8 * 3] : [0 - L / 8, L / 8], tb = 1.35, T0 = 8, T1 = 12, frei = L / 2 - .25; // Treppen; Mundlöcher (Ausgänge) in den Reihen T0..T1
    // --- Sockelwand mit Abdeckstein und Werbung ---
    for (let z = -H, k = wahl; z < H - .1; z += L / 6, k++) { const z1 = z + L / 6; G.k(-.4, 0, -.4, Y0 + .32, z + .012, z1 - .012, BETON, MAT.beton, [.62, 1], 'uoh'); G.k(-.36, -.02, -.4, Y0 + .30, z - .012, z + .012, [.20, .20, .20], MAT.matt, .5, 'uohlr'); G.k(-.46, .06, Y0 + .32, Y0 + .40, z + .006, z1 - .006, HELL, MAT.beton, 1, ''); G.s(-.415, .34, 1.38, z + .16, z1 - .16, w(k)); }
    F.r([-.2, Y0 + .92, -H], [-.2, Y0 + .92, H], .03, STAHL, 34, 6); F.r([-.2, Y0 + .66, -H], [-.2, Y0 + .66, H], .018, STAHL, 34, 5); for (let z = -H + .1; z <= H; z += L / 24) F.r([-.2, Y0 + .4, z], [-.2, Y0 + .92, z], .022, STAHL, 34, 5);
    // --- Reihen: Stufen aus Beton, unterbrochen von den Mundlöchern ---
    for (let k = 0; k < RE; k++) { const xa = k * TIEF, y = Y0 + k * STUFE, a = dachAO(xa, y), loch = k >= T0 && k <= T1, S = loch ? tor.flatMap(t => [t - tb, t + tb]) : [], E = [-H, ...S, H];
      for (let e = 0; e < E.length; e += 2) { const n = Math.max(1, Math.round((E[e + 1] - E[e]) / 6.5)); for (let j = 0; j < n; j++) { const za = misch(E[e], E[e + 1], j / n), zb = misch(E[e], E[e + 1], (j + 1) / n); G.q([[xa, y, za], [xa, y, zb], [xa + TIEF, y, zb], [xa + TIEF, y, za]], [0, 1, 0], BETON, MAT.beton, [a, a, a * .5, a * .5]); G.q([[xa, y - STUFE, za], [xa, y - STUFE, zb], [xa, y, zb], [xa, y, za]], [-1, 0, 0], V.mul(BETON, .96), MAT.beton, [a * .45, a * .45, a * .95, a * .95]); } }
      // Seitenwand: Betonscheibe, darunter Trapezblech
      for (const s of [-1, 1]) { G.q([[xa, y - 1.05, s * H], [xa + TIEF, y - 1.05, s * H], [xa + TIEF, y, s * H], [xa, y, s * H]], [0, 0, s], BETON, MAT.beton, [.85, .85, 1, 1]); G.q([[xa, -.4, s * (H - .06)], [xa + TIEF, -.4, s * (H - .06)], [xa + TIEF, y - 1.03, s * (H - .06)], [xa, y - 1.03, s * (H - .06)]], [0, 0, s], k % 7 == 3 ? [.58, .60, .63] : [.70, .72, .75], MAT.blech, [.55, .55, .95, .95], [[xa * 3.2, 0], [(xa + TIEF) * 3.2, 0], [(xa + TIEF) * 3.2, 1], [xa * 3.2, 1]]); }
      // Treppen mit gelben Kanten
      for (const g of gang) { const y2 = y + STUFE / 2; if (k < RE - 1) { F.k(xa + TIEF / 2, xa + TIEF, y, y2, g - gb, g + gb, BETON, MAT.beton, [a * .7, a], 'uh'); F.k(xa + TIEF / 2 - .004, xa + TIEF / 2 + .055, y2, y2 + .006, g - gb, g + gb, [.80, .60, .05], MAT.matt, a, 'uhlr'); } F.k(xa - .004, xa + .055, y, y + .006, g - gb, g + gb, [.80, .60, .05], MAT.matt, a, 'uhlr');
        if (k % 4 == 1 && k < RE - 2) { const d = 2.4, x1 = xa + d * TIEF, h1 = y + d * STUFE; for (const [px, py] of [[xa + .2, y], [x1, h1]]) F.r([px, py - .1, g], [px, py + .95, g], .021, STAHL, 34, 6, a); F.r([xa + .2, y + .95, g], [x1, h1 + .95, g], .024, STAHL, 34, 6, a); F.r([xa + .2, y + .5, g], [x1, h1 + .5, g], .016, STAHL, 34, 5, a); } } }
    // --- Mundlöcher: Ausgänge unter die Tribüne, mit Brüstung und Geländer ---
    for (const t of tor) { const xa = T0 * TIEF, xb = (T1 + 1) * TIEF, y = Y0 + (T0 - 1) * STUFE, yo = Y0 + T1 * STUFE + STUFE; for (const s of [-1, 1]) { G.k(xa - .02, xb, y - .02, Y0 + T0 * STUFE + .9, t + s * tb - .09, t + s * tb + .09, HELL, MAT.beton, [.5, .8], 'u'); for (let k = T0 + 2; k <= T1; k++) G.k(k * TIEF, xb, Y0 + (k - 1) * STUFE + .06, Y0 + k * STUFE + .9, t + s * tb - .09, t + s * tb + .09, HELL, MAT.beton, [.5, .75], 'u'); }
      G.q([[xa, y + .005, t - tb], [xa, y + .005, t + tb], [xb, y + .005, t + tb], [xb, y + .005, t - tb]], [0, 1, 0], [.45, .45, .44], MAT.beton, [.55, .55, .12, .12]); G.q([[xb - .3, y, t - tb], [xb - .3, y, t + tb], [xb - .3, yo, t + tb], [xb - .3, yo, t - tb]], [-1, 0, 0], [.03, .03, .035], MAT.matt, .35); G.k(xb - 1.7, xb + .05, yo - .28, yo + .78, t - tb - .09, t + tb + .09, HELL, MAT.beton, [.45, .8], ''); G.k(xb - 1.72, xb - 1.70, yo - .2, yo + .12, t - .55, t + .55, [.02, .28, .12], MAT.matt, 1, 'uohlr'); }
    // --- Logen: Glasfront über der letzten Reihe, Balkon, darüber Betonplatte ---
    const xe = RE * TIEF, ye = Y0 + RE * STUFE, VT = 5, VH = 3.3, a0 = .5;
    G.k(xe, xe + VT, ye - .28, ye, -H, H, BETON, MAT.beton, a0, 'u'); G.q([[xe + .9, ye, -H + .1], [xe + .9, ye, H - .1], [xe + .9, ye + VH, H - .1], [xe + .9, ye + VH, -H + .1]], [-1, 0, 0], [1, 1, 1], MAT.glasfront, .7, [[0, 0], [L / 2.6, 0], [L / 2.6, 1], [0, 1]]);
    for (const s of [-1, 1]) { G.q([[xe, -.4, s * H], [xe + VT, -.4, s * H], [xe + VT, ye + VH + .4, s * H], [xe, ye + VH + .4, s * H]], [0, 0, s], [.66, .68, .71], MAT.blech, [.55, .55, 1, 1], [[0, 0], [VT * 3.2, 0], [VT * 3.2, 1], [0, 1]]); }
    G.k(xe + VT, xe + VT + .1, -.4, ye + VH + .4, -H, H, [.60, .62, .65], MAT.blech, .9, 'uvlr'); G.k(xe - .1, xe + VT + .2, ye + VH, ye + VH + .42, -H - .1, H + .1, HELL, MAT.beton, [.5, 1], '');
    for (let z = -H + .1; z <= H; z += 2.6) G.k(xe + .82, xe + .92, ye, ye + VH, z - .04, z + .04, DUNKEL, MAT.metall, a0, 'uoh'); for (const h of [.02, 1.05, VH - .12]) G.k(xe + .83, xe + .92, ye + h, ye + h + .09, -H + .1, H - .1, DUNKEL, MAT.metall, a0, 'hlr');
    F.r([xe + .06, ye + 1.08, -H], [xe + .06, ye + 1.08, H], .028, STAHL, 34, 6, .6); for (let z = -H + .05; z <= H; z += 1.3) F.r([xe + .06, ye, z], [xe + .06, ye + 1.08, z], .018, STAHL, 34, 4, .6); F.q([[xe + .05, ye + .1, -H], [xe + .05, ye + .1, H], [xe + .05, ye + 1.0, H], [xe + .05, ye + 1.0, -H]], [-1, 0, 0], [.16, .19, .21], MAT.plastik, .6);
    // --- Dach: Stützen hinten, Fachwerkträger kragen nach vorn aus, Pfetten, Trapezblech, Blende mit Werbung, Strahler ---
    const xr = xe + VT + .45, yh = ye + VH + 2.6, xv = .4, yv = yh + 1.1, na = Math.max(3, Math.round(L / 10)), WS = [.78, .79, .81], ob = f => [misch(xr, xv, f), misch(yh + .3, yv, f)], un = f => [misch(xr, xv, f), misch(yh - 2.4, yv - .38, f)], ao2 = f => misch(.42, .85, f), Z3 = (p, z) => [p[0], p[1], z];
    for (let j = 0; j <= na; j++) { const z = misch(-H + .5, H - .5, j / na); G.k(xr - .06, xr + .28, -.4, yh + .35, z - .14, z + .14, WS, MAT.metall, .9, 'u'); G.k(xr - .02, xr + .24, -.4, yh + .3, z - .02, z + .02, V.mul(WS, .8), MAT.metall, .7, 'uo');
      G.r(Z3(ob(0), z), Z3(ob(1), z), .10, WS, MAT.metall, 8, .6); G.r(Z3(un(0), z), Z3(un(1), z), .095, WS, MAT.metall, 8, .7); const seg = 9; for (let s = 0; s < seg; s++) { const f0 = s / seg, f1 = (s + 1) / seg; F.r(Z3(s % 2 ? ob(f0) : un(f0), z), Z3(s % 2 ? un(f1) : ob(f1), z), .048, WS, MAT.metall, 6, ao2(f1)); F.r(Z3(un(f1), z), Z3(ob(f1), z), .038, WS, MAT.metall, 6, ao2(f1)); }
      G.r([xr, ye + VH + .4, z], Z3(un(.35), z), .075, WS, MAT.metall, 7, .6); F.k(xv + .35, xv + .85, yv - .92, yv - .62, z + .55, z + 1.35, [.10, .10, .11], MAT.matt, .8, ''); F.k(xv + .33, xv + .345, yv - .90, yv - .64, z + .60, z + 1.30, [.95, .92, .80], MAT.lampe ?? 18, 1, 'uohlr'); }
    for (let s = 0; s <= 8; s++) { const f = s / 8, p = ob(f); F.k(p[0] - .05, p[0] + .05, p[1] - .02, p[1] + .20, -H - .4, H + .4, V.mul(WS, .92), MAT.metall, ao2(f), 'o'); } // Pfetten
    { const A = [xr + .7, misch(yh + .3, yv, -.7 / (xr - xv)) + .22], B = [xv, yv + .22], u = (L + 1) * 3.2, z0 = -H - .5, z1 = H + .5, sg = 5; for (let s = 0; s < sg; s++) { const p = V.misch([...A, 0], [...B, 0], s / sg), q = V.misch([...A, 0], [...B, 0], (s + 1) / sg), a = misch(.34, .72, s / sg), b = misch(.34, .72, (s + 1) / sg);
        G.q([[p[0], p[1] + .07, z0], [q[0], q[1] + .07, z0], [q[0], q[1] + .07, z1], [p[0], p[1] + .07, z1]], [0, 1, 0], [.50, .52, .55], MAT.blech, 1, [[0, 0], [0, 1], [u, 1], [u, 0]]); G.q([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], [0, -1, 0], [.80, .81, .82], MAT.blech, [a, b, b, a], [[0, 0], [0, 1], [u, 1], [u, 0]]); }
      for (const s of [-1, 1]) G.q([[A[0], A[1] - .22, s * (H + .5)], [B[0], B[1] - .22, s * (H + .5)], [B[0], B[1] + .1, s * (H + .5)], [A[0], A[1] + .1, s * (H + .5)]], [0, 0, s], NAVY, MAT.plastik, 1); }
    G.k(xv - .16, xv + .02, yv - .98, yv + .36, -H - .5, H + .5, NAVY, MAT.plastik, 1, ''); for (let j = 0; j < 4; j++) G.s(xv - .175, yv - .86, yv + .20, misch(-H, H, j / 4) + .5, misch(-H, H, (j + 1) / 4) - .5, w(wahl + j * 3 + 1)); G.k(xv - .17, xv - .16, yv - .98, yv - .92, -H - .5, H + .5, ROT, MAT.matt, 1, 'uohlr');
    // Blitzableiter/Fahnenmasten auf dem Dach
    for (const z of [-H + 1, H - 1]) F.r([xr, yh + .3, z], [xr, yh + 3.2, z], .03, STAHL, 34, 6);
    // --- Fangzaun vor der Tribüne ---
    const xf = -3, ZN = 24; for (let z = -H, j = 0; z <= H + .01; z += L / 13, j++) { G.k(xf - .05, xf + .05, -.4, 4.65, z - .045, z + .045, [.36, .37, .39], 34, 1, 'u'); G.r([xf, 4.6, z], [xf - .85, 5.45, z], .045, [.36, .37, .39], 34, 6); F.k(xf - .14, xf + .14, -.4, .06, z - .14, z + .14, BETON, MAT.beton, .7, 'u'); }
    for (const h of [.35, 1.4, 2.45, 3.5, 4.58]) F.r([xf - .055, h, -H], [xf - .055, h, H], .011, [.45, .46, .48], 34, 4); for (const f of [.5, 1]) F.r([xf - .85 * f, 4.6 + .85 * f, -H], [xf - .85 * f, 4.6 + .85 * f, H], .011, [.45, .46, .48], 34, 4);
    { const d = .075, zu = L / d, g = [.40, .41, .43]; F.q([[xf - .06, .1, -H], [xf - .06, .1, H], [xf - .06, 4.6, H], [xf - .06, 4.6, -H]], [-1, 0, 0], g, 39, 1, [[0, 0], [zu, 0], [zu, 4.5 / d], [0, 4.5 / d]]); F.q([[xf - .06, 4.6, -H], [xf - .06, 4.6, H], [xf - .91, 5.45, H], [xf - .91, 5.45, -H]], [-.7, -.7, 0], g, 39, 1, [[0, 0], [zu, 0], [zu, 1.2 / d], [0, 1.2 / d]]); }
    // --- Sitze und Zuschauer: nur Orte merken, gezeichnet werden sie als viele Kopien ---
    const sitze = [], fans = [], inTor = (k, z) => k >= T0 - 1 && k <= T1 + 1 && tor.some(t => Math.abs(z - t) < tb + .32), n = Math.floor((L - 1) / SITZ);
    for (let k = 0; k < RE; k++) { const xa = k * TIEF, y = Y0 + k * STUFE, a = dachAO(xa, y); for (let j = 0; j < n; j++) { const z = (j - (n - 1) / 2) * SITZ; if (gang.some(g => Math.abs(z - g) < gb + .24) || inTor(k, z)) continue;
        // Farbmuster: blau, ein weißes Band schräg, rote Endblöcke; dazu leicht ausgeblichene Schalen
        const b = (z + H) / L, band = Math.abs((b * 4 % 1) - .5 - (k / RE - .5) * .45) < .075, f = band ? 1 : k < 2 ? 2 : 0; sitze.push(se * (xa + .43), y, z, f + klemm(.35 + r() * .45, 0, .95) * .99, a);
        if (r() < .74 - .16 * (k / RE)) fans.push(se * (xa + .50 + (r() - .5) * .05), y, z + (r() - .5) * .07, r(), r(), a); } }
    for (let k = 0; k < RE; k++) { const xa = k * TIEF, y = Y0 + k * STUFE; let von = -frei; const gr = [...gang.map(g => [g - gb, g + gb]), ...(k >= T0 - 1 && k <= T1 + 1 ? tor.map(t => [t - tb - .1, t + tb + .1]) : []), [frei, frei]].sort((a, b) => a[0] - b[0]); for (const [a, b] of gr) { if (a - von > .6) ST.k(xa + .22, xa + .68, y + .36, y + .80, von + .1, a - .1, k < 2 ? ROT : NAVY, MAT.plastik, dachAO(xa, y), 'u'); von = b; } } // Ersatz für die Sitze aus großer Entfernung
    return { grob: G, fein: F, streifen: ST, sitze: new Float32Array(sitze), fans: new Float32Array(fans), hoehe: yv + 1, tiefe: xr + 1 }; };
  // Sitzschale: gewölbte Fläche mit Rückenlehne (fein) oder zwei Flächen (einfach); x zeigt weg von der Strecke
  R.sitzForm = (se, fein) => { const B = new Bau(se), f = [1, 1, 1], P = fein ? [[-.215, .415], [-.20, .435], [-.10, .425], [.05, .405], [.15, .415], [.195, .47], [.225, .60], [.245, .76], [.235, .80]] : [[-.215, .425], [.17, .41], [.245, .80]], n = fein ? 4 : 1, W = .225, br = i => { const t = i / (P.length - 1); return W * (fein ? (t < .1 ? .93 : t > .93 ? .86 : 1) : 1); }, pk = (i, j) => { const u = j / n * 2 - 1, wo = fein ? .028 * u * u : 0, t = i / (P.length - 1); return [P[i][0] - (t > .55 ? wo : 0), P[i][1] + (t <= .55 ? wo : 0), u * br(i)]; };
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const d = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]]; B.q([pk(i, j), pk(i, j + 1), pk(i + 1, j + 1), pk(i + 1, j)], [-d[1], d[0], 0], f, MAT.plastik, 1); }
    if (fein) { for (let j = 0; j < n; j++) B.q([pk(0, j), pk(0, j + 1), [P[0][0] + .01, P[0][1] - .045, (j + 1) / n * 2 * W - W], [P[0][0] + .01, P[0][1] - .045, j / n * 2 * W - W]], [-1, 0, 0], f, MAT.plastik, .8); B.k(-.02, .03, .0, .41, -.02, .02, [.25, .25, .27], MAT.metall, .6, 'uo'); } return B; };
})();
