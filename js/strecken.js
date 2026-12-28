// ===== strecken.js – die sieben Strecken von Grand Lap. Jeden Tag ist eine andere dran, nach der ersten Woche in gemischter Reihenfolge =====
// v: der Verlauf. [Winkel in Grad, Radius in m] = Kurve (+ links, − rechts), [Länge in m] = Gerade.
//    'A' (die Zielgerade) und 'B' werden automatisch so lang, dass sich die Runde schließt.
// spiegel: seitenverkehrt, also andersherum gefahren. zeit: 'tag' oder 'nacht'. regen: nasse Straße
'use strict';
globalThis.R = globalThis.R || {};
(() => {
  R.STRECKEN = [
    { id: 'tanne', name: 'Tannenschleife', v: [['A'], [-45, 60], [70], [-90, 120], [12], [-90, 85], [50], [90, 60], [100], [90, 24], ['B'], [-150, 34], [12], [-45, 90], [100], [45, 90], [30], [-45, 90], [180], [-120, 28]] },
    { id: 'fuchs', name: 'Fuchsrunde', spiegel: true, v: [['A'], [-90, 120], [12], [-90, 24], [20], [110, 40], [140], [-170, 40], [100], [110, 28], [50], [-90, 120], [12], [-30, 180], ['B'], [45, 60], [50], [-130, 36], [20], [-25, 120]] },
    { id: 'eule', name: 'Eulenring', zeit: 'nacht', v: [['A'], [-90, 120], [50], [-60, 100], ['B'], [-75, 40], [50], [-150, 34], [30], [90, 24], [50], [45, 60], [12], [60, 100], [180], [-45, 140], [30], [-135, 26]] },
    { id: 'hirsch', name: 'Hirschkehre', v: [['A'], [-45, 140], [30], [-45, 90], [220], [-130, 36], [70], [-30, 180], [50], [60, 70], [100], [30, 180], [30], [130, 26], [140], [-170, 40], [140], [-45, 60], ['B'], [-115, 28]] },
    { id: 'dachs', name: 'Dachsbogen', spiegel: true, v: [['A'], [-90, 24], [220], [-45, 40], [140], [-90, 120], [50], [-130, 26], [30], [60, 100], [70], [90, 45], [12], [90, 120], [180], [-130, 36], ['B'], [-115, 60]] },
    { id: 'frosch', name: 'Froschteich', regen: true, v: [['A'], [-90, 120], [140], [-130, 36], [12], [110, 28], [12], [-90, 120], ['B'], [-90, 45], [180], [110, 28], [50], [30, 120], [100], [-60, 100], [50], [-110, 40], [50], [-40, 140]] },
    { id: 'igel', name: 'Igelkurve', v: [['A'], [-130, 26], [180], [110, 28], [30], [-30, 120], [50], [-150, 48], [70], [60, 45], [20], [-60, 70], [140], [-90, 85], ['B'], [150, 34], [50], [-130, 55], [30], [-90, 120]] },
  ];
  // Teststrecken: immer offen, egal was heute dran ist. Eine bei Tag, eine bei Nacht, eine im Regen. Weitere einfach dazuschreiben
  R.TESTSTRECKEN = ['tanne', 'eule', 'frosch'];
  // Der Tag wechselt um Mitternacht deutscher Zeit, für alle gleich, egal wo sie wohnen
  const ORT = 'Europe/Berlin';
  const teile = d => { try { return Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ORT, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(t => [t.type, t.value])); } catch { const z = n => String(n).padStart(2, '0'); return { year: d.getFullYear(), month: z(d.getMonth() + 1), day: z(d.getDate()), hour: z(d.getHours()), minute: z(d.getMinutes()), second: z(d.getSeconds()) }; } };
  R.heute = (d = new Date()) => { const t = teile(d); return `${t.year}-${t.month}-${t.day}`; };           // z. B. 2026-12-27
  R.bisMitternacht = (d = new Date()) => { const t = teile(d); return 86400 - (+t.hour * 3600 + +t.minute * 60 + +t.second); }; // Sekunden
  // Welche Strecke ist an einem Tag dran? In der ersten Woche ab dem 27.12.2026 kommen alle der Reihe nach. Danach kommen jede Woche alle in neuer, zufälliger Reihenfolge, für alle Spieler dieselbe.
  // Zwischen zwei Tagen mit derselben Strecke liegen immer mindestens zwei andere, und sie fällt nie zweimal nacheinander auf denselben Wochentag
  const wuerfel = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const WOCHEN = [R.STRECKEN.map((_, i) => i)], woche = w => { while (WOCHEN.length <= w) { const z = wuerfel(2027 + WOCHEN.length * 7919), vor = WOCHEN[WOCHEN.length - 1]; let L; do { L = vor.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } } while (L.slice(0, 2).some(x => vor.slice(-2).includes(x)) || L.some((x, i) => x === vor[i])); WOCHEN.push(L); } return WOCHEN[w]; };
  R.streckeAm = tag => { const [j, m, d] = tag.split('-').map(Number), n = R.STRECKEN.length, nr = Math.round((Date.UTC(j, m - 1, d) - Date.UTC(2026, 11, 27)) / 864e5); return nr < 0 ? ((nr % n) + n) % n : woche(Math.floor(nr / n))[nr % n]; }; // Nummer 0 bis 6
})();
