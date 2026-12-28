// ===== texturen.js – alle Oberflächen werden beim Start berechnet (keine Bilddateien nötig) =====
'use strict';
(() => {
  const T = R.tex = {};
  // Schicht-Nummern
  T.BODEN = { rasen: 0, beton: 1, nadeln: 2, moos: 3, fels: 4, rinde: 5, birke: 6, holz: 7, asphalt: 8 };

  // --- Böden, Fels und Rinde: entstehen auf der Grafikkarte aus Rausch- und Zellmustern ---
  const BODEN_FS = `#version 300 es
  precision highp float; in vec2 vUV; uniform int uS; layout(location=0) out vec4 o;
  float h1(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*13.7);}
  vec2 h2(vec2 p){return vec2(h1(p),h1(p+57.31));}
  float n(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    float a=h1(mod(i,per)),b=h1(mod(i+vec2(1,0),per)),c=h1(mod(i+vec2(0,1),per)),d=h1(mod(i+1.,per));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
  float fb(vec2 u,float per,int k){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*n(u*per+float(i)*3.,per);a*=.5;per*=2.;}return s;}
  // Steine: gewölbte, unregelmäßige Zellen. Ergebnis: Höhe, Zufallszahl
  vec2 steine(vec2 u,float per,float dichte){vec2 p=u*per,i=floor(p),f=fract(p);vec2 b=vec2(0);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);float id=h1(c+3.7);if(id>dichte)continue;
      vec2 z=h2(c+11.)*.8+.1,d=g+z-f;float w=h1(c+91.)*6.28;d=mat2(cos(w),sin(w),-sin(w),cos(w))*d;d.x*=1.+h1(c+23.)*.8;
      float r=.28+.34*h1(c+7.),q=length(d)+.07*sin(atan(d.y,d.x)*3.+id*40.)+.04*sin(atan(d.y,d.x)*5.+id*90.);float e=1.-q/r;if(e>0.){float hh=sqrt(min(e*1.7,1.))*r;if(hh>b.x)b=vec2(hh,h1(c+131.));}}
    return b;}
  // kurze Nadeln/Halme am Boden
  vec2 nadeln(vec2 u,float per,float lang,float dick){vec2 p=u*per,i=floor(p),f=fract(p);vec2 b=vec2(0);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)for(int k=0;k<2;k++){vec2 g=vec2(x,y),c=mod(i+g,per)+float(k)*37.;vec2 z=h2(c)-f+g;float w=h1(c+5.)*6.28;vec2 r=vec2(cos(w),sin(w));
      float t=clamp(dot(-z,r),-lang,lang);float d=length(-z-r*t);if(d<dick){float hh=(.4+.6*h1(c+9.))*(1.-d/dick*.5);if(hh>b.x)b=vec2(hh,h1(c+77.));}}
    return b;}
  void main(){vec2 u=vUV;vec3 c=vec3(0);float h=0.;
    float gro=fb(u,4.,5),fein=fb(u+.3,32.,4),mik=n(u*256.,256.);
    if(uS==0||uS==1){ // Schotter / festgefahrene Erde
      float los=uS==0?1.:.42;
      vec3 erde=mix(vec3(.30,.225,.150),vec3(.44,.355,.255),gro*1.1)*(.72+.5*fein)*(.86+.28*mik);h=.16*gro+.10*fein;
      vec2 a=steine(u,96.,.95*los+.2),b=steine(u+.37,44.,.62*los),d=steine(u+.71,21.,.30*los);
      vec3 t1=mix(vec3(.36,.30,.23),vec3(.56,.50,.41),a.y),t2=mix(vec3(.31,.265,.215),vec3(.60,.545,.46),b.y),t3=mix(vec3(.28,.25,.215),vec3(.54,.50,.44),d.y);
      c=erde;float ha=h+a.x*.16,hb=h+b.x*.34-.03,hd=h+d.x*.72-.09;
      if(a.x>0.&&ha>h+.02){c=mix(erde,t1,.72)*(.8+.3*fein);h=ha;}
      if(b.x>0.&&hb>h){c=mix(erde,t2,.82)*(.75+.4*fb(u+b.y,24.,3));h=hb;}
      if(d.x>0.&&hd>h){c=mix(erde,t3,.86)*(.7+.5*fb(u+d.y,18.,4));h=hd;}
      c*=.72+.55*smoothstep(.05,.45,h);
    }else if(uS==2){ // Waldboden: Nadeln, Laub, Zweige, Moosflecken
      c=mix(vec3(.10,.070,.045),vec3(.19,.135,.085),gro*1.2);h=.25*gro+.12*fein;
      for(int k=0;k<4;k++){vec2 a=nadeln(u+float(k)*.231,38.+float(k)*9.,.42,.045);if(a.x>.0){float hh=h+.05+.05*a.x+.03*float(k);c=mix(vec3(.17,.105,.055),vec3(.40,.275,.155),a.y*a.y)*(.6+.5*a.x);h=max(h,hh);}}
      vec2 l=steine(u+.11,17.,.20);if(l.x>.03){c=mix(vec3(.30,.17,.06),vec3(.46,.33,.13),l.y)*(.7+.5*fein);h+=.10*l.x+.05;}
      vec2 z=nadeln(u+.5,7.,.46,.018);if(z.x>0.){c=vec3(.20,.16,.125)*(.6+.6*fein);h+=.16;}
      float m=smoothstep(.50,.64,fb(u+.6,5.,5));c=mix(c,mix(vec3(.075,.09,.032),vec3(.17,.19,.07),fein*1.2)*(.7+.6*mik),m);h+=m*(.12+.12*fein);
    }else if(uS==3){ // Moos und kurzes Gras
      c=mix(vec3(.095,.095,.045),vec3(.21,.195,.095),fein*1.1);h=.3*gro+.2*fein;
      for(int k=0;k<5;k++){vec2 a=nadeln(u+float(k)*.173,34.+float(k)*8.,.45,.05);if(a.x>0.){float hh=h+.06*a.x+.025*float(k);c=mix(vec3(.115,.135,.05),vec3(.38,.345,.18),a.y*a.y)*(.5+.6*a.x);h=max(h,hh);}}
      c=mix(c,vec3(.22,.165,.09)*(.6+.7*fein),smoothstep(.55,.72,fb(u+.2,6.,4))*.7);
    }else if(uS==4){ // Fels
      float r=abs(fb(u,5.,6)-.5)*2.,s=fb(u+.4,9.,6);h=.6*s+.3*r;c=mix(vec3(.17,.165,.155),vec3(.40,.385,.36),s)*(.7+.4*mik);c=mix(c,vec3(.13,.16,.06)*(.6+.8*fein),smoothstep(.52,.66,fb(u+.8,6.,5))*.75);
    }else if(uS==5){ // Nadelbaum-Rinde: längliche Schuppen
      vec2 v=u*vec2(1.,.35);v.x+=.02*fb(u,6.,3);vec2 a=steine(v*vec2(1.,1.)+vec2(0.,0.),22.,1.);float r=fb(u*vec2(1.,.25),28.,4);h=a.x*.9+.3*r;c=mix(vec3(.10,.078,.06),vec3(.30,.235,.185),h*1.1+.15*a.y)*(.7+.5*fein);c=mix(c,vec3(.23,.26,.19)*(.5+.8*fein),smoothstep(.55,.7,gro)*.5);
    }else if(uS==6){ // Birke
      float r=n(vec2(u.x*5.,u.y*90.),90.),s=fb(u*vec2(1.,3.),9.,4);c=mix(vec3(.62,.60,.55),vec3(.80,.78,.73),fein);h=.5;float k=smoothstep(.78,.86,r)*smoothstep(.40,.6,n(vec2(u.x*6.,u.y*22.),66.));
      k=max(k,smoothstep(.60,.68,s));c=mix(c,vec3(.075,.065,.06),k);h-=k*.35;c*=.8+.3*fein;
    }else{ // Holz-Stirnseite mit Jahresringen
      vec2 p=(u-.5)*2.;float r=length(p)+.04*(gro-.5);float ri=.5+.5*sin(r*62.+fein*2.);c=mix(vec3(.42,.28,.15),vec3(.66,.49,.30),ri)*(.8+.3*fein);c=mix(c,vec3(.12,.09,.065),smoothstep(.90,.94,r));c*=1.-.5*smoothstep(.06,.0,abs(sin(atan(p.y,p.x)*2.5+1.)*r))*step(r,.8)*.6;h=.5+.1*ri;
    }
    o=vec4(sqrt(clamp(c,0.,1.)),clamp(h,0.,1.));}`;
  const NORMAL_FS = `#version 300 es
  precision highp float;precision highp sampler2DArray;in vec2 vUV;uniform int uS;uniform sampler2DArray uT;uniform float uK;layout(location=0) out vec4 o;
  float h(vec2 d){return texture(uT,vec3(vUV+d/1024.,float(uS))).a;}
  void main(){float c=h(vec2(0));vec2 g=vec2(h(vec2(1,0))-h(vec2(-1,0)),h(vec2(0,1))-h(vec2(0,-1)));vec3 n=normalize(vec3(-g*uK,1.));
    float u=0.;for(int i=0;i<12;i++){float a=float(i)*2.4,r=3.+float(i)*1.6;u+=max(0.,h(vec2(cos(a),sin(a))*r)-c);}
    o=vec4(n.xy*.5+.5,c,clamp(1.-u/12.*4.5,.15,1.));}`;
  // Asphalt-Foto (eigenes Textur-Kit): wird nur für Strecken mit Asphalt geladen
  const BN = () => R.handy ? 512 : 1024; // Kantenlänge der Bodenbilder: auf dem Handy halb so groß, das spart viel Speicher
  R.ladeAsphalt = async () => { if (R.asphaltPix) return; const bn = BN(); try {
    if (!R.asphaltDaten) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'daten/asphalt.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
    const d = (await R.bildPunkte(R.asphaltDaten, bn, bn)).data; let hd = null;
    if (R.asphaltHoeheDaten) hd = (await R.bildPunkte(R.asphaltHoeheDaten, bn, bn)).data; // echte Höhenkarte für die Oberflächenstruktur
    for (let i = 0; i < d.length; i += 4) d[i + 3] = hd ? hd[i] : Math.min(255, (d[i] + d[i + 1] + d[i + 2]) / 3 * 1.6); R.asphaltPix = new Uint8Array(d.buffer); } catch (e) { console.warn('Asphalt-Textur fehlt', e); }
    // weitere Foto-Oberflächen (Rasen, Beton, Rinde): Farbe in rgb, Höhe in a
    try { if (!R.flaechen) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'daten/flaechen.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
      const F = {}, pix = async src => (await R.bildPunkte(src, bn, bn)).data;
      await Promise.all([['rasen', T.BODEN.rasen], ['beton', T.BODEN.beton], ['rinde', T.BODEN.rinde]].map(async ([k, nr]) => { const [f, h] = await Promise.all(R.flaechen[k].map(pix)), o = new Uint8Array(f.length); for (let i = 0; i < o.length; i += 4) { o[i] = f[i]; o[i + 1] = f[i + 1]; o[i + 2] = f[i + 2]; o[i + 3] = h[i]; } F[nr] = o; })); R.flaechenPix = F; R.flaechen = null; } catch (e) { console.warn('Foto-Oberflächen fehlen', e); }
    // Zuschauer: Farbe und Umriss zu einem Bild mit Durchsichtigkeit verbinden (rohe Daten, damit am Rand keine dunklen Säume entstehen)
    try { if (!R.zuschauerBilder) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'daten/zuschauer.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
      const B = R.zuschauerBilder, pix = src => R.bildPunkte(src), [f, d, n] = await Promise.all([B.farbe, B.deck, B.form].map(pix)); for (let i = 0; i < f.data.length; i += 4) f.data[i + 3] = d.data[i]; R.zuschauerBild = { farbe: f, form: n }; R.zuschauerBilder = null; } catch (e) { console.warn('Zuschauer-Bilder fehlen', e); }
    try { if (!R.zweigBilder) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'daten/zweige.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
      const B = R.zweigBilder, pix = src => R.bildPunkte(src), [f, d, n] = await Promise.all([B.farbe, B.deck, B.form].map(pix)); for (let i = 0; i < f.data.length; i += 4) f.data[i + 3] = d.data[i]; R.zweigBild = { farbe: f, form: n }; R.zweigBilder = null; } catch (e) { console.warn('Zweig-Bilder fehlen', e); } };
  T.boeden = G => {
    const gl = G.gl, n = BN(), L = 9, mk = an => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, L); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, an); return t; };
    const A = mk(8), B = mk(4), fb = gl.createFramebuffer(), p1 = G.prog(G.VOLLBILD, BODEN_FS), p2 = G.prog(G.VOLLBILD, NORMAL_FS); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST);
    for (let i = 0; i < L; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, A, 0, i); p1.an({ uS: i }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, A); for (const [nr, d] of Object.entries({ ...(R.flaechenPix || {}), ...(R.asphaltPix ? { 8: R.asphaltPix } : {}) })) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, +nr, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    for (let i = 0; i < L; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, B, 0, i); p2.an({ uS: i, uT: A, uK: [4, 3, 5, 5, 7, 6, 3, 2, 6][i] }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, B); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    T.farbe = A; T.normal = B;
  };

  // --- Zweige der Bäume: vorher Nadel für Nadel gerechnete Bilder (js/zweige.js), je Schicht 1024 x 1024 ---
  T.ZWEIG = { oben: 0, seite: 1, kiefer: 2, birke: 3, duerr: 4 };
  T.blaetter = G => { const gl = G.gl, Z = R.zweigBild, n = 1024, L = 5, mk = (N, st) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, st, gl.RGBA8, N, N, L); return t; }, zu = () => { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.CLAMP_TO_EDGE); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); };
    T.blatt = mk(n, 11); if (Z) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, n, n, L, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(Z.farbe.data.buffer)); zu(); T.blattN = mk(n / 2, 10); if (Z) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, n / 2, n / 2, L, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(Z.form.data.buffer)); zu(); R.zweigBild = null; };

  // --- Schilder am Rundkurs: Startbrücke, Bremsschilder, Werbebanden ---
  const ringSchilder = G => {
    // gezeichnet wird auf einer gedachten Fläche von 4096 x 2048; auf niedrigen Stufen halb so fein
    const X = 4096, Y = 2048, fein = R.handy || G.q && G.q.innen < 1 ? .5 : 1, cv = document.createElement('canvas'); cv.width = X * fein; cv.height = Y * fein; const c = cv.getContext('2d'); c.scale(fein, fein); c.fillStyle = '#fff'; c.fillRect(0, 0, X, Y); c.textAlign = 'center'; c.textBaseline = 'middle'; const r = R.zufall(12);
    const schrift = (t, x, y, g, f, w, st = 'italic 900', sp = 0) => { c.font = `${st} ${g}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`; try { c.letterSpacing = sp + 'px'; } catch (e) { } c.fillStyle = f; c.fillText(t, x, y, w); try { c.letterSpacing = '0px'; } catch (e) { } }, UV = T.UV = {}, uv = (k, x, y, w, h) => UV[k] = [(x + 1) / X, (y + 1) / Y, (x + w - 1) / X, (y + h - 1) / Y];
    const poly = (f, P) => { c.fillStyle = f; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); }, kreis = (f, x, y, ra) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, ra, 0, 6.2832); c.fill(); };
    // Gebrauchsspuren: Wasserläufer, Staub unten, feine Fugen zwischen den Platten, Nieten
    const alt = (x, y, w, h, fugen) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let k = 0; k < w / 26; k++) { const px = x + r() * w, l = h * (.2 + r() * .8); const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(40,36,30,${.03 + r() * .06})`); g.addColorStop(1, 'rgba(40,36,30,0)'); c.fillStyle = g; c.fillRect(px, y, 1 + r() * 7, l); } const g = c.createLinearGradient(0, y + h, 0, y + h * .55); g.addColorStop(0, 'rgba(64,54,40,.26)'); g.addColorStop(1, 'rgba(64,54,40,0)'); c.fillStyle = g; c.fillRect(x, y, w, h);
      if (fugen) for (let k = 0; k <= fugen; k++) { const px = x + w * k / fugen; c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(px - 1.5, y, 3, h); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(px + 1.5, y, 2, h); for (const e of [-1, 1]) for (const q of [.12, .5, .88]) { const nx = px + e * 13; if (nx < x || nx > x + w) continue; kreis('rgba(0,0,0,.35)', nx + 1, y + h * q + 1, 4); kreis('rgba(215,215,215,.9)', nx, y + h * q, 3.2); } } c.restore(); };
    // Startbrücke (zwei Seiten)
    const karo = (x, y, w, g, n) => { for (let i = 0; i < w / g; i++) for (let j = 0; j < n; j++) { c.fillStyle = (i + j) % 2 ? '#f6f6f4' : '#121314'; c.fillRect(x + i * g, y + j * g, g, g); } };
    c.fillStyle = '#14181B'; c.fillRect(0, 0, 2048, 300); karo(0, 236, 2048, 32, 2); { c.font = '400 236px "Jersey 10","Arial Narrow",Arial,sans-serif'; c.fillStyle = '#FFD02E'; c.fillText('GRAND LAP', 1024, 124, 1200); } alt(0, 0, 2048, 300, 8); uv('start', 0, 0, 2048, 300);
    // Bremsschilder
    for (let m = 1; m <= 3; m++) { const x = 2060 + (m - 1) * 520, y = 1020; c.fillStyle = '#f3f2ee'; c.fillRect(x, y, 512, 512); c.strokeStyle = '#111214'; c.lineWidth = 26; c.strokeRect(x + 26, y + 26, 460, 460); schrift(String(m * 100), x + 256, y + 268, 250, '#111214', 420, '900', -4); alt(x, y, 512, 512, 0); uv('m' + m, x, y, 512, 512); }
    // Werbebanden: acht erfundene Firmen, jede mit eigenem Zeichen. z(x, y, g) malt das Zeichen
    const N = R.strecke.spez.name.toUpperCase(), Z = {
      s: (x, y, g, f) => { for (let k = 0; k < 3; k++) poly(f, [[x - g + k * g * .62, y + g * .62], [x - g * .35 + k * g * .62, y - g * .62], [x - g * .02 + k * g * .62, y - g * .62], [x - g * .67 + k * g * .62, y + g * .62]]); },
      baum: (x, y, g, f) => { for (let k = 0; k < 3; k++) poly(f, [[x, y - g * .85 + k * g * .42], [x + g * (.36 + k * .15), y - g * .20 + k * g * .42], [x - g * (.36 + k * .15), y - g * .20 + k * g * .42]]); c.fillRect(x - g * .09, y + g * .6, g * .18, g * .28); },
      reifen: (x, y, g, f) => { c.strokeStyle = f; c.lineWidth = g * .32; c.beginPath(); c.arc(x, y, g * .66, 0, 6.2832); c.stroke(); c.lineWidth = g * .10; for (let k = 0; k < 5; k++) { const w = k * 1.2566 - 1.57; c.beginPath(); c.moveTo(x + Math.cos(w) * g * .12, y + Math.sin(w) * g * .12); c.lineTo(x + Math.cos(w) * g * .5, y + Math.sin(w) * g * .5); c.stroke(); } },
      welle: (x, y, g, f) => { c.strokeStyle = f; c.lineCap = 'round'; c.lineWidth = g * .16; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x - g * .55, y + g * .42, g * (.45 + k * .42), -1.45, -.12); c.stroke(); } kreis(f, x - g * .5, y + g * .38, g * .18); c.lineCap = 'butt'; },
      tasse: (x, y, g, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(x - g * .6, y - g * .25); c.lineTo(x + g * .45, y - g * .25); c.quadraticCurveTo(x + g * .42, y + g * .62, x + g * .05, y + g * .62); c.lineTo(x - g * .2, y + g * .62); c.quadraticCurveTo(x - g * .57, y + g * .62, x - g * .6, y - g * .25); c.fill(); c.strokeStyle = f; c.lineWidth = g * .12; c.beginPath(); c.arc(x + g * .52, y + g * .08, g * .22, -1.4, 1.7); c.stroke(); for (const e of [-.3, 0, .3]) { c.beginPath(); c.moveTo(x + e * g - g * .06, y - g * .42); c.quadraticCurveTo(x + e * g + g * .12, y - g * .6, x + e * g - g * .04, y - g * .8); c.stroke(); } },
      schnecke: (x, y, g, f) => { c.strokeStyle = f; c.lineWidth = g * .20; c.beginPath(); for (let w = 0; w < 11; w += .2) { const ra = g * (.10 + w * .066); c[w ? 'lineTo' : 'moveTo'](x + Math.cos(w) * ra, y + Math.sin(w) * ra); } c.stroke(); },
      tropfen: (x, y, g, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(x, y - g * .85); c.bezierCurveTo(x + g * .25, y - g * .3, x + g * .62, y, x + g * .62, y + g * .28); c.arc(x, y + g * .28, g * .62, 0, 3.1416); c.bezierCurveTo(x - g * .62, y, x - g * .25, y - g * .3, x, y - g * .85); c.fill(); } };
    const W = [['GRAND LAP', '#b8161b', '#ffffff', '#8f0f14', 's'], [N, '#14365f', '#ffffff', '#c9a227', 'baum'], ['TANNENGRUND REIFEN', '#111316', '#f0c91a', '#f0c91a', 'reifen'], ['EINE RUNDE ZÄHLT', '#ffd02e', '#14181b', '#14181b', 's'], ['VOLLGAS RADIO', '#1c1d5e', '#ffd21f', '#e2368f', 'welle'], ['BOXENSTOPP CAFÉ', '#123d2c', '#f3e6c8', '#c9822b', 'tasse'], ['TURBOWERK LADER', '#d9560f', '#ffffff', '#1b1c1f', 'schnecke'], ['FROSCHBRAUSE', '#0f78a8', '#ffffff', '#bfe6f5', 'tropfen']];
    W.forEach(([t, bg, f, zwei, z], k) => { const x = k < 4 ? 0 : 2048, y = k < 4 ? 620 + k * 250 : (k - 4) * 250, w = 2044, h = 240; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = bg; c.fillRect(x, y, w, h); poly(zwei, [[x + w - 420, y + h], [x + w - 330, y], [x + w - 285, y], [x + w - 375, y + h]]); poly(zwei, [[x + w - 345, y + h], [x + w - 255, y], [x + w - 240, y], [x + w - 330, y + h]]); c.fillStyle = zwei; c.fillRect(x, y + h - 15, w, 15);
      const g = t.length > 15 ? 150 : 166; c.font = `italic 900 ${g}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`; const br = Math.min(1290, c.measureText(t).width), x0 = x + (w - 260) / 2 - br / 2 + 60; c.fillStyle = f; c.strokeStyle = f; Z[z](x0 - 120, y + h * .47, 78, f); schrift(t, x0 + br / 2, y + h * .50, g, f, 1290); alt(x, y, w, h, 4); c.restore(); uv('w' + k, x, y, w, h); });
    T.schild = G.bildTextur(cv); cv.width = cv.height = 1;
  };
  T.schilder = ringSchilder;
})();
