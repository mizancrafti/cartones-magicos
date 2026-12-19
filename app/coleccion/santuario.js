// Santuario: portada, luces, partículas, sonido y navegación entre secciones (pasado del prototipo «Santuario»).
'use strict';
const S={
 col:{t:'Mi colección',s:'Carpetas, cajas y bulk',rgb:'236,229,214',bg:'#0b0b0c',glow:'245,240,228',
   icon:'<rect x="7" y="3" width="11" height="15" rx="1.5"/><path d="M4 7v12a2 2 0 0 0 2 2h9"/>',
   cards:[['Carpeta roja','312 cartas'],['Caja de bulk','1.840 cartas'],['Recién añadidas','24 cartas sin ubicar']]},
 maz:{t:'Mis mazos',s:'Por bracket, fecha o favoritos',rgb:'134,183,230',bg:'linear-gradient(to bottom,#0c1826 0%,#07101a 45%,#03060a 100%)',glow:'150,200,255',
   icon:'<path d="M4 8l8-4 8 4-8 4-8-4z"/><path d="M4 8v8l8 4 8-4V8"/><path d="M12 12v8"/>',
   cards:[['Rafiq, Bladesmith','Bracket 3 · Voltron'],['Smaug','Bracket 2 · Dragones'],['Nuevo mazo','Empieza desde cero']]},
 lis:{t:'Mis listas',s:'Deseos, préstamos y solicitudes',rgb:'176,140,220',bg:'#030204',glow:'170,120,230',
   icon:'<path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8"/><path d="M8 4a2 2 0 0 0-2 2v12a2 2 0 0 1-2 2h4"/><path d="M11 9h6M11 13h6"/>',
   cards:[['Deseos','7 cartas · 2 las tiene alguien del grupo'],['Préstamos','3 cartas prestadas'],['Solicitudes','1 pendiente']]},
 par:{t:'Partidas',s:'Registro, victorias y mulligans',rgb:'235,70,45',bg:'#050202',glow:'255,80,40',
   icon:'<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z"/>',
   cards:[['Nueva partida','Apunta quién gana y cómo'],['Última partida','Ganó Marcos en el turno 9'],['Estadísticas','Victorias por mazo']]},
 gru:{t:'Grupo',s:'Quién tiene cada carta',rgb:'120,205,140',bg:'#030604',glow:'140,255,140',
   icon:'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 15c3 0 5 2 5 4"/>',
   cards:[['Jugadores','7 en el grupo'],['¿Quién tiene…?','Busca una carta en todas las colecciones'],['Intercambios','2 propuestas abiertas']]}
};
const svg=p=>'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const ICONOS_SEC={col:'iconos/seccion-col.webp',maz:'iconos/seccion-maz.webp',lis:'iconos/seccion-lis.webp',par:'iconos/seccion-par.webp',gru:'iconos/seccion-gru.webp'};
const bot=document.getElementById('botones'),secs=document.getElementById('pantallas-secciones');
Object.entries(S).forEach(([k,c],i)=>{
  bot.insertAdjacentHTML('beforeend',`<a href="#${k}" class="op" style="--rgb:${c.rgb};animation-delay:${.1+i*.08}s"><span class="ico"><img src="${ICONOS_SEC[k]}" alt=""></span><span style="display:flex;flex-direction:column;gap:3px"><span class="tit">${c.t}</span><span class="desc">${c.s}</span></span></a>`);
  if(document.getElementById('p-'+k))return;   // la sección ya tiene su pantalla en index.html
  secs.insertAdjacentHTML('beforeend',`<section class="pantalla seccion" id="p-${k}" style="--rgb:${c.rgb}">
   <div class="cab"><button class="perfil" aria-label="Mi perfil">M</button><span class="hueco"></span></div>
   <div class="tituloFila"><h1><img class="ico-tit${k==='gru'?' ancho':''}" src="${ICONOS_SEC[k]}" alt="">${c.t}</h1><a class="volver" href="#menu"><img src="iconos/volver.webp" alt="" style="width:27px;height:27px"> Santuario</a></div>
   <p class="sub" style="margin:0">${c.s}</p>
   ${k==='maz'?`<div class="tarjeta"><b>Los mazos los está haciendo Marcos</b><span>Mientras juntamos las dos partes, puedes abrir su app de mazos.</span></div><a class="principal enlace-boton" href="/index.html">Abrir Mis mazos</a>`:`<div class="tarjeta"><b>Próximamente</b><span>Esta parte de la app aún está por hacer.</span></div>`}
  </section>`);
});

/* ---------- Lienzos ---------- */
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cA=document.getElementById('atras'),cD=document.getElementById('delante'),cV=document.getElementById('velo');
const xA=cA.getContext('2d'),xD=cD.getContext('2d'),xV=cV.getContext('2d');
let W=0,H=0;const DPR=Math.min(2,devicePixelRatio||1);
function medir(){const r=document.getElementById('app').getBoundingClientRect();W=r.width;H=r.height;
 [cA,cD,cV].forEach(c=>{c.width=W*DPR;c.height=H*DPR;c.style.width=W+'px';c.style.height=H+'px';c.getContext('2d').setTransform(DPR,0,0,DPR,0,0)});}
addEventListener('resize',medir);medir();
const R=(a,b)=>a+Math.random()*(b-a),PI2=Math.PI*2;
/* TAM: tamaño de las partículas (Miguel las veía demasiado grandes en el móvil) */
const TAM=.78;
function brillo(x,px,py,r,stops){r*=TAM;const g=x.createRadialGradient(px,py,0,px,py,r);stops.forEach(s=>g.addColorStop(s[0],s[1]));x.fillStyle=g;x.beginPath();x.arc(px,py,r,0,PI2);x.fill()}
/* deriva errática: el ángulo cambia poco a poco y a veces da un tirón */
function derivar(p,k,f){p.ang+=R(-k,k);if(Math.random()<.01)p.ang+=R(-1.5,1.5);p.x+=Math.cos(p.ang)*f;p.y+=Math.sin(p.ang)*f}

let modo='menu',parts=[];
const FRENTE=.38;
const tipos={
 menu:{n:42,nuevo(ini){return{x:R(0,W),y:ini?R(0,H):R(-20,-5),ang:R(0,PI2),v:R(.04,.16),caida:R(.05,.22),r:R(.9,2),f:R(0,PI2)}},
  mover(p){derivar(p,.06,p.v);p.y+=p.caida;p.f+=.015;if(p.x<-10)p.x=W+10;if(p.x>W+10)p.x=-10;if(p.y>H+10)Object.assign(p,tipos.menu.nuevo())},
  pintar(x,p){const luz=enRayo(p.x,p.y);const a=(.28+.72*luz)*(.75+.25*Math.sin(p.f));brillo(x,p.x,p.y,p.r*p.z*(3+3*luz),[[0,`rgba(255,228,180,${a})`],[.4,`rgba(205,160,100,${a*.5})`],[1,'rgba(190,140,80,0)']])}},
 col:{n:55,nuevo(ini){const fin=H*R(.32,.58);return{x:R(0,W),y:ini?R(-20,fin):R(-30,-5),fin,vy:R(.25,.75),ang:R(0,PI2),r:R(.7,2.1),f:R(0,PI2)}},
  mover(p){p.y+=p.vy;derivar(p,.12,.35);p.f+=.05;if(p.y>p.fin)Object.assign(p,tipos.col.nuevo())},
  pintar(x,p){const ent=Math.min(1,(p.y+30)/60),sal=Math.max(0,Math.min(1,(p.fin-p.y)/(p.fin*.35)));const a=ent*sal*(.65+.35*Math.sin(p.f));
   brillo(x,p.x,p.y,p.r*p.z*5,[[0,`rgba(255,253,245,${a})`],[.3,`rgba(240,228,200,${a*.5})`],[1,'rgba(230,215,185,0)']])}},
 maz:{n:90,proxT:0,
  /* buceador: al entrar, zambullida (burbujas y espuma por encima de todo); luego, cada respiración, una tanda de 5-8 burbujas con espuma desde la izquierda, el centro o la derecha */
  burb(esp,x,y){if(esp)return{esp:true,dorm:false,x,y,r:R(.45,1.1),v:R(.85,1.35),f:R(0,PI2),fa:R(.08,.17),amp:R(.35,1)};const r=R(1.5,4.8);return{esp:false,dorm:false,x,y,r,v:R(1.05,1.5)+r*.2,f:R(0,PI2),fa:R(.035,.075),amp:R(.25,.7)}},
  nuevo(){return{dorm:true,x:0,y:H+50,r:1,v:1,f:0,fa:0,amp:0,esp:false}},
  trasPoblar(){const T=this;parts.forEach((p,i)=>{if(i<26){Object.assign(p,T.burb(false,R(12,W-12),H+R(0,H*.22)));p.v*=1.7}else if(i<64){Object.assign(p,T.burb(true,R(8,W-8),H+R(0,H*.18)));p.v*=1.6}else p.dorm=true;p.front=Math.random()<.8;p.z=p.front?1.35:1});this.proxT=performance.now()+R(3200,4200)},
  cada(){const now=performance.now();if(now<this.proxT)return;this.proxT=now+R(3800,5800);
   const dorm=parts.filter(p=>p.dorm),zona=[W*.16,W*.5,W*.84][Math.floor(Math.random()*3)],nb=5+Math.floor(Math.random()*4),ne=10+Math.floor(Math.random()*7),fr=Math.random()<.6;let k=0;
   for(let i=0;i<nb&&k<dorm.length;i++,k++)Object.assign(dorm[k],this.burb(false,zona+R(-28,28),H+R(5,15)+i*R(12,30)),{front:fr,z:fr?1.35:1});
   for(let i=0;i<ne&&k<dorm.length;i++,k++)Object.assign(dorm[k],this.burb(true,zona+R(-24,24),H+R(5,20)+R(0,nb*24)),{front:fr,z:fr?1.35:1})},
  mover(p){if(p.dorm)return;p.f+=p.fa*paso;p.y-=p.v*paso;p.x+=Math.sin(p.f)*p.amp*paso;if(p.y<-20)p.dorm=true},
  pintar(x,p){if(p.dorm||p.y>H+12)return;const sube=1-Math.max(0,p.y)/H,a=Math.min(1,(H+12-p.y)/50)*Math.min(1,(p.y+20)/60)*(.6+.4*sube);
   if(p.esp){const r=p.r*p.z;brillo(x,p.x,p.y,r*2.4,[[0,`rgba(230,245,255,${a*.85})`],[.45,`rgba(165,212,255,${a*.32})`],[1,'rgba(140,190,255,0)']]);return}
   const r=p.r*p.z*(1+.18*sube);
   brillo(x,p.x,p.y,r*2.6,[[0,'rgba(120,180,255,0)'],[.4,`rgba(120,180,255,${a*.05})`],[.62,`rgba(150,205,255,${a*.38})`],[.72,`rgba(120,180,250,${a*.08})`],[1,'rgba(100,160,240,0)']]);
   x.fillStyle=`rgba(235,248,255,${a*.85})`;x.beginPath();x.arc(p.x-r*.45,p.y-r*.45,Math.max(.6,r*.28),0,PI2);x.fill()}},
 lis:{n:26,
  /* pozo: fuegos fatuos que salen del centro oscuro girando en espiral y se desvanecen al llegar a la luz de los bordes */
  nuevo(ini){return{th:R(0,PI2),u:ini?R(0,.8):R(0,.04),vu:R(.0011,.0021),w:R(.014,.024),f:R(0,PI2),fs:R(.05,.1),r:R(1.2,2.4),cola:[],c:0,x:W/2,y:H/2}},
  mover(p){p.th+=p.w*paso*(1.25-p.u*.6);p.u+=p.vu*paso;p.f+=p.fs*paso;const rad=p.u*Math.min(W,H)*.62;p.x=W/2+Math.cos(p.th)*rad;p.y=H*.5+Math.sin(p.th)*rad;   /* espiral redonda, no estirada */
   if(++p.c%2===0||p.cola.length===0){p.cola.unshift([p.x,p.y]);if(p.cola.length>7)p.cola.pop()}
   if(p.u>.9)Object.assign(p,tipos.lis.nuevo())},
  pintar(x,p){const ent=Math.min(1,p.u/.12),sal=1-Math.min(1,Math.max(0,(p.u-.48)/.34));const a=ent*sal*(.6+.4*Math.sin(p.f));if(a<.02)return;const r=p.r*p.z,n=p.cola.length;
   x.lineCap='round';let px=p.x,py=p.y;for(let i=0;i<n;i++){const k=1-(i+1)/(n+1);x.strokeStyle=`rgba(175,115,245,${a*.45*k})`;x.lineWidth=r*1.7*k*TAM;x.beginPath();x.moveTo(px,py);x.lineTo(p.cola[i][0],p.cola[i][1]);x.stroke();px=p.cola[i][0];py=p.cola[i][1]}
   brillo(x,p.x,p.y,r*5.5,[[0,`rgba(240,220,255,${a})`],[.2,`rgba(185,130,250,${a*.75})`],[.55,`rgba(120,60,200,${a*.25})`],[1,'rgba(80,25,150,0)']])}},
 par:{n:95,nuevo(ini){const alto=Math.random()<.12;return{x:R(-20,W+20),y:ini?R(H*.45,H):H+R(5,30),dx:Math.random()<.5?1:-1,
   v:R(.6,1.9)*(alto?1.3:1),ang:R(0,PI2),tur:R(.7,1.7),r:R(.6,1.9),vida:0,max:alto?R(420,650):R(90,260),f:R(0,PI2),px:0,py:0}},
  mover(p){p.vida++;p.px=p.x;p.py=p.y;p.f+=R(.15,.5);
   p.ang+=R(-.4,.4);if(Math.random()<.025)p.ang+=R(-2,2);
   const r=p.v*(.6+.6*Math.sin(p.vida*.035+p.tur));
   p.x+=p.dx*r*.45+Math.cos(p.ang)*p.tur;p.y+=-r+Math.sin(p.ang)*p.tur*.8;
   if(p.vida>p.max||p.y<-30||p.x<-60||p.x>W+60)Object.assign(p,tipos.par.nuevo())},
  pintar(x,p){const t=p.vida/p.max,a=Math.min(1,p.vida/12)*(1-t)*(.55+.45*Math.sin(p.f));const r=p.r*p.z;
   const h=Math.max(0,Math.min(1,(H-p.y)/(H*.6)));const g=Math.round(190-130*h),b=Math.round(70-55*h);
   x.strokeStyle=`rgba(255,${g},${b},${a*.6})`;x.lineWidth=r*.9;x.beginPath();x.moveTo(p.px+(p.px-p.x)*2,p.py+(p.py-p.y)*2);x.lineTo(p.x,p.y);x.stroke();
   brillo(x,p.x,p.y,r*4.5,[[0,`rgba(255,250,215,${a})`],[.18,`rgba(255,${g},${b},${a*.95})`],[.5,`rgba(255,${Math.round(g*.45)},10,${a*.5})`],[1,'rgba(255,30,0,0)']])}},
 gru:{n:23,nuevo(){return{x:R(20,W-20),y:R(H*.15,H-20),ang:R(0,PI2),v:R(.35,.8),r:R(1.4,2.6),f:R(0,PI2),fs:R(.015,.04),quieto:0}},
  mover(p){p.f+=p.fs;
   if(p.quieto>0){p.quieto--;p.x+=R(-.15,.15);p.y+=R(-.15,.15)}
   else{p.ang+=R(-.35,.35);if(Math.random()<.03)p.ang+=R(-2.5,2.5);const v=p.v*(Math.random()<.04?3:1);p.x+=Math.cos(p.ang)*v;p.y+=Math.sin(p.ang)*v;if(Math.random()<.006)p.quieto=R(30,90)}
   if(p.x<10||p.x>W-10){p.ang=Math.PI-p.ang;p.x=Math.max(10,Math.min(W-10,p.x))}
   if(p.y<H*.1||p.y>H-10){p.ang=-p.ang;p.y=Math.max(H*.1,Math.min(H-10,p.y))}},
  pintar(x,p){const a=.4+.6*(.5+.5*Math.sin(p.f))**2;brillo(x,p.x,p.y,p.r*p.z*7,[[0,`rgba(235,255,180,${a})`],[.22,`rgba(130,240,90,${a*.7})`],[1,'rgba(60,200,60,0)']])}}
};
function poblar(m){const T=tipos[m];parts=Array.from({length:reduce?Math.ceil(T.n/4):T.n},()=>{const p=T.nuevo(true);p.front=Math.random()<FRENTE;p.z=p.front?1.35:1;return p});if(T.trasPoblar)T.trasPoblar()}

/* parpadeo suave tipo fuego / nubes / hojas */
const parp=(t,k)=>.78+.12*Math.sin(t*.0021+k)+.07*Math.sin(t*.0053+k*3)+.03*Math.sin(t*.011+k*7);
/* rayos de luz del menú: cónicos; el polvo brilla al cruzarlos */
const rayos=[{x:.2,w:.07},{x:.52,w:.05},{x:.78,w:.06}],INCL=.32,ABRE=2.6;
function enRayo(px,py){let m=0;const k=py/H;for(const r of rayos){const c=r.x*W+py*INCL,hw=r.w*W*(1+(ABRE-1)*k);const d=Math.abs(px-c)/hw;if(d<1)m=Math.max(m,(1-d)*(1-k*.5))}return m}
function pintarRayos(x,t){rayos.forEach((r,i)=>{const fl=parp(t,i*2.1);const cx=r.x*W,w=r.w*W;
 const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,`rgba(200,150,90,${.2*fl})`);g.addColorStop(.6,`rgba(180,125,70,${.07*fl})`);g.addColorStop(1,'rgba(160,110,60,0)');
 x.fillStyle=g;x.beginPath();x.moveTo(cx-w,0);x.lineTo(cx+w,0);x.lineTo(cx+w*ABRE+H*INCL,H);x.lineTo(cx-w*ABRE+H*INCL,H);x.closePath();x.fill();
 destello(x,cx+8*INCL,8,t,i)})}
/* pequeño destello en lo alto de cada haz: titila a su aire, como la luz entre las rendijas */
function destello(x,px,py,t,i){const b=Math.max(0,Math.sin(t*.0011+i*2.3)*.6+Math.sin(t*.0039+i*5.1)*.4);const a=.25+.75*b*b;const r=70+40*b;
 // solo el efecto: un resplandor neblinoso cuyo origen queda oculto por encima del borde de la pantalla
 x.save();x.globalCompositeOperation='lighter';
 const g=x.createRadialGradient(px,py-26,0,px,py-26,r);g.addColorStop(0,`rgba(255,226,170,${.2*a})`);g.addColorStop(.45,`rgba(225,170,100,${.09*a})`);g.addColorStop(1,'rgba(200,140,80,0)');
 x.fillStyle=g;x.beginPath();x.arc(px,py-26,r,0,PI2);x.fill();x.restore()}
/* haz diagonal suave: de una esquina a la contraria */
function haz(x,x0,y0,x1,y1,ancho,rgb,a){const L=Math.hypot(x1-x0,y1-y0),ang=Math.atan2(y1-y0,x1-x0);x.save();x.translate(x0,y0);x.rotate(ang);x.scale(1,ancho/L);
 const g=x.createRadialGradient(0,0,0,0,0,L);g.addColorStop(0,`rgba(${rgb},${a})`);g.addColorStop(.45,`rgba(${rgb},${a*.35})`);g.addColorStop(1,`rgba(${rgb},0)`);x.fillStyle=g;x.beginPath();x.arc(0,0,L,0,PI2);x.fill();x.restore()}
/* luz de cada sección: arriba oscuro, la luz viene de su sitio y titila */
function luzSeccion(x,m,t){const D=Math.hypot(W,H);
 if(m==='par'){const fl=parp(t,0)+R(-.02,.02);
   const g=x.createRadialGradient(W/2,H*1.1,0,W/2,H*1.1,H*.65*fl);g.addColorStop(0,`rgba(255,150,50,${.42*fl})`);g.addColorStop(.35,`rgba(230,70,20,${.2*fl})`);g.addColorStop(1,'rgba(150,20,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}
 else if(m==='col'){const fl=parp(t,1);
   const g=x.createRadialGradient(W/2,-H*.08,0,W/2,-H*.08,H*.7*fl);g.addColorStop(0,`rgba(245,240,228,${.42*fl})`);g.addColorStop(.4,`rgba(215,205,185,${.1*fl})`);g.addColorStop(1,'rgba(200,190,170,0)');x.fillStyle=g;x.fillRect(0,0,W,H)}
 else if(m==='maz'){const fl=parp(t,2);haz(x,-W*.05,-H*.03,W,H,W*.7,'80,140,230',.5*fl);haz(x,0,0,W*.8,H*.7,W*.28,'150,195,255',.24*parp(t,5))}
 else if(m==='gru'){const fl=parp(t,3);haz(x,W*1.05,-H*.03,0,H,W*.5,'215,235,150',.26*fl);haz(x,W,0,W*.2,H*.75,W*.22,'240,250,190',.14*parp(t,6));
   const g=x.createLinearGradient(0,H,0,H*.6);g.addColorStop(0,'rgba(60,150,70,.16)');g.addColorStop(1,'rgba(60,150,70,0)');x.fillStyle=g;x.fillRect(0,H*.6,W,H*.4)}
 else if(m==='lis'){const fl=Math.max(.25,.55+(parp(t,4)-.78)*2.6);const g=x.createRadialGradient(W/2,H/2,Math.min(W,H)*.22,W/2,H/2,D*.62);g.addColorStop(0,'rgba(120,60,190,0)');g.addColorStop(.55,`rgba(120,60,190,${.14*fl})`);g.addColorStop(1,`rgba(160,90,235,${.75*fl})`);x.fillStyle=g;x.fillRect(0,0,W,H)}}
let entrada=0,cuadro=0,paso=1;
function bucle(t){if(!entrada)entrada=t;const quieto=modo!=='menu'&&t-entrada>10000;cuadro++;paso=quieto?2:1;if(quieto&&cuadro%2){requestAnimationFrame(bucle);return}
 xA.clearRect(0,0,W,H);xD.clearRect(0,0,W,H);
 if(modo==='menu')pintarRayos(xA,t);else luzSeccion(xA,modo,t);
 xA.globalCompositeOperation=xD.globalCompositeOperation='lighter';
 const T=tipos[modo],baja=modo==='menu'||modo==='maz'?1:1-.55*Math.min(1,Math.max(0,(t-entrada-10000)/3000));xA.globalAlpha=xD.globalAlpha=baja;
 if(T.cada&&!reduce)T.cada();const lim=Math.ceil(parts.length*(.5+.5*baja));for(let q=0;q<parts.length;q++){const p=parts[q];if(!reduce)T.mover(p);if(q<lim)T.pintar(p.front?xD:xA,p)}
 xA.globalAlpha=xD.globalAlpha=1;
 xA.globalCompositeOperation=xD.globalCompositeOperation='source-over';
 requestAnimationFrame(bucle)}
requestAnimationFrame(bucle);

/* ---------- Fondos ---------- */
const fondo=document.getElementById('fondo');
function pintarFondo(m){fondo.style.background=m==='menu'?'radial-gradient(ellipse at 50% 120%,rgba(110,70,35,.22),transparent 65%),#0d0906':S[m].bg}

/* ---------- Navegación ---------- */
let ocupado=false;

/* ---------- Sonido: grabaciones reales recortadas ---------- */
let AC=null,MAS=null,BUF={},sonOn=false;try{sonOn=localStorage.getItem('cm_sonido2')==='1'}catch(e){}
/* Botón del altavoz: los dos iconos están siempre en la página (ya cargados) y solo se enseña uno */
const bSon=document.getElementById('sonido');
bSon.innerHTML='<img class="son-on" src="iconos/sonido.webp" alt="" width="26" height="26"><img class="son-off" src="iconos/silencio.webp" alt="" width="26" height="26">';
function pintarBoton(){bSon.querySelector('.son-on').hidden=!sonOn;bSon.querySelector('.son-off').hidden=sonOn;bSon.setAttribute('aria-label',sonOn?'Silenciar':'Activar sonido')}
pintarBoton();
/* Los mp3 se bajan en cuanto la página está quieta (el service worker los guarda: la segunda vez es instantáneo).
   El navegador no deja sonar nada hasta el primer toque en la pantalla: en ese toque se enciende el audio. */
const NOMBRES=['boton','ambiente','blanco','azul','negro','rojo','verde','coro'],CRUDO={},DEC={};
function bajar(){NOMBRES.forEach(k=>{if(!CRUDO[k])CRUDO[k]=fetch('sonidos/'+k+'.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)})}
addEventListener('load',()=>setTimeout(bajar,300));
function crearAudio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'balanced'})}catch(e){return}
 MAS=AC.createGain();MAS.gain.value=sonOn?1:0;
 const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=80;hp.Q.value=.7;
 const lim=AC.createWaveShaper(),N=2048,cur=new Float32Array(N);for(let i=0;i<N;i++){const x=i/(N-1)*2-1,a=Math.abs(x);cur[i]=a<.7?x:Math.sign(x)*(.7+.28*Math.tanh((a-.7)/.28))}lim.curve=cur;lim.oversample='none';
 MAS.connect(hp).connect(lim).connect(AC.destination);
 bajar();
 // cada sonido se puede usar en cuanto está listo, sin esperar a los demás
 NOMBRES.forEach(k=>{DEC[k]=CRUDO[k].then(ab=>ab?new Promise(ok=>AC.decodeAudioData(ab,ok,()=>ok(null))):null).then(b=>{if(b)BUF[k]=b;return b})});
 DEC.ambiente.then(b=>{if(b)fondo_()});
 if(document.hidden)AC.suspend();}
/* encender el audio: solo funciona dentro de un toque (o si el navegador ya lo permite) */
function despertar(){crearAudio();if(AC&&sonOn&&!document.hidden&&AC.state!=='running')AC.resume().catch(()=>{})}
['pointerup','touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,despertar,{capture:true,passive:true}));
if(sonOn)despertar();   // por si el navegador deja sonar sin tocar (app muy usada)
/* al salir de la app (WhatsApp, pantalla bloqueada…) se calla; al volver, sigue */
document.addEventListener('visibilitychange',()=>{if(!AC)return;if(document.hidden)AC.suspend().catch(()=>{});else if(sonOn)AC.resume().catch(()=>{})});
addEventListener('pagehide',()=>{if(AC)AC.suspend().catch(()=>{})});
function tocar(k,vol=1,cuando=0){if(!AC||!BUF[k])return null;const s=AC.createBufferSource(),g=AC.createGain();s.buffer=BUF[k];g.gain.value=vol;s.connect(g).connect(MAS);s.start(AC.currentTime+cuando);return{s,g}}
/* si el sonido aún se está preparando, espera un poco; si tarda más de un segundo, mejor no sonar que sonar tarde */
function cuandoListo(k,fn){if(BUF[k])return fn();if(!DEC[k])return;let hecho=false;DEC[k].then(b=>{if(b&&!hecho){hecho=true;fn()}});setTimeout(()=>{hecho=true},1000)}
/* fondo: ambiente muy bajo en bucle y, de vez en cuando, el coro */
function fondo_(){const a=tocar('ambiente',0);if(!a)return;a.s.loop=true;a.g.gain.setValueAtTime(0,AC.currentTime);a.g.gain.linearRampToValueAtTime(.8,AC.currentTime+6);
 if(sonOn)DEC.coro.then(b=>{if(b&&sonOn)coroYa(.3)})}
let tCoro=null,ultCoro=-99;function coroYa(d=0){if(!AC)return;clearTimeout(tCoro);if(AC.currentTime-ultCoro>3&&tocar('coro',1.1,d))ultCoro=AC.currentTime;(function sig(){tCoro=setTimeout(()=>{if(AC&&sonOn&&!document.hidden)tocar('coro',1.1);sig()},R(42000,55000))})()}
const SONIDO={col:'blanco',maz:'azul',lis:'negro',par:'rojo',gru:'verde'};
const VOL={boton:.5,blanco:.42,azul:1.3,negro:.88,rojo:.7,verde:.5};
function sonar(k){if(!AC||!sonOn)return;cuandoListo(k,()=>tocar(k,VOL[k]??1))}
/* al tocar: piedra-runa y, si hace más de un minuto que no entrabas, la atmósfera de la sección */
/* Reglas (Miguel):
   - Al entrar: suena la atmósfera de esa sección, salvo que haya sonado hace menos de un minuto.
     Entrar en otra sección distinta sí suena (es otro sonido).
   - Al salir: suena (al 60 %) solo si has estado dentro un minuto o más.
   - La piedra de los botones suena siempre.
   - Si empieza una atmósfera y aún suena otra, la anterior se apaga en un momento, para que no se amontonen. */
const ESPERA=60000,ultimaVez={};let entradaEn=0,atmos=null;
function atmosfera(k,factor=1){const n=SONIDO[k];if(!n||!AC||!sonOn)return;cuandoListo(n,()=>{
 if(atmos){try{atmos.g.gain.setTargetAtTime(0,AC.currentTime,.12);atmos.s.stop(AC.currentTime+.6)}catch(e){}}
 atmos=tocar(n,(VOL[n]??1)*factor)})}
document.addEventListener('click',e=>{const a=e.target.closest('.op');if(!a)return;despertar();
 sonar('boton');const k=a.getAttribute('href').slice(1),ahora=Date.now();entradaEn=ahora;
 if(SONIDO[k]&&ahora-(ultimaVez[k]||0)>=ESPERA){ultimaVez[k]=ahora;atmosfera(k)}},true);
document.addEventListener('click',e=>{if(!e.target.closest('.volver'))return;const k=modo,dentro=Date.now()-entradaEn;despertar();
 sonar('boton');if(dentro>=ESPERA)atmosfera(k,.6)},true);
bSon.addEventListener('click',()=>{bSon.classList.add('toque');setTimeout(()=>bSon.classList.remove('toque'),350);
 sonOn=!sonOn;try{localStorage.setItem('cm_sonido2',sonOn?'1':'0')}catch(e){}pintarBoton();
 despertar();if(!AC)return;
 MAS.gain.setTargetAtTime(sonOn?1:0,AC.currentTime,.1);
 if(sonOn){sonar('boton');cuandoListo('coro',()=>coroYa(.15))}
 else{clearTimeout(tCoro);setTimeout(()=>{if(!sonOn&&AC)AC.suspend().catch(()=>{})},500)}});   // apagado: el audio se para del todo

let pant='';
function mostrar(m){document.querySelectorAll('.pantalla').forEach(p=>p.classList.toggle('activa',p.id==='p-'+m));pant=m;const cab=document.querySelector('#p-'+m+' .cab');if(cab)cab.append(bSon);modo=m==='entrar'?'menu':m;entrada=0;pintarFondo(modo);poblar(modo);if(window.alMostrar)alMostrar(m)}
async function ir(m){if(ocupado||m===pant)return;ocupado=true;
 mostrar(m);await new Promise(r=>setTimeout(r,250));
 ocupado=false}
function ruta(){if(window.puedeEntrar&&!puedeEntrar())return ir('entrar');const m=(location.hash||'#menu').slice(1);ir(S[m]?m:'menu')}
addEventListener('hashchange',ruta);
pintarFondo('menu');poblar('menu');   // la primera pantalla la decide coleccion.js (entrar o el santuario)
