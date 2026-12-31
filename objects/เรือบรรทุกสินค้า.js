import{coreSpatial,coreRecovery,lodTier}from"../core/เขตควบคุมพื้นที่.js";
import{LIGHTING_EFFECTS as _LE}from"../core/ระบบแสง.js";
import{NAV_POLICY,sweptHullSafe as _coreSweptHullSafe,buildCertifiedCargoLanes as _coreBuildLanes,createNavTraffic as _coreCreateNavTraffic,integrateCargoSpeed as _integrateCargoSpeed,ensureCargoCorridor as _coreEnsureCorridor,isCargoCorridorReady as _coreCorridorReady,isCargoCorridorBroadSafe as _coreBroadSafe,ensureWaterWetMask as _coreEnsureWetMask}from"../core/ระบบเดินเรือ.js";
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน — ส่งต่อการตัดสินใจจราจรและเกณฑ์ความปลอดภัยทั้งหมดให้ core/ระบบเดินเรือ.js */
export function*open(t){
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน */
function e(){_coreBuildLanes(t)}Object.defineProperties(t,{at:{get:()=>a},sailing:{get:()=>n},buildLanes:{get:()=>e,set:t=>{e=t}},updateCargo:{get:()=>r,set:t=>{r=t}}}),yield;
/* ตัวเชื่อมต่อเรือสินค้ากับระบบเดินเรือส่วนกลาง (ไม่มีการวัดน้ำ ตัดสินสิทธิ์ หรือกำหนดระยะปลอดภัยอิสระในออฟเจ็กต์) */
const _p0=new t.THREE.Vector3,_p1=new t.THREE.Vector3,_p2=new t.THREE.Vector3,_p3=new t.THREE.Vector3,_p4=new t.THREE.Vector3;
let _decTick=0;
/* สร้างเมล็ดสุ่มประจำเซสชัน 1 ครั้งต่อการเปิดหน้าเว็บ */
const _makeSessionSeed=()=>{try{if(globalThis.crypto?.getRandomValues){const b=new Uint32Array(1);globalThis.crypto.getRandomValues(b);return(b[0]^Date.now())>>>0}}catch{}return(Date.now()^Math.floor(Math.random()*4294967295))>>>0};
let _rngState=_makeSessionSeed();
const _navRng=()=>{_rngState=(_rngState+0x6d2b79f5)>>>0;let z=_rngState;z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);return((z^(z>>>14))>>>0)/4294967296};
const _laneFrame=(path,sVal,dir,outPos,outFwd)=>{
const u=t.THREE.MathUtils.clamp((sVal+t.runLength)/(2*t.runLength),0,1),u0=Math.max(0,u-.004),u1=Math.min(1,u+.004);
path.getPointAt(u,outPos),path.getPointAt(u0,_p1),path.getPointAt(u1,_p2);
const dx=(_p2.x-_p1.x)*dir,dz=(_p2.z-_p1.z)*dir,dl=Math.hypot(dx,dz)||1;
outFwd.set(dx/dl,0,dz/dl);return outPos
};
const _ensureCorridor=()=>_coreEnsureCorridor(t,_laneFrame);
const _broadSafe=(dir,sStart,sEnd,reqOff)=>_coreBroadSafe(t,dir,sStart,sEnd,reqOff);
t.navTraffic=_coreCreateNavTraffic(t,{laneFrame:_laneFrame});
const o=(e,o,n)=>{t.navTraffic.ensureVesselId(e);e.dir=n,e.s=o,e.age=0,e.active=!0,e.path=t.cargoLanes[n>0?0:1],e.g.visible=!0,t.varyCargo(e.g,n),e.g.userData.targetSpeed??=t.speed*(e.g.userData.speedMul??.675),e.curSpeed=e.g.userData.targetSpeed,e.av?((e.av.state="CRUISE"),(e.av.curOff=0),(e.av.startOff=0),(e.av.tgtOff=0),(e.av.dist=0),(e.av.lock=null),(e.av.zoneId=null),(e.av.wait=0)):e.av={state:"CRUISE",curOff:0,startOff:0,tgtOff:0,dist:0,lock:null,zoneId:null,wait:0}},n=(e,o)=>{const out=new t.THREE.Vector3;t.navTraffic.predictCargo(e,o,out,_p2);return out};
/* สุ่มกระจายเรือสินค้าประจำเซสชันโดยผ่านการตรวจความปลอดภัยจาก Core */
const _bootSessionFleet=wantCount=>{
const pool=t.cargoFleet.map((_,i)=>i);
for(let i=pool.length-1;i>0;i--){const j=Math.floor(_navRng()*(i+1));const tmp=pool[i];pool[i]=pool[j];pool[j]=tmp}
const dirs=[],startDir=_navRng()<.5?1:-1;
for(let i=0;i<wantCount;i++)dirs.push(i%2?(-startDir):startDir);
const placed=[],rl=t.runLength-16;
for(let idx=0;idx<wantCount;idx++){
const boat=t.cargoFleet[pool[idx]],dir=dirs[idx];
let chosenS=null;
for(let att=0;att<36;att++){
const candS=-rl+2*rl*_navRng();
if(t.navTraffic.canSpawnCargoAt(candS,dir,placed,t.ferryFleet)){chosenS=candS;break}
}
if(null!==chosenS){
o(boat,chosenS,dir);
t.placeBoat(boat.g,boat.path,t.THREE.MathUtils.clamp((boat.s+t.runLength)/(2*t.runLength),0,1),dir);
placed.push(boat)
}
}
};
function r(e,n,r){
if(!t.cargoLanes.length||!t._navCorridorMeta?.certified)return;

_ensureCorridor();
const a=2===t.loadLevel?3:r?5:6;
if(n&&t.cargoBoot&&!t.draining.length&&_coreCorridorReady(t)){t.cargoBoot=!1;_bootSessionFleet(a)}
const runPlan=(_decTick++%2===0);
const cm=NAV_POLICY.cargoMotion,tr=NAV_POLICY.traffic;
/* รับคำตัดสินจราจรทั้งหมดจาก Core แบบ Snapshot เดียวต่อติ๊ก */
const plan=t.navTraffic.planCargoTraffic(t.cargoFleet,e,runPlan,t.ferryFleet);
for(const o of t.cargoFleet){
if(!o.active)continue;
const dec=plan.decisions.get(o)||{cap:0,avAction:null};
const ud=o.g.userData,baseTgt=ud.targetSpeed??(ud.targetSpeed=t.speed*(ud.speedMul??.675));
const av=o.av||(o.av={state:"CRUISE",curOff:0,startOff:0,tgtOff:0,dist:0,lock:null,zoneId:null,wait:0}),cur0=o.curSpeed??baseTgt;
if(dec.avAction){
const act=dec.avAction;
if("SHIFT"===act.type){av.state="SHIFT",av.startOff=av.curOff,av.tgtOff=act.tgtOff,av.dist=0,av.lock=act.lock,av.zoneId=null,av.wait=0}
else if("APPROACH"===act.type){av.state="APPROACH",av.lock=act.lock,av.zoneId=act.zoneId||null}
else if("RECOVER"===act.type){av.state="RECOVER",av.startOff=av.curOff,av.tgtOff=0,av.dist=0,av.lock=null,av.zoneId=null}
else if("CRUISE"===act.type){av.state="CRUISE",av.lock=null,av.zoneId=null}
}
const _ig=_integrateCargoSpeed(cur0,dec.cap,e,ud.tauAcc,ud.tauDec,ud.cargoFrac);
let cur=_ig.v1,sNext=o.s+_ig.dist*o.dir,offNext=av.curOff,latSlope=0,nextState=av.state,nextDist=av.dist;
if("SHIFT"===av.state||"RECOVER"===av.state){
nextDist=av.dist+_ig.dist;
const uQ=Math.min(1,nextDist/cm.shiftDist),sQ=uQ*uQ*uQ*(uQ*(6*uQ-15)+10),dsQ=30*uQ*uQ*(1-uQ)*(1-uQ)/cm.shiftDist;
offNext=av.startOff+(av.tgtOff-av.startOff)*sQ,latSlope=(av.tgtOff-av.startOff)*dsQ;
if(uQ>=1){offNext=av.tgtOff,nextState="SHIFT"===av.state?"PASSING":"CRUISE"}
}
/* ด่านความปลอดภัย Swept Hull จาก Core ก่อน commit ตำแหน่งทุกเฟรม */
if(Math.abs(sNext)<t.runLength-4){
_laneFrame(o.path,o.s,o.dir,_p3,_p4);
const prevX=_p3.x-_p4.z*av.curOff,prevZ=_p3.z+_p4.x*av.curOff;
_laneFrame(o.path,sNext,o.dir,_p0,_p2);
const rxN=-_p2.z,rzN=_p2.x,cxN=_p0.x+rxN*offNext,czN=_p0.z+rzN*offNext;
const ydN=Math.atan2(-latSlope,1),cN=Math.cos(ydN),sN=Math.sin(ydN);
const fxN=_p2.x*cN-_p2.z*sN,fzN=_p2.x*sN+_p2.z*cN;
const stepSafe=_coreCorridorReady(t)&&_coreSweptHullSafe(t,prevX,prevZ,_p4.x,_p4.z,cxN,czN,fxN,fzN,"cargo");
let stepClr=t.navTraffic.stepClear(cxN,czN,fxN,fzN);
if(!stepClr){cur=0;sNext=o.s;offNext=av.curOff;latSlope=0;nextDist=av.dist;nextState=av.state}
else if(!stepSafe){
if("RECOVER"===av.state){
/* ขณะ RECOVER หากก้าวเบี่ยงกลับเลนไม่ผ่าน stepSafe ให้ตรวจก้าวตรงที่ระยะเบี่ยงเดิมก่อนเบรก เพื่อพ้นโค้งอย่างปลอดภัย */
const cxS=_p0.x+rxN*av.curOff,czS=_p0.z+rzN*av.curOff;
if(_coreCorridorReady(t)&&_coreSweptHullSafe(t,prevX,prevZ,_p4.x,_p4.z,cxS,czS,_p2.x,_p2.z,"cargo")&&t.navTraffic.stepClear(cxS,czS,_p2.x,_p2.z)){
offNext=av.curOff,latSlope=0,nextDist=av.dist,nextState="RECOVER"
}else{
const brk=t.navTraffic.computeBrakingEnvelope(cur,ud.tauDec,ud.cargoFrac,e,0);
cur=cur*Math.exp(-e/Math.max(cm.minTau,brk.tau)),sNext=o.s,offNext=av.curOff,latSlope=0,nextDist=av.dist,nextState=av.state
}
}else if(Math.abs(av.curOff)>1e-4&&t.navTraffic.isTransitionSafe(o.path,o.s,o.dir,av.curOff,0,cm.shiftDist,tr.recoverHoldSpan)){
nextState="RECOVER",av.startOff=av.curOff,av.tgtOff=0,nextDist=0,av.lock=null,sNext=o.s,offNext=av.curOff,latSlope=0
}else{
const brk=t.navTraffic.computeBrakingEnvelope(cur,ud.tauDec,ud.cargoFrac,e,0);
cur=cur*Math.exp(-e/Math.max(cm.minTau,brk.tau)),sNext=o.s,offNext=av.curOff,latSlope=0,nextDist=av.dist,nextState=av.state
}
}
if(Math.abs(sNext-o.s)>1e-4){o._stuckSec=0;o._stuckReported=!1}
else if(cur<=cm.stopThreshold&&!av.zoneId){
o._stuckSec=(o._stuckSec||0)+e;
if(o._stuckSec>8&&!o._stuckReported){
o._stuckReported=!0;
coreRecovery.report({domain:"cargo",actorId:o._navId,module:"เรือบรรทุกสินค้า",x:prevX,z:prevZ,state:av.state,reason:!stepClr?"FERRY_STEP_BLOCK":!stepSafe?"HULL_STEP_UNSAFE":(dec.zoneId||dec.reason||"ZERO_CAP"),gate:!stepClr?"stepClear":!stepSafe?"stepSafe":"planCargoTraffic",stuckSec:o._stuckSec,simTime:t.clock||0,action:"hold_safe",result:"waiting"});
}
}}
o.curSpeed=cur,o.s=sNext,o.age+=e,av.curOff=offNext,av.state=nextState,av.dist=nextDist;
const rem=t.runLength-o.s*o.dir;
t.placeBoat(o.g,o.path,t.THREE.MathUtils.clamp((o.s+t.runLength)/(2*t.runLength),0,1),o.dir);
if(Math.abs(av.curOff)>1e-4||Math.abs(latSlope)>1e-4){
_laneFrame(o.path,o.s,o.dir,_p0,_p2);
o.g.position.x+=-_p2.z*av.curOff,o.g.position.z+=_p2.x*av.curOff,o.g.rotation.y+=Math.atan2(-latSlope,1)
}
o.renderAlpha=Math.min(o.age/3,rem/(5*Math.max(.2,cur))),rem<=0?(o.g.visible=!1,o.active=!1,o.dir=-o.dir):t.boatMoving=!0}
if(n||t.cargoFleet.some(t=>t.active)||(t.cargoBoot=!0),!n||t.draining.length||t.cargoBoot||!_coreCorridorReady(t))return;
const g=t.cargoFleet.filter(t=>t.active);if(g.length>=a)return;
const free=t.cargoFleet.filter(t=>!t.active);if(!free.length)return;
const pickBoat=free[Math.floor(_navRng()*free.length)];
const dOrder=_navRng()<.5?[1,-1]:[-1,1];
for(const d of dOrder){
const entryS=-d*t.runLength;
if(t.navTraffic.canSpawnCargoAt(entryS,d,g,t.ferryFleet)&&g.every(u=>u.dir!==d||t.runLength+u.s*d>tr.followingSlowStart)&&_broadSafe(d,entryS+d*4,entryS+d*10,0)){
o(pickBoat,entryS,d),t.placeBoat(pickBoat.g,pickBoat.path,d>0?0:1,d),pickBoat.renderAlpha=0,t.fadeObject(pickBoat.g,0);break
}}}const a=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp(o/e.duration,0,1))}
/* ระบบสร้างโมเดลเรือบรรทุกสินค้า 3 ตระกูล 5 แบบ สินค้าผ้าใบ แสง LED 5750K (โคม+ลำแสง+ผิวน้ำรวมแบบ Bounded Union) ความเฉื่อย และคลื่นประจำลำ */
const centralTier=lodTier;
/* ค่าคงที่เฉพาะเรือบรรทุกสินค้าที่ได้รับอนุมัติ เก็บไว้จุดเดียวไม่กระจายซ้ำ */
const CARGO_CFG={colorHex:_LE.cargo.ledColorHex,waterOffset:_LE.cargo.waterOffset,targetHullLengths:1.6,spreadRad:_LE.cargo.spreadRad,hullLength:3.8,hullWidth:.68,speedMin:.6,speedSpan:.15,tauAccMin:3,tauAccSpan:2,tauDecMin:2,tauDecSpan:1,cpaHorizon:NAV_POLICY.cargoMotion.cpaHorizon,maxStarboardOff:NAV_POLICY.cargoMotion.maxStarboardOff,shiftDist:NAV_POLICY.cargoMotion.shiftDist,flagTiltRad:.392699};
const CARGO_PRESETS=[
{id:"traditional",family:"A",searchlights:3,crane:!1,balcony:!1,canopy:!1,lifebuoys:0,dish:!1,deck:[-.44,1.22],cargoW:.5,cargoX:0,roofY:.76,radar:[0,.76,-1.04],mast:[0,.22,-1.68],beacon:[.2,1.06,-1.36],lampsZ:-.55,lampsX:[-.21,0,.21]},
{id:"crane",family:"A",searchlights:4,crane:!0,balcony:!1,canopy:!1,lifebuoys:0,dish:!0,deck:[-.48,1.22],cargoW:.4,cargoX:-.04,roofY:.76,radar:[0,.76,-1.06],mast:[0,.22,-1.68],beacon:[.2,1.06,-1.4],lampsZ:-.61,lampsX:[-.24,-.08,.08,.24]},
{id:"residential",family:"B",searchlights:3,crane:!1,balcony:!0,canopy:!1,lifebuoys:2,dish:!1,deck:[-.3,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.84],mast:[0,.5,-1.64],beacon:[.2,1.08,-1.16],lampsZ:-.37,lampsX:[-.21,0,.21]},
{id:"covered_residential",family:"B",searchlights:4,crane:!1,balcony:!0,canopy:!0,lifebuoys:3,dish:!0,deck:[-.28,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.8],mast:[0,.22,-1.7],beacon:[.2,1.08,-1.14],lampsZ:-.35,lampsX:[-.24,-.08,.08,.24]},
{id:"long_classic",family:"C",searchlights:3,crane:!1,balcony:!0,canopy:!0,lifebuoys:1,dish:!1,deck:[-.18,1.22],cargoW:.5,cargoX:0,roofY:.67,radar:[0,.67,-.56],mast:[-.08,.27,-1.685],beacon:[.19,.96,-.8],lampsZ:-.25,lampsX:[-.19,0,.19]}
];
/* ชุดสีกลมกลืนจากโทนเรือแม่น้ำโขงเดิม ไม่สุ่มแยกทีละหน้า */
const CARGO_THEMES=[
{hull:7496792,trim:9986362,deck:9270867,cabin:15196105,roof:15262153,glass:3690844,rail:12306371,canopy:4683148,tarps:[4414284,4683148,6651509]},
{hull:5721417,trim:8152399,deck:8812390,cabin:14867918,roof:14276048,glass:3557204,rail:11775658,canopy:6647929,tarps:[4683148,6647929,9140570]},
{hull:6835018,trim:9202745,deck:9270867,cabin:15262153,roof:14013636,glass:3690844,rail:12306371,canopy:3574632,tarps:[6651509,4414284,6647929]},
{hull:6248276,trim:8812390,deck:8419697,cabin:14933460,roof:14605012,glass:3425099,rail:11907245,canopy:4427436,tarps:[9140570,4683148,4414284]}
];
/* ตัวสุ่มแบบมีเมล็ดแยกสตรีมเฉพาะงานตกแต่ง ความเร็ว และคลื่น ไม่แตะ Math.random ของระบบเดินเรือ */
function cargoRng(seed){let s=(seed>>>0)||1;return()=>(s=(s+1831565813)>>>0,s=Math.imul(s^s>>>15,1|s),s^=s+Math.imul(s^s>>>7,61|s),((s^s>>>14)>>>0)/4294967296)}
/* ตัวสร้างเรขาคณิตทึบ FrontSide รองรับสามเหลี่ยมแท้ (tri) และสี่เหลี่ยม (face) ไม่มีสามเหลี่ยมเสื่อม */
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
const T=o.THREE,mat=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0}),tarpBase=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0});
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
function addLamps(b,pr,th,far){
const lamps=[];
const targetZ=2.09+CARGO_CFG.hullLength*CARGO_CFG.targetHullLengths*.465;
for(const lx of pr.lampsX){
const ly=pr.roofY+.022,lz=pr.lampsZ;
b.box(th.glass,lx,ly,lz,.036,.028,.042);
b.box(16774366,lx,ly,lz+.023,.028,.022,.008);
if(!far)b.box(th.rail,lx,pr.roofY+.008,lz-.005,.014,.016,.016);
const dx=lx*.36,dy=-(ly+.033),dz=targetZ-(lz+.027);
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
/* มาสก์พื้นที่น้ำจริงจากภูมิประเทศและระดับน้ำเดิม (คำนวณครั้งเดียว รีเฟรชเมื่อภูมิประเทศหรือระดับน้ำเปลี่ยน) */
const maskN=NAV_POLICY.wetMask.size,maskBuf=new Uint8Array(maskN*maskN*4),maskBounds=NAV_POLICY.wetMask.bounds;
const wetMaskTex=new T.DataTexture(maskBuf,maskN,maskN,T.RGBAFormat);
wetMaskTex.minFilter=wetMaskTex.magFilter=T.LinearFilter,wetMaskTex.generateMipmaps=!1;
let maskGen=-1;
function ensureWetMask(ctx){
const wm=_coreEnsureWetMask(ctx);
if(!wm||!wm.ready||!wm.data||wm.generation===maskGen)return;
maskBuf.set(wm.data);maskGen=wm.generation;wetMaskTex.needsUpdate=!0
}
const maxV=6,maxL=maxV*4,clock=o.harbourTime,ledCol=new T.Color(CARGO_CFG.colorHex);
const maskU=new T.Vector4(maskBounds[0],maskBounds[2],1/(maskBounds[1]-maskBounds[0]),1/(maskBounds[3]-maskBounds[2]));
/* 1) แสงฟุ้งบนผิวน้ำ 1 ผืนรวมต่อเรือ (Bounded Union จากจุดตกกระทบจริงทั้ง 3–4 ดวง) วางที่ getWaterY()+0.036 พ้นยอดคลื่น +0.032 */
const waterGeo=new T.PlaneGeometry(1,1,1,1);
waterGeo.rotateX(-Math.PI/2);
const aW0=new T.InstancedBufferAttribute(new Float32Array(maxV*4),4);
const aW1=new T.InstancedBufferAttribute(new Float32Array(maxV*4),4);
const aW2=new T.InstancedBufferAttribute(new Float32Array(maxV*4),4);
const aW3=new T.InstancedBufferAttribute(new Float32Array(maxV*4),4);
const aWM=new T.InstancedBufferAttribute(new Float32Array(maxV*4),4);
waterGeo.setAttribute("aH0",aW0),waterGeo.setAttribute("aH1",aW1),waterGeo.setAttribute("aH2",aW2),waterGeo.setAttribute("aH3",aW3),waterGeo.setAttribute("aMeta",aWM);
for(const at of[aW0,aW1,aW2,aW3,aWM])at.setUsage(T.DynamicDrawUsage);
const waterBeamMat=new T.ShaderMaterial({
uniforms:{uGain:{value:0},uBeamGain:{value:_LE.cargo.waterBeamGain},uColor:{value:ledCol},uWetMask:{value:wetMaskTex},uMaskBounds:{value:maskU},uTime:o.harbourTime},
vertexShader:"attribute vec4 aH0,aH1,aH2,aH3,aMeta;varying vec2 vWxz,vUv;varying vec4 vH0,vH1,vH2,vH3,vMeta;void main(){vUv=uv;vH0=aH0;vH1=aH1;vH2=aH2;vH3=aH3;vMeta=aMeta;vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);vWxz=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}",
fragmentShader:"uniform float uGain,uBeamGain,uTime;uniform vec3 uColor;uniform sampler2D uWetMask;uniform vec4 uMaskBounds;varying vec2 vWxz,vUv;varying vec4 vH0,vH1,vH2,vH3,vMeta;float spot(vec2 p,vec4 h,vec2 fwd,vec2 right){if(h.w<=.001)return 0.;vec2 d=p-h.xy;float z=dot(d,fwd),x=dot(d,right);float rx=max(.85,h.z)*1.5,rz=rx*2.55;float r=length(vec2(x/rx,z/rz));if(r>=1.)return 0.;float rad=1.-smoothstep(0.,1.,r);return rad*rad*rad*h.w;}void main(){vec2 mUv=(vWxz-uMaskBounds.xy)*uMaskBounds.zw;float inB=step(0.,mUv.x)*step(mUv.x,1.)*step(0.,mUv.y)*step(mUv.y,1.);float wet=inB*texture2D(uWetMask,clamp(mUv,0.,1.)).r;if(wet<.01)discard;float edge=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));float eMask=smoothstep(0.,.36,edge);if(eMask<=.001)discard;vec2 fwd=vec2(vMeta.x,vMeta.y),right=vec2(fwd.y,-fwd.x);float a0=spot(vWxz,vH0,fwd,right),a1=spot(vWxz,vH1,fwd,right),a2=spot(vWxz,vH2,fwd,right),a3=spot(vWxz,vH3,fwd,right);float acc=1.-(1.-a0)*(1.-a1)*(1.-a2)*(1.-a3);float wave=.94+.06*sin(vWxz.x*1.15+uTime*1.35)*cos(vWxz.y*.95-uTime*1.1);float a=acc*eMask*wet*vMeta.z*uGain*uBeamGain*wave;if(a<.002)discard;gl_FragColor=vec4(uColor,a);}",
transparent:!0,depthTest:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.FrontSide
});
const beamMesh=new T.InstancedMesh(waterGeo,waterBeamMat,maxV);
beamMesh.name="แสงสปอร์ตไลท์ผิวน้ำเรือสินค้า",beamMesh.count=0,beamMesh.visible=!1,beamMesh.frustumCulled=!1,beamMesh.renderOrder=6,beamMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beamMesh);
/* 2) ลำแสงโปร่งบางต่อเนื่องจากหน้าเลนส์จริงลงสู่จุดตกกระทบผิวน้ำ (ขอบเป็น 0 ทุกด้าน ตัดส่วนใต้ผิวน้ำ) */
const airGeo=new T.CylinderGeometry(.18,1,1,12,1,!0);
const aAirP=new T.InstancedBufferAttribute(new Float32Array(maxL*4),4);
const aAirH=new T.InstancedBufferAttribute(new Float32Array(maxL*4),4);
airGeo.setAttribute("aP",aAirP),airGeo.setAttribute("aH",aAirH);
aAirP.setUsage(T.DynamicDrawUsage),aAirH.setUsage(T.DynamicDrawUsage);
const airMat=new T.ShaderMaterial({
uniforms:{uGain:{value:0},uAirGain:{value:_LE.cargo.airBeamGain},uColor:{value:ledCol},uWaterY:{value:0}},
vertexShader:"attribute vec4 aP,aH;varying float vT,vA,vWY,vRim;void main(){vec3 P=aP.xyz,H=aH.xyz,D=H-P;float len=max(length(D),.01);vec3 dir=D/len;vec3 up=abs(dir.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.);vec3 rt=normalize(cross(up,dir)),fw=cross(dir,rt);float t=.5-position.y;float rad=mix(.055,max(aH.w,.22),t);vec2 cir=normalize(vec2(position.x,position.z));vec3 wp=P+dir*(t*len)+(rt*cir.x+fw*cir.y)*rad;vec3 nW=normalize(rt*cir.x+fw*cir.y);vec3 vW=normalize(cameraPosition-wp);vRim=abs(dot(nW,vW));vT=t;vA=aP.w;vWY=wp.y;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}",
fragmentShader:"uniform float uGain,uAirGain,uWaterY;uniform vec3 uColor;varying float vT,vA,vWY,vRim;void main(){if(vWY<uWaterY)discard;float r=sqrt(max(0.,1.-vRim*vRim));float rad=1.-smoothstep(0.,1.,r);float lon=smoothstep(0.,.14,vT)*(1.-smoothstep(.65,1.,vT));float a=rad*rad*lon*vA*uGain*uAirGain;if(a<.001)discard;gl_FragColor=vec4(uColor,a);}",
transparent:!0,depthTest:!0,depthWrite:!1,side:T.FrontSide
});
const airMesh=new T.InstancedMesh(airGeo,airMat,maxL);
airMesh.name="ลำแสงสปอร์ตไลท์เรือสินค้า",airMesh.count=0,airMesh.visible=!1,airMesh.frustumCulled=!1,airMesh.renderOrder=_LE.cargo.airRenderOrder,airMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(airMesh);
/* 3) ดวงเลนส์โคมสปอร์ตไลท์ LED 5750K บนขอบหน้าหลังคา */
const lampGeo=new T.PlaneGeometry(1,1),lampAttr=new T.InstancedBufferAttribute(new Float32Array(maxL),1);
lampGeo.setAttribute("aLamp",lampAttr);
lampAttr.setUsage(T.DynamicDrawUsage);
const lampMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uGain:{value:0},uHaloPow:{value:_LE.cargo.lampHaloPow},uHaloGain:{value:_LE.cargo.lampHaloGain},uCoreMix:{value:_LE.cargo.lampCoreMix},uColor:{value:ledCol}},
vertexShader:"attribute float aLamp;varying vec2 vUv;varying float vL;void main(){vUv=uv;vL=aLamp;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",
fragmentShader:"uniform float uGain,uHaloPow,uHaloGain,uCoreMix;uniform vec3 uColor;varying vec2 vUv;varying float vL;void main(){float d=length(vUv-.5)*2.;if(d>1.)discard;float core=1.-smoothstep(0.,.38,d);float halo=pow(1.-d,uHaloPow)*uHaloGain;float a=(core+halo)*vL*uGain;if(a<.004)discard;gl_FragColor=vec4(mix(uColor,vec3(1.),core*uCoreMix),min(1.,a));}"
});
const lampMesh=new T.InstancedMesh(lampGeo,lampMat,maxL);
lampMesh.name="โคมสปอร์ตไลท์หลังคาเรือสินค้า",lampMesh.count=0,lampMesh.visible=!1,lampMesh.frustumCulled=!1,lampMesh.renderOrder=_LE.cargo.lampRenderOrder,lampMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(lampMesh);
/* 4) ไฟยอดเสาสีแดง 1 ดวงต่อลำ วงจร 4 วินาที (1.5/0.5/1.5/0.5) ผ่าน GPU Shader */
const beaconGeo=new T.PlaneGeometry(1,1),beaconAttr=new T.InstancedBufferAttribute(new Float32Array(maxV*2),2);
beaconGeo.setAttribute("aBeacon",beaconAttr);
beaconAttr.setUsage(T.DynamicDrawUsage);
const beaconMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uTime:clock,uGain:{value:0},uHaloPow:{value:_LE.cargo.beaconHaloPow},uHaloGain:{value:_LE.cargo.beaconHaloGain},uOuterCol:{value:new T.Vector3(..._LE.cargo.beaconColorOuter)},uCoreCol:{value:new T.Vector3(..._LE.cargo.beaconColorCore)}},
vertexShader:"attribute vec2 aBeacon;varying vec2 vUv;varying vec2 vB;void main(){vUv=uv;vB=aBeacon;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",
fragmentShader:"uniform float uTime,uGain,uHaloPow,uHaloGain;uniform vec3 uOuterCol,uCoreCol;varying vec2 vUv;varying vec2 vB;void main(){float d=length(vUv-.5)*2.;if(d>1.)discard;float cyc=mod(uTime+vB.y,4.);float pulse=cyc<1.5?smoothstep(0.,1.5,cyc):cyc<2.?1.:cyc<3.5?1.-smoothstep(2.,3.5,cyc):0.;float core=1.-smoothstep(.0,.32,d);float halo=pow(1.-d,uHaloPow)*uHaloGain;float a=(core+halo)*pulse*vB.x*uGain;if(a<.004)discard;vec3 col=mix(uOuterCol,uCoreCol,core);gl_FragColor=vec4(col,min(1.,a));}"
});
const beaconMesh=new T.InstancedMesh(beaconGeo,beaconMat,maxV);
beaconMesh.name="ไฟยอดเสาสีแดงเรือสินค้า",beaconMesh.count=0,beaconMesh.visible=!1,beaconMesh.frustumCulled=!1,beaconMesh.renderOrder=_LE.cargo.beaconRenderOrder,beaconMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beaconMesh);
const tmpObj=new T.Object3D,tmpOrig=new T.Vector3,tmpDir=new T.Vector3,tmpVec=new T.Vector3,identMat=new T.Matrix4;
const hitBuf=[new Float32Array(4),new Float32Array(4),new Float32Array(4),new Float32Array(4)];
let frameStamp=-1;
function resetCargoFx(now){
frameStamp=now;
beamMesh.count=airMesh.count=lampMesh.count=beaconMesh.count=0;
beamMesh.visible=airMesh.visible=lampMesh.visible=beaconMesh.visible=!1
}
function syncCargo(entry,distSq,alpha,ctx){
const g=entry.g,ud=g.userData;
const vis=!1!==entry.inView&&g.visible;
const tier=centralTier(ud.tier??0,distSq);
ud.tier=tier;ud.inView=vis;
coreSpatial.upsert("cargo:"+(ud.id??entry.id??ud.presetIdx),{domain:"water",x:g.position.x,y:g.position.y,z:g.position.z,prevX:ud._px,prevZ:ud._pz,r:4.5});ud._px=g.position.x;ud._pz=g.position.z;
const far=tier>=2;
if(ud.cargoFar!==far){ud.cargoFar=far,ud.bodyMesh.geometry=(far?farGeos:nearGeos)[ud.presetIdx][ud.themeIdx]}
if(!vis)return;
const now=ctx.harbourTime.value;
if(frameStamp!==now)resetCargoFx(now);
const gain=ctx.lighting.effectGain();
waterBeamMat.uniforms.uGain.value=airMat.uniforms.uGain.value=lampMat.uniforms.uGain.value=beaconMat.uniforms.uGain.value=gain;
if(gain<=_LE.cargo.gainThreshold||alpha<=_LE.cargo.alphaThreshold)return;
ensureWetMask(ctx);
g.updateMatrixWorld(!0);
const pr=CARGO_PRESETS[ud.presetIdx],wy=ctx.getWaterY(),spreadTan=Math.tan(CARGO_CFG.spreadRad);
airMat.uniforms.uWaterY.value=wy;
for(let k=0;k<4;k++)hitBuf[k][3]=0;
let validHits=0,avgX=0,avgZ=0,maxR=1.2;
for(let liIdx=0;liIdx<pr.lampMeta.length;liIdx++){
const lm=pr.lampMeta[liIdx];
tmpOrig.set(lm.origin[0],lm.origin[1],lm.origin[2]).applyMatrix4(g.matrixWorld);
tmpDir.set(lm.dir[0],lm.dir[1],lm.dir[2]).transformDirection(g.matrixWorld);
if(lampMesh.count<maxL){
const li=lampMesh.count++;
tmpObj.position.copy(tmpOrig),tmpObj.rotation.set(0,0,0),tmpObj.scale.setScalar(far?_LE.cargo.lampScaleFar:_LE.cargo.lampScaleNear),tmpObj.updateMatrix();
lampMesh.setMatrixAt(li,tmpObj.matrix),lampAttr.setX(li,alpha);
lampMesh.visible=!0,lampMesh.instanceMatrix.needsUpdate=lampAttr.needsUpdate=!0,lampMesh.boundingSphere=null
}
if(tmpDir.y<-1e-4){
const dist=(wy-tmpOrig.y)/tmpDir.y;
if(dist>1&&dist<40){
const hx=tmpOrig.x+tmpDir.x*dist,hz=tmpOrig.z+tmpDir.z*dist,sr=Math.max(.9,dist*spreadTan);
hitBuf[liIdx][0]=hx,hitBuf[liIdx][1]=hz,hitBuf[liIdx][2]=sr,hitBuf[liIdx][3]=.68;
avgX+=hx,avgZ+=hz,validHits++,maxR=Math.max(maxR,sr);
if(airMesh.count<maxL){
const ai=airMesh.count++;
airMesh.setMatrixAt(ai,identMat);
aAirP.setXYZW(ai,tmpOrig.x,tmpOrig.y,tmpOrig.z,alpha);
aAirH.setXYZW(ai,hx,wy+CARGO_CFG.waterOffset,hz,sr*.9);
airMesh.visible=!0,airMesh.instanceMatrix.needsUpdate=aAirP.needsUpdate=aAirH.needsUpdate=!0,airMesh.boundingSphere=null
}
}
}
}
/* วางแผ่นแสงผิวน้ำรวม 1 ผืนต่อเรือที่ getWaterY()+0.036 ครอบจุดตกกระทบจริงทั้ง 3–4 ดวง */
if(validHits>0&&beamMesh.count<maxV){
const bi=beamMesh.count++,cx=avgX/validHits,cz=avgZ/validHits,yaw=g.rotation.y,sY=Math.sin(yaw),cY=Math.cos(yaw);
tmpObj.position.set(cx,wy+CARGO_CFG.waterOffset,cz),tmpObj.rotation.set(0,yaw,0),tmpObj.scale.set(maxR*6.6,1,maxR*10.2),tmpObj.updateMatrix();
beamMesh.setMatrixAt(bi,tmpObj.matrix);
aW0.setXYZW(bi,hitBuf[0][0],hitBuf[0][1],hitBuf[0][2],hitBuf[0][3]);
aW1.setXYZW(bi,hitBuf[1][0],hitBuf[1][1],hitBuf[1][2],hitBuf[1][3]);
aW2.setXYZW(bi,hitBuf[2][0],hitBuf[2][1],hitBuf[2][2],hitBuf[2][3]);
aW3.setXYZW(bi,hitBuf[3][0],hitBuf[3][1],hitBuf[3][2],hitBuf[3][3]);
aWM.setXYZW(bi,sY,cY,alpha,validHits);
beamMesh.visible=!0,beamMesh.instanceMatrix.needsUpdate=aW0.needsUpdate=aW1.needsUpdate=aW2.needsUpdate=aW3.needsUpdate=aWM.needsUpdate=!0,beamMesh.boundingSphere=null
}
if(beaconMesh.count<maxV){
const ri=beaconMesh.count++,ba=ud.beaconAnchor;
tmpVec.set(ba[0],ba[1],ba[2]).applyMatrix4(g.matrixWorld);
tmpObj.position.copy(tmpVec),tmpObj.rotation.set(0,0,0),tmpObj.scale.setScalar(far?_LE.cargo.beaconScaleFar:_LE.cargo.beaconScaleNear),tmpObj.updateMatrix();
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
const L=CARGO_CFG.hullLength,W=CARGO_CFG.hullWidth,uw=2.4*W,fwd=.58*L,rear=1.65*L,len=fwd+rear,zc=.5*(fwd-rear);
const g=new T.PlaneGeometry(uw,len,1,1);
g.rotateX(-Math.PI/2),g.translate(0,0,zc);
wakeCache[1]=g
}
/* แยกสตรีมสุ่ม 3 ชุดอิสระครั้งเดียวตอนสร้างเรือ: 1) ตัวตนเรือ 2) ความเร็ว/ความเฉื่อย 3) คลื่นประจำลำ */
const idRng=cargoRng((index+1)*7919+31337);
const spdRng=cargoRng((index+1)*65537+4242);
const wakeRng=cargoRng((index+1)*193939+9187);
const pi=Math.floor(idRng()*CARGO_PRESETS.length),ti=Math.floor(idRng()*CARGO_THEMES.length),pr0=CARGO_PRESETS[pi];
const bodyMesh=new T.Mesh(assets.nearGeos[pi][ti],assets.mat.clone());
r.add(bodyMesh);
const loads=[];
for(let i=0;i<3;i++){
const m=new T.Mesh(assets.tarpGeo,assets.tarpBase.clone());
m.visible=!1,r.add(m),loads.push(m)
}
const speedMul=CARGO_CFG.speedMin+CARGO_CFG.speedSpan*spdRng();
const tauAcc=CARGO_CFG.tauAccMin+CARGO_CFG.tauAccSpan*spdRng(),tauDec=CARGO_CFG.tauDecMin+CARGO_CFG.tauDecSpan*spdRng();
const wakeVar={len:.85+.3*wakeRng(),wid:.9+.2*wakeRng(),freq:.85+.3*wakeRng(),op:.8+.2*wakeRng(),phase:wakeRng()};
r.userData={
cargoIndex:index,tripCount:0,presetIdx:pi,themeIdx:ti,presetId:pr0.id,
tier:0,cargoFar:!1,cargoFrac:0,speedMul,targetSpeed:null,tauAcc,tauDec,wakeVar,
bodyMesh,loads,beaconPhase:idRng()*4,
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
const frac=1===dir?.5+.5*rng():.2*rng();
ud.cargoFrac=frac;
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