// ===== stand.js – was gespeichert wird: Münzen, Autos, Tage, eigene Bestzeit und die Top 5 von heute =====
// Alles liegt zuerst im Browser. Auf der eigenen Webseite kommt die gemeinsame Zeitenliste dazu (netz.js), auf claude.ai die Datenbank von Claude:
//   Sammlung "runden": je Spieler ein Eintrag mit seiner schnellsten Runde des Tages (alle lesen, jeder schreibt nur seinen)
//   data/users/<id>/stand: Münzen, Autos und Tagesaufgaben, nur für den Spieler selbst
//   data/users/<id>/rekord-<strecke>: sein Rekord auf einer Teststrecke samt Fahrt, nur für ihn selbst
'use strict';
(() => {
  // Preise so gewählt, dass man mit sechs Runden am Tag (etwa 3.100 bis 3.800 Münzen) nach gut einer Woche alle Autos hat. Coupé 3.000 und 500 Münzen zum Start: Wunsch vom 27.12.
  const AUTOS = { start: { name: 'Startauto', preis: 0 }, coupe: { name: 'Turbo-Coupé', preis: 3000 }, kombi: { name: 'Sportkombi', preis: 8000 }, gt: { name: 'Renn-GT', preis: 15000 }, spezial: { name: 'Spezialauto', tage: 7 } };
  // Stand des Fahrverhaltens. Ändert sich der Grip, hier eins hochzählen: Zeiten mit dem alten Fahrverhalten wären unfair und zählen dann in der Liste von heute nicht mehr mit
  const FAHRWERK = 3;
  // Wem das Spiel gehört (und wer am eigenen Rechner testet), hat zwei Extras: im Autohaus „Testen“ und auf der Startseite die Vorschau der nächsten Strecken (Tipp auf die Stoppuhr)
  let besitzer = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); try { besitzer ||= localStorage.getItem('grandlap-besitzer') == '1'; } catch { }
  let probe = ''; try { probe = sessionStorage.getItem('grandlap-probe') || ''; sessionStorage.removeItem('grandlap-probe'); } catch { } // ein Auto fahren, das man noch nicht hat (nur für den, dem das Spiel gehört, bis die Seite neu lädt oder zur nächsten Strecke)
  const D0 = { muenzen: 500, autos: ['start'], auto: 'start', name: '', tage: [], runden: 0, best: null, zeit: 0, ton: true, musik: true, hilfe: true, voll: false, kamera: 0, grafik: '', geuebt: 0, aufg: null, form: [], syn: null };
  const istTag = t => /^\d{4}-\d\d-\d\d$/.test(t), sauber = d => { const o = { ...D0, ...(d && typeof d == 'object' ? d : {}) }; o.muenzen = Math.max(0, Math.min(1e7, Math.round(+o.muenzen) || 0)); o.autos = [...new Set(['start', ...(Array.isArray(o.autos) ? o.autos : [])])].filter(a => AUTOS[a]); if (!o.autos.includes(o.auto)) o.auto = 'start'; o.tage = [...new Set((Array.isArray(o.tage) ? o.tage : []).filter(istTag))].slice(-60); o.name = R.kuerzel(o.name); if (!o.best || !istTag(o.best.tag) || !(o.best.t > 20)) o.best = null; o.aufg = R.Aufgaben.pruefe(o.aufg); o.form = (Array.isArray(o.form) ? o.form : []).filter(f => Array.isArray(f) && istTag(f[0]) && f[1] > .5 && f[1] < 5).slice(-5); if (!(o.syn?.muenzen >= 0) || typeof o.syn.v != 'number') o.syn = null; return o; };
  R.kuerzel = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  const lies = () => { let x = null; try { x = JSON.parse(localStorage.getItem('grandlap')); } catch { } return sauber(x || { syn: { v: -1, zeit: 0, muenzen: D0.muenzen } }); }; // neues Gerät: Was hier dazukommt, zählt später zu dem, was in der Datenbank steht
  let d = lies(); const zeit0 = d.zeit; let db = null, meinId = null, runden = [], schreibUhr = 0, da = false, vorBest = null; const hoerer = new Set(), sag = () => hoerer.forEach(f => f()), lokal = () => { try { localStorage.setItem('grandlap', JSON.stringify(d)); } catch { } };
  const St = R.stand = { AUTOS, get d() { return d; }, tag: R.heute(), vorschau: 0, get online() { return !!db || netzDa; }, get besitzer() { return besitzer; }, hoer: f => hoerer.add(f),
    sichere(privat = true) { d.zeit = Date.now(); lokal(); if (privat && db && meinId) { clearTimeout(schreibUhr); schreibUhr = setTimeout(jetztSchreiben, 800); } },
    // Einstellung ändern (ohne Bestenliste)
    setz(neu) { Object.assign(d, neu); St.sichere(); sag(); },
    kaufe(a) { const A = AUTOS[a]; if (!A || d.autos.includes(a) || A.tage || d.muenzen < A.preis) return false; d.muenzen -= A.preis; d.autos.push(a); d.auto = a; probe = ''; St.sichere(); sag(); return true; },
    nimm(a) { if (!d.autos.includes(a)) return; d.auto = a; probe = ''; St.sichere(); sag(); },
    teste(a) { if (!besitzer || !AUTOS[a]?.preis || d.autos.includes(a)) return; probe = a; sag(); },
    get auto() { return besitzer && AUTOS[probe] ? probe : d.auto; }, // das Auto, mit dem man gerade fährt
    // Alle Autos in der Reihenfolge im Autohaus
    reihe: () => Object.keys(AUTOS),
    tageZahl: () => Math.min(7, d.tage.length), heuteGefahren: () => d.tage.includes(St.tag),
    // Die Liste von heute. Echte Spieler haben Vorrang: Computerfahrer füllen nur auf, bis mit dir zusammen fünf in der Liste stehen (Wunsch vom 27.12.: jede Zeit soll zu sehen sein). Ist sonst noch niemand gefahren, stehen alle zwölf drin
    liste() { const Z = R.VORGABEN[R.STRECKEN[R.streckeNr].id].zeiten, L = runden.filter(r => r.id !== meinId), b = St.meine(), cpu = L.length ? [[], [0], [0, 5], [0, 3, 7]][4 - L.length] || [] : Z.map((_, i) => i); for (const i of cpu) L.push({ name: Z[i][0], t: Z[i][1], cpu: true }); if (b) L.push({ name: d.name || 'DU', t: b.t, ich: true }); return L.sort((a, b) => a.t - b.t); },
    // In der Vorschau (nur Besitzer) wird die Zeit nur bis zum Neuladen gemerkt, sonst würde sie die eigene Bestzeit von heute überschreiben
    meine: () => { const b = St.vorschau ? vorBest : d.best; return !R.test && b && b.f === FAHRWERK && b.tag === St.tag && b.strecke === R.STRECKEN[R.streckeNr].id ? b : null; },
    // Von der Webseite kommen nur die schnellsten 20. mehr sagt, wie viele es dort insgesamt sind und wie viele davon vor dir liegen
    weitere: () => mehr ? Math.max(0, mehr.anzahl - runden.length) : 0, andere: () => runden.filter(r => r.id !== meinId).length,
    platz() { const L = St.liste(), i = L.findIndex(x => x.ich); if (i < 0) return null; const t = L[i].t, w = St.weitere(), vor = w && runden.at(-1).t < t ? Math.min(w, Math.max(0, mehr.vor - runden.length)) : 0; return { platz: i + 1 + vor, von: L.length + w, t, hinter: t - L[0].t }; },
    // Gerade erst dazugekommen oder schneller geworden: leuchtet in der Tafel kurz auf
    istFrisch: id => (frisch.get(id) || 0) > Date.now(), frischeListe: () => { if (R.netz) netzHole(); }, get gestoert() { return !!R.netz && !netzDa && netzPech > 0; },
    // Der Geist, gegen den man fährt: immer die schnellste Runde von heute
    gegner() { if (R.test) { const r = St.rekord(); return r ? R.Geist.lies(r.geist, r.t, d.name || 'DU') : null; } const L = St.liste(), e = L[0], id = R.STRECKEN[R.streckeNr].id; const g = e.cpu ? R.VORGABEN[id].geist : e.ich ? St.meine().geist : e.geist; const G = R.Geist.lies(g, e.t, e.name); if (G) return G; const [n, t] = R.VORGABEN[id].zeiten[0]; return R.Geist.lies(R.VORGABEN[id].geist, t, n); },
    // Runde beendet: Münzen, Tag und Bestzeit eintragen. Gibt zurück, was es dafür gab
    runde({ zeit, geist, auto, mess }) { const vorher = St.liste()[0], alt = St.meine(), erste = !St.heuteGefahren(), neu = !alt || zeit < alt.t, rekord = !!alt && neu && vorher.ich, lohn = [['Runde gefahren', 100, 'Runde']]; if (erste) lohn.push(['Erste Runde heute', 150, 'Erste Runde']);
      if (alt && neu) lohn.push(rekord ? ['Eigenen Rekord geschlagen', 300, 'Neuer Rekord'] : ['Eigene Bestzeit geschlagen', 300, 'Neue Bestzeit']); // gibt es auch, wenn man schon Erster ist (Wunsch vom 27.12.)
      if (neu) { const b = { f: FAHRWERK, tag: St.tag, strecke: R.STRECKEN[R.streckeNr].id, t: zeit, auto, geist }; if (St.vorschau) vorBest = b; else d.best = b; } const p = St.platz(), eins = neu && p.platz == 1 && !vorher.ich; if (eins) lohn.push(['Schnellster von heute', 300, 'Schnellster']);
      const auf = St.vorschau ? [] : R.Aufgaben.zaehle(d.aufg, { zeit, auto, mess });
      const vor = d.muenzen; if (!St.vorschau) { for (const [, m] of lohn) d.muenzen += m; d.muenzen += auf.filter(a => a.fertig).length * R.Aufgaben.LOHN; d.runden++; if (erste) d.tage.push(St.tag); } const fertig = d.autos.includes('spezial'), spezial = !fertig && d.tage.length >= 7; if (spezial) d.autos.push('spezial'); if (neu && !St.vorschau) merkeForm(); St.sichere(); if (neu) schreibRunde(); sag();
      return { zeit, neu, rekord, auf, alt: alt?.t ?? null, lohn, vor, nach: d.muenzen, platz: p, eins, erste: erste && !St.vorschau, spezial, fertig, hinter: zeit - St.liste()[0].t }; },
    // Testfahrt: eigener Rekord je Teststrecke, bleibt über die Tage stehen. Jede Runde 100 Münzen, den eigenen Rekord geschlagen 200 dazu. Zählt nicht für Bestenliste, Tagesaufgaben und Spezialauto
    rekord: (id = R.test) => rekorde[id] || null,
    testrunde({ zeit, geist, auto }) { const alt = St.rekord(), neu = !alt || zeit < alt.t, lohn = [['Testrunde gefahren', 100, 'Testrunde']], vor = d.muenzen; if (alt && neu) lohn.push(['Eigenen Rekord geschlagen', 200, 'Neuer Rekord']); for (const [, m] of lohn) d.muenzen += m; d.runden++; if (neu) { rekorde[R.test] = { f: FAHRWERK, t: zeit, auto, geist }; lokalR(); gleicheRekord(R.test); } St.sichere(); sag(); return { test: true, zeit, neu, alt: alt?.t ?? null, lohn, auf: [], vor, nach: d.muenzen }; },
    // Zu einer Teststrecke oder zurück zur Strecke von heute (id leer). Die 3D-Welt wird dafür frisch aufgebaut, deshalb lädt die Seite neu. Vorher wird fertig gespeichert
    async wechsle(id = '') { try { sessionStorage.setItem('grandlap-test', id); if (besitzer && probe) sessionStorage.setItem('grandlap-probe', probe); } catch { if (id) location.hash = 'test-' + id; } await Promise.race([fertigSpeichern(), new Promise(r => setTimeout(r, 1500))]); St.neuLaden(); },
    neuLaden() { try { if (document.fullscreenElement) sessionStorage.setItem('grandlap-voll', '1'); } catch { } location.reload(); }, // Neuladen beendet das Vollbild. Die Marke holt es beim nächsten Klick zurück (anzeige.js)
    // Die drei Aufgaben von heute mit Text und Stand. In der Vorschau (nur Besitzer) die des Vorschautages, dort zählt nichts
    aufgaben() { const T = St.vorschau ? { liste: R.Aufgaben.fuer(R.heute(new Date(Date.now() + St.vorschau * 864e5)), R.streckeNr, koennen(), 0, d.autos.length), stand: [0, 0, 0] } : d.aufg; return T.liste.map((a, i) => ({ n: a[1], stand: T.stand[i], fertig: T.stand[i] >= a[1], texte: R.Aufgaben.texte(a) })); },
    nenne(n) { n = R.kuerzel(n); if (n.length < 1) return; d.name = n; St.sichere(); schreibRunde(); sag(); } };
  // --- Tagesaufgaben ---
  // Wie schnell ist der Spieler sonst? Je Tag seine beste Zeit, gemessen an MIA. Es zählt die mittlere der letzten fünf Tage, bei gerader Zahl die langsamere
  const merkeForm = () => { const b = d.best, V = b && b.f === FAHRWERK && d.autos.includes(b.auto) && R.VORGABEN[b.strecke]; // Zeiten mit einem Auto, das man nur testet, machen die Aufgaben nicht schwerer
    if (V) d.form = [...d.form.filter(f => f[0] !== b.tag), [b.tag, +(b.t / V.zeiten[0][1]).toFixed(4)]].sort((a, c) => a[0] < c[0] ? -1 : 1).slice(-5); };
  const koennen = () => { const q = d.form.map(f => f[1]).sort((a, b) => a - b); return q.length ? q[q.length >> 1] : 0; };
  // Aufgaben von heute anlegen. Solange noch keine Runde dafür gefahren ist, werden sie angepasst, wenn erst später bekannt wird, wie gut der Spieler ist (Daten kommen nach)
  const unberuehrt = T => !T.letzte && T.stand.every(s => !s);
  const anlegen = () => { merkeForm(); if (d.aufg?.tag === St.tag && !unberuehrt(d.aufg)) return; const nr = R.streckeAm(St.tag), b = d.best, da = b && b.f === FAHRWERK && b.tag === St.tag && b.strecke === R.STRECKEN[nr].id ? b.t : 0; d.aufg = { tag: St.tag, liste: R.Aufgaben.fuer(St.tag, nr, koennen(), da, d.autos.length), stand: [0, 0, 0], autos: [], letzte: 0 }; };
  // Zwei Geräte: der neuere Stand gilt, bei denselben Aufgaben zählt je Aufgabe das Gerät, das weiter ist
  const mischeAufg = (a, b) => { const [A, B] = [a, b].map(T => T?.tag === St.tag ? R.Aufgaben.pruefe(T) : null); if (!A || !B) return A || B; if (JSON.stringify(A.liste) !== JSON.stringify(B.liste)) return unberuehrt(A) ? B : A; return { ...A, stand: A.stand.map((s, i) => Math.max(s, B.stand[i])), autos: [...new Set([...A.autos, ...B.autos])] }; };
  const mischeForm = (a, b) => { const M = new Map(); for (const [t, q] of [...a, ...b]) M.set(t, Math.min(q, M.get(t) ?? 9)); return [...M].sort((x, y) => x[0] < y[0] ? -1 : 1).slice(-5); };
  anlegen();
  // --- Rekorde auf den Teststrecken ---
  const reinR = r => r && r.f === FAHRWERK && r.t > 20 && r.t < 600 && typeof r.geist == 'string' && r.geist.length < 40000 ? { f: r.f, t: +r.t, auto: AUTOS[r.auto] ? r.auto : 'start', geist: r.geist } : null;
  const rekorde = {}, lokalR = () => { try { localStorage.setItem('grandlap-rekorde', JSON.stringify(rekorde)); } catch { } }; try { const x = JSON.parse(localStorage.getItem('grandlap-rekorde')) || {}; for (const id of R.TESTSTRECKEN) { const r = reinR(x[id]); if (r) rekorde[id] = r; } } catch { }
  // Mit der Datenbank vergleichen: Die schnellere Zeit gewinnt, egal auf welchem Gerät sie gefahren wurde
  let rekLaeuft = 0; const gleicheRekord = async (id, nr = 0) => { if (!db || !meinId) return; rekLaeuft++; let spaeter = false; try { const ref = db.doc(`data/users/${meinId}/rekord-${id}`), s = await ref.get(), n = s?.exists ? reinR(s.data()) : null, h = rekorde[id]; if (n && (!h || n.t < h.t)) { rekorde[id] = n; lokalR(); sag(); } else if (h && (!n || h.t < n.t)) { if (s?.metadata?.fromCache) spaeter = true; else await ref.set({ ...h }); } } catch (e) { console.warn('Rekord nicht gespeichert', e); spaeter = true; } finally { rekLaeuft--; } if (spaeter && nr < 5) setTimeout(() => gleicheRekord(id, nr + 1), 5000 * (nr + 1)); };
  // --- gemeinsame Bestenliste (nur auf claude.ai) ---
  const gut = r => r && typeof r.t == 'number' && r.t > 30 && r.t < 600 && R.kuerzel(r.name).length > 0;
  let laeuft = false, nochmal = false, pech = 0; const schreibRunde = async () => { if (R.netz) { await netzSende(); return netzHole(); } const b = St.meine(); if (!db || !meinId || !b || !d.name || St.vorschau) return; if (laeuft) { nochmal = true; return; } laeuft = true;
    try { const s = await db.doc('runden/' + meinId).get(), v0 = s?.exists ? s.data() : null, v = v0?.f === FAHRWERK ? v0 : null; if (!v || v.tag !== b.tag || v.strecke !== b.strecke || !(v.t <= b.t) || v.name !== d.name) { const t = v && v.tag === b.tag && v.strecke === b.strecke && v.t < b.t ? { t: v.t, auto: v.auto, geist: v.geist } : { t: b.t, auto: b.auto, geist: b.geist }; await db.doc('runden/' + meinId).set({ f: FAHRWERK, tag: b.tag, strecke: b.strecke, name: d.name, ...t }); } pech = 0; }
    catch (e) { console.warn('Zeit nicht gespeichert', e); if (++pech < 4) setTimeout(schreibRunde, 20000 * pech); } // wer nicht speichern darf (Gast von außen), spielt trotzdem weiter, seine Zeit bleibt im eigenen Browser
    finally { laeuft = false; if (nochmal) { nochmal = false; schreibRunde(); } } };
  // --- gemeinsame Zeitenliste auf der eigenen Webseite, ohne Konten (netz.js) ---
  // habe, habeG = Fahrt des Schnellsten, die schon geladen ist. abgelehnt = diese Zeit hat die Datenbank nicht angenommen, sie wird nicht noch einmal geschickt. drin = was dort zuletzt angekommen ist
  let netzDa = false, mehr = null, habe = '', habeG = '', holt = false, holtNochmal = false, sendet = false, zuletzt = 0, netzPech = 0, abgelehnt = 0, drin = ''; const frisch = new Map(), tsd = t => Math.round(t * 1000), marke = b => `${b.tag} ${b.strecke} ${tsd(b.t)} ${d.name}`; try { drin = localStorage.getItem('grandlap-drin') || ''; } catch { }
  // Die schnellste Runde von heute, auch wenn gerade eine Teststrecke geladen ist
  const fuerNetz = () => { const b = d.best; return b && b.f === FAHRWERK && b.tag === St.tag && d.name && !St.vorschau && b.t !== abgelehnt ? b : null; };
  const netzSende = async () => { const b = fuerNetz(); if (!b || sendet) return; sendet = true; const m = marke(b);
    try { const a = await R.netz.eintragen({ tag: b.tag, strecke: b.strecke, f: b.f, name: d.name, t: tsd(b.t), auto: b.auto, geist: b.geist }); if (a.ok) { drin = m; try { localStorage.setItem('grandlap-drin', m); } catch { } } else { abgelehnt = b.t; console.warn('Zeit nicht angenommen:', a.grund); } }
    catch (e) { console.warn('Zeit noch nicht gespeichert, wird wiederholt:', e.message); } finally { sendet = false; } const n = fuerNetz(); if (n && drin === m && marke(n) !== m) return netzSende(); }; // inzwischen noch schneller gewesen oder Kürzel geändert
  const netzHole = async () => { if (R.test || St.vorschau) { const b = fuerNetz(); if (b && drin !== marke(b)) netzSende(); return; } if (holt) { holtNochmal = true; return; } holt = true; zuletzt = Date.now(); const id = R.STRECKEN[R.streckeNr].id, b = St.meine();
    try { const a = await R.netz.liste({ tag: St.tag, strecke: id, f: FAHRWERK, t: b ? tsd(b.t) : null, habe }); if (a.geist?.g) { habe = a.geist.k; habeG = a.geist.g; }
      const alt = new Map(runden.map(r => [r.id, r.t])); runden = (Array.isArray(a.runden) ? a.runden : []).map(r => ({ id: 'n' + r.i, name: R.kuerzel(r.n), t: r.t / 1000, auto: AUTOS[r.a] ? r.a : 'start', geist: null })).filter(gut); if (runden[0] && a.geist?.k === habe) runden[0].geist = habeG;
      if (netzDa) for (const r of runden) if (!(alt.get(r.id) <= r.t)) frisch.set(r.id, Date.now() + 5000); mehr = { anzahl: a.anzahl || 0, vor: a.vor || 0 }; netzDa = true; netzPech = 0; sag();
      const m = St.meine(); if (m && fuerNetz() && (!a.ich || a.ich > tsd(m.t) || drin !== marke(m))) setTimeout(netzSende, 50); } // meine Zeit fehlt dort noch, zum Beispiel weil das Netz weg war: nachreichen
    catch (e) { netzPech++; console.warn('Zeitenliste nicht erreichbar:', e.message); if (netzPech == 1) sag(); } finally { holt = false; if (holtNochmal) { holtNochmal = false; setTimeout(netzHole, 30); } } };
  // Alle 20 Sekunden nachsehen, solange man nicht fährt und die Seite zu sehen ist. Antwortet niemand, werden die Pausen länger
  const netzStart = () => { netzHole(); nimmCode(); setInterval(() => { if (!document.hidden && R.anzeige?.seite != 'fahrt' && Date.now() - zuletzt > Math.min(300, 20 * 1.4 ** netzPech) * 1000) netzHole(); }, 4000); document.addEventListener('visibilitychange', () => { if (!document.hidden && R.anzeige?.seite != 'fahrt' && Date.now() - zuletzt > 5000) netzHole(); }); addEventListener('online', () => netzHole()); };
  // Einen Spielstand mitbringen: Link mit #stand=CODE. Der Inhalt liegt in der Datenbank und gilt nur so oft, wie dort steht
  const nimmCode = async () => { const c = (location.hash.match(/^#stand=([\w-]{6,40})$/) || [])[1]; if (!c) return; history.replaceState(null, '', location.pathname + location.search);
    try { const n = await R.netz.code(c); if (!n) { St.beiStand?.(null); return; } const x = sauber(n); d = sauber({ ...d, muenzen: Math.max(d.muenzen, x.muenzen), autos: [...d.autos, ...x.autos], auto: x.auto, name: d.name || x.name, tage: [...d.tage, ...x.tage].sort() }); if (n.besitzer) { besitzer = true; try { localStorage.setItem('grandlap-besitzer', '1'); } catch { } } anlegen(); St.sichere(); sag(); St.beiStand?.(d); }
    catch (e) { console.warn('Spielstand nicht geladen:', e.message); St.beiStand?.(undefined); } };
  // --- eigener Stand auf mehreren Geräten (Münzen, Autos, Tage, Aufgaben) ---
  // d.syn merkt sich, was beim letzten Abgleich in der Datenbank stand: { v: Nummer, zeit, muenzen }. Hat inzwischen ein anderes Gerät gespeichert, kommt zu dessen Münzen nur dazu, was hier seitdem neu ist.
  // So geht nichts verloren, wenn man erst am Handy und dann am noch offenen Computer fährt. gelesen: Vor der ersten echten Antwort wird nie geschrieben, sonst könnte ein leerer Anfang den echten Stand ersetzen
  let gelesen = false, offen = false, schreibt = false, wieder = false, eigen = 0; const privat = () => db.doc(`data/users/${meinId}/stand`);
  const fremd = n => { const s = d.syn, v = n.v || 0; return n.zeit !== eigen && (!s || v > s.v || v === s.v && n.zeit !== s.zeit); };
  const uebernimm = n => { let h = null; try { h = JSON.parse(n.heute); } catch { } h = sauber(h); const s = d.syn, da = sauber(n), neuer = !!s || (n.zeit || 0) > zeit0; // ohne syn (Gerät mit einem Stand von vor dem 27.12.2026 abends) gilt der neuere von beiden
    d = sauber({ ...d, muenzen: s ? da.muenzen + d.muenzen - s.muenzen : neuer ? da.muenzen : d.muenzen, auto: neuer ? n.auto : d.auto, name: d.name || n.name, runden: Math.max(d.runden, n.runden || 0), autos: [...d.autos, ...da.autos], tage: [...d.tage, ...da.tage].sort(), aufg: neuer ? mischeAufg(h.aufg, d.aufg) : mischeAufg(d.aufg, h.aufg), form: mischeForm(d.form, h.form), syn: { v: n.v || 0, zeit: n.zeit, muenzen: da.muenzen } });
    anlegen(); lokal(); sag(); };
  const weichtAb = n => { let h = null; try { h = JSON.parse(n.heute); } catch { } return n.muenzen !== d.muenzen || (n.autos || []).length !== d.autos.length || (n.tage || []).length !== d.tage.length || n.name !== d.name || JSON.stringify(h?.aufg) !== JSON.stringify(d.aufg); };
  const schreibPrivat = async () => { if (!db || !meinId) return; if (!gelesen) { offen = true; return; } if (schreibt) { wieder = true; return; } schreibt = true;
    try { const s = await privat().get(), n = s?.exists && !s.metadata?.fromCache ? s.data() : null; if (n && fremd(n)) uebernimm(n);
      const { best, grafik, kamera, voll, aufg, form, syn, ...rest } = d, neu = { ...rest, v: (syn?.v || 0) + 1, heute: JSON.stringify({ aufg, form }) }; eigen = neu.zeit; await privat().set(JSON.parse(JSON.stringify(neu))); d.syn = { v: neu.v, zeit: neu.zeit, muenzen: neu.muenzen }; lokal(); }
    catch (e) { console.warn('Stand nicht gespeichert', e); } finally { schreibt = false; if (wieder) { wieder = false; schreibPrivat(); } } };
  const jetztSchreiben = () => { clearTimeout(schreibUhr); schreibUhr = 0; return schreibPrivat(); }, fertigSpeichern = async () => { if (schreibUhr) await jetztSchreiben(); while (schreibt || laeuft || rekLaeuft || sendet) await new Promise(r => setTimeout(r, 40)); }; document.addEventListener('visibilitychange', () => { if (document.hidden && schreibUhr) jetztSchreiben(); }); // Handy weggelegt: nicht erst warten
  // Gehört das Spiel dem, der es gerade offen hat? (geht auch ohne Bestenliste)
  const pruefeBesitzer = async user => { besitzer = !!(await Promise.resolve(user?.isOwner?.()).catch(() => false)); try { besitzer ? localStorage.setItem('grandlap-besitzer', '1') : localStorage.removeItem('grandlap-besitzer'); } catch { } sag(); };
  // Auf Änderungen hören. Klappt der Aufbau der Verbindung nicht, nach ein paar Sekunden noch einmal
  const hoere = (wo, f, name, nr = 0) => { try { wo().onSnapshot(f, e => { console.warn(name, e); if (e?.code == 'unavailable' && nr < 6) setTimeout(() => hoere(wo, f, name, nr + 1), 4000 * (nr + 1)); }); } catch (e) { console.warn(name, e); } };
  St.verbinde = async () => { if (R.netz) return netzStart(); if (!window.claude?.use) return; let user = null; const wer = Promise.resolve(claude.use('user')).catch(() => null).then(async u => { await pruefeBesitzer(u); return u; }); try { [db, user] = await Promise.all([claude.use('db'), wer]); } catch { db = null; } if (!db) return; try { meinId = user ? await user.id() : null; } catch { }
    if (meinId) hoere(privat, s => { if (s.metadata?.hasPendingWrites) return; const n = s.exists ? s.data() : null; if (n && fremd(n)) uebernimm(n); if (s.metadata?.fromCache || gelesen) return; gelesen = true; if (offen || !n || weichtAb(n)) schreibPrivat(); }, 'Stand nicht lesbar');
    R.TESTSTRECKEN.forEach(id => gleicheRekord(id)); sag(); if (!R.test) hoere(() => db.collection('runden').where('tag', '==', St.tag), s => { const id = R.STRECKEN[R.streckeNr].id; runden = s.docs.map(x => ({ ...x.data(), id: x.id })).filter(r => gut(r) && r.f === FAHRWERK && r.strecke === id).map(r => ({ id: r.id, name: R.kuerzel(r.name), t: r.t, auto: AUTOS[r.auto] ? r.auto : 'start', geist: r.geist }));
      const ich = runden.find(r => r.id === meinId), b = St.meine(); if (ich && !St.vorschau && (!b || ich.t < b.t)) { d.best = { f: FAHRWERK, tag: St.tag, strecke: id, t: ich.t, auto: ich.auto, geist: ich.geist }; anlegen(); St.sichere(false); } if (!da) { da = true; schreibRunde(); } sag(); }, 'Bestenliste'); };
})();
