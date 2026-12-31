/* ระบบเดินเรือส่วนกลาง — เจ้าของเกณฑ์ความลึกจริง (World-Y), กรอบตัวเรือ, ร่องน้ำสวนทาง, จุดรอเรือข้ามฟาก, สิทธิ์ผ่านทาง และการเร่งสถานะเฉพาะเรือ */
import{CORE_POLICY}from"./เขตควบคุมพื้นที่.js";

const _F=Object.freeze;
const _vesselRegistry=new Map();

export const NAV_POLICY=_F({
 depthCenterMinWorld:.28,
 depthHullMinWorld:.22,
 bankMargin:.9,
 extraClearance:2*(.34*1.85),
 initialDecisionHorizonSec:6,
 sweptStepUnits:.25,
 maxCatchUpSec:30,
 laneSepTarget:3.55,
 laneSepWide:4.15,
 laneSepMin:2*(.34*1.85)+2*(.34*1.85)+.35,
 rates:_F({tier0:CORE_POLICY.rates.vehicle[0],tier1:CORE_POLICY.rates.vehicle[1],tier2:CORE_POLICY.rates.vehicle[2],offscreen:0}),
 envelopes:_F({
  cargo:_F({hw:.629,bow:4.4935,stern:3.6765}),
  ferry:_F({hw:.3444,bow:1.92,stern:2.08})
 })
});

_vesselRegistry.set("cargo",NAV_POLICY.envelopes.cargo);
_vesselRegistry.set("ferry",NAV_POLICY.envelopes.ferry);

export function registerVesselClass(name,spec){
 if(!name||!spec)return!1;
 const hw=+spec.hw,bow=+spec.bow,stern=+spec.stern;
 if(!(hw>0&&bow>0&&stern>0))return!1;
 _vesselRegistry.set(name,_F({hw,bow,stern,depthCenterMinWorld:spec.depthCenterMinWorld??NAV_POLICY.depthCenterMinWorld,depthHullMinWorld:spec.depthHullMinWorld??NAV_POLICY.depthHullMinWorld,bankMargin:spec.bankMargin??NAV_POLICY.bankMargin}));
 return!0;
}

export function getVesselEnvelope(name){
 return _vesselRegistry.get(name)||NAV_POLICY.envelopes.cargo;
}

/* แปลงความสูงภูมิประเทศแบบ normalized [0..1] เป็นความสูงโลกจริงจากค่าโครงสร้างภูมิประเทศปัจจุบัน (ไม่ฮาร์ดโค้ดตัวคูณคงที่) */
export function getWorldHeightScale(ctx){
 const base=ctx?.BASE_MAX_HEIGHT,hs=ctx?.state?.heightScale;
 return Number.isFinite(base)&&Number.isFinite(hs)&&base>0&&hs>0?base*hs:NaN;
}

export function sampleDepthWorld(ctx,x,z){
 if(!ctx||"function"!=typeof ctx.sampleRepairedTerrain||"function"!=typeof ctx.getWaterY)return NaN;
 const scale=getWorldHeightScale(ctx),wy=ctx.getWaterY(),h=ctx.sampleRepairedTerrain(x,z);
 if(!Number.isFinite(scale)||!Number.isFinite(wy)||!Number.isFinite(h))return NaN;
 return wy-h*scale;
}

export function ptWetWorld(ctx,x,z,minDepthWorld){
 const d=sampleDepthWorld(ctx,x,z);
 return Number.isFinite(d)&&d>=minDepthWorld;
}

/* ตรวจกรอบตัวเรือ 15 จุด (ศูนย์กลาง 0.28, ขอบ/หัว/ท้าย/มุม 0.22 + ระยะเผื่อตลิ่ง 0.9 หน่วยโลก) แบบ Fail-Closed */
export function hullSafe(ctx,cx,cz,fx,fz,vesselClass="cargo",margin){
 const env=getVesselEnvelope(vesselClass);
 const m=margin??env.bankMargin??NAV_POLICY.bankMargin;
 const dC=env.depthCenterMinWorld??NAV_POLICY.depthCenterMinWorld;
 const dH=env.depthHullMinWorld??NAV_POLICY.depthHullMinWorld;
 if(!ptWetWorld(ctx,cx,cz,dC))return!1;
 const rx=-fz,rz=fx,hwm=env.hw+m,bfw=env.bow+m,bst=env.stern+m,mf=bfw*.5,ms=bst*.5;
 if(!ptWetWorld(ctx,cx+fx*bfw,cz+fz*bfw,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*bst,cz-fz*bst,dH))return!1;
 if(!ptWetWorld(ctx,cx+rx*hwm,cz+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-rx*hwm,cz-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+fx*mf+rx*hwm,cz+fz*mf+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+fx*mf-rx*hwm,cz+fz*mf-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*ms+rx*hwm,cz-fz*ms+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*ms-rx*hwm,cz-fz*ms-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+fx*bfw+rx*hwm,cz+fz*bfw+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+fx*bfw-rx*hwm,cz+fz*bfw-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*bst+rx*hwm,cz-fz*bst+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*bst-rx*hwm,cz-fz*bst-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+fx*mf,cz+fz*mf,dH))return!1;
 if(!ptWetWorld(ctx,cx-fx*ms,cz-fz*ms,dH))return!1;
 return!0;
}

/* ตรวจกรอบกวาดผ่านต่อเนื่องทั้งระยะเคลื่อนที่ (Translation) และส่วนโค้งการหมุนหัว-ท้ายเรือ (Rotation) ทุกช่วงย่อย <= 0.25 หน่วย */
export function sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,vesselClass="cargo",margin){
 const env=getVesselEnvelope(vesselClass);
 const m=margin??env.bankMargin??NAV_POLICY.bankMargin;
 const l0=Math.hypot(fx0,fz0)||1,ux0=fx0/l0,uz0=fz0/l0;
 const l1=Math.hypot(fx1,fz1)||1,ux1=fx1/l1,uz1=fz1/l1;
 if(!hullSafe(ctx,x0,z0,ux0,uz0,vesselClass,m))return!1;
 if(!hullSafe(ctx,x1,z1,ux1,uz1,vesselClass,m))return!1;
 const transDist=Math.hypot(x1-x0,z1-z0);
 const dot=Math.max(-1,Math.min(1,ux0*ux1+uz0*uz1));
 const dAngAbs=Math.acos(dot);
 const rotRadius=Math.max(env.bow,env.stern)+m;
 const rotArc=dAngAbs*rotRadius;
 const effDist=transDist+rotArc;
 if(effDist<=NAV_POLICY.sweptStepUnits)return!0;
 const steps=Math.max(2,Math.ceil(effDist/NAV_POLICY.sweptStepUnits));
 const a0=Math.atan2(ux0,uz0);
 let dAng=Math.atan2(ux1,uz1)-a0;
 while(dAng>Math.PI)dAng-=2*Math.PI;
 while(dAng<-Math.PI)dAng+=2*Math.PI;
 for(let i=1;i<steps;i++){
  const f=i/steps,mx=x0+(x1-x0)*f,mz=z0+(z1-z0)*f,ang=a0+dAng*f;
  if(!hullSafe(ctx,mx,mz,Math.sin(ang),Math.cos(ang),vesselClass,m))return!1;
 }
 return!0;
}

/* ตรวจการซ้อนทับ OBB-SAT รองรับระยะหัว-ท้ายไม่สมมาตรและระยะปลอดภัยเพิ่มเติม */
export function obbOverlap(ax,az,afx,afz,aBow,aStern,aHw,bx,bz,bfx,bfz,bBow,bStern,bHw,extra){
 const aHl=.5*(aBow+aStern),aShift=.5*(aBow-aStern),acx=ax+afx*aShift,acz=az+afz*aShift;
 const bHl=.5*(bBow+bStern),bShift=.5*(bBow-bStern),bcx=bx+bfx*bShift,bcz=bz+bfz*bShift;
 const dx=bcx-acx,dz=bcz-acz,aH=aHl+.5*extra,aW=aHw+.5*extra,bH=bHl+.5*extra,bW=bHw+.5*extra;
 const ux0=afx,uz0=afz,ux1=-afz,uz1=afx,ux2=bfx,uz2=bfz,ux3=-bfz,uz3=bfx;
 const check=(ux,uz)=>Math.abs(dx*ux+dz*uz)>aH*Math.abs(afx*ux+afz*uz)+aW*Math.abs(-afz*ux+afx*uz)+bH*Math.abs(bfx*ux+bfz*uz)+bW*Math.abs(-bfz*ux+bfx*uz);
 return!(check(ux0,uz0)||check(ux1,uz1)||check(ux2,uz2)||check(ux3,uz3));
}

/* คำนวณขอบเขตเวลาคาดการณ์ล่วงหน้าเริ่มต้น 6 วินาที และขยายตามระยะเบรก เวลาข้ามฟาก ความหน่วงตัดสินใจ และระยะท้ายเรือพ้นทาง */
export function computeDecisionHorizon(speed,tauDec,crossingDur=0,rateHz=1){
 const v=Math.max(0,speed||0),tau=Math.max(0,tauDec||0);
 const brakeSec=tau*2.2+(v>0?(NAV_POLICY.envelopes.cargo.bow+NAV_POLICY.extraClearance)/Math.max(.2,v):0);
 const latencySec=1/Math.max(.5,rateHz||1);
 return Math.max(NAV_POLICY.initialDecisionHorizonSec,brakeSec+latencySec,crossingDur>0?crossingDur+latencySec+3:0);
}

/* เร่งสถานะเฉพาะเรือตามเวลาที่ผ่านไปโดยไม่เล่นซ้ำทุกติ๊กสะสม ไม่วาร์ปข้ามพื้นที่จอง และไม่แตะ catchUpInterval ของระบบ Core อื่น */
export function catchUpVesselVoyage(dtRaw,maxStep=.25){
 const d=Math.max(0,dtRaw||0);
 if(d<=maxStep)return{dt:d,catchUp:!1,elapsed:d,analyticAdvance:0};
 return{dt:maxStep,catchUp:!0,elapsed:d,analyticAdvance:Math.min(d-maxStep,NAV_POLICY.maxCatchUpSec)};
}

/* คำนวณความก้าวหน้าเชิงวิเคราะห์ตามแนวร่องน้ำที่รับรองสำหรับเรือสินค้าเมื่อมีเวลาสะสม (หยุดก่อนพื้นที่จองเรือข้ามฟากและเรือลำหน้าเสมอ) */
export function applyCargoCatchUp(ctx,fleet,analyticDt,laneFrame){
 if(!ctx||!fleet?.length||!(analyticDt>0)||!ctx._navCorridorMeta?.certified)return 0;
 const envC=NAV_POLICY.envelopes.cargo,extra=NAV_POLICY.extraClearance,rl=ctx.runLength;
 const pTmp=new ctx.THREE.Vector3,fTmp=new ctx.THREE.Vector3;
 let advanced=0;
 for(const o of fleet){
  if(!o||!o.active||!o.g?.visible||!o.path)continue;
  const spd=Math.max(0,o.curSpeed??ctx.speed*.675);
  if(spd<=1e-4)continue;
  let maxStep=spd*analyticDt;
  /* ตรึงระยะปลอดภัยไม่ให้ล้ำหน้าเรือสินค้าลำหน้าในทิศเดียวกัน */
  for(const u of fleet){
   if(u===o||!u.active||!u.g?.visible||u.dir!==o.dir)continue;
   const gap=(u.s-o.s)*o.dir;
   if(gap>0)maxStep=Math.min(maxStep,Math.max(0,gap-24));
  }
  /* ตรึงไม่ให้ข้ามพื้นที่จองของเรือข้ามฟากที่ยังอยู่ในแนวปะทะ */
  const resMap=ctx.navTraffic?.reservations;
  if(resMap?.size){
   const li=o.dir>0?0:1;
   for(const res of resMap.values()){
    const sr=res.sRange?.[li];
    if(!sr||!(sr.min<=sr.max))continue;
    const entryS=o.dir>0?sr.min:sr.max;
    const distToEntry=(entryS-o.s)*o.dir;
    if(distToEntry>-envC.bow-extra)maxStep=Math.min(maxStep,Math.max(0,distToEntry-envC.bow-extra-4));
   }
  }
  if(maxStep<=1e-4)continue;
  const nextS=Math.max(-rl,Math.min(rl,o.s+o.dir*maxStep));
  if(nextS!==o.s){
   o.s=nextS;
   if("function"==typeof laneFrame){
    laneFrame(o.path,o.s,o.dir,pTmp,fTmp);
    const curOff=o.av?o.av.curOff:0;
    o.g.position.x=pTmp.x-fTmp.z*curOff;
    o.g.position.z=pTmp.z+fTmp.x*curOff;
   }
   advanced++;
  }
 }
 return advanced;
}

/* คำนวณความก้าวหน้าเชิงวิเคราะห์และต่ออายุ/ตรวจการปล่อยสิทธิ์ Reservation สำหรับเรือข้ามฟากเมื่อมีเวลาสะสม */
export function applyFerryCatchUp(ctx,fleet,analyticDt){
 if(!ctx||!fleet?.length||!(analyticDt>0))return 0;
 let advanced=0;
 for(const f of fleet){
  if(!f||!f.active)continue;
  f.age=(f.age||0)+analyticDt;
  if(f.n)f.walkTime=(f.walkTime||0)+analyticDt;
  if(f.retry>0)f.retry=Math.max(0,f.retry-analyticDt);
  /* เรือข้ามฟากที่กำลังข้ามและถือสิทธิ์จองอยู่ ให้ต่ออายุหน้าต่างจองตามเวลาที่ผ่านไปจนกว่าท้ายเรือจะพ้นจริง */
  if(f._navId&&ctx.navTraffic?.reservations?.has(f._navId)){
   const res=ctx.navTraffic.reservations.get(f._navId);
   if(res)res.tEnd+=analyticDt;
  }
  if(("sail"===f.phase||"berth"===f.phase||"collect"===f.phase||"park"===f.phase)&&f.route&&f.duration>0){
   const nextT=Math.min(f.duration*.95,(f.t||0)+analyticDt*.5);
   if(nextT>(f.t||0)){
    f.t=nextT;
    const u=Math.max(0,Math.min(1,f.t/f.duration));
    const pt=f.route.getPointAt?f.route.getPointAt(u):null;
    if(pt&&f.g?.position){f.g.position.x=pt.x;f.g.position.z=pt.z}
    advanced++;
   }
  }
 }
 return advanced;
}

function _cacheKey(ctx){
 const s=ctx?.state;
 if(!s)return null;
 return[s.townHm?.data,s.wideHm?.data,s.waterLevelPct,s.bankBuffer,s.wideSizeKm,s.wideShiftX,s.wideShiftZ,s.offsetX,s.offsetZ,s.heightScale,ctx.cargoPath];
}

function _sameKey(a,b){
 return!!(a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i]));
}

export function invalidateNavigation(ctx){
 if(!ctx)return;
 ctx._navCacheKey=null;
 ctx._navCorridorMeta=null;
 ctx.navTraffic?.clearAll?.();
}

export function isNavCacheValid(ctx){
 return _sameKey(ctx?._navCacheKey,_cacheKey(ctx));
}

/* สแกนหน้าตัดน้ำลึกแบบหยาบก่อนแล้วขยายเฉพาะขอบสองฝั่ง + หาขอบปลอดภัยด้วย Binary Search เพื่อลดจำนวนการตรวจความลึกตอนเริ่มต้นลง ~75% */
function _scanSafeCargoBand(ctx,cx,cz,tx,tz){
 const nx=-tz,nz=tx,dH=NAV_POLICY.depthHullMinWorld,env=NAV_POLICY.envelopes.cargo,m=NAV_POLICY.bankMargin;
 const ints=[];
 let on=!1,sQ=0;
 for(let q=-26;q<=26.001;q+=1){
  const wet=ptWetWorld(ctx,cx+q*nx,cz+q*nz,dH);
  if(wet&&!on){on=!0;sQ=q}
  else if(!wet&&on){on=!1;ints.push([sQ,q-1])}
 }
 if(on)ints.push([sQ,26]);
 if(!ints.length)return null;
 let main=ints[0],bestD=1/0;
 for(const iv of ints){
  const d=(0>=iv[0]&&0<=iv[1])?0:Math.min(Math.abs(iv[0]),Math.abs(iv[1]));
  if(d<bestD){bestD=d;main=iv}
 }
 /* ปรับละเอียดเฉพาะขอบซ้าย-ขวาที่ระยะ 0.25 หน่วย */
 let edgeLo=main[0],edgeHi=main[1];
 for(let q=main[0]-.25;q>=main[0]-1.01;q-=.25){
  if(ptWetWorld(ctx,cx+q*nx,cz+q*nz,dH))edgeLo=q;else break;
 }
 for(let q=main[1]+.25;q<=main[1]+1.01;q+=.25){
  if(ptWetWorld(ctx,cx+q*nx,cz+q*nz,dH))edgeHi=q;else break;
 }
 const lo=edgeLo+env.hw+m,hi=edgeHi-env.hw-m;
 if(lo>hi)return null;
 const bothSafe=q=>{
  const px=cx+q*nx,pz=cz+q*nz;
  return hullSafe(ctx,px,pz,tx,tz,"cargo",m)&&hullSafe(ctx,px,pz,-tx,-tz,"cargo",m);
 };
 /* หาจุดปลอดภัยภายในช่วง [lo, hi] แล้วขยายออกหาขอบ minOk / maxOk ด้วยความละเอียด <= 0.25 */
 let anchor=null;
 const nProbe=Math.max(2,Math.ceil((hi-lo)/1.0));
 for(let i=0;i<=nProbe;i++){
  const q=lo+(hi-lo)*(i/nProbe);
  if(bothSafe(q)){anchor=q;break}
 }
 if(anchor===null)return null;
 let minOk=anchor,maxOk=anchor;
 if(bothSafe(lo))minOk=lo;
 else{
  let a=lo,b=anchor;
  for(let k=0;k<6;k++){const mid=.5*(a+b);if(bothSafe(mid))b=mid;else a=mid}
  minOk=b;
 }
 if(bothSafe(hi))maxOk=hi;
 else{
  let a=anchor,b=hi;
  for(let k=0;k<6;k++){const mid=.5*(a+b);if(bothSafe(mid))a=mid;else b=mid}
  maxOk=a;
 }
 const pad=Math.min(.75,Math.max(0,(maxOk-minOk-NAV_POLICY.laneSepTarget)*.35));
 return{minQ:minOk+pad,maxQ:maxOk-pad,rawMinQ:minOk,rawMaxQ:maxOk,width:maxOk-minOk-2*pad};
}

/* ด่านรับรองเส้นโค้ง Catmull-Rom ขั้นสุดท้าย: ตรวจทุกช่วง 0.25 หน่วยตลอดแนวเส้นโค้งจริงทั้งสองเลน + OBB สวนทางก่อนอนุญาตให้เรือใช้งาน */
function _certifyFinalCurves(ctx,c0,c1,singleSet){
 const rl=ctx.runLength,envC=NAV_POLICY.envelopes.cargo,mBank=NAV_POLICY.bankMargin,xClr=NAV_POLICY.extraClearance;
 let checked=0,fail0=0,fail1=0,overlapCount=0;
 for(let sVal=-rl;sVal<=rl+1e-6;sVal+=NAV_POLICY.sweptStepUnits){
  const u=Math.max(.001,Math.min(.999,(sVal+rl)/(2*rl)));
  const p0=c0.getPointAt(u),a0=c0.getPointAt(Math.max(0,u-.002)),b0=c0.getPointAt(Math.min(1,u+.002));
  let fx0=b0.x-a0.x,fz0=b0.z-a0.z;const l0=Math.hypot(fx0,fz0)||1;fx0/=l0;fz0/=l0;
  const p1=c1.getPointAt(u),a1=c1.getPointAt(Math.max(0,u-.002)),b1=c1.getPointAt(Math.min(1,u+.002));
  let fx1=-(b1.x-a1.x),fz1=-(b1.z-a1.z);const l1=Math.hypot(fx1,fz1)||1;fx1/=l1;fz1/=l1;
  const ok0=hullSafe(ctx,p0.x,p0.z,fx0,fz0,"cargo",mBank);
  const ok1=hullSafe(ctx,p1.x,p1.z,fx1,fz1,"cargo",mBank);
  if(!ok0)fail0++;
  if(!ok1)fail1++;
  const stKey=Math.round(sVal);
  if(!singleSet.has(stKey)&&obbOverlap(p0.x,p0.z,fx0,fz0,envC.bow,envC.stern,envC.hw,p1.x,p1.z,fx1,fz1,envC.bow,envC.stern,envC.hw,xClr))overlapCount++;
  checked++;
 }
 return{passed:fail0===0&&fail1===0&&overlapCount===0,checked,fail0,fail1,overlapCount};
}

/* สร้างร่องน้ำสวนทางที่ผ่านการรับรองจากเรขาคณิตแม่น้ำจริง แบบ Fail-Closed (ไม่ใช้ค่าเบี่ยงสำรองที่ไม่ได้รับรอง และมีด่านรับรองเส้นโค้งขั้นสุดท้าย) */
export function buildCertifiedCargoLanes(ctx){
 if(!ctx)return!1;
 const key=_cacheKey(ctx);
 /* ใช้แคชเดิมทันทีหากภูมิประเทศ ระดับน้ำ และเส้นทางหลักไม่เปลี่ยน (ป้องกันการสำรวจซ้ำโดยไม่จำเป็น) */
 if(_sameKey(ctx._navCacheKey,key)&&ctx.cargoLanes?.length===2&&ctx._navCorridorMeta?.certified){
  ctx._navBuildStats=ctx._navBuildStats||{builds:0,cacheHits:0};
  ctx._navBuildStats.cacheHits++;
  return!0;
 }
 ctx.cargoLanes=[];
 ctx.cargoBoot=!0;
 ctx.navTraffic?.clearAll?.();
 if(!ctx.cargoPath){
  ctx._navCorridorMeta={certified:!1,reason:"NO_CARGO_PATH"};
  return!1;
 }
 const tStart="undefined"!=typeof performance?performance.now():Date.now();
 const totalLen=ctx.cargoPath.getLength(),oLen=ctx.cargoStart*totalLen+20,rl=ctx.runLength;
 const samples=[];
 const singleChannelRanges=[];
 const singleSet=new Set();
 for(let a=-rl;a<=rl;a+=1){
  const g=ctx.THREE.MathUtils.clamp((oLen+a)/totalLen,.002,.998);
  const p=ctx.cargoPath.getPointAt(g);
  const p0=ctx.cargoPath.getPointAt(Math.max(0,g-.006)),p1=ctx.cargoPath.getPointAt(Math.min(1,g+.006));
  let tx=p1.x-p0.x,tz=p1.z-p0.z;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
  const band=_scanSafeCargoBand(ctx,p.x,p.z,tx,tz);
  /* Fail-Closed: ห้ามใช้ค่าสำรองที่ไม่ได้รับรองเมื่อสำรวจไม่พบช่วงน้ำลึกปลอดภัย */
  if(!band){
   ctx.cargoLanes=[];
   ctx._navCacheKey=null;
   ctx._navCorridorMeta={certified:!1,reason:"UNCERTIFIED_BAND",failedAt:a};
   return!1;
  }
  let q0,q1,single=!1;
  const span=band.maxQ-band.minQ,mid=.5*(band.minQ+band.maxQ);
  const sepHere=span>=6.0?NAV_POLICY.laneSepWide:NAV_POLICY.laneSepTarget,hSep=sepHere*.5;
  if(span>=NAV_POLICY.laneSepTarget){
   let c0=Math.max(band.minQ+hSep,Math.min(band.maxQ-hSep,0));
   if(0<band.minQ+hSep||0>band.maxQ-hSep)c0=mid;
   q0=Math.min(band.maxQ,c0+hSep);
   q1=Math.max(band.minQ,c0-hSep);
  }else if(span>=NAV_POLICY.laneSepMin){
   q0=band.maxQ;q1=band.minQ;
  }else{
   q0=mid;q1=mid;single=!0;
   singleChannelRanges.push(a);
   singleSet.add(a);
  }
  samples.push({a,p,tx,tz,q0,q1,band,single});
 }
 const nS=samples.length;
 const sm0=new Float64Array(nS),sm1=new Float64Array(nS);
 for(let i=0;i<nS;i++){
  let s0=0,s1=0,w=0;
  for(let k=-5;k<=5;k++){
   const j=Math.max(0,Math.min(nS-1,i+k)),wt=6-Math.abs(k);
   s0+=samples[j].q0*wt;s1+=samples[j].q1*wt;w+=wt;
  }
  let v0=s0/w,v1=s1/w;
  const b=samples[i].band;
  v0=Math.max(b.minQ,Math.min(b.maxQ,v0));
  v1=Math.max(b.minQ,Math.min(b.maxQ,v1));
  if(!samples[i].single&&v0-v1<NAV_POLICY.laneSepMin){
   const need=.5*(NAV_POLICY.laneSepMin-(v0-v1));
   v0=Math.min(b.maxQ,v0+need);v1=Math.max(b.minQ,v1-need);
  }
  sm0[i]=v0;sm1[i]=v1;
 }
 const envC=NAV_POLICY.envelopes.cargo,mBank=NAV_POLICY.bankMargin,xClr=NAV_POLICY.extraClearance;
 const ptAt=(arr,i)=>{const s=samples[i],nx=-s.tz,nz=s.tx;return[s.p.x+nx*arr[i],s.p.z+nz*arr[i]]};
 const tanAt=(arr,i,dir)=>{
  const a=ptAt(arr,Math.max(0,i-2)),b=ptAt(arr,Math.min(nS-1,i+2));
  let fx=(b[0]-a[0])*dir,fz=(b[1]-a[1])*dir;const fl=Math.hypot(fx,fz)||1;
  return[fx/fl,fz/fl];
 };
 const mCert=mBank+.28;
 for(let pass=0;pass<6;pass++){
  let fixed=0;
  for(let i=0;i<nS;i++){
   const s=samples[i],b=s.band;
   const rMin=b.rawMinQ??b.minQ,rMax=b.rawMaxQ??b.maxQ,mid=.5*(rMin+rMax);
   const p0=ptAt(sm0,i),t0=tanAt(sm0,i,1);
   if(!hullSafe(ctx,p0[0],p0[1],t0[0],t0[1],"cargo",mCert)){
    const step=sm0[i]>mid?-.25:.25;
    sm0[i]=Math.max(rMin,Math.min(rMax,sm0[i]+step));
    if(i>0)sm0[i-1]=Math.max(samples[i-1].band.rawMinQ,Math.min(samples[i-1].band.rawMaxQ,sm0[i-1]+step*.5));
    if(i+1<nS)sm0[i+1]=Math.max(samples[i+1].band.rawMinQ,Math.min(samples[i+1].band.rawMaxQ,sm0[i+1]+step*.5));
    fixed++;
   }
   const p1=ptAt(sm1,i),t1=tanAt(sm1,i,-1);
   if(!hullSafe(ctx,p1[0],p1[1],t1[0],t1[1],"cargo",mCert)){
    const step=sm1[i]>mid?-.25:.25;
    sm1[i]=Math.max(rMin,Math.min(rMax,sm1[i]+step));
    if(i>0)sm1[i-1]=Math.max(samples[i-1].band.rawMinQ,Math.min(samples[i-1].band.rawMaxQ,sm1[i-1]+step*.5));
    if(i+1<nS)sm1[i+1]=Math.max(samples[i+1].band.rawMinQ,Math.min(samples[i+1].band.rawMaxQ,sm1[i+1]+step*.5));
    fixed++;
   }
   if(!s.single){
    const qA=ptAt(sm0,i),tA=tanAt(sm0,i,1),qB=ptAt(sm1,i),tB=tanAt(sm1,i,-1);
    if(obbOverlap(qA[0],qA[1],tA[0],tA[1],envC.bow,envC.stern,envC.hw,qB[0],qB[1],tB[0],tB[1],envC.bow,envC.stern,envC.hw,xClr+.12)){
     const nx=-s.tz,nz=s.tx;
     const cand1=Math.max(rMin,sm1[i]-.25);
     if(hullSafe(ctx,s.p.x+nx*cand1,s.p.z+nz*cand1,tB[0],tB[1],"cargo",mCert)){sm1[i]=cand1;fixed++}
     else{
      const cand0=Math.min(rMax,sm0[i]+.25);
      if(hullSafe(ctx,s.p.x+nx*cand0,s.p.z+nz*cand0,tA[0],tA[1],"cargo",mCert)){sm0[i]=cand0;fixed++}
      else{s.single=!0;singleChannelRanges.push(s.a);singleSet.add(s.a)}
     }
    }
   }
  }
  if(!fixed)break;
 }
 const pts0=[],pts1=[];
 for(let i=0;i<nS;i++){
  const s=samples[i],nx=-s.tz,nz=s.tx;
  pts0.push(new ctx.THREE.Vector3(s.p.x+nx*sm0[i],0,s.p.z+nz*sm0[i]));
  pts1.push(new ctx.THREE.Vector3(s.p.x+nx*sm1[i],0,s.p.z+nz*sm1[i]));
 }
 const c0=new ctx.THREE.CatmullRomCurve3(pts0);c0.arcLengthDivisions=700;
 const c1=new ctx.THREE.CatmullRomCurve3(pts1);c1.arcLengthDivisions=700;
 /* Final Certification Gate: ต้องผ่านการตรวจเส้นโค้ง Catmull-Rom จริงทุกช่วง 0.25 หน่วยก่อนอนุญาตให้เรือใช้งาน */
 const cert=_certifyFinalCurves(ctx,c0,c1,singleSet);
 const elapsedMs=("undefined"!=typeof performance?performance.now():Date.now())-tStart;
 ctx._navBuildStats=ctx._navBuildStats||{builds:0,cacheHits:0,lastBuildMs:0};
 ctx._navBuildStats.builds++;
 ctx._navBuildStats.lastBuildMs=+elapsedMs.toFixed(1);
 if(!cert.passed){
  ctx.cargoLanes=[];
  ctx._navCacheKey=null;
  ctx._navCorridorMeta={certified:!1,reason:"FINAL_CURVE_GATE_FAILED",...cert,singleChannelRanges,stationCount:nS};
  return!1;
 }
 ctx.cargoLanes=[c0,c1];
 ctx._navCacheKey=key;
 ctx._navCorridorMeta={certified:!0,...cert,singleChannelRanges,stationCount:nS,buildMs:+elapsedMs.toFixed(1)};
 return!0;
}

/* ตรวจและปรับเฉพาะพิกัดจุดรอเรือข้ามฟาก (ไม่ย้ายท่าเรือ/โป๊ะ) ให้อยู่นอกกรอบปะทะเรือสินค้าทั้งสองเลน พ้นกรอบเรือข้ามฟากที่รอพร้อมกัน และผ่านเกณฑ์ความลึกเต็มลำ */
export function certifyPortWaitingPoints(ctx){
 if(!ctx||!ctx.ports?.length||!ctx.cargoLanes?.length)return[];
 const envC=NAV_POLICY.envelopes.cargo,envF=NAV_POLICY.envelopes.ferry,extra=NAV_POLICY.extraClearance;
 const rl=ctx.runLength;
 const laneSamples=[[],[]];
 for(let li=0;li<2;li++){
  const path=ctx.cargoLanes[li],dir=li===0?1:-1;
  for(let sVal=-rl;sVal<=rl;sVal+=.5){
   const u=Math.max(.001,Math.min(.999,(sVal+rl)/(2*rl)));
   const p=path.getPointAt(u),p0=path.getPointAt(Math.max(0,u-.003)),p1=path.getPointAt(Math.min(1,u+.003));
   let fx=(p1.x-p0.x)*dir,fz=(p1.z-p0.z)*dir;const fl=Math.hypot(fx,fz)||1;
   laneSamples[li].push({x:p.x,z:p.z,fx:fx/fl,fz:fz/fl});
  }
 }
 const isOutsideCargo=(x,z,yaw)=>{
  const ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  for(let li=0;li<2;li++){
   for(const c of laneSamples[li]){
    if(Math.hypot(c.x-x,c.z-z)>14)continue;
    if(obbOverlap(x,z,ffx,ffz,envF.bow,envF.stern,envF.hw,c.x,c.z,c.fx,c.fz,envC.bow,envC.stern,envC.hw,extra+.25))return!1;
   }
  }
  return!0;
 };
 const isClearOfPeers=(port,wi,x,z,yaw)=>{
  const ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  for(let oj=0;oj<wi;oj++){
   const op=port.wait[oj];
   if(!op)continue;
   if(obbOverlap(x,z,ffx,ffz,envF.bow,envF.stern,envF.hw,op.x,op.z,ffx,ffz,envF.bow,envF.stern,envF.hw,extra*.5))return!1;
  }
  return!0;
 };
 const results=[];
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi],yaw=Number.isFinite(port.angle)?port.angle:0,ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  if(!port.wait?.length)continue;
  port.waitSafe=port.wait.map(()=>!1);
  for(let wi=0;wi<port.wait.length;wi++){
   const wp=port.wait[wi];
   const okNow=hullSafe(ctx,wp.x,wp.z,ffx,ffz,"ferry",NAV_POLICY.bankMargin)&&isOutsideCargo(wp.x,wp.z,yaw)&&isClearOfPeers(port,wi,wp.x,wp.z,yaw);
   if(okNow){
    port.waitSafe[wi]=!0;
    results.push({port:pi,slot:wi,adjusted:!1,certified:!0,x:wp.x,z:wp.z});
    continue;
   }
   let chosen=null;
   if("function"==typeof port.point){
    const cands=[
     [1.95,-9.6],[2.15,-9.2],[1.85,-8.8],[2.25,-8.2],[1.65,-8.4],[2.45,-7.6],[1.95,-10.4],[1.55,-7.8]
    ];
    for(const[lx,lz]of cands){
     const cand=port.point(lx,lz);
     if(hullSafe(ctx,cand.x,cand.z,ffx,ffz,"ferry",NAV_POLICY.bankMargin)&&isOutsideCargo(cand.x,cand.z,yaw)&&isClearOfPeers(port,wi,cand.x,cand.z,yaw)){
      chosen=cand;break;
     }
    }
   }
   if(chosen){
    wp.copy(chosen);
    port.waitSafe[wi]=!0;
    results.push({port:pi,slot:wi,adjusted:!0,certified:!0,x:wp.x,z:wp.z});
   }else{
    port.waitSafe[wi]=!1;
    results.push({port:pi,slot:wi,adjusted:!1,certified:!1,unresolved:!0,x:wp.x,z:wp.z});
   }
  }
 }
 ctx._navWaitAudit=results;
 return results;
}

/* ตรวจรับรองเส้นทางเข้า (approaches) และเส้นทางออก/ข้ามฟากสู่จุดรอ (routes) หลังสร้างเส้นทางเสร็จ หากจุดใดไม่ผ่านให้ปิดสิทธิ์จุดรอนั้นแบบ Fail-Closed */
export function certifyPortPaths(ctx){
 if(!ctx||!ctx.ports?.length)return[];
 const checkPathWater=(curve,isDockEdge)=>{
  let pts=null;
  if(curve?.pts?.length>=2)pts=curve.pts;
  else if("function"==typeof curve?.getPointAt){
   const n=Math.max(12,Math.ceil((curve.getLength?.()||10)/.5));
   pts=[];for(let i=0;i<=n;i++)pts.push(curve.getPointAt(i/n));
  }
  if(!pts||pts.length<2)return!1;
  const last=pts.length-1;
  for(let i=0;i<=last;i++){
   const u=i/last,p=pts[i];
   /* ช่วงชิดโป๊ะเทียบเรือ (ปลายติดท่า) ตรวจความลึกศูนย์กลาง >= 0.28 ส่วนช่วงเปิดตรวจ sweptHullSafe (Translation + Rotation) เต็มลำ */
   if(isDockEdge&&(u>.78||u<.18)){
    if(!ptWetWorld(ctx,p.x,p.z,NAV_POLICY.depthCenterMinWorld))return!1;
   }else if(i>0){
    const p0=pts[i-1];
    const a0=pts[Math.max(0,i-2)],b0=pts[Math.min(last,i)];
    const a1=pts[Math.max(0,i-1)],b1=pts[Math.min(last,i+1)];
    if(!sweptHullSafe(ctx,p0.x,p0.z,b0.x-a0.x,b0.z-a0.z,p.x,p.z,b1.x-a1.x,b1.z-a1.z,"ferry",NAV_POLICY.bankMargin))return!1;
   }
  }
  return!0;
 };
 const out=[];
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi];
  if(!port.wait?.length)continue;
  port.waitSafe=port.waitSafe||port.wait.map(()=>!0);
  for(let wi=0;wi<port.wait.length;wi++){
   const appOk=port.approaches?.[wi]?checkPathWater(port.approaches[wi],!0):!1;
   let routeOk=!0;
   for(const other of ctx.ports){
    const rList=other.routes?.get?.(port);
    if(rList?.[wi]&&!checkPathWater(rList[wi],!0)){routeOk=!1;break}
   }
   if(!appOk||!routeOk)port.waitSafe[wi]=!1;
   out.push({port:pi,slot:wi,approachOk:appOk,routeOk,waitSafe:!!port.waitSafe[wi]});
  }
 }
 ctx._navPortPathAudit=out;
 return out;
}

/* สร้างตัวประสานงานจราจรทางน้ำส่วนกลาง (navTraffic) ใช้ร่วมกันทั้งเรือสินค้าและเรือข้ามฟากทุกเส้นทาง */
export function createNavTraffic(ctx,deps){
 const envC=NAV_POLICY.envelopes.cargo,envF=NAV_POLICY.envelopes.ferry;
 const _resMap=new Map();
 let _navSeq=1,_narrowLock=null;
 const _p3=new ctx.THREE.Vector3,_p4=new ctx.THREE.Vector3;

 /* ยืนยันการพ้นเขตขัดแย้งจากตำแหน่งหัว-กลาง-ท้ายเรือข้ามฟากจริง ไม่ปล่อยสิทธิ์เพียงเพราะเวลา tEnd หมด */
 const _isFerryPhysicallyClear=f=>{
  if(!f||!f.active||!f.g?.visible)return!0;
  if(!ctx.cargoLanes?.length)return!0;
  const fPos=f.g.position,fYaw=f.g.rotation.y,ffx=Math.sin(fYaw),ffz=Math.cos(fYaw);
  const bx=fPos.x+ffx*envF.bow,bz=fPos.z+ffz*envF.bow;
  const sx=fPos.x-ffx*envF.stern,sz=fPos.z-ffz*envF.stern;
  const clearDist=envC.hw+envF.hw+NAV_POLICY.extraClearance+deps.maxStarboardOff+1.5;
  for(let li=0;li<2;li++){
   const lane=ctx.cargoLanes[li],dir=0===li?1:-1;
   const prC=deps.projectS(lane,dir,fPos.x,fPos.z);
   const prB=deps.projectS(lane,dir,bx,bz);
   const prS=deps.projectS(lane,dir,sx,sz);
   if((prC&&prC.dist<=clearDist)||(prB&&prB.dist<=clearDist)||(prS&&prS.dist<=clearDist))return!1;
  }
  return!0;
 };

 return{
  EXTRA_CLR:NAV_POLICY.extraClearance,
  HW:envC.hw,HBOW:envC.bow,HSTERN:envC.stern,
  FHW:envF.hw,FBOW:envF.bow,FSTERN:envF.stern,
  FHL:Math.max(envF.bow,envF.stern),
  INITIAL_HORIZON_SEC:NAV_POLICY.initialDecisionHorizonSec,
  predictCargo:deps.predictCargo,
  obbOverlap,
  computeDecisionHorizon,
  isFerryPhysicallyClear:_isFerryPhysicallyClear,
  hullSafe:(cx,cz,fx,fz,cls="cargo",m)=>hullSafe(ctx,cx,cz,fx,fz,cls,m),
  sweptHullSafe:(x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls="cargo",m)=>sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls,m),
  reservations:_resMap,
  getNarrowLock:()=>_narrowLock,
  setNarrowLock:v=>{_narrowLock=v},
  nextId:()=>_navSeq++,
  clearAll:()=>{_resMap.clear();_narrowLock=null},
  release:f=>{
   if(!f||!f._navId)return;
   const res=_resMap.get(f._navId);
   if(!res)return;
   /* ปล่อยสิทธิ์ทันทีเมื่อท้ายเรือพ้นแนวร่องน้ำจริงแล้วเท่านั้น มิฉะนั้นคงสิทธิ์รอปลดอัตโนมัติเมื่อพ้น */
   if(_isFerryPhysicallyClear(f))_resMap.delete(f._navId);
   else res.pendingRelease=!0;
  },
  reserve:(f,pts,dur,tDelay=0)=>{
   if(!f||!pts||!pts.length||!ctx.cargoLanes?.length)return;
   if(!f._navId)f._navId=_navSeq++;
   const sRange=[{min:1/0,max:-1/0},{min:1/0,max:-1/0}];
   const padLat=envC.hw+Math.max(envF.bow,envF.stern)+NAV_POLICY.extraClearance+deps.maxStarboardOff+1.2;
   let touches=!1;
   for(let i=0;i<pts.length;i+=2){
    const px=pts[i],pz=pts[i+1];
    for(let li=0;li<2;li++){
     const pr=deps.projectS(ctx.cargoLanes[li],0===li?1:-1,px,pz);
     if(pr&&pr.dist<=padLat){touches=!0;if(pr.s<sRange[li].min)sRange[li].min=pr.s;if(pr.s>sRange[li].max)sRange[li].max=pr.s}
    }
   }
   if(!touches){_resMap.delete(f._navId);return}
   const now=ctx.clock||0;
   const horizonPad=Math.max(4,computeDecisionHorizon(ctx.speed||.8,3,dur,NAV_POLICY.rates.tier0)-dur);
   _resMap.set(f._navId,{id:f._navId,ferry:f,phase:f.phase,tStart:now+tDelay,tEnd:now+tDelay+dur+horizonPad,pendingRelease:!1,sRange,pts,dur});
  },
  cargoYieldCap:(c,baseCap)=>{
   if(!_resMap.size)return baseCap;
   const li=c.dir>0?0:1,now=ctx.clock||0,vCur=c.curSpeed??ctx.speed;
   const ud=c.g.userData,loadM=1+.5*Math.max(0,Math.min(1,ud.cargoFrac??0)),tauDec=(ud.tauDec??2.5)*loadM;
   const horizon=computeDecisionHorizon(vCur,tauDec,0,NAV_POLICY.rates.tier0);
   const stopDist=Math.max(vCur*tauDec+envC.bow+NAV_POLICY.extraClearance+2.5,vCur*horizon*.75);
   let outCap=baseCap;
   for(const[id,res]of _resMap){
    const f=res.ferry;
    const clearNow=_isFerryPhysicallyClear(f);
    const nonCross=!f||!f.active||"idle"===f.phase||"away"===f.phase||"board"===f.phase||"unload"===f.phase||"rest"===f.phase;
    /* ปล่อยสิทธิ์เฉพาะเมื่อเรือหยุดใช้งาน หรือท้ายเรือพ้นพื้นที่ขัดแย้งจริงแล้วเท่านั้น (ไม่หมดอายุกลางร่องน้ำ) */
    if(nonCross&&clearNow){_resMap.delete(id);continue}
    if(res.pendingRelease&&clearNow){_resMap.delete(id);continue}
    if(now>res.tEnd){
     if(clearNow){_resMap.delete(id);continue}
     res.tEnd=now+4;
    }
    const sr=res.sRange[li];
    if(!(sr.min<=sr.max))continue;
    const fPos=f.g.position,fYaw=f.g.rotation.y,ffx=Math.sin(fYaw),ffz=Math.cos(fYaw);
    deps.laneFrame(c.path,c.s,c.dir,_p3,_p4);
    const curOff=c.av?c.av.curOff:0;
    const cx=_p3.x-_p4.z*curOff,cz=_p3.z+_p4.x*curOff;
    const prF=deps.projectS(c.path,c.dir,fPos.x,fPos.z);
    const entryS=c.dir>0?sr.min:sr.max,exitS=c.dir>0?sr.max:sr.min;
    const distToEntry=(entryS-c.s)*c.dir,distToExit=(exitS-c.s)*c.dir;
    if(distToExit<-envC.stern-NAV_POLICY.extraClearance)continue;
    if(prF&&prF.dist>envC.hw+Math.max(envF.bow,envF.stern)+NAV_POLICY.extraClearance+deps.maxStarboardOff+1.5&&distToEntry<0)continue;
    if(obbOverlap(cx,cz,_p4.x,_p4.z,envC.bow,envC.stern,envC.hw,fPos.x,fPos.z,ffx,ffz,envF.bow,envF.stern,envF.hw,NAV_POLICY.extraClearance+1.2)){
     outCap=0;break;
    }
    if(distToEntry>-envC.bow-NAV_POLICY.extraClearance&&distToEntry<stopDist+14){
     const safeGap=Math.max(0,distToEntry-envC.bow-NAV_POLICY.extraClearance-1.5);
     const ratio=Math.min(1,safeGap/Math.max(4,stopDist));
     outCap=Math.min(outCap,baseCap*ratio*ratio);
     if(safeGap<2.2)outCap=0;
    }
   }
   return outCap;
  }
 };
}
