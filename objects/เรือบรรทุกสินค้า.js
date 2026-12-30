/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน — ใช้สถานะและตัวแปรร่วมจากแผนที่เดิม */
export function*open(t){
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน */
function e(){if(t.cargoLanes=[],t.cargoBoot=!0,!t.cargoPath)return;const e=t.cargoPath.getLength(),o=t.cargoStart*e+20;for(const n of[1,-1]){const r=[];for(let a=-t.runLength;a<=t.runLength;a+=2){const g=(o+a)/e,i=t.cargoPath.getPointAt(g),c=t.cargoPath.getPointAt(g+.008).sub(t.cargoPath.getPointAt(g-.008)).normalize();r.push(i.addScaledVector(new t.THREE.Vector3(-c.z,0,c.x),1.32*n))}const a=new t.THREE.CatmullRomCurve3(r);a.arcLengthDivisions=700,t.cargoLanes.push(a)}}Object.defineProperties(t,{at:{get:()=>a},sailing:{get:()=>n},buildLanes:{get:()=>e,set:t=>{e=t}},updateCargo:{get:()=>r,set:t=>{r=t}}}),yield;const o=(e,o,n)=>{e.dir=n,e.s=o,e.age=0,e.path=t.cargoLanes[n>0?0:1],e.g.visible=!0,t.varyCargo(e.g,n)},n=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp((e.s+t.speed*o*e.dir+t.runLength)/(2*t.runLength),0,1));function r(e,n,r){if(!t.cargoLanes.length)return;const a=2===t.loadLevel?3:r?5:6;if(n&&t.cargoBoot&&!t.draining.length){t.cargoBoot=!1;for(let e=0;e<a;e++)o(t.cargoFleet[e],[16,-22,-100,94,132,-138][e],e%2?-1:1)}for(const o of t.cargoFleet){if(!o.g.visible)continue;o.s+=t.speed*o.dir*e,o.age+=e;const n=t.runLength-o.s*o.dir;t.placeBoat(o.g,o.path,t.THREE.MathUtils.clamp((o.s+t.runLength)/(2*t.runLength),0,1),o.dir),o.renderAlpha=Math.min(o.age/3,n/(5*t.speed)),n<=0?(o.g.visible=!1,o.dir=-o.dir):t.boatMoving=!0}if(n||t.cargoFleet.some(t=>t.g.visible)||(t.cargoBoot=!0),!n||t.draining.length||t.cargoBoot)return;const g=t.cargoFleet.filter(t=>t.g.visible);if(g.length>=a)return;const i=t.cargoFleet.find(t=>!t.g.visible);for(const e of[i.dir||1,-(i.dir||1)])if(g.every(o=>o.dir!==e||t.runLength+o.s*e>94)){o(i,-e*t.runLength,e),t.placeBoat(i.g,i.path,e>0?0:1,e),i.renderAlpha=0,t.fadeObject(i.g,0);break}}const a=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp(o/e.duration,0,1))}
/* ระบบสร้างโมเดลเรือบรรทุกสินค้า 3 ตระกูล 5 แบบ สินค้าผ้าใบ สปอร์ตไลท์ผิวน้ำจากแกนเลนส์จริง และไฟยอดเสาสีแดง — แยกออกจากบล็อกเดินเรืออย่างสมบูรณ์ */
import{level as centralTier}from"../core/ระบบผู้คน.js";
/* พารามิเตอร์อ้างอิงสปอร์ตไลท์ (ใช้สีแสงกลางจากระบบแสง #ffdfa6 และระยะอ้างอิงความยาวเรือ 1.6 เท่า รอปรับหากต้องการค่าอื่น) */
const CARGO_LAMP_CFG={colorHex:"#ffdfa6",targetHullLengths:1.6,spreadRad:.14,hullLength:3.8};
const CARGO_PRESETS=[
{id:"traditional",family:"A",searchlights:3,crane:!1,balcony:!1,canopy:!1,lifebuoys:0,dish:!1,deck:[-.44,1.22],cargoW:.5,cargoX:0,roofY:.76,radar:[0,.76,-1.04],mast:[-.22,.76,-1.42],beacon:[.2,1.06,-1.36],lampsZ:-.55,lampsX:[-.21,0,.21]},
{id:"crane",family:"A",searchlights:4,crane:!0,balcony:!1,canopy:!1,lifebuoys:0,dish:!0,deck:[-.48,1.22],cargoW:.4,cargoX:-.04,roofY:.76,radar:[0,.76,-1.06],mast:[-.22,.76,-1.44],beacon:[.2,1.06,-1.4],lampsZ:-.61,lampsX:[-.24,-.08,.08,.24]},
{id:"residential",family:"B",searchlights:3,crane:!1,balcony:!0,canopy:!1,lifebuoys:2,dish:!1,deck:[-.3,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.84],mast:[-.22,.78,-1.22],beacon:[.2,1.08,-1.16],lampsZ:-.37,lampsX:[-.21,0,.21]},
{id:"covered_residential",family:"B",searchlights:4,crane:!1,balcony:!0,canopy:!0,lifebuoys:3,dish:!0,deck:[-.28,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.8],mast:[-.22,.78,-1.2],beacon:[.2,1.08,-1.14],lampsZ:-.35,lampsX:[-.24,-.08,.08,.24]},
{id:"long_classic",family:"C",searchlights:3,crane:!1,balcony:!0,canopy:!0,lifebuoys:1,dish:!1,deck:[-.18,1.22],cargoW:.5,cargoX:0,roofY:.67,radar:[0,.67,-.56],mast:[-.2,.67,-.84],beacon:[.19,.96,-.8],lampsZ:-.25,lampsX:[-.19,0,.19]}
];
/* ชุดสีกลมกลืนจากโทนเรือแม่น้ำโขงเดิม ไม่สุ่มแยกทีละหน้า */
const CARGO_THEMES=[
{hull:7496792,trim:9986362,deck:9270867,cabin:15196105,roof:15262153,glass:3690844,rail:12306371,canopy:4683148,tarps:[4414284,4683148,6651509]},
{hull:5721417,trim:8152399,deck:8812390,cabin:14867918,roof:14276048,glass:3557204,rail:11775658,canopy:6647929,tarps:[4683148,6647929,9140570]},
{hull:6835018,trim:9202745,deck:9270867,cabin:15262153,roof:14013636,glass:3690844,rail:12306371,canopy:3574632,tarps:[6651509,4414284,6647929]},
{hull:6248276,trim:8812390,deck:8419697,cabin:14933460,roof:14605012,glass:3425099,rail:11907245,canopy:4427436,tarps:[9140570,4683148,4414284]}
];
/* ตัวสุ่มแบบมีเมล็ดแยกเฉพาะงานตกแต่ง ไม่แตะ Math.random ของระบบเดินเรือ */
function cargoRng(seed){let s=(seed>>>0)||1;return()=>(s=(s+1831565813)>>>0,s=Math.imul(s^s>>>15,1|s),s^=s+Math.imul(s^s>>>7,61|s),((s^s>>>14)>>>0)/4294967296)}
/* ตัวสร้างเรขาคณิตทึบแบบ FrontSide รองรับทั้งสามเหลี่ยมแท้ (tri) และสี่เหลี่ยม (face) ไม่มีสามเหลี่ยมพื้นที่ศูนย์ */
function cargoGeomBuilder(T){
const pos=[],col=[],c=new T.Color;
function tri(hex,p0,p1,p2){c.setHex(hex);for(const p of[p0,p1,p2])pos.push(p[0],p[1],p[2]),col.push(c.r,c.g,c.b)}
function face(hex,p0,p1,p2,p3){tri(hex,p0,p1,p2),tri(hex,p0,p2,p3)}
function box(hex,x,y,z,w,h,d,rot=0){
const s=Math.sin(rot),cs=Math.cos(rot),p=[];
for(let i=0;i<8;i++){const dx=(1&i?.5:-.5)*w,dy=(2&i?.5:-.5)*h;p.push([x+dx*cs-dy*s,y+dx*s+dy*cs,z+(4&i?.5:-.5)*d])}
for(const[a,b,e,f]of[[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])face(hex,p[a],p[b],p[e],p[f])
}
function geometry(){const g=new T.BufferGeometry;return g.setAttribute("position",new T.Float32BufferAttribute(pos,3)),g.setAttribute("color",new T.Float32BufferAttribute(col,3)),g.computeVertexNormals(),g}
return{tri,face,box,geometry}
}
const cargoCache=new WeakMap;
function getCargoAssets(o){
let c=cargoCache.get(o);if(c)return c;
const T=o.THREE;
/* ใช้วัสดุทึบ FrontSide และ depthWrite ปกติทุกชิ้น ไม่ใช้โหมดสองหน้ากลบความผิดพลาดของหน้าเรขาคณิต */
const mat=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0}),tarpBase=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0});
/* เรขาคณิตก้อนสินค้าผ้าใบ Low-Poly ทรงจั่วลาด หน้าปกติชี้ถูกต้องออกด้านนอกทุกด้าน */
const tb=cargoGeomBuilder(T);
{const hw=.5,h0=0,h1=.15,h2=.22,z0=-.5,z1=.5,zi=-.44,zj=.44,x1=.36;
tb.face(15132390,[hw,h0,z0],[-hw,h0,z0],[-hw,h1,zi],[hw,h1,zi]);
tb.face(14474460,[-hw,h0,z1],[hw,h0,z1],[hw,h1,zj],[-hw,h1,zj]);
tb.face(15790320,[-hw,h0,z0],[-hw,h0,z1],[-hw,h1,zj],[-hw,h1,zi]);
tb.face(14737632,[hw,h0,z1],[hw,h0,z0],[hw,h1,zi],[hw,h1,zj]);
tb.face(16777215,[-hw,h1,zi],[-hw,h1,zj],[-x1,h2,zj],[-x1,h2,zi]);
tb.face(16119285,[x1,h2,zi],[x1,h2,zj],[hw,h1,zj],[hw,h1,zi]);
tb.face(16777215,[-x1,h2,zi],[-x1,h2,zj],[x1,h2,zj],[x1,h2,zi]);
tb.face(15461355,[hw,h1,zi],[-hw,h1,zi],[-x1,h2,zi],[x1,h2,zi]);
tb.face(15132390,[-hw,h1,zj],[hw,h1,zj],[x1,h2,zj],[-x1,h2,zj]);
for(const rz of[-.26,0,.26])tb.box(10724259,0,h2+.006,rz,.74,.012,.018)}
const tarpGeo=tb.geometry();
/* สร้างลำเรือปิดทึบทุกด้าน หน้าดาดฟ้าหันขึ้น (+Y) กราบทั้งสองฝั่งหันออก และหัวเรือใช้สามเหลี่ยมแท้ไม่มีสามเหลี่ยมเสื่อม */
function buildHull(b,th,far){
const hw=.34,kw=.28,zs=-1.71,zm=1.14,zt=2.09,yb=-.176,yd=.17,yg=.22,ybw=.275;
b.face(th.hull,[-kw,yb,zs],[kw,yb,zs],[kw,yb,zm],[-kw,yb,zm]);
b.tri(th.hull,[-kw,yb,zm],[kw,yb,zm],[0,yb+.04,zt]);
for(const s of[-1,1]){
const q=(col,p0,p1,p2,p3)=>s<0?b.face(col,p0,p1,p2,p3):b.face(col,p0,p3,p2,p1);
const tr=(col,p0,p1,p2)=>s<0?b.tri(col,p0,p1,p2):b.tri(col,p0,p2,p1);
q(th.hull,[s*kw,yb,zs],[s*kw,yb,zm],[s*hw,yd,zm],[s*hw,yd,zs]);
q(th.hull,[s*kw,yb,zm],[0,yb+.04,zt],[0,ybw-.04,zt],[s*hw,yd,zm]);
q(th.trim,[s*hw,yd,zs],[s*hw,yd,zm],[s*hw,yg,zm],[s*hw,yg,zs]);
q(th.trim,[s*hw,yd,zm],[0,ybw-.04,zt],[0,ybw,zt],[s*hw,yg,zm]);
q(th.trim,[s*(hw-.035),yg,zs],[s*(hw-.035),yg,zm],[s*(hw-.035),yd,zm],[s*(hw-.035),yd,zs]);
q(th.deck,[s*hw,yg,zs],[s*hw,yg,zm],[s*(hw-.035),yg,zm],[s*(hw-.035),yg,zs]);
tr(th.deck,[s*hw,yg,zm],[0,ybw,zt],[s*(hw-.035),yg,zm])
}
b.face(th.hull,[kw,yb,zs],[-kw,yb,zs],[-hw,yd,zs],[hw,yd,zs]);
b.face(th.trim,[hw,yd,zs],[-hw,yd,zs],[-hw,yg,zs],[hw,yg,zs]);
/* พื้นดาดฟ้าแห้งปิดเต็มพื้นที่บรรทุกและสามเหลี่ยมหัวเรือหันหน้าขึ้น (+Y) */
b.face(th.deck,[-hw+.015,yd,zm],[hw-.015,yd,zm],[hw-.015,yd,zs],[-hw+.015,yd,zs]);
b.tri(th.deck,[-hw+.015,yd,zm],[0,ybw-.042,zt-.04],[hw-.015,yd,zm]);
if(!far){
b.box(th.trim,0,yd+.055,1.56,.12,.06,.16);
for(const s of[-1,1])b.box(th.glass,s*.16,yd+.045,1.38,.035,.055,.035)
}
}
function addBuoy(b,x,y,z,axisZ){
const R=.046,t=.016;
for(let k=0;k<8;k++){
const a=k*Math.PI/4,c=Math.cos(a)*R,s=Math.sin(a)*R,col=k%2?15946790:16772306;
axisZ?b.box(col,x+c,y+s,z,t,t,.018):b.box(col,x,y+s,z+c,.018,t,t)
}
}
/* สร้างโคมสปอร์ตไลท์บนขอบหน้าหลังคาและบันทึกพิกัดเลนส์กับแกนแสงจริงต่อดวง */
function addLamps(b,pr,th,far){
const lamps=[];
const targetZ=2.09+CARGO_LAMP_CFG.hullLength*CARGO_LAMP_CFG.targetHullLengths*.465;
for(const lx of pr.lampsX){
const ly=pr.roofY+.022,lz=pr.lampsZ;
b.box(th.glass,lx,ly,lz,.036,.028,.042);
b.box(16774366,lx,ly,lz+.023,.028,.022,.008);
if(!far)b.box(th.rail,lx,pr.roofY+.008,lz-.005,.014,.016,.016);
/* พิกัดศูนย์กลางเลนส์และเวกเตอร์ทิศทางเฉียงไปด้านหน้าและลงสู่ผิวน้ำพ้นหัวเรือ */
const dx=lx*.42,dy=-(ly+.033),dz=targetZ-(lz+.027);
const len=Math.hypot(dx,dy,dz)||1;
lamps.push({origin:[lx,ly,lz+.027],dir:[dx/len,dy/len,dz/len]})
}
pr.lampMeta=lamps
}
function addMastAndDish(b,pr,th,far){
const[bx,by,bz]=pr.beacon,mh=by-pr.roofY;
b.box(th.rail,bx,pr.roofY+mh*.5,bz,.016,mh,.016);
if(!far)b.box(th.rail,bx,pr.roofY+mh*.72,bz,.075,.01,.01);
if(pr.dish){
const dx=-.2,dz=pr.radar[2]-.08;
b.box(th.rail,dx,pr.roofY+.035,dz,.02,.07,.02);
if(!far){
b.box(15658734,dx,pr.roofY+.085,dz+.015,.11,.085,.026,.35);
b.box(th.glass,dx,pr.roofY+.088,dz+.034,.016,.016,.02)
}else b.box(15658734,dx,pr.roofY+.08,dz,.09,.07,.024)
}
}
function buildPreset(pi,ti,far){
const pr=CARGO_PRESETS[pi],th=CARGO_THEMES[ti],b=cargoGeomBuilder(T);
buildHull(b,th,far);
if("A"===pr.family){
const z0="crane"===pr.id?-1.56:-1.54,z1="crane"===pr.id?-.78:-.74,zr="crane"===pr.id?-.6:-.54;
b.box(th.cabin,0,.305,(z0+z1)/2,.56,.27,z1-z0);
b.box(th.cabin,0,.58,(z0+.1+z1+.06)/2,.58,.28,z1-z0-.04);
b.box(th.roof,0,.74,(z0+.02+zr)/2,.65,.04,zr-z0-.02);
b.box(th.glass,0,.59,z1+.062,.48,.11,.02);
if(!far){
for(const mx of[-.14,.14])b.box(th.cabin,mx,.59,z1+.068,.018,.115,.018);
for(const s of[-1,1])b.box(th.glass,s*.292,.59,(z0+.16+z1)/2,.014,.105,.38)
}
if(pr.crane){
const cx=.26,cz=.24;
b.box(th.trim,cx,.21,cz,.1,.08,.12);
b.box(13479982,cx,.5,cz,.055,.54,.055);
b.box(13479982,cx-.11,.78,cz+.22,.038,.038,.52);
if(!far){
b.box(th.glass,cx-.18,.69,cz+.42,.01,.18,.01);
b.box(th.trim,cx-.18,.59,cz+.42,.028,.032,.028)
}
}
}else if("B"===pr.family){
const z0=pr.canopy?-1.32:-1.36,z1=pr.canopy?-.56:-.58,zb=pr.canopy?-1.66:-1.62,zr=pr.canopy?-.34:-.36;
b.box(th.cabin,0,.305,(z0+z1)/2,.58,.27,z1-z0);
b.box(th.cabin,0,.59,(z0+.1+z1+.1)/2,.56,.3,z1-z0);
b.box(th.roof,0,.76,(z0+.04+zr)/2,.64,.04,zr-z0-.04);
b.box(th.glass,0,.6,z1+.102,.46,.11,.02);
b.box(th.deck,0,.435,(zb+z0)/2,.58,.03,z0-zb);
for(const sx of[-.26,0,.26])b.box(th.rail,sx,.305,zb+.03,.024,.27,.024);
if(!far){
for(const mx of[-.14,.14])b.box(th.cabin,mx,.6,z1+.108,.018,.115,.018);
for(const s of[-1,1])b.box(th.glass,s*.282,.6,(z0+.18+z1+.04)/2,.014,.1,.4),b.box(th.rail,s*.285,.5,(zb+z0)/2,.016,.02,z0-zb);
b.box(th.rail,0,.5,zb+.015,.58,.02,.016);
for(let st=0;st<5;st++)b.box(th.trim,.22,.21+.052*st,zb+.07+.058*st,.08,.018,.048);
for(const s of[-1,1])b.box(th.rail,.22+s*.042,.32,zb+.19,.014,.022,.34)
}
if(pr.canopy){
const yc=.69;
b.box(th.canopy,0,yc,(zb-.02+z0+.06)/2,.62,.028,z0-zb+.08);
b.box(th.canopy,0,yc+.02,(zb+z0+.04)/2,.34,.022,z0-zb+.04);
for(const sx of[-.27,.27])b.box(th.rail,sx,.56,zb+.025,.02,.25,.02)
}
if(!far&&pr.lifebuoys>=2){
addBuoy(b,-.16,.5,zb-.005,!0);
addBuoy(b,.14,.5,zb-.005,!0);
pr.lifebuoys>=3&&addBuoy(b,-.298,.5,(zb+z0)/2,!1)
}
}else{
b.box(th.cabin,0,.29,-.95,.58,.24,1.06);
b.box(th.cabin,0,.525,-.6,.52,.23,.52);
b.box(th.roof,0,.655,-.58,.6,.032,.68);
b.box(th.glass,0,.53,-.338,.44,.1,.02);
b.box(th.canopy,0,.5,-1.29,.58,.026,.74);
for(const sx of[-.26,.26])for(const sz of[-1.63,-1.28])b.box(th.rail,sx,.34,sz,.02,.32,.02);
if(!far){
for(const mx of[-.13,.13])b.box(th.cabin,mx,.53,-.332,.016,.105,.016);
for(const s of[-1,1])b.box(th.glass,s*.292,.31,-.96,.014,.08,.76),b.box(th.glass,s*.262,.53,-.6,.014,.095,.34);
b.box(th.rail,0,.27,-1.675,.56,.02,.018);
addBuoy(b,.16,.27,-1.69,!0)
}
}
addLamps(b,pr,th,far);
addMastAndDish(b,pr,th,far);
return b.geometry()
}
const nearGeos=[],farGeos=[];
for(let p=0;p<CARGO_PRESETS.length;p++){
nearGeos[p]=[],farGeos[p]=[];
for(let t=0;t<CARGO_THEMES.length;t++)nearGeos[p][t]=buildPreset(p,t,!1),farGeos[p][t]=buildPreset(p,t,!0)
}
/* มาสก์พื้นที่น้ำจริงจากภูมิประเทศและระดับน้ำเดิม (รีเฟรชเฉพาะเมื่อภูมิประเทศหรือระดับน้ำเปลี่ยน ไม่สแกน CPU รายเฟรม) */
const maskN=256,maskBuf=new Uint8Array(maskN*maskN*4),maskBounds=[-60,270,-245,180];
const wetMaskTex=new T.DataTexture(maskBuf,maskN,maskN,T.RGBAFormat);
wetMaskTex.minFilter=wetMaskTex.magFilter=T.LinearFilter,wetMaskTex.generateMipmaps=!1;
let maskKey="";
function ensureWetMask(ctx){
const st=ctx.state;if(!st||!ctx.sampleRepairedTerrain)return;
const key=[st.waterLevelPct,st.bankBuffer,st.wideSizeKm,st.wideShiftX,st.wideShiftZ,st.offsetX,st.offsetZ,st.townHm?.data?.length||0].join("|");
if(key===maskKey)return;maskKey=key;
const wn=st.waterLevelPct/100,[x0,x1,z0,z1]=maskBounds,dx=(x1-x0)/(maskN-1),dz=(z1-z0)/(maskN-1);
for(let iz=0;iz<maskN;iz++){
const wz=z0+iz*dz;
for(let ix=0;ix<maskN;ix++){
const wx=x0+ix*dx,d=wn-ctx.sampleRepairedTerrain(wx,wz);
const w=Math.max(0,Math.min(1,(d-.012)/.022)),v=Math.round(w*w*(3-2*w)*255),idx=(iz*maskN+ix)*4;
maskBuf[idx]=maskBuf[idx+1]=maskBuf[idx+2]=v,maskBuf[idx+3]=255
}
}
wetMaskTex.needsUpdate=!0
}
const maxV=6,maxL=maxV*4,clock=o.harbourTime;
const warmCol=new T.Color(CARGO_LAMP_CFG.colorHex);
const maskU=new T.Vector4(maskBounds[0],maskBounds[2],1/(maskBounds[1]-maskBounds[0]),1/(maskBounds[3]-maskBounds[2]));
/* 1) แสงสปอร์ตไลท์บนผิวน้ำเท่านั้น (ไม่มีกรวยอากาศทึบ) คำนวณจุดตกกระทบจากแกนเลนส์จริงรายดวงและตัดขอบด้วยมาสก์น้ำ+Z-buffer */
const beamGeo=new T.PlaneGeometry(1,1,1,1);
beamGeo.rotateX(-Math.PI/2);
const beamAttr=new T.InstancedBufferAttribute(new Float32Array(maxL*2),2);
beamGeo.setAttribute("aBeam",beamAttr);
beamAttr.setUsage(T.DynamicDrawUsage);
const beamMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uTime:clock,uGain:{value:0},uColor:{value:warmCol},uWetMask:{value:wetMaskTex},uMaskBounds:{value:maskU}},
vertexShader:"attribute vec2 aBeam;varying vec2 vUv;varying vec2 vBeam;varying vec2 vWxz;void main(){vUv=uv;vBeam=aBeam;vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);vWxz=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}",
fragmentShader:"uniform float uTime;uniform float uGain;uniform vec3 uColor;uniform sampler2D uWetMask;uniform vec4 uMaskBounds;varying vec2 vUv;varying vec2 vBeam;varying vec2 vWxz;void main(){vec2 mUv=(vWxz-uMaskBounds.xy)*uMaskBounds.zw;float inB=step(0.,mUv.x)*step(mUv.x,1.)*step(0.,mUv.y)*step(mUv.y,1.);float wet=inB*texture2D(uWetMask,clamp(mUv,0.,1.)).r;if(wet<.01)discard;float z=1.-vUv.y;float x=(vUv.x-.5)*2.;float cone=mix(.24,.96,z);float lat=1.-smoothstep(cone*.25,cone,abs(x));float fwd=smoothstep(0.,.22,z)*(1.-smoothstep(.45,1.,z));float rip=.9+.1*sin(z*18.-uTime*2.1+x*5.);float a=lat*lat*fwd*rip*wet*vBeam.x*uGain*.15;if(a<.003)discard;gl_FragColor=vec4(uColor,a);}"
});
const beamMesh=new T.InstancedMesh(beamGeo,beamMat,maxL);
beamMesh.name="แสงสปอร์ตไลท์ผิวน้ำเรือสินค้า",beamMesh.count=0,beamMesh.visible=!1,beamMesh.frustumCulled=!1,beamMesh.renderOrder=5,beamMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beamMesh);
/* 2) แสงเลนส์โคมสปอร์ตไลท์ 3–4 ดวงบนขอบหน้าหลังคา สว่างตาม effectGain ส่วนกลาง */
const lampGeo=new T.PlaneGeometry(1,1),lampAttr=new T.InstancedBufferAttribute(new Float32Array(maxL),1);
lampGeo.setAttribute("aLamp",lampAttr);
lampAttr.setUsage(T.DynamicDrawUsage);
const lampMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uGain:{value:0},uColor:{value:warmCol}},
vertexShader:"attribute float aLamp;varying vec2 vUv;varying float vL;void main(){vUv=uv;vL=aLamp;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",
fragmentShader:"uniform float uGain;uniform vec3 uColor;varying vec2 vUv;varying float vL;void main(){float d=length(vUv-.5)*2.;if(d>1.)discard;float core=1.-smoothstep(0.,.36,d);float halo=pow(1.-d,2.6)*.42;float a=(core+halo)*vL*uGain;if(a<.004)discard;gl_FragColor=vec4(mix(uColor,vec3(1.),core*.55),min(1.,a));}"
});
const lampMesh=new T.InstancedMesh(lampGeo,lampMat,maxL);
lampMesh.name="โคมสปอร์ตไลท์หลังคาเรือสินค้า",lampMesh.count=0,lampMesh.visible=!1,lampMesh.frustumCulled=!1,lampMesh.renderOrder=8,lampMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(lampMesh);
/* 3) ไฟยอดเสาสีแดง 1 ดวงต่อลำ วงจร 4 วินาที (1.5/0.5/1.5/0.5) ผ่าน GPU Shader */
const beaconGeo=new T.PlaneGeometry(1,1),beaconAttr=new T.InstancedBufferAttribute(new Float32Array(maxV*2),2);
beaconGeo.setAttribute("aBeacon",beaconAttr);
beaconAttr.setUsage(T.DynamicDrawUsage);
const beaconMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uTime:clock,uGain:{value:0}},
vertexShader:"attribute vec2 aBeacon;varying vec2 vUv;varying vec2 vB;void main(){vUv=uv;vB=aBeacon;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",
fragmentShader:"uniform float uTime;uniform float uGain;varying vec2 vUv;varying vec2 vB;void main(){float d=length(vUv-.5)*2.;if(d>1.)discard;float cyc=mod(uTime+vB.y,4.);float pulse=cyc<1.5?smoothstep(0.,1.5,cyc):cyc<2.?1.:cyc<3.5?1.-smoothstep(2.,3.5,cyc):0.;float core=1.-smoothstep(.0,.32,d);float halo=pow(1.-d,2.4)*.52;float a=(core+halo)*pulse*vB.x*uGain;if(a<.004)discard;vec3 col=mix(vec3(.92,.1,.08),vec3(1.,.48,.34),core);gl_FragColor=vec4(col,min(1.,a));}"
});
const beaconMesh=new T.InstancedMesh(beaconGeo,beaconMat,maxV);
beaconMesh.name="ไฟยอดเสาสีแดงเรือสินค้า",beaconMesh.count=0,beaconMesh.visible=!1,beaconMesh.frustumCulled=!1,beaconMesh.renderOrder=8,beaconMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beaconMesh);
const tmpObj=new T.Object3D,tmpOrig=new T.Vector3,tmpDir=new T.Vector3,tmpVec=new T.Vector3;
let frameStamp=-1;
function resetCargoFx(now){
frameStamp=now;
beamMesh.count=lampMesh.count=beaconMesh.count=0;
beamMesh.visible=lampMesh.visible=beaconMesh.visible=!1
}
function syncCargo(entry,distSq,alpha,ctx){
const g=entry.g,ud=g.userData;
/* ใช้ level() ส่วนกลางเพื่อจัด Tier (0/1/2/3) พร้อม Hysteresis และพักงานเมื่ออยู่นอกจอ */
const tier=centralTier(ud.tier??0,distSq,!1!==entry.inView&&g.visible);
ud.tier=tier;
const far=tier>=2;
if(ud.cargoFar!==far){ud.cargoFar=far,ud.bodyMesh.geometry=(far?farGeos:nearGeos)[ud.presetIdx][ud.themeIdx]}
if(3===tier)return;
const now=ctx.harbourTime.value;
if(frameStamp!==now)resetCargoFx(now);
const gain=ctx.lighting.effectGain();
beamMat.uniforms.uGain.value=lampMat.uniforms.uGain.value=beaconMat.uniforms.uGain.value=gain;
if(gain<=.002||alpha<=.004)return;
ensureWetMask(ctx);
g.updateMatrixWorld(!0);
const pr=CARGO_PRESETS[ud.presetIdx],wy=ctx.getWaterY(),spreadTan=Math.tan(CARGO_LAMP_CFG.spreadRad);
/* คำนวณจุดตกกระทบผิวน้ำจากแกนเลนส์จริงรายดวง (origin + dir * dist, dist = (waterY - origin.y) / dir.y) */
for(const lm of pr.lampMeta){
tmpOrig.set(lm.origin[0],lm.origin[1],lm.origin[2]).applyMatrix4(g.matrixWorld);
tmpDir.set(lm.dir[0],lm.dir[1],lm.dir[2]).transformDirection(g.matrixWorld);
if(lampMesh.count<maxL){
const li=lampMesh.count++;
tmpObj.position.copy(tmpOrig),tmpObj.rotation.set(0,0,0),tmpObj.scale.setScalar(far?.26:.22),tmpObj.updateMatrix();
lampMesh.setMatrixAt(li,tmpObj.matrix),lampAttr.setX(li,alpha);
lampMesh.visible=!0,lampMesh.instanceMatrix.needsUpdate=lampAttr.needsUpdate=!0,lampMesh.boundingSphere=null
}
if(tmpDir.y<-1e-4&&beamMesh.count<maxL){
const dist=(wy-tmpOrig.y)/tmpDir.y;
if(dist>1&&dist<40){
const hitX=tmpOrig.x+tmpDir.x*dist,hitZ=tmpOrig.z+tmpDir.z*dist;
const yawRay=Math.atan2(tmpDir.x,tmpDir.z),footW=Math.max(1.1,2*dist*spreadTan),footL=Math.max(2.6,footW*2.8);
const bi=beamMesh.count++;
tmpObj.position.set(hitX,wy+.015,hitZ),tmpObj.rotation.set(0,yawRay,0),tmpObj.scale.set(footW,1,footL),tmpObj.updateMatrix();
beamMesh.setMatrixAt(bi,tmpObj.matrix),beamAttr.setXY(bi,alpha,pr.searchlights);
beamMesh.visible=!0,beamMesh.instanceMatrix.needsUpdate=beamAttr.needsUpdate=!0,beamMesh.boundingSphere=null
}
}
}
/* ไฟยอดเสาสีแดง 1 ดวงต่อลำ ทำงานทั้งระยะใกล้และไกลตามระบบแสงกลาง */
if(beaconMesh.count<maxV){
const ri=beaconMesh.count++,ba=ud.beaconAnchor;
tmpVec.set(ba[0],ba[1],ba[2]).applyMatrix4(g.matrixWorld);
tmpObj.position.copy(tmpVec),tmpObj.rotation.set(0,0,0),tmpObj.scale.setScalar(far?.48:.38),tmpObj.updateMatrix();
beaconMesh.setMatrixAt(ri,tmpObj.matrix),beaconAttr.setXY(ri,alpha,ud.beaconPhase||0);
beaconMesh.visible=!0,beaconMesh.instanceMatrix.needsUpdate=beaconAttr.needsUpdate=!0,beaconMesh.boundingSphere=null
}
}
c={mat,tarpBase,tarpGeo,nearGeos,farGeos,syncCargo,resetCargoFx};
cargoCache.set(o,c);
return c
}
export function createCargoVessel(o,index,wakeCache,parentGroup){
const T=o.THREE,assets=getCargoAssets(o),r=new T.Group;
if(!wakeCache[1]){
const L=3.8,W=.68,t=[],e=[],a=(o,a,r,n,s)=>{const i=r-o,l=n-a,c=Math.hypot(i,l),f=-l/c*s,h=i/c*s;for(let r=0;r<4;r++){const n=r/4,s=(r+.62)/4,c=.65+.35*Math.sin(2.4*r+o),u=.045*Math.sin(3.7*r+a),g=o+i*n+u,d=a+l*n,m=o+i*s-u,p=a+l*s;t.push(g+f*c,0,d+h*c,g-f*c,0,d-h*c,m,0,p);const M=.8*(1-n);e.push(M,M,M,.65*M,.65*M,.65*M,.18,.18,.18)}};
for(const s of[-1,1])a(0,.55*L,s*W*.85,.2*L,.035),a(s*W*.85,.2*L,s*W*.75,.38*-L,.026),a(s*W*.28,.48*-L,s*W*1.65,1.15*-L,.045),a(s*W*.18,.68*-L,s*W*.95,1.42*-L,.025);
const g=new T.BufferGeometry;g.setAttribute("position",new T.Float32BufferAttribute(t,3)),g.setAttribute("color",new T.Float32BufferAttribute(e,3)),wakeCache[1]=g
}
/* สุ่มตัวตนเรือครั้งเดียวตอนสร้างเรือ (Uniform 5 แบบ 20% เท่ากัน) คงเดิมตลอดอายุเรือ */
const idRng=cargoRng((index+1)*7919+31337);
const pi=Math.floor(idRng()*CARGO_PRESETS.length),ti=Math.floor(idRng()*CARGO_THEMES.length),pr0=CARGO_PRESETS[pi];
const bodyMesh=new T.Mesh(assets.nearGeos[pi][ti],assets.mat.clone());
r.add(bodyMesh);
const loads=[];
for(let i=0;i<3;i++){
const m=new T.Mesh(assets.tarpGeo,assets.tarpBase.clone());
m.visible=!1,r.add(m),loads.push(m)
}
r.userData={
cargoIndex:index,tripCount:0,presetIdx:pi,themeIdx:ti,presetId:pr0.id,
tier:0,cargoFar:!1,bodyMesh,loads,beaconPhase:idRng()*4,
radarAnchor:pr0.radar,mastAnchor:pr0.mast,beaconAnchor:pr0.beacon,
syncCargo:assets.syncCargo,resetCargoFx:assets.resetCargoFx,_geos:assets,
wake:{geometry:wakeCache[1],material:{opacity:0}}
};
r.renderOrder=1,r.scale.set(1.85,1.65,2.15),r.visible=!1,parentGroup.add(r);
return r
}
export function applyCargoTrip(g,dir){
const ud=g.userData;if(!ud||!ud.bodyMesh)return;
ud.tripCount=(ud.tripCount||0)+1;
const pr=CARGO_PRESETS[ud.presetIdx],th=CARGO_THEMES[ud.themeIdx];
const rng=cargoRng((ud.cargoIndex+1)*131071+ud.tripCount*104729+(dir>0?17:53));
/* สุ่มสัดส่วนสินค้าแบบ Uniform ตรงช่วงจริง: ขาออกไทย 50–100%, ขากลับลาว/จีน 0–20% */
const frac=1===dir?.5+.5*rng():.2*rng();
const[zMin,zMax]=pr.deck,deckLen=zMax-zMin,loads=ud.loads;
if(frac<=0){for(const m of loads)m.visible=!1;return}
const occupied=deckLen*frac,minSeg=.24,gap=.075,feasible=[];
for(let k=1;k<=3;k++)if(occupied>=k*minSeg&&deckLen-occupied>=(k-1)*gap)feasible.push(k);
const count=feasible.length?feasible[Math.floor(rng()*feasible.length)]:1;
const segs=[];
if(1===count)segs.push(occupied);
else{
let rem=occupied-count*minSeg;
for(let i=0;i<count;i++){
const share=i===count-1?rem:rem*(.25+.5*rng());
segs.push(minSeg+share),rem-=share
}
}
const slack=Math.max(0,deckLen-occupied-(count-1)*gap);
let zCur=zMin+slack*(.2+.6*rng());
const tarpColor=th.tarps[Math.floor(rng()*th.tarps.length)];
for(let i=0;i<loads.length;i++){
const m=loads[i];
if(i>=count){m.visible=!1;continue}
const len=segs[i],hScale=.82+.32*rng()+(frac>.85?.12:0);
m.visible=!0;
m.scale.set(pr.cargoW,hScale,len);
m.position.set(pr.cargoX,.17,zCur+len*.5);
m.material.color.setHex(tarpColor);
zCur+=len+gap
}
}