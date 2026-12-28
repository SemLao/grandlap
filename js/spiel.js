// ===== spiel.js – die Runde selbst: Strecke laden, Startampel, Fahren gegen den Geist, Ziel =====
// Die Oberfläche (anzeige.js) sagt nur: lade, los, pause, weiter, schluss. Zurück kommen beiLaden, beiBild, beiMeldung und beiZiel.
'use strict';
(() => {
  const { V, M, klemm, misch } = R, $ = i => document.getElementById(i), ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const SP = R.spiel = { zustand: 'leer', anteil: 0, was: '', opt: { kamera: 0, hilfe: true, linie: true }, beruehrt: { an: false, lenk: 0, gas: 0, bremse: 0 }, beiLaden: null, beiBild: null, beiMeldung: null, beiZiel: null, beiFehler: null };
  let S, G, ich, pilot, uhr = 0, letzt = 0, rest = 0, laeuft = false, schnitt = true, blende = 0, schuettel = 0, schmutz = 0, kopf = 0, haengt = 0, falsch = 0;
  let t0 = 0, u = 0, alt = 0, ampelT = 0, ampelStufe = 0, ampelAus = 0, zielT = 0, zielZeit = 0, aufn = [], messer = null, geist = null, warPause = 'fahrt';
  const melde = (text, art = '', dauer = 1.4) => SP.beiMeldung?.(text, art, dauer);

  // --- Laden: in kleinen Schritten, damit die Startseite dabei weiterläuft ---
  const warte = () => new Promise(r => setTimeout(r, 0)), stand = (a, was) => { SP.anteil = a; if (was) SP.was = was; SP.beiLaden?.(a); };
  let geladen = null; const wunschTempo = () => R.pilotTempo({ mu: .80 * R.haft(), mub: .88 * R.haft(), ab: .7 * R.druck() });
  SP.lade = auto => geladen ||= (async () => { SP.zustand = 'laden'; S = R.strecke; stand(.02, 'Strecke');
    await warte(); S.baueVerlauf(); S.baueHoehen(); stand(.10); await warte(); S.baueKurven(); S.baueDeko(); stand(.12, 'Wald'); await warte(); S.baueWald(); stand(.18); await warte(); S.baueLichtkarte(); stand(.22); await warte(); S.baueLinie(); stand(.25); await warte();
    G = new R.Grafik($('bild')); SP.G = G; stufe(SP.opt.grafik); S.baueBewuchs(R.handy ? .6 : 1); stand(.30, 'Auto'); await warte();
    R.waehleAuto(auto); R.autoGeladen = await R.ladeAuto(auto, G); stand(.42, 'Oberflächen'); await R.ladeAsphalt(); stand(.55, 'Bilder'); try { await document.fonts?.load('400 100px "Jersey 10"', 'GRAND LAP'); } catch { }
    let i = 0; for (const s of G.lade()) { stand(Math.min(.96, .55 + .41 * ++i / 34), s); await warte(); }
    R.lackRGB = [.8, .79, .76]; R.felgeRGB = [.5, .5, .5]; R.livFarbe = [0, 0, 0, 0];
    ich = new R.Auto(); pilot = new R.Pilot(ich, wunschTempo(), .92); aufstellen(); SP.auto = auto;
    // ein paar Bilder unsichtbar vorzeichnen, damit beim Start nichts ruckelt
    for (let k = 0; k < 3; k++) { bild(1 / 60, true); await warte(); } SP.zustand = 'bereit'; stand(1); return true; })().catch(f => { console.error(f); SP.zustand = 'fehler'; SP.beiFehler?.(/WebGL2|Gleitkomma/.test(f.message) ? 'Dein Browser kann die 3D-Grafik nicht anzeigen. Probier es mit einem aktuellen Chrome, Edge, Firefox oder Safari.' : 'Beim Laden ist etwas schiefgegangen. Lade die Seite bitte neu.'); return false; });
  // Auto wechseln (nur zwischen den Runden)
  let wechsel = Promise.resolve(); SP.setzeAuto = key => wechsel = wechsel.then(async () => { if (!await geladen || SP.auto === key) return; if (SP.zustand != 'bereit') SP.schluss(); SP.zustand = 'laden'; stand(.5, 'Auto'); const V2 = await R.ladeAuto(key, G); stand(.9); await warte(); R.waehleAuto(key); G.setzeAuto(V2); G.neueLinie(); ich = new R.Auto(); pilot.a = ich; pilot.P = wunschTempo(); aufstellen(); SP.auto = key; bild(1 / 60, true); SP.zustand = 'bereit'; stand(1); }).catch(f => { console.error(f); SP.zustand = 'bereit'; stand(1); });
  const stufe = n => { SP.opt.grafik = n = R.STUFEN[n] ? n : R.handy ? 'handy' : 'hoch'; G.stufe(R.STUFEN[n]); };

  // --- Eingabe: Tastatur, Gamepad, Finger ---
  const T = {}, TASTE = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'bremse', ArrowDown: 'bremse', KeyA: 'links', ArrowLeft: 'links', KeyD: 'rechts', ArrowRight: 'rechts', Space: 'hand', KeyB: 'zurueck' }; let lenk = 0, padAlt = [];
  addEventListener('keydown', e => { if (!['ampel', 'fahrt', 'ziel', 'pause'].includes(SP.zustand)) return; const a = TASTE[e.code]; if (a && SP.zustand != 'pause') { T[a] = true; SP.beruehrt.an = false; e.preventDefault(); } if (e.repeat) return;
    if (e.code == 'KeyN') SP.neustart?.(); else if (e.code == 'KeyC') SP.kamera(); else if (e.code == 'KeyR') zurueck(); else if (['KeyP', 'KeyM', 'Escape'].includes(e.code)) SP.zustand == 'pause' ? SP.weiter() : SP.pause(); });
  addEventListener('keyup', e => { const a = TASTE[e.code]; if (a) T[a] = false; });
  addEventListener('blur', () => { for (const k in T) T[k] = false; if (['fahrt', 'ampel'].includes(SP.zustand)) SP.pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && ['fahrt', 'ampel'].includes(SP.zustand)) SP.pause(); });
  const eingabe = dt => { const B = SP.beruehrt; let z = (T.links ? 1 : 0) - (T.rechts ? 1 : 0), gas = T.gas ? 1 : 0, br = T.bremse ? 1 : 0, hand = T.hand ? 1 : 0, analog = false, p = null; try { p = [...navigator.getGamepads()].find(g => g && g.connected); } catch { }
    if (p) { const x = p.axes[0] || 0, b = i => p.buttons[i]?.value || 0, d = i => { const j = b(i) > .5, w = j && !padAlt[i]; padAlt[i] = j; return w; }; if (Math.abs(x) > .08) { z = -Math.sign(x) * ((Math.abs(x) - .08) / .92) ** 1.4; analog = true; } gas = Math.max(gas, b(7)); br = Math.max(br, b(6)); hand = Math.max(hand, b(0)); if (d(3)) SP.kamera(); if (d(8)) zurueck(); if (d(9)) SP.pause(); }
    // Finger: Gas und Bremse sind zwei Pedale. Gebremst wird nur, wenn der Spieler bremst. Die Gashilfe lässt das Auto ohne Gas langsam weiterrollen (etwa 50 km/h)
    if (B.an) { z = B.lenk; br = B.bremse; gas = br ? 0 : B.gas ? 1 : SP.opt.hilfe ? .2 : 0; analog = true; }
    if (analog && !B.an) lenk = z; else { const v = ich.tempo, r = B.an ? 9 : z ? (Math.sign(z) != Math.sign(lenk) && lenk ? 15 : misch(10, 5.6, klemm(v / 35, 0, 1))) : 9; lenk += klemm(z - lenk, -dt * r, dt * r); }
    return { lenk, gas, bremse: br, hand, analog, hilfe: B.an ? .55 : .35, tc: 1 }; };

  // --- Kameras: hinter dem Auto, weiter weg, Motorhaube, Stoßstange ---
  const KAM = [{ n: 'nah', d: 5.3, h: 2.12 }, { n: 'weit', d: 7.4, h: 2.75 }, { n: 'Haube', fest: [0, .60, .95], ziel: [0, .38, 7] }, { n: 'Straße', fest: [0, .02, 2.34], ziel: [0, .02, 8] }]; let kp = null;
  SP.kamera = () => { SP.opt.kamera = (SP.opt.kamera + 1) % KAM.length; kp = null; schnitt = true; SP.beiKamera?.(); melde('Kamera ' + KAM[SP.opt.kamera].n, '', 1); }; SP.kameraName = () => KAM[SP.opt.kamera]?.n;
  const blick = (a, p, dt) => { const w = l => V.add(p, V.add(V.add(V.mul(a.X, l[0]), V.mul(a.Y, l[1])), V.mul(a.Z, l[2]))), K = KAM[SP.opt.kamera] || KAM[0], v = a.tempo, cv = $('bild'), asp = (cv.clientWidth || 1) / (cv.clientHeight || 1), ho = klemm((1.05 - asp) / .5, 0, 1); /* ho = 1: hochkant gehalten */ schuettel *= Math.exp(-dt * 6);
    if (T.zurueck) { kp = null; return { auge: w(K.fest ? [0, 1.05, .35] : [0, K.h * .85, K.d * .75]), ziel: w([0, .6, -7]), oben: [0, 1, 0], fov: misch(.95, 1.25, ho) }; } // Taste B: nach hinten schauen
    const ru = ruhig ? 0 : (a.raeder.reduce((s, r) => s + Math.abs(r.ein - r.einAlt), 0) * 34 * (K.fest ? 1 : .5) + schuettel) * .010, wa = () => (Math.random() - .5) * ru;
    if (K.fest) { const z = w(K.ziel); z[0] += wa(); z[1] += wa(); return { auge: w(K.fest), ziel: z, oben: V.norm(V.misch([0, 1, 0], a.Y, .75)), fov: misch(misch(1.02, 1.18, klemm(v / 50, 0, 1)), 1.42, ho) }; }
    const kd = K.d + ho * 2.1 + klemm(1 - v / 14, 0, 1) * .8 * (1 - ho), kh = K.h + ho * .9, r = V.norm([a.v[0], 0, a.v[2]]), vz = [a.Z[0], 0, a.Z[2]], g = klemm((v - 3) / 9, 0, 1) * (a.vLang > 0 ? .55 : 0), ri = V.norm(V.add(V.mul(V.norm(vz), 1 - g), V.mul(r, g))), zi = V.add(p, [0, .62, 0]);
    const so = V.add(V.add(p, V.mul(ri, -kd - v * .018)), [0, kh + a.Z[1] * -kd * .55, 0]); if (!kp) kp = so; kp = V.add(kp, V.mul(a.v, dt * .86)); kp = V.misch(kp, so, 1 - Math.exp(-dt * 10));
    const ab = V.sub(kp, zi), l = V.len(ab), mx = kd * 1.28 + .8; if (l > mx) kp = V.add(zi, V.mul(ab, mx / l)); const bo = S.hoeheBei(kp[0], kp[2]) + .55; if (kp[1] < bo) kp[1] = bo;
    const ziel = V.add(V.add(p, [0, misch(.72, .55, ho), 0]), V.mul(ri, misch(4.4, 8, ho))); return { auge: V.add(kp, [wa(), wa(), wa()]), ziel: V.add(ziel, [wa(), wa(), 0]), oben: [0, 1, 0], fov: misch(misch(.92, 1.16, klemm(v / 55, 0, 1) ** 1.3), misch(1.16, 1.32, klemm(v / 55, 0, 1) ** 1.3), ho) }; };

  // --- Staub, Reifenqualm, Gras, Reifenspuren ---
  const effekte = (a, dt) => { const P = G.staub; for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t > p.l) { P[i] = P[P.length - 1]; P.pop(); continue; } const b = Math.exp(-dt * (p.art ? .4 : 1.6)); p.vx *= b; p.vz *= b; p.vy = p.art ? p.vy - 9.8 * dt : p.vy * b + .12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.g += p.gr * dt; if (p.art && p.y < p.b) { p.y = p.b; p.vy *= -.3; p.vx *= .5; p.vz *= .5; if (p.art > 1) p.t = p.l; } }
    a.raeder.forEach((r, i) => { if (!r.kontakt || r.kraft < 300) { G.spAlt[i] = null; return; } const s = r.schlupf, v = a.tempo, gras = r.boden == 'gras', asp = r.boden == 'asphalt' || r.boden == 'kerb', n = r.n || [0, 1, 0];
      if ((asp && s > 5) || (gras && v > .6)) G.spur(i, V.add(r.p, V.mul(n, .004)), V.norm(V.sub(a.X, V.mul(n, V.dot(a.X, n)))), .1, asp ? klemm((s - 5) * .07, 0, .45) : 1 + klemm(.16 + s * .05, 0, .4)); else G.spAlt[i] = null;
      const z = () => Math.random() - .5, rx = a.Z[0] * -r.laengs * .16 + a.v[0] * .40, rz = a.Z[2] * -r.laengs * .16 + a.v[2] * .40, ra = asp ? Math.max(0, s - 8) * 2.5 : (s * 4 + v * .7) * .3, mehr = R.handy ? .5 : 1;
      if (P.length < 620 * mehr && Math.random() < ra * dt * mehr) P.push({ x: r.p[0] + z() * .3, y: r.p[1] + .12, z: r.p[2] + z() * .3, vx: rx + z() * 1.3, vy: .5 + Math.random() * .9, vz: rz + z() * 1.3, g: .28 + Math.random() * .2, gr: 1.4 + Math.random() * 1.1, a: klemm(.10 + s * .02, 0, .38) * (asp ? .5 : .35), w: Math.random() * 6.3, k: asp ? 1.5 : Math.random(), t: 0, l: 1.6 + Math.random() * 1.6, art: 0 });
      if (gras && P.length < 860 * mehr && Math.random() < (s * 3 + v * .2) * dt * mehr) P.push({ x: r.p[0] + z() * .2, y: r.p[1] + .05, z: r.p[2] + z() * .2, b: r.p[1], vx: rx * 1.5 + z() * 4, vy: 1 + Math.random() * 2.6, vz: rz * 1.5 + z() * 4, g: .007 + Math.random() * .016, gr: 0, a: 1, w: 0, k: 0, t: 0, l: .9, art: 1 }); if (gras) schmutz += v * dt * .0004; }); };

  // --- Ablauf ---
  const aufstellen = () => { ich.setze(S.START - 6, 0); ich.auto = true; ich.aufprall = 0; ich.windschatten = 1; u = -6; alt = ich.index; t0 = 0; rest = 0; aufn = []; messer = new R.Messer(); lenk = 0; kopf = haengt = falsch = schmutz = 0; kp = null; schnitt = true; if (G) { G.staub.length = 0; if (G.spI) G.spurWeg(); } };
  // o.geist: die Runde, gegen die gefahren wird (aus R.Geist.lies)
  SP.los = o => { if (!ich || !['bereit', 'ampel', 'fahrt', 'ziel', 'pause'].includes(SP.zustand)) return false; geist = o?.geist || null; aufstellen(); blende = 0; SP.zustand = 'ampel'; ampelT = 0; ampelStufe = 0; ampelAus = 2.35 + Math.random() * .5; zielT = 0; ton(); SP.ton.setzeMotor?.(SP.auto); for (const k in T) T[k] = false; anfangen(); return true; };
  SP.pause = () => { if (!['ampel', 'fahrt'].includes(SP.zustand)) return; warPause = SP.zustand; SP.zustand = 'pause'; laeuft = false; SP.ton.bild(ich, 1 / 60, false, true); SP.beiPause?.(true); };
  SP.weiter = () => { if (SP.zustand != 'pause') return; SP.zustand = warPause; SP.beiPause?.(false); anfangen(); };
  SP.schluss = () => { if (['leer', 'laden', 'fehler'].includes(SP.zustand)) return; SP.zustand = 'bereit'; laeuft = false; regen(0); try { SP.ton.bild(ich, 1 / 60, false, true); } catch { } };
  const anfangen = () => { letzt = performance.now(); if (!laeuft) { laeuft = true; requestAnimationFrame(schleife); } };
  const ton = () => { try { SP.ton.start(); SP.ton.keineVoegel = true; } catch (e) { console.warn('Ton', e); } }; SP.ton = new R.Ton(); SP.ton.laut = .75;
  const zurueck = SP.zurueck = () => { if (SP.zustand != 'fahrt') return; const i = S.wrap(ich.index - 3); ich.setze(i, klemm(S.linie[i], -3, 3)); ich.auto = true; kp = null; schnitt = true; blende = 0; kopf = haengt = 0; for (let q = 0; q < 4; q++) G.spAlt[q] = null; melde('Zurück auf der Strecke', '', 1.2); };

  // Fortschritt in Metern ab der Startlinie. Sprünge zählen nicht: wer quer durch den Wald will, muss zurück
  const verfolge = t => { const d = R.streckenDiff(alt, ich.index, S.n); if (Math.abs(d) < 45) { u += d; alt = ich.index; } if (SP.zustand == 'fahrt' && u >= S.n) { const O = S.ort(ich.p[0], ich.p[2], {}), ueber = u - S.n + (O.f || 0); ziel(Math.max(1, t - ueber / Math.max(8, ich.tempo))); } };
  const ziel = z => { zielZeit = Math.round(z * 1000) / 1000; SP.zustand = 'ziel'; zielT = 0; R.stand?.frischeListe?.(); melde('Ziel!', 'gross', 2.2); SP.ton.ton(880, .12, .14, 'square'); setTimeout(() => SP.ton.ton(1175, .12, .14, 'square'), 120); setTimeout(() => SP.ton.ton(1760, .4, .14, 'square'), 240); };
  const DT = 1 / 500; const schritt = dt => { const los = SP.zustand != 'ampel'; let e; if (SP.zustand == 'ziel' || R.autopilot) e = null; else { e = eingabe(dt); if (!los) { e.startet = true; e.hand = 1; e.lenk *= .5; e.bremse = 0; } }
    rest += dt; while (rest >= DT) { const q = e || pilot.steuer(DT, los); ich.luftAlt = ich.luft || ich.luftAlt * (ich.kontakte ? .9 : 1) || 0; ich.schritt(q, DT); rest -= DT; if (los) { t0 += DT; if (SP.zustand == 'fahrt') { messer.schritt(ich, q, DT); verfolge(t0); if (t0 >= aufn.length / 7 * .1 - 1e-9 && aufn.length < 7 * 3000) R.Geist.merke(aufn, u + (S.ort(ich.p[0], ich.p[2], {}).f || 0), ich); } } }
    if (!isFinite(ich.p[0])) ich.setze(S.wrap(ich.index || S.START), 0); };

  // Regen: feine Striche über dem Bild, je schneller das Auto, desto schräger
  let tropfen = []; const regen = dt => { const c = $('regen'), an = R.regen && ['ampel', 'fahrt', 'ziel'].includes(SP.zustand); if (!an) { if (!c.hidden) c.hidden = true; return; } if (c.hidden) c.hidden = false; const W = Math.round(c.clientWidth / 2), B = Math.round(c.clientHeight / 2); if (c.width != W || c.height != B) { c.width = W; c.height = B; tropfen = []; } const x = c.getContext('2d'), n = Math.round(klemm(W * B / 900, 120, 260)), s = klemm(ich.tempo / 40, 0, 1); x.clearRect(0, 0, W, B);
    while (tropfen.length < n) tropfen.push({ x: Math.random() * W, y: Math.random() * B, v: .8 + Math.random() * .6, l: 6 + Math.random() * 12 }); x.strokeStyle = 'rgba(214,226,244,.40)'; x.lineWidth = 1; x.beginPath(); for (const t of tropfen) { t.y += t.v * B * dt * (1.4 + s); t.x += (t.x - W / 2) * dt * s * 1.2; if (t.y > B || t.x < 0 || t.x > W) { t.y = -t.l; t.x = Math.random() * W; } x.moveTo(t.x, t.y); x.lineTo(t.x + (t.x - W / 2) / W * s * t.l, t.y + t.l * (1 + s)); } x.stroke(); };

  // Auto, Räder und Geist als Matrizen für die Grafik
  const lage = (b, p, raeder) => { const m = M.achsen(b.X, b.Y, b.Z, p), gr = R.AUTOS[SP.auto || 'start']?.radH || 1, naben = ich.raeder.map(r => { const g = r.vorn ? 1 : gr, c = b === ich && r.mitte || [r.bx, -.175, r.bz]; return M.mal(M.mal(m, M.mal(M.schieb(...c), M.drehY(b === ich ? r.lenk || 0 : 0))), M.mal(r.x > 0 ? M.eins() : M.drehY(Math.PI), M.skal(g, g, g))); }); return { p, m, naben, raeder: naben.map((n, i) => M.mal(n, M.drehX(ich.raeder[i].x > 0 ? raeder[i] : -raeder[i]))) }; };
  const bild = (dt, probe) => { const p = V.add(ich.p, V.mul(ich.v, rest)), K = blick(ich, p, dt), g = geist && ['fahrt', 'ziel'].includes(SP.zustand) ? R.Geist.lage(geist, t0 + rest) : null; if (g) { const h = S.hoeheBei(g.p[0], g.p[2]) + .44; if (Math.abs(g.p[1] - h) > .35) g.p[1] = h; } /* alte Runden stehen auch dann auf der Straße, wenn die Strecke inzwischen etwas höher oder tiefer liegt */ blende = Math.min(1, blende + dt * 3); SP.geistLage = g;
    R.zeigeLinie = SP.opt.linie && (SP.zustand == 'fahrt' || SP.zustand == 'ampel'); R.ichV = ich.tempo; R.ichI = ich.index;
    G.zeichne({ ...K, geist: g ? lage(g, g.p, Array(4).fill(g.m / .33)) : null, spiegel: false, auto: lage(ich, p, ich.raeder.map(r => r.dreh)), gegner: [], autoDa: true, zeit: uhr, dt, schmutz: Math.min(.6, schmutz), bremse: ich.brems > .1 ? 1 : 0, unschaerfe: 0, schnitt, dyn, blende: probe ? 1 : blende, nacht: !!R.nacht, regen: !!R.regen, balken: 0, ampel: SP.zustand == 'ampel' ? Math.min(5, ampelStufe * 2) : 0 }); schnitt = false; };

  // Zahlen und Karte an die Oberfläche geben
  const anzeigen = dt => { const m = u, gt = geist && SP.zustand == 'fahrt' && m > 20 ? R.Geist.zeitBei(geist, m) : null; SP.beiBild?.({ dt, zeit: SP.zustand == 'ampel' ? 0 : SP.zustand == 'ziel' ? zielZeit : t0, delta: gt == null ? null : t0 - gt, tempo: ich.tempo * 3.6, dreh: klemm(ich.rpm / R.autodaten.maxRpm, 0, 1), gang: ich.gang, ampel: SP.zustand == 'ampel' ? ampelStufe : SP.zustand == 'fahrt' && t0 < 1 ? 4 : -1, p: ich.p, g: SP.geistLage?.p || null, anteil: klemm(u / S.n, 0, 1) }); };
  // Handy in der Pause gedreht: ein Bild in der neuen Größe nachzeichnen
  SP.nochmal = () => { const z = () => { if (SP.zustand != 'pause' || !G) return; schnitt = true; for (let i = 0; i < 3; i++) bild(1 / 60, true); anzeigen(1); }; z(); setTimeout(z, 220); };

  const schleife = t => { if (!laeuft) return; requestAnimationFrame(schleife); if (document.hidden) { letzt = t; return; } if (G.beschaeftigt() && t - letzt < 1000) return; const roh = (t - letzt) / 1000; letzt = t; const dt = klemm(roh, .001, .05) * (R.testZeit || 1); uhr += dt;
    if (SP.zustand == 'ampel') { ampelT += dt; const n = klemm(Math.floor((ampelT - .1) / .62), 0, 3); if (n != ampelStufe && ampelT < ampelAus) { ampelStufe = n; SP.ton.ton(440, .16, .15, 'square'); } if (ampelT >= ampelAus) { ampelStufe = 4; SP.zustand = 'fahrt'; t0 = 0; rest = 0; SP.ton.ton(880, .45, .18, 'square'); melde('Los!', 'gross', .9); } }
    schritt(dt); effekte(ich, dt); regen(dt);
    if (SP.zustand == 'fahrt') { kopf = ich.Y[1] < .25 ? kopf + dt : 0; if (kopf > 1.8 || Math.abs(ich.quer) > 60) zurueck(); const vor = V.dot(ich.v, [Math.sin(S.w[ich.index]), 0, Math.cos(S.w[ich.index])]); falsch = ich.tempo > 4 && vor < -2 ? falsch + dt : 0; if (falsch > 1.2) { melde('Falsche Richtung', 'rot', 1.2); falsch = -1; }
      haengt = ich.tempo < 1.4 && t0 > 3 && ich.gas > .5 ? haengt + dt : 0; if (haengt > 1.6) zurueck(); }
    if (ich.aufprall > 1.4) { SP.ton.aufprall(ich.aufprall); schuettel = Math.min(9, ich.aufprall); if (SP.beruehrt.an && ich.aufprall > 4) navigator.vibrate?.(40); } ich.aufprall = 0;
    bild(dt); SP.ton.nah = null; SP.ton.bild(ich, dt, SP.opt.kamera > 1, false);
    anzeigen(dt);
    if (SP.zustand == 'ziel' && (zielT += dt) > 2.4) { SP.zustand = 'bereit'; laeuft = false; regen(0); SP.ton.bild(ich, 1 / 60, false, true); SP.beiZiel?.({ zeit: zielZeit, geist: R.Geist.packe(aufn), mess: messer.ende() }); return; }
    leistung(roh * 1000); };

  // --- Leistung: kommen Bilder zu spät, zeichnet das Spiel innen kleiner; reicht das nicht, geht es eine Stufe tiefer. Die gefundene Stufe merkt sich die Oberfläche.
  let dyn = 1, dauer = [], ruhigSeit = 0, warteHoch = 12, zuletztHoch = -1e9;
  const leistung = ms => { if (R.testModus) return; dauer.push(ms); const n = dauer.length; if (n < 45) return; const spaet = dauer.filter(x => x > 21).length / n, mi = dauer.reduce((x, y) => x + y, 0) / n, d = dauer.sort((x, y) => x - y)[n >> 1]; dauer = []; SP.messwert = { ms: d, spaet, dyn, stufe: SP.opt.grafik };
    if (mi > 18 && (d > 23 || spaet > .15)) { ruhigSeit = 0; if (uhr - zuletztHoch < warteHoch + 10) warteHoch = Math.min(600, warteHoch * 2); if (dyn > .5) dyn = Math.max(.5, Math.round((dyn - (spaet > .5 ? .25 : .1)) * 100) / 100); else if (d > 25) { const L = R.handy ? ['minimal', 'niedrig', 'handy'] : ['minimal', 'niedrig', 'mittel', 'hoch'], i = L.indexOf(SP.opt.grafik); if (i > 0) { stufe(L[i - 1]); dyn = .8; SP.beiStufe?.(L[i - 1]); } } }
    else if (mi < 17.6 && spaet < .10 && dyn < 1) { ruhigSeit += n * d / 1000; if (ruhigSeit > warteHoch) { dyn = Math.min(1, Math.round((dyn + .1) * 100) / 100); ruhigSeit = 0; zuletztHoch = uhr; } } else if (mi >= 17.6) ruhigSeit = 0; };

  addEventListener('pagehide', () => { try { G?.frei(); } catch { } }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  $('bild').addEventListener('webglcontextlost', e => { e.preventDefault(); laeuft = false; SP.zustand = 'fehler'; SP.beiFehler?.('Die Grafik hat kurz ausgesetzt. Lade die Seite bitte neu.', true); });
  // Zum Nachmessen und für die Prüfbilder
  SP.innen = { get ich() { return ich; }, get S() { return S; }, get t() { return t0; }, get u() { return u; }, bild, schritt: d => schritt(d), T, schleife, setzDyn: x => { dyn = x; } };
})();
