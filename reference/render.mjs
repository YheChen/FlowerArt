import fs from'fs';const G=JSON.parse(fs.readFileSync(new URL('./glyphs.json',import.meta.url)));
const SX=2,SY=4;const mx=Math.max(...G.flat());const GN=G.map(g=>g.map(v=>v/mx));
const SET=" .'`,:;-~_^\"/\\|()<>+=*ovxczsXYO0#%&8@$MW";const IDX=[...SET].map(c=>c.charCodeAt(0)-32);
const cache=new Int16Array(8**8).fill(-1);
const ALT=[];
function pick(v,h){let k=0;for(let i=0;i<8;i++)k=k*8+Math.min(7,Math.round(v[i]*7));let r=cache[k];if(r>=0)return ALT[r*3+h%3];const ds=[];for(const g of IDX){let d=0;for(let i=0;i<8;i++){const e=GN[g][i]-v[i];d+=e*e}ds.push([d,g])}ds.sort((a,b)=>a[0]-b[0]);r=ALT.length/3;const lim=ds[0][0]*1.25+.03;for(let i=0;i<3;i++)ALT.push(ds[i][0]<=lim?ds[i][1]:ds[0][1]);cache[k]=r;return ALT[r*3+h%3]}
const OX=[1,-1,0,0,4,-4,0,0,3,-3,3,-3],OY=[0,0,1,-1,0,0,7,-7,5,5,-5,-5];
export function render(m,cols,rows,yaw,o={}){const W=cols*SX,H=rows*SY,zb=new Float32Array(W*H).fill(-1e9),lum=new Float32Array(W*H),col=new Float32Array(W*H*3),idb=new Int32Array(W*H),hb=new Int16Array(W*H);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),pt=o.pitch??.22,cp=Math.cos(pt),sp=Math.sin(pt),D=9,zoom=o.zoom||1,oy=o.oy||0;const px=H/4.4*zoom*D;const asp=.5*SY/SX/1; // cell is 1:2
 const kx=px*(SX/SY)*2; // cells are twice as tall as wide
 const n=m.n,q=new Float64Array(9),X=new Float64Array(3),Y=new Float64Array(3);const Ld=[-.45,.72,.53];
 for(let t=0;t<n;t++){for(let k=0;k<3;k++){const x=m.p[t*9+k*3],y=m.p[t*9+k*3+1]+oy,z=m.p[t*9+k*3+2];q[k*3]=x*cy+z*sy;const zz=-x*sy+z*cy;q[k*3+1]=y*cp-zz*sp;q[k*3+2]=y*sp+zz*cp}
  let nx=(q[4]-q[1])*(q[8]-q[2])-(q[5]-q[2])*(q[7]-q[1]),ny=(q[5]-q[2])*(q[6]-q[0])-(q[3]-q[0])*(q[8]-q[2]),nz=(q[3]-q[0])*(q[7]-q[1])-(q[4]-q[1])*(q[6]-q[0]);const l=Math.hypot(nx,ny,nz)||1;if(nz<0){nx=-nx;ny=-ny;nz=-nz}
  const df=(nx*Ld[0]+ny*Ld[1]+nz*Ld[2])/l;const L=.30+.70*Math.max(0,df*.75+.25);
  for(let k=0;k<3;k++){const w=1/(D-q[k*3+2]);X[k]=W/2+q[k*3]*w*kx;Y[k]=H/2-q[k*3+1]*w*px}
  const ar=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]);if(Math.abs(ar)<1e-6)continue;
  const x0=Math.max(0,Math.floor(Math.min(X[0],X[1],X[2]))),x1=Math.min(W-1,Math.ceil(Math.max(X[0],X[1],X[2]))),y0=Math.max(0,Math.floor(Math.min(Y[0],Y[1],Y[2]))),y1=Math.min(H-1,Math.ceil(Math.max(Y[0],Y[1],Y[2])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const fx=x+.5,fy=y+.5;const b=((fx-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(fy-Y[0]))/ar,c=((X[1]-X[0])*(fy-Y[0])-(fx-X[0])*(Y[1]-Y[0]))/ar,a=1-b-c;if(a<-.001||b<-.001||c<-.001)continue;
   const z=a*q[2]+b*q[5]+c*q[8],i=y*W+x;if(z>zb[i]){zb[i]=z;idb[i]=m.id[t];hb[i]=m.hd[t];lum[i]=L;for(let k=0;k<3;k++)col[i*3+k]=a*m.c[t*9+k]+b*m.c[t*9+3+k]+c*m.c[t*9+6+k]}}}
 // ambient occlusion + seams, both from the z/id buffers
 const out=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!idb[i])continue;let L=lum[i];let occ=0,seam=0;
   for(let e=0;e<12;e++){const dx=OX[e],dy=OY[e],far=e>3;const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X;const dz=zb[j]-zb[i];if(far){if(dz>.02)occ+=Math.min(1,dz*6)*(hb[j]!==hb[i]?1.7:1)}else if(idb[j]!==idb[i]&&dz>.012)seam=1}
   L*=Math.max(.12,1-.075*occ);if(seam)L*=.12;const cl=.3*col[i*3]+.59*col[i*3+1]+.11*col[i*3+2];out[i]=Math.min(1,1.15*Math.pow(L,1.35)*(.70+.5*cl))}
 const chars=[],cc=new Uint8Array(cols*rows*3);const v=new Float32Array(8);
 for(let r=0;r<rows;r++){let s='';for(let c=0;c<cols;c++){let w=0,R=0,g=0,b=0,mxv=0,hi=0;for(let j=0;j<SY;j++)for(let i=0;i<SX;i++){const k=(r*SY+j)*W+c*SX+i;const L=out[k];v[j*2+i]=L;if(idb[k]){w+=L;R+=col[k*3]*L;g+=col[k*3+1]*L;b+=col[k*3+2]*L;mxv=Math.max(mxv,L);hi++}}
   if(!hi){s+=' ';continue}for(let i=0;i<8;i++)v[i]=Math.pow(v[i]/mxv,1.8)*Math.pow(mxv,1.15);
   let ch=pick(v,(r*7+c*13+(r*c>>2))>>>0);if(ch===0)ch=14;s+=String.fromCharCode(32+ch);const e=.62+.75*(w/hi);const o3=(r*cols+c)*3;cc[o3]=Math.min(255,R/w*e*255);cc[o3+1]=Math.min(255,g/w*e*255);cc[o3+2]=Math.min(255,b/w*e*255)}chars.push(s)}
 if(o.card){const k=o.card,proj=p=>{const x=p[0]*cy+p[2]*sy,y=p[1]+oy,z=-p[0]*sy+p[2]*cy;const Y=y*cp-z*sp,Z=y*sp+z*cp,w=1/(D-Z);return[(W/2+x*w*kx)/SX,(H/2-Y*w*px)/SY]};
  const nz=k.n[0]*-sy+k.n[2]*cy;if(nz>.35){const facing=nz>.8;k.lines.forEach((ln,i)=>{const[cx,ry]=proj(k.at(0));const r=Math.round(ry-(k.lines.length-1)/2+i);if(r<0||r>=rows)return;const t=facing?ln:'~'.repeat(Math.max(0,Math.round(ln.length*nz*.8)));const c0=Math.round(cx-t.length/2);const a=[...chars[r]];
   for(let q=0;q<t.length;q++){const c=c0+q;if(c<0||c>=cols||idb[(r*SY+2)*W+c*SX]!==k.id||t[q]===' ')continue;a[c]=t[q];cc.set([60,28,40],(r*cols+c)*3)}chars[r]=a.join('')})}
  k.bg=new Uint8Array(cols*rows);for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)k.bg[r*cols+c]=idb[(r*SY+2)*W+c*SX]===k.id&&nz>0?1:0}
 return{chars,cc,cols,rows,bg:o.card?[...o.card.bg]:null}}
