// ===== physik.js – Fahrphysik: Motor, Getriebe, Allrad, Federung, Reifen =====
'use strict';
(() => {
  const { klemm, misch, V } = R;
  // --- Fahrzeugdaten: hier kannst du das Auto abstimmen ---
  const D = R.autodaten = {
    masse: 1260, traegheit: [1750, 2400, 560],          // kg / Drehträgheit um Quer-, Hoch- und Längsachse
    radstand: 2.39, spur: 1.598, sp: .50,                // m; sp = Höhe des Schwerpunkts
    radR: .3445, radTraegheit: 1.6,
    feder: [36000, 33000], daempfEin: [3000, 2800], daempfAus: [4300, 4000], weg: .27, stabi: [9000, 13000],
    gaenge: [-11.5, 0, 13.2, 9.3, 7.0, 5.55, 4.5, 3.75], // Gesamtübersetzung: R, N, 1..6
    drehmoment: [[0, 190], [1500, 250], [2500, 390], [3500, 450], [4500, 450], [5500, 415], [6500, 365], [7400, 300], [8000, 0]],
    maxRpm: 7500, bremse: 7600, bremsVorn: .58, handbremse: 3600, lenk: .56, cw: .78, abtrieb: .9, vorn: null, grip: 1, modelY: 0, spurV: 0, spurH: 0,
  };
  // Griffigkeit je Untergrund: mu = Haftung, s = Schlupf beim besten Grip, roll = Rollwiderstand
  const BODEN = { schotter: { mu: 1.08, s: 1, roll: .018 }, rand: { mu: .92, s: 1.15, roll: .045 }, gras: { mu: 1.25, s: 1.1, roll: .05, renn: 1 }, matsch: { mu: .84, s: 1.3, roll: .04 }, asphalt: { mu: 1.42, s: .95, roll: .013, renn: 1 }, kerb: { mu: 1.42, s: .95, roll: .014, renn: 1 } }; /* renn: Rennreifen auf Asphalt – greifen früher, hinten wie vorn, kaum Abriss am Limit */
  // --- Leicht zu fahren (Wunsch vom 27.12.): kein Umkippen, kein Schleudern. Grip 1.5 mit dreh 9000, rutsch 5, rand 9 war SML zu einfach, davor war es mit Grip 1.2 zu schwer ---
  // hebel = wie stark Kurven und Bremsen das Auto neigen (1 = wie echt), neig = größte Neigung zur Straße, frei = so hoch darf es höchstens abheben (m),
  // dreh = wie fest das Auto der Lenkung folgt, rutsch = bremst seitliches Rutschen, wiese = Bremswirkung der Wiese, rand = Halt am Randstein
  const L = R.LEICHT = { hebel: .35, neig: .10, frei: .05, dreh: 4500, rutsch: 2, wiese: .60, rand: 4 };
  const moment = rpm => { const T = D.drehmoment; for (let i = 1; i < T.length; i++) if (rpm < T[i][0]) return misch(T[i - 1][1], T[i][1], (rpm - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return 0; };
  // Reifenkennlinie auf losem Boden: steiler Anstieg, danach fällt der Grip nur wenig ab -> driften lohnt sich
  const kennlinie = (s, ab = .13) => s < 1 ? s * (1.75 - .75 * s * s) : 1 - ab * (1 - Math.exp(-(s - 1) * .9));
  const BASIS = JSON.parse(JSON.stringify(D)), oben = () => D.weg + .02 + D.radR - .09 - D.sp; let OBEN = oben(); // obere Befestigung der Federbeine
  // Die Autos: hier stehen nur ihre Maße, so sitzen die Räder am Modell (Radstand, Spur, Radgröße, radH = Hinterräder etwas größer). Das Fahrwerk steht in GLEICH, wie schnell sie sind, in STUFE.
  // Gerechnet wird bei allen außer dem Startauto mit demselben Stand (STAND): Ein langes oder schmales Auto lenkt träger und dreht innen eher durch, dann wäre es für Ungeübte nicht schneller als ein billigeres.
  R.AUTOS = {
    start: { radstand: 2.699, spur: 1.60, spurV: 1.529, spurH: 1.668, radR: .312, modelY: -.067 },
    coupe: { radstand: 2.779, spur: 1.56, spurV: 1.559, spurH: 1.559, radR: .357, modelY: -.07 },
    kombi: { radstand: 2.857, spur: 1.70, spurV: 1.707, spurH: 1.695, radR: .347, modelY: -.135 },
    gt: { radstand: 2.63, spur: 1.72, radR: .34, modelY: -.07, radH: 1.044 },
    spezial: { radstand: 2.63, spur: 1.72, radR: .34, modelY: -.07, radH: 1.044 } };
  const STAND = { radstand: 2.63, spur: 1.72 };
  // Grundwerte für alle Autos: Leistung, Gewicht, Getriebe, Reifen, Abtrieb, Bremsen und Fahrwerk. Genau so fährt das Startauto.
  // Die Übersetzung wird an die Radgröße angepasst, damit größere Räder nicht von allein schneller machen.
  R.GLEICH = { masse: 1200, traegheit: [1800, 2400, 550], radTraegheit: 1.6, feder: [100000, 105000], daempfEin: [7000, 7000], daempfAus: [9800, 9800], weg: .11, stabi: [30000, 24000],
    drehmoment: [[0, 230], [1500, 340], [2500, 410], [3500, 455], [4500, 480], [5500, 495], [6500, 485], [7500, 450], [8300, 400], [8700, 0]], maxRpm: 8400,
    bremse: 9300, bremsVorn: .6, handbremse: 3000, lenk: .52, cw: 1.35, abtrieb: 3.5, vorn: 0, grip: 1.24, sp: .42 };
  // Tempo der Autos (Wunsch vom 27.12.: Das Startauto ist das langsamste, mit jedem teureren geht es eine Stufe schneller, das für 15.000 Münzen ist das schnellste).
  // Jede Stufe bringt ungefähr eine Sekunde pro Runde. JE_STUFE = so viel kommt je Stufe dazu: kraft = Motor, lang = längere Gänge (mehr Endtempo), grip = Reifen und Bremsen, abtrieb = Druck auf die Straße.
  // Stufe 1 sind genau die Grundwerte, daran hängen die Computerzeiten und die Bestzeiten der Spieler. Ein neues, schnelleres Auto bekommt einfach Stufe 6. Nachmessen: werkzeug/auto_tempo.js
  R.STUFE = { start: 1, coupe: 2, kombi: 3, spezial: 4, gt: 5 };
  R.JE_STUFE = { kraft: .15, lang: .03, grip: .015, abtrieb: .10 };
  const NASS = .88; R.haft = () => 1.42 * (D.grip || 1) * (R.regen ? NASS : 1); // Haftung auf der Straße mit dem gewählten Auto, danach richten sich die roten Pfeile und die Computerfahrer
  R.druck = () => D.abtrieb / R.GLEICH.abtrieb; // Abtrieb des gewählten Autos, gemessen am Startauto
  const GANG = [-12, 0, 12.4, 8.9, 6.9, 5.5, 4.5, 3.7];
  R.waehleAuto = k => { const A = R.AUTOS[k] || R.AUTOS.start, B = k in R.AUTOS && k != 'start' ? STAND : A, n = (R.STUFE[k] || 1) - 1, mal = q => 1 + n * R.JE_STUFE[q], f = (A.radR || .322) / .322 / mal('lang'); Object.assign(D, JSON.parse(JSON.stringify(BASIS)), B, { radR: A.radR, modelY: A.modelY, bild: A }, JSON.parse(JSON.stringify(R.GLEICH)), { gaenge: GANG.map(g => g * f) });
    for (const m of D.drehmoment) m[1] *= mal('kraft'); D.grip *= mal('grip'); D.bremse *= mal('grip'); D.abtrieb *= mal('abtrieb'); OBEN = oben(); };
  const O = { i: 0, d: 0, f: 0 };

  R.Auto = class {
    constructor() {
      const ort = (A, i) => [(i % 2 ? -1 : 1) * (i < 2 ? A.spurV || A.spur : A.spurH || A.spur) / 2, i < 2 ? A.radstand * .52 : -A.radstand * .48]; // x, z = damit wird gerechnet, bx, bz = dort sieht man das Rad
      this.raeder = [0, 1, 2, 3].map(i => ({ x: ort(D, i)[0], z: ort(D, i)[1], bx: ort(D.bild || D, i)[0], bz: ort(D.bild || D, i)[1], vorn: i < 2, w: 0, dreh: 0, ein: .12, einAlt: .12, kraft: 0, schlupf: 0, quer: 0, laengs: 0, boden: 'schotter', kontakt: false, lenk: 0, p: [0, 0, 0] }));
      this.setze(R.strecke.START - 6);
    }
    setze(i, d = 0) { // Auto auf die Straße stellen (d = seitlich, + = links)
      const S = R.strecke; i = S.wrap ? S.wrap(i) : i; const w = S.w[i], x = S.x[i] + Math.cos(w) * d, z = S.z[i] - Math.sin(w) * d; this.p = [x, S.hoeheBei(x, z) + D.sp + .12, z]; this.v = [0, 0, 0]; this.om = [0, 0, 0];
      const n = S.normaleBei(x, z), vor = V.norm([Math.sin(w), (S.y[S.wrap ? S.wrap(i + 2) : Math.min(i + 2, S.n - 1)] - S.y[i]) / 2, Math.cos(w)]), li = V.norm(V.kreuz(n, vor));
      this.X = li; this.Z = vor; this.Y = V.kreuz(vor, li);
      this.gang = 2; this.rpm = 1100; this.lade = 0; this.schaltZeit = 0; this.lenkung = 0; this.gas = 0; this.brems = 0; this.hand = 0; this.auto = this.auto ?? true; this.aufprall = 0; this.luft = 0; this.tempo = 0; this.vLang = 0; this.beta = 0; this.index = i; this.quer = d;
      for (const r of this.raeder) { r.w = 0; r.ein = r.einAlt = .12; r.kraft = D.masse * 9.81 / 4; }
    }
    welt(l) { const { X, Y, Z, p } = this; return [p[0] + X[0] * l[0] + Y[0] * l[1] + Z[0] * l[2], p[1] + X[1] * l[0] + Y[1] * l[1] + Z[1] * l[2], p[2] + X[2] * l[0] + Y[2] * l[1] + Z[2] * l[2]]; }
    vPunkt(r) { const o = this.om, v = this.v; return [v[0] + o[1] * r[2] - o[2] * r[1], v[1] + o[2] * r[0] - o[0] * r[2], v[2] + o[0] * r[1] - o[1] * r[0]]; }
    hoch() { if (this.gang < 7 && this.schaltZeit <= 0) { this.gang++; this.schaltZeit = .13; this.schaltet = 1; } }
    runter() { if (this.gang > 2 && this.schaltZeit <= 0) { const n = Math.abs(this.achsW || 0) * D.gaenge[this.gang - 1] * 9.55; if (n < D.maxRpm * 1.04) { this.gang--; this.schaltZeit = .11; this.schaltet = -1; } } }

    // e = Eingabe {lenk -1..1 (+ = links), gas, bremse, hand, hilfe}
    schritt(e, dt) {
      const m = D.masse, X = this.X, Y = this.Y, Z = this.Z, vz = V.dot(this.v, Z), vx = V.dot(this.v, X), v = Math.hypot(vz, vx);
      this.vLang = vz; this.tempo = V.len(this.v);
      const F = [0, -9.81 * m, 0], T = [0, 0, 0];
      // Drehhilfe: Das Auto dreht sich genau so schnell, wie gelenkt wird, und nie schneller, als die Reifen schaffen. Mit der Handbremse darf es rutschen
      const haft = this.haftung(v), los = e.hand > .3 ? .2 : 1;
      { const gier = V.dot(this.om, Y), mx = haft * .92 / Math.max(v, 4), soll = klemm(vz * Math.tan(this.lenkung) / D.radstand * .95, -mx, mx); if (Y[1] > .6 && !e.startet) T[1] -= (gier - soll) * L.dreh * los * klemm((v - 3) / 9, 0, 1); }
      const kraft = (r, f) => { F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; T[0] += r[1] * f[2] - r[2] * f[1]; T[1] += r[2] * f[0] - r[0] * f[2]; T[2] += r[0] * f[1] - r[1] * f[0]; };
      // --- Pedale: Stillstand + Bremse = Rückwärtsgang ---
      let gas = e.gas, br = e.bremse;
      if (this.gang === 0) { if (e.gas > .1 && vz > -1.2) this.gang = 2; else { gas = e.bremse; br = e.gas; } }
      else if (e.bremse > .3 && vz < .7 && e.gas < .1) { if (vz < .7 && !e.startet) this.gang = 0; }
      this.gas += klemm(gas - this.gas, -dt * 18, dt * 14); this.brems += klemm(br - this.brems, -dt * 18, dt * 13); this.hand = e.hand;
      // --- Lenkung: bei hohem Tempo weniger Einschlag; Räder stellen sich im Drift selbst in Fahrtrichtung ---
      const beta = v > 2.5 && vz > 0 ? Math.atan2(vx, vz) : 0; this.beta = beta;
      // Rutschbremse: Rutscht das Auto quer, wird die Seitwärtsbewegung sanft weggenommen
      { const q = klemm(Math.abs(beta) - .07, 0, .35) * los; if (q > 0 && this.kontakte) { const f = -vx * m * L.rutsch * q / .35; F[0] += X[0] * f; F[2] += X[2] * f; } }
      const maxL = this.maxLenk(v);
      const ziel = klemm(e.lenk * maxL + beta * (e.hilfe ?? .75) * 1.3 * klemm((v - 2) / 8, 0, 1), -D.lenk, D.lenk);
      this.lenkung += klemm(ziel - this.lenkung, -dt * 6.5, dt * 6.5);

      // --- Motor & Antrieb ---
      const R0 = this.raeder, i = D.gaenge[this.gang]; const wv = (R0[0].w + R0[1].w) / 2, wh = (R0[2].w + R0[3].w) / 2, wm = this.achsW = e.hand > .3 ? wv : (wv + wh) / 2;
      const gek = Math.abs(wm * i) * 9.5493; // Drehzahl, die die Räder vorgeben
      const kupplung = klemm(gek / 2600, 0, 1), frei = e.startet ? misch(1100, 5200, this.gas) : misch(1050, 4300, this.gas);
      const sollRpm = gek > frei || kupplung >= 1 ? Math.max(gek, 1000) : Math.max(gek, frei);
      if (this.schaltZeit > 0) { this.schaltZeit -= dt; this.rpm += (Math.max(gek, 1000) - this.rpm) * Math.min(1, dt * 28); } else this.rpm += (sollRpm - this.rpm) * Math.min(1, dt * 22);
      this.lade += ((this.gas * klemm((this.rpm - 1800) / 2000, 0, 1)) - this.lade) * dt * (this.gas > .5 ? 4.5 : 7);
      let motor = this.schaltZeit > 0 || e.startet ? 0 : moment(this.rpm) * this.gas * (.62 + .38 * this.lade); this.begrenzer = false;
      if (this.rpm > D.maxRpm) { motor = 0; this.begrenzer = true; }
      if (!e.startet) motor -= (1 - this.gas) * (22 + this.rpm * .009) * klemm(gek / 1500, 0, 1);
      // Traktionskontrolle: drehen die Antriebsräder durch, wird das Motormoment kurz zurückgenommen
      { const an = D.vorn === 0 ? [R0[2], R0[3]] : R0; let sm = 0; for (const r of an) if (r.kontakt) sm = Math.max(sm, r.laengs * Math.sign(this.gang ? 1 : -1)); const soll = e.tc ? klemm(1 - (sm - 1.3) / 2.5, .2, 1) : 1; this.tcF = (this.tcF ?? 1) + (soll - (this.tcF ?? 1)) * Math.min(1, dt * (soll < (this.tcF ?? 1) ? 60 : 8)); if (motor > 0) motor *= this.tcF; }
      const rad = motor * i * .9; // Nm an allen Rädern zusammen
      if (this.auto && this.gang > 1 && this.schaltZeit <= 0 && !e.startet) {
        const kontakt = R0.filter(r => r.kontakt).length > 1, vr = Math.abs(vz) / D.radR * 9.5493;
        const kf = D.maxRpm / 7500; // Schaltpunkte folgen der Drehzahlgrenze des jeweiligen Autos
        if (this.rpm > D.maxRpm - 450 && vr * i > 5300 * kf && this.gang < 7 && kontakt) this.hoch();
        else if (this.gang > 2 && vr * D.gaenge[this.gang - 1] < (this.brems > .2 ? 6300 : 5000 + 500 * this.gas) * kf && (this.brems > .1 || vr * i < 3900 * kf)) this.runter();
      }
      // Sperrdifferenziale: gleichen Drehzahl-Unterschiede aus
      const sperre = (a, b, k, max) => klemm((a - b) * k, -max, max);
      const tm = e.hand > .3 || D.vorn === 0 ? 0 : sperre(wv, wh, 160, 900), tv = sperre(R0[0].w, R0[1].w, 70, 420), th = sperre(R0[2].w, R0[3].w, 90, 620);
      const anteilV = D.vorn ?? (e.hand > .3 ? 1 : .46);

      // --- Räder ---
      let kont = 0; const S = R.strecke;
      for (const r of R0) { // Einfedern
        const oben = this.welt([r.x, OBEN, r.z]); r.oben = oben;
        const c = Math.cos(this.lenkung), s = Math.sin(this.lenkung);
        const tief = D.weg + .02 + D.radR, spitze = [oben[0] - Y[0] * tief, 0, oben[2] - Y[2] * tief];
        const h0 = S.hoeheBei(spitze[0], spitze[2], true); // Reifenaufstandsfläche glättet Kanten und Rillen (ca. 35 cm lang)
        r.hF = r.hF === undefined || this.tempo < .3 ? h0 : r.hF + (h0 - r.hF) * (1 - Math.exp(-Math.max(this.tempo, 2) * dt / .9)); const h = Math.abs(h0 - r.hF) > .25 ? h0 : r.hF, hoehe = (oben[1] - h) / Math.max(Y[1], .25);
        r.einAlt = r.ein; r.ein = klemm(tief - hoehe, 0, D.weg + .06); r.kontakt = r.ein > 0 && Y[1] > .2; r.hBoden = h; r.mitte = [r.bx, OBEN - tief + r.ein + D.radR, r.bz];
      }
      { // Straße unter dem Auto als Ebene durch die vier Räder: N zeigt senkrecht von ihr weg, hS = ihre Höhe in der Mitte
        const [a, b, c, d] = R0.map(r => [r.oben[0] - Y[0] * r.oben[1] / Math.max(Y[1], .3) + Y[0] * r.hBoden / Math.max(Y[1], .3), r.hBoden, r.oben[2] - Y[2] * r.oben[1] / Math.max(Y[1], .3) + Y[2] * r.hBoden / Math.max(Y[1], .3)]);
        const f = [a[0] + b[0] - c[0] - d[0], a[1] + b[1] - c[1] - d[1], a[2] + b[2] - c[2] - d[2]], l = [a[0] + c[0] - b[0] - d[0], a[1] + c[1] - b[1] - d[1], a[2] + c[2] - b[2] - d[2]], N = V.norm(V.kreuz(f, l)); this.N = N[1] > .5 ? N : [0, 1, 0]; this.hS = (a[1] + b[1] + c[1] + d[1]) / 4; }
      for (let q = 0; q < 4; q++) {
        const r = R0[q], a = r.vorn ? 0 : 1, gegen = R0[q ^ 1]; const ta = r.vorn ? tm : -tm;
        // Antriebsmoment: Verteilung vorne/hinten + Sperren
        let Tr = rad * (r.vorn ? anteilV : 1 - anteilV) / 2 - ta / 2 + (q % 2 ? 1 : -1) * (r.vorn ? tv : th);
        let Tb = D.bremse * this.brems * (r.vorn ? D.bremsVorn : 1 - D.bremsVorn) / 2 + (r.vorn ? 0 : D.handbremse * this.hand / 2); if (Math.abs(r.slAlt || 0) > 1.25) Tb *= .25; // ABS
        r.lenk = r.vorn ? this.lenkung * (1 + (q % 2 ? -1 : 1) * .06 * Math.sign(this.lenkung)) : 0;
        if (r.kontakt) {
          kont++;
          const ev = (r.ein - r.einAlt) / dt, st = D.stabi[a] * (r.ein - gegen.ein);
          let fn = D.feder[a] * r.ein + klemm(ev, -3, 5) * (ev > 0 ? D.daempfEin[a] : D.daempfAus[a]) + st;
          if (r.ein > D.weg - .04) fn += (r.ein - D.weg + .04) * 260000; // Anschlagpuffer
          fn = klemm(fn, 0, 42000); r.kraft = fn; r.fnF = r.fnF === undefined ? fn : r.fnF + (fn - r.fnF) * Math.min(1, dt * 30); const fg = Math.max(r.fnF, fn * .35); // Reifen glätten kurze Stöße: Grip folgt der Radlast nur träge
          const rr = [r.oben[0] - Y[0] * (r.oben[1] - r.hBoden) - this.p[0], r.hBoden - this.p[1], r.oben[2] - Y[2] * (r.oben[1] - r.hBoden) - this.p[2]];
          r.p = [this.p[0] + rr[0], r.hBoden, this.p[2] + rr[2]];
          const n = S.normaleBei(r.p[0], r.p[2]); r.n = n;
          const ort = S.ort(r.p[0], r.p[2], O), ad = Math.abs(O.d), w = O.i < 0 ? 0 : S.q[O.i]; r.abst = O.d; r.idx = O.i;
          r.boden = O.i < 0 ? 'gras' : S.ring ? S.bodenBei(O.i, O.d) : ad < w - .5 ? (S.as[O.i] ? 'asphalt' : S.nass(O.i, O.d) > .5 ? 'matsch' : 'schotter') : ad < w + .7 ? 'rand' : 'gras'; if (S.see && r.boden == 'gras' && S.imWasser(r.p[0], r.p[2], -.1)) r.boden = 'matsch'; const B = BODEN[r.boden];
          const c = Math.cos(r.lenk), s = Math.sin(r.lenk); let vor = [Z[0] * c + X[0] * s, Z[1] * c + X[1] * s, Z[2] * c + X[2] * s];
          const vn = V.dot(vor, n); vor = V.norm([vor[0] - n[0] * vn, vor[1] - n[1] * vn, vor[2] - n[2] * vn]); const sei = V.kreuz(n, vor);
          const vp = this.vPunkt(rr), vl = V.dot(vp, vor), vq = V.dot(vp, sei);
          const bez = Math.max(Math.abs(vl), Math.abs(r.w * D.radR) * .6, 2.6);
          // Schlupf: wie stark rutscht der Reifen längs und quer?
          const mu = B.mu * (r.boden == 'asphalt' || r.boden == 'kerb' ? D.grip || 1 : 1) * (R.regen ? NASS : 1) * (1.08 - .08 * fg / (m * 2.45)) , sl0 = (B.renn ? .1 : .13) * B.s, sq0 = (B.renn ? (r.vorn ? .1 : .095) : (r.vorn ? .13 : .17)) * B.s;
          const sl = (r.w * D.radR - vl) / bez / sl0; r.slAlt = sl; const _sl = sl, sq = -vq / bez / sq0, sg = Math.hypot(sl, sq) + 1e-6;
          const f = mu * fg * Math.min(kennlinie(sg, B.renn ? .045 : .13), 1), steif = f / sg / bez; // Sekantensteifigkeit
          const fq = steif * -vq / sq0;
          // Raddrehzahl halb-implizit rechnen (bleibt auch bei großem Schlupf stabil)
          const I = D.radTraegheit, kR = steif / sl0 * D.radR * D.radR;
          let wn = (r.w + dt / I * (Tr + steif / sl0 * vl * D.radR)) / (1 + dt / I * kR);
          const roll = r.boden == 'gras' ? B.roll + L.wiese * klemm((this.tempo - 14) / 22, 0, 1) : B.roll, bm = (Tb + B.roll * fn * D.radR) * dt / I / (1 + dt / I * kR); wn = Math.abs(wn) <= bm ? 0 : wn - Math.sign(wn) * bm;
          const fl = steif / sl0 * (wn * D.radR - vl); r.w = wn;
          const ff = Math.hypot(fl, fq), kl = ff > mu * fg * 1.02 ? mu * fg * 1.02 / ff : 1;
          // Die Federkraft wirkt senkrecht zur Straße (nicht zum schrägen Randstein), die Reifenkräfte greifen weiter oben an als in echt: So legt sich das Auto in Kurven kaum zur Seite
          const N = this.N; kraft(rr, [N[0] * fn, N[1] * fn, N[2] * fn]);
          kraft([rr[0], rr[1] * L.hebel, rr[2]], [(vor[0] * fl + sei[0] * fq) * kl, (vor[1] * fl + sei[1] * fq) * kl, (vor[2] * fl + sei[2] * fq) * kl]);
          if (roll > B.roll) { const w = -(roll - B.roll) * fn / Math.max(v, 5); F[0] += this.v[0] * w; F[2] += this.v[2] * w; }
          // Rollwiderstand als Kraft, falls das Rad frei läuft
          r.schlupf = Math.hypot(wn * D.radR - vl, vq); r.quer = vq; r.laengs = wn * D.radR - vl;
        } else { r.kraft = 0; r.schlupf = 0; const bm = Tb * dt / D.radTraegheit; r.w += Tr * dt / D.radTraegheit; r.w = Math.abs(r.w) <= bm ? 0 : r.w - Math.sign(r.w) * bm; r.w *= 1 - dt * .3; r.p = [r.oben[0], r.oben[1] - .5, r.oben[2]]; }
        r.w = klemm(r.w, -260, 260); r.dreh += r.w * dt;
      }
      this.luft = kont ? 0 : this.luft + dt; this.kontakte = kont;
      if (kont < 4) { const z = (4 - kont) * 5 * m; F[0] -= this.N[0] * z; F[1] -= this.N[1] * z; F[2] -= this.N[2] * z; } // verliert ein Rad den Boden, zieht es das Auto zurück auf die Straße
      // --- Luftwiderstand und Abtrieb ---
      const lw = -D.cw * this.tempo * (this.windschatten ?? 1); // Windschatten: hinter einem Auto weniger Luftwiderstand F[0] += this.v[0] * lw * .62; F[1] += this.v[1] * lw * .62; F[2] += this.v[2] * lw * .62;
      const ab = D.abtrieb * vz * vz * .5; kraft([Z[0] * -.1, Z[1] * -.1, Z[2] * -.1], [-Y[0] * ab, -Y[1] * ab, -Y[2] * ab]);

      this.kollision(kraft, dt);
      // --- Bewegung ausrechnen ---
      const a = 1 / m * dt; this.v[0] += F[0] * a; this.v[1] += F[1] * a; this.v[2] += F[2] * a;
      this.p[0] += this.v[0] * dt; this.p[1] += this.v[1] * dt; this.p[2] += this.v[2] * dt;
      const I = D.traegheit, o = [V.dot(this.om, X), V.dot(this.om, Y), V.dot(this.om, Z)], t = [V.dot(T, X), V.dot(T, Y), V.dot(T, Z)];
      o[0] += (t[0] - (I[2] - I[1]) * o[1] * o[2]) / I[0] * dt; o[1] += (t[1] - (I[0] - I[2]) * o[2] * o[0]) / I[1] * dt; o[2] += (t[2] - (I[1] - I[0]) * o[0] * o[1]) / I[2] * dt;
      const dr = kont ? 1 - dt * .25 : 1 - dt * .9; for (let q = 0; q < 3; q++) o[q] *= dr;
      this.om = [X[0] * o[0] + Y[0] * o[1] + Z[0] * o[2], X[1] * o[0] + Y[1] * o[1] + Z[1] * o[2], X[2] * o[0] + Y[2] * o[1] + Z[2] * o[2]];
      const dreh = u => { const k = V.kreuz(this.om, u); return [u[0] + k[0] * dt, u[1] + k[1] * dt, u[2] + k[2] * dt]; };
      this.Z = V.norm(dreh(Z)); const Yn = dreh(Y); this.X = V.norm(V.kreuz(Yn, this.Z)); this.Y = V.kreuz(this.Z, this.X);
      this.halte(); this.wand(dt);
      S.ort(this.p[0], this.p[2], O); if (O.i >= 0) { this.index = O.i; this.quer = O.d; } else this.quer = 999;
    }
    // Wie schnell das Auto seitlich höchstens beschleunigen kann (m/s²): Reifen + Abtrieb
    haftung(v) { return 1.4 * D.grip * (R.regen ? NASS : 1) * (9.81 + D.abtrieb * .5 * v * v / D.masse); }
    // Größter Lenkeinschlag bei diesem Tempo: so viel, wie die Reifen umsetzen können, und etwas Zugabe
    maxLenk(v) { return Math.min(D.lenk, D.radstand * this.haftung(v) / Math.max(v * v, 9) + .15); }
    // Umkippen unmöglich: Das Auto darf sich nur ein wenig gegen die Straße neigen und kaum abheben. Was darüber hinausgeht, wird hier sofort zurückgenommen
    halte() { const N = this.N; let Y = this.Y; const c = V.dot(Y, N), q = [Y[0] - N[0] * c, Y[1] - N[1] * c, Y[2] - N[2] * c], s = Math.hypot(q[0], q[1], q[2]);
      if (s > L.neig || c < 0) { const k = L.neig / Math.max(s, 1e-6), g = Math.sqrt(1 - L.neig * L.neig); Y = this.Y = V.norm([N[0] * g + q[0] * k, N[1] * g + q[1] * k, N[2] * g + q[2] * k]);
        const z = V.dot(this.Z, Y); this.Z = V.norm([this.Z[0] - Y[0] * z, this.Z[1] - Y[1] * z, this.Z[2] - Y[2] * z]); this.X = V.kreuz(Y, this.Z);
        const a = V.mul(V.kreuz(N, q), 1 / Math.max(s, 1e-6)), w = V.dot(this.om, a); if (w > 0) this.om = V.sub(this.om, V.mul(a, w)); }
      const mitte = this.hS + D.sp + .06, vS = -(N[0] * this.v[0] + N[2] * this.v[2]) / N[1]; // vS = wie schnell die Straße unter dem Auto steigt oder fällt
      if (this.p[1] > mitte + L.frei) { this.p[1] = mitte + L.frei; if (this.v[1] > vS) this.v[1] = vS; } else if (this.p[1] < mitte - .10) { this.p[1] = mitte - .10; if (this.v[1] < vS) this.v[1] = vS; } }
    // Leitplanke als glatte Wand: Das Auto gleitet daran entlang, bleibt nicht hängen und wird nicht herumgeschleudert. Am Randstein hält es sich ein wenig fest
    wand(dt) { const S = R.strecke; this.planke = false; S.ort(this.p[0], this.p[2], O); if (O.i < 0) return; const i = O.i, se = O.d < 0 ? -1 : 1, w = S.w[i], ax = Math.cos(w) * se, az = -Math.sin(w) * se, d = Math.abs(O.d), q = S.q[i], X = this.X, Z = this.Z;
      const zx = Z[0] * ax + Z[2] * az, xx = X[0] * ax + X[2] * az, vn = this.v[0] * ax + this.v[2] * az; // zx = Nase zeigt nach außen, vn = Tempo nach außen
      const rand = klemm((d - q + .5) / 1.4, 0, 1); if (rand > 0 && vn > 0) { const b = L.rand * rand * klemm(vn / 2.5, 0, 1) * dt; this.v[0] -= ax * b; this.v[2] -= az * b; }
      const t = d + Math.abs(xx) * .92 + Math.abs(zx) * 2.2 - q - S.wand[se > 0 ? 0 : 1][i]; if (t <= 0) return; this.planke = true; // berührt sie gerade (zählt für die Tagesaufgaben)
      const r = Math.min(t, .04), v0 = Math.hypot(this.v[0], this.v[2]), reib = v0 > 14 ? 1 - 5 * dt / v0 : 1; this.p[0] -= ax * r; this.p[2] -= az * r; this.v[0] *= reib; this.v[2] *= reib; // Schrammen kostet Tempo
      if (vn > 0) { const v = Math.hypot(this.v[0], this.v[2]), ab = vn > 1.5 ? 1 - Math.min(.45, .06 + .7 * vn / Math.max(v, 1)) : 1; this.v[0] = (this.v[0] - ax * vn * 1.12) * ab; this.v[2] = (this.v[2] - az * vn * 1.12) * ab; if (vn > 1) { this.aufprall = Math.max(this.aufprall, vn); this.aufprallOrt = [this.p[0] + ax * .9, this.p[1], this.p[2] + az * .9]; } }
      if (zx > -.02) { const Y = this.Y, g = V.dot(this.om, Y), soll = -Math.sign(xx || 1) * (zx + .06) * 6, u = (soll - g) * Math.min(1, dt * 70); this.om = [this.om[0] + Y[0] * u, this.om[1] + Y[1] * u, this.om[2] + Y[2] * u]; } }
    impuls(r, P) { // Kraftstoß P (Welt) am Punkt r (relativ zum Schwerpunkt)
      const I = D.traegheit; this.v = V.add(this.v, V.mul(P, 1 / D.masse)); const L = V.kreuz(r, P), o = [V.dot(L, this.X) / I[0], V.dot(L, this.Y) / I[1], V.dot(L, this.Z) / I[2]];
      this.om = V.add(this.om, [this.X[0] * o[0] + this.Y[0] * o[1] + this.Z[0] * o[2], this.X[1] * o[0] + this.Y[1] * o[1] + this.Z[1] * o[2], this.X[2] * o[0] + this.Y[2] * o[1] + this.Z[2] * o[2]]); }
    stoss(r, n, tiefe, e, mu, dt, masse = 1) { // Aufprall an Punkt r mit Richtung n
      const vp = this.vPunkt(r), vn = V.dot(vp, n); if (vn < 0) {
        const I = D.traegheit, kr = V.kreuz(r, n), l = [V.dot(kr, this.X), V.dot(kr, this.Y), V.dot(kr, this.Z)], k = 1 / D.masse + l[0] * l[0] / I[0] + l[1] * l[1] / I[1] + l[2] * l[2] / I[2];
        const j = -(1 + e) * vn / k * masse; const t = V.sub(vp, V.mul(n, vn)), tl = V.len(t), jt = tl > .01 ? Math.min(mu * j, tl / k * .6) : 0, P = V.add(V.mul(n, j), tl > .01 ? V.mul(t, -jt / tl) : [0, 0, 0]);
        this.v = V.add(this.v, V.mul(P, 1 / D.masse)); const L = V.kreuz(r, P), o = [V.dot(L, this.X) / I[0], V.dot(L, this.Y) / I[1], V.dot(L, this.Z) / I[2]];
        this.om = V.add(this.om, [this.X[0] * o[0] + this.Y[0] * o[1] + this.Z[0] * o[2], this.X[1] * o[0] + this.Y[1] * o[1] + this.Z[1] * o[2], this.X[2] * o[0] + this.Y[2] * o[1] + this.Z[2] * o[2]]);
        if (-vn > 1) { this.aufprall = Math.max(this.aufprall, -vn); this.aufprallOrt = V.add(this.p, r); }
      }
      this.p = V.add(this.p, V.mul(n, tiefe * .4));
    }
    kollision(kraft, dt) {
      const S = R.strecke;
      S.hindernisseBei(this.p[0], this.p[2], o => { // Bäume, Holz, Steine: Kreis gegen Rechteck
        if (this.p[1] - .35 > o.oben) return; const dx = o.x - this.p[0], dz = o.z - this.p[2], lx = dx * this.X[0] + dz * this.X[2], lz = dx * this.Z[0] + dz * this.Z[2];
        const cx = klemm(lx, -.93, .93), cz = klemm(lz, -2.25, 2.30), ex = cx - lx, ez = cz - lz, d = Math.hypot(ex, ez); if (d >= o.r || lx === cx && lz === cz && !d) { if (d) return; }
        let nx, nz, t; if (d > 1e-4) { nx = ex / d; nz = ez / d; t = o.r - d; } else { const a = .93 - Math.abs(lx), b = 2.28 - Math.abs(lz); if (a < b) { nx = -Math.sign(lx); nz = 0; t = a + o.r; } else { nx = 0; nz = -Math.sign(lz); t = b + o.r; } }
        if (o.hart <= 0) { if (!o.um) { o.um = 1; o.vx = this.v[0]; o.vz = this.v[2]; this.umgefahren = o; } return; }
        const n = V.norm([this.X[0] * nx + this.Z[0] * nz, 0, this.X[2] * nx + this.Z[2] * nz]), y = 0;
        this.stoss([this.X[0] * cx + this.Z[0] * cz, y, this.X[2] * cx + this.Z[2] * cz], n, Math.min(t, .2), .12, .25, dt, Math.min(1, o.hart));
      });
    }
  };
  // --- Zwei Autos stoßen zusammen: jedes Auto = zwei Kreise (vorne, hinten) ---
  R.autoStoss = (a, b, faktor = 1) => { let st = 0; if (Math.abs(a.p[0] - b.p[0]) > 6 || Math.abs(a.p[2] - b.p[2]) > 6 || Math.abs(a.p[1] - b.p[1]) > 3) return 0;
    for (const za of [1.3, -1.25]) for (const zb of [1.3, -1.25]) {
      const ca = [a.p[0] + a.Z[0] * za, a.p[2] + a.Z[2] * za], cb = [b.p[0] + b.Z[0] * zb, b.p[2] + b.Z[2] * zb], dx = ca[0] - cb[0], dz = ca[1] - cb[1], d = Math.hypot(dx, dz), RR = 1.92; if (d >= RR || d < 1e-4) continue;
      const n = [dx / d, 0, dz / d], m = [(ca[0] + cb[0]) / 2, (a.p[1] + b.p[1]) / 2 - .1, (ca[1] + cb[1]) / 2], ra = V.sub(m, a.p), rb = V.sub(m, b.p), rel = V.sub(a.vPunkt(ra), b.vPunkt(rb)), vn = V.dot(rel, n);
      if (vn < 0) { const j = -(1.25) * vn / (2 / D.masse) * .8 * faktor, t = V.sub(rel, V.mul(n, vn)), tl = V.len(t), jt = tl > .01 ? Math.min(.3 * j, tl * D.masse / 4) : 0, P = V.add(V.mul(n, j), tl > .01 ? V.mul(t, -jt / tl) : [0, 0, 0]);
        a.impuls(ra, P); b.impuls(rb, V.mul(P, -1)); st = Math.max(st, -vn); }
      const t = (RR - d) * .5; a.p = V.add(a.p, V.mul(n, t * .5)); b.p = V.add(b.p, V.mul(n, -t * .5)); }
    if (st > 1) { a.aufprall = Math.max(a.aufprall, st); b.aufprall = Math.max(b.aufprall, st); } return st; };

})();
