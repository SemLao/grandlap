// ===== shader.js – Programme für die Grafikkarte (Licht, Boden, Pflanzen, Auto, Himmel, Effekte) =====
// Grundidee: Alles wird mit etwas kleinerer Auflösung gezeichnet, jedes Bild um einen Bruchteil eines Bildpunkts versetzt.
// Das Programm "zeitF" setzt daraus über mehrere Bilder ein gestochen scharfes Bild in voller Bildschirm-Auflösung zusammen.
'use strict';
(() => {
  const K = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DArrayShadow;precision highp samplerCube;precision highp sampler2D;\n';
  // Rauschen kommt aus einer fertigen Textur (r = weiches Mischrauschen, g = einfaches Rauschen, b = feines, a = Zellen): viel billiger als jedes Mal rechnen
  const RAU = `uniform sampler2D uRau;float vn(vec2 p){return texture(uRau,p*.0078125).g;}float fbm(vec2 p){return texture(uRau,p*.015625).r;}
  `;
  // WICHTIG: nirgends 'flat' benutzen! Auf Apple-Grafikkarten baut der Browser dann für jeden einzelnen Aufruf die Dreiecks-Liste um und unterbricht dafür das
  // Zeichnen (rund 0,3 ms je Aufruf, bei 800 Aufrufen je Bild tödlich). Werte, die im ganzen Dreieck gleich sind, gehen genauso gut als normale Kommazahl.
  const LICHT = `
  uniform vec3 uAuge,uSonne;uniform float uZeit,uSG;uniform mat4 uSM[3];uniform sampler2DArrayShadow uSch;uniform sampler2D uLK;uniform samplerCube uEnv;uniform mat4 uAutoInv;uniform float uAutoDa;uniform float uNacht,uBalken,uBias,uNass;
  #define SONNE (mix(vec3(10.5,8.6,6.1)*.8,vec3(.95,1.22,2.1),uNacht)*(1.-.58*uNass))
  float h1(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*13.7);}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 himmel(vec3 d){float h=max(d.y,0.),s=max(dot(d,uSonne),0.),s5=s*s*s*s*s,s40=s5*s5;s40*=s40;s40*=s40;vec3 c=mix(vec3(.74,.82,.92),vec3(.17,.33,.66),sqrt(h));
    c+=vec3(1.,.74,.45)*(.42*s5+.55*s40);c*=1.15;
    if(uNacht>.001){vec3 n=mix(vec3(.030,.048,.095),vec3(.004,.008,.028),pow(h,.45));n+=vec3(.50,.62,1.)*(.022*pow(s,4.)+.20*pow(s,70.));c=mix(c,n,uNacht);}return c;}
  vec4 lk(vec3 p){return texture(uLK,(p.xz+1024.)/2048.+.5/512.);}
  // Schatten: vier Proben, jede filtert die Grafikkarte selbst noch einmal 2x2. Ort und Gewicht richten sich danach, wo der Punkt zwischen den Schattenpunkten liegt: Das ergibt einen
  // vollkommen glatten Übergang (gewichtet über 4x4 Schattenpunkte), ohne Zacken oder Riefen am Schattenrand und ohne Rauschen
  float proben(int i,vec3 q){float l=float(i);vec2 p=q.xy*uSG+.5,b=floor(p),s=p-b;b-=.5;vec2 w0=3.-2.*s,w1=1.+2.*s;vec4 o=vec4(b+(2.-s)/w0-1.,b+s/w1+1.)/uSG;
    return (w0.x*w0.y*texture(uSch,vec4(o.xy,l,q.z))+w1.x*w0.y*texture(uSch,vec4(o.zy,l,q.z))+w0.x*w1.y*texture(uSch,vec4(o.xw,l,q.z))+w1.x*w1.y*texture(uSch,vec4(o.zw,l,q.z)))*.0625;}
  float kaskade(int i,vec3 p,vec3 n,out float m){float sl=1.-clamp(dot(n,uSonne),0.,1.);vec3 q=(uSM[i]*vec4(p+n*(i==0?.012+.018*sl:i==1?.035+.075*sl:.12+.30*sl),1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);m=max(e.x,e.y);if(m>=.485||q.z>=1.){m=1.;return 1.;}
    return proben(i,vec3(q.xy,q.z-(i==0?.00008:i==1?.0002:.0006)));}
  float schatten(vec3 p,vec3 n){float fern=lk(p).r;if(uNacht>.5)return fern;
    float m0,m1,m2;float s0=kaskade(0,p,n,m0);if(m0<.40)return s0;float s1=kaskade(1,p,n,m1);if(m0<.485)return mix(s0,s1,smoothstep(.40,.485,m0));if(m1<.40)return s1;
    float s2=kaskade(2,p,n,m2);s2=m2<1.?mix(s2,fern,smoothstep(.38,.48,m2)):fern;if(m1<.485)return mix(s1,s2,smoothstep(.40,.485,m1));return s2;}
  // Himmelslicht + grünliches Streulicht unter den Bäumen
  vec3 umgebung(vec3 n,float dach){vec3 o=mix(vec3(.66,.74,.88),vec3(.42,.46,.36),dach)*mix(1.3,.85,dach),u=mix(vec3(.34,.29,.20),vec3(.17,.16,.10),dach);return mix(u,o,n.y*.5+.5)*mix(vec3(1.12)*(1.+.45*uNass),vec3(.072,.098,.180),uNacht);}
  // weicher Kontaktschatten unter dem Auto (nur rechnen, wenn wirklich ein Auto in der Nähe ist)
  uniform mat4 uGeg[5];uniform vec3 uGegP[5],uAutoP;uniform int uGegN;uniform float uStart;
  float aoEins(vec3 q){if(q.y>.2||q.y<-1.6)return 1.;float a=smoothstep(1.25,.55,abs(q.x))*smoothstep(2.5,1.7,abs(q.z));return 1.-.82*a*smoothstep(-1.5,-.45,q.y);}
  float autoAO(vec3 p){float o=1.;vec3 d=p-uAutoP;if(uAutoDa>.5&&dot(d,d)<12.)o=aoEins((uAutoInv*vec4(p,1.)).xyz);for(int i=0;i<uGegN;i++){d=p-uGegP[i];if(dot(d,d)<12.)o*=aoEins((uGeg[i]*vec4(p,1.)).xyz);}return o;}
  // Scheinwerferkegel im Raum des Autos (+Z vorne, y=0 ist der Boden minus .5)
  float kegel(vec3 q,vec3 lp,vec2 w,float tilt,float I,vec3 nl,float wrap,float cut){vec3 d=q-lp;if(d.z<.05)return 0.;float l=length(d);vec3 r=d/l;
    vec2 e=vec2(d.x/d.z/w.x,(d.y/d.z+tilt)/w.y);float k=dot(e,e);if(k>1.)return 0.;float sp=smoothstep(1.,.12,k)*(1.+.9*smoothstep(.45,0.,k))*smoothstep(cut+.045,cut-.045,d.y/d.z)*(1.-.55*smoothstep(8.,60.,l));
    float nd=dot(nl,nl)<.01?1.:clamp((dot(nl,-r)+wrap)/(1.+wrap),0.,1.);return sp*nd*I/(l*l+3.);}
  vec3 lichtSumme(vec3 q,vec3 nl,float wrap){q.y+=.5;
    float h=kegel(q,vec3(-.60,.67,2.10),vec2(.60,.30),.040,360.,nl,wrap,.012)+kegel(q,vec3(.60,.67,2.10),vec2(.60,.30),.040,360.,nl,wrap,.012);
    vec3 c=vec3(1.,.94,.84)*h;
    c+=vec3(1.,.78,.45)*(kegel(q,vec3(-.17,.53,2.34),vec2(.40,.22),.03,90.,nl,wrap,.0)+kegel(q,vec3(.17,.53,2.34),vec2(.40,.22),.03,90.,nl,wrap,.0));
    c+=vec3(1.,.95,.86)*uBalken*kegel(q,vec3(0.,1.46,.25),vec2(.45,.26),.06,520.,nl,wrap,.09);return c;}
  vec3 scheinw(vec3 p,vec3 n,float wrap){if(uNacht<.5||uAutoDa<.5)return vec3(0.);return lichtSumme((uAutoInv*vec4(p,1.)).xyz,mat3(uAutoInv)*n,wrap);}
  float nebelD(vec3 p){return .00026*(1.+1.6*exp(-max(p.y+28.,0.)/15.))*(1.+uNacht*1.8+uNass*2.2);}
  vec4 nebelT(vec3 p){vec3 v=p-uAuge;float l=length(v);float t=exp(-l*mix(nebelD(uAuge),nebelD(p),.5));vec3 d=v/l;d.y=abs(d.y)*.25+.04;vec3 nd=normalize(d);float sd=max(dot(nd,uSonne),0.),s5=sd*sd*sd*sd*sd,s40=s5*s5;s40*=s40;s40*=s40;vec3 hc=himmel(nd)-vec3(1.,.74,.45)*(.42*s5+.3*s40)*1.15*.7;return vec4(hc*.56,t);} // Farbe und Durchlässigkeit des Dunstes; bei kleinen Dreiecken genügt es, das je Ecke zu rechnen
  vec3 nebel(vec3 c,vec3 p){vec4 n=nebelT(p);return mix(n.rgb,c,n.a);}
  float ggx(vec3 n,vec3 v,vec3 l,float r){vec3 h=normalize(v+l);float a=r*r,nh=max(dot(n,h),0.),nl=max(dot(n,l),1e-3),nv=max(dot(n,v),1e-3);float dn=nh*nh*(a*a-1.)+1.,d=a*a/(3.14159*dn*dn);float k=(r+1.)*(r+1.)/8.;return d/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));}
  vec3 laub(vec3 alb,vec3 n,vec3 v,float s,float ao,float dach){float nl=dot(n,uSonne);float d=clamp(nl*.62+.38,0.,1.);float t=clamp(dot(v,-uSonne)*.5+.5,0.,1.);t*=t*t;
    return alb*(SONNE*s*(d*.30+t*.26*vec3(1.1,1.15,.55))*mix(.55,1.,ao)+umgebung(n,dach)*ao*1.05);}
  `;
  // Umgebungsverdeckung (Ecken und Ritzen werden dunkler): kommt aus der Tiefe des letzten Bildes
  const RAOV = 'uniform mat4 uVPao;out vec4 vPA;', RAO = `uniform sampler2D uAO;uniform float uAOan;uniform vec2 uAOsk;in vec4 vPA;float rao(){if(uAOan<.5)return 1.;vec2 u=vPA.xy/vPA.w*.5+.5,e=step(abs(u-.5),vec2(.498));return mix(1.,texture(uAO,u*uAOsk).r,e.x*e.y);}
  `;
  // Für Straße und Rasen: Die Verdeckung stammt aus einem früheren Bild. Neben einem Auto wird sie deshalb dort nachgeschlagen, wo der Punkt damals neben dem Auto lag.
  // Wo damals das Auto stand und jetzt nicht mehr, zählt sie gar nicht. Sonst zieht das Auto dunkle Abdrücke hinter sich her. uAOd = Weg des Autos seit jenem Bild (aus Sicht des Autos)
  const RAOB = `uniform mat4 uAOm[6];uniform vec3 uAOd[6];
  float amAuto(vec3 q){vec2 d=max(abs(q.xz)-vec2(.95,2.3),0.);return (1.-smoothstep(.95,1.4,length(d)))*step(abs(q.y),1.8);}
  void einAuto(mat4 I,vec3 d,int i,vec3 p,inout float o,inout float r){if(dot(d,d)>52.)return;vec3 q=(I*vec4(p,1.)).xyz;o*=aoEins(q);if(uAOan<.5)return;r=mix(r,1.,amAuto(q+uAOd[i]));float w=amAuto(q);
    if(w>0.){vec4 a=uAOm[i]*vec4(p,1.);vec2 u=a.xy/a.w*.5+.5,e=step(abs(u-.5),vec2(.498));r=mix(r,mix(1.,texture(uAO,u*uAOsk).r,e.x*e.y),w);}}
  float bodenAO(vec3 p){float o=1.,r=rao();if(uAutoDa>.5)einAuto(uAutoInv,p-uAutoP,0,p,o,r);for(int i=0;i<uGegN;i++)einAuto(uGeg[i],p-uGegP[i],i+1,p,o,r);return o*r;}
  `;
  // In der vierten Zahl jedes Bildpunkts steht, wie viel Licht er bekommt (0 = Schatten, 1 = Sonne): Autos 0 bis .3, der durchsichtige Geist .36, alles andere .6 bis 1. Daran erkennt "zeitF" Schatten, die sich bewegen.
  const S = R.shader = {};
  S.K = K; S.LICHT = LICHT;
  S.VOLLBILD = K + `out vec2 vUV;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUV=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const AUS = 'layout(location=0) out vec4 aus;\n';
  // --- Rausch-Textur (einmal beim Start, kachelbar) ---
  S.rauschF = K + AUS + `in vec2 vUV;
  float h1(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*13.7);}
  float n(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+1.,per)),f.x),f.y);}
  float fb(vec2 u,float per,int k,float o){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*n(u*per+float(i)*7.+o,per);a*=.5;per*=2.;}return s;}
  float zellen(vec2 u,float per){vec2 p=u*per,i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 z=g+vec2(h1(c+3.),h1(c+61.))-f;d=min(d,dot(z,z));}return sqrt(d);}
  void main(){aus=vec4(fb(vUV,64.,4,0.),n(vUV*128.,128.),fb(vUV,16.,6,31.),zellen(vUV,32.)*.6+zellen(vUV,80.)*.4);}`;
  // --- Wolken (einmal beim Start gerechnet, kachelbar): r = Dichte, g = Sonnenlicht darin, b = Schleierwolken, a = Feinheiten ---
  const WOLKE = `in vec2 vUV;uniform vec2 uWind;
  float h1(vec2 p){p=fract(p*vec2(.1031,.1130)+.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*13.7);}
  float n(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(mod(i,per)),h1(mod(i+vec2(1,0),per)),f.x),mix(h1(mod(i+vec2(0,1),per)),h1(mod(i+1.,per)),f.x),f.y);}
  float fb(vec2 u,float per,int k,float o){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*n(u*per+float(i)*5.+o,per);a*=.5;per*=2.;}return s;}
  float zl(vec2 u,float per){vec2 p=u*per,i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 z=g+vec2(h1(c+3.),h1(c+61.))-f;d=min(d,dot(z,z));}return 1.-sqrt(d);}
  float dichte(vec2 u){vec2 w=(vec2(fb(u,8.,4,3.),fb(u,8.,4,19.))-.5)*.10;float g=fb(u+w,5.,3,11.),b=zl(u+w,14.)*.5+zl(u+w*1.6,29.)*.27+zl(u+w*2.,61.)*.15+zl(u,127.)*.08;
    return clamp((g*1.06+(b-.5)*.62-.485)*3.1,0.,1.)*(.55+.45*smoothstep(.36,.60,fb(u,3.,2,47.)));}`;
  S.wolkeF = K + AUS + WOLKE + `void main(){float d=dichte(vUV),s=0.;for(int i=1;i<=7;i++)s+=dichte(vUV+uWind*float(i)*float(i)*.00115);
    vec2 q=vec2(vUV.x+vUV.y*0.,vUV.y);float ci=fb(vec2(q.x,q.y)+(fb(q,6.,3,71.)-.5)*.16,4.,2,5.)*fb(vec2(q.x*1.,q.y*5.),12.,5,83.)*2.4;aus=vec4(d,exp(-s*.42)*(.72+.28*(1.-d)),clamp(ci-.42,0.,1.),fb(vUV,32.,5,9.));}`;

  const BODEN = `
  uniform sampler2DArray uBF,uBN;
  struct Mt{vec3 f;vec2 n;float h;float ao;};
  Mt mt(int l,vec2 u){vec4 a=texture(uBF,vec3(u,float(l)),uBias),b=texture(uBN,vec3(u,float(l)),uBias);return Mt(a.rgb*a.rgb,b.xy*2.-1.,a.a,b.a);}
  Mt mg(int l,vec2 u,vec2 x,vec2 y){vec4 a=textureGrad(uBF,vec3(u,float(l)),x,y),b=textureGrad(uBN,vec3(u,float(l)),x,y);return Mt(a.rgb*a.rgb,b.xy*2.-1.,a.a,b.a);}
  vec3 fg(int l,vec2 u,vec2 x,vec2 y){vec3 a=textureGrad(uBF,vec3(u,float(l)),x,y).rgb;return a*a;}
  Mt mischH(Mt a,Mt b,float t){float w=clamp((t*2.2-1.1)+.5+(b.h-a.h)*.9,0.,1.);w=smoothstep(.25,.75,w);return Mt(mix(a.f,b.f,w),mix(a.n,b.n,w),mix(a.h,b.h,w),mix(a.ao,b.ao,w));}
  float box(float x,float lo,float hi,float w){return clamp((min(x+w,hi)-max(x-w,lo))/(2.*w),0.,1.);}
  float sqF(float x){return floor(x)*.5+max(fract(x)-.5,0.);}float sqw(float x,float w){w=max(w,1e-4);return clamp((sqF(x+w)-sqF(x-w))/(2.*w),0.,1.);}
  // gepflegter Rasen: Foto in zwei Größen gemischt (damit sich nichts sichtbar wiederholt), Mähstreifen, trockene Stellen
  Mt mw(int l,vec2 u,vec2 x,vec2 y,bool nah){vec4 a=textureGrad(uBF,vec3(u,float(l)),x,y),b=vec4(.5,.5,0.,.86);if(nah)b=textureGrad(uBN,vec3(u,float(l)),x,y);return Mt(a.rgb*a.rgb,b.xy*2.-1.,a.a,b.a);}
  Mt rasen(vec2 u,vec2 x,vec2 y,float streifen,bool nah){Mt a=mw(0,u*.47,x*.47,y*.47,nah);vec3 b=fg(0,u.yx*.139+.2,x.yx*.139,y.yx*.139);
    vec4 r1=texture(uRau,u*.00109+.047),r2=texture(uRau,u*.00547+.31);float n1=r1.r,n2=r2.g;a.f=mix(a.f,b,.42)*mix(.80,1.14,n1)*mix(.95,1.05,n2)*streifen;
    a.f=mix(a.f,vec3(.21,.185,.085)*(.5+a.h),smoothstep(.58,.80,r1.g*.62+r2.r*.38)*.34);a.f=mix(vec3(dot(a.f,vec3(.2,.7,.1))),a.f,.84);a.ao=mix(a.ao,1.,.25);return a;}
  vec3 bodenLicht(Mt m,vec3 p,vec3 nn,float s,vec4 L,float ao){float nl=max(dot(nn,uSonne),0.);float a=m.ao*ao;
    return m.f*(SONNE*s*nl*.318*mix(.7,1.,m.ao)*1.15+umgebung(nn,L.g)*a+scheinw(p,nn,.12)*mix(.6,1.,m.ao));}
  `;
  // --- Gelände: ein kleines Gitter wird in verschiedenen Größen über die Landschaft gelegt ---
  S.gelaendeV = K + RAOV + `layout(location=0) in vec3 aG;layout(location=1) in vec3 aI;uniform sampler2D uHoehe;uniform mat4 uVP;out vec3 vP;
  void main(){vec2 x=aI.xy+aG.xy*aI.z;ivec2 t=clamp(ivec2((x+1024.)/2.+.01),ivec2(0),ivec2(1023));float h=texelFetch(uHoehe,t,0).r-aG.z*(.6+aI.z*.6);vP=vec3(x.x,h,x.y);vPA=uVPao*vec4(vP,1.);gl_Position=uVP*vec4(vP,1.);}`;
  S.gelaendeF = K + LICHT + RAU + BODEN + RAO + RAOB + AUS + `in vec3 vP;uniform sampler2D uNorm;
  void main(){vec4 L=lk(vP);vec2 q=texture(uNorm,(vP.xz+1024.)/2048.+.5/1024.).rg*2.-1.;vec3 n=normalize(vec3(q.x,sqrt(max(1.-dot(q,q),.05)),q.y));vec2 u=vP.xz;float gb=exp2(uBias);vec2 ux=dFdx(u)*gb,uy=dFdy(u)*gb;
    bool nah=dot(ux,ux)+dot(uy,uy)<.0060;vec4 r1=texture(uRau,u*.00297),r2=texture(uRau,u*.00067+.14),r3=texture(uRau,u*.0145+.27);float n1=r1.r,n2=r2.r;Mt m;float r=smoothstep(.45,.95,L.b);
    if(r<.99){float g=smoothstep(.30,.62,n1*.8+L.b*.75+(n2-.45)*.5);vec3 b2=fg(2,u.yx*.137+.17,ux.yx*.137,uy.yx*.137);if(g<.02)m=mw(2,u*.385,ux*.385,uy*.385,nah);else if(g>.98)m=mw(3,u*.476+.3,ux*.476,uy*.476,nah);else{Mt a=mw(2,u*.385,ux*.385,uy*.385,nah),b=mw(3,u*.476+.3,ux*.476,uy*.476,nah);a.f=mix(a.f,b2,.35);m=mischH(a,b,g);}m.f*=.75+.6*n2;if(r>.01)m=mischH(m,rasen(u,ux,uy,1.,nah),r);}
    else m=rasen(u,ux,uy,1.,nah);
    m.f*=mix(.72,1.20,mix(r1.g,r3.r,.5))*mix(.88,1.12,r3.g);m.f=mix(m.f,vec3(.205,.165,.080)*(.55+m.h),smoothstep(.54,.72,mix(r2.g,r1.b,.3))*.50*r);float s=schatten(vP,n);vec3 nn=normalize(n+vec3(m.n.x,0.,m.n.y)*.9);m.f*=1.-uNass*.35;float ak=bodenAO(vP);aus=vec4(nebel(bodenLicht(m,vP,nn,s,L,ak),vP),.6+.24*s+.16*ak);}`;
  // --- Rennstrecke: Asphalt mit Gummispur, Randlinien, Kerbs mit Rillen, Startfeld, gemähter Rasen ---
  S.strasseV = K + RAOV + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aD;layout(location=3) in vec2 aE;uniform mat4 uVP;out vec3 vP,vN;out vec4 vD;out vec2 vE;void main(){vP=aP;vN=aN;vD=aD;vE=aE;vPA=uVPao*vec4(aP,1.);gl_Position=uVP*vec4(aP,1.);}`;
  S.strasseF = K + LICHT + RAU + BODEN + RAO + RAOB + AUS + `in vec3 vP,vN;in vec4 vD;in vec2 vE;uniform float uOhneEnv; // vD: seitlicher Abstand, Meter auf der Strecke, halbe Breite, Kerb; vE: Ideallinie (seitlich), wie stark dort Gummi liegt
  void main(){vec3 n=normalize(vN);vec4 L=lk(vP);vec2 u=vP.xz;float gb=exp2(uBias);vec2 ux=dFdx(u)*gb,uy=dFdy(u)*gb,ex=dFdx(vD.xy),ey=dFdy(vD.xy);vec3 px=dFdx(vP),py=dFdy(vP);
    float d=vD.x,a=abs(d),w=vD.z,ii=vD.y,kb=vD.w,ke=a-w;float fa=max(abs(ex.x)+abs(ey.x),.002),fi=max(abs(ex.y)+abs(ey.y),.002); // Alle Muster gefiltert, sonst flimmern sie in der Ferne
    bool nah=dot(ux,ux)+dot(uy,uy)<.0060;float n1=fbm(u*.11+4.),n3=vn(u*2.7);float gl=0.,ra=.62;Mt m;vec3 nn=n;float gras=smoothstep(.0,.22,ke-(kb>.3?1.25:0.)+(n3-.5)*.12);
    if(gras<.995){
      float s1=1./1.79,s2=1./4.58;m=mg(8,u*s1,ux*s1,uy*s1);vec3 f2=fg(8,u.yx*s2+.3,ux.yx*s2,uy.yx*s2);vec3 af=mix(m.f,f2,.4)*mix(.97,1.06,n1);af=mix(vec3(dot(af,vec3(.3,.45,.25))),af,.3)*vec3(.57,.582,.624);
      // Asphaltbahnen: drei Bahnen nebeneinander, dünne Nähte dazwischen, alle 90 m eine Quernaht
      float bahn=floor((d/w+1.)*1.5),quer=floor(ii/90.);af*=.955+.09*h1(vec2(bahn,quer)+2.3);float naht=max(box(abs(abs(d)-w/3.),-.02,.02,fa),box(fract(ii/90.)*90.,0.,.035,fi));af*=1.-.42*naht*(.6+.4*n3);
      // Gummi auf der Ideallinie: zwei dunkle, glattere Spuren
      float dl=abs(d-vE.x),gu=vE.y*(exp(-pow((dl-.80)/.42,2.))+.35*exp(-pow(dl/1.5,2.)))*(.75+.5*vn(vec2(d*3.,ii*.05)));gu=clamp(gu,0.,1.);af*=1.-.50*gu;ra-=.14*gu;
      af*=1.+.10*smoothstep(w-2.2,w-.5,a)*n1; // Staub am Rand
      m.f=af;m.n*=.62*(1.-.4*gu);m.h=.2;
      // Farbe auf dem Asphalt: leicht abgefahren, im Korn blättert sie ab
      float ab=.80+.30*n3,korn=mix(1.,smoothstep(-.35,.25,m.ao-.55+n1*.4),.35);
      float rl=box(a,w-.36,w-.06,fa);float farbe=rl*.95*korn;vec3 fc=vec3(.78,.78,.76)*ab;
      if(abs(ii-uStart)<40.){float d0=ii-uStart;
        float sl=box(d0,-1.,0.,fi)*box(a,-1.,w,fa);if(sl>0.){float ch=abs(sqw(d*2.,fa*2.)-sqw(d0*2.,fi*2.));m.f=mix(m.f,mix(vec3(.82),vec3(.028),ch)*(.86+.2*n3),sl*.96*korn);}float wl=box(d0,0.,.16,fi)*box(a,-1.,w,fa);farbe=max(farbe,wl*.92);
        for(int g=0;g<6;g++){float gz=uStart-4.-9.*floor(float(g)/2.);float gs=mod(float(g),2.)<.5?1.:-1.;float gx=d-gs*3.4;float bar=box(ii,gz-.11,gz+.11,fi)*box(gx,-1.25,1.25,fa);float sei=box(abs(gx),1.18,1.3,fa)*box(ii,gz-2.,gz,fi);farbe=max(farbe,max(bar,sei)*.94*box(a,-1.,w,fa)*korn);}}
      m.f=mix(m.f,fc,farbe);ra=mix(ra,.48,farbe);
      float kerbE=kb*box(ke,0.,1.24,fa);
      if(kerbE>0.){float rot=sqw(ii*.5,fi*.5);vec3 kf=mix(vec3(.78,.78,.76),vec3(.60,.030,.026),rot)*(.84+.26*n3);
        // Rillen quer zur Fahrtrichtung: Normale entlang der Strecke kippen, Täler dunkler; in der Ferne ausblenden
        float det=ex.y*ey.x-ey.y*ex.x;vec3 T=abs(det)>1e-9?normalize((px*ey.x-py*ex.x)/det):vec3(0,0,1);float rf=(1.-smoothstep(.10,.28,fi))*smoothstep(0.,.12,ke)*smoothstep(1.24,1.10,ke),zr=fract(ii*3.),kp=clamp(zr/.38,0.,1.)*2.-1.,gr=box(zr,.0,.38,fi*3.)*rf;
        nn=normalize(nn-T*kp*.95*gr*kerbE);kf*=1.-.46*gr*(1.-kp*kp);float ch=smoothstep(.76,.81,vn(u*17.)*.45+vn(u*47.)*.35+n1*.34);kf=mix(kf,vec3(.30,.295,.28)*(.7+.6*n3),ch*.75*(1.-smoothstep(.03,.12,fi)));
        float dr=smoothstep(.50,.85,fbm(vec2(ii*.6,ke*3.)));kf=mix(kf,vec3(.13,.12,.11),dr*.30);kf*=1.-.45*smoothstep(.45,.9,vn(vec2(ke*7.,ii*.22)))*smoothstep(1.,.2,ke); // Reifenspuren
        kf*=1.-.5*box(ke,1.16,1.26,fa);m.f=mix(m.f,kf,kerbE);m.ao=mix(m.ao,1.,kerbE);m.n*=1.-.75*kerbE;ra=mix(ra,.42,kerbE);}
      if(gras>.005){float str=mix(1.,mix(.88,1.10,sqw(ii/14.,fi/14.)),1.-smoothstep(10.,17.,a));m=mischH(m,rasen(u,ux,uy,str,nah),gras);}
    }else{float str=mix(1.,mix(.88,1.10,sqw(ii/14.,fi/14.)),1.-smoothstep(10.,17.,a));m=rasen(u,ux,uy,str,nah);}
    gl=1.-gras;nn=normalize(nn+vec3(m.n.x,0.,m.n.y)*.95);vec3 v=normalize(uAuge-vP);float s=schatten(vP,n);
    float nassF=0.;if(uNass>0.&&gl>.01){float pf=smoothstep(.50,.66,fbm(u*.23+2.)+.12*smoothstep(w-3.,w,a))*gl;nassF=uNass*gl*mix(.45,1.,pf);m.f*=mix(1.,.52,nassF);nn=normalize(mix(nn,n,nassF*mix(.6,.97,pf)));ra=mix(ra,mix(.30,.06,pf),nassF);}
    float ak=bodenAO(vP);vec3 c=bodenLicht(m,vP,nn,s,L,ak);float nl=max(dot(nn,uSonne),0.),nv=max(dot(nn,v),0.),fr=pow(1.-nv,5.);
    if(gl>.01){c+=SONNE*s*nl*ggx(nn,v,uSonne,ra)*.035*gl*(1.-.45*(1.-uNass));c+=umgebung(n,L.g)*fr*.12*gl;
      if(nassF>.02){vec3 r=reflect(-v,nn);r.y=abs(r.y);vec3 e=uOhneEnv>.5?himmel(r):textureLod(uEnv,r,ra*5.).rgb;c=mix(c,e,(.03+.97*fr)*nassF*.85);}}
    aus=vec4(nebel(c,vP),.6+.24*s+.16*ak);}`;
  // Reifenspuren
  S.spurV = K + `layout(location=0) in vec3 aP;layout(location=1) in vec2 aA;uniform mat4 uVP;out vec3 vP;out vec2 vA;void main(){vP=aP;vA=aA;gl_Position=uVP*vec4(aP,1.);gl_Position.z-=.0006*gl_Position.w;}`;
  S.spurF = K + LICHT + RAU + AUS + `in vec3 vP;in vec2 vA;void main(){float g=step(.95,vA.y),st=vA.y-g;float r=smoothstep(1.,.55,abs(vA.x));float a=st*r*mix(.82+.18*vn(vP.xz*vec2(40.,9.)),.55+.75*vn(vP.xz*16.),g);if(a<.004)discard;vec4 L=lk(vP);float s=schatten(vP,vec3(0,1,0));vec3 f=mix(vec3(.016,.016,.018),vec3(.115,.088,.062),g); /* Asphalt: schwarzer Gummiabrieb; Gras/Erde: braun (Stärke +1) */aus=vec4(nebel(f*(SONNE*s*.15+umgebung(vec3(0,1,0),L.g)*autoAO(vP)+scheinw(vP,vec3(0,1,0),.12)),vP),clamp(a,0.,mix(.5,.75,g)));}`;

  // --- Bäume ---
  const WIND = `vec3 wind(vec3 p,float k,float f){float t=uZeit;return vec3(sin(t*1.1+p.x*.13+f*6.)+.5*sin(t*2.7+p.z*.4+p.y*.6),.25*sin(t*3.1+p.x*.9+p.y),cos(t*.9+p.z*.15+f*4.)+.5*cos(t*2.3+p.x*.5+p.y*.5))*k;}`;
  // Blattkanten: hart ausgeschnitten; die Kantenglättung übernimmt das Zusammensetzen über mehrere Bilder. Weiter weg etwas großzügiger, sonst werden die Kronen dünn
  const BLATT = `uniform sampler2DArray uBl;float deck(float a,vec2 px){float l=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));return a*(1.+l*.24);}`;
  // Wie viel Sonne kommt durch die eigene Krone an diese Stelle? rel = Ort relativ zum Stammfuß (ohne Größe), kr = Höhe, Radius, Kronenbeginn, Form (0 Kegel, 1 Kugel).
  // sonnig() schiebt den Punkt zur Sonne vor die eigene Schattentafel, sonst läge immer genau die halbe Krone im Schatten
  const KRONE = `float durch(vec3 rel,vec4 kr){float t=clamp((rel.y-kr.z)/(kr.x-kr.z),0.,1.),R=kr.w<.5?kr.y*(pow(1.-t,.8)*.93+.07):kr.y*sqrt(max(1.-(2.*t-1.)*(2.*t-1.),.08));vec2 l=normalize(uSonne.xz),p=rel.xz/R;p/=max(1.,length(p));float a=dot(p,l),q=dot(p,p);return exp(-(sqrt(max(a*a+1.-q,0.))-a)*1.05);}
  vec3 sonnig(vec3 p,vec3 fuss){float h=length(uSonne.xz);return p+uSonne*max(0.,(1.1-dot(p.xz-fuss.xz,uSonne.xz/h))/h);}`;
  S.baumV = K + LICHT + WIND + KRONE + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aI;layout(location=4) in vec4 iA;layout(location=5) in vec2 iB;
  uniform mat4 uVP;uniform float uD0,uBake;uniform vec4 uKr;out vec3 vP,vN,vU;out vec4 vI,vNb;out float vF,vD,vS;
  void main(){float c=cos(iB.x),s=sin(iB.x);mat3 m=mat3(c,0,-s,0,1,0,s,0,c);vec3 q=m*aP,p=q*iA.w;vN=m*aN;vP=iA.xyz+p;vec3 p0=vP;vP+=wind(vP,aI.z*aI.z*.055*iA.w,iB.y);vU=vec3(aU,aI.x);vI=aI;vD=iB.y;vF=smoothstep(uD0-7.,uD0-1.,distance(iA.xz,uAuge.xz));
    vS=uBake>.5?1.:schatten(sonnig(p0,iA.xyz),vec3(0.,1.,0.))*mix(1.,durch(q,uKr),aI.w>.5?1.:.6);vNb=uBake>.5?vec4(1.):nebelT(vP);gl_Position=uVP*vec4(vP,1.);
    // Wechsel zum Bild in der Ferne: erst ist das Bild ganz da, dann verschwindet ein Zweig nach dem anderen
    if(uBake<.5&&vF>(aI.w>.5?.44+fract(aI.x)*1.35:.985))gl_Position=vec4(2.,2.,2.,1.);}`;
  S.baumF = K + LICHT + RAU + BLATT + AUS + `uniform sampler2DArray uBF,uBN,uBlN;in vec3 vP,vN,vU;in vec4 vI,vNb;in float vF,vD,vS;uniform float uBake;layout(location=1) out vec4 aus1;
  void main(){vec3 n=normalize(vN),v=uBake>.5?vec3(0.,0.,1.):normalize(uAuge-vP);vec3 f;float ao=vI.y;
    if(vI.w>.5){vec4 t=texture(uBl,vU,uBias);if(deck(t.a,vU.xy*1024.)<.5)discard;vec3 b=texture(uBlN,vU,uBias).rgb;f=pow(t.rgb,vec3(2.2));f=mix(vec3(dot(f,vec3(.2,.7,.1))),f,.74)*(.78+.50*vD)*mix(vec3(.94,.98,1.12),vec3(1.14,1.02,.80),vD);
      // Normale aus dem Bild (jede Nadel, jedes Blatt) mit der runden Form der Krone mischen
      vec3 p1=dFdx(vP),p2=dFdy(vP);vec2 u1=dFdx(vU.xy),u2=dFdy(vU.xy);float d=sign(u1.x*u2.y-u1.y*u2.x);vec3 T=normalize((p1*u2.y-p2*u1.y)*d+1e-7),B=normalize((p2*u1.x-p1*u2.x)*d+1e-7),G=normalize(cross(p1,p2));if(dot(G,v)<0.)G=-G;vec2 q=b.xy*2.-1.;
      vec3 nt=T*q.x-B*q.y+G*sqrt(max(1.-dot(q,q),.04));if(uBake<.5&&dot(n,v)<-.2)n=normalize(n+v*.6);n=normalize(n+nt*.75);ao*=.30+.70*b.b;}
    else{vec3 t=texture(uBF,vU,uBias).rgb;vec4 b=texture(uBN,vU,uBias);f=t*t;vec3 q=normalize(vec3(-n.z,0.,n.x));n=normalize(n+q*(b.x*2.-1.)*.9+vec3(0,1,0)*(b.y*2.-1.)*.5);ao*=b.a;}
    if(uBake>.5){if(vI.w>.5)f/=(.78+.50*vD)*mix(vec3(.94,.98,1.12),vec3(1.14,1.02,.80),vD);aus=vec4(sqrt(f),1.);aus1=vec4(n*.5+.5,ao);return;}
    vec4 L=lk(vP);vec3 c=vI.w>.5?laub(f,n,v,vS,ao,L.g*.7):f*(SONNE*vS*max(dot(n,uSonne),0.)*.318+umgebung(n,L.g)*ao);
    c+=f*scheinw(vP,n,vI.w>.5?.6:.15)*ao;aus=vec4(mix(vNb.rgb,c,vNb.a),1.);aus1=vec4(0);}`;
  // Bäume in der Ferne: vorher fotografierte Bilder (Impostor)
  S.fernV = K + LICHT + KRONE + `layout(location=0) in vec2 aQ;layout(location=1) in vec4 iA;layout(location=2) in vec3 iB;uniform mat4 uVP;uniform float uD0;uniform vec3 uBlick;uniform vec2 uGr[5];out vec3 vP,vU,vR,vZ,vL;out vec4 vNb;out float vF,vD,vS;out float vA;
  void main(){int art=int(iB.x+.5);vA=float(art);vec2 g=uGr[art]*iA.w;vec3 z=length(uBlick)>.5?uBlick:uAuge-iA.xyz;z.y=0.;float d=length(z);z/=max(d,.01);vec3 r=vec3(z.z,0.,-z.x);float k=fract(iB.z*7.)>.5?1.:-1.;
    vP=iA.xyz+r*aQ.x*g.y+vec3(0,1,0)*aQ.y*g.x;vU=vec3(aQ.x*k*.5+.5,aQ.y,float(art*2)+step(.5,fract(iB.z*13.)));vL=vec3(aQ.x*uGr[art].y,aQ.y*uGr[art].x,0.);vR=r*k;vZ=z;vD=iB.z;float e=distance(iA.xz,uAuge.xz);vF=length(uBlick)>.5?1.:smoothstep(uD0-7.,uD0-1.,e);vS=schatten(sonnig(iA.xyz+vec3(0.,aQ.y*g.x,0.),iA.xyz),vec3(0.,1.,0.));vNb=nebelT(vP);gl_Position=vF<=0.?vec4(2,2,2,1):uVP*vec4(vP,1.);}`;
  // für die Schattenkarte ohne Schattenabfrage (sonst läse sie aus dem Bild, in das sie gerade zeichnet)
  S.fernSV = S.fernV.replace('vS=schatten(sonnig(iA.xyz+vec3(0.,aQ.y*g.x,0.),iA.xyz),vec3(0.,1.,0.));vNb=nebelT(vP);', 'vS=1.;vNb=vec4(0.);');
  S.fernF = K + LICHT + BLATT + KRONE + AUS + `in vec3 vP,vU,vR,vZ,vL;in vec4 vNb;in float vF,vD,vS;in float vA;uniform sampler2DArray uFF,uFN;uniform vec4 uKrA[5];
  void main(){vec4 t=texture(uFF,vU,uBias);if(deck(t.a,vU.xy*vec2(textureSize(uFF,0).xy))<mix(1.35,.5,min(vF*2.5,1.)))discard;vec4 b=texture(uFN,vU,uBias);vec3 q=b.xyz*2.-1.;vec3 n=normalize(vR*q.x+vec3(0,1,0)*q.y+vZ*q.z);vec3 v=normalize(uAuge-vP);
    vec3 f=t.rgb*t.rgb*(.78+.50*vD)*mix(vec3(.94,.98,1.12),vec3(1.14,1.02,.80),vD);vec4 L=lk(vP);vec4 kr=uKrA[int(vA+.5)];vec3 rn=normalize(vZ),re=vec3(rn.z,0.,-rn.x);float tt=clamp((vL.y-kr.z)/(kr.x-kr.z),0.,1.),Ra=kr.w<.5?kr.y*(pow(1.-tt,.8)*.93+.07):kr.y*sqrt(max(1.-(2.*tt-1.)*(2.*tt-1.),.08));
    vec3 rel=re*vL.x+vec3(0.,vL.y,0.)+rn*sqrt(max(Ra*Ra-vL.x*vL.x,0.))*.75;float s=vS*durch(rel,kr);vec3 c=laub(f,n,v,s,b.a,L.g*.75*(1.-vU.y*.6));c+=f*scheinw(vP,n,.6)*b.a;aus=vec4(mix(vNb.rgb,c,vNb.a),1.);}`;
  S.fernSF = K + `in vec3 vU;uniform sampler2DArray uFF;void main(){if(texture(uFF,vU).a<.4)discard;}`;
  // --- Gras: einzelne Halme als schmale Dreiecke. Ein Büschel (iA, iB) hat bis zu 160 Halme; mit der Entfernung werden es weniger, dafür breitere ---
  // aQ = Ort im Büschel (Einheitskreis), Seite, Höhe; aB = Drehung, Länge, Neigung, Nummer (0..1: große Nummern verschwinden zuerst)
  S.grasV = K + LICHT + RAU.replace('texture(uRau,p*.0078125)', 'textureLod(uRau,p*.0078125,1.)').replace('texture(uRau,p*.015625)', 'textureLod(uRau,p*.015625,1.)') + `layout(location=0) in vec4 aQ;layout(location=1) in vec4 iA;layout(location=2) in vec4 iB;layout(location=3) in vec4 aB;uniform mat4 uVP;uniform float uWeit,uPixel;out vec4 vF;
  void main(){float e=distance(iA.xyz,uAuge),max_=uWeit*pow(1.-aB.w,2.2),da=smoothstep(max_,max_*.78,e);if(da<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float wild=step(.19,iA.w),co=cos(iB.y),si=sin(iB.y);vec2 o=mat2(co,si,-si,co)*aQ.xy*mix(.56,.50,wild);vec3 p=vec3(iA.x+o.x,iA.y,iA.z+o.y);float w=aB.x+iB.y,h=mix(.052+iA.w*.22,iA.w*1.05,wild)*aB.y*da,y=aQ.w;vec2 d=vec2(cos(w),sin(w)),q=vec2(-d.y,d.x);
    float br=mix(.0042,.0055,wild)*(1.+.7*smoothstep(3.,30.,e));br=max(br,e*uPixel*.62);
    float t=uZeit,wi=(sin(t*1.7+p.x*.5+p.z*.31)+.6*sin(t*3.9+p.x*1.7-p.z*1.1+aB.x*3.))*mix(.10,.16,wild);vec2 nei=q*(aB.z+wi*.35)*y*y;
    if(uAutoDa>.5){vec3 k=(uAutoInv*vec4(p,1.)).xyz;if(abs(k.x)<1.05&&abs(k.z)<2.3)h*=.25;}
    vec3 P=p+vec3(nei.x*h,y*h*(1.-.18*dot(nei,nei)),nei.y*h);P.xz+=d*aQ.z*br*(1.-y*.85);
    // Farbe wie der Rasen darunter, unten dunkel, Spitzen heller und etwas durchscheinend
    float n1=fbm(p.xz*.07+3.),n2=vn(p.xz*.9),tr=smoothstep(.60,.80,fbm(p.xz*.035+9.))*.45+.10*step(.86,fract(aB.x*7.7));vec3 f=mix(vec3(.064,.126,.032),vec3(.113,.174,.054),aB.y*.8*y)*mix(.80,1.14,n1)*mix(.92,1.08,n2)*mix(.88,1.10,iB.x);f=mix(f,vec3(.23,.20,.085),tr);f=mix(f,mix(vec3(.075,.105,.030),vec3(.20,.20,.075),y*iB.z),wild*.65);
    vec3 n=normalize(vec3(q.x*.55,1.,q.y*.55)),v=normalize(uAuge-P);vec4 L=lk(p);float s=schatten(p+vec3(0.,.06,0.),vec3(0.,1.,0.)),ao=mix(.42,1.,y)*autoAO(p);vec3 c=laub(f,n,v,s,ao,L.g);c+=f*scheinw(P,n,.7)*ao;vF=vec4(nebel(c,P),.76+.24*s);gl_Position=uVP*vec4(P,1.);}`;
  S.grasF = K + AUS + 'in vec4 vF;void main(){aus=vF;}';

  // --- Licht für alles, was kein Boden und keine Pflanze ist ---
  const GLANZ = `
  float gS=1.; // Schattenwert des Punkts (für zeitF)
  vec3 beleuchte(vec3 p,vec3 n,vec3 v,vec3 f,float ra,float me,float sp,float kl,float ao,float bo,float schw,float ohneEnv){vec4 L=lk(p);float s=schatten(p,n);gS=s;float nl=max(dot(n,uSonne),0.);vec3 f0=mix(vec3(sp),f,me);float nv=max(dot(n,v),0.);
    vec3 c=f*(1.-me)*(SONNE*s*nl*.318+umgebung(n,L.g)*ao*bo);vec3 r=reflect(-v,n);float fn=pow(1.-nv,5.);vec3 fr=f0+(max(vec3(1.-ra),f0)-f0)*fn;vec3 e=ohneEnv>.5?himmel(r):textureLod(uEnv,r,ra*6.).rgb;
    if(uNacht>.5)c+=f*(1.-me)*scheinw(p,n,.1)*ao*schw;
    c+=e*fr*ao*bo*(1.-ra*.45)+SONNE*s*nl*ggx(n,v,uSonne,max(ra,.12))*f0*.9;
    if(kl>0.&&ohneEnv<.5){float fk=(.04+.96*fn)*kl;vec3 ek=textureLod(uEnv,r,.4).rgb;c=c*(1.-fk)+ek*fk*bo+SONNE*s*nl*ggx(n,v,uSonne,.09)*.035*kl;}
    return c;}
  `;
  // --- Autos --- Ort kommt als ganze Zahl (Maßstab uPS.x, Höhe uPS.y), w = Material
  S.autoV = K + RAOV + `layout(location=0) in vec4 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aF;uniform mat4 uVP,uM,uMalt;uniform vec2 uPS;out vec3 vP,vN,vL;out vec2 vU;out vec3 vC;out float vMf;
  void main(){vec3 a=aP.xyz*uPS.x;a.y+=uPS.y;vL=a;vP=(uM*vec4(a,1.)).xyz;vN=mat3(uM)*aN;vU=aU;vC=aF.rgb;vMf=aP.w;vPA=uVPao*(uMalt*vec4(vP,1.));gl_Position=uVP*vec4(vP,1.);}`;
  S.autoSV = K + `layout(location=0) in vec4 aP;uniform mat4 uVP,uM;uniform vec2 uPS;void main(){gl_Position=uVP*(uM*vec4(aP.x*uPS.x,aP.y*uPS.x+uPS.y,aP.z*uPS.x,1.));}`;
  S.leerF = K + 'void main(){}';
  const autoF = loch => K + (loch ? '#define LOCH\n' : '') + LICHT + RAU + RAO + GLANZ + AUS + `in vec3 vP,vN,vL;in vec2 vU;in vec3 vC;in float vMf;
  #define vM int(vMf+.5)
  uniform sampler2D uLiv,uAtlas,uNAtlas;uniform float uLivHue,uVoll,uGegner;uniform vec4 uKachel[32];uniform int uLivK;uniform vec4 uLivFarbe;uniform int uLackK;uniform float uSchmutz,uBremse,uIstAuto,uOhneEnv,uGeist;uniform vec3 uLack,uFelge;uniform mat4 uM;
  vec3 umf(vec3 t){if(uLivFarbe.a<.5)return t;float L=dot(t,vec3(.2126,.7152,.0722)),mx=max(t.r,max(t.g,t.b)),mn=min(t.r,min(t.g,t.b)),sa=(mx-mn)/max(mx,1e-4);float m=max(smoothstep(.18,.4,sa)*smoothstep(.004,.02,mx),smoothstep(.12,.35,L));return mix(t,uLivFarbe.rgb*clamp(pow(L,.85)*1.55,.25,1.15),m);}
  vec4 atl(int k,vec2 uv,vec2 x,vec2 y){vec4 K=uKachel[k];return textureGrad(uAtlas,K.xy+fract(uv)*K.z,x*K.z,y*K.z);}
  vec3 atlN(int k,vec2 uv,vec2 x,vec2 y){vec4 K=uKachel[k];return textureGrad(uNAtlas,K.xy+fract(uv)*K.z,x*K.z,y*K.z).rgb;}
  void main(){vec3 n=normalize(vN),v=normalize(uAuge-vP);if(!gl_FrontFacing)n=-n;float gb=exp2(uBias);vec2 u1=dFdx(vU),u2=dFdy(vU),gx=u1*gb,gy=u2*gb;vec3 d1=dFdx(vP),d2=dFdy(vP);
    vec3 f=vC;float ra=.85,me=0.,sp=.04,kl=0.,ao=1.,gl=0.;vec3 leucht=vec3(0);
    if(vM==24||vM==26||vM==27||vM==28){int k=int(vC.r*32.);vec3 t=atl(k,vU,gx,gy).rgb,nt=atlN(k,vU,gx,gy);
      #ifdef LOCH
      if(nt.b<.5||distance(t,vec3(1.,0.,1.))<.45)discard;
      #endif
      f=pow(t,vec3(2.2));if(k==uLackK)f=umf(f);
      if(uVoll>.5){vec2 q=nt.xy*2.-1.;q.y=-q.y;if(abs(q.x)+abs(q.y)>.02){vec3 a=cross(d2,n),b=cross(n,d1);vec3 T=a*u1.x+b*u2.x,B=a*u1.y+b*u2.y;float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));n=normalize(mat3(T*s,B*s,n)*vec3(q,sqrt(max(1.-dot(q,q),.05))));}}
      if(vM==27){float rot=step(vL.z,0.)*smoothstep(.12,.35,t.r-max(t.g,t.b));leucht=vec3(2.2,.06,.045)*rot*(.10+uBremse*2.4);}if(vM==28)leucht=f*1.4;ra=clamp(vC.g,.06,1.);me=vC.b;sp=.04;kl=ra<.35?1.-ra*2.:0.;ao=.85;}
    else if(vM==23){vec3 t=pow(uVoll>.5&&uLivK>=0?atl(uLivK,vU,gx,gy).rgb:textureGrad(uLiv,vU,gx,gy).rgb,vec3(2.2));if(uLivHue!=0.){mat3 a=mat3(.299,.596,.211,.587,-.274,-.523,.114,-.322,.312),b=mat3(1.,1.,1.,.956,-.272,-1.106,.621,-.647,1.703);vec3 y=a*t;float c=cos(uLivHue),s=sin(uLivHue);y.yz=mat2(c,s,-s,c)*y.yz;t=max(b*y,0.);}
      t=umf(t);f=t*.85;ra=.26;kl=1.;sp=.04;ao=smoothstep(.10,.46,vL.y+.5)*.5+.5;}
    else if(vM==29){float q=1.-max(dot(normalize(mat3(uM)*(vC*2.-1.)),v),0.); // Schillerlack: gerade von vorn nachtblau, zu den Rändern hin türkis. In der Farbe steckt die Normale der ganzen Fläche, damit Fugen nicht bunt flimmern
      f=mix(mix(vec3(.0004,.0254,.0738),vec3(.0008,.2976,.6121),smoothstep(.10,.50,q)),vec3(.0316,.8751,.6389),smoothstep(.45,.90,q));ra=.28;me=.55;kl=1.;sp=.04;ao=smoothstep(.10,.46,vL.y+.5)*.5+.5;}
    else if(vM==30){f=vC;ra=.3;leucht=vC*(.75+1.5*uNacht);} // Leuchtlinien, nachts heller
    else if(vM==15||vM==1||vM==4){f=vC*uLack;ra=.30;kl=1.;sp=.04;ao=smoothstep(.10,.46,vL.y+.5)*.55+.45;}
    else if(vM==2){f=vec3(.032,.031,.030);ra=.88;}
    else if(vM==3){ra=.38;me=.85;}else if(vM==5){ra=.08;me=1.;}
    else if(vM==16){f=vC;ra=.90;sp=0.;ao=.85;}
    else if(vM==17){f=vec3(.006,.007,.008);ra=.05;sp=.05;kl=.55;gl=1.;ao=.9;} // Scheiben der Gegner: schwarz, nur eine leichte Spiegelung
    else if(vM==18){f=vC;ra=.12;sp=.05;kl=1.;ao=.9;float yq=vL.y+.5,E=0.;
      if(vC.g<.4)E=vL.z>0.?1.6:.5;else if(vC.b<.5)E=yq>1.3?11.*uBalken:8.;else if(vL.z>1.5)E=14.;
      leucht=vC*(.16+E*uNacht);}
    else if(vM==19){f=vC;ra=.12;sp=.05;kl=1.;leucht=vec3(2.2,.06,.045)*(.16+uBremse*2.4);ao=.9;}
    else if(vM==22){f=vC;ra=.75;sp=.03;ao=.8;}
    else if(vM==12){ra=1.;sp=0.;ao=.25;}else if(vM==13){f=uFelge*(dot(vC,vec3(.3333))/.8);ra=.30;kl=.6;ao=.8;}else if(vM==14){ra=.50;}
    if(vM!=2&&vM!=12&&uSchmutz>0.){ // Staub und Schmutz sammeln sich unten und hinter den Rädern
      vec3 q=vL;float y=uIstAuto>1.5?.35:q.y+.5;float z=uIstAuto>1.5?0.:max(smoothstep(.75,.0,abs(q.z-.62)),smoothstep(.65,0.,abs(q.z+1.85)));float b=vn(q.zy*vec2(7.,9.)+q.x*3.)*.6+vn(q.zy*31.+q.x*9.)*.4;
      float d=clamp((uSchmutz*1.15+.10)*(smoothstep(1.05,.22,y)*.95+z*.45*smoothstep(.95,.4,y)+.10)*1.5-b*.55+.05*uSchmutz,0.,1.)*(gl>.5?.45:.95);if(q.z<-1.9&&uIstAuto<1.5)d=max(d,uSchmutz*(.75-b*.4));
      f=mix(f,vec3(.205,.160,.115)*(.8+.4*b),d);ra=mix(ra,.95,d);kl*=1.-d;me*=1.-d;}
    float bo=mix(.35,1.,smoothstep(-.9,.5,n.y+smoothstep(.1,.7,vL.y+.5)*.9));ao*=rao();
    vec3 c=beleuchte(vP,n,v,f,ra,me,sp,kl,ao,bo,.5,uOhneEnv);
    if(uGeist>.5){float l=dot(c,vec3(.3,.6,.1));vec3 g=mix(c,vec3(.3,.62,1.)*(.35+l*2.5),.65);float al=.36;aus=vec4(nebel(g,vP)*al,al);return;}
    aus=vec4(nebel(c+leucht,vP),.3*gS);}`;
  S.autoF = autoF(false); S.autoLF = autoF(true);
  // Scheiben des eigenen Autos: durchsichtig, spiegeln die Umgebung
  S.glasF = K + LICHT + AUS + `in vec3 vP,vN,vL;in vec2 vU;in vec3 vC;in vec4 vPA;in float vMf;
  #define vM int(vMf+.5)
  uniform float uOhneEnv;
  void main(){vec3 n=normalize(vN),v=normalize(uAuge-vP);if(!gl_FrontFacing)n=-n;float bo=mix(.35,1.,smoothstep(-.9,.5,n.y+smoothstep(.1,.7,vL.y+.5)*.9));float s=schatten(vP,n);float nl=max(dot(n,uSonne),0.),nv=max(dot(n,v),0.);vec3 r=reflect(-v,n);
    float fk=.05+.95*pow(1.-nv,5.);float al=clamp(.14+fk*.7,0.,.9);vec3 ek=uOhneEnv>.5?himmel(r):textureLod(uEnv,r,.3).rgb;vec3 g=vec3(.004,.005,.006)*al+ek*fk*bo+SONNE*s*nl*ggx(n,v,uSonne,.06)*.05;aus=vec4(g,al);}`;

  // --- Bauten am Streckenrand: Leitplanken, Mauer, Tribünen, Schilder ... (feste Orte in der Welt) ---
  S.dekoV = K + RAOV + `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aF;uniform mat4 uVP,uM;out vec3 vP,vN;out vec2 vU;out vec4 vC;out float vMf;
  void main(){vP=(uM*vec4(aP,1.)).xyz;vN=mat3(uM)*aN.xyz;vU=aU;vC=vec4(aF.rgb,aN.w);vMf=floor(aF.w*255.+.5);vPA=uVPao*vec4(vP,1.);gl_Position=uVP*vec4(vP,1.);}`;
  S.dekoSV = K + `layout(location=0) in vec3 aP;uniform mat4 uVP,uM;void main(){gl_Position=uVP*(uM*vec4(aP,1.));}`;
  S.dekoF = K + LICHT + RAU + BODEN + RAO + GLANZ + AUS + `in vec3 vP,vN;in vec2 vU;in vec4 vC;in float vMf;
  #define vM int(vMf+.5)
  uniform sampler2D uSchild;uniform float uAmpel,uIchV,uIchI,uLinN,uOhneEnv,uFlut;
  void main(){vec3 n=normalize(vN),v=normalize(uAuge-vP);if(dot(n,v)<-.12)n=-n;vec3 f=vC.rgb;float ra=.85,me=0.,sp=.04,kl=0.,ao=vC.a,sw=1.;vec3 leucht=vec3(0);
    if(vM==33||vM==0){vec3 a=abs(n);vec2 u=a.y>max(a.x,a.z)?vP.xz:a.x>a.z?vP.zy:vP.xy;Mt m=mt(1,u*.42);float g=vM==33?1.:.45; // Beton (33) und gestrichene Flächen (0): Foto-Oberfläche, Wasserläufer, Schmutz unten
      f*=mix(vec3(1.),m.f*4.4,g)*(.90+.2*fbm(u*vec2(.9,.35)));if(a.y<.6)f*=1.-.22*g*smoothstep(.55,.8,vn(vec2(u.x*3.1,u.y*.35)));ao*=mix(1.,m.ao,g);vec3 t=a.y>max(a.x,a.z)?vec3(1,0,0):a.x>a.z?vec3(0,0,1):vec3(1,0,0),b=cross(n,t);n=normalize(n+(t*m.n.x+b*m.n.y)*.45*g);ra=.82;}
    else if(vM==34){float z=vn(vP.xz*vec2(5.,5.)+vP.y*7.),r=fbm(vP.xz*1.3+vP.y);f*=.80+.35*z;f=mix(f,vec3(.30,.20,.12),smoothstep(.62,.80,r)*.35);ra=.42+.18*z;me=.75;} // verzinkter Stahl
    else if(vM==3){ra=.38;me=.85;}else if(vM==5){ra=.08;me=1.;}
    else if(vM==9){f=pow(texture(uSchild,vU,uBias).rgb,vec3(2.2))*.82;ra=.55;sw=3.5;}
    else if(vM==11){float x=vU.x+vU.y*.25;f=mix(vec3(.80),vec3(.62,.03,.03),sqw(x,max(fwidth(x),1e-3)));ra=.5;sw=3.5;}
    else if(vM==12){ra=1.;sp=0.;ao*=.25;}
    else if(vM==14){ra=.42;f*=.92+.16*vn(vP.xz*3.+vP.y*3.);} // Kunststoff
    else if(vM==35){float w=fwidth(vU.x)*1.2;float x=fract(vU.x)-.5,fd=1.-smoothstep(.2,.7,w);float fl=smoothstep(.16,.22,abs(x))-smoothstep(.36,.42,abs(x));vec3 t=normalize(cross(n,vec3(0,1,0))+1e-4);n=normalize(n+vec3(0)+t*sign(x)*fl*.8*fd);f*=(1.-.18*fd*smoothstep(.30,.42,abs(x)))*(.93+.12*fbm(vP.xz*.5));ra=.45;me=.35;} // Trapezblech
    else if(vM==36){float inn=.5+.5*vn(floor(vU*vec2(1.,1.))*7.3);f=vec3(.012,.014,.017);leucht=vec3(.55,.44,.30)*inn*inn*.10*(1.+3.*uNacht)*smoothstep(0.,.25,fract(vU.y))*smoothstep(1.,.55,fract(vU.y));ra=.06;sp=.05;kl=1.;} // Glasfront mit etwas Licht dahinter
    else if(vM==37){ // Leitplanke: verzinktes Blech, alle 4 m ein Stoß mit Schrauben, etwas Rost, unten Spritzwasser. vU = (Meter, Reihe + Höhe im Profil)
      float h=fract(vU.y),x=vU.x,z=vn(vec2(x*2.3,h*7.+vU.y)),r=fbm(vec2(x*.55,h*2.2+floor(vU.y)*5.));f*=.80+.32*z;f*=1.-.22*smoothstep(.35,.0,h)*step(vU.y,1.);f=mix(f,vec3(.27,.17,.09),smoothstep(.60,.80,r)*.45);f*=.66;ra=.50+.20*z;me=.55;
      float st=(fract(x*.25+.5)-.5)*4.,w=fwidth(x);float nah=1.-smoothstep(.02,.09,w);if(nah>0.){float ue=smoothstep(.16+w,.16,abs(st));f*=mix(1.,.93,ue*nah);f*=1.-.55*nah*smoothstep(w*1.2+.004,0.,abs(st-.16));vec2 q=vec2(abs(abs(st)-.085)-.040,(abs(h-.5)-.26)*.36);float d=length(q),b=smoothstep(.016+w*.5,.012,d);f=mix(f,vec3(.36),b*nah*.8);f*=1.-.5*nah*smoothstep(.026+w,.016,d)*(1.-b);f=mix(f,vec3(.24,.13,.06),nah*.55*smoothstep(.05,.0,abs(q.x))*smoothstep(.55,.0,h)*r);}}
    else if(vM==38){ // Reifen: Lauffläche mit Rillen und Blöcken, auf Wunsch gestrichen (Farbe blättert ab). vU = (Umfang m, Höhe m; -1 = Oberseite)
      vec3 g=vec3(.024);float y=vU.y/.246,yy=fract(y),n1=vn(vP.xz*vec2(9.,8.)+vP.y*vec2(7.,-6.)),n2=fbm(vP.zx*vec2(2.1,2.4)+vP.y*2.7);float la=vU.y<0.?0.:smoothstep(.20,.27,yy)*smoothstep(.80,.73,yy);float fw=max(fwidth(vU.x*15.),fwidth(yy*5.)),det=la*(1.-smoothstep(.25,.7,fw));
      float ri=smoothstep(.13,.07,abs(fract(yy*5.)-.5)),qu=smoothstep(.12,.06,abs(fract(vU.x*15.+floor(yy*5.)*.5)-.5));float ti=max(ri,qu)*det;bool lack=vC.r>.1;f=lack?mix(vC.rgb*(.78+.3*n2),g,smoothstep(.66,.80,n1*.6+n2*.55)):g*(.8+.5*n1);f=mix(f,vec3(.12,.105,.085),(lack?.30:.22)*smoothstep(.42,.75,n2)*(1.-la*.4));f*=1.-.75*ti;ra=.80;}
    else if(vM==20){Mt m=mt(8,vP.xz*.56);f=m.f*vec3(.62)*vC.rgb;ao*=m.ao;n=normalize(n+vec3(m.n.x,0.,m.n.y)*.5);ra=.80;}
    else if(vM==21){float an=step(vC.r*5.+.5,uAmpel);f=mix(vec3(.04,.01,.01),vec3(.9,.05,.03),an);ra=.15;kl=1.;leucht=vec3(9.,.25,.12)*an+vec3(.04,.002,.002);}
    else if(vM==18){leucht=f*(.35+7.*uNacht);ra=.3;} // Strahler
    else if(vM==32){float dv=mod(vU.x-uIchI+uLinN,uLinN);if(dv<6.||dv>170.)discard;float x=clamp((uIchV-vC.r*100.)/6.,0.,1.);vec3 c=mix(vec3(.08,.42,1.),vec3(1.,.08,.05),x);f=c*.3;leucht=c*.55;ra=.7;sp=0.;ao=1.;} /* Ideallinie: blau, rot wenn man für die nächste Kurve zu schnell ist */
    ao*=rao();vec3 c=beleuchte(vP,n,v,f,ra,me,sp,kl,ao,1.,sw,uOhneEnv);if(uFlut*uNacht>.5)c+=f*(1.-me*.6)*vec3(1.,.93,.80)*.62*ao*(.55+.45*n.y);aus=vec4(nebel(c+leucht,vP),.76+.24*gS);}`;
  // --- Fahrerfigur: jede Ecke hängt an bis zu vier Knochen; uBil = Bild a, Bild b, wie weit dazwischen ---
  const HAUT = `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aK;layout(location=4) in vec4 aG;uniform sampler2D uKno;uniform vec3 uBil;uniform float uFigS;uniform mat4 uVP,uM;
  vec4 kz(int k,int z){return mix(texelFetch(uKno,ivec2(k*3+z,int(uBil.x+.5)),0),texelFetch(uKno,ivec2(k*3+z,int(uBil.y+.5)),0),uBil.z);}
  void haut(out vec3 p,out vec3 n){vec4 a=vec4(0.),b=a,c=a;for(int i=0;i<4;i++){float g=aG[i];if(g<=0.)continue;int k=int(aK[i]+.5);a+=kz(k,0)*g;b+=kz(k,1)*g;c+=kz(k,2)*g;}vec4 q=vec4(aP*uFigS,1.);p=vec3(dot(a,q),dot(b,q),dot(c,q));n=vec3(dot(a.xyz,aN.xyz),dot(b.xyz,aN.xyz),dot(c.xyz,aN.xyz));}`;
  S.figV = K + RAOV + HAUT + `out vec3 vP,vN;out vec2 vU;out float vKopf;void main(){vec3 p,n;haut(p,n);vP=(uM*vec4(p,1.)).xyz;vN=mat3(uM)*n;vU=aU;vKopf=aN.w;vPA=uVPao*vec4(vP,1.);gl_Position=uVP*vec4(vP,1.);}`;
  S.figSV = K + HAUT + 'void main(){vec3 p,n;haut(p,n);gl_Position=uVP*(uM*vec4(p,1.));}';
  S.figF = K + LICHT + RAO + GLANZ + AUS + `in vec3 vP,vN;in vec2 vU;in float vKopf;uniform sampler2D uFigF,uFigN;uniform vec3 uAnzug,uHelm;uniform float uOhneEnv;
  void main(){vec3 n=normalize(vN),v=normalize(uAuge-vP);if(dot(n,v)<-.2)n=-n;vec3 t=pow(texture(uFigF,vU,uBias).rgb,vec3(2.2)),b=texture(uFigN,vU,uBias).rgb;
    // Falten und Steppnähte aus dem Bild
    vec2 q=b.xy*2.-1.;q.y=-q.y;vec3 d1=cross(dFdy(vP),n),d2=cross(n,dFdx(vP));vec2 u1=dFdx(vU),u2=dFdy(vU);vec3 T=d1*u1.x+d2*u2.x,B=d1*u1.y+d2*u2.y;float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));n=normalize(mat3(T*s,B*s,n)*vec3(q*1.25,sqrt(max(1.-dot(q,q),.05))));
    // Anzug = rote Teile, Helm = dunkle glänzende Schale am Kopf, Visier = ganz glatt und schwarz
    float mx=max(t.g,t.b),rot=clamp((1.-1.25*mx/(t.r+.002))*1.16,0.,1.)*smoothstep(.010,.03,t.r),dun=1.-smoothstep(.035,.075,max(t.r,mx)),gl=b.b,vis=smoothstep(.86,.95,gl)*vKopf,helm=vKopf*dun*smoothstep(.36,.50,gl)*(1.-vis);
    vec3 st=mix(vec3(dot(uAnzug,vec3(.25,.65,.1))),uAnzug,.88)*min(t.r/.386,1.7)*.72,f=mix(mix(t,vec3(mx*1.08,mx,mx),smoothstep(.02,.25,rot)),st,rot);f=mix(f,uHelm*(.72+.28*min(t.g/.017,1.6)),helm);f=mix(f,vec3(.006,.007,.009),vis);float ra=mix(mix(.86,.52,smoothstep(.15,.6,gl)),.22,helm);ra=mix(ra,.05,vis);float kl=max(helm,vis),nv=max(dot(n,v),0.);
    vec3 c=beleuchte(vP,n,v,f,ra,0.,.04,kl,rao(),1.,1.,uOhneEnv);c+=f*pow(1.-nv,3.)*(1.-kl)*umgebung(n,0.)*.35;aus=vec4(nebel(c,vP),1.);}`;
  // Kopien am Streckenrand (Pfosten, Reifenstapel): iP = Ort + Winkel, dazu 8 x Farbe (0 = wie die Form, 1 = weiß, 2 = rot)
  const DREH = 'float fa=floor(iP.w*.125),w=iP.w-fa*8.,c=cos(w),s=sin(w);mat3 m=mat3(c,0.,-s,0.,1.,0.,s,0.,c);';
  S.dingV = K + RAOV + `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in vec2 aU;layout(location=3) in vec4 aF;layout(location=4) in vec4 iP;uniform mat4 uVP;out vec3 vP,vN;out vec2 vU;out vec4 vC;out float vMf;
  void main(){${DREH}vP=iP.xyz+m*aP;vN=m*aN.xyz;vU=aU+vec2(w*.35,0.);vMf=floor(aF.w*255.+.5);vC=vec4(vMf>37.5&&vMf<38.5?(fa<.5?vec3(.024):fa<1.5?vec3(.62,.62,.60):vec3(.50,.030,.026)):aF.rgb,aN.w);vPA=uVPao*vec4(vP,1.);gl_Position=uVP*vec4(vP,1.);}`;
  S.dingSV = K + `layout(location=0) in vec3 aP;layout(location=4) in vec4 iP;uniform mat4 uVP;void main(){${DREH}gl_Position=uVP*vec4(iP.xyz+m*aP,1.);}`;
  // Sitzschalen: eine Form, viele Kopien (iP.xyz = Ort in der Tribüne, iP.w = Farbe + Ausbleichen, iA = Verdeckung)
  S.sitzV = K + RAOV + `layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=4) in vec4 iP;layout(location=5) in float iA;uniform mat4 uVP,uM;out vec3 vP,vN;out vec2 vU;out vec4 vC;out float vMf;
  void main(){float k=floor(iP.w),h=fract(iP.w);vec3 c=k<.5?vec3(.030,.078,.255):k<1.5?vec3(.70,.71,.72):vec3(.54,.030,.036);c=mix(c,vec3(dot(c,vec3(.33))+.05),.14*h)*(.72+.5*h);vP=(uM*vec4(iP.xyz+aP,1.)).xyz;vN=mat3(uM)*aN.xyz;vU=vec2(0.);vC=vec4(c,iA*aN.w);vMf=14.;vPA=uVPao*vec4(vP,1.);gl_Position=uVP*vec4(vP,1.);}`;
  // Zuschauer: Bildtafeln, die sich zur Kamera drehen; je nach Blickwinkel eine andere Ansicht, je nach Stimmung eine andere Haltung.
  // Sie klatschen und hüpfen oder jubeln abwechselnd mit den Armen, manche sitzen ruhig; fährt man nah vorbei, stehen mehr auf
  S.fanV = K + LICHT + RAOV + `layout(location=0) in vec2 aQ;layout(location=1) in vec3 iP;layout(location=2) in vec3 iB;uniform mat4 uVP,uM;uniform float uSaat,uSe;out vec3 vP,vR,vZ;out vec2 vU;out vec3 vT;out vec2 vS;out vec4 vNb;
  const vec3 FA[12]=vec3[12](vec3(.030,.045,.11),vec3(.72,.72,.70),vec3(.020,.020,.022),vec3(.50,.030,.032),vec3(.22,.23,.24),vec3(.035,.13,.42),vec3(.62,.62,.60),vec3(.045,.19,.085),vec3(.66,.36,.035),vec3(.20,.028,.05),vec3(.24,.42,.58),vec3(.055,.055,.06));
  void main(){float ph=fract(iB.x+uSaat*.1373),b=fract(iB.y+uSaat*.5317);vec3 p=(uM*vec4(iP,1.)).xyz,f=mat3(uM)*vec3(-uSe,0.,0.);vec2 c=normalize(uAuge.xz-p.xz);vec3 r=vec3(c.y,0.,-c.x);float si=dot(f,r),w=atan(abs(si),dot(c,f.xz)),ri=w<.33?0.:w<.99?1.:2.,sp=si<0.?-1.:1.;
    float na=smoothstep(60.,18.,distance(uAuge,p)),ruhe=step(.30-.10*na,fract(ph*7.31)),m=sin(uZeit*.33+ph*25.);m=(m+sign(m)*na*.18)*ruhe;float st=smoothstep(.50,.62,abs(m)),h=st<=0.?0.:m>0.?2.:1.;
    float hub=h<.5?0.:-.40*(1.-st)+(h>1.5?.11*abs(sin(uZeit*5.2+ph*40.)):.05*sin(uZeit*7.+ph*30.)),sw=h<.5?.008*sin(uZeit*.9+ph*60.):.045*sin(uZeit*(h>1.5?5.2:3.4)+ph*50.);
    float kk=floor(b*13.999)*9.+h*3.+ri;vec2 k=vec2(mod(kk,16.),floor(kk/16.+.001));float g=.95+.10*fract(ph*13.7);
    vP=p+r*(aQ.x*.475*g+sw*aQ.y)+vec3(0.,(.38+aQ.y*1.9)*g+hub,0.);vU=(k+vec2(aQ.x*sp*.488+.5,1.-aQ.y*.992-.004))/vec2(16.,8.);vR=r*sp;vZ=vec3(c.x,0.,c.y);vT=FA[int(fract(ph*91.7)*11.999)]*(.75+.5*fract(ph*37.3));vS=vec2(schatten(p+vec3(0.,1.15,0.)-f*.25,vec3(0.,1.,0.)),iB.z);vPA=uVPao*vec4(vP,1.);vNb=nebelT(vP);gl_Position=uVP*vec4(vP,1.);}`;
  S.fanF = K + LICHT + AUS + `in vec3 vP,vR,vZ;in vec2 vU;in vec4 vPA;in vec3 vT;in vec2 vS;in vec4 vNb;uniform sampler2D uFanF,uFanN;
  void main(){vec4 t=texture(uFanF,vU,uBias);vec2 q=vU*2048.;float l=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));if(t.a*(1.+l*.22)<.5)discard;vec3 b=texture(uFanN,vU,uBias).rgb,f=pow(t.rgb,vec3(2.2));f=mix(f,vT*f*4.6,b.b);
    vec2 n2=b.xy*2.-1.;vec3 n=normalize(vR*n2.x+vec3(0.,1.,0.)*n2.y+vZ*sqrt(max(1.-dot(n2,n2),.05)));vec4 L=lk(vP);vec3 c=f*(SONNE*vS.x*clamp(dot(n,uSonne)*.9+.1,0.,1.)*.318+umgebung(n,0.)*vS.y);if(uNacht>.5)c+=f*vec3(1.,.93,.80)*.75*vS.y*(.5+.5*n.y+.3*max(dot(n,vZ),0.));aus=vec4(mix(vNb.rgb,c,vNb.a),1.);}`;
  // Maschendraht: rautenförmiges Gitter, in der Ferne wird daraus ein feiner Schleier
  S.zaunF = K + LICHT + AUS + `in vec3 vP,vN;in vec2 vU;in vec4 vC,vPA;in float vMf;
  #define vM int(vMf+.5)
  
  void main(){vec2 q=vec2(vU.x+vU.y,vU.x-vU.y),w=max(fwidth(q),vec2(1e-4));vec2 e=abs(fract(q)-.5);const float dr=.036;vec2 l=clamp((e-(.5-dr))/w+.5,0.,1.);float b=max(w.x,w.y),al=max(l.x,l.y)*min(1.,dr*2.2/min(b,1.)+.35);al=mix(al,.10,smoothstep(.22,.60,b));al*=smoothstep(260.,140.,distance(vP,uAuge));if(al<.01)discard;
    vec3 n=normalize(vN);vec4 L=lk(vP);float s=schatten(vP,n);vec3 c=vC.rgb*(SONNE*s*.10+umgebung(vec3(0,.6,0),L.g)*.7+scheinw(vP,n,.8)*.5);aus=vec4(nebel(c,vP)*al,al);}`;

  // --- Himmel mit Wolken und fernen Waldrücken ---
  S.himmelF = K + LICHT + RAU + AUS + `in vec2 vUV;uniform mat4 uVPI;uniform float uOhneEnv;uniform sampler2D uWolk;
  void main(){vec4 a=uVPI*vec4(vUV*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uAuge);vec3 c=himmel(d);float s=max(dot(d,uSonne),0.);
    if(uNacht>.001&&d.y>0.){vec2 g=vec2(atan(d.x,d.z)*1400./6.2832,d.y*620.),ce=floor(g);float hs=h1(ce*1.37+.5);float sf=smoothstep(.9962,1.,hs)*smoothstep(.55,0.,length(fract(g)-.5))*(.65+.35*sin(uZeit*2.7+hs*90.));c+=vec3(.78,.9,1.25)*sf*2.6*uNacht*smoothstep(0.,.12,d.y);}
    float sd=dot(d,uSonne);float bedeckt=0.;
    if(d.y>.004){vec2 u=d.xz/(d.y+.13)*.105+uZeit*.00019;vec4 t=texture(uWolk,u,uBias*.5);float fe=texture(uWolk,u*5.7+.31).a-.47;
      float q=clamp(t.r+fe*.42*smoothstep(0.,.25,t.r)*(1.-t.r*.6),0.,1.);q=mix(q,smoothstep(0.,.55,q+.45),uNass);float al=smoothstep(.06,.40,q)*smoothstep(.004,.10,d.y);
      vec3 licht=vec3(1.72,1.60,1.44)*(1.+.9*pow(s,6.)),dun=mix(vec3(.50,.57,.70),vec3(.42,.45,.50),uNass);vec3 wf=mix(dun,licht,clamp(t.g*1.12+fe*.25,0.,1.)*(1.-uNass*.8));wf=mix(wf,vec3(1.75,1.55,1.28),pow(s,18.)*(1.-q)*.8);
      vec3 nf=vec3(.016,.024,.050)*(1.+14.*pow(s,6.));wf=mix(wf,nf*(.6+.8*t.g),uNacht);
      float ci=t.b*.55*smoothstep(.03,.25,d.y)*(1.-uNacht*.8);c=mix(c,vec3(1.22,1.22,1.24)*mix(1.,.04,uNacht),ci*(1.-al));c=mix(c,wf,al*.94);bedeckt=al;}
    c+=(mix(vec3(60.,46.,30.)*smoothstep(.99985,.99995,sd),vec3(4.4,4.8,5.8)*smoothstep(.9994,.9997,sd),uNacht)*(1.-uOhneEnv)+mix(vec3(3.,2.2,1.3),vec3(.25,.3,.45),uNacht)*pow(max(sd,0.),900.))*(1.-bedeckt*.96);
    if(d.y<.16){float az=atan(d.x,d.z);for(int i=0;i<3;i++){float k=float(i);float h=.085-.026*k+.045*(fbm(vec2(az*(2.2+k*1.3)+k*9.+20.,k*3.+.5))-.45)+.0045*vn(vec2(az*(260.+k*160.),k+.5))+.0035*vn(vec2(az*90.,k+7.5));float m=smoothstep(h+.0010,h-.0010,d.y);vec3 hz=himmel(normalize(vec3(d.x,.03,d.z)))*.82;c=mix(c,mix(vec3(.055,.085,.075)*mix(1.,.05,uNacht)*(.75+.5*vn(vec2(az*420.,d.y*900.))),hz,.80-.16*k),m);}}
    aus=vec4(c,1.);}`;

  // --- Staub, Steinchen, Wasser ---
  S.staubV = K + LICHT + `layout(location=0) in vec2 aQ;layout(location=1) in vec4 iA;layout(location=2) in vec4 iB;uniform mat4 uVP;uniform vec3 uRe,uHo;out vec2 vQ;out vec4 vB;out vec3 vP,vC;
  void main(){float c=cos(iB.y),s=sin(iB.y);vec2 q=mat2(c,s,-s,c)*aQ;vP=iA.xyz+(uRe*q.x+uHo*q.y)*iA.w;vQ=aQ;vB=iB;vec4 L=lk(iA.xyz);float sh=0.;for(int i=0;i<3;i++){sh+=schatten(iA.xyz+vec3(0,float(i)*iA.w*.35-.1,0),vec3(0,1,0));}sh/=3.;vec3 v=normalize(iA.xyz-uAuge);float g=max(dot(v,uSonne),0.);
    vec3 alb=iB.z<.5?(iB.w>1.2?vec3(.74,.75,.77):vec3(.56,.47,.37)):iB.z<1.5?vec3(.30,.26,.21):vec3(.62,.66,.68);vC=alb*(SONNE*sh*(.13+.28*pow(g,4.))+umgebung(vec3(0,1,0),L.g)*.95+scheinw(iA.xyz,vec3(0,1,0),1.)*1.4);gl_Position=uVP*vec4(vP,1.);}`;
  S.staubF = K + LICHT + RAU + AUS + `in vec2 vQ;in vec4 vB;in vec3 vP,vC;uniform sampler2D uTiefe;uniform mat4 uVPI;uniform vec2 uGroesse;
  void main(){float r=length(vQ);if(r>1.)discard;vec2 uv=gl_FragCoord.xy/uGroesse;float z=texelFetch(uTiefe,ivec2(gl_FragCoord.xy),0).r;vec4 w=uVPI*vec4(vec3(uv,z)*2.-1.,1.);float dh=distance(w.xyz/w.w,uAuge),dp=distance(vP,uAuge);float a;
    if(vB.z<.5){float n=fbm(vQ*1.7+vB.w*31.)*1.1;a=vB.x*smoothstep(1.,.15,r+n*.45-.2)*(.45+n)*clamp((dh-dp)/.9,0.,1.)*smoothstep(.4,2.2,dp);}else{a=vB.x*smoothstep(1.,.6,r)*step(dp,dh);}
    if(a<.004)discard;aus=vec4(nebel(vC,vP)*a,a);}`;

  // --- Nachbearbeitung ---
  // Umgebungsverdeckung aus der Tiefe des letzten Bildes: pro Punkt in 2 Richtungen schauen, wie weit der Himmel verdeckt ist (halbe Auflösung)
  // Verdeckung aus der Tiefe. "ort" rechnet immer mit der genauen Mitte des Bildpunkts, dessen Tiefe gelesen wird: Wer daneben greift, hält ebenen Boden zeilenweise für zu tief,
  // und dann laufen dunkle Streifen quer über das ganze Bild. Die Abtastrichtungen wechseln in einem festen Feld von 5 x 5 Bildpunkten, der Weichzeichner danach mittelt genau über so ein Feld: es bleibt kein Muster übrig.
  S.aoF = K + AUS + `uniform sampler2D uTiefe;uniform mat4 uPI;uniform vec4 uGr;uniform float uBild,uBrenn;
  vec3 ort(ivec2 t){float d=1./(uPI[2][3]*(texelFetch(uTiefe,t,0).r*2.-1.)+uPI[3][3]);return vec3((vec2(uPI[0][0],uPI[1][1])*((vec2(t)+.5)*uGr.zw*2.-1.)+uPI[3].xy)*d,-d);}
  void main(){ivec2 m=ivec2(gl_FragCoord.xy),t0=m*2,mx=ivec2(uGr.xy)-1;if(texelFetch(uTiefe,t0,0).r>=.99999){aus=vec4(1.);return;}vec3 p=ort(t0);if(-p.z>90.){aus=vec4(1.);return;}
    vec3 a=ort(min(t0+ivec2(1,0),mx))-p,b=p-ort(max(t0-ivec2(1,0),ivec2(0))),c=ort(min(t0+ivec2(0,1),mx))-p,d=p-ort(max(t0-ivec2(0,1),ivec2(0)));if(t0.x==0)b=a;if(t0.y==0)d=c;if(t0.x>=mx.x)a=b;if(t0.y>=mx.y)c=d;
    vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));float R0=1.1,rp=min(R0*uBrenn/-p.z,.16)*uGr.x;if(rp<2.){aus=vec4(1.);return;}
    float ph=mod(uBild,5.);ivec2 k5=(m+ivec2(ph*vec2(2.,1.)+.5))%5;float j=(float((k5.x+2*k5.y)%5)+fract(.1+ph*.2))*.2,j2=(float((2*k5.x+k5.y)%5)+fract(.1+ph*.4))*.2,s=0.;const int RI=3,ST=3;vec2 mt=vec2(t0)+.5;
    for(int i=0;i<RI;i++){float w=(float(i)+j)*3.14159/float(RI);vec2 r=vec2(cos(w),sin(w))*rp;
      for(int k=0;k<2;k++){float h=0.;vec2 q=k==0?r:-r;for(int t=0;t<ST;t++){float l=(float(t)+j2)/float(ST);l=l*l+.02;ivec2 u=ivec2(floor(mt+q*l));if(u.x<0||u.y<0||u.x>mx.x||u.y>mx.y)break;vec3 x=ort(u)-p;float le=length(x);float o=max(dot(x/max(le,1e-4),n)-.07,0.)*smoothstep(R0*1.25,R0*.35,le);h=max(h,o);}s+=h;}}
    float ao=1.-s/float(RI*2)*1.25;aus=vec4(mix(clamp(ao,0.,1.),1.,smoothstep(55.,90.,-p.z)));}`;
  // Weichzeichnen über 5 Bildpunkte, aber nicht über Kanten hinweg. "re" ist auf jeder ebenen Fläche eine gerade Linie über das Bild; was darauf liegt, zählt voll mit
  S.aoWF = K + AUS + `uniform sampler2D uT,uTiefe;uniform vec4 uGr;uniform ivec2 uR,uMax;float re(ivec2 p){return 1.-texelFetch(uTiefe,min(p*2,ivec2(uGr.xy)-1),0).r+1e-7;}
  void main(){ivec2 p=ivec2(gl_FragCoord.xy);float z=re(p),R[5];for(int i=0;i<5;i++)R[i]=re(clamp(p+uR*(i-2),ivec2(0),uMax));float vo=R[3]-z,zu=z-R[1],st=abs(vo)<abs(zu)?vo:zu,s=texelFetch(uT,p,0).r,g=1.;
    for(int i=0;i<5;i++){if(i==2)continue;float w=clamp(2.-abs(R[i]-z-st*float(i-2))/z*60.,0.,1.);s+=texelFetch(uT,clamp(p+uR*(i-2),ivec2(0),uMax),0).r*w;g+=w;}aus=vec4(s/g);}`;
  S.strahlF = K + LICHT + RAU + AUS + `in vec2 vUV;uniform sampler2D uTiefe;uniform mat4 uVPI;uniform vec4 uIn;uniform float uBild;uniform int uN; // Sonnenstrahlen zwischen den Bäumen, nachts Scheinwerferkegel im Dunst (Viertel-Auflösung)
  void main(){float z=texelFetch(uTiefe,ivec2(vUV*uIn.xy+.25),0).r;vec4 w=uVPI*vec4(vec3(vUV,z)*2.-1.,1.);vec3 p=w.xyz/w.w,d=p-uAuge;float l=min(length(d),85.);d=normalize(d);float j=ign(gl_FragCoord.xy+5.588*mod(uBild,16.));float s=0.;const int N=14;
    if(uNacht>.5){if(uAutoDa>.5)for(int i=0;i<24;i++){if(i>=uN)break;float t=(float(i)+j)/float(uN);t=t*t*l;float dt=2.*sqrt(t/l)*l/float(uN);vec3 q=uAuge+d*t;vec3 ql=(uAutoInv*vec4(q,1.)).xyz;s+=lichtSumme(ql,vec3(0.),0.).g*dt*(.55+.9*fbm(q.xz*.35+q.y*.25+uZeit*.08));}aus=vec4(min(s*.0000050,.35),l,0.,1.);return;}
    float c=max(dot(d,uSonne),0.),k=.00035+.016*pow(c,10.)+.0012*pow(c,3.);
    for(int i=0;i<N;i++){float t=(float(i)+j)/float(N);t=t*t*l;float dt=2.*sqrt(t/l)*l/float(N);vec3 q=uAuge+d*t;float sh=lk(q).r;for(int k=0;k<3;k++){vec3 e=(uSM[k]*vec4(q,1.)).xyz*.5+.5;vec2 m=abs(e.xy-.5);if(max(m.x,m.y)<.48){sh=texture(uSch,vec4(e.xy,float(k),e.z));break;}}s+=sh*dt*(.55+.9*fbm(q.xz*.12+q.y*.1+uZeit*.05));}
    aus=vec4(s*k,l,0.,1.);}`;
  S.strahlWF = K + AUS + `in vec2 vUV;uniform sampler2D uT;uniform vec2 uR;void main(){vec2 c=texture(uT,vUV).rg;float s=c.r,g=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 a=texture(uT,vUV+uR*float(i)*1.5).rg;float w=exp(-float(i*i)*.12)*exp(-abs(a.g-c.g)*.25);s+=a.r*w;g+=w;}aus=vec4(s/g,c.g,0,1);}`;
  // Zusammensetzen über mehrere Bilder: jedes Bild ist minimal versetzt gezeichnet. Hier wird das neue Bild mit dem bisherigen Ergebnis verrechnet
  // (dorthin zurückverfolgt, wo der Punkt im letzten Bild war). Ergebnis: volle Bildschirm-Auflösung, glatte Kanten, feine Einzelheiten.
  S.zeitF = K + AUS + `in vec2 vUV;uniform sampler2D uJetzt,uTiefe,uAlt;uniform vec4 uIn,uOut;uniform vec2 uVers;uniform mat4 uUm,uWelt,uAutoUm[6],uAutoIn[6];uniform vec3 uAutoOrt[6];uniform int uAutoN;uniform float uNeu;
  const ivec2 N5[5]=ivec2[5](ivec2(0),ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
  vec3 zu(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));}vec3 auf(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),2e-3);}
  vec3 ty(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 vy(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
  void main(){vec2 p=vUV*uIn.xy+uVers;ivec2 z=ivec2(floor(p)),mx=ivec2(uIn.xy)-1;vec2 d0=vec2(z)+.5-p;float sk=uOut.x*uIn.z;vec3 s=vec3(0.),sb=vec3(0.),m1=vec3(0.),m2=vec3(0.),lo=vec3(1e9),hi=vec3(-1e9);float g=0.,gb=0.,gm=0.,tz=2.,am=1.,an=1.,sl=2.,sh=-1.;ivec2 ti=z;
    for(int i=0;i<5;i++){ivec2 o5=N5[i],q=clamp(z+o5,ivec2(0),mx);vec4 t4=texelFetch(uJetzt,q,0);vec3 c=ty(zu(t4.rgb));vec2 e=d0+vec2(o5);float ee=dot(e,e),wb=max(0.,1.-.5*ee);wb*=wb;sb+=c*wb;gb+=wb;float w=max(0.,1.-.5*ee*sk*sk);w*=w;w*=w;s+=c*w;g+=w;gm=max(gm,w);m1+=c;m2+=c*c;lo=min(lo,c);hi=max(hi,c);if(i==0)am=t4.a;float li=t4.a<.5?min(t4.a/.3,1.):t4.a*2.5-1.5;sl=min(sl,li);sh=max(sh,li);float t=texelFetch(uTiefe,q,0).r;if(t<tz){tz=t;ti=q;an=t4.a;}}
    s/=max(g,1e-4);sb/=gb;bool auto_=am<.5,nah=an<.33,geist=auto_&&am>.33;float sm=clamp(auto_?am/.3:am*2.5-1.5,0.,1.);
    vec2 zn=(vec2(ti)+.5)*uIn.zw;vec4 k=vec4(vec3(zn,tz)*2.-1.,1.);vec4 a=uUm*k;
    if(nah)for(int i=0;i<uAutoN;i++){vec4 q=uAutoIn[i]*k;vec3 l=abs(q.xyz/q.w-vec3(0.,.45,0.));if(l.x<1.25&&l.z<2.8&&l.y<1.05){a=uAutoUm[i]*k;break;}}
    vec2 v=a.xy/a.w*.5+.5-(zn-uVers*uIn.zw),h=vUV+v;float bw=length(v*uOut.xy);
    float n=0.;vec3 o=sb; // sb: weicher vergrößert, für Stellen ohne brauchbares altes Bild (sonst sieht man dort die groben Bildpunkte)
    if(uNeu<.5&&a.w>0.&&h.x>0.&&h.y>0.&&h.x<1.&&h.y<1.){ // altes Ergebnis scharf abtasten (Catmull-Rom mit 5 Proben)
      vec2 q=h*uOut.xy,c=floor(q-.5)+.5,f=q-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(c-1.)*uOut.zw,t3=(c+2.)*uOut.zw,t12=(c+w2/w12)*uOut.zw;
      vec3 r;if(bw>48.)r=ty(zu(max(texture(uAlt,h).rgb,0.)));else{float W=w12.x*w12.y;r=zu(max(texture(uAlt,vec2(t12.x,t12.y)).rgb,0.))*W;float e;e=w12.x*w0.y;r+=zu(max(texture(uAlt,vec2(t12.x,t0.y)).rgb,0.))*e;W+=e;e=w0.x*w12.y;r+=zu(max(texture(uAlt,vec2(t0.x,t12.y)).rgb,0.))*e;W+=e;e=w3.x*w12.y;r+=zu(max(texture(uAlt,vec2(t3.x,t12.y)).rgb,0.))*e;W+=e;e=w12.x*w3.y;r+=zu(max(texture(uAlt,vec2(t12.x,t3.y)).rgb,0.))*e;W+=e;r=ty(max(r/W,0.));}
      float ha=texelFetch(uAlt,ivec2(q),0).a,pa=abs(ha);n=floor(pa*4.)*.25;float hs=clamp((pa-n)/.24,0.,1.);
      // alte Farbe nur soweit behalten, wie sie zur Nachbarschaft im neuen Bild passt (sonst zieht Bewegtes Schlieren)
      vec3 mu=m1*.2,sg=sqrt(max(m2*.2-mu*mu,0.));float ga=mix(1.5,1.05,smoothstep(0.,24.,bw));vec3 l2=max(lo,mu-ga*sg),h2=min(hi,mu+ga*sg),ce=.5*(l2+h2),ex=.5*(h2-l2)+2e-4;vec3 dv=r-ce,qv=abs(dv/ex);float mw=max(qv.x,max(qv.y,qv.z));if(mw>1.){r=ce+dv/mw;n*=mix(1.,.55,clamp((mw-1.)*.7,0.,1.));}
      n=min(n,mix(14.,7.,smoothstep(2.,40.,bw))-5.*smoothstep(36.,60.,bw));
      // Hier stand eben noch ein Auto, jetzt sieht man die Straße: Altes wegwerfen. Ebenso, wo ein Auto seinen Schatten hin- oder weggezogen hat.
      if(geist||!nah&&ha<0.)n=0.;float ab=max(sl-hs,hs-sh);if(ab>.07){if(auto_)n=min(n,mix(4.,1.,smoothstep(.07,.3,ab)));else if(!nah){vec4 w=uWelt*k;w.xyz/=w.w;for(int i=0;i<uAutoN;i++){vec3 d=w.xyz-uAutoOrt[i];if(dot(d,d)<170.){n*=1.-smoothstep(.07,.14,ab);break;}}}}
      s=mix(sb,s,smoothstep(0.,3.,n));float al=gm/(n+gm);o=mix(r,s,al);sm=mix(hs,sm,al);}
    // vierte Zahl: Vorzeichen = Auto, ganze Viertel = Zahl der gesammelten Bilder, Rest = Lichtwert
    float a4=max(floor(min(n+gm,15.7)*4.+.5),1.)*.25+sm*.24;aus=vec4(auf(clamp(vy(o),0.,.999)),auto_?-a4:a4);}`;
  S.runterF = K + AUS + `in vec2 vUV;uniform sampler2D uT;uniform vec2 uP;uniform float uErst;vec3 q(vec2 o){vec3 c=min(texture(uT,vUV+o*uP).rgb,vec3(40.));if(uErst>.5){float l=max(c.r,max(c.g,c.b));c*=max(l-2.2,0.)/max(l,.001);}return c;}
  void main(){aus=vec4((q(vec2(-1,-1))+q(vec2(1,-1))+q(vec2(-1,1))+q(vec2(1,1)))*.25,1.);}`;
  S.hochF = K + AUS + `in vec2 vUV;uniform sampler2D uT;uniform vec2 uP;void main(){vec3 s=texture(uT,vUV).rgb*4.;for(int i=0;i<4;i++){float a=float(i)*1.5708;s+=texture(uT,vUV+vec2(cos(a),sin(a))*uP*1.4).rgb*2.+texture(uT,vUV+vec2(cos(a+.785),sin(a+.785))*uP*1.9).rgb;}aus=vec4(s/16.,1.);}`;
  S.endF = K + AUS + `in vec2 vUV;uniform sampler2D uBildT,uTiefe,uBloom,uStrahl;uniform mat4 uUmB;uniform vec2 uVers;uniform float uBel,uZeit,uUnsch,uStrahlAn,uDunkel,uNacht,uScharf,uNass;uniform vec4 uOut,uIn;
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 agx(vec3 v){v=mat3(.842479062,.0423282423,.0423756549,.0784336,.8784686365,.0784336,.0792237451,.0791661275,.8791429738)*v;v=(clamp(log2(max(v,vec3(1e-10))),-12.47393,4.026069)+12.47393)/16.5;vec3 a=v*v,b=a*a;
    v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;v=pow(max(v,0.),vec3(1.33));float l=dot(v,vec3(.2126,.7152,.0722));v=l+1.26*(v-l);
    return mat3(1.196879005,-.0528968518,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.151073673)*v;}
  float hl(vec3 c){float l=dot(c,vec3(.25,.6,.15));return l/(1.+l);}
  float korn(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);} // feine Körnung ohne Muster, nur eine Farbstufe stark: verhindert sichtbare Farbstufen in glatten Flächen
  void main(){vec4 m=texture(uBildT,vUV);vec3 c=m.rgb;float bl=0.;
    if(uUnsch>0.&&m.a>0.){float z=texelFetch(uTiefe,clamp(ivec2(vUV*uIn.xy+uVers),ivec2(0),ivec2(uIn.xy)-1),0).r,en=.12/(1.-z+1e-6);vec2 v=vec2(0.);if(en<9.){vec4 q=uUmB*vec4(vec3(vUV,z)*2.-1.,1.);v=(vUV-(q.xy/q.w*.5+.5))*uUnsch*smoothstep(9.,4.5,en);}float l=length(v*uOut.xy);v*=min(1.,uOut.x*.030/max(l,1e-3));
      if(l>2.5){float g=1.,j=ign(gl_FragCoord.xy)-.5;for(int i=0;i<8;i++){float t=(float(i)+j)/7.-.5;vec4 s=texture(uBildT,vUV+v*t);float e=step(.001,s.a);c+=s.rgb*e;g+=e;}c/=g;bl=smoothstep(2.5,8.,l);}}
    // Nachschärfen: Kontrast zu den vier Nachbarn anheben, aber nie über deren hellsten/dunkelsten Wert hinaus (keine hellen Säume)
    if(uScharf>0.&&bl<1.){ivec2 p=ivec2(gl_FragCoord.xy),e=ivec2(uOut.xy)-1;float M=hl(c)+1e-4,a=hl(texelFetch(uBildT,clamp(p+ivec2(1,0),ivec2(0),e),0).rgb),b=hl(texelFetch(uBildT,clamp(p-ivec2(1,0),ivec2(0),e),0).rgb),d=hl(texelFetch(uBildT,clamp(p+ivec2(0,1),ivec2(0),e),0).rgb),f=hl(texelFetch(uBildT,clamp(p-ivec2(0,1),ivec2(0),e),0).rgb);
      float mn=min(min(a,b),min(d,f)),mx=max(max(a,b),max(d,f));float lo=min(mn,M),hi=max(mx,M);float k=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-4),0.,1.))*uScharf*(1.-bl);float w=-k*.19;float r=(M+(a+b+d+f)*w)/(1.+4.*w);r=clamp(r,lo-.25*(hi-lo),hi+.25*(hi-lo));r=clamp(r,1e-5,.995);c*=(r/(1.-r))/(M/(1.-M));}
    if(uStrahlAn>.5)c+=texture(uStrahl,vUV).r*mix(vec3(10.5,8.4,5.8)*.07,vec3(1.,.93,.80)*40.,uNacht);c+=texture(uBloom,vUV).rgb*.055;vec2 u=vUV-.5;c*=1.-dot(u,u)*.62;c=agx(c*uBel);c=mix(c,c*c*(3.-2.*c),.36);if(uNass>0.)c=mix(c,mix(vec3(dot(c,vec3(.25,.65,.10))),c,.76)*.88+.012,uNass);vec2 ko=gl_FragCoord.xy+floor(fract(uZeit*vec2(1.,1.37))*vec2(251.,241.));c+=(korn(ko)+korn(ko+vec2(127.,311.))-1.)*.0039;aus=vec4(c*uDunkel,1.);}`;
  S.rspiegelF = K + AUS + 'in vec2 vUV;uniform sampler2D uBildT;uniform float uBel;\n' + S.endF.slice(S.endF.indexOf('vec3 agx('), S.endF.indexOf('float hl(')) + 'void main(){vec3 c=texture(uBildT,vec2(1.-vUV.x,vUV.y)).rgb;c=agx(c*uBel);aus=vec4(c,1.);}';
})();
