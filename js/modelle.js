// ===== modelle.js – alle 3D-Modelle: Auto, Räder, Bäume, Holzstapel, Schilder =====
'use strict';
(() => {
  const { V, M, klemm, misch, stufe } = R;
  // Material-Nummern (der Shader entscheidet danach, wie etwas glänzt)
  const MAT = R.MAT = { matt: 0, karosse: 1, gummi: 2, metall: 3, kabine: 4, chrom: 5, rinde: 6, holz: 7, stroh: 8, schild: 9, fels: 10, band: 11, schwarz: 12, felge: 13, plastik: 14, beton: 33, zink: 34, blech: 35, glasfront: 36, planke: 37, reifen: 38, zaun: 39 };
  // Ein Netz besteht aus Punkten: Ort(3) Normale(3) uv(2) Farbe(3) Material(1)
  class Netz {
    constructor() { this.v = []; this.i = []; }
    get n() { return this.v.length / 12; }
    punkt(p, n, u, v, f, m) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, f[0], f[1], f[2], m); return this.n - 1; }
    quad(a, b, c, d, f, m, uv = [0, 0, 1, 1], T) { if (T) [a, b, c, d] = [a, b, c, d].map(p => M.punkt(T, p)); const n = V.norm(V.kreuz(V.sub(b, a), V.sub(d, a))), o = this.n; this.punkt(a, n, uv[0], uv[3], f, m); this.punkt(b, n, uv[2], uv[3], f, m); this.punkt(c, n, uv[2], uv[1], f, m); this.punkt(d, n, uv[0], uv[1], f, m); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    box(c, s, f, m, T) { const [x, y, z] = [s[0] / 2, s[1] / 2, s[2] / 2], p = (a, b, d) => { const q = [c[0] + a * x, c[1] + b * y, c[2] + d * z]; return T ? M.punkt(T, q) : q; };
      for (const [a, b, d, e] of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]) this.quad(p(...a), p(...b), p(...d), p(...e), f, m); }
    // Gitterfläche aus einer Funktion P(u,v); glatte Normalen. ringV: geschlossen in v
    flaeche(P, nu, nv, f, m, ringV, uvf) { const o = this.n, Q = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) Q.push(P(i / nu, j / nv)); const w = nv + 1, at = (i, j) => Q[klemm(i, 0, nu) * w + (ringV ? ((j % nv) + nv) % nv : klemm(j, 0, nv))];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { let n = V.kreuz(V.sub(at(i, j + 1), at(i, j - 1)), V.sub(at(i + 1, j), at(i - 1, j))); if (V.len(n) < 1e-7) { const k = i ? i - 1 : 1, c = at(i, j); n = [0, 0, 0]; for (let a = 0; a < nv; a++) n = V.add(n, V.kreuz(V.sub(at(k, a), c), V.sub(at(k, a + 1), c))); let mi = [0, 0, 0]; for (let a = 0; a < nv; a++) mi = V.add(mi, V.mul(at(k, a), 1 / nv)); if (V.dot(n, V.sub(c, mi)) < 0) n = V.mul(n, -1); } const u = uvf ? uvf(i / nu, j / nv) : [i / nu, j / nv]; this.punkt(at(i, j), V.norm(n), u[0], u[1], f, m); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * w + j; this.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); } }
    rohr(a, b, r0, r1, f, m, seg = 10, deckel = true, dm = m, uvL = 1) { const ax = V.norm(V.sub(b, a)), h = Math.abs(ax[1]) < .9 ? [0, 1, 0] : [1, 0, 0], x = V.norm(V.kreuz(h, ax)), y = V.kreuz(ax, x), ring = (c, r, t) => V.add(c, V.add(V.mul(x, Math.cos(t) * r), V.mul(y, Math.sin(t) * r)));
      this.flaeche((u, v) => ring(V.misch(a, b, u), misch(r0, r1, u), v * 6.28318), 1, seg, f, m, true, (u, v) => [v, u * uvL]);
      if (deckel) for (const [c, r, s] of [[a, r0, -1], [b, r1, 1]]) { const n = V.mul(ax, s), o = this.punkt(c, n, .5, .5, f, dm); for (let k = 0; k <= seg; k++) { const t = k / seg * 6.28318; this.punkt(ring(c, r, t), n, .5 + Math.cos(t) * .5, .5 + Math.sin(t) * .5, f, dm); } for (let k = 0; k < seg; k++) s > 0 ? this.i.push(o, o + 1 + k, o + 2 + k) : this.i.push(o, o + 2 + k, o + 1 + k); } }
    kugel(c, s, f, m, nu = 10, nv = 16, T, beule) { this.flaeche((u, v) => { const a = u * Math.PI, b = v * 6.28318; let d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; const k = beule ? beule(d) : 1; const p = [c[0] + d[0] * s[0] * k, c[1] + d[1] * s[1] * k, c[2] + d[2] * s[2] * k]; return T ? M.punkt(T, p) : p; }, nu, nv, f, m, true); }
  }
  R.Netz = Netz;
  // --- Autos: fertige Modelle aus autos/, ohne Marken, gepackt mit werkzeug/autos_packen.py ---
  const skript = n => new Promise((ok, nein) => { const s = document.createElement('script'); s.src = n; s.onload = () => { s.remove(); ok(); }; s.onerror = () => nein(Error('Datei fehlt: ' + n)); document.head.append(s); });
  R.skript = skript;
  const bytes = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
  // Bilder laden, ohne dass der Browser die ausgepackten Fassungen (bis 64 MB je Bild) für sich behält: als Bitmap auspacken und nach Gebrauch mit R.bildWeg sofort freigeben.
  // Immer nur eines auf einmal, sonst liegen beim Laden alle großen Bilder gleichzeitig im Speicher.
  let bildDran = Promise.resolve(); const nacheinander = f => { const p = bildDran.then(f); bildDran = p.catch(() => { }); return p; };
  const auspackenBild = async src => { let b = null; if (src.startsWith('data:')) b = new Blob([bytes(src.slice(src.indexOf(',') + 1))], { type: /^data:([^;]+)/.exec(src)[1] }); else try { const a = await fetch(src); if (a.ok) b = await a.blob(); } catch { } if (b) try { return await createImageBitmap(b, { premultiplyAlpha: 'none' }); } catch { }
    const im = new Image(); im.src = src; await im.decode(); try { return await createImageBitmap(im, { premultiplyAlpha: 'none' }); } catch { return im; } };
  const bildLaden = R.bildLaden = src => nacheinander(() => auspackenBild(src));
  R.bildWeg = b => { if (!b) return; if (b.close) b.close(); else b.src = ''; };
  // Bildpunkte als Zahlen (für Flächen, Zuschauer, Zweige), w x h oder in Originalgröße
  R.bildPunkte = (src, w, h) => nacheinander(async () => { const b = await auspackenBild(src), c = document.createElement('canvas'); c.width = w || b.width; c.height = h || b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, c.width, c.height); R.bildWeg(b); const d = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 1; return d; });
  const auspacken = async t => new Uint8Array(await new Response(new Blob([bytes(t)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  // Modell-Datei lesen: JSON (Maße, Anzahlen), dann je Netz Ort, uv, Normale, Farbe, Material und die Dreieckslisten, alles als Differenzen zum Vorgänger
  const lesen = u => { const kl = new DataView(u.buffer).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + kl))); let o = 4 + kl;
    const spalte16 = (z, n, st, k) => { let w = 0; for (let i = 0; i < n; i++) { w = (w + (u[o + i] | u[o + n + i] << 8)) << 16 >> 16; z[i * st + k] = w; } o += n * 2; }, spalte8 = (z, n, st, k) => { for (let i = 0; i < n; i++) z[i * st + k] = u[o + i]; o += n; };
    const dreiecke = (len, m, gross) => { const a = gross ? new Uint32Array(m * 3) : new Uint16Array(m * 3), e = o + len; let q = 0, a0 = 0, erst = 0; while (o < e) { let v = 0, s = 1, x; do { x = u[o++]; v += (x & 127) * s; s *= 128; } while (x > 127); const d = v % 2 ? -(v + 1) / 2 : v / 2; if (q % 3 == 0) { erst = a0 + d; a0 = erst; a[q++] = erst; } else a[q++] = erst + d; } return a; };
    const netze = K.netze.map(N => { const n = N.n, D = { n, sk: K.skala, dy: 0, pos: new Int16Array(n * 3), uv: new Uint16Array(n * 2), nor: new Int8Array(n * 3), col: new Uint8Array(n * 3), mat: new Uint8Array(n), listen: {} };
      for (let k = 0; k < 3; k++) spalte16(D.pos, n, 3, k); for (let k = 0; k < 2; k++) spalte16(D.uv, n, 2, k); for (let k = 0; k < 3; k++) spalte8(D.nor, n, 3, k); for (let k = 0; k < 3; k++) spalte8(D.col, n, 3, k); spalte8(D.mat, n, 1, 0);
      for (const [k, [len, m]] of Object.entries(N.listen)) D.listen[k] = dreiecke(len, m, n > 65535); return D; });
    return { meta: K.meta, body: netze[0], rad: netze[1], sattel: netze[2] || null }; };
  // Welche Dateien gehören zu welchem Auto? * = Bilder in groß (Computer) oder klein (Handy)
  const DATEIEN = { start: { netz: 'start', uAtlas: 'start_farbe_*', uLiv: 'start_lack_*' }, coupe: { netz: 'coupe', uAtlas: 'coupe_farbe_*' }, kombi: { netz: 'kombi', uAtlas: 'kombi_farbe_*' }, gt: { netz: 'gt', uAtlas: 'gt_farbe_*', uNAtlas: 'gt_form_*', uLiv: 'gt_lack_*' }, spezial: { netz: 'gt', uAtlas: 'gt_farbe_*', uNAtlas: 'gt_form_*', uLiv: 'spezial_lack_*' } };
  R.ladeAuto = async (key, G) => { const F = DATEIEN[key], art = R.handy ? 'klein' : 'gross'; if (!R.autoDaten?.[F.netz]) await skript(`autos/${F.netz}.js`);
    const V = lesen(await auspacken(R.autoDaten[F.netz])), tx = {}; R.autoDaten[F.netz] = null;
    // Bilder nacheinander: auspacken, gleich auf die Grafikkarte, sofort wieder weg (jedes braucht ausgepackt bis zu 64 MB)
    for (const [u, leer, rand] of [['uAtlas', [128, 128, 128, 255], true], ['uNAtlas', [128, 128, 255, 255], true], ['uLiv', [255, 255, 255, 255], false]]) { const b = F[u] ? await bildLaden(`autos/${F[u].replace('*', art)}.jpg`) : null; tx[u] = G.tex(b, leer, rand); R.bildWeg(b); }
    return { ...V, tx, key }; };
  R.autoTeile = V => ({ auto: { ...V.body, dy: -R.autodaten.sp + (R.autodaten.modelY || 0) }, rad: { ...V.rad, dy: 0 }, sattel: V.sattel ? { ...V.sattel, dy: 0 } : null });


  // --- Bäume: Ort(3) Normale(3) uv(2) Info(4: Schicht, Licht innen/außen, Wind, 1 = Blattwerk) ---
  // h = Höhe, r = Kronenradius, von = Beginn der Krone, form: 0 = Kegel (Fichte), 1 = Kugel (Kiefer, Birke)
  R.BAUM = [{ h: 20, r: 3.7, von: .06, form: 0 }, { h: 21, r: 3.0, von: .30, form: 0 }, { h: 18.5, r: 3.9, von: .46, form: 1 }, { h: 16, r: 4.1, von: .20, form: 1 }, { h: 5, r: 1.75, von: .02, form: 0 }];
  R.baueBaum = art => {
    const r = R.zufall(100 + art * 7), v = [], ix = [], B = R.BAUM[art], H = B.h, Z = R.tex.ZWEIG, BO = R.tex.BODEN, von = B.von * H;
    const p = (a, n, u, w, i) => { v.push(...a, ...n, u, w, ...i); return v.length / 12 - 1; };
    const bieg = art == 3 ? .5 : art == 2 ? .35 : .08, mitte = h => [Math.sin(h / H * 3 + art) * bieg, h, Math.cos(h / H * 2.3) * bieg - bieg]; const r0 = [.20, .18, .20, .14, .05][art];
    const stamm = (P, ra, seg, lay, vl) => { const o = v.length / 12; P.forEach((c, i) => { for (let k = 0; k <= seg; k++) { const a = k / seg * 6.28318; p([c[0] + Math.cos(a) * ra[i], c[1], c[2] + Math.sin(a) * ra[i]], [Math.cos(a), .05, Math.sin(a)], k / seg * 2, c[1] / vl, [lay, c[1] < von ? misch(.9, .45, klemm(c[1] / von, 0, 1) ** 3) : B.form ? .45 : .16, c[1] / H * .25, 0]); } }); for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < seg; k++) { const a = o + i * (seg + 1) + k; ix.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2); } };
    { const n = art == 4 ? 4 : 10, P = [], ra = []; for (let i = 0; i <= n; i++) { const t = i / n, h = t * t * .3 * H + t * .7 * H; P.push(mitte(h)); ra.push(r0 * (1 - t) ** .8 + .012 + .16 * r0 / .19 * Math.exp(-h * 2.2)); } stamm(P, ra, art == 4 ? 5 : 10, art == 3 ? BO.birke : BO.rinde, art == 3 ? 2.4 : 1.7); }
    // Karte mit Zweigbild entlang einer gebogenen Achse P (Punkte), quer = Richtung nach "oben im Bild", oben/unten = Abstand zur Achse, V = Ausschnitt im Bild
    // Schicht + Zufallszahl (0 … .4): damit verschwinden beim Wechsel zum Bild in der Ferne die Zweige nacheinander statt gepunktet
    const zz = R.zufall(900 + art * 13);
    const karte = (P, quer, oben, unten, lay0, V, ao, nAussen) => { const lay = lay0 + zz() * .4, o = v.length / 12, n = P.length - 1; P.forEach((c, i) => { const t = i / n; for (const s of [0, 1]) { const q = typeof quer == 'function' ? quer(t) : quer, a = V3.add(c, V3.mul(q, s ? -unten : oben)), au = V3.norm(V3.add(nAussen(a), V3.mul(q, s ? -.15 : .25))); p(a, au, .004 + t * .992, V[0] + (V[1] - V[0]) * (s ? .996 : .004), [lay, ao * misch(.62, 1, t) * (s ? .86 : 1), .20 + t * .70 + c[1] / H * .3, 1]); } }); for (let i = 0; i < n; i++) { const a = o + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }, V3 = V;
    if (B.form == 0) { // Fichte: Quirle aus Ästen; jeder Ast = Wedel von oben gesehen + Vorhang aus hängenden Kammzweigen
      const sch = art == 4 ? .25 : .47; let w = r() * 6;
      for (let h = von; h < H - .35; h += sch * (.75 + r() * .5) * misch(1.05, .55, h / H)) { const t = (h - von) / (H - von), l = B.r * ((1 - t) ** .80 * .95 + .05) * (t < .10 ? .76 + t * 2.4 : 1), n = t > .85 ? 4 : t > .6 ? 5 : 6; for (let k = 0; k < n; k++) { w += 6.28318 / n + (r() - .5) * .45; const L = l * (.80 + r() * .34), d = [Math.cos(w), 0, Math.sin(w)], a = mitte(h + (r() - .5) * .18), hoch = misch(-.10, .62, t ** 1.4), fall = misch(.42, .10, t), seg = L > 1.4 ? 3 : 2, P = [];
          for (let i = 0; i <= seg; i++) { const q = i / seg; P.push([a[0] + d[0] * L * q, a[1] + (hoch * q - fall * q * q + fall * .55 * q ** 4) * L, a[2] + d[2] * L * q]); } const quer = [-d[2], 0, d[0]], ro = (r() - .5) * .9, qr = V.norm([quer[0] * Math.cos(ro), Math.sin(ro), quer[2] * Math.cos(ro)]), ao = misch(.62, 1, t) * (.78 + r() * .40), au = c => { const m = mitte(c[1]); return V.norm([c[0] - m[0], (.30 + t * .5) * l + .2, c[2] - m[2]]); }, va = r() < .5 ? 0 : .5, vb = r() < .5 ? 0 : .5;
          karte(P, qr, L * .25, L * .25, Z.oben, [va, va + .5], ao, au); if (t < .93) karte(P, V.norm([quer[0] * (r() - .5) * .7, 1, quer[2] * (r() - .5) * .7]), L * .12, L * .38, Z.seite, [vb, vb + .5], ao * .92, au); } w += .7; }
      // dunkles Inneres: dichte Zweige direkt am Stamm, damit man nicht durch den Baum hindurch auf den Stamm sieht
      for (let h = von + .2, k = 0; h < H * .9; h += sch * 1.5, k++) { const t = (h - von) / (H - von), g = Math.max(.35, B.r * (1 - t) * .42), a = k * 2.39996, d = [Math.cos(a), -.25, Math.sin(a)], m = mitte(h); karte([V.add(m, V.mul(d, -g)), m, V.add(m, V.mul(d, g))], [0, 1, 0], g * .55, g * .8, Z.oben, [k % 2 / 2, k % 2 / 2 + .5], .26, c => V.norm([c[0] - m[0], .5, c[2] - m[2]])); }
      for (let k = 0; k < 3; k++) { const g = art == 4 ? .55 : 1.15, a = k * 1.05, d = [Math.cos(a), 0, Math.sin(a)], u = mitte(H - g * .92); karte([u, V.add(u, [0, g * .5, 0]), V.add(u, [0, g, 0])], d, g * .25, g * .25, Z.oben, [0, .5], 1, c => V.norm([c[0] - u[0], .8, c[2] - u[2]])); }
      if (art < 2) for (let h = 1.7; h < von + 2; h += .38 + r() * .4) { w += 2.1 + r(); const L = (art ? 1.6 : 1.2) * (.6 + r() * .8), d = [Math.cos(w), 0, Math.sin(w)], a = mitte(h), P = [a, V.add(a, [d[0] * L, -.10 * L, d[2] * L])]; karte(P, V.norm([-d[2] * .4, 1, d[0] * .4]), L * .25, L * .25, Z.duerr, r() < .5 ? [0, .5] : [.5, 1], .85, () => [d[0], .4, d[2]]); }
    } else { // Kiefer und Birke: Äste, an deren Enden Polster aus Zweigen sitzen
      const kiefer = art == 2, lay = kiefer ? Z.kiefer : Z.birke, mz = (von + H) / 2, hz = (H - von) / 2, au = c => { const m = mitte(mz); return V.norm([(c[0] - m[0]) / B.r, (c[1] - mz) / hz * .8 + .35, (c[2] - m[2]) / B.r]); };
      const polster = (c, g, n = 3) => { const w0 = r() * 3.14, q = V.len([(c[0]) / B.r, (c[1] - mz) / hz, (c[2]) / B.r]), ao = klemm(.38 + .62 * q, .4, 1); for (let k = 0; k < n; k++) { const w = w0 + k * 3.14159 / n + (r() - .5) * .3, d = [Math.cos(w), (r() - .5) * .25, Math.sin(w)], ob = V.norm([(r() - .5) * .35, 1, (r() - .5) * .35]), a = V.add(c, V.mul(d, -g / 2)), b = V.add(c, V.mul(d, g / 2)); karte([a, b], ob, kiefer ? g * .60 : g * .42, kiefer ? g * .40 : g * .58, lay, [0, 1], ao, au); }
        if (kiefer) { const w = r() * 6.28, d = [Math.cos(w), .1, Math.sin(w)], q2 = [-Math.sin(w), .15, Math.cos(w)]; karte([V.add(c, V.mul(d, -g * .5)), V.add(c, V.mul(d, g * .5))], q2, g * .5, g * .5, lay, [0, 1], ao, au); } };
      const n = kiefer ? 15 : 21; for (let i = 0; i < n; i++) { const t = i / (n - 1), h = misch(von + .4, H * .965, t), w = i * 2.39996 + r() * .7, L = B.r * (kiefer ? misch(.95, .34, t ** 1.6) : Math.sqrt(Math.max(.10, 1 - (2 * t - .86) ** 2 * .8)) * .92) * (.78 + r() * .3), a = mitte(h), st = kiefer ? .30 : .62, e = [a[0] + Math.cos(w) * L, h + L * st, a[2] + Math.sin(w) * L], m = V.add(V.misch(a, e, .5), [0, kiefer ? -.10 : .22, 0]); stamm([a, m, e], kiefer ? [.075, .05, .022] : [.052, .034, .012], 5, kiefer ? BO.rinde : BO.rinde, 1.5);
        const np = kiefer ? 4 : 5; for (let k = 0; k < np; k++) { const q = kiefer ? .50 + k / np * .58 : .28 + k / np * .84, s = [(r() - .5) * (kiefer ? 1.3 : 1.5), (kiefer ? .15 + r() * .5 : -.35 - r() * .7), (r() - .5) * (kiefer ? 1.3 : 1.5)]; polster(V.add(V.misch(a, e, q), s), (kiefer ? 1.75 : 2.05) * (.82 + r() * .42), kiefer ? 2 : 2); } }
      polster(mitte(H - .55), kiefer ? 2.0 : 2.2, 3); polster(V.add(mitte(H - 1.6), [.5, 0, .4]), 2, 2);
      if (kiefer) for (let h = 4; h < von; h += 1 + r()) { const w = r() * 6.28, L = 1 + r(), a = mitte(h), d = [Math.cos(w), 0, Math.sin(w)]; karte([a, V.add(a, [d[0] * L, .05, d[2] * L])], [0, 1, 0], L * .25, L * .25, Z.duerr, [0, .5], .85, () => [d[0], .4, d[2]]); }
    }
    return { v: new Float32Array(v), i: new Uint16Array(ix) };
  };
  // Gras: ein Büschel aus 160 Halmen (je 3 Dreiecke in der Nähe, 1 Dreieck weiter weg). Wie viele gezeichnet werden, entscheidet die Entfernung
  R.baueHalme = () => { const r = R.zufall(41), v = [], i3 = [], i1 = [], n = 160; for (let k = 0; k < n; k++) { const w = k * 2.39996 + r() * .5, ra = Math.sqrt((((k * .618034) % 1) + r() * .15)), x = Math.cos(w) * ra, z = Math.sin(w) * ra, B = [r() * 6.283, .62 + r() * .62, (r() - .3) * 1.15, k / n], o = v.length / 8; for (const [s, y] of [[-1, 0], [1, 0], [-1, .55], [1, .55], [0, 1]]) v.push(x, z, s, y, ...B); i3.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); i1.push(o, o + 1, o + 4); } return { v: new Float32Array(v), i: new Uint16Array([...i3, ...i1]), n, ab1: i3.length }; };

  // --- Ideallinie als Fahrhilfe: blaue Pfeile auf der schnellsten Linie; Wunschtempo steckt in der Farbe (r = m/s / 100), damit sie rot werden, wenn man zu schnell ist ---
  R.baueLinieNetze = () => { const S = R.strecke; if (!S.linie) S.baueLinie(); const n = Math.ceil(S.n / 64), E = Array.from({ length: n }, () => new Netz()), T = R.pilotTempo({ mu: .80 * R.haft(), mub: .75 * R.haft(), ab: .7 * R.druck() }), v = T.v; /* Tempo auf der Linie selbst, mit etwas Reserve beim Bremsen */
    /* Start-Ziel-Gerade ohne Pfeile: von der Ziellinie aus vor und zurück, solange die Strecke geradeaus läuft. Vor der ersten Kurve kommen sie rechtzeitig zum Bremsen zurück */ const z0 = S.ZIEL ?? S.START ?? 0, w0 = S.w[z0], gerade = j => Math.abs(Math.atan2(Math.sin(S.w[S.wrap(j)] - w0), Math.cos(S.w[S.wrap(j)] - w0))) < .1; let ga = z0, gb = z0; while (z0 - ga < S.n / 3 && gerade(ga - 1)) ga--; while (gb - z0 < S.n / 3 && gerade(gb + 1)) gb++; const aufGerade = i => { const d = ((i - ga) % S.n + S.n) % S.n; return d >= 0 && d <= gb - ga && v[i] > 62 && v[S.wrap(i + 45)] > 62; }; S.geradeAB = [ga, gb];
    const arm = [[-.95, 1.1], [-.3, 1.1], [.95, 0], [.3, 0]]; // ein Arm des Pfeils (längs, quer); der andere ist gespiegelt
    for (let i = 0; i < S.n; i += 4) { if (aufGerade(i)) continue; const o = S.linie[i], c = S.platz(i, o), va = S.wrap(i - 2), vb = S.wrap(i + 2), dx = T.X[vb] - T.X[va], dz = T.Z[vb] - T.Z[va], dl = Math.hypot(dx, dz) || 1, tx = dx / dl, tz = dz / dl, qx = tz, qz = -tx /* Pfeile zeigen entlang der Linie, nicht entlang der Straße */, N = E[Math.floor(i / 64)], f = [v[i] / 100, 0, 0];
      for (const se of [1, -1]) { const k = N.n; for (const [l, q] of arm) N.punkt([c.x + tx * l + qx * q * se, c.y + .035, c.z + tz * l + qz * q * se], [0, 1, 0], i, 0, f, 32); N.i.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2); } }
    return E; };
  // Alles am Streckenrand, in Abschnitte zu je 64 m einsortiert (streckenrand.js)
  R.baueDekoNetze = () => R.ringNetze();
})();
