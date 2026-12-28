// ===== aufgaben.js – die Tagesaufgaben: welche drei es heute sind und was eine gefahrene Runde dafür zählt =====
// Jeden Tag gibt es drei: immer eine Zeitaufgabe, dazu eine zum Mitnehmen und eine fürs Können. Alle Spieler bekommen am selben Tag dieselben Arten
// (nur wer erst ein Auto hat, bekommt statt „2 verschiedene Autos“ „5 Runden fahren“, denn ein zweites kann er sich am Anfang noch nicht leisten).
// Wie schwer sie sind, richtet sich nach dem Spieler: Wer schneller ist, bekommt eine schnellere Zeit. So sind sie für jeden zu schaffen
// (nachgerechnet mit werkzeug/aufgaben_pruefen.js). Gespeichert und bezahlt wird in stand.js, gezeigt in anzeige.js.
'use strict';
(() => {
  const { klemm, misch } = R, LOHN = 500; // Münzen je Aufgabe
  const MITNEHMEN = ['autos', 'runden', 'steigern'], KOENNEN = ['planke', 'bremse', 'fahrer', 'wiese', 'tempo'];
  // Höchsttempo je Strecke: [guter Fahrer, Anfänger] in km/h, gemessen mit den Computerfahrern
  const TEMPO = { tanne: [231, 160], fuchs: [226, 160], eule: [244, 175], hirsch: [234, 160], dachs: [235, 170], frosch: [227, 150], igel: [241, 155] };
  const tagNr = tag => { const [j, m, d] = tag.split('-').map(Number); return Math.max(0, Math.round((Date.UTC(j, m - 1, d) - Date.UTC(2026, 11, 27)) / 864e5)); };

  // Die drei Aufgaben eines Tages. koennen = so schnell ist der Spieler sonst, gemessen an MIA (1 = genau so schnell, 1,2 = ein Fünftel langsamer, 0 = neu hier).
  // best = seine Bestzeit auf der Strecke von heute, falls er schon gefahren ist, autos = wie viele Autos er hat. Eine Aufgabe ist [Art, wie oft, Wert]
  const fuer = (tag, nr, koennen = 0, best = 0, autos = 2) => { const id = R.STRECKEN[nr].id, Z = R.VORGABEN[id].zeiten, mia = Z[0][1], t = tagNr(tag), neu = !koennen && !best, k = best ? best / mia : koennen || 1.36, oft = k < 1.06 ? 3 : k < 1.2 ? 2 : 1;
    const sek = neu ? mia * 1.5 : best ? best * (1.01 + .2 * Math.max(0, k - .95)) : mia * k * (1.05 + .35 * Math.max(0, k - 1)), zeit = sek < 65 ? Math.ceil(sek - .05) : Math.ceil((sek - .5) / 5) * 5;
    const wert = { autos: () => [2], runden: () => [5], steigern: () => [2], planke: () => [oft], wiese: () => [oft], bremse: () => [1],
      fahrer: () => [1, Z.find(z => z[1] >= mia * k * (1.04 + .2 * Math.max(0, k - 1))) || Z.at(-1)], // der schnellste Computerfahrer, der für ihn zu schlagen ist
      tempo: () => [1, neu ? 150 : Math.floor(misch(TEMPO[id][0] * .95, TEMPO[id][1], klemm((k - .95) / .2, 0, 1)) / 5) * 5] };
    return [['zeit', 3, zeit], ...[MITNEHMEN[t % 3], KOENNEN[t % 5]].map(a => a == 'autos' && autos < 2 ? 'runden' : a).map(a => [a, ...wert[a]()])]; };

  // Was zählt? r = die gefahrene Runde: { zeit, auto, mess }, x = Wert der Aufgabe, T = Stand von heute
  const ZAEHLT = { zeit: (r, x) => r.zeit < x, runden: () => true, steigern: (r, x, T) => T.letzte > 0 && r.zeit < T.letzte, planke: r => !r.mess.planke, wiese: r => !r.mess.wiese, bremse: r => !r.mess.brems, tempo: (r, x) => Math.round(r.mess.kmh) >= x, fahrer: (r, x) => r.zeit < x[1] };
  // T = { liste, stand, autos, letzte } wird fortgeschrieben (letzte = Zeit der Runde davor). Zurück kommt, was sich in dieser Runde getan hat: [{ i, fertig }].
  // Absichtlich nicht dabei ist „neue Bestzeit“: Wer in der ersten Runde perfekt fährt, könnte sie danach nie mehr schaffen
  const zaehle = (T, r) => { const aus = []; if (!T.autos.includes(r.auto)) T.autos.push(r.auto); T.liste.forEach(([art, n, x], i) => { const war = T.stand[i]; if (war >= n) return; T.stand[i] = art == 'autos' ? Math.min(n, T.autos.length) : war + (r.mess && ZAEHLT[art](r, x, T) ? 1 : 0); if (T.stand[i] > war) aus.push({ i, fertig: T.stand[i] >= n }); }); T.letzte = r.zeit; return aus; };

  // Texte: ganzer Satz (Fenster), kurze Zeile (Tafel) und Stichwort (wo wenig Platz ist)
  const mal = n => ['', 'einmal', 'zweimal', 'dreimal', 'viermal', 'fünfmal'][n] || n + '-mal', gross = t => t[0].toUpperCase() + t.slice(1), min = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, voll = s => `${min(s)},${String(Math.floor(s * 100 + 1e-6) % 100).padStart(2, '0')}`, rd = n => n > 1 ? `${n} Runden` : 'eine Runde';
  const TEXT = {
    zeit: (n, x) => { const w = x < 60 ? `${x} Sekunden` : x == 60 ? 'einer Minute' : `${min(x)} Minuten`; return [`Fahre ${mal(n)} unter ${w}`, `${gross(mal(n))} unter ${w}`, x < 60 ? `unter ${x} s` : `unter ${min(x)}`]; },
    autos: n => [`Fahre mit ${n} verschiedenen Autos`, `${n} verschiedene Autos fahren`, `${n} Autos`],
    runden: n => [`Fahre ${n} Runden`, `${n} Runden fahren`, `${n} Runden`],
    steigern: n => [`Fahre ${mal(n)} schneller als in der Runde davor`, `${gross(mal(n))} schneller als davor`, 'schneller als davor'],
    planke: n => [`Fahre ${rd(n)}, ohne die Leitplanke zu berühren`, `${gross(rd(n))} ohne Leitplanke`, 'ohne Leitplanke'],
    wiese: n => [`Fahre ${rd(n)}, ohne auf die Wiese zu kommen`, `${gross(rd(n))} ohne Wiese`, 'ohne Wiese'],
    bremse: n => [`Fahre ${rd(n)}, ohne zu bremsen`, `${gross(rd(n))} ohne Bremse`, 'ohne Bremse'],
    tempo: (n, x) => [`Erreiche ${x} km/h`, `${x} km/h erreichen`, `${x} km/h`],
    fahrer: (n, x) => [`Sei schneller als ${x[0]} (${voll(x[1])})`, `Schneller als ${x[0]} (${voll(x[1])})`, `${x[0]} schlagen`] };
  // Gespeicherter Stand in Ordnung? Sonst null, dann werden die Aufgaben von heute neu angelegt
  const pruefe = T => T && typeof T == 'object' && Array.isArray(T.liste) && T.liste.length == 3 && T.liste.every(a => Array.isArray(a) && TEXT[a[0]] && a[1] > 0 && a[1] < 10 && (a[0] != 'fahrer' || Array.isArray(a[2]) && a[2][1] > 0)) && Array.isArray(T.stand) ? { tag: String(T.tag), liste: T.liste, stand: [0, 1, 2].map(i => klemm(Math.round(+T.stand[i]) || 0, 0, T.liste[i][1])), autos: (Array.isArray(T.autos) ? T.autos : []).map(String).slice(0, 9), letzte: +T.letzte > 0 ? +T.letzte : 0 } : null;
  R.Aufgaben = { LOHN, tagNr, fuer, zaehle, pruefe, texte: ([art, n, x]) => TEXT[art](n, x).map(t => t.replace(/(\d) (?=Sek|Min|Run|s$|km)/g, '$1\u00a0')) }; // Zahl und Einheit bleiben in einer Zeile

  // Schreibt während der Runde mit, was für die Aufgaben zählt. Läuft bei jedem Rechenschritt der Fahrphysik mit
  R.Messer = class {
    constructor() { this.planke = this.wiese = this.brems = this.vmax = 0; }
    schritt(a, e, dt) { const r = a.raeder; if (a.planke) this.planke += dt; if (r[0].boden == 'gras' && r[1].boden == 'gras' && r[2].boden == 'gras' && r[3].boden == 'gras') this.wiese += dt; if (e.bremse > .05 || e.hand > .3) this.brems += dt; if (a.tempo > this.vmax) this.vmax = a.tempo; }
    // Wiese heißt: alle vier Räder daneben. Ganz kurzes Streifen (unter 0,05 s) zählt noch nicht
    ende() { return { planke: this.planke > .05, wiese: this.wiese > .05, brems: this.brems > .05, kmh: this.vmax * 3.6 }; }
  };
})();
