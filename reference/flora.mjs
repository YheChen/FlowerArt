const GA=2.399963;
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
// width profiles, u: 0 base .. 1 tip
const P={
 round:u=>Math.pow(Math.sin(Math.PI*Math.min(1,.12+.80*u)),.6)*(u>.9?Math.sqrt(Math.max(0,1-((u-.9)/.1)**2))*.65+.35:1),
 pointed:u=>Math.pow(Math.sin(Math.PI*Math.pow(.06+.94*u,.85)),.85),
 cup:u=>Math.pow(Math.sin(Math.PI*(.18+.80*u)),.7),
 strap:u=>Math.min(1,.45+u*2)*Math.sqrt(Math.max(0,1-Math.pow(u,7))),
};
export class Mesh{constructor(){this.p=[];this.c=[];this.id=[];this.n=0;this.ids=1;this.head=0;this.hd=[]}
 tri(a,b,c,ca,cb,cc,id){this.p.push(...a,...b,...c);this.c.push(...ca,...cb,...cc);this.id.push(id);this.hd.push(this.head);this.n++}
 grid(f,nu,nv){const id=this.ids++;const g=[];for(let i=0;i<=nu;i++){const r=[];for(let j=0;j<=nv;j++)r.push(f(i/nu,j/nv*2-1));g.push(r)}
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=g[i][j],b=g[i+1][j],c=g[i+1][j+1],d=g[i][j+1];this.tri(a.p,b.p,c.p,a.c,b.c,c.c,id);this.tri(a.p,c.p,d.p,a.c,c.c,d.c,id)}}}
// one petal: spine angle goes a0->a1 (radians from horizontal), wrapped round the axis by `wrap`
export function petal(m,xf,o){if(m.bloom<1){const b=m.bloom??1;o={...o,a0:1.45+(o.a0-1.45)*b,a1:1.62+(o.a1-1.62)*b,L:o.L*(.72+.28*b)}}const N=o.nu||10,K=24;
 const rs=[o.r0||0],ys=[o.y0||0];for(let k=0;k<K;k++){const u=(k+.5)/K,e=o.ease||1,a=o.a0+(o.a1-o.a0)*Math.pow(u,e);rs.push(rs[k]+Math.cos(a)*o.L/K);ys.push(ys[k]+Math.sin(a)*o.L/K)}
 m.grid((u,v)=>{const k=Math.min(K-1,Math.floor(u*K)),t=u*K-k;let r=rs[k]+(rs[k+1]-rs[k])*t,y=ys[k]+(ys[k+1]-ys[k])*t;
  const s=v*o.W*.5*P[o.prof](u);const ruf=(o.ruf||0)*u*u*Math.sin(v*(o.rf||5)+o.ph);
  const an=o.a0+(o.a1-o.a0)*Math.pow(u,o.ease||1);r-=Math.sin(an)*ruf;y+=Math.cos(an)*ruf - (o.notch||0)*u*u*u*(1-Math.abs(v))**2 + (o.cup||0)*v*v*u;
  let x,z;if(o.wrap>0){const R=Math.max(Math.abs(r),o.minR||.06)/o.wrap,q=s/R;x=r-R*(1-Math.cos(q));z=R*Math.sin(q)}else{x=r;z=s}
  const c=Math.cos(o.th),sn=Math.sin(o.th);return{p:xf([x*c-z*sn,y,x*sn+z*c]),c:o.col(u,v)}},N,o.nv||8)}
const ball=(m,xf,c,r,col,sy=1,n=6)=>m.grid((u,v)=>{const a=u*Math.PI,b=v*Math.PI;return{p:xf([c[0]+r*Math.sin(a)*Math.cos(b),c[1]+r*sy*Math.cos(a),c[2]+r*Math.sin(a)*Math.sin(b)]),c:col}},n,n+2);
const pal=(a,b)=>[hex(a),hex(b)];
export const S={
 rose(m,xf,[d,l],R){const n=26;for(let i=0;i<n;i++){const t=i/(n-1);const j=(R()-.5);
   petal(m,xf,{th:i*GA+j*.2,r0:.015+.12*t,y0:.06-.10*t,L:.50+.18*t,W:.42+.62*t,prof:'round',a0:1.45-.75*t,a1:1.75-1.65*t*t,ease:1.6,wrap:1-.45*t,minR:.07,ruf:.015+.03*t,rf:4,ph:R()*6,
   col:(u,v)=>mix(d,l,Math.min(1,.10+.35*t+.60*u*u*(.6+.4*t)))})}},
 peony(m,xf,[d,l],R){const n=54;for(let i=0;i<n;i++){const t=i/(n-1);
   petal(m,xf,{th:i*GA+(R()-.5)*.7,r0:.02+.10*t,y0:.05-.12*t,L:(.40+.32*t)*(.88+.24*R()),W:.30+.50*t,prof:'round',a0:1.35-1.05*t,a1:(1.95-1.15*t)+(R()-.5)*.5,ease:.9,wrap:.85-.3*t,minR:.10,ruf:.05+.03*(1-t),rf:7,ph:R()*6,notch:.10,nu:8,
   col:(u,v)=>mix(d,l,Math.min(1,.05+.95*Math.pow(u,1.3)))})}},
 tulip(m,xf,[d,l],R){for(let i=0;i<6;i++){const o=i>2?1:0;
   petal(m,xf,{th:i*2.0944+(o?1.047:0),r0:.03,y0:-.30,L:1.02,W:.66,prof:'cup',a0:.25+.1*(1-o),a1:1.95-.18*o,ease:.42,wrap:.92,minR:.10,ruf:.012,rf:3,ph:i,nu:14,nv:10,
   col:(u,v)=>mix(mix(d,l,Math.pow(Math.abs(v),1.6)*.7+u*.3),[.95,.85,.35],Math.max(0,.35-u*2.2))})}},
 lily(m,xf,[d,l],R){for(let i=0;i<6;i++){const o=i%2;
   petal(m,xf,{th:i*1.0472,r0:.03,y0:-.22-.02*o,L:1.12,W:o?.34:.46,prof:'pointed',a0:1.25,a1:-.95,ease:1.15,wrap:.25,cup:.10,ruf:.03,rf:5,ph:i,nu:16,nv:10,
   col:(u,v)=>{let c=mix(d,l,Math.min(1,Math.abs(v)*1.0+.05));if(u<.62&&u>.15&&Math.sin(u*47+i)*Math.sin(v*9+u*21)>.62)c=mix(c,[.35,.05,.12],.75);return u<.2?mix([.6,.8,.3],c,u*5):c}})}
  for(let i=0;i<6;i++){const a=i*1.0472+.5;petal(m,xf,{th:a,r0:.01,y0:-.1,L:.62,W:.03,prof:'strap',a0:1.4,a1:.7,wrap:0,ph:0,nu:5,nv:1,col:()=>[.75,.85,.5]});ball(m,xf,[Math.cos(a)*.29,.44,Math.sin(a)*.29],.05,[.62,.27,.08],.6,4)}},
 sunflower(m,xf,[d,l],R){for(let i=0;i<34;i++){const o=i%2;petal(m,xf,{th:i*Math.PI*2/34+(R()-.5)*.08,r0:.30,y0:-.02*o,L:.50+.10*R(),W:.20,prof:'pointed',a0:.35-.3*o,a1:-.05+(R()-.5)*.5,wrap:0,cup:.05,ph:0,nu:7,nv:4,col:(u,v)=>mix(d,l,u*.8+.2*Math.abs(v))})}
  for(let i=0;i<150;i++){const r=.345*Math.sqrt(i/150),a=i*GA;ball(m,xf,[r*Math.cos(a),.07-.25*r*r,r*Math.sin(a)],.027,i<50?[.42,.42,.12]:i%3?[.32,.17,.06]:[.58,.34,.10],1,3)}},
 daisy(m,xf,[d,l],R){for(let i=0;i<22;i++)petal(m,xf,{th:i*Math.PI*2/22,r0:.13,y0:0,L:.50,W:.15,prof:'strap',a0:.35,a1:-.25+(R()-.5)*.3,wrap:0,cup:.03,ph:0,nu:7,nv:4,col:(u,v)=>mix(d,l,.3+.7*u)});
  for(let i=0;i<60;i++){const r=.16*Math.sqrt(i/60),a=i*GA;ball(m,xf,[r*Math.cos(a),.07-1.5*r*r,r*Math.sin(a)],.022,i%2?[1,.8,.15]:[.85,.55,.05],1,3)}},
};
export const C={red:pal('#7d0618','#ff5468'),blush:pal('#d8527f','#ffe3ea'),white:pal('#c9b89a','#fffdf4'),coral:pal('#d6402b','#ffb38f'),yellow:pal('#e08a00','#ffe45c'),purple:pal('#5a2391','#d3a2ff'),pink:pal('#c21f68','#ffb6d3')};
export function frame(d,pos,s){let u=d;let a=Math.abs(u[1])>.95?[1,0,0]:[0,1,0];let x=[a[1]*u[2]-a[2]*u[1],a[2]*u[0]-a[0]*u[2],a[0]*u[1]-a[1]*u[0]];const l=Math.hypot(...x);x=x.map(q=>q/l);const z=[x[1]*u[2]-x[2]*u[1],x[2]*u[0]-x[0]*u[2],x[0]*u[1]-x[1]*u[0]];
 return p=>[pos[0]+s*(p[0]*x[0]+p[1]*u[0]+p[2]*z[0]),pos[1]+s*(p[0]*x[1]+p[1]*u[1]+p[2]*z[1]),pos[2]+s*(p[0]*x[2]+p[1]*u[2]+p[2]*z[2])]}
function tube(m,a,b,r,col){const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],L=Math.hypot(...d);const f=frame(d.map(q=>q/L),a,1);m.grid((u,v)=>({p:f([r*Math.cos(v*Math.PI),u*L,r*Math.sin(v*Math.PI)]),c:col}),4,6)}
const SC={rose:.80,peony:.80,tulip:.72,lily:.72,sunflower:.74,daisy:.68};
const cl=x=>Math.max(0,Math.min(1,x)),ss=x=>{x=cl(x);return x*x*(3-2*x)};
// open: 0 = sealed parcel, 1 = fully presented bouquet
export function bouquet(items,msg,open=1){const m=new Mesh();m.bloom=ss((open-.45)/.55);const sq=.62+.38*ss((open-.3)/.6);const R=rng(7),n=items.length,B=[0,-1.55,0];
 for(let i=0;i<n;i++){const t=(i+.35)/n,ph=Math.acos(1-t*.93),a=i*GA;const d=[Math.sin(ph)*Math.cos(a),Math.cos(ph),Math.sin(ph)*Math.sin(a)];const rad=n<5?.75:1.05;
  const pos=[d[0]*rad*1.05*sq,d[1]*rad*.80*sq-.05,d[2]*rad*1.05*sq];const dir=[d[0],d[1]+.35,d[2]];const l=Math.hypot(...dir);const u=dir.map(q=>q/l);
  m.head=i+1;S[items[i][0]](m,frame(u,pos,SC[items[i][0]]),C[items[i][1]],R);m.head=0;tube(m,[pos[0]-u[0]*.1,pos[1]-u[1]*.1,pos[2]-u[2]*.1],B,.03,[.25,.5,.2]);tube(m,B,[-d[0]*.32,-2.35-R()*.2,-d[2]*.32],.035,[.3,.55,.22])}
 for(let i=0;i<16;i++){const a=i*GA+.4,e=.15+.35*R();const d=[Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)];petal(m,frame([0,1,0],[0,-.55,0],1),{th:a,r0:.5,y0:0,L:1.12,W:.40,prof:'pointed',a0:.7,a1:-.35+R()*.4,wrap:0,cup:.12,ph:0,nu:10,nv:6,col:(u,v)=>Math.abs(v)<.12?[.55,.75,.4]:mix([.10,.30,.13],[.35,.62,.28],u*.6+.4*Math.abs(Math.sin(u*22-Math.abs(v)*5)))})}
 for(let i=0;i<60;i++){const a=i*GA,ph=.25+1.25*R(),r=(1.5+.18*R())*sq*(open<1?.93:1);ball(m,p=>p,[Math.sin(ph)*Math.cos(a)*r,Math.cos(ph)*r*.95-.05,Math.sin(ph)*Math.sin(a)*r],.03,[1,1,.96],1,3)}
 const GORES=12;for(let g=0;g<GORES;g++){const k=ss((open*1.5-.5*((g*5)%GORES)/GORES));   // petals of paper open one after another
  m.grid((u,v)=>{const a=(g+.5+v*.5)*Math.PI*2/GORES;
   const rO=.17+1.02*Math.pow(u,.9)+.05*u*Math.sin(a*14),yO=-1.55+1.12*u+.10*u*Math.sin(a*5+1);
   const rC=u<.5?.17+1.18*Math.sin(u*Math.PI):(.10+1.25*Math.pow(Math.max(0,Math.cos((u-.5)*Math.PI)),.8))+.03*Math.sin(a*12),yC=-1.55+3.25*Math.pow(u,1.05);
   const mid=Math.sin(k*Math.PI)*.55*u*u;const r=rC+(rO-rC)*k+mid,y=yC+(yO-yC)*k;
   return{p:[r*Math.cos(a),y,r*Math.sin(a)],c:mix([.62,.44,.27],[.93,.78,.58],.25+.75*u*(.75+.25*Math.abs(v)))}},18,10)}
 m.grid((u,v)=>{const a=v*Math.PI,r=.20+.025*Math.sin(u*Math.PI)+.0;return{p:[r*Math.cos(a),-1.63+.17*u,r*Math.sin(a)],c:[.85,.15,.28]}},4,24);
 if(msg&&open>=1){const id=m.ids,hw=.86,hh=.52,yc=-1.12,z0=-1.32;m.grid((u,v)=>({p:[v*hw,yc-hh+u*2*hh,z0],c:[1,.95,.86]}),2,2);const lines=msg.split('\n');m.card={id,n:[0,0,-1],lines,at:s=>[s*hw,yc,z0]}}
 return m}
export function bare(sp,c){const m=new Mesh();S[sp](m,frame(sp==='tulip'?[.12,.95,.28]:[.1,.50,.86],[0,0,0],1.9),C[c],rng(3));return m}
