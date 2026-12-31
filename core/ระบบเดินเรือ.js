/* ระบบเดินเรือส่วนกลาง — เจ้าของเกณฑ์ความลึกจริง (World-Y), กรอบตัวเรือ, ร่องน้ำสวนทาง, จุดรอเรือข้ามฟาก, สิทธิ์ผ่านทาง และการเร่งสถานะเชิงวิเคราะห์ภายใต้ข้อจำกัดความปลอดภัย */
import{CORE_POLICY,coreRecovery}from"./เขตควบคุมพื้นที่.js";

const _F=Object.freeze;
const _vesselRegistry=new Map();

const _BASE_OFFSET_CANDS=[.8,1.4,2.1,2.8];
const _MAX_STARBOARD_OFF=2;
/* กรองและตัดซ้ำระยะเบี่ยงขวาจากชุดเดิมโดยไม่เกินเพดานที่รับรอง */
const _CERT_OFFSET_CANDS=_F(Array.from(new Set(_BASE_OFFSET_CANDS.map(v=>Math.min(v,_MAX_STARBOARD_OFF)))).sort((a,b)=>a-b));

export const NAV_POLICY=_F({
 depthCenterMinWorld:.28,
 depthHullMinWorld:.22,
 bankMargin:.6,
 extraClearance:.8,
 initialDecisionHorizonSec:6,
 sweptStepUnits:.25,
 maxCatchUpSec:30,
 normalWindow:.5,
 stepLimit:.25,
 /* คงระยะห่างระหว่างเลนเดิมทั้งสามค่าตามผลตรวจรับภูมิประเทศจริง */
 laneSepTarget:3.55,
 laneSepWide:4.15,
 laneSepMin:2*(.34*1.85)+2*(.34*1.85)+.35,
 rates:_F({tier0:CORE_POLICY.rates.vehicle[0],tier1:CORE_POLICY.rates.vehicle[1],tier2:CORE_POLICY.rates.vehicle[2],offscreen:0}),
 envelopes:_F({
  cargo:_F({hw:.629,bow:4.4935,stern:3.6765}),
  ferry:_F({hw:.3444,bow:1.92,stern:2.08})
 }),
 /* ค่าการเคลื่อนที่ของเรือบรรทุกสินค้าที่ผ่านการอนุมัติและรวมศูนย์ไว้ที่ Core */
 cargoMotion:_F({
  maxStarboardOff:_MAX_STARBOARD_OFF,
  shiftDist:24,
  cpaHorizon:40,
  tauAccMin:3,
  tauAccSpan:2,
  tauAccDefault:4,
  tauDecMin:2,
  tauDecSpan:1,
  tauDecDefault:2.5,
  minTau:.1,
  stopThreshold:.02,
  loadFactor:.5
 }),
 /* นโยบายระยะตามหลัง สวนทาง ช่องแคบ และระยะเผื่อการตัดสินใจจราจรส่วนกลาง */
 traffic:_F({
  followingSlowStart:56,
  followingStop:12,
  followingSpan:56-12,
  opposingWait:15,
  narrowApproachDist:26,
  narrowStopDist:4,
  narrowSlowSpan:26-4,
  narrowReleasePad:4,
  narrowExitPad:18,
  brakePad:5,
  ferryYieldStop:3,
  ferryYieldLookahead:18,
  ferryYieldSpan:15,
  reservationTailPad:4,
  shiftHoldSpan:14,
  recoverHoldSpan:4,
  catchUpHeadwayPad:14,
  spawnOppPad:6,
  spawnFerryPad:4,
  cpaAlongMin:-10,
  cpaAlongMax:72,
  cpaLatPad:1.2,
  passClearAlong:-12,
  approachCapRatio:.55,
  yieldCapRatio:.25
 }),
 /* ค่าพารามิเตอร์วัดร่องน้ำ กริดน้ำ และมาสก์ผิวน้ำส่วนกลาง */
 corridor:_F({
  subdivisions:176,
  offsetCandidates:_CERT_OFFSET_CANDS
 }),
 wetMask:_F({
  size:256,
  bounds:_F([-60,270,-245,180]),
  depthOffset:.012,
  depthSpan:.022
 }),
 portWaterGrid:_F({
  width:330,
  height:425,
  originX:-60,
  originZ:-245,
  bankProbeRadius:.52,
  bankDepthMargin:.018,
  gridDepthMargin:.021,
  minBankSpanWidth:7,
  bankScanLeft:19,
  bankScanRight:23,
  bankScanStep:.5,
  spotExclZ:2.4,
  spotExclX:1.55,
  maxDistCap:32,
  minPassDist:1.95,
  startRow:6,
  targetCol:322,
  arcLengthDivisions:1200,
  startRefZ:21
 }),
 laneSamples:_F({
  subdivisions:700
 })
});

_vesselRegistry.set("cargo",NAV_POLICY.envelopes.cargo);
_vesselRegistry.set("ferry",NAV_POLICY.envelopes.ferry);

export function registerVesselClass(name,spec){
 if(!name||!spec)return!1;
 const hw=+spec.hw,bow=+spec.bow,stern=+spec.stern;
 if(!(Number.isFinite(hw)&&Number.isFinite(bow)&&Number.isFinite(stern)&&hw>0&&bow>0&&stern>0))return!1;
 _vesselRegistry.set(name,_F({hw,bow,stern,depthCenterMinWorld:spec.depthCenterMinWorld??NAV_POLICY.depthCenterMinWorld,depthHullMinWorld:spec.depthHullMinWorld??NAV_POLICY.depthHullMinWorld,bankMargin:spec.bankMargin??NAV_POLICY.bankMargin}));
 return!0;
}

/* คืนกรอบตัวเรือเฉพาะประเภทที่ลงทะเบียนไว้เท่านั้น (Fail-Closed: ห้ามเดาเป็นเรือสินค้าเมื่อไม่รู้จักประเภท) */
export function getVesselEnvelope(name){
 return name&&_vesselRegistry.has(name)?_vesselRegistry.get(name):null;
}

/* คำนวณระยะกันชนรวมระหว่างคู่เรือ (Total Pair Gap) แบบแปรตามความกว้างครึ่งลำ ใช้ครั้งเดียวใน SAT OBB */
export function computePairGap(classA,classB){
 const envA=getVesselEnvelope(classA),envB=getVesselEnvelope(classB);
 if(!envA||!envB)return NaN;
 const refHw=NAV_POLICY.envelopes.cargo.hw;
 if(!(Number.isFinite(refHw)&&refHw>0))return NaN;
 return NAV_POLICY.extraClearance*(envA.hw+envB.hw)/(2*refHw);
}

/* คำนวณระยะเบรกเชิงอนุรักษ์แบบ Exponential (v*tau) รวมระยะตอบสนองจริง (v*dtReact) จากรอบเวลาที่วัดได้ */
export function computeBrakingEnvelope(speed,tauDec,cargoFrac,dtReact,gapPad=0){
 const cm=NAV_POLICY.cargoMotion;
 const v=Number.isFinite(speed)&&speed>0?speed:0;
 const cf=Number.isFinite(cargoFrac)?Math.max(0,Math.min(1,cargoFrac)):0;
 const loadM=1+cm.loadFactor*cf;
 const tau=Math.max(cm.minTau,(Number.isFinite(tauDec)&&tauDec>0?tauDec:cm.tauDecDefault)*loadM);
 const react=Number.isFinite(dtReact)&&dtReact>0?dtReact:0;
 const pad=Number.isFinite(gapPad)&&gapPad>0?gapPad:0;
 return{brakeDist:v*tau,reactDist:v*react,totalDist:v*(tau+react)+pad,tau,loadM};
}

/* แปลงความสูงภูมิประเทศแบบ normalized [0..1] เป็นความสูงโลกจริงจากค่าโครงสร้างภูมิประเทศปัจจุบัน */
export function getWorldHeightScale(ctx){
 const base=ctx?.BASE_MAX_HEIGHT,hs=ctx?.state?.heightScale;
 return Number.isFinite(base)&&Number.isFinite(hs)&&base>0&&hs>0?base*hs:NaN;
}

export function sampleDepthWorld(ctx,x,z){
 if(!ctx||!Number.isFinite(x)||!Number.isFinite(z)||"function"!=typeof ctx.sampleRepairedTerrain||"function"!=typeof ctx.getWaterY)return NaN;
 const scale=getWorldHeightScale(ctx),wy=ctx.getWaterY(),h=ctx.sampleRepairedTerrain(x,z);
 if(!Number.isFinite(scale)||!Number.isFinite(wy)||!Number.isFinite(h))return NaN;
 return wy-h*scale;
}

export function ptWetWorld(ctx,x,z,minDepthWorld){
 if(!Number.isFinite(minDepthWorld))return!1;
 const d=sampleDepthWorld(ctx,x,z);
 return Number.isFinite(d)&&d>=minDepthWorld;
}

/* ตรวจกรอบตัวเรือ 15 จุด (ศูนย์กลาง 0.28, ขอบ/หัว/ท้าย/มุม 0.22 + ระยะเผื่อตลิ่ง) แบบ Fail-Closed พร้อมตรวจอินพุตและนอร์มัลไลซ์ทิศทาง */
export function hullSafe(ctx,cx,cz,fx,fz,vesselClass="cargo",margin){
 if(!ctx||!Number.isFinite(cx)||!Number.isFinite(cz)||!Number.isFinite(fx)||!Number.isFinite(fz))return!1;
 const hl=Math.hypot(fx,fz);
 if(!(Number.isFinite(hl)&&hl>1e-9))return!1;
 const ux=fx/hl,uz=fz/hl;
 const env=getVesselEnvelope(vesselClass);
 if(!env)return!1;
 const m=margin??env.bankMargin??NAV_POLICY.bankMargin;
 const dC=env.depthCenterMinWorld??NAV_POLICY.depthCenterMinWorld;
 const dH=env.depthHullMinWorld??NAV_POLICY.depthHullMinWorld;
 if(!(Number.isFinite(m)&&m>=0&&Number.isFinite(env.hw)&&env.hw>0&&Number.isFinite(env.bow)&&env.bow>0&&Number.isFinite(env.stern)&&env.stern>0))return!1;
 if(!ptWetWorld(ctx,cx,cz,dC))return!1;
 const rx=-uz,rz=ux,hwm=env.hw+m,bfw=env.bow+m,bst=env.stern+m,mf=bfw*.5,ms=bst*.5;
 if(!ptWetWorld(ctx,cx+ux*bfw,cz+uz*bfw,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*bst,cz-uz*bst,dH))return!1;
 if(!ptWetWorld(ctx,cx+rx*hwm,cz+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-rx*hwm,cz-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+ux*mf+rx*hwm,cz+uz*mf+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+ux*mf-rx*hwm,cz+uz*mf-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*ms+rx*hwm,cz-uz*ms+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*ms-rx*hwm,cz-uz*ms-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+ux*bfw+rx*hwm,cz+uz*bfw+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+ux*bfw-rx*hwm,cz+uz*bfw-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*bst+rx*hwm,cz-uz*bst+rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*bst-rx*hwm,cz-uz*bst-rz*hwm,dH))return!1;
 if(!ptWetWorld(ctx,cx+ux*mf,cz+uz*mf,dH))return!1;
 if(!ptWetWorld(ctx,cx-ux*ms,cz-uz*ms,dH))return!1;
 return!0;
}

/* ตรวจกรอบกวาดผ่านต่อเนื่องด้วยรัศมีมุมเต็ม Math.hypot(max(bow,stern)+m, hw+m) ทั้งระยะเคลื่อนที่และการหมุนทุกช่วง <= 0.25 หน่วย */
/* คำนวณส่วนต่างมุมที่สั้นที่สุดแบบต่อเนื่อง (-PI..PI) */
export function wrapAngleDelta(cur,tgt){
 if(!(Number.isFinite(cur)&&Number.isFinite(tgt)))return NaN;
 return Math.atan2(Math.sin(tgt-cur),Math.cos(tgt-cur));
}

/* อินทิเกรตความเร็วและระยะทางจริงแบบ Exponential ของเรือบรรทุกสินค้า (ใช้สูตรและค่าเดิมทุกตัว) */
export function integrateCargoSpeed(v0,target,dt,tauAcc,tauDec,cargoFrac){
 const cm=NAV_POLICY.cargoMotion;
 if(!(Number.isFinite(v0)&&Number.isFinite(target)&&Number.isFinite(dt)&&dt>0))return{v1:Number.isFinite(v0)?v0:0,dist:0,tau:cm.tauDecDefault,loadM:1,reversed:!1};
 const cf=Number.isFinite(cargoFrac)?Math.max(0,Math.min(1,cargoFrac)):0;
 const loadM=1+cm.loadFactor*cf;
 const tAcc=Math.max(cm.minTau,(Number.isFinite(tauAcc)&&tauAcc>0?tauAcc:cm.tauAccDefault)*loadM);
 const tDec=Math.max(cm.minTau,(Number.isFinite(tauDec)&&tauDec>0?tauDec:cm.tauDecDefault)*loadM);
 const stepConst=(vi,vt,d,tau)=>{
  const e=Math.exp(-d/tau);
  let vf=vt+(vi-vt)*e;
  const dist=vt*d+(vi-vt)*tau*(1-e);
  if(vt===0&&Math.abs(vf)<cm.stopThreshold)vf=0;
  return{v1:vf,dist,tau};
 };
 /* หากมีการกลับทิศความเร็ว ต้องเบรกลงถึงศูนย์ตามเกณฑ์ stopThreshold ก่อนเริ่มเร่งถอยหลัง */
 if(v0*target<0){
  const a0=Math.abs(v0);
  if(a0<=cm.stopThreshold){
   const r2=stepConst(0,target,dt,tAcc);
   return{v1:r2.v1,dist:r2.dist,tau:tAcc,loadM,reversed:!0};
  }
  const tStop=tDec*Math.log(a0/cm.stopThreshold);
  if(dt<=tStop){
   const r1=stepConst(v0,0,dt,tDec);
   return{v1:r1.v1,dist:r1.dist,tau:tDec,loadM,reversed:!1};
  }
  const r1=stepConst(v0,0,tStop,tDec);
  const r2=stepConst(0,target,dt-tStop,tAcc);
  return{v1:r2.v1,dist:r1.dist+r2.dist,tau:tAcc,loadM,reversed:!0};
 }
 const accel=Math.abs(target)>=Math.abs(v0)&&target!==0;
 const tau=accel?tAcc:tDec;
 const r=stepConst(v0,target,dt,tau);
 return{v1:r.v1,dist:r.dist,tau,loadM,reversed:!1};
}

export function sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,vesselClass="cargo",margin){
 if(!(Number.isFinite(x0)&&Number.isFinite(z0)&&Number.isFinite(fx0)&&Number.isFinite(fz0)&&Number.isFinite(x1)&&Number.isFinite(z1)&&Number.isFinite(fx1)&&Number.isFinite(fz1)))return!1;
 const l0=Math.hypot(fx0,fz0),l1=Math.hypot(fx1,fz1);
 if(!(Number.isFinite(l0)&&l0>1e-9&&Number.isFinite(l1)&&l1>1e-9))return!1;
 const u0x=fx0/l0,u0z=fz0/l0,u1x=fx1/l1,u1z=fz1/l1;
 const env=getVesselEnvelope(vesselClass);
 if(!env)return!1;
 const m=margin===undefined?NAV_POLICY.bankMargin:margin;
 if(!(Number.isFinite(m)&&m>=0))return!1;
 const transDist=Math.hypot(x1-x0,z1-z0);
 const a0=Math.atan2(u0x,u0z),a1=Math.atan2(u1x,u1z);
 const dAng=wrapAngleDelta(a0,a1);
 /* รัศมีกวาดสูงสุดของการหมุนตัวเรือเต็มกรอบ (รวมระยะเผื่อตลิ่ง) */
 const rotRadius=Math.hypot(Math.max(env.bow,env.stern)+m,env.hw+m);
 const totalArc=transDist+Math.abs(dAng)*rotRadius;
 if(!(Number.isFinite(transDist)&&Number.isFinite(dAng)&&Number.isFinite(rotRadius)&&Number.isFinite(totalArc)))return!1;
 const steps=Math.max(1,Math.ceil(totalArc/NAV_POLICY.sweptStepUnits));
 if(!(Number.isFinite(steps)&&steps>=1&&steps<=20000))return!1;
 /* ตรวจจุดเริ่มต้น จุดระหว่างทางทุกช่วง และจุดปลายทางเสมอ */
 for(let k=0;k<=steps;k++){
  const t=k/steps;
  const x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
  const ang=a0+dAng*t;
  if(!hullSafe(ctx,x,z,Math.sin(ang),Math.cos(ang),vesselClass,m))return!1;
 }
 return!0;
}

/* ตรวจการกวาดตัวเรือบนส่วนโค้งจริงทีละช่วงย่อย (ไม่ลัดเป็นเส้นตรง) พร้อมตรวจจุดสุดท้ายเสมอ */
export function sweptCurvedPathSafe(ctx,samplePoseAt,t0,t1,vesselClass="cargo",margin,subSteps=4){
 if(!ctx||"function"!=typeof samplePoseAt||!(Number.isFinite(t0)&&Number.isFinite(t1)))return!1;
 const n=Math.max(1,Math.min(4096,Math.ceil(subSteps)));
 let prev=samplePoseAt(t0);
 if(!prev||!hullSafe(ctx,prev.x,prev.z,prev.fx,prev.fz,vesselClass,margin))return!1;
 if(Math.abs(t1-t0)<=1e-9)return!0;
 for(let k=1;k<=n;k++){
  const tk=t0+(t1-t0)*(k/n);
  const cur=samplePoseAt(tk);
  if(!cur||!sweptHullSafe(ctx,prev.x,prev.z,prev.fx,prev.fz,cur.x,cur.z,cur.fx,cur.fz,vesselClass,margin))return!1;
  prev=cur;
 }
 return!0;
}

/* โปรเจกต์พิกัดโลก (x,z) ลงสถานี s บนเลนที่รับรองแล้ว (ย้ายจากออฟเจ็กต์เรือสินค้ามาไว้ที่ Core) */
export function projectLaneS(ctx,path,dir,x,z){
 const samples=path?.samples;
 if(!ctx||!samples?.pts?.length||!(Number.isFinite(x)&&Number.isFinite(z))||!(Number.isFinite(ctx.runLength)&&ctx.runLength>0))return null;
 const n=samples.n,pts=samples.pts;
 let bestD=1e9,bestI=0;
 for(let i=0;i<=n;i+=4){const p=pts[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bestD){bestD=d;bestI=i}}
 const lo=Math.max(0,bestI-4),hi=Math.min(n,bestI+4);
 for(let i=lo;i<=hi;i++){const p=pts[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bestD){bestD=d;bestI=i}}
 return{s:-ctx.runLength+2*ctx.runLength*(bestI/n),dist:Math.sqrt(bestD)};
}

/* คาดการณ์ตำแหน่ง ทิศทาง และระยะเบี่ยงของเรือสินค้า ณ เวลา dt ข้างหน้า (ใช้สูตร Exponential และ shiftDist จาก Core) */
export function predictCargoPose(ctx,laneFrame,c,dt,outPos,outFwd){
 if(!ctx||"function"!=typeof laneFrame||!c?.path||!outPos||!outFwd)return NaN;
 const cm=NAV_POLICY.cargoMotion,ud=c.g?.userData||{};
 const v0=c.curSpeed??ctx.speed,vTgt=ud.targetSpeed??ctx.speed,av=c.av;
 const ig=dt>0?integrateCargoSpeed(v0,vTgt,dt,ud.tauAcc,ud.tauDec,ud.cargoFrac):{dist:0};
 const adv=dt>0?ig.dist:0;
 const sF=c.s+adv*c.dir;
 laneFrame(c.path,sF,c.dir,outPos,outFwd);
 let off=av?av.curOff:0,slope=0;
 const shiftSpan=cm.shiftDist;
 if(av&&("SHIFT"===av.state||"RECOVER"===av.state)&&shiftSpan>0){
  const d=av.dist+Math.max(0,adv),uQ=Math.min(1,d/shiftSpan);
  const sQ=uQ*uQ*uQ*(uQ*(6*uQ-15)+10),dsQ=30*uQ*uQ*(1-uQ)*(1-uQ)/shiftSpan;
  off=av.startOff+(av.tgtOff-av.startOff)*sQ;
  slope=uQ<1?(av.tgtOff-av.startOff)*dsQ:0;
 }
 if(Math.abs(off)>1e-4){outPos.x+=-outFwd.z*off;outPos.z+=outFwd.x*off}
 if(Math.abs(slope)>1e-4){
  const yd=Math.atan2(-slope,1),cs=Math.cos(yd),sn=Math.sin(yd),fx=outFwd.x,fz=outFwd.z;
  outFwd.set(fx*cs-fz*sn,0,fx*sn+fz*cs);
 }
 return sF;
}

/* ตรวจเส้นทางเปลี่ยนเลน Quintic และช่วงออกด้วย sweptCurvedPathSafe + การครอบครองพื้นที่ของเรือลำอื่น */
export function isCargoTransitionSafe(ctx,laneFrame,path,sStart,dir,fromOff,toOff,shiftSpan,holdSpan,dynBlockers){
 if(!ctx||"function"!=typeof laneFrame||!path||!ensureCargoCorridor(ctx,laneFrame))return!1;
 if(!(Number.isFinite(sStart)&&Number.isFinite(fromOff)&&Number.isFinite(toOff)&&Number.isFinite(shiftSpan)&&shiftSpan>0&&Number.isFinite(holdSpan)&&holdSpan>=0))return!1;
 const maxOff=Math.max(Math.abs(fromOff),Math.abs(toOff));
 if(maxOff>NAV_POLICY.cargoMotion.maxStarboardOff+1e-6)return!1;
 const tot=shiftSpan+holdSpan,rl=ctx.runLength;
 if(!(Number.isFinite(rl)&&rl>0))return!1;
 if(!isCargoCorridorBroadSafe(ctx,dir,sStart,sStart+dir*tot,maxOff))return!1;
 const p0=new ctx.THREE.Vector3,f0=new ctx.THREE.Vector3;
 const samplePose=d=>{
  const ss=Math.max(-rl+2,Math.min(rl-2,sStart+dir*d));
  let off=toOff,slope=0;
  if(d<shiftSpan){
   const u=Math.max(0,Math.min(1,d/shiftSpan));
   const sQ=u*u*u*(u*(6*u-15)+10),dsQ=30*u*u*(1-u)*(1-u)/shiftSpan;
   off=fromOff+(toOff-fromOff)*sQ;slope=(toOff-fromOff)*dsQ;
  }
  laneFrame(path,ss,dir,p0,f0);
  const rx=-f0.z,rz=f0.x,cx=p0.x+rx*off,cz=p0.z+rz*off;
  const yd=Math.atan2(-slope,1),cY=Math.cos(yd),sY=Math.sin(yd);
  return{x:cx,z:cz,fx:f0.x*cY-f0.z*sY,fz:f0.x*sY+f0.z*cY};
 };
 const subSteps=Math.max(12,Math.ceil(tot/2));
 if(!sweptCurvedPathSafe(ctx,samplePose,0,tot,"cargo",NAV_POLICY.bankMargin,subSteps))return!1;
 /* ตรวจการครอบครองพื้นที่ของเรือลำอื่น (Dynamic Occupancy) ตลอดช่วงเปลี่ยนเลนและช่วงออก */
 if(Array.isArray(dynBlockers)&&dynBlockers.length){
  const envC=getVesselEnvelope("cargo");
  if(!envC)return!1;
  for(let i=0;i<=subSteps;i++){
   const pose=samplePose(tot*(i/subSteps));
   for(const blk of dynBlockers){
    if(!blk||!Number.isFinite(blk.x)||!Number.isFinite(blk.z))continue;
    const bCls=blk.vesselClass||"cargo",envB=getVesselEnvelope(bCls),gap=computePairGap("cargo",bCls);
    if(!envB||!Number.isFinite(gap))return!1;
    if(obbOverlap(pose.x,pose.z,pose.fx,pose.fz,envC.bow,envC.stern,envC.hw,blk.x,blk.z,blk.fx,blk.fz,envB.bow,envB.stern,envB.hw,gap))return!1;
   }
  }
 }
 return!0;
}

export function obbOverlap(ax,az,afx,afz,aBow,aStern,aHw,bx,bz,bfx,bfz,bBow,bStern,bHw,extra){
 if(!(Number.isFinite(ax)&&Number.isFinite(az)&&Number.isFinite(afx)&&Number.isFinite(afz)&&Number.isFinite(aBow)&&Number.isFinite(aStern)&&Number.isFinite(aHw)&&Number.isFinite(bx)&&Number.isFinite(bz)&&Number.isFinite(bfx)&&Number.isFinite(bfz)&&Number.isFinite(bBow)&&Number.isFinite(bStern)&&Number.isFinite(bHw)&&Number.isFinite(extra)))return!0;
 if(!(aBow>0&&aStern>0&&aHw>0&&bBow>0&&bStern>0&&bHw>0&&extra>=0))return!0;
 const la=Math.hypot(afx,afz),lb=Math.hypot(bfx,bfz);
 if(!(Number.isFinite(la)&&la>1e-9&&Number.isFinite(lb)&&lb>1e-9))return!0;
 const uax=afx/la,uaz=afz/la,ubx=bfx/lb,ubz=bfz/lb;
 const aHl=.5*(aBow+aStern),aShift=.5*(aBow-aStern),acx=ax+uax*aShift,acz=az+uaz*aShift;
 const bHl=.5*(bBow+bStern),bShift=.5*(bBow-bStern),bcx=bx+ubx*bShift,bcz=bz+ubz*bShift;
 const dx=bcx-acx,dz=bcz-acz,aH=aHl+.5*extra,aW=aHw+.5*extra,bH=bHl+.5*extra,bW=bHw+.5*extra;
 const check=(ux,uz)=>Math.abs(dx*ux+dz*uz)>aH*Math.abs(uax*ux+uaz*uz)+aW*Math.abs(-uaz*ux+uax*uz)+bH*Math.abs(ubx*ux+ubz*uz)+bW*Math.abs(-ubz*ux+ubx*uz);
 return!(check(uax,uaz)||check(-uaz,uax)||check(ubx,ubz)||check(-ubz,ubx));
}

/* คำนวณขอบเขตเวลาคาดการณ์ล่วงหน้าเริ่มต้น 6 วินาที และขยายตามระยะเบรก เวลาข้ามฟาก ความหน่วงตัดสินใจ และระยะท้ายเรือพ้นทาง */
export function computeDecisionHorizon(speed,tauDec,crossingDur=0,rateHz=1,measuredDt){
 const v=Math.max(0,speed||0),tau=Math.max(0,tauDec||0);
 const brakeSec=tau*2.2+(v>0?(NAV_POLICY.envelopes.cargo.bow+NAV_POLICY.extraClearance)/Math.max(.2,v):0);
 const latencySec=Number.isFinite(measuredDt)&&measuredDt>0?measuredDt:(1/Math.max(.5,rateHz||1));
 return Math.max(NAV_POLICY.initialDecisionHorizonSec,brakeSec+latencySec,crossingDur>0?crossingDur+latencySec+3:0);
}

/* เร่งสถานะเฉพาะเรือตามเวลาที่ผ่านไปโดยไม่เล่นซ้ำทุกติ๊กสะสม และไม่แตะ catchUpInterval ของระบบ Core อื่น */
export function catchUpVesselVoyage(dtRaw,maxStep=NAV_POLICY.stepLimit){
 if(!Number.isFinite(dtRaw)||dtRaw<=0)return{dt:0,catchUp:!1,elapsed:0,analyticAdvance:0};
 const cap=Number.isFinite(maxStep)&&maxStep>0?maxStep:NAV_POLICY.stepLimit;
 if(dtRaw<=cap)return{dt:dtRaw,catchUp:!1,elapsed:dtRaw,analyticAdvance:0};
 return{dt:cap,catchUp:!0,elapsed:dtRaw,analyticAdvance:Math.min(dtRaw-cap,NAV_POLICY.maxCatchUpSec)};
}

/* ตรวจเขตสัมผัสโป๊ะเทียบเรือจริงจากเรขาคณิตท่าเรือเดิม (0 <= n <= 3.0, |s| <= 5.5 ในพิกัดท้องถิ่นของท่า) */
export function isInPontoonContactZone(x,z,port){
 if(!port||!port.center||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(port.cos)||!Number.isFinite(port.sin))return!1;
 const dx=x-port.center.x,dz=z-port.center.z;
 if(dx*dx+dz*dz>36)return!1;
 const n=dx*port.cos-dz*port.sin,s=dx*port.sin+dz*port.cos;
 return n>=0&&n<=3&&Math.abs(s)<=5.5;
}

/* ตรวจการเร่งสถานะเชิงวิเคราะห์เรือสินค้าภายใต้ข้อจำกัดความปลอดภัย (ใช้ Snapshot สม่ำเสมอ + Swept Occupancy + ขอบเขตเส้นทางจริง + เรือที่ซ่อนอยู่) */
/* เลื่อนสถานะเรือบรรทุกสินค้าแบบ Analytic โดยใช้สูตรเคลื่อนที่เดียวกับเฟรมปกติและด่านความปลอดภัยเต็มรูป */
function ferryPresent(f){
 return !!(f&&(f.active||f.bay?.boat===f));
}
/* จบช่วงจองแล้ว คงกรอบจริงไว้จนพ้นพื้นที่ ห้ามใช้ทางที่ผ่านแล้วปิดทั้งเลน */
function completedLeg(res){
 return !!res?.pendingRelease&&res.finished&&!res.unresolved&&["wait","board","ready","unload","rest","away","offshore","idle"].includes(res.ferry?.phase);
}
function ferryHit(p,f){
 const c=NAV_POLICY.envelopes.cargo,b=NAV_POLICY.envelopes.ferry;
 return obbOverlap(p.x,p.z,p.fx,p.fz,c.bow,c.stern,c.hw,f.x,f.z,f.fx,f.fz,b.bow,b.stern,b.hw,computePairGap("cargo","ferry"));
}
export function applyCargoCatchUp(ctx,fleet,analyticDt,laneFrame,ferryFleet){
 if(!ctx||!fleet?.length||!Number.isFinite(analyticDt)||analyticDt<=0||!ctx._navCorridorMeta?.certified||"function"!=typeof laneFrame)return 0;
 const nt=ctx.navTraffic;
 if(nt?.isMappingInvalid?.())return 0;
 const dtCap=Math.min(analyticDt,NAV_POLICY.maxCatchUpSec);
 const envC=getVesselEnvelope("cargo"),envF=getVesselEnvelope("ferry"),gapCC=computePairGap("cargo","cargo"),gapCF=computePairGap("cargo","ferry"),tr=NAV_POLICY.traffic,rl=ctx.runLength;
 if(!envC||!envF||!Number.isFinite(gapCC)||!Number.isFinite(gapCF))return 0;
 if(!(Number.isFinite(rl)&&rl>0))return 0;
 const pA=new ctx.THREE.Vector3,fA=new ctx.THREE.Vector3,pB=new ctx.THREE.Vector3,fB=new ctx.THREE.Vector3;
 /* สร้าง Snapshot แบบ Immutable ของเรือสินค้าทุกตัวที่ active (รวมลำซ่อนกล้อง) */
 if(!nt||!isCargoCorridorReady(ctx))return 0;
 const plan=nt.planCargoTraffic(fleet,ctx._navLastStepDt||NAV_POLICY.stepLimit,true,ferryFleet);
 const snap=[];
 for(const u of fleet){
  if(!u||!u.active||!u.path||!Number.isFinite(u.s))continue;
  const ud=u.g?.userData||{};
  const v0=Math.max(0,u.curSpeed??ctx.speed*.675);
  const dec=plan.decisions.get(u);
  /* ชดเชยเฉพาะช่วงเดินตรง ให้รอบปกติจัดการการเปลี่ยนท่าและการรอ */
  const tgt=dec&&!dec.avAction&&(!u.av||u.av.state==="CRUISE")?Math.max(0,dec.cap):0;
  const ig=integrateCargoSpeed(v0,tgt,dtCap,ud.tauAcc,ud.tauDec,ud.cargoFrac);
  const off=u.av?u.av.curOff:0;
  const s0=u.s,s1=Math.max(-rl,Math.min(rl,s0+u.dir*(tgt>0?ig.dist:0)));
  const samples=[];
  const dist=Math.abs(s1-s0),nSt=Math.max(1,Math.ceil(dist/1.5));
  for(let k=0;k<=nSt;k++){
   const sk=s0+(s1-s0)*(k/nSt);
   laneFrame(u.path,sk,u.dir,pB,fB);
   samples.push({s:sk,x:pB.x-fB.z*off,z:pB.z+fB.x*off,fx:fB.x,fz:fB.z});
  }
  snap.push({vessel:u,dir:u.dir,s0,s1,off,v0,tgt,ud,samples});
 }
 /* Snapshot ตำแหน่งเรือข้ามฟากที่ active ทุกตัว (รวมลำซ่อนกล้อง) */
 const ferrySnap=[];
 const fList=Array.isArray(ferryFleet)?ferryFleet:(ctx.ferryFleet||[]);
 for(const f of fList){
  if(!ferryPresent(f))continue;
  const fp=f.g?.position,fy=f.g?.rotation?.y;
  if(!fp||!Number.isFinite(fp.x)||!Number.isFinite(fp.z)||!Number.isFinite(fy))return 0;
  ferrySnap.push({ferry:f,x:fp.x,z:fp.z,fx:Math.sin(fy),fz:Math.cos(fy)});
 }
 const accepted=new Map();
 const commits=[];
 const excl=ctx._navCorridorMeta.exclusiveIntervals||[];
 const nLock=nt?.getNarrowLock?.();
 const resMap=nt?.reservations;
 for(const item of snap){
  const u=item.vessel,dir=item.dir,s0=item.s0,off=item.off;
  const distTotal=Math.abs(item.s1-s0);
  if(distTotal<1e-6)continue;
  let sMax=item.s1;
  /* 1. ตรวจระยะตามหลังเรือทิศเดียวกัน (ทั้ง snapshot และ accepted) */
  for(const other of snap){
   if(other.vessel===u||other.dir!==dir)continue;
   const oAcc=accepted.get(other.vessel);
   const oS=oAcc?Math.min(other.s0*dir,oAcc.sEnd*dir)*dir:other.s0;
   const gap=(oS-s0)*dir;
   if(gap>0){
    const minHeadway=envC.bow+envC.stern+gapCC+tr.catchUpHeadwayPad;
    const limS=oS-dir*minHeadway;
    if((limS-sMax)*dir<0)sMax=limS;
   }
  }
  /* 2. ตรวจสิทธิ์ข้ามฟากที่ active */
  if(resMap&&resMap.size){
   const li=dir>0?0:1;
   for(const res of resMap.values()){
    if(completedLeg(res))continue;
    const sr=res.unresolved?res.boundedRange?.[li]:res.sRange?.[li];
    if(!sr)continue;
    const entry=dir>0?sr[0]:sr[1],exit=dir>0?sr[1]:sr[0];
    if((exit-s0)*dir<-envC.stern-gapCF)continue;
    const stopS=entry-dir*(envC.bow+gapCF+tr.narrowStopDist);
    if((stopS-sMax)*dir<0)sMax=stopS;
   }
  }
  /* 3. ตรวจช่วงเดินเรือทางเดียว (exclusiveIntervals) และสิทธิ์ล็อกส่วนกลาง */
  for(const iv of excl){
   const r=dir>0?iv.lane0:iv.lane1;
   const entry=dir>0?r[0]:r[1],exit=dir>0?r[1]:r[0];
   if((exit-s0)*dir<-envC.stern-gapCC)continue;
   const inOrBefore=(entry-s0)*dir>-envC.stern;
   if(!inOrBefore)continue;
   const otherBusy=snap.some(o=>o.vessel!==u&&o.dir!==dir&&((o.dir>0?iv.lane0[0]:iv.lane1[1])-o.s0)*o.dir<tr.narrowApproachDist&&((o.dir>0?iv.lane0[1]:iv.lane1[0])-o.s0)*o.dir>-envC.stern-gapCC);
   const owner=nt.zones.get(iv.id)?.owner;
   const lockedOther=owner?owner.vesselId!==u._navId:nLock?.owner?.active&&nLock.owner!==u&&nLock.exitS===exit;
   if(lockedOther||otherBusy){
    const stopS=entry-dir*(envC.bow+gapCC+tr.narrowStopDist);
    if((stopS-sMax)*dir<0)sMax=stopS;
   }
  }
  if((sMax-s0)*dir<=1e-4)continue;
  /* 4. เดินตรวจทีละช่วงย่อยตามโค้งจริงพร้อมตรวจความลึก + OBB เรือสวน + OBB เรือข้ามฟาก และเก็บจุดสุดท้ายที่ผ่าน */
  const maxStep=NAV_POLICY.sweptStepUnits;
  const nSeg=Math.max(1,Math.ceil(Math.abs(sMax-s0)/maxStep));
  let sAcc=s0,emClamp=!1;
  laneFrame(u.path,s0,dir,pA,fA);
  let px=pA.x-fA.z*off,pz=pA.z+fA.x*off,pfx=fA.x,pfz=fA.z;
  const accSamples=[{s:s0,x:px,z:pz,fx:pfx,fz:pfz}];
  for(let k=1;k<=nSeg;k++){
   const sk=s0+(sMax-s0)*(k/nSeg);
   if(Math.abs(sk)>=rl-1)break;
   laneFrame(u.path,sk,dir,pA,fA);
   const cx=pA.x-fA.z*off,cz=pA.z+fA.x*off,cfx=fA.x,cfz=fA.z;
   if(!sweptHullSafe(ctx,px,pz,pfx,pfz,cx,cz,cfx,cfz,"cargo",NAV_POLICY.bankMargin)){emClamp=!0;break}
   let hit=!1;
   for(const other of snap){
    if(other.vessel===u)continue;
    const oList=accepted.get(other.vessel)?.samples||other.samples;
    for(const os of oList){
     if(obbOverlap(cx,cz,cfx,cfz,envC.bow,envC.stern,envC.hw,os.x,os.z,os.fx,os.fz,envC.bow,envC.stern,envC.hw,gapCC)){hit=!0;break}
    }
    if(hit)break;
   }
   if(!hit){
    for(const fs of ferrySnap){
     if(obbOverlap(cx,cz,cfx,cfz,envC.bow,envC.stern,envC.hw,fs.x,fs.z,fs.fx,fs.fz,envF.bow,envF.stern,envF.hw,gapCF)){hit=!0;break}
    }
   }
   if(hit){emClamp=!0;break}
   sAcc=sk;px=cx;pz=cz;pfx=cfx;pfz=cfz;
   accSamples.push({s:sk,x:cx,z:cz,fx:cfx,fz:cfz});
  }
  accepted.set(u,{sEnd:sAcc,samples:accSamples});
  if(Math.abs(sAcc-s0)>1e-4){
   const frac=Math.max(0,Math.min(1,Math.abs(sAcc-s0)/Math.max(1e-6,distTotal)));
   const igAcc=integrateCargoSpeed(item.v0,item.tgt,dtCap*frac,item.ud.tauAcc,item.ud.tauDec,item.ud.cargoFrac);
   commits.push({u,sAcc,px,pz,pfx,pfz,v1:emClamp?Math.min(igAcc.v1,item.v0):igAcc.v1,emClamp});
  }
 }
 /* Commit ผลทั้งหมดพร้อมกันแบบ Atomic */
 for(const c of commits){
  c.u.s=c.sAcc;
  c.u.curSpeed=c.v1;
  c.u._navEmergencyClamp=c.emClamp;
  if("function"==typeof ctx.placeBoat&&c.u.path?.samples){ctx.placeBoat(c.u.g,c.u.path,Math.max(0,Math.min(1,(c.sAcc+rl)/(2*rl))),c.u.dir)}if(c.u.g?.position){c.u.g.position.x=c.px;c.u.g.position.z=c.pz;if(c.u.g.rotation)c.u.g.rotation.y=Math.atan2(c.pfx,c.pfz)}
 }
 return commits.length;
}

/* เลื่อนสถานะเรือข้ามฟากแบบ Analytic โดยใช้ตำแหน่ง/ทิศทางจริงและด่านความปลอดภัยเต็มรูป */
export function applyFerryCatchUp(ctx,fleet,analyticDt,samplePathFn){
 if(!ctx||!fleet?.length||!Number.isFinite(analyticDt)||analyticDt<=0||!ctx._navCorridorMeta?.certified)return 0;
 const nt=ctx.navTraffic;
 if(nt?.isMappingInvalid?.())return 0;
 const dtCap=Math.min(analyticDt,NAV_POLICY.maxCatchUpSec);
 const envF=getVesselEnvelope("ferry"),envC=getVesselEnvelope("cargo"),gapCF=computePairGap("cargo","ferry"),gapFF=computePairGap("ferry","ferry");
 if(!envF||!envC||!Number.isFinite(gapCF)||!Number.isFinite(gapFF))return 0;
 const pTmp=new ctx.THREE.Vector3,pNext=new ctx.THREE.Vector3;
 const activeCargo=(ctx.cargoFleet||[]).filter(c=>c&&c.active&&c.g?.position&&Number.isFinite(c.g.position.x)&&Number.isFinite(c.g.position.z));
 const snap=[];
 for(const f of fleet){
  if(!f||!f.active||!f.path||!Number.isFinite(f.elapsed)||!Number.isFinite(f.duration)||f.duration<=0)continue;
  if(f.phase!=="sail"&&f.phase!=="north"&&f.phase!=="upstream"&&f.phase!=="return")continue;
  const fp=f.g?.position,fy=f.g?.rotation?.y;
  snap.push({f,t0:f.elapsed,tEnd:Math.min(f.duration-.05,f.elapsed+dtCap),x:fp?.x??0,z:fp?.z??0,fx:Number.isFinite(fy)?Math.sin(fy):0,fz:Number.isFinite(fy)?Math.cos(fy):1});
 }
 const fixed=fleet.filter(f=>ferryPresent(f)&&!snap.some(o=>o.f===f));
 const accepted=new Map();
 const commits=[];
 for(const item of snap){
  const f=item.f,t0=item.t0,tEnd=item.tEnd;
  if(tEnd<=t0+1e-4)continue;
  const nSeg=Math.max(1,Math.ceil((tEnd-t0)/.5));
  const sampleAt=t=>{
   if("function"==typeof samplePathFn){samplePathFn(f,t,pTmp);return{x:pTmp.x,z:pTmp.z}}
   const pts=f.path.pts;
   if(!pts?.length)return null;
   const u=Math.max(0,Math.min(1,t/f.duration)),fi=u*(pts.length-1),i0=Math.min(pts.length-2,Math.floor(fi));
   const a=pts[i0],b=pts[i0+1],fr=fi-i0;
   return{x:a.x+(b.x-a.x)*fr,z:a.z+(b.z-a.z)*fr};
  };
  const p0=sampleAt(t0);
  if(!p0)continue;
  let px=p0.x,pz=p0.z,tAcc=t0,lastFx=item.fx,lastFz=item.fz;
  const authPorts=[f.from,f.to].filter(Boolean);
  const accSamples=[{x:px,z:pz,fx:lastFx,fz:lastFz}];
  for(let k=1;k<=nSeg;k++){
   const tk=t0+(tEnd-t0)*(k/nSeg);
   const pk=sampleAt(tk);
   if(!pk)break;
   const dx=pk.x-px,dz=pk.z-pz,dl=Math.hypot(dx,dz);
   if(dl<1e-6){tAcc=tk;continue}
   const fx=dx/dl,fz=dz/dl;
   const inContact=authPorts.some(pt=>isInPontoonContactZone(px,pz,pt)&&isInPontoonContactZone(pk.x,pk.z,pt));
   const mUse=inContact?0:NAV_POLICY.bankMargin;
   if(!sweptHullSafe(ctx,px,pz,lastFx,lastFz,pk.x,pk.z,fx,fz,"ferry",mUse))break;
   let hit=!1;
   for(const boat of fixed){
    const pos=boat.g?.position,yaw=boat.g?.rotation?.y;
    if(obbOverlap(pk.x,pk.z,fx,fz,envF.bow,envF.stern,envF.hw,pos?.x,pos?.z,Math.sin(yaw),Math.cos(yaw),envF.bow,envF.stern,envF.hw,gapFF)){hit=!0;break}
   }
   for(const c of activeCargo){
    const cy=c.g.rotation?.y??0;
    if(obbOverlap(pk.x,pk.z,fx,fz,envF.bow,envF.stern,envF.hw,c.g.position.x,c.g.position.z,Math.sin(cy),Math.cos(cy),envC.bow,envC.stern,envC.hw,gapCF)){hit=!0;break}
   }
   if(!hit){
    for(const other of snap){
     if(other.f===f)continue;
     const oList=accepted.get(other.f)||[{x:other.x,z:other.z,fx:other.fx,fz:other.fz}];
     for(const os of oList){
      if(obbOverlap(pk.x,pk.z,fx,fz,envF.bow,envF.stern,envF.hw,os.x,os.z,os.fx,os.fz,envF.bow,envF.stern,envF.hw,gapFF)){hit=!0;break}
     }
     if(hit)break;
    }
   }
   if(hit)break;
   px=pk.x;pz=pk.z;lastFx=fx;lastFz=fz;tAcc=tk;
   accSamples.push({x:px,z:pz,fx:lastFx,fz:lastFz});
  }
  accepted.set(f,accSamples);
  if(tAcc>t0+1e-4)commits.push({f,tAcc,px,pz,lastFx,lastFz});
 }
 /* Commit ผลทั้งหมดพร้อมกันแบบ Atomic และคงสิทธิ์ข้ามฟากไว้จนกว่าท้ายเรือจะพ้นทางจริง */
 for(const c of commits){
  c.f.elapsed=c.tAcc;
  if(c.f.g?.position){
   c.f.g.position.x=c.px;
   c.f.g.position.z=c.pz;
   if(c.f.g.rotation)c.f.g.rotation.y=Math.atan2(c.lastFx,c.lastFz);
  }
 }
 return commits.length;
}

/* ธุรกรรม Catch-up ส่วนกลางรอบเดียวต่อช่วงเวลา: เลื่อนทั้งเรือสินค้าและเรือข้ามฟากพร้อมกันโดยไม่เลื่อนซ้ำซ้อน */
export function runNavigationCatchUp(ctx,dtRaw,adapters={}){
 const res=catchUpVesselVoyage(dtRaw,adapters.maxStep??NAV_POLICY.stepLimit);
 if(!ctx||!res.catchUp||!(res.analyticAdvance>0))return{...res,cargoAdvanced:0,ferryAdvanced:0,skippedDuplicate:!1};
 const token=adapters.token!==undefined?adapters.token:`${Math.round((ctx.clock||0)*1e3)}|${Math.round(dtRaw*1e3)}`;
 if(ctx._navLastCatchUpToken===token)return{...res,cargoAdvanced:0,ferryAdvanced:0,skippedDuplicate:!0};
 if(!isCargoCorridorReady(ctx)||ctx.navTraffic?.isMappingInvalid?.())return{...res,cargoAdvanced:0,ferryAdvanced:0,skippedDuplicate:!1};
 ctx._navLastCatchUpToken=token;
 const cargoAdv="function"==typeof adapters.laneFrame?applyCargoCatchUp(ctx,adapters.cargoFleet||ctx.cargoFleet||[],res.analyticAdvance,adapters.laneFrame,adapters.ferryFleet||ctx.ferryFleet||[]):0;
 const ferryAdv=applyFerryCatchUp(ctx,adapters.ferryFleet||ctx.ferryFleet||[],res.analyticAdvance,adapters.sampleFerryPath);
 return{...res,cargoAdvanced:cargoAdv,ferryAdvanced:ferryAdv,skippedDuplicate:!1};
}

const _POLICY_KEY=`${NAV_POLICY.depthCenterMinWorld}|${NAV_POLICY.depthHullMinWorld}|${NAV_POLICY.bankMargin}|${NAV_POLICY.extraClearance}|${NAV_POLICY.laneSepMin}|${NAV_POLICY.laneSepTarget}|${NAV_POLICY.laneSepWide}|${NAV_POLICY.cargoMotion.maxStarboardOff}|${NAV_POLICY.cargoMotion.shiftDist}`;
function _cacheKey(ctx){
 const s=ctx?.state;
 if(!s)return null;
 return[s.townHm?.data,s.wideHm?.data,s.waterLevelPct,s.bankBuffer,s.wideSizeKm,s.wideShiftX,s.wideShiftZ,s.offsetX,s.offsetZ,s.heightScale,ctx.cargoPath,_POLICY_KEY];
}

function _sameKey(a,b){
 return!!(a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i]));
}

export function invalidateNavigation(ctx){
 if(!ctx)return;
 ctx._navCacheKey=null;
 ctx._navCorridorMeta=null;
 ctx._navCorridorData=null;
 ctx._navWaterGrid=null;
 ctx._navWetMask=null;
 ctx._navDirectedRoutes=null;
 ctx._navDirectedRouteAudit=null;
 ctx.navTraffic?.markMappingInvalid?.();
}

export function isNavCacheValid(ctx){
 return _sameKey(ctx?._navCacheKey,_cacheKey(ctx));
}

/* สแกนหน้าตัดน้ำลึกแบบหยาบ + ปรับละเอียดขอบสองฝั่ง + Binary Search หาขอบปลอดภัยทั้งสองทิศทาง */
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

/* ด่านรับรองเส้นโค้ง Catmull-Rom ขั้นสุดท้าย: แบ่งช่วงตามความยาวเส้นโค้งจริง (<= 0.25 หน่วย) ตรวจ Swept Hull ต่อเนื่อง + ตรวจ Cross-Lane OBB ทุกคู่ที่ระยะใกล้กัน (รวมต่างสถานี sVal) ด้วย Spatial Broad-Phase */
function _certifyFinalCurves(ctx,c0,c1){
 const rl=ctx.runLength,envC=NAV_POLICY.envelopes.cargo,mBank=NAV_POLICY.bankMargin,xClr=NAV_POLICY.extraClearance;
 const sampleCurve=curve=>{
  const len=curve.getLength();
  const n=Math.max(40,Math.ceil(len/NAV_POLICY.sweptStepUnits));
  const arr=[];
  for(let i=0;i<=n;i++){
   const u=i/n,p=curve.getPointAt(u),t=curve.getTangentAt(u);
   const tl=Math.hypot(t.x,t.z)||1;
   arr.push({u,s:-rl+2*rl*u,x:p.x,z:p.z,fx:t.x/tl,fz:t.z/tl});
  }
  return{len,arr};
 };
 const r0=sampleCurve(c0),r1=sampleCurve(c1);
 const s0=r0.arr,s1=r1.arr;
 /* 1. ตรวจความลึกและขอบตลิ่งทุกช่วงโค้งสุดท้าย (<= 0.25 หน่วย) */
 let depthFail0=0,depthFail1=0;
 if(!hullSafe(ctx,s0[0].x,s0[0].z,s0[0].fx,s0[0].fz,"cargo",mBank))depthFail0++;
 for(let i=1;i<s0.length;i++){
  if(!sweptHullSafe(ctx,s0[i-1].x,s0[i-1].z,s0[i-1].fx,s0[i-1].fz,s0[i].x,s0[i].z,s0[i].fx,s0[i].fz,"cargo",mBank))depthFail0++;
 }
 if(!hullSafe(ctx,s1[0].x,s1[0].z,-s1[0].fx,-s1[0].fz,"cargo",mBank))depthFail1++;
 for(let i=1;i<s1.length;i++){
  if(!sweptHullSafe(ctx,s1[i-1].x,s1[i-1].z,-s1[i-1].fx,-s1[i-1].fz,s1[i].x,s1[i].z,-s1[i].fx,-s1[i].fz,"cargo",mBank))depthFail1++;
 }
 /* 2. สร้าง Spatial Grid ตรวจคู่ขัดแย้ง OBB ข้ามเลนทั้งหมด (รวม sVal ไม่เท่ากัน) */
 const cell=12,grid=new Map();
 for(let j=0;j<s1.length;j++){
  const gx=Math.floor(s1[j].x/cell),gz=Math.floor(s1[j].z/cell);
  const k=`${gx},${gz}`;
  let b=grid.get(k);if(!b){b=[];grid.set(k,b)}
  b.push(j);
 }
 const maxReach=2*Math.max(envC.bow,envC.stern)+xClr+1;
 const maxReach2=maxReach*maxReach;
 let crossPairsChecked=0;
 const conflicts=[];
 for(let i=0;i<s0.length;i++){
  const a=s0[i],gx=Math.floor(a.x/cell),gz=Math.floor(a.z/cell);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const bucket=grid.get(`${gx+dx},${gz+dz}`);
   if(!bucket)continue;
   for(const j of bucket){
    const b=s1[j],ddx=a.x-b.x,ddz=a.z-b.z;
    if(ddx*ddx+ddz*ddz>maxReach2)continue;
    crossPairsChecked++;
    if(obbOverlap(a.x,a.z,a.fx,a.fz,envC.bow,envC.stern,envC.hw,b.x,b.z,-b.fx,-b.fz,envC.bow,envC.stern,envC.hw,xClr)){
     conflicts.push({i0:i,i1:j,s0:a.s,s1:b.s});
    }
   }
  }
 }
 /* 3. รวมคู่ขัดแย้งเป็น Connected Components จากความสัมพันธ์คู่จริง (ไม่ sort/zip แยกฝั่ง) */
 const pad=envC.bow+xClr;
 const comps=conflicts.map(c=>({l0a:c.s0-pad,l0b:c.s0+pad,l1a:c.s1-pad,l1b:c.s1+pad}));
 let merged=!0;
 while(merged){
  merged=!1;
  for(let i=0;i<comps.length;i++){
   const A=comps[i];if(!A)continue;
   for(let j=i+1;j<comps.length;j++){
    const B=comps[j];if(!B)continue;
    const ov0=A.l0a<=B.l0b&&B.l0a<=A.l0b;
    const ov1=A.l1a<=B.l1b&&B.l1a<=A.l1b;
    if(ov0||ov1){
     A.l0a=Math.min(A.l0a,B.l0a);A.l0b=Math.max(A.l0b,B.l0b);
     A.l1a=Math.min(A.l1a,B.l1a);A.l1b=Math.max(A.l1b,B.l1b);
     comps[j]=null;merged=!0;
    }
   }
  }
 }
 const exclusiveIntervals=comps.filter(Boolean).sort((a,b)=>a.l0a-b.l0a).map((c,idx)=>({
  id:`excl_${idx}`,
  lane0:[Math.max(-rl,c.l0a),Math.min(rl,c.l0b)],
  lane1:[Math.max(-rl,c.l1a),Math.min(rl,c.l1b)]
 }));
 /* 4. ตรวจซ้ำทุกคู่ขัดแย้งว่าทั้ง s0 และ s1 อยู่ใน exclusiveInterval เดียวกันจริง */
 let uncoveredConflicts=0;
 for(const c of conflicts){
  const covered=exclusiveIntervals.some(iv=>c.s0>=iv.lane0[0]&&c.s0<=iv.lane0[1]&&c.s1>=iv.lane1[0]&&c.s1<=iv.lane1[1]);
  if(!covered)uncoveredConflicts++;
 }
 /* 5. ตรวจจุดรอเข้าช่วงแคบฝั่งเข้าของทั้ง 2 เลนว่ามีท่าจอดที่ปลอดภัยและพ้นการกวาดของเลนสวนจริง */
 const waitingPoseAudit=[];
 let waitingSpaceFailures=0;
 const findSafeWait=(laneArr,oppArr,oppRange,dir,entryS)=>{
  const oppSlice=oppArr.filter(p=>p.s>=oppRange[0]&&p.s<=oppRange[1]);
  for(let shift=0;shift<=36;shift+=1){
   const sTry=entryS-dir*shift;
   if(Math.abs(sTry)>=rl-2)break;
   let best=laneArr[0],bestD=1e9;
   for(const p of laneArr){const d=Math.abs(p.s-sTry);if(d<bestD){bestD=d;best=p}}
   const fx=dir>0?best.fx:-best.fx,fz=dir>0?best.fz:-best.fz;
   if(!hullSafe(ctx,best.x,best.z,fx,fz,"cargo",mBank))continue;
   let hit=!1;
   for(const op of oppSlice){
    const ofx=dir>0?-op.fx:op.fx,ofz=dir>0?-op.fz:op.fz;
    if(obbOverlap(best.x,best.z,fx,fz,envC.bow,envC.stern,envC.hw,op.x,op.z,ofx,ofz,envC.bow,envC.stern,envC.hw,xClr)){hit=!0;break}
   }
   if(!hit)return{ok:!0,s:+best.s.toFixed(3),x:+best.x.toFixed(3),z:+best.z.toFixed(3)};
  }
  return{ok:!1,s:+entryS.toFixed(3)};
 };
 for(const iv of exclusiveIntervals){
  const w0=findSafeWait(s0,s1,iv.lane1,1,iv.lane0[0]-2);
  const w1=findSafeWait(s1,s0,iv.lane0,-1,iv.lane1[1]+2);
  iv.wait0=w0;iv.wait1=w1;
  const ok=w0.ok&&w1.ok;
  if(!ok)waitingSpaceFailures++;
  waitingPoseAudit.push({id:iv.id,lane0Entry:w0,lane1Entry:w1,ok});
 }
 const passed=depthFail0===0&&depthFail1===0&&uncoveredConflicts===0&&waitingSpaceFailures===0;
 return{
  certified:passed,
  passed,
  samples0:s0.length,
  samples1:s1.length,
  len0:+r0.len.toFixed(2),
  len1:+r1.len.toFixed(2),
  depthFail0,
  depthFail1,
  crossPairsChecked,
  conflictPairs:conflicts.length,
  uncoveredConflicts,
  waitingSpaceFailures,
  waitingPoseAudit,
  exclusiveIntervals,
  simultaneousPassingFull:conflicts.length===0&&passed
 };
}

export function buildCertifiedCargoLanes(ctx){
 if(!ctx)return!1;
 const key=_cacheKey(ctx);
 if(_sameKey(ctx._navCacheKey,key)&&ctx.cargoLanes?.length===2&&ctx._navCorridorMeta?.certified){
  ctx._navBuildStats=ctx._navBuildStats||{builds:0,cacheHits:0,lastBuildMs:0};
  ctx._navBuildStats.cacheHits++;
  return!0;
 }
 ctx.cargoLanes=[];
 ctx._navCorridorData=null;
 ctx.cargoBoot=!0;
 /* ห้ามล้าง Reservation ที่ยังมีผลอยู่ เปลี่ยนสถานะเป็น Mapping Invalid จนกว่าจะสร้างและ Reconcile เสร็จ */
 ctx.navTraffic?.markMappingInvalid?.();
 if(!ctx.cargoPath){
  ctx._navCorridorMeta={certified:!1,reason:"NO_CARGO_PATH"};
  return!1;
 }
 const tStart="undefined"!=typeof performance?performance.now():Date.now();
 const totalLen=ctx.cargoPath.getLength(),oLen=ctx.cargoStart*totalLen+20,rl=ctx.runLength;
 const samples=[];
 const singleChannelRanges=[];
 for(let a=-rl;a<=rl;a+=1){
  const g=ctx.THREE.MathUtils.clamp((oLen+a)/totalLen,.002,.998);
  const p=ctx.cargoPath.getPointAt(g);
  const p0=ctx.cargoPath.getPointAt(Math.max(0,g-.006)),p1=ctx.cargoPath.getPointAt(Math.min(1,g+.006));
  let tx=p1.x-p0.x,tz=p1.z-p0.z;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
  const band=_scanSafeCargoBand(ctx,p.x,p.z,tx,tz);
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
      else{s.single=!0;singleChannelRanges.push(s.a)}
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
 const cert=_certifyFinalCurves(ctx,c0,c1);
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
 c0.samples={n:700,pts:c0.getSpacedPoints(700)};
 c1.samples={n:700,pts:c1.getSpacedPoints(700)};
 ctx.cargoLanes=[c0,c1];
 ctx._navCacheKey=key;
 ctx._navCorridorMeta={certified:!0,...cert,singleChannelRanges,stationCount:nS,buildMs:+elapsedMs.toFixed(1)};
 ctx.navTraffic?.reconcile?.();
 return!0;
}

/* ตรวจรับรองจุดรอเรือข้ามฟากทุกท่าแบบ Fail-Closed (กำหนด waitSafe เริ่มต้นเป็น false เสมอ และตรวจ peer OBB + cargo OBB + ความลึกเต็มลำ) */
export function certifyPortWaitingPoints(ctx){
 if(!ctx||!ctx.ports?.length)return[];
 for(const p of ctx.ports)if(p.wait?.length)p.waitSafe=p.wait.map(()=>!1);
 if(!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified){
  ctx._navWaitAudit=[];
  return[];
 }
 const envC=getVesselEnvelope("cargo"),envF=getVesselEnvelope("ferry"),gapCF=computePairGap("cargo","ferry"),gapFF=computePairGap("ferry","ferry");
 if(!envC||!envF||!Number.isFinite(gapCF)||!Number.isFinite(gapFF)){ctx._navWaitAudit=[];return[]}
 const laneSamples=[[],[]];
 for(let li=0;li<2;li++){
  const path=ctx.cargoLanes[li],dir=li===0?1:-1;
  const n=Math.max(100,Math.ceil(path.getLength()/.5));
  for(let i=0;i<=n;i++){
   const u=i/n,p=path.getPointAt(u),p0=path.getPointAt(Math.max(0,u-.003)),p1=path.getPointAt(Math.min(1,u+.003));
   let fx=(p1.x-p0.x)*dir,fz=(p1.z-p0.z)*dir;const fl=Math.hypot(fx,fz)||1;
   laneSamples[li].push({x:p.x,z:p.z,fx:fx/fl,fz:fz/fl});
  }
 }
 const isOutsideCargo=(x,z,yaw)=>{
  const ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  for(let li=0;li<2;li++){
   for(const c of laneSamples[li]){
    if(Math.hypot(c.x-x,c.z-z)>14)continue;
    if(obbOverlap(x,z,ffx,ffz,envF.bow,envF.stern,envF.hw,c.x,c.z,c.fx,c.fz,envC.bow,envC.stern,envC.hw,gapCF+.25))return!1;
   }
  }
  return!0;
 };
 const isClearOfPeers=(port,wi,x,z,yaw)=>{
  const ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  for(let oj=0;oj<wi;oj++){
   const op=port.wait[oj];
   if(!op)continue;
   if(obbOverlap(x,z,ffx,ffz,envF.bow,envF.stern,envF.hw,op.x,op.z,ffx,ffz,envF.bow,envF.stern,envF.hw,gapFF))return!1;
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
   const hullOk=hullSafe(ctx,wp.x,wp.z,ffx,ffz,"ferry",NAV_POLICY.bankMargin);
   const cargoOk=isOutsideCargo(wp.x,wp.z,yaw);
   const peerOk=isClearOfPeers(port,wi,wp.x,wp.z,yaw);
   if(hullOk&&cargoOk&&peerOk){
    port.waitSafe[wi]=!0;
    results.push({port:pi,slot:wi,adjusted:!1,poseOk:!0,cargoOk:!0,peerOk:!0,certified:!0,x:+wp.x.toFixed(3),z:+wp.z.toFixed(3)});
    continue;
   }
   let chosen=null;
   if("function"==typeof port.point){
    const cands=[[1.95,-9.6],[2.15,-9.2],[1.85,-8.8],[2.25,-8.2],[1.65,-8.4],[2.45,-7.6],[1.95,-10.4],[1.55,-7.8]];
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
    results.push({port:pi,slot:wi,adjusted:!0,poseOk:!0,cargoOk:!0,peerOk:!0,certified:!0,x:+wp.x.toFixed(3),z:+wp.z.toFixed(3)});
   }else{
    port.waitSafe[wi]=!1;
    results.push({port:pi,slot:wi,adjusted:!1,poseOk:hullOk,cargoOk,peerOk,certified:!1,unresolved:!0,x:+wp.x.toFixed(3),z:+wp.z.toFixed(3)});
   }
  }
 }
 ctx._navWaitAudit=results;
 return results;
}

/* ตรวจรับรองเส้นทางเข้า-ออกท่าและเส้นทางพิเศษ (north/south) แบบ Fail-Closed โดยใช้เขตสัมผัสโป๊ะจริง (ไม่ใช้ข้อยกเว้น u<.18 / u>.78) */
/* ตรวจรับรองเส้นทางเข้า-ออกท่าและเส้นทางพิเศษแบบระบุทิศทาง (Directed Route Certification) */
export function isDirectedRouteCertified(ctx,fromPort,toPort,slot){
 if(!ctx||!fromPort||!toPort||!Number.isInteger(slot)||slot<0)return!1;
 if(toPort.waitSafe?.[slot]!==!0)return!1;
 const dr=ctx._navDirectedRoutes;
 if(!dr)return!1;
 const key=`${fromPort.id}->${toPort.id}:${slot}`;
 const appKey=`approach:${toPort.id}:${slot}`;
 return dr.get(key)?.ok===!0&&dr.get(appKey)?.ok===!0;
}

export function isSpecialRouteCertified(ctx,port,dir){
 if(!ctx||!port||(dir!=="north"&&dir!=="south"))return!1;
 return port.specialSafe?.[dir]===!0&&port.specialAudit?.[dir]?.certified===!0;
}

export function certifyPortPaths(ctx){
 if(!ctx||!ctx.ports?.length)return[];
 const checkPathWater=(curve,authPorts)=>{
  let pts=null;
  if(curve?.pts?.length>=2)pts=curve.pts;
  else if("function"==typeof curve?.getPointAt){
   const n=Math.max(12,Math.ceil((curve.getLength?.()||10)/NAV_POLICY.sweptStepUnits));
   pts=[];for(let i=0;i<=n;i++)pts.push(curve.getPointAt(i/n));
  }
  if(!pts||pts.length<2)return{ok:!1,reason:"MISSING_PATH",segments:0};
  const last=pts.length-1;
  const tanAt=idx=>{
   const a=pts[Math.max(0,idx-1)],b=pts[Math.min(last,idx+1)];
   return[b.x-a.x,b.z-a.z];
  };
  let segs=0;
  for(let i=1;i<=last;i++){
   const p0=pts[i-1],p1=pts[i];
   const[fx0,fz0]=tanAt(i-1),[fx1,fz1]=tanAt(i);
   const inContact=authPorts.some(pt=>isInPontoonContactZone(p0.x,p0.z,pt)&&isInPontoonContactZone(p1.x,p1.z,pt));
   const mUse=inContact?0:NAV_POLICY.bankMargin;
   if(!sweptHullSafe(ctx,p0.x,p0.z,fx0,fz0,p1.x,p1.z,fx1,fz1,"ferry",mUse)){
    return{ok:!1,reason:inContact?"DOCK_HULL_FAIL":"OPEN_SWEEP_FAIL",failIdx:i,x:+p1.x.toFixed(2),z:+p1.z.toFixed(2),segments:segs};
   }
   segs++;
  }
  return{ok:!0,reason:null,segments:segs};
 };
 const directed=new Map(),directedList=[],out=[];
 /* 1. ตรวจทุกเส้นทางมีทิศทาง (from -> to : slot) และ approach ของแต่ละท่า */
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi];
  if(!port.wait?.length)continue;
  for(let wi=0;wi<port.wait.length;wi++){
   const appRes=port.approaches?.[wi]?checkPathWater(port.approaches[wi],[port]):{ok:!1,reason:"MISSING_APPROACH",segments:0};
   const appRec={type:"approach",port:port.id,slot:wi,...appRes};
   directed.set(`approach:${port.id}:${wi}`,appRec);
   directedList.push(appRec);
  }
  for(const other of ctx.ports){
   if(other.dir===port.dir)continue;
   const oList=port.routes?.get?.(other);
   const slots=other.wait?.length||0;
   for(let si=0;si<slots;si++){
    const curve=oList?.[si];
    const rRes=curve?checkPathWater(curve,[port,other]):{ok:!1,reason:"MISSING_ROUTE",segments:0};
    const rec={type:"route",from:port.id,to:other.id,slot:si,...rRes};
    directed.set(`${port.id}->${other.id}:${si}`,rec);
    directedList.push(rec);
   }
  }
 }
 /* 2. สรุปสิทธิ์ของแต่ละช่องจอด (ต้องผ่าน pose + approach + เส้นทางขาเข้าทั้งหมด + มีเส้นทางขาออกที่รับรองอย่างน้อย 1 เส้น) */
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi];
  if(!port.wait?.length)continue;
  if(!Array.isArray(port.waitSafe))port.waitSafe=port.wait.map(()=>!1);
  let anyCertifiedOutbound=!1,allOutboundOk=!0,outFail=null;
  for(const other of ctx.ports){
   if(other.dir===port.dir)continue;
   for(let si=0;si<(other.wait?.length||0);si++){
    const rec=directed.get(`${port.id}->${other.id}:${si}`);
    if(rec?.ok)anyCertifiedOutbound=!0;
    else{allOutboundOk=!1;if(!outFail)outFail=rec}
   }
  }
  for(let wi=0;wi<port.wait.length;wi++){
   const poseCertified=port.waitSafe[wi]===!0;
   const appRec=directed.get(`approach:${port.id}:${wi}`)||{ok:!1,reason:"MISSING_APPROACH"};
   let routeOk=!0,routeFail=null,reqRoutes=0;
   for(const other of ctx.ports){
    if(other.dir===port.dir)continue;
    reqRoutes++;
    const inRec=directed.get(`${other.id}->${port.id}:${wi}`);
    if(!inRec?.ok){routeOk=!1;routeFail=inRec||{ok:!1,reason:"MISSING_INBOUND_ROUTE"};break}
   }
   const finalSafe=poseCertified&&appRec.ok&&routeOk&&reqRoutes>0&&anyCertifiedOutbound;
   port.waitSafe[wi]=finalSafe;
   out.push({
    port:pi,slot:wi,poseCertified,
    approachOk:appRec.ok,approachFail:appRec.ok?null:appRec,
    routeOk,routeFail,
    anyCertifiedOutbound,allOutboundOk,outRouteFail:outFail,
    reqRoutes,waitSafe:finalSafe
   });
  }
  /* 3. ตรวจเส้นทางพิเศษ (north / south) แยกทุกช่วงอย่างเข้มงวด */
  port.specialSafe={north:!1,south:!1};
  port.specialAudit={};
  if(port.north||port.upstream||port.back?.length){
   const n1=port.north?checkPathWater(port.north,[port]):{ok:!1,reason:"MISSING_NORTH"};
   const n2=port.upstream?checkPathWater(port.upstream,[]):{ok:!1,reason:"MISSING_UPSTREAM"};
   const backRes=(port.back||[]).map((b,bi)=>({slot:bi,...checkPathWater(b,[port])}));
   const n3=backRes.length>0&&backRes.every(r=>r.ok);
   port.specialSafe.north=n1.ok&&n2.ok&&n3;
   port.specialAudit.north={north:n1,upstream:n2,back:backRes,backOk:n3,certified:port.specialSafe.north};
  }
  if(port.southRoute||port.southInbound||port.southBack?.length){
   const s1=port.southRoute?checkPathWater(port.southRoute,[port]):{ok:!1,reason:"MISSING_SOUTH"};
   const s2=port.southInbound?checkPathWater(port.southInbound,[]):{ok:!1,reason:"MISSING_SOUTH_INBOUND"};
   const backRes=(port.southBack||[]).map((b,bi)=>({slot:bi,...checkPathWater(b,[port])}));
   const s3=backRes.length>0&&backRes.every(r=>r.ok);
   port.specialSafe.south=s1.ok&&s2.ok&&s3;
   port.specialAudit.south={southRoute:s1,southInbound:s2,southBack:backRes,southBackOk:s3,certified:port.specialSafe.south};
  }
 }
 ctx._navDirectedRoutes=directed;
 ctx._navDirectedRouteAudit=directedList;
 ctx._navPortPathAudit=out;
 return out;
}

export function createNavTraffic(ctx,deps={}){
 const _resMap=new Map();
 const _zones=new Map();
 const _tr=NAV_POLICY.traffic;
 const envC=getVesselEnvelope("cargo"),envF=getVesselEnvelope("ferry");
 const gapCC=computePairGap("cargo","cargo"),gapCF=computePairGap("cargo","ferry"),gapFF=computePairGap("ferry","ferry");
 const maxOff=NAV_POLICY.cargoMotion.maxStarboardOff;
 const _projS=(path,dir,x,z)=>"function"==typeof deps.projectS?deps.projectS(path,dir,x,z):projectLaneS(ctx,path,dir,x,z);
 const _laneFrame=(path,sVal,dir,pO,fO)=>"function"==typeof deps.laneFrame?deps.laneFrame(path,sVal,dir,pO,fO):null;
 const _predict=(c,dt,pO,fO)=>"function"==typeof deps.predictCargo?deps.predictCargo(c,dt,pO,fO):predictCargoPose(ctx,_laneFrame,c,dt,pO,fO);
 let _navSeq=1,_narrowLock=null,_mappingInvalid=!1,_queueSeq=1;
 let _lastDeadlockAudit=null;

 /* กำหนดรหัสประจำเรือคงที่ร่วมกันทั้งเรือสินค้าและเรือข้ามฟาก (ไม่ผูกกับลำดับในอาร์เรย์) */
 const _ensureVesselId=v=>{
  if(!v)return null;
  if(!v._navId)v._navId=_navSeq++;
  return v._navId;
 };

 /* ตรวจการพ้นทางเชิงกายภาพของตัวเรือข้ามฟากเต็มกรอบ (ใช้ pairGap จริงของ cargo/ferry + SAT OBB ไม่พึ่ง visible) */
 const _isFerryPhysicallyClear=f=>{
  if(!f)return!0;
  if(!f.active)return!0;
  if(_mappingInvalid||!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified||!envC||!envF||!Number.isFinite(gapCF))return!1;
  const fPos=f.g?.position,fYaw=f.g?.rotation?.y;
  if(!fPos||!Number.isFinite(fPos.x)||!Number.isFinite(fPos.z)||!Number.isFinite(fYaw))return!1;
  const ffx=Math.sin(fYaw),ffz=Math.cos(fYaw),rx=-ffz,rz=ffx;
  const clearDist=envC.hw+gapCF+maxOff+1.5;
  const pts=[];
  const lenSteps=Math.max(4,Math.ceil((envF.bow+envF.stern)/.5));
  for(let k=0;k<=lenSteps;k++){
   const along=-envF.stern+(envF.bow+envF.stern)*(k/lenSteps);
   const bx=fPos.x+ffx*along,bz=fPos.z+ffz*along;
   pts.push([bx,bz],[bx+rx*envF.hw,bz+rz*envF.hw],[bx-rx*envF.hw,bz-rz*envF.hw]);
  }
  const pOut=new ctx.THREE.Vector3,fOut=new ctx.THREE.Vector3;
  for(let li=0;li<2;li++){
   const lane=ctx.cargoLanes[li],dir=0===li?1:-1;
   for(const[px,pz]of pts){
    const pr=_projS(lane,dir,px,pz);
    if(!pr||!Number.isFinite(pr.dist)||!Number.isFinite(pr.s)||pr.dist<=clearDist)return!1;
   }
   const prC=_projS(lane,dir,fPos.x,fPos.z);
   if(!prC||!Number.isFinite(prC.s))return!1;
   if("function"==typeof deps.laneFrame){
    _laneFrame(lane,prC.s,dir,pOut,fOut);
    if(obbOverlap(fPos.x,fPos.z,ffx,ffz,envF.bow,envF.stern,envF.hw,pOut.x,pOut.z,fOut.x,fOut.z,envC.bow,envC.stern,envC.hw+maxOff,gapCF))return!1;
   }
  }
  return!0;
 };

 /* คำนวณช่วง sRange จากพิกัดโลกทั้งหมด (Union worldGeoms) พร้อมคำนวณขอบเขตจำกัดสำหรับกรณี local unresolved */
 const _projectWorldGeoms=(worldGeoms,fallbackFerry)=>{
  if(!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified||!envC||!envF||!Number.isFinite(gapCF))return{ok:!1,sRange:[null,null],boundedRange:[null,null],touched:!1,projFail:!0};
  const padLat=envC.hw+envF.hw+gapCF+maxOff+1.5;
  const sRange=[null,null],boundedRange=[null,null];
  let touched=!1,projFail=!1;
  for(let li=0;li<2;li++){
   const lane=ctx.cargoLanes[li],dir=0===li?1:-1;
   let sMin=1e9,sMax=-1e9,bMin=1e9,bMax=-1e9,anyB=!1;
   for(const pts of(worldGeoms||[])){
    for(let i=0;i<pts.length;i+=2){
     const px=pts[i],pz=pts[i+1];
     if(!(Number.isFinite(px)&&Number.isFinite(pz))){projFail=!0;continue}
     const pr=_projS(lane,dir,px,pz);
     if(!pr||!Number.isFinite(pr.dist)||!Number.isFinite(pr.s)){projFail=!0;continue}
     bMin=Math.min(bMin,pr.s);bMax=Math.max(bMax,pr.s);anyB=!0;
     if(pr.dist<padLat){sMin=Math.min(sMin,pr.s);sMax=Math.max(sMax,pr.s)}
    }
   }
   if(sMin<=sMax){sRange[li]=[sMin-envC.bow-envF.bow-gapCF,sMax+envC.stern+envF.stern+gapCF];touched=!0}
   if(anyB){
    const padB=envC.bow+envF.bow+gapCF+maxOff+10;
    boundedRange[li]=[bMin-padB,bMax+padB];
   }else if(fallbackFerry?.g?.position&&Number.isFinite(fallbackFerry.g.position.x)&&Number.isFinite(fallbackFerry.g.position.z)){
    const prF=_projS(lane,dir,fallbackFerry.g.position.x,fallbackFerry.g.position.z);
    if(prF&&Number.isFinite(prF.s)){
     const padB=envC.bow+envF.bow+gapCF+maxOff+16;
     boundedRange[li]=[prF.s-padB,prF.s+padB];
    }
   }
  }
  return{ok:!projFail&&touched,projFail,touched,sRange,boundedRange};
 };

 /* ปรับปรุงพิกัดช่วงสิทธิ์และล็อกช่องแคบใหม่ทั้งหมดจากพิกัดโลกหลังสร้างร่องน้ำใหม่ */
 const _reconcile=()=>{
  if(!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified){_mappingInvalid=!0;return!1}
  let allResolved=!0;
  for(const[id,res]of _resMap){
   if(!res.ferry||!res.ferry.active){_resMap.delete(id);continue}
   const proj=_projectWorldGeoms(res.worldGeoms,res.ferry);
   if(!proj.ok){
    res.sRange=[null,null];
    res.boundedRange=proj.boundedRange;
    res.unresolved=!0;
    if(!proj.boundedRange[0]&&!proj.boundedRange[1])allResolved=!1;
   }else{
    res.sRange=proj.sRange;
    res.boundedRange=proj.boundedRange;
    res.unresolved=!1;
   }
  }
  if(_narrowLock){
   const own=_narrowLock.owner;
   if(!own||!own.active){
    _narrowLock=null;
   }else if(_narrowLock.exitWorldPos){
    const li=own.dir>0?0:1;
    const pr=_projS(ctx.cargoLanes[li],own.dir,_narrowLock.exitWorldPos.x,_narrowLock.exitWorldPos.z);
    if(!pr||!Number.isFinite(pr.s))allResolved=!1;
    else _narrowLock.exitS=pr.s;
   }else{
    allResolved=!1;
   }
  }
  _mappingInvalid=!allResolved;
  return allResolved;
 };

 /* ระบบจัดลำดับสิทธิ์และคิวส่วนกลางสำหรับพื้นที่ขัดแย้ง (5 ลำดับสิทธิ์ + Bounded Batch Fairness + ตรวจ eligible/exitAvailable แบบเข้มงวด) */
 const _getZone=zoneId=>{
  let z=_zones.get(zoneId);
  if(!z){z={id:zoneId,owner:null,committed:!1,waiters:new Map(),fairnessWave:0,activeBatchWave:0};_zones.set(zoneId,z)}
  return z;
 };

 const _computePriorityMetrics=req=>{
  const env=getVesselEnvelope(req?.vesselClass);
  if(!env)return null;
  const certOff=Number.isFinite(req.certifiedOffset)?Math.abs(req.certifiedOffset):0;
  const refGap=computePairGap(req.vesselClass,req.vesselClass);
  if(!Number.isFinite(refGap))return null;
  return{effLat:env.hw+certOff+refGap,fullLen:env.bow+env.stern};
 };

 const _compareWaiters=(a,b,activeBatchWave)=>{
  const aInBatch=activeBatchWave>0&&a.wave<=activeBatchWave;
  const bInBatch=activeBatchWave>0&&b.wave<=activeBatchWave;
  if(aInBatch!==bInBatch)return aInBatch?-1:1;
  if(aInBatch&&bInBatch&&a.seq!==b.seq)return a.seq-b.seq;
  if(Math.abs(b.effLat-a.effLat)>1e-6)return b.effLat-a.effLat;
  if(Math.abs(b.fullLen-a.fullLen)>1e-6)return b.fullLen-a.fullLen;
  if(a.seq!==b.seq)return a.seq-b.seq;
  return String(a.vesselId).localeCompare(String(b.vesselId));
 };

 const _requestZone=(zoneId,req)=>{
  if(!zoneId||!req||req.vesselId==null)return null;
  const m=_computePriorityMetrics(req);
  if(!m)return null;
  const z=_getZone(zoneId);
  const id=req.vesselId;
  /* บังคับต้องยืนยัน eligible === true และ exitAvailable === true จากหลักฐานจริง ห้าม default เป็น true */
  const eligible=req.eligible===!0;
  const exitAvailable=req.exitAvailable===!0;
  const existing=z.waiters.get(id);
  if(existing){
   existing.effLat=m.effLat;
   existing.fullLen=m.fullLen;
   existing.exitAvailable=exitAvailable;
   existing.eligible=eligible;
   existing.vessel=req.vessel??existing.vessel;
   existing.lastTick=ctx.clock||0;
   return existing;
  }
  const entry={
   vesselId:id,
   vessel:req.vessel||null,
   vesselClass:req.vesselClass,
   effLat:m.effLat,
   fullLen:m.fullLen,
   seq:_queueSeq++,
   reqClock:Number.isFinite(req.clock)?req.clock:(ctx.clock||0),
   lastTick:ctx.clock||0,
   wave:z.fairnessWave+1,
   exitAvailable,
   eligible
  };
  z.waiters.set(id,entry);
  return entry;
 };

 const _evaluateZone=zoneId=>{
  const z=_getZone(zoneId);
  if(_mappingInvalid)return{granted:null,reason:"MAPPING_INVALID",owner:z.owner,committed:z.committed};
  /* ลำดับ 1: เรือที่เข้าพื้นที่ขัดแย้งไปแล้ว (committed) ต้องผ่านพ้นไปก่อนเสมอ ห้ามยึดสิทธิ์กลางคัน */
  if(z.owner&&z.committed)return{granted:z.owner.vesselId,reason:"COMMITTED_OCCUPANT",owner:z.owner,committed:!0};
  /* เพิกถอนสิทธิ์ที่ยังไม่ commit หากเจ้าของเดิมไม่ผ่านเงื่อนไขหรือออกจากการรอแล้ว */
  if(z.owner&&!z.committed){
   const curW=z.waiters.get(z.owner.vesselId);
   if(!curW||curW.eligible!==!0||curW.exitAvailable!==!0||(curW.vessel&&curW.vessel.active===!1)){
    z.owner=null;
   }
  }
  const candidates=[];
  for(const w of z.waiters.values()){
   if(w.eligible===!0&&w.exitAvailable===!0&&(!w.vessel||w.vessel.active!==!1))candidates.push(w);
  }
  if(!candidates.length)return{granted:null,reason:z.waiters.size?"EXIT_OR_ELIGIBILITY_BLOCKED":"EMPTY",owner:null,committed:!1};
  candidates.sort((a,b)=>_compareWaiters(a,b,z.activeBatchWave));
  const winner=candidates[0];
  z.owner=winner;
  return{granted:winner.vesselId,reason:z.activeBatchWave>0&&winner.wave<=z.activeBatchWave?"FAIRNESS_BATCH_GRANT":"PRIORITY_GRANT",owner:winner,committed:z.committed};
 };

 const _commitZone=(zoneId,vesselId)=>{
  const z=_getZone(zoneId);
  if(!z.owner||z.owner.vesselId!==vesselId)return!1;
  z.committed=!0;
  return!0;
 };

 const _releaseZone=(zoneId,vesselId)=>{
  const z=_getZone(zoneId);
  z.waiters.delete(vesselId);
  if(z.owner&&z.owner.vesselId===vesselId){
   z.owner=null;
   z.committed=!1;
   z.fairnessWave++;
   if(z.waiters.size>0){
    for(const w of z.waiters.values())w.wave=Math.min(w.wave,z.fairnessWave);
    z.activeBatchWave=z.fairnessWave;
   }else{
    z.activeBatchWave=0;
   }
  }
  return!0;
 };

 /* ตรวจจับวงจรการรอ (Wait-for Cycle Detection) และคลี่คลายเฉพาะสิทธิ์ที่ยังไม่ commit ซึ่งใช้ไม่ได้แล้ว */
 const _detectAndResolveCycles=waitGraph=>{
  const nodes=Array.from(waitGraph.keys()).sort((a,b)=>String(a).localeCompare(String(b)));
  const state=new Map();
  const stack=[];
  const cycles=[];
  const dfs=u=>{
   state.set(u,1);
   stack.push(u);
   const deps=waitGraph.get(u)||[];
   for(const dep of deps){
    const v=dep.blockerId;
    if(v==null)continue;
    const st=state.get(v)||0;
    if(st===1){
     const idx=stack.indexOf(v);
     if(idx>=0)cycles.push({nodes:stack.slice(idx),edge:dep});
    }else if(st===0&&waitGraph.has(v)){
     dfs(v);
    }
   }
   stack.pop();
   state.set(u,2);
  };
  for(const n of nodes)if(!state.get(n))dfs(n);
  if(!cycles.length)return{hasCycle:!1,cycles:[],revoked:[],resolved:!0};
  const revoked=[];
  for(const cyc of cycles){
   for(const vid of cyc.nodes){
    for(const z of _zones.values()){
     if(z.owner&&z.owner.vesselId===vid&&!z.committed){
      const w=z.waiters.get(vid);
      if(!w||w.eligible!==!0||w.exitAvailable!==!0){
       z.owner=null;
       revoked.push({zoneId:z.id,vesselId:vid,reason:"UNCOMMITTED_INFEASIBLE_IN_CYCLE"});
       _evaluateZone(z.id);
      }
     }
    }
   }
  }
  const report={
   hasCycle:!0,
   clock:ctx.clock||0,
   cycles:cycles.map(c=>({cycle:c.nodes,zoneId:c.edge.zoneId||null,reason:c.edge.reason||"WAIT_FOR_CYCLE"})),
   revoked,
   resolved:revoked.length>0
  };
  _lastDeadlockAudit=report;
  ctx._navDeadlockAudit=report;
  return report;
 };

 /* ตรวจความปลอดภัยเส้นทางเรือข้ามฟากด้วย SAT OBB ส่วนกลาง + Dynamic pairGap (แทน V() เดิมในเรือข้ามฟาก) */
 const _isFerryPathClear=(ferry,delaySec=0,getFerryPtsFn,sampleFerryPosFn)=>{
  if(!ferry||_mappingInvalid||!ctx._navCorridorMeta?.certified||!envC||!envF||!Number.isFinite(gapCF)||!Number.isFinite(gapFF))return!1;
  if("function"!=typeof getFerryPtsFn||"function"!=typeof sampleFerryPosFn)return!1;
  const dur=ferry.duration;
  if(!(Number.isFinite(dur)&&dur>0))return!1;
  const step=delaySec?.25:.5;
  const rl=ctx.runLength;
  const activeCargo=[];
  for(const c of ctx.cargoFleet||[]){
   if(c&&c.active&&c.path&&Number.isFinite(c.s)&&c.s*c.dir<rl)activeCargo.push(c);
  }
  const activeFerries=[],parked=[];
  for(const f of ctx.ferryFleet||[]){
   if(f!==ferry&&ferryPresent(f)&&!f.active)parked.push(f);
   if(f&&f!==ferry&&f.active&&("sail"===f.phase||"return"===f.phase||"north"===f.phase||"upstream"===f.phase||"collect"===f.phase||"park"===f.phase||"berth"===f.phase)&&f.elapsed+delaySec<=f.duration)activeFerries.push(f);
  }
  if(!activeCargo.length&&!activeFerries.length&&!parked.length)return!0;
  const fpData=getFerryPtsFn(ferry,step);
  const pts=fpData?.pts;
  if(!pts||pts.length<2)return!1;
  const fHl=Math.max(envF.bow,envF.stern);
  const broadSqCF=(envC.bow+fHl+gapCF+3.6)**2;
  const broadSqFF=(2*fHl+gapFF+2)**2;
  const cPos=new ctx.THREE.Vector3,cFwd=new ctx.THREE.Vector3,fP0=new ctx.THREE.Vector3,fP1=new ctx.THREE.Vector3;
  for(let i=0;i<pts.length;i+=2){
   const dt=.5*i*step,fx=pts[i],fz=pts[i+1];
   const nx=i+2<pts.length?pts[i+2]-fx:(i>=2?fx-pts[i-2]:0);
   const nz=i+2<pts.length?pts[i+3]-fz:(i>=2?fz-pts[i-2]:1);
   const nl=Math.hypot(nx,nz)||1,ffx=nx/nl,ffz=nz/nl;
   for(const cg of activeCargo){
    const cgStopped=(cg.curSpeed??ctx.speed)<=NAV_POLICY.cargoMotion.stopThreshold;
    const sF=_predict(cg,cgStopped?0:dt+delaySec,cPos,cFwd);
    if(!Number.isFinite(sF)||sF*cg.dir>=rl)continue;
    const dx=fx-cPos.x,dz=fz-cPos.z;
    if(dx*dx+dz*dz>broadSqCF)continue;
    if(obbOverlap(cPos.x,cPos.z,cFwd.x,cFwd.z,envC.bow,envC.stern,envC.hw,fx,fz,ffx,ffz,envF.bow,envF.stern,envF.hw,gapCF))return!1;
   }
   for(const boat of parked){
    const p=boat.g?.position,yaw=boat.g?.rotation?.y;
    if(obbOverlap(fx,fz,ffx,ffz,envF.bow,envF.stern,envF.hw,p?.x,p?.z,Math.sin(yaw),Math.cos(yaw),envF.bow,envF.stern,envF.hw,gapFF))return!1;
   }
   for(const fr of activeFerries){
    const tFr=dt+fr.elapsed+delaySec;
    if(tFr>fr.duration)continue;
    sampleFerryPosFn(fr,tFr,fP0);
    const dx=fx-fP0.x,dz=fz-fP0.z;
    if(dx*dx+dz*dz>broadSqFF)continue;
    let ofx=0,ofz=1;
    const tNext=Math.min(fr.duration,tFr+.25);
    if(tNext>tFr+1e-4){
     sampleFerryPosFn(fr,tNext,fP1);
     const ddx=fP1.x-fP0.x,ddz=fP1.z-fP0.z,dl=Math.hypot(ddx,ddz);
     if(dl>1e-5){ofx=ddx/dl;ofz=ddz/dl}
    }else if(Number.isFinite(fr.g?.rotation?.y)){
     ofx=Math.sin(fr.g.rotation.y);ofz=Math.cos(fr.g.rotation.y);
    }
    if(obbOverlap(fx,fz,ffx,ffz,envF.bow,envF.stern,envF.hw,fP0.x,fP0.z,ofx,ofz,envF.bow,envF.stern,envF.hw,gapFF))return!1;
   }
  }
  return!0;
 };

 /* ตรวจความปลอดภัยตำแหน่งปล่อยเรือสินค้าใหม่จาก Core (ใช้ 56 หน่วย + Dynamic SAT OBB) */
 const _canSpawnCargoAt=(sVal,dir,placed,ferryFleet)=>{
  if(_mappingInvalid||!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified||!isCargoCorridorReady(ctx)||!envC||!envF||!Number.isFinite(gapCC)||!Number.isFinite(gapCF))return!1;
  const li=dir>0?0:1,path=ctx.cargoLanes[li];
  if(!isCargoCorridorBroadSafe(ctx,dir,sVal-2,sVal+2,0))return!1;
  const p0=new ctx.THREE.Vector3,f0=new ctx.THREE.Vector3,p3=new ctx.THREE.Vector3,f3=new ctx.THREE.Vector3;
  _laneFrame(path,sVal,dir,p0,f0);
  if(!hullSafe(ctx,p0.x,p0.z,f0.x,f0.z,"cargo",NAV_POLICY.bankMargin))return!1;
  for(const u of placed||[]){
   if(!u)continue;
   if(u.dir===dir&&Math.abs(u.s-sVal)<_tr.followingSlowStart)return!1;
   if(u.dir!==dir&&u.path){
    _laneFrame(u.path,u.s,u.dir,p3,f3);
    if(obbOverlap(p0.x,p0.z,f0.x,f0.z,envC.bow,envC.stern,envC.hw,p3.x,p3.z,f3.x,f3.z,envC.bow,envC.stern,envC.hw,gapCC+_tr.spawnOppPad))return!1;
   }
  }
  for(const f of ferryFleet||ctx.ferryFleet||[]){
   if(!ferryPresent(f))continue;
   const fp=f.g?.position,fy=f.g?.rotation?.y;
   if(!fp||!Number.isFinite(fp.x)||!Number.isFinite(fp.z)||!Number.isFinite(fy))return!1;
   if(obbOverlap(p0.x,p0.z,f0.x,f0.z,envC.bow,envC.stern,envC.hw,fp.x,fp.z,Math.sin(fy),Math.cos(fy),envF.bow,envF.stern,envF.hw,gapCF+_tr.spawnFerryPad))return!1;
  }
  return!0;
 };

 /* คำนวณเพดานความเร็วเรือสินค้าตามสิทธิ์ข้ามฟาก (แยก Global Mapping Invalid ออกจาก Local Unresolved ที่มีขอบเขตจำกัด) */
 const _cargoYieldCap=(c,baseCap,dtReact)=>{
  if(_mappingInvalid)return 0;
  if(!c||!envC||!Number.isFinite(gapCF))return 0;
  const now=ctx.clock||0;
  let cap=baseCap;
  const ud=c.g?.userData||{};
  const curV=c.curSpeed??baseCap;
  const brk=computeBrakingEnvelope(curV,ud.tauDec,ud.cargoFrac,dtReact,_tr.brakePad);
  const brakeD=brk.totalDist;
  const li=c.dir>0?0:1;
  for(const[id,res]of _resMap){
   const f=res.ferry;
   if(!f||!f.active){_resMap.delete(id);continue}
   if(completedLeg(res))continue;
   if(res.pendingRelease||now>res.tEnd){
    if(_isFerryPhysicallyClear(f)){_resMap.delete(id);continue}
    res.tEnd=Math.max(res.tEnd,now+NAV_POLICY.initialDecisionHorizonSec);
   }
   /* หาก local unresolved: ใช้ขอบเขต boundedRange ที่พิสูจน์ได้เพื่อหยุดเฉพาะเรือในเขตที่ได้รับผลกระทบ หากขอบเขตไม่ทราบให้หยุดปลอดภัย */
   let range=res.sRange?.[li];
   if(res.unresolved){
    const br=res.boundedRange?.[li];
    if(!br){cap=0;continue}
    range=br;
   }
   if(!range)continue;
   const[sMin,sMax]=range;
   const entryS=c.dir>0?sMin:sMax,exitS=c.dir>0?sMax:sMin;
   const distToEntry=(entryS-c.s)*c.dir,distToExit=(exitS-c.s)*c.dir;
   if(distToExit<-envC.stern-gapCF)continue;
   const horizon=computeDecisionHorizon(curV,brk.tau,Math.max(0,res.tEnd-now),1,dtReact);
   const tArr=curV>.05?Math.max(0,distToEntry)/curV:999;
   const activeNow=res.unresolved||(now+tArr>=res.tStart-horizon&&now<=res.tEnd);
   if(activeNow&&distToEntry>-envC.bow-2&&distToEntry<brakeD+_tr.ferryYieldLookahead){
    if(distToEntry<=_tr.ferryYieldStop)cap=0;
    else cap=Math.min(cap,baseCap*Math.max(0,(distToEntry-_tr.ferryYieldStop)/(brakeD+_tr.ferryYieldSpan)));
   }
  }
  return cap;
 };

 /* ระบบวางแผนจราจรเรือสินค้าส่วนกลางแบบ Snapshot เดียวต่อติ๊ก (อิสระจากลำดับอาร์เรย์ + จัดการคิวโซน + ตรวจ Wait-for Cycle) */
 /* คืนสิทธิ์เดินทางแยกจากกรอบตัวเรือที่ยังจอดอยู่ */
 const refreshReservations=()=>{
  for(const[id,res]of _resMap){
   const f=res.ferry;
   if(!f?.active){_resMap.delete(id);continue}
   if(res.pendingRelease&&_isFerryPhysicallyClear(f))_resMap.delete(id);
  }
 };
 const _planCargoTraffic=(fleet,dtStep,runPlan,ferryFleet)=>{
  refreshReservations();
  const decisions=new Map();
  if(!fleet?.length||!ctx.cargoLanes?.length||!isCargoCorridorReady(ctx)||_mappingInvalid){
   for(const u of fleet||[])if(u?.active)decisions.set(u,{cap:0,avAction:null,blockedBy:null,zoneId:null,reason:"MAPPING_OR_CERT_INVALID"});
   return{decisions,deadlock:{hasCycle:!1,cycles:[],revoked:[],resolved:!0}};
  }
  if(Number.isFinite(dtStep)&&dtStep>0)ctx._navLastStepDt=dtStep;
  const dtReact=Number.isFinite(ctx._navLastStepDt)&&ctx._navLastStepDt>0?ctx._navLastStepDt:.25;
  /* สร้าง Snapshot แบบ Immutable และเรียงตาม _navId คงที่เพื่อให้ผลลัพธ์อิสระจากลำดับในอาร์เรย์ */
  const active=[];
  for(const u of fleet){
   if(!u||!u.active||!u.path||!Number.isFinite(u.s))continue;
   _ensureVesselId(u);
   const ud=u.g?.userData||{};
   const baseTgt=ud.targetSpeed??(ud.targetSpeed=ctx.speed*(ud.speedMul??.675));
   const curV=u.curSpeed??baseTgt;
   const brk=computeBrakingEnvelope(curV,ud.tauDec,ud.cargoFrac,dtReact,0);
   const p0=new ctx.THREE.Vector3,f0=new ctx.THREE.Vector3;
   _laneFrame(u.path,u.s,u.dir,p0,f0);
   const curOff=u.av?u.av.curOff:0;
   const wx=p0.x-f0.z*curOff,wz=p0.z+f0.x*curOff;
   active.push({u,id:u._navId,dir:u.dir,s:u.s,curV,baseTgt,brk,ud,wx,wz,fx:f0.x,fz:f0.z,curOff});
  }
  active.sort((a,b)=>a.id-b.id);
  const fSnap=[];
  for(const f of ferryFleet||ctx.ferryFleet||[]){
   if(!ferryPresent(f))continue;
   const fp=f.g?.position,fy=f.g?.rotation?.y;
   if(!fp||!Number.isFinite(fp.x)||!Number.isFinite(fp.z)||!Number.isFinite(fy)){
    for(const item of active)decisions.set(item.u,{cap:0,reason:"INVALID_FERRY_POSE"});
    return{decisions,deadlock:null};
   }
   fSnap.push({boat:f,vesselClass:"ferry",x:fp.x,z:fp.z,fx:Math.sin(fy),fz:Math.cos(fy)});
  }
  /* ล้างผู้รอที่ไม่ active หรือพ้นโซนไปแล้วออกจากทุกโซนก่อนตัดสินรอบใหม่ */
  const exIvs=ctx._navCorridorMeta.exclusiveIntervals||[];
  const activeById=new Map(active.map(a=>[a.id,a]));
  for(const iv of exIvs){
   const z=_getZone(iv.id);
   for(const[wid,w]of Array.from(z.waiters.entries())){
    const item=activeById.get(wid);
    if(!item){_releaseZone(iv.id,wid);continue}
    const r=item.dir>0?iv.lane0:iv.lane1,exitS=item.dir>0?r[1]:r[0];
    const dExt=(exitS-item.s)*item.dir;
    if(dExt<-(envC.stern+gapCC+_tr.narrowReleasePad)){
     _releaseZone(iv.id,wid);
    }
   }
  }
  /* รักษาความสอดคล้องกับ _narrowLock หากเจ้าของพ้นช่วงแล้ว */
  if(_narrowLock){
   const own=_narrowLock.owner;
   if(!own||!own.active||(own.s-_narrowLock.exitS)*own.dir>envC.stern+gapCC+_tr.narrowReleasePad)_narrowLock=null;
  }

  /* เก็บคู่ที่ยังมีเหตุให้รอเท่านั้น ป้องกันรหัสเรือเดิมติดไปเที่ยวถัดไป */
  const pairs=new Set();
  runPlan=runPlan||active.some(v=>v.curV<=NAV_POLICY.cargoMotion.stopThreshold);
  const waitGraph=new Map();
  const addWait=(vid,blockerId,zoneId,reason)=>{
   if(vid==null||blockerId==null||vid===blockerId)return;
   let list=waitGraph.get(vid);if(!list){list=[];waitGraph.set(vid,list)}
   list.push({blockerId,zoneId,reason});
  };
  const pTmp0=new ctx.THREE.Vector3,pTmp1=new ctx.THREE.Vector3,pTmp2=new ctx.THREE.Vector3,pTmp3=new ctx.THREE.Vector3;

  /* ขั้นที่ 1: ลงทะเบียนคำขอเฉพาะเรือที่มีความขัดแย้งจริงในแต่ละช่วง exclusiveInterval (เรือไม่ขัดแย้งไม่ต้องเข้าคิว) */
  for(const iv of exIvs){
   const contenders=[];
   for(const item of active){
    const r=item.dir>0?iv.lane0:iv.lane1;
    const entry=item.dir>0?r[0]:r[1],exit=item.dir>0?r[1]:r[0];
    const dEnt=(entry-item.s)*item.dir,dExt=(exit-item.s)*item.dir;
    if(dExt<-(envC.stern+gapCC+_tr.narrowReleasePad))continue;
    const needApproach=Math.max(_tr.narrowApproachDist,item.brk.totalDist+envC.bow+gapCC+_tr.narrowStopDist);
    if(dEnt<needApproach){
     const inside=dEnt<=envC.bow+gapCC&&dExt>=-(envC.stern+gapCC);
     contenders.push({item,entry,exit,dEnt,dExt,inside});
    }
   }
   const hasOpp=contenders.some(c=>c.item.dir>0)&&contenders.some(c=>c.item.dir<0);
   const z=_getZone(iv.id);
   for(const id of z.waiters.keys()){
    if(!contenders.some(c=>c.item.id===id)&&!(z.committed&&z.owner?.vesselId===id))_releaseZone(iv.id,id);
   }
   if(!hasOpp&&!z.committed){
    for(const id of z.waiters.keys())_releaseZone(iv.id,id);
    continue;
   }
   for(const ct of contenders){
    const item=ct.item;
    /* ตรวจ exitAvailable จากหลักฐานจริง: หลังพ้นช่วงแคบไม่มีเรือทิศเดียวกันจอดขวางระยะต่ำกว่า followingStop */
    const exitClear=!active.some(o=>o.id!==item.id&&o.dir===item.dir&&(o.s-ct.exit)*item.dir>0&&(o.s-ct.exit)*item.dir<(envC.bow+envC.stern+gapCC+_tr.followingStop));
    const eligible=isCargoCorridorReady(ctx)&&!_mappingInvalid;
    _requestZone(iv.id,{vesselId:item.id,vessel:item.u,vesselClass:"cargo",certifiedOffset:item.curOff,eligible,exitAvailable:exitClear,clock:ctx.clock||0});
    if(ct.inside&&z.owner?.vesselId===item.id)_commitZone(iv.id,item.id);
   }
   _evaluateZone(iv.id);
   for(const ct of contenders){
    if(ct.inside&&z.owner?.vesselId===ct.item.id)_commitZone(iv.id,ct.item.id);
   }
  }

  /* ขั้นที่ 2: ประเมินความเร็ว แผนหลบ และความสัมพันธ์การรอของเรือแต่ละลำจาก Snapshot เดียวกัน */
  for(const item of active){
   const o=item.u,baseTgt=item.baseTgt;
   let cap=baseTgt,blockedBy=null,blockZone=null,avAction=null;
   /* 2.1 ระยะตามหลังเรือทิศเดียวกัน: ใช้ค่า nominal 56/12 และขยายอัตโนมัติหากระยะเบรกจริงต้องการชะลอเร็วกว่า */
   const minDynStop=Math.max(_tr.followingStop,envC.bow+envC.stern+gapCC+item.brk.reactDist);
   const effSlowStart=Math.max(_tr.followingSlowStart,minDynStop+item.brk.brakeDist+_tr.followingSpan*.5);
   const effSpan=Math.max(1,effSlowStart-minDynStop);
   for(const other of active){
    if(other.id===item.id||other.dir!==item.dir)continue;
    const gap=(other.s-item.s)*item.dir;
    if(gap>0&&gap<effSlowStart){
     const avail=gap-minDynStop;
     const ratio=Math.min(1,Math.max(0,avail/effSpan));
     const vBrake=avail>0?avail/Math.max(.5,item.brk.tau+dtReact):0;
     const fCap=gap<=minDynStop?0:Math.max(0,Math.min(Math.max(other.curV,baseTgt)*ratio,other.curV+vBrake));
     if(fCap<cap){cap=fCap;blockedBy=other.id;blockZone="following"}
     if(fCap<=.05||gap<=minDynStop+4)addWait(item.id,other.id,"following","FOLLOWING_HEADWAY");
    }
   }
   /* 2.2 ยอมให้เรือข้ามฟากที่ได้รับสิทธิ์จองพ้นทางก่อน */
   const yCap=_cargoYieldCap(o,cap,dtReact);
   if(yCap<cap){cap=yCap;blockZone="ferry_reservation"}
   /* ตัวเรือจริงยังเป็นสิ่งกีดขวางหลังคืนสิทธิ์ ตรวจเฉพาะระยะเบรกและก้าวถัดไป */
   const reach=item.brk.totalDist+_tr.ferryYieldStop;
   const near=fSnap.filter(f=>Math.hypot(f.x-item.wx,f.z-item.wz)<=reach+envC.bow+envF.stern+gapCF+maxOff);
   if(near.length){
    const probe={};
    for(let d=0;;d=Math.min(reach,d+NAV_POLICY.sweptStepUnits)){
     _laneFrame(o.path,item.s+d*item.dir,item.dir,pTmp0,pTmp1);
     probe.x=pTmp0.x-pTmp1.z*item.curOff;probe.z=pTmp0.z+pTmp1.x*item.curOff;probe.fx=pTmp1.x;probe.fz=pTmp1.z;
     const hit=near.find(f=>ferryHit(probe,f));
     if(hit){cap=0;blockedBy=hit.boat._navId;blockZone="ferry_hull";break}
     if(d>=reach)break;
    }
   }
   /* 2.3 สิทธิ์ช่วงแคบแต่ละช่วงแยกอิสระตาม zoneId (ห้ามให้ช่วงอื่นที่ไม่เกี่ยวข้องหยุดเรือทั้งลำน้ำ) */
   for(const iv of exIvs){
    const r=item.dir>0?iv.lane0:iv.lane1;
    const entry=item.dir>0?r[0]:r[1],exit=item.dir>0?r[1]:r[0];
    const dEnt=(entry-item.s)*item.dir,dExt=(exit-item.s)*item.dir;
    if(dExt<-(envC.stern+gapCC+_tr.narrowReleasePad))continue;
    const z=_getZone(iv.id);
    if(z.owner&&z.owner.vesselId!==item.id){
     const stopD=Math.max(_tr.narrowStopDist,item.brk.reactDist+_tr.narrowStopDist);
     const apprD=Math.max(_tr.narrowApproachDist,item.brk.totalDist+stopD);
     if(dEnt<apprD){
      const zCap=dEnt<=stopD?0:baseTgt*Math.max(0,(dEnt-stopD)/Math.max(1,apprD-stopD));
      if(zCap<cap){cap=zCap;blockedBy=z.owner.vesselId;blockZone=iv.id}
      addWait(item.id,z.owner.vesselId,iv.id,"EXCLUSIVE_INTERVAL");
     }
    }
   }
   /* 2.4 การประเมินเรือสวนทาง (CPA + ลำดับทางเลือก: เส้นทางเดิม -> เบี่ยงขวาที่รับรอง <=2 -> รอในโซนที่จัดสรรโดย Core) */
   const av=o.av||(o.av={state:"CRUISE",curOff:0,startOff:0,tgtOff:0,dist:0,lock:null,wait:0});
   if(runPlan){
    let risk=!1,threat=null,minSep=1e9,cpaT=0;
    const vAx=item.fx*item.curV,vAz=item.fz*item.curV;
    for(const other of active){
     if(other.id===item.id||other.dir===item.dir)continue;
     const rx=other.wx-item.wx,rz=other.wz-item.wz,vx=other.fx*other.curV-vAx,vz=other.fz*other.curV-vAz,vv=vx*vx+vz*vz;
     if(vv<1e-4)continue;
     const tcpa=Math.max(0,Math.min(NAV_POLICY.cargoMotion.cpaHorizon,-(rx*vx+rz*vz)/vv));
     const dcpa=Math.hypot(rx+vx*tcpa,rz+vz*tcpa),along=rx*item.fx+rz*item.fz;
     const reqLat=2*envC.hw+gapCC;
     if(along>_tr.cpaAlongMin&&along<_tr.cpaAlongMax&&tcpa>0&&dcpa<reqLat+_tr.cpaLatPad&&dcpa<minSep){
      minSep=dcpa;risk=!0;threat=other;cpaT=tcpa;
     }
    }
    if(risk&&threat){
     if("CRUISE"===av.state||"RECOVER"===av.state||"APPROACH"===av.state){
      let bestOff=0;
      if(isCargoCorridorReady(ctx)){
       const dynBlks=[...fSnap];
       for(const oth of active)if(oth.id!==item.id)dynBlks.push({vesselClass:"cargo",x:oth.wx,z:oth.wz,fx:oth.fx,fz:oth.fz});
       for(const cand of NAV_POLICY.corridor.offsetCandidates){
        if(cand>maxOff+1e-6||cand<av.curOff-.05)continue;
        if(!isCargoTransitionSafe(ctx,_laneFrame,o.path,item.s,item.dir,av.curOff,cand,NAV_POLICY.cargoMotion.shiftDist,_tr.shiftHoldSpan,dynBlks))continue;
        _laneFrame(o.path,item.s+item.curV*cpaT*item.dir,item.dir,pTmp2,pTmp3);
        const pxA=pTmp2.x-pTmp3.z*cand,pzA=pTmp2.z+pTmp3.x*cand;
        _predict(threat.u,cpaT,pTmp0,pTmp1);
        if(!obbOverlap(pxA,pzA,pTmp3.x,pTmp3.z,envC.bow,envC.stern,envC.hw,pTmp0.x,pTmp0.z,pTmp1.x,pTmp1.z,envC.bow,envC.stern,envC.hw,gapCC)){bestOff=cand;break}
       }
      }
      if(bestOff>0){
       avAction={type:"SHIFT",tgtOff:bestOff,lock:threat.u};
      }else{
       /* ใช้โซนจราจรส่วนกลางของ Core แทนการตัดสินด้วย _navId ในออฟเจ็กต์ */
       const pairZone=`opp_${Math.min(item.id,threat.id)}_${Math.max(item.id,threat.id)}`;
       pairs.add(pairZone);
       _requestZone(pairZone,{vesselId:item.id,vessel:o,vesselClass:"cargo",certifiedOffset:item.curOff,eligible:!0,exitAvailable:!0,clock:ctx.clock||0});
       _requestZone(pairZone,{vesselId:threat.id,vessel:threat.u,vesselClass:"cargo",certifiedOffset:threat.curOff,eligible:!0,exitAvailable:!0,clock:ctx.clock||0});
       const ev=_evaluateZone(pairZone);
       const sMeet=item.s+item.curV*cpaT*item.dir;
       avAction={type:"APPROACH",lock:threat.u,zoneId:pairZone};
       if(ev.granted!==item.id){
        const waitBase=Math.max(_tr.opposingWait,item.brk.totalDist+envC.bow+gapCC);
        const holdGap=(sMeet-item.s)*item.dir-waitBase;
        const oppCap=holdGap<=2?0:baseTgt*Math.min(_tr.approachCapRatio,holdGap/Math.max(1,waitBase));
        if(oppCap<cap){cap=oppCap;blockedBy=ev.granted;blockZone=pairZone}
        if(ev.granted!=null)addWait(item.id,ev.granted,pairZone,"OPPOSING_MEET");
       }else{
        cap=Math.min(cap,baseTgt*_tr.approachCapRatio);
       }
      }
     }
    }else if("SHIFT"===av.state||"PASSING"===av.state){
     let cleared=!0;
     if(av.lock&&av.lock.active){
      const lk=activeById.get(av.lock._navId);
      if(lk){
       const along=(lk.wx-item.wx)*item.fx+(lk.wz-item.wz)*item.fz;
       if(along>_tr.passClearAlong)cleared=!1;
      }
     }
     if(cleared&&isCargoTransitionSafe(ctx,_laneFrame,o.path,item.s,item.dir,av.curOff,0,NAV_POLICY.cargoMotion.shiftDist,_tr.recoverHoldSpan,fSnap)){
      avAction={type:"RECOVER"};
     }
    }else if("APPROACH"===av.state){
     if(av.zoneId)_releaseZone(av.zoneId,item.id);
     avAction={type:"CRUISE"};
    }
   }else if("APPROACH"===av.state){
    const z=av.zoneId?_zones.get(av.zoneId):null;
    if(z?.owner&&z.owner.vesselId!==item.id)cap=Math.min(cap,baseTgt*_tr.yieldCapRatio);
    else cap=Math.min(cap,baseTgt*_tr.approachCapRatio);
   }
   decisions.set(o,{cap:Math.max(0,cap),avAction,blockedBy,zoneId:blockZone,reason:blockZone?"YIELD":"CLEAR"});
  }
  if(runPlan)for(const[id,z]of _zones){
   if(typeof id!=="string"||!id.startsWith("opp_")||pairs.has(id)||z.committed)continue;
   for(const wid of z.waiters.keys())_releaseZone(id,wid);
   _zones.delete(id);
  }
  const deadlock=_detectAndResolveCycles(waitGraph);
  return{decisions,deadlock};
 };

 return{
  stepClear:(x,z,fx,fz)=>{
   for(const f of ctx.ferryFleet||[]){
    if(!ferryPresent(f))continue;
    const p=f.g?.position,yaw=f.g?.rotation?.y;
    if(ferryHit({x,z,fx,fz},{x:p?.x,z:p?.z,fx:Math.sin(yaw),fz:Math.cos(yaw)}))return!1;
   }
   return!0;
  },
  reservations:_resMap,
  zones:_zones,
  predictCargo:_predict,
  projectS:_projS,
  laneFrame:_laneFrame,
  policy:NAV_POLICY,
  obbOverlap,
  computePairGap,
  getVesselEnvelope,
  computeBrakingEnvelope,
  isTransitionSafe:(path,sStart,dir,fromOff,toOff,shiftSpan,holdSpan,dynBlockers)=>isCargoTransitionSafe(ctx,_laneFrame,path,sStart,dir,fromOff,toOff,shiftSpan,holdSpan,dynBlockers),
  canSpawnCargoAt:_canSpawnCargoAt,
  isFerryPathClear:_isFerryPathClear,
  planCargoTraffic:_planCargoTraffic,
  detectAndResolveCycles:_detectAndResolveCycles,
  getDeadlockAudit:()=>_lastDeadlockAudit,
  depthAt:(x,z)=>sampleDepthWorld(ctx,x,z),
  hullSafe:(cx,cz,fx,fz,cls="cargo",m)=>hullSafe(ctx,cx,cz,fx,fz,cls,m),
  sweptHullSafe:(x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls="cargo",m)=>sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls,m),
  isFerryPhysicallyClear:_isFerryPhysicallyClear,
  isMappingInvalid:()=>_mappingInvalid,
  getNarrowLock:()=>_narrowLock,
  setNarrowLock:v=>{
   if(v&&v.owner&&!v.exitWorldPos&&Number.isFinite(v.exitS)&&ctx.cargoLanes?.length&&"function"==typeof deps.laneFrame){
    const li=v.owner.dir>0?0:1,pW=new ctx.THREE.Vector3,fW=new ctx.THREE.Vector3;
    _laneFrame(ctx.cargoLanes[li],v.exitS,v.owner.dir,pW,fW);
    v.exitWorldPos={x:pW.x,z:pW.z};
   }
   _narrowLock=v;
  },
  requestZone:_requestZone,
  evaluateZone:_evaluateZone,
  commitZone:_commitZone,
  releaseZone:_releaseZone,
  getZoneState:zoneId=>{
   const z=_getZone(zoneId);
   return{id:z.id,ownerId:z.owner?.vesselId??null,committed:z.committed,waiterCount:z.waiters.size,activeBatchWave:z.activeBatchWave};
  },
  nextId:()=>_navSeq++,
  ensureVesselId:_ensureVesselId,
  clearAll:()=>{
   for(const[id,res]of _resMap){
    if(_isFerryPhysicallyClear(res.ferry))_resMap.delete(id);
    else res.pendingRelease=!0;
   }
   if(_narrowLock&&(!_narrowLock.owner||!_narrowLock.owner.active))_narrowLock=null;
  },
  markMappingInvalid:()=>{_mappingInvalid=!0},
  reconcile:_reconcile,
  reserve:(ferry,pts,duration,delay=0)=>{
   _ensureVesselId(ferry);
   const old=_resMap.get(ferry._navId);
   const prev=old?.finished&&!old.unresolved?null:old;
   if(_mappingInvalid||!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified){
    if(prev&&!_isFerryPhysicallyClear(ferry)){prev.pendingRelease=!0;return prev}
    return null;
   }
   const ptsCopy=pts?Float64Array.from(pts):null;
   const worldGeoms=prev?.worldGeoms&&!_isFerryPhysicallyClear(ferry)?prev.worldGeoms.slice():[];
   if(ptsCopy&&ptsCopy.length>=2)worldGeoms.push(ptsCopy);
   const proj=_projectWorldGeoms(worldGeoms,ferry);
   if(!proj.touched){
    if(prev&&!_isFerryPhysicallyClear(ferry)){prev.pendingRelease=!0;return prev}
    _resMap.delete(ferry._navId);
    return null;
   }
   const now=ctx.clock||0;
   const sRange=proj.sRange;
   if(prev&&!_isFerryPhysicallyClear(ferry)){
    for(let li=0;li<2;li++){
     if(prev.sRange?.[li]&&sRange[li])sRange[li]=[Math.min(prev.sRange[li][0],sRange[li][0]),Math.max(prev.sRange[li][1],sRange[li][1])];
     else if(prev.sRange?.[li]&&!sRange[li])sRange[li]=prev.sRange[li];
    }
   }
   const obj={ferry,id:ferry._navId,worldGeoms,pts:ptsCopy,tStart:now+delay,tEnd:now+delay+duration+_tr.reservationTailPad,sRange,boundedRange:proj.boundedRange,pendingRelease:!1,unresolved:!!proj.projFail};
   _resMap.set(ferry._navId,obj);
   return obj;
  },
  release:ferry=>{
   if(!ferry||!ferry._navId)return;
   const res=_resMap.get(ferry._navId);
   if(!res)return;
   res.finished=!0;
   if(_isFerryPhysicallyClear(ferry))_resMap.delete(ferry._navId);
   else res.pendingRelease=!0;
  },
  cargoYieldCap:_cargoYieldCap
 };
}

/* ============================================================================
 * ศูนย์กลางข้อมูลน้ำ ร่องน้ำ และมาสก์ผิวน้ำ (Central Water Map Ownership)
 * รวมการวัดพื้นที่น้ำแบบสถิตทั้งหมดไว้ใน Core ภายใต้ Cache Lifecycle เดียวกัน
 * ============================================================================ */

function _terrainWaterKey(ctx){
 const s=ctx?.state;
 if(!s)return null;
 return[s.townHm?.data,s.wideHm?.data,s.waterLevelPct,s.bankBuffer,s.wideSizeKm,s.wideShiftX,s.wideShiftZ,s.offsetX,s.offsetZ,s.heightScale];
}

function _bumpStat(ctx,field){
 if(!ctx)return;
 if(!ctx._navBuildStats)ctx._navBuildStats={builds:0,cacheHits:0,lastBuildMs:0};
 ctx._navBuildStats[field]=(ctx._navBuildStats[field]||0)+1;
}

/* 1. วัดแนวตลิ่งปลอดภัยสำหรับตั้งท่าเรือโดยสาร (ย้ายจาก objects/เรือและท่าเรือ.js โดยคงพารามิเตอร์เดิมทั้งหมด) */
export function samplePortBankSpan(ctx,z,side){
 if(!ctx||!ctx.state||"function"!=typeof ctx.sampleRepairedTerrain||!ctx.mekongFlowLUT?.segs?.length||!Number.isFinite(z))return null;
 const cfg=NAV_POLICY.portWaterGrid;
 const segs=ctx.mekongFlowLUT.segs;
 const lim=ctx.state.waterLevelPct/100-cfg.bankDepthMargin;
 const r=cfg.bankProbeRadius;
 const wet=(x,zz)=>{
  const pts=[[0,0],[r,0],[-r,0],[0,r],[0,-r]];
  for(const[dx,dz]of pts){
   if(ctx.sampleRepairedTerrain(x+dx,zz+dz)>=lim)return!1;
  }
  return!0;
 };
 let bestSeg=segs[0],bestD=1/0;
 for(const sg of segs){
  const u=Math.max(0,Math.min(1,(z-sg.az)/(sg.dz||1e-5)));
  const d=Math.abs(sg.az+u*sg.dz-z);
  if(d<bestD){bestD=d;bestSeg=sg}
 }
 const u0=Math.max(0,Math.min(1,(z-bestSeg.az)/(bestSeg.dz||1e-5)));
 const centerX=bestSeg.ax+u0*bestSeg.dx;
 let chosen=null;
 for(let x=centerX-cfg.bankScanLeft;x<centerX+cfg.bankScanRight;){
  if(!wet(x,z)){x+=cfg.bankScanStep;continue}
  const start=x;
  for(;x<centerX+cfg.bankScanRight&&wet(x,z);)x+=cfg.bankScanStep;
  if(x-start>=cfg.minBankSpanWidth&&(!chosen||x-start>chosen.width)){
   chosen={x:side<0?start:x-cfg.bankScanStep,z,width:x-start};
  }
 }
 return chosen;
}

/* 2. สร้างกริดน้ำ 330x425 (140,250 ช่อง) และเส้นทางร่องน้ำหลัก cargoPath ส่วนกลาง (ย้ายจาก objects/เรือและท่าเรือ.js) */
export function buildCentralCargoPath(ctx,ports){
 if(!ctx||!ctx.state||"function"!=typeof ctx.sampleRepairedTerrain||!ctx.THREE)return{certified:!1,cargoPath:null,cargoStart:.5};
 const cfg=NAV_POLICY.portWaterGrid;
 const baseKey=_terrainWaterKey(ctx);
 const portSig=(ports||[]).map(p=>(p?.spots||[]).map(sp=>`${sp.x.toFixed(2)},${sp.z.toFixed(2)}`).join(";")).join("|");
 const fullKey=baseKey?[...baseKey,portSig]:null;
 if(ctx._navWaterGrid?.certified&&_sameKey(ctx._navWaterGrid.key,fullKey)){
  _bumpStat(ctx,"waterGridHits");
  return ctx._navWaterGrid;
 }
 _bumpStat(ctx,"waterGridBuilds");
 const u=cfg.width,h=cfg.height,g=u*h;
 const ox=cfg.originX,oz=cfg.originZ;
 const d=new Float32Array(g),prev=new Int32Array(g),dist=new Float64Array(g).fill(1/0);
 const toVec=idx=>new ctx.THREE.Vector3(idx%u+ox,0,Math.floor(idx/u)+oz);
 const lim=ctx.state.waterLevelPct/100-cfg.gridDepthMargin;
 const pList=ports||[];
 for(let i=u;i<g-u;i++){
  const col=i%u,x=col+ox,z=Math.floor(i/u)+oz;
  if(col===0||col===u-1||(z<0&&x>115)||(x<0&&z>-105)||ctx.sampleRepairedTerrain(x,z)>=lim)continue;
  if(pList.some(pt=>pt.spots?.some(sp=>Math.abs(z-sp.z)<cfg.spotExclZ&&Math.abs(x-sp.x)<cfg.spotExclX)))continue;
  d[i]=cfg.maxDistCap;
 }
 for(const step of[1,-1]){
  for(let i=step>0?u:g-u-1;i>=u&&i<g-u;i+=step){
   if(d[i])d[i]=Math.min(d[i],d[i-step]+1,d[i-step*u]+1,d[i-step*u-step]+1.414,d[i-step*u+step]+1.414);
  }
 }
 let startIdx=0;
 for(let i=cfg.startRow*u;i<(cfg.startRow+1)*u;i++){
  if(d[i]>d[startIdx])startIdx=i;
 }
 if(!startIdx){
  ctx._navWaterGrid={certified:!1,key:fullKey,cargoPath:null,cargoStart:.5,reason:"NO_START_WATER_CELL",bounds:[ox,ox+u-1,oz,oz+h-1],width:u,height:h};
  return ctx._navWaterGrid;
 }
 const heap=[],push=(idx,cost)=>{
  let k=heap.length;
  for(;k;){const p=k-1>>1;if(heap[p][0]<=cost)break;heap[k]=heap[p];k=p}
  heap[k]=[cost,idx];
 };
 const dirs=[1,-1,u,-u,u-1,u+1,-u-1,1-u];
 dist[startIdx]=0;push(startIdx,0);
 let cargoPath=null,cargoStart=.5;
 while(heap.length){
  const[cost,cur]=heap[0],last=heap.pop();
  if(heap.length){
   let k=0;
   for(;2*k+1<heap.length;){
    let c=2*k+1;
    if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;
    if(heap[c][0]>=last[0])break;
    heap[k]=heap[c];k=c;
   }
   heap[k]=last;
  }
  if(cost!==dist[cur])continue;
  if(cur%u===cfg.targetCol){
   const raw=[];
   for(let i=cur;i;i=prev[i])raw.push(toVec(i));
   const smooth=raw.filter((_,idx)=>idx%3===0||idx===raw.length-1).map((pt,idx)=>{
    const ri=Math.min(3*idx,raw.length-1);
    return raw[Math.max(0,ri-2)].clone().add(pt).add(raw[Math.min(raw.length-1,ri+2)]).multiplyScalar(1/3);
   });
   cargoPath=new ctx.THREE.CatmullRomCurve3(smooth);
   cargoPath.arcLengthDivisions=cfg.arcLengthDivisions;
   let bestZ=1/0;
   for(let i=0;i<=500;i++){
    const pt=cargoPath.getPointAt(i/500);
    const dz=Math.abs(pt.z-cfg.startRefZ);
    if(dz<bestZ){bestZ=dz;cargoStart=i/500}
   }
   break;
  }
  for(let o=0;o<8;o++){
   const nb=cur+dirs[o],r=d[nb];
   if(r<cfg.minPassDist)continue;
   const nc=cost+(o<4?1:1.414)*(1+30/(r*r));
   if(nc<dist[nb]){dist[nb]=nc;prev[nb]=cur;push(nb,nc)}
  }
 }
 ctx._navWaterGrid={
  certified:!!cargoPath,
  key:fullKey,
  cargoPath,
  cargoStart,
  width:u,
  height:h,
  cellCount:g,
  bounds:[ox,ox+u-1,oz,oz+h-1],
  reason:cargoPath?null:"NO_CARGO_PATH_FOUND"
 };
 return ctx._navWaterGrid;
}

/* 3. วัดร่องน้ำหลบหลีกเรือบรรทุกสินค้า 176 ช่วง (177 จุดต่อเลน x 2 เลน) ส่วนกลาง (ย้ายจาก objects/เรือบรรทุกสินค้า.js) */
export function ensureCargoCorridor(ctx,laneFrame){
 if(!ctx||!ctx.cargoLanes||ctx.cargoLanes.length<2||!ctx._navCorridorMeta?.certified||!isNavCacheValid(ctx)||"function"!=typeof laneFrame){
  if(ctx)ctx._navCorridorData=null;
  return!1;
 }
 const key=ctx._navCacheKey,lane0=ctx.cargoLanes[0];
 if(ctx._navCorridorData?.ready&&_sameKey(ctx._navCorridorData.key,key)&&ctx._navCorridorData.laneRef===lane0){
  _bumpStat(ctx,"corridorHits");
  return!0;
 }
 _bumpStat(ctx,"corridorBuilds");
 const N=NAV_POLICY.corridor.subdivisions;
 const cands=NAV_POLICY.corridor.offsetCandidates;
 const maxR=[new Float32Array(N+1),new Float32Array(N+1)];
 const baseOk=[new Uint8Array(N+1),new Uint8Array(N+1)];
 const rl=ctx.runLength;
 const p0=new ctx.THREE.Vector3,f0=new ctx.THREE.Vector3;
 for(let li=0;li<2;li++){
  const path=ctx.cargoLanes[li],dir=0===li?1:-1,arr=maxR[li],bOk=baseOk[li];
  for(let k=0;k<=N;k++){
   const sVal=-rl+2*rl*(k/N);
   laneFrame(path,sVal,dir,p0,f0);
   const rx=-f0.z,rz=f0.x;
   let best=-1;
   const ok0=hullSafe(ctx,p0.x,p0.z,f0.x,f0.z,"cargo",NAV_POLICY.bankMargin);
   bOk[k]=ok0?1:0;
   if(ok0){
    best=0;
    for(const cand of cands){
     if(hullSafe(ctx,p0.x+rx*cand,p0.z+rz*cand,f0.x,f0.z,"cargo",NAV_POLICY.bankMargin))best=cand;
     else break;
    }
   }
   arr[k]=best;
  }
 }
 ctx._navCorridorData={ready:!0,n:N,maxR,baseOk,key,laneRef:lane0};
 return!0;
}

export function isCargoCorridorReady(ctx){
 return!!(ctx?._navCorridorData?.ready&&isNavCacheValid(ctx)&&ctx._navCorridorMeta?.certified&&ctx._navCorridorData.laneRef===ctx.cargoLanes?.[0]);
}

export function getCargoCorridorData(ctx){
 return isCargoCorridorReady(ctx)?ctx._navCorridorData:null;
}

export function isCargoCorridorBroadSafe(ctx,dir,sStart,sEnd,reqOff){
 const cd=getCargoCorridorData(ctx);
 if(!cd||!Number.isFinite(sStart)||!Number.isFinite(sEnd)||!Number.isFinite(reqOff))return!1;
 const li=dir>0?0:1,arr=cd.maxR[li],bOk=cd.baseOk[li],N=cd.n,rl=ctx.runLength;
 const k0=Math.max(0,Math.min(N,Math.floor((Math.min(sStart,sEnd)+rl)/(2*rl)*N)));
 const k1=Math.max(0,Math.min(N,Math.ceil((Math.max(sStart,sEnd)+rl)/(2*rl)*N)));
 for(let k=k0;k<=k1;k++)if(!bOk[k]||arr[k]<reqOff)return!1;
 return!0;
}

/* 4. สร้างมาสก์พื้นที่น้ำ 256x256 สำหรับแสดงผลแสงสะท้อนผิวน้ำ (รวมการวัดไว้ที่ Core คง GPU Texture ไว้ในออฟเจ็กต์) */
export function ensureWaterWetMask(ctx){
 if(!ctx||!ctx.state||"function"!=typeof ctx.sampleRepairedTerrain)return{ready:!1,data:null,size:NAV_POLICY.wetMask.size,bounds:NAV_POLICY.wetMask.bounds,generation:0};
 const key=_terrainWaterKey(ctx);
 if(ctx._navWetMask?.ready&&_sameKey(ctx._navWetMask.key,key)){
  _bumpStat(ctx,"wetMaskHits");
  return ctx._navWetMask;
 }
 _bumpStat(ctx,"wetMaskBuilds");
 const cfg=NAV_POLICY.wetMask,N=cfg.size,[x0,x1,z0,z1]=cfg.bounds;
 const buf=ctx._navWetMask?.data&&ctx._navWetMask.data.length===N*N*4?ctx._navWetMask.data:new Uint8Array(N*N*4);
 const wn=ctx.state.waterLevelPct/100,dx=(x1-x0)/(N-1),dz=(z1-z0)/(N-1);
 for(let iz=0;iz<N;iz++){
  const wz=z0+iz*dz;
  for(let ix=0;ix<N;ix++){
   const wx=x0+ix*dx,d=wn-ctx.sampleRepairedTerrain(wx,wz);
   const w=Math.max(0,Math.min(1,(d-cfg.depthOffset)/cfg.depthSpan));
   const v=Math.round(w*w*(3-2*w)*255),idx=(iz*N+ix)*4;
   buf[idx]=buf[idx+1]=buf[idx+2]=v;buf[idx+3]=255;
  }
 }
 const gen=(ctx._navWetMaskGen||0)+1;
 ctx._navWetMaskGen=gen;
 ctx._navWetMask={ready:!0,key,data:buf,size:N,bounds:cfg.bounds,generation:gen};
 return ctx._navWetMask;
}

/* 5. คืนค่าตารางจุดตัวอย่าง 701 จุดต่อเลนที่ Core รับรองแล้ว (เรือข้ามฟากใช้ตรงนี้แทน getSpacedPoints(700) ซ้ำ) */
export function getCertifiedCargoLaneSamples(ctx){
 if(!ctx||!ctx.cargoLanes||ctx.cargoLanes.length<2||!ctx._navCorridorMeta?.certified||!isNavCacheValid(ctx))return[];
 const reqN=NAV_POLICY.laneSamples.subdivisions;
 const out=[];
 for(let i=0;i<2;i++){
  const s=ctx.cargoLanes[i]?.samples;
  if(!s||s.n!==reqN||!Array.isArray(s.pts)||s.pts.length!==reqN+1)return[];
  out.push(_F({n:s.n,pts:_F(s.pts.slice())}));
 }
 return _F(out);
}