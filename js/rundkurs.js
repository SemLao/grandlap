// ===== rundkurs.js – baut die Strecke von heute: Verlauf, Gelände, Wald, Curbs, Leitplanken, Tribünen =====
// Koordinaten: x = quer, y = oben, z = vorwärts (Meter). Die Strecke ist ein geschlossener Kreis:
// Index i = Meter ab Beginn der Start-Ziel-Geraden, nach dem letzten Meter kommt wieder Meter 0.
'use strict';
(() => {
  const { klemm, misch, stufe, rauschen, fbm } = R;
  // --- Streckenverlauf: [Winkel in Grad, Radius in m] = Kurve (+ links, − rechts), [Länge] = Gerade ---
  // Welche Strecke dran ist, steht in R.streckeNr (0 bis 6), die Verläufe selbst in strecken.js
  const T = R.STRECKEN[R.streckeNr || 0], VERLAUF = T.v.map(q => q.length > 1 && T.spiegel ? [-q[0], q[1]] : q);
  const ANFANG = { x: 0, z: 0, h: T.spiegel ? -Math.PI / 2 : Math.PI / 2 };
  const N = 1024, DX = 2, HALB = 1024, RAND = 18;  // Gelände 1024 x 1024 Punkte, alle 2 m; RAND = fein gebauter Streifen links/rechts der Straße
  const S = R.strecke = { N, DX, HALB, RAND, ring: true, START: 200, sonne: R.V.norm([T.spiegel ? .62 : -.62, .50, .45]),
    spez: { name: T.name }, see: null, bruecke: null, schlamm: null, frei: null };
  const wr = S.wrap = i => { const n = S.n; i = Math.round(i) % n; return i < 0 ? i + n : i; };

  S.baueVerlauf = () => {
    // 1) Krümmung pro Meter. Die zwei freien Geraden werden aus der Schließbedingung berechnet.
    const lauf = (A, B) => { const k = []; for (const s of VERLAUF) { if (s[0] == 'A' || s[0] == 'B') { for (let i = 0, l = Math.round(s[0] == 'A' ? A : B); i < l; i++) k.push(0); } else if (s.length == 1) { for (let i = 0; i < s[0]; i++) k.push(0); } else { const w = Math.abs(s[0]) * Math.PI / 180, l = Math.round(w * s[1]); for (let i = 0; i < l; i++) k.push(Math.sign(s[0]) * w / l); } } return k; };
    const weg = k => { let x = ANFANG.x, z = ANFANG.z, h = ANFANG.h; const X = new Float32Array(k.length), Z = new Float32Array(k.length), W = new Float32Array(k.length); for (let i = 0; i < k.length; i++) { X[i] = x; Z[i] = z; W[i] = h; h += k[i] / 2; x += Math.sin(h); z += Math.cos(h); h += k[i] / 2; } return { X, Z, W, x, z }; };
    let A, B; { const e = weg(lauf(0, 0)); let h = 0, hA = 0, hB = 0; for (const q of VERLAUF) { if (q[0] == 'A') hA = h; else if (q[0] == 'B') hB = h; else if (q.length > 1) h += q[0] * Math.PI / 180; }
      const ua = [Math.sin(ANFANG.h + hA), Math.cos(ANFANG.h + hA)], ub = [Math.sin(ANFANG.h + hB), Math.cos(ANFANG.h + hB)], ex = e.x - ANFANG.x, ez = e.z - ANFANG.z, d = ua[0] * ub[1] - ua[1] * ub[0];
      A = (-ex * ub[1] + ez * ub[0]) / d; B = (-ua[0] * ez + ua[1] * ex) / d; }
    const roh = lauf(A, B), n = roh.length, k = new Float32Array(n);
    // Übergangsbögen wie bei echten Straßen: Krümmung im Kreis geglättet
    for (let i = 0; i < n; i++) { let s = 0, g = 0; for (let j = -12; j <= 12; j++) { const w = 13 - Math.abs(j); s += w * roh[(i + j + n) % n]; g += w; } k[i] = s / g; }
    const r = weg(k), fx = r.x - ANFANG.x, fz = r.z - ANFANG.z; // winziger Restfehler wird verteilt
    const x = r.X.map((v, i) => v - fx * i / n), z = r.Z.map((v, i) => v - fz * i / n), w = r.W;
    // Strecke in die Mitte der Welt schieben und die Start-Ziel-Linie auf die Mitte der Zielgeraden legen
    { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, x[i]); b = Math.max(b, x[i]); c = Math.min(c, z[i]); d = Math.max(d, z[i]); } for (let i = 0; i < n; i++) { x[i] -= (a + b) / 2; z[i] -= (c + d) / 2; } } S.START = Math.round(A * .5);
    Object.assign(S, { n, k, x, z, w, y: new Float32Array(n), b: new Float32Array(n), q: new Float32Array(n), as: new Uint8Array(n).fill(1), brF: new Float32Array(n), kerb: new Float32Array(n), ZIEL: S.START, laenge: n, geradeA: A });
  };
  // Kreisförmig glätten
  const glatt = (a, r) => { const n = a.length, o = new Float32Array(n); let s = 0; for (let j = -r; j <= r; j++) s += a[(j + n) % n]; for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[(i + r + 1) % n] - a[(i - r + n) % n]; } return o; };
  S.glatt = glatt;
  const grund = (x, z) => { // sanfte Hügellandschaft, am Rand der Welt höhere Berge
    const r = Math.max(Math.abs(x), Math.abs(z)), rand = stufe(760, 1024, r) * 46;
    return 22 * fbm(x / 760 + 3.1, z / 760 - 1.7, 3) + 4 * rauschen(x / 150, z / 150 + 40) + 1.2 * rauschen(x / 48 + 9, z / 48) + rand;
  };
  S.baueHoehen = () => {
    const { n, x, z, y, k, b, q } = S;
    // 2) Höhe der Strecke: folgt dem Gelände in langen, weichen Wellen. Keine scharfen Kuppen, sonst wird das Auto bei hohem Tempo leicht und rutscht weg
    const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = grund(x[i], z[i]);
    let m = glatt(glatt(g, 70), 70); { // Start-Ziel-Gerade fast eben (Tribünen, Startampel), davor und dahinter 260 m sanfter Übergang
      const s1 = Math.round(S.geradeA), weit = Math.min(260, (n - s1) / 2 - 20); let ya = 0; for (let i = 0; i < s1; i++) ya += m[i]; ya /= s1; const roh = m.slice();
      for (let i = -weit; i < s1 + weit; i++) { const j = wr(i), t = i < 0 ? stufe(-weit, 0, i) : 1 - stufe(s1, s1 + weit, i); m[j] = misch(roh[j], ya + (i - s1 / 2) * .003, t); }
      for (let r = 0; r < 60; r++) { // höchstens 4 % Steigung und nur sanfte Kuppen und Senken
        const G = .04; for (let i = 1; i < 2 * n; i++) { const a = i % n, p = (i - 1) % n; m[a] = klemm(m[a], m[p] - G, m[p] + G); } for (let i = 2 * n - 2; i >= 0; i--) { const a = i % n, p = (i + 1) % n; m[a] = klemm(m[a], m[p] - G, m[p] + G); }
        m = glatt(glatt(m, 14), 14); let ku = 0; for (let i = 0; i < n; i++) ku = Math.max(ku, Math.abs(m[(i + 8) % n] + m[(i - 8 + n) % n] - 2 * m[i]) / 64); if (ku < .0009) break; } }
    const ka = glatt(glatt(k, 8), 8); // Krümmung über die Kurve gemittelt
    for (let i = 0; i < n; i++) {
      y[i] = m[i];
      b[i] = klemm(ka[i] * 1.1, -.04, .04);                            // leichte Überhöhung in Kurven
      q[i] = 7.8 + .6 * stufe(.012, .03, Math.abs(ka[i]));            // halbe Fahrbahnbreite (gut 15–17 m breit)
      S.kerb[i] = stufe(.0045, .011, Math.abs(ka[i]));                 // rot-weiße Curbs in Kurven
    }
    S.kerb = glatt(glatt(S.kerb, 6), 4); for (let i = 0; i < n; i++) S.kerb[i] = stufe(.12, .4, S.kerb[i]);
    // Auslaufzonen: außen vor schnellen und engen Kurven breiter. Abstand Fahrbahnrand -> Leitplanke je Seite
    const voraus = new Float32Array(n), kv = glatt(k, 25); for (let i = 0; i < n; i++) { let m0 = 0; for (let j = -10; j < 70; j += 5) { const c = kv[(i + j + n) % n]; m0 = Math.abs(c) > Math.abs(m0) ? c : m0; } voraus[i] = m0; }
    const auslL = new Float32Array(n), auslR = new Float32Array(n);
    for (let i = 0; i < n; i++) { const c = voraus[i], st = stufe(.004, .03, Math.abs(c)); auslL[i] = 7.5 + (c < 0 ? 12 * st : 1.5 * st); auslR[i] = 7.5 + (c > 0 ? 12 * st : 1.5 * st); }
    S.ausL = glatt(glatt(auslL, 20), 20); S.ausR = glatt(glatt(auslR, 20), 20);
    // Boxenmauer rechts auf der Start-Ziel-Geraden, links dahinter die Tribünen
    S.box = [40, Math.round(S.geradeA) - 95]; S.trib = [52, Math.round(S.geradeA) - 95]; // die Strecken sind kurz: Tribünen über die ganze Zielgerade
    for (let i = S.box[0] - 40; i < S.box[1] + 40; i++) { const j = wr(i), t = stufe(S.box[0] - 40, S.box[0], i) * (1 - stufe(S.box[1], S.box[1] + 40, i)); S.ausR[j] = misch(S.ausR[j], 3.2, t); }
    // 3) Für jeden Geländepunkt: nächstes Straßenstück suchen
    const nah = S.nah = new Int16Array(N * N).fill(-1), ab = S.abstand = new Float32Array(N * N).fill(1e6);
    const gew = new Float32Array(N * N), gh = new Float32Array(N * N), RR = 34; // 68 m Umkreis
    for (let i = 0; i < n; i++) {
      const cx = Math.round((x[i] + HALB) / DX), cz = Math.round((z[i] + HALB) / DX);
      for (let dz = -RR; dz <= RR; dz++) for (let dx = -RR; dx <= RR; dx++) {
        const X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue;
        const ex = X * DX - HALB - x[i], ez = Z * DX - HALB - z[i], d2 = ex * ex + ez * ez; if (d2 > 4600) continue;
        const o = Z * N + X, w = 1 / ((d2 + 2) * (d2 + 2)); gew[o] += w; gh[o] += w * y[i];
        if (d2 < ab[o]) { ab[o] = d2; nah[o] = i; }
      }
    }
    // 4) Gelände = Landschaft, zur Strecke hin eben (Rasen, Auslaufzonen), weiter weg sanfte Hügel
    const H = S.hoehe = new Float32Array(N * N);
    for (let Z = 0; Z < N; Z++) for (let X = 0; X < N; X++) {
      const o = Z * N + X, wx = X * DX - HALB, wz = Z * DX - HALB; let h = grund(wx, wz);
      const d = ab[o] = Math.sqrt(ab[o]);
      const fein = .32 * rauschen(wx / 9.3, wz / 9.3) + .12 * rauschen(wx / 3.1, wz / 3.1 + 7);
      if (d < 68) { const t = stufe(24, 66, d); h = misch(gh[o] / gew[o] - .02 * Math.max(0, d - 8), h, t) + fein * stufe(20, 45, d); } else h += fein;
      H[o] = h;
    }
  };
  const gitter = S.gitter = (x, z) => {
    const H = S.hoehe, fx = klemm((x + HALB) / DX, 0, N - 1.001), fz = klemm((z + HALB) / DX, 0, N - 1.001), X = fx | 0, Z = fz | 0, u = fx - X, v = fz - Z, o = Z * N + X;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  };
  S.seeBei = () => -1; S.imWasser = () => false;
  // Offene Flächen ohne Bäume (Tribünen, Boxen, Fahrerlager): 0..1
  S.freiBei = (x, z) => { const X = klemm(Math.round((x + HALB) / DX), 0, N - 1), Z = klemm(Math.round((z + HALB) / DX), 0, N - 1), i = S.nah[Z * N + X]; if (i < 0) return 0; const a = S.box[0] - 120, b = S.box[1] + 100; let ii = i; if (ii > S.n - 200) ii -= S.n; return stufe(a, a + 60, ii) * (1 - stufe(b - 60, b, ii)); };
  // Wo bin ich relativ zur Strecke?  i = Meter auf der Strecke, d = seitlicher Abstand (+ = links), f = Rest zwischen zwei Metern
  const ort = S.ort = (x, z, out) => {
    const X = klemm(Math.round((x + HALB) / DX), 0, N - 1), Z = klemm(Math.round((z + HALB) / DX), 0, N - 1);
    let i = S.nah[Z * N + X]; if (i < 0) { out.i = -1; out.d = 999; return out; }
    for (let t = 0; t < 4; t++) { const dx = x - S.x[i], dz = z - S.z[i], f = dx * Math.sin(S.w[i]) + dz * Math.cos(S.w[i]); if (f > .6) i = wr(i + Math.max(1, Math.round(f))); else if (f < -.6) i = wr(i - Math.max(1, Math.round(-f))); else break; }
    const dx = x - S.x[i], dz = z - S.z[i], sn = Math.sin(S.w[i]), cs = Math.cos(S.w[i]);
    out.f = klemm(dx * sn + dz * cs, -1, 1); out.i = i; out.d = dx * cs - dz * sn; return out;
  };
  // Querschnitt: leicht gewölbter Asphalt, Curbs etwas erhöht, dahinter Rasen
  const KB = 1.25; S.KB = KB;
  S.profil = (i, d) => {
    const w = S.q[i], a = Math.abs(d), c = Math.min(a, w);
    let h = -klemm(d, -w - 2, w + 2) * S.b[i] - c * c * .0011;
    if (a > w) { const e = a - w, kb = S.kerb[i]; h += kb * .045 * Math.sin(Math.PI * klemm(e / KB, 0, 1)) ** .6; const g = Math.max(0, e - (kb > .3 ? KB : .25)); h -= Math.min(g, .5) * .07 + g * .004; }
    return h;
  };
  const O = { i: 0, d: 0, f: 0 };
  S.hoeheBei = (x, z, fein) => {
    ort(x, z, O); if (O.i < 0 || O.d > RAND || O.d < -RAND) return gitter(x, z);
    const i = O.i, a = Math.abs(O.d), j = wr(O.f > 0 ? i + 1 : i - 1), y = misch(S.y[i], S.y[j], Math.abs(O.f));
    const t = stufe(RAND - 5, RAND - .5, a); let h = y + S.profil(i, O.d);
    if (t > 0) h = misch(h, gitter(x, z), t);
    const e = a - S.q[i]; if (e > 0) { if (S.kerb[i] > .3 && e < KB) { if (fein) h += .0015 * Math.sin((i + O.f) * Math.PI / .9) * S.kerb[i]; } else h += .015 * rauschen(x / 1.7, z / 1.7) * stufe(.3, 2, e); }
    return h;
  };
  S.normaleBei = (x, z) => { const e = .25, a = S.hoeheBei(x - e, z) - S.hoeheBei(x + e, z), b = S.hoeheBei(x, z - e) - S.hoeheBei(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; };
  S.bodenBei = (i, d) => { const a = Math.abs(d), w = S.q[i]; return a < w ? 'asphalt' : a < w + KB && S.kerb[i] > .3 ? 'kerb' : 'gras'; };

  // --- Wald: erst hinter den Leitplanken ---
  S.waldDichte = (x, z) => klemm(.72 + 1.1 * rauschen(x / 130 + 70, z / 130) + .35 * rauschen(x / 38, z / 38 + 20), 0, 1) * (1 - S.freiBei(x, z));
  const abst = (x, z) => S.abstand[klemm(Math.round((z + HALB) / DX), 0, N - 1) * N + klemm(Math.round((x + HALB) / DX), 0, N - 1)];
  S.baueWald = () => {
    const r = R.zufall(99), B = [];
    const setz = (schritt, min, max) => {
      for (let gz = -HALB + 4; gz < HALB - 4; gz += schritt) for (let gx = -HALB + 4; gx < HALB - 4; gx += schritt) {
        const x = gx + (r() - .5) * schritt * .95, z = gz + (r() - .5) * schritt * .95, p = r(), e = r(), f = r(), s = r(), d0 = abst(x, z);
        if (d0 < min || d0 >= max) continue;
        if (d0 < 70) { ort(x, z, O); const aus = O.d > 0 ? S.ausL[O.i] : S.ausR[O.i], w = Math.abs(O.d) - S.q[O.i] - aus; if (w < 9) continue; }
        const dichte = S.waldDichte(x, z); if (p > dichte * .92) continue;
        const laub = rauschen(x / 90 + 200, z / 90), kief = rauschen(x / 140 - 60, z / 140 + 9);
        let art = laub > .22 && e < .62 ? 3 : kief > .2 && e < .7 ? 2 : e < .5 ? 0 : 1;
        if (f < (dichte < .55 ? .45 : .12)) art = 4;
        const gr = art == 4 ? .55 + s * .7 : .74 + s * .55;
        B.push(x, gitter(x, z) - .06, z, gr, art, e * 6.283, f);
      }
    };
    setz(4, 14, 60); setz(5.6, 60, 160); setz(8, 160, 1e9);
    S.baeume = new Float32Array(B); S.anzahlBaeume = B.length / 7;
    S.hindernisse ??= new Map();
    for (let i = 0; i < B.length; i += 7) if (B[i + 4] != 4 && abst(B[i], B[i + 2]) < 50) S.hindernis(B[i], B[i + 2], .17 * B[i + 3] + .02, B[i + 1] + 9, 1);
  };
  S.hindernis = (x, z, r, oben, hart) => { const k = (x >> 3) + ',' + (z >> 3); let l = S.hindernisse.get(k); if (!l) S.hindernisse.set(k, l = []); l.push({ x, z, r, oben, hart }); };
  S.hindernisseBei = (x, z, f) => { const a = x >> 3, b = z >> 3; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = S.hindernisse.get((a + i) + ',' + (b + j)); if (l) for (const o of l) f(o); } };

  // --- Schattenkarte für die Ferne + Kronendach ---
  S.baueLichtkarte = () => {
    const n = 512, g = 4, dach = new Float32Array(n * n), hoch = new Float32Array(n * n), B = S.baeume;
    for (let i = 0; i < B.length; i += 7) { const X = klemm((B[i] + HALB) / g | 0, 0, n - 1), Z = klemm((B[i + 2] + HALB) / g | 0, 0, n - 1), o = Z * n + X, s = B[i + 3] * (B[i + 4] == 4 ? 4 : 19); dach[o] += B[i + 4] == 4 ? .12 : .42 * B[i + 3]; hoch[o] = Math.max(hoch[o], s); }
    // Tribünen und Boxengebäude werfen auch Schatten
    for (const q of S.bauten || []) for (let t = 0; t <= 1; t += .01) for (let u = 0; u <= 1; u += .05) { const p = S.platz(misch(q.i0, q.i1, t), misch(q.d0, q.d1, u)), X = klemm((p.x + HALB) / g | 0, 0, n - 1), Z = klemm((p.z + HALB) / g | 0, 0, n - 1), o = Z * n + X; hoch[o] = Math.max(hoch[o], q.h); dach[o] = Math.max(dach[o], 3); }
    const weich = a => { const o = new Float32Array(n * n); for (let z = 1; z < n - 1; z++) for (let x = 1; x < n - 1; x++) { const i = z * n + x; o[i] = a[i] * .25 + (a[i - 1] + a[i + 1] + a[i - n] + a[i + n]) * .125 + (a[i - n - 1] + a[i - n + 1] + a[i + n - 1] + a[i + n + 1]) * .0625; } return o; };
    const d = weich(dach), d2 = weich(d), L = S.sonne, hl = Math.hypot(L[0], L[2]), sx = L[0] / hl, sz = L[2] / hl, st = L[1] / hl, aus = new Uint8Array(n * n * 4);
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      const o = z * n + x, wx = x * g - HALB, wz = z * g - HALB, h0 = S.hoehe[z * 2 * N + x * 2]; let T = 1;
      for (let t = 5; t < 190 && T > .03; t += t < 50 ? 4.2 : 9) { const X = (wx + sx * t + HALB) / g | 0, Z = (wz + sz * t + HALB) / g | 0; if (X < 0 || Z < 0 || X >= n || Z >= n) break;
        const h = h0 + 1 + st * t, hb = S.hoehe[Z * 2 * N + X * 2]; if (h < hb) { T = 0; break; } const j = Z * n + X, f = (h - hb) / (hoch[j] + .1); if (f < 1) T *= Math.exp(-d[j] * (1.35 - f) * (t < 50 ? .85 : 1.7)); }
      const da = S.abstand[z * 2 * N + x * 2]; // Rasen an der Strecke = Lichtung
      aus[o * 4] = T * 255; aus[o * 4 + 1] = klemm(d2[o] * 1.15, 0, 1) * 255 * stufe(14, 40, da); aus[o * 4 + 2] = klemm(Math.max(1 - S.waldDichte(wx, wz) * 1.2, 1 - stufe(26, 60, da)), 0, 1) * 255; aus[o * 4 + 3] = 255;
    }
    S.lichtkarte = aus; S.LN = n;
  };
  S.lichtBei = (x, z, k) => { const n = S.LN, X = klemm(Math.round((x + HALB) / 4), 0, n - 1), Z = klemm(Math.round((z + HALB) / 4), 0, n - 1); return S.lichtkarte[(Z * n + X) * 4 + k] / 255; };

  // --- Ort neben der Strecke (i darf auch krumm und außerhalb 0..n sein) ---
  S.platz = (i, d) => { const f = i - Math.floor(i), a = wr(Math.floor(i)), b = wr(a + 1), x0 = misch(S.x[a], S.x[b], f), z0 = misch(S.z[a], S.z[b], f), w = S.w[a] + (((S.w[b] - S.w[a] + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * f;
    const x = x0 + Math.cos(w) * d, z = z0 - Math.sin(w) * d; return { x, z, y: S.hoeheBei(x, z), w, ys: misch(S.y[a], S.y[b], f) }; };

  // --- Kurven erkennen (für Bremsschilder, Reifenstapel und die Gegner) ---
  S.baueKurven = () => {
    const { n } = S, k = glatt(S.k, 4), K = S.kurven = []; let i0 = 0; while (Math.abs(k[i0]) > 1 / 300) i0++;
    for (let t = 0; t < n; t++) { const i = (i0 + t) % n; if (Math.abs(k[i]) < 1 / 300) continue; const se = Math.sign(k[i]); let j = t, mx = 0, wk = 0, sch = i; while (j < t + n && k[(i0 + j) % n] * se > 1 / 300) { const c = k[(i0 + j) % n] * se; wk += c; if (c > mx) { mx = c; sch = (i0 + j) % n; } j++; }
      if (wk > .25) K.push({ von: i, bis: (i0 + j) % n, scheitel: sch, seite: se, radius: 1 / mx, winkel: wk }); t = j; }
    S.notizen = [];
  };

  // --- Alles am Streckenrand ---
  S.baueDeko = () => {
    S.hindernisse = new Map(); const D = S.deko = { pfeile: [], leit: [], reifen: [], schilder: [], werbung: [], posten: [] }, n = S.n, r = R.zufall(31);
    S.bauten = [];
    // Leitplanken: alle 2 m ein Pfosten, links und rechts; rechts an der Start-Ziel-Geraden eine Betonmauer (Boxenmauer)
    for (const se of [1, -1]) { let l = null; for (let i = 0; i < n; i += 2) { const aus = se > 0 ? S.ausL[i] : S.ausR[i], mauer = se < 0 && i >= S.box[0] && i <= S.box[1], d = se * (S.q[i] + aus + (mauer ? 0 : .3)), p = S.platz(i, d);
        if (!l || l.mauer != mauer) { l = { se, mauer, pts: [] }; D.leit.push(l); } l.pts.push({ ...p, i });
      }
      // Kreis schließen
      const a = D.leit.find(q => q.se == se && q.pts[0].i == 0), z = D.leit.filter(q => q.se == se).pop(); if (a && z && a !== z && a.mauer == z.mauer) { z.pts.push(...a.pts); D.leit.splice(D.leit.indexOf(a), 1); } else if (a === z) a.pts.push(a.pts[0]); }
    // Wo die Leitplanke für das Auto anfängt: Abstand vom Fahrbahnrand, je Meter, links und rechts. physik.js lässt das Auto daran entlanggleiten
    const wand = S.wand = [new Float32Array(n), new Float32Array(n)]; for (let i = 0; i < n; i++) { wand[0][i] = S.ausL[i]; wand[1][i] = S.ausR[i] - (i >= S.box[0] && i <= S.box[1] ? .32 : 0); }
    const eng = (se, i, m) => { const W = wand[se > 0 ? 0 : 1]; for (let j = -26; j <= 26; j++) { const k = wr(Math.round(i) + j); W[k] = Math.min(W[k], m + Math.max(0, Math.abs(j) - 2) * .09); } }; // sanft enger werden, keine Kante
    // Reifenstapel vor der Leitplanke außen in langsamen Kurven
    for (const c of S.kurven) { if (c.radius > 75) continue; const aussen = -c.seite; let a = c.von - 40, b = c.bis + 25; if (b < a) b += n;
      for (let i = a; i < b; i += 1.15) { const j = wr(i), aus = aussen > 0 ? S.ausL[j] : S.ausR[j], p = S.platz(i, aussen * (S.q[j] + aus - .35)); D.reifen.push(p); eng(aussen, i, aus - .78); }
      // Bremsschilder 300 / 200 / 100 m vor der Kurve
      if (c.radius < 60) [3, 2, 1].forEach(m => { const i = c.von - 15 - m * 100 + 50, j = wr(i), se = aussen, aus = se > 0 ? S.ausL[j] : S.ausR[j], p = S.platz(i, se * (S.q[j] + Math.min(aus - .8, 4.5))); D.schilder.push({ ...p, m }); }); }
    // Werbebanden auf den Leitplanken an langen Geraden
    let sp = 0; for (let i = 0; i < n; i += 26) { if (Math.abs(S.k[i]) > .003 || Math.abs(S.k[wr(i + 22)]) > .003) continue; const se = (sp++ % 3 == 0) ? -1 : 1; if (se < 0 && i >= S.box[0] - 10 && i <= S.box[1] + 10) continue; const aus = se > 0 ? S.ausL[i] : S.ausR[i]; D.werbung.push({ i, se, d: se * (S.q[i] + aus + .42), art: sp % 8 }); }
    for (const se of [1, -1]) eng(se, S.START, 1.55); // Türme der Startbrücke stehen vor der Leitplanke
    // Tribünen links und rechts der Zielgeraden: gleich lange Stücke mit Lücken, mittig verteilt
    const reihe = (a, b, d0f, se) => { const n = Math.max(1, Math.floor((b - a + 8) / 60)), a0 = Math.round(a + (b - a - (n * 60 - 8)) / 2); for (let k = 0; k < n; k++) { const i = a0 + k * 60, d0 = d0f(i); S.bauten.push({ art: 'tribuene', i0: i, i1: i + 52, d0, d1: d0 + se * 22, h: 16 }); } };
    reihe(S.trib[0], S.trib[1], i => S.q[i] + S.ausL[i] + 5, 1); reihe(S.box[0] + 12, S.box[1], i => -(S.q[i] + 3.2 + 5), -1);
    for (const q of S.bauten) for (let i = q.i0; i <= q.i1; i += 3) for (let t = 0; t <= 1; t += .15) { const p = S.platz(i, misch(q.d0, q.d1, t)); S.hindernis(p.x, p.z, 1.6, p.y + q.h, 1); }
    // Streckenposten-Häuschen
    for (let i = 520; i < n - 100; i += 430) { const se = r() < .5 ? 1 : -1, j = wr(i), aus = se > 0 ? S.ausL[j] : S.ausR[j]; D.posten.push({ ...S.platz(i, se * (S.q[j] + aus + 2.6)), se }); }
  };

  // --- Wunschtempo auf der Strecke (m/s), rückwärts mit Bremsweg gerechnet. grip in g, brems = Verzögerung in m/s² ---
  S.baueTempo = (grip = 1.05, brems = 9, vmax = 80) => { const { n } = S, k = glatt(S.k, 3), v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt(grip * 9.81 / Math.max(Math.abs(k[i]), .0015)));
    for (let r = 0; r < 2; r++) for (let i = 2 * n - 2; i >= 0; i--) { const a = i % n, b = (i + 1) % n; v[a] = Math.min(v[a], Math.sqrt(v[b] ** 2 + 2 * brems)); } return v; };
  // --- Ideallinie: vor der Kurve außen, innen am Scheitel vorbei, am Ausgang wieder nach außen, immer im weitesten Bogen ---
  // Für die sieben Strecken liegt die schnellste Linie fertig gerechnet in linien.js. Für eine neue Strecke wird sie hier angenähert:
  // Jeder Punkt rückt so lange quer zur Straße, bis der Bogen durch seine vier Nachbarn möglichst wenig gekrümmt ist (nicht der kürzeste Weg, sondern der rundeste).
  S.baueLinie = () => { const { n } = S, o = new Float32Array(n), L = R.LINIEN?.[T.id];
    if (L && L.n === n) { const p = L.o.split(',').map(c => c / 1000), m = p.length; // etwa alle 4 m ein Wert, dazwischen weiche Kurve (Catmull-Rom)
      for (let i = 0; i < n; i++) { const f = i * m / n, a = Math.floor(f), u = f - a, p0 = p[(a - 1 + m) % m], p1 = p[a], p2 = p[(a + 1) % m], p3 = p[(a + 2) % m];
        o[i] = p1 + .5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))); }
      S.linie = glatt(glatt(o, 1), 1); return; }
    const nx = new Float32Array(n), nz = new Float32Array(n), g = new Float32Array(n);
    for (let i = 0; i < n; i++) { nx[i] = Math.cos(S.w[i]); nz[i] = -Math.sin(S.w[i]); g[i] = Math.max(0, S.q[i] - 1.35); }
    for (const [sch, runden] of [[40, 400], [24, 500], [14, 700], [8, 900], [5, 900]])
      for (let r = 0; r < runden; r++) for (let q = 0; q < n; q++) { const i = r % 2 ? n - 1 - q : q, a = (i - sch + n) % n, b = (i + sch) % n, c = (i - 2 * sch + n) % n, d = (i + 2 * sch) % n, X = j => S.x[j] + nx[j] * o[j], Z = j => S.z[j] + nz[j] * o[j];
        const mx = (4 * (X(a) + X(b)) - X(c) - X(d)) / 6 - S.x[i], mz = (4 * (Z(a) + Z(b)) - Z(c) - Z(d)) / 6 - S.z[i];
        o[i] = klemm(mx * nx[i] + mz * nz[i], -g[i], g[i]); }
    S.linie = glatt(o, 3); };

  // --- Rasen: kurzes Gras neben der Strecke ---
  S.baueBewuchs = menge => {
    const r = R.zufall(7), { n } = S, gras = new Map(), kraut = new Map();
    const setz = (F, x, y, z, g, art, f) => { const k = (x >> 4) * 4096 + (z >> 4); let l = F.get(k); if (!l) F.set(k, l = []); l.push(x, y, z, g, art, r() * 6.283, f, S.lichtBei(x, z, 1)); };
    for (let i = 0; i < n; i++) for (const se of [-1, 1]) {
      const w = S.q[i], sn = Math.sin(S.w[i]), cs = Math.cos(S.w[i]), ki = S.k[i] * se, aus = se > 0 ? S.ausL[i] : S.ausR[i], anz = menge * 46, von = w + (S.kerb[i] > .3 ? KB + .15 : .35);
      for (let j = 0; j < anz; j++) {
        const d = j < anz * .78 ? von + r() * (aus + 1 - von + w) : w + aus + 1 + r() * r() * 26; if (ki * d > .93) continue;
        if (se < 0 && i >= S.box[0] - 20 && i <= S.box[1] + 20 && d > w + 2.6) continue;
        const i2 = r(), x = S.x[i] + cs * d * se + sn * i2, z = S.z[i] - sn * d * se + cs * i2, e = r();
        const p = rauschen(x / 4.2, z / 4.2) + .5 * rauschen(x / 1.6, z / 1.6 + 30), f = rauschen(x / 23, z / 23 + 70);
        if (d > w + aus + 1 && e > .78 + p * .3) continue; /* gemähter Rasen ist überall dicht, dahinter wächst es unregelmäßig */
        if (ort(x, z, O).i >= 0 && Math.abs(O.d) < S.q[O.i] + .3) continue;
        const y = S.hoeheBei(x, z) - .008, weit = d > w + aus + 1;
        setz(gras, x, y, z, weit ? Math.max(.20, (.22 + .3 * Math.max(0, p)) * (.7 + r() * .6)) : Math.min(.185, (.10 + .06 * Math.max(0, p)) * (.7 + r() * .6)), misch(i / 14 % 1 < .5 ? 0 : 1, .55, stufe(10, 17, d)), f);
      }
    }
    const pack = F => { let ges = 0, a = 0; for (const l of F.values()) ges += l.length; const dat = new Float32Array(ges), felder = [];
      for (const l of F.values()) { const m = l.length / 8; for (let i = m - 1; i > 0; i--) { const j = r() * (i + 1) | 0; for (let t = 0; t < 8; t++) { const h = l[i * 8 + t]; l[i * 8 + t] = l[j * 8 + t]; l[j * 8 + t] = h; } }
        dat.set(l, a); felder.push({ x: Math.floor(l[0] / 16) * 16 + 8, z: Math.floor(l[2] / 16) * 16 + 8, y: l[1], ab: a / 8, n: m }); a += l.length; }
      return { dat, felder }; };
    S.gras = pack(gras); S.kraut = pack(kraut);
  };
  R.Linie = { F: 9, tempo: () => 0, netz: () => null, bauen: () => { } };
  S.baueAlles = () => { S.baueVerlauf(); S.baueHoehen(); S.baueKurven(); S.baueDeko(); S.baueWald(); S.baueLichtkarte(); S.baueLinie(); };
})();
