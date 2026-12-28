// ===== musik.js – Automaten-Musik für Startseite, Autohaus und Ergebnis: Rechteckwellen, Dreieck-Bass und Rausch-Schlagzeug, wie aus einem alten Spielautomaten =====
// Alles wird live ausgerechnet, es gibt keine Tondatei. Ein kleiner Taktgeber plant immer 0,15 s voraus, damit der Takt auch bei Rucklern hält.
'use strict';
(() => {
  const BPM = 138, SCHRITT = 60 / BPM / 4, STUFE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = t => 440 * 2 ** ((STUFE[t[0]] + (+t[1] + 1) * 12 - 69) / 12), mf = n => 440 * 2 ** ((n - 69) / 12);
  // je Takt: Grundton des Basses und der Akkord darüber
  const TAKTE = ['C', 'G', 'A', 'F', 'C', 'G', 'F', 'G', 'A', 'F', 'C', 'G', 'A', 'F', 'D', 'G'], AKKORD = { C: [60, 64, 67, 72], G: [59, 62, 67, 71], A: [57, 60, 64, 69], F: [57, 60, 65, 69], D: [57, 62, 65, 69] }, BASS = { C: 36, G: 31, A: 33, F: 29, D: 38 };
  // Melodie: acht Achtel je Takt, "-" hält den Ton, "." ist Pause
  const LIED = `E5 - G5 E5 - C5 D5 E5|D5 - - B4 D5 - G4 .|C5 - E5 C5 - A4 B4 C5|A4 - - C5 A4 - F4 .|G4 C5 E5 G5 - E5 C5 E5|D5 - B4 D5 - G5 F5 D5|F5 - A5 F5 - E5 D5 C5|D5 - G5 - B5 - G5 .|A5 - - G5 E5 - A5 -|F5 - - E5 C5 - A4 C5|G5 - - E5 C5 - G5 -|D5 - E5 F5 - D5 B4 G4|A4 C5 E5 A5 - G5 E5 .|C5 F5 A5 - G5 F5 E5 F5|D5 F5 A5 - F5 D5 A4 D5|G5 - B5 - D6 - B5 G5`.split('|').map(t => t.split(' '));
  const KICK = 'x.....x.x.....x.', SNARE = '....x.......x...', HAT = '..x...x...x...x.';
  R.Musik = class {
    constructor(ton) { this.ton = ton; this.an = false; this.schritt = 0; this.naechste = 0; }
    bereit() { const c = this.ton.c; if (!c || this.c) return !!this.c; this.c = c; const G = v => { const g = c.createGain(); g.gain.value = v; return g; }; this.haupt = G(0); const tief = c.createBiquadFilter(); tief.type = 'lowpass'; tief.frequency.value = 7200; this.bus = G(1); this.bus.connect(tief).connect(this.haupt).connect(this.ton.aus);
      { const n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0); let w = 0; for (let i = 0; i < n; i++) { if (i % 3 == 0) w = Math.random() * 2 - 1; d[i] = w; } this.rausch = b; } // grobes Rauschen, klingt nach altem Automaten
      const puls = b => { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) { re[k] = 2 / (k * Math.PI) * Math.sin(2 * Math.PI * k * b); im[k] = 2 / (k * Math.PI) * (1 - Math.cos(2 * Math.PI * k * b)); } return c.createPeriodicWave(re, im); }; this.p25 = puls(.25); this.p50 = puls(.5); return true; }
    note(f, t, d, v, welle, abfall = .25) { const c = this.c, o = c.createOscillator(), g = c.createGain(); if (typeof welle == 'string') o.type = welle; else o.setPeriodicWave(welle); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.setTargetAtTime(v * .55, t + .01, abfall); g.gain.setTargetAtTime(0, t + d - .02, .012); o.connect(g).connect(this.bus); o.start(t); o.stop(t + d + .08); return o; }
    schlag(t, d, v, f, typ) { const c = this.c, s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(); s.buffer = this.rausch; q.type = typ; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(q).connect(g).connect(this.bus); s.start(t, Math.random() * .8); s.stop(t + d + .02); }
    spiele(i, t) { const s = i % 16, k = (i >> 4) % 16, A = TAKTE[k], M = LIED[k];
      if (s % 2 == 0) { const n = M[s >> 1]; if (n != '-' && n != '.') { let l = 1; while ((s >> 1) + l < 8 && M[(s >> 1) + l] == '-') l++; const o = this.note(hz(n), t, SCHRITT * 2 * l * .94, .16, this.p50, .3); if (l > 2) { const v = this.c.createOscillator(), g = this.c.createGain(); v.frequency.value = 6; g.gain.value = hz(n) * .008; v.connect(g).connect(o.frequency); v.start(t + .16); v.stop(t + SCHRITT * 2 * l); } } }
      this.note(mf(AKKORD[A][[0, 1, 2, 3, 2, 1][i % 6]]), t, SCHRITT * .8, .042, this.p25, .05);
      if (s % 2 == 0) this.note(mf(BASS[A] + ([4, 12].includes(s) ? 12 : 0) + (s == 14 ? 7 : 0)), t, SCHRITT * 1.7, .30, 'triangle', .12);
      if (KICK[s] == 'x') { const o = this.note(150, t, .1, .34, 'triangle', .05); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(46, t + .09); } if (SNARE[s] == 'x') this.schlag(t, .13, .16, 1500, 'highpass'); if (HAT[s] == 'x') this.schlag(t, .04, .07, 6500, 'highpass'); }
    takt() { if (performance.now() - this.zuletzt > 1600) { this.setz(false, true); return; } const c = this.c; if (this.naechste < c.currentTime - .3) this.naechste = c.currentTime + .05; while (this.naechste < c.currentTime + .15) { this.spiele(this.schritt, this.naechste); this.naechste += SCHRITT; this.schritt = (this.schritt + 1) % 256; } }
    setz(an, intern) { if (!this.bereit()) return; if (!intern) this.zuletzt = performance.now(); const t = this.c.currentTime, g = this.haupt.gain;
      if (an && !this.an) { this.an = true; this.schritt = 0; this.naechste = t + .1; g.cancelScheduledValues(t); g.setTargetAtTime(.34, t, .4); clearInterval(this.uhr); this.uhr = setInterval(() => this.takt(), 25); this.takt(); }
      else if (!an && this.an) { this.an = false; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .12); clearTimeout(this.stopp); this.stopp = setTimeout(() => { if (!this.an) clearInterval(this.uhr); }, 900); } }
  };
})();
