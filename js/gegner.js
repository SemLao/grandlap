// ===== gegner.js – die Gegner: fahren die Ideallinie, bremsen vor Kurven, überholen und weichen aus =====
'use strict';
(() => {
  const { klemm, misch, V } = R;
  // Abstand von a nach b entlang der Strecke (−n/2 .. n/2), + = b liegt vorne
  const diff = (a, b, n) => { let d = (b - a) % n; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return d; };
  R.streckenDiff = diff;
  // Windschatten für alle Autos ausrechnen
  R.windschatten = alle => { const S = R.strecke; for (const a of alle) { let f = 1; for (const o of alle) { if (o === a) continue; const rel = diff(a.index, o.index, S.n); if (rel > 3 && rel < 40 && Math.abs(o.quer - a.quer) < 1.8) f = Math.min(f, 1 - .5 * (1 - rel / 40)); } a.windschatten = f; } };
  R.Fahrer = class {
    // staerke: 1 = am Limit, 0.9 = 10 % langsamer in Kurven
    constructor(auto, staerke, tempo) { this.a = auto; this.st = staerke; this.tempo = tempo; this.seite = 0; this.seiteZiel = 0; this.steht = 0; this.e = {}; this.fehler = 0; this.zufall = Math.random() * 100; }
    steuer(dt, alle, los) {
      const S = R.strecke, a = this.a, n = S.n, i = a.index, v = a.tempo, e = this.e, D = R.autodaten;
      // --- Wunschtempo (etwas vorausschauen, damit rechtzeitig gebremst wird) ---
      const bremsBlick = S.wrap(i + 4 + v * .30);
      let soll = this.tempo[bremsBlick] * this.st, wunschSeite = 0, frei = true;
      // --- Andere Autos: auffahren vermeiden, überholen, Platz lassen ---
      const linie = S.linie[S.wrap(i + 6 + v * .5)];
      for (const o of alle) { if (o === a) continue; const rel = diff(i, o.index, n), dq = o.quer - (linie + this.seite);
        if (rel > 0 && rel < 34 && Math.abs(o.quer - a.quer) < 2.9 + rel * .02) { // vor mir, in meiner Spur
          const schneller = v - o.tempo; if (schneller > -1.5) { frei = false; const raum = S.q[S.wrap(i + rel)] - 1.3; wunschSeite = o.quer > 0 ? klemm(o.quer - 3.4, -raum, raum) - linie : klemm(o.quer + 3.4, -raum, raum) - linie; if (Math.abs(o.quer + (o.quer > 0 ? -3.4 : 3.4)) > raum + .5) wunschSeite = (o.quer > 0 ? 1 : -1) * 0; }
          if (rel < 13 && Math.abs(o.quer - a.quer) < 2.1) soll = Math.min(soll, o.tempo + (rel - 6) * .35); }
        else if (rel > -7 && rel <= 0 && Math.abs(o.quer - a.quer) < 2.4) { wunschSeite += (a.quer > o.quer ? 1 : -1) * .8; } // neben mir: etwas Abstand
      }
      if (frei) wunschSeite = 0;
      this.seiteZiel = wunschSeite; this.seite += klemm(this.seiteZiel - this.seite, -dt * 2.2, dt * 2.2);
      // --- Lenken: auf einen Punkt der Linie vor dem Auto zielen ---
      const blick = 5.5 + v * .42, j = S.wrap(i + blick), q = S.q[j] - 1.1, ziel = S.platz(i + blick, klemm(S.linie[j] + this.seite, -q, q));
      const zx = ziel.x - a.p[0], zz = ziel.z - a.p[2], lx = zx * a.X[0] + zz * a.X[2], lz = zx * a.Z[0] + zz * a.Z[2];
      const wi = Math.atan2(lx, Math.max(lz, .5)), maxL = D.lenk * misch(1, .72, klemm((v - 5) / 34, 0, 1));
      e.lenk = klemm((wi * 1.55 - V.dot(a.om, a.Y) * .06) / maxL, -1, 1); e.analog = true; e.hilfe = .85; e.hand = 0; e.tc = 1;
      // --- Gas und Bremse ---
      if (Math.abs(a.quer) > S.q[S.wrap(i)] + 1.5) soll = Math.min(soll, 18); // auf dem Rasen vorsichtig
      const dv = soll - v; e.gas = klemm(dv * .7 + .35, 0, 1) * (Math.abs(a.beta) > .22 ? .45 : 1); e.bremse = dv < -.6 ? klemm(-dv * .32, 0, 1) : 0; if (e.bremse) e.gas = 0;
      if (!los) { e.gas = .55; e.bremse = 0; e.startet = true; e.hand = 1; e.lenk = 0; } else e.startet = false;
      // --- festgefahren? ---
      this.steht = los && v < 1.5 ? this.steht + dt : 0; this.zurueck = this.steht > 3.5 || a.Y[1] < .3;
      return e;
    }
  };
})();
