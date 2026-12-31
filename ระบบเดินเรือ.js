/* ระบบเดินเรือส่วนกลาง — เจ้าของเกณฑ์ความลึกจริง (World-Y), กรอบตัวเรือ, ร่องน้ำสวนทาง, จุดรอเรือข้ามฟาก, สิทธิ์ผ่านทาง และการเร่งสถานะเชิงวิเคราะห์ภายใต้ข้อจำกัดความปลอดภัย */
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
 if(!(Number.isFinite(hw)&&Number.isFinite(bow)&&Number.isFinite(stern)&&hw>0&&bow>0&&stern>0))return!1;
 _vesselRegistry.set(name,_F({hw,bow,stern,depthCenterMinWorld:spec.depthCenterMinWorld??NAV_POLICY.depthCenterMinWorld,depthHullMinWorld:spec.depthHullMinWorld??NAV_POLICY.depthHullMinWorld,bankMargin:spec.bankMargin??NAV_POLICY.bankMargin}));
 return!0;
}

export function getVesselEnvelope(name){
 return _vesselRegistry.get(name)||NAV_POLICY.envelopes.cargo;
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
export function sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,vesselClass="cargo",margin){
 if(!ctx||!Number.isFinite(x0)||!Number.isFinite(z0)||!Number.isFinite(fx0)||!Number.isFinite(fz0)||!Number.isFinite(x1)||!Number.isFinite(z1)||!Number.isFinite(fx1)||!Number.isFinite(fz1))return!1;
 const l0=Math.hypot(fx0,fz0),l1=Math.hypot(fx1,fz1);
 if(!(Number.isFinite(l0)&&l0>1e-9&&Number.isFinite(l1)&&l1>1e-9))return!1;
 const ux0=fx0/l0,uz0=fz0/l0,ux1=fx1/l1,uz1=fz1/l1;
 const env=getVesselEnvelope(vesselClass);
 const m=margin??env.bankMargin??NAV_POLICY.bankMargin;
 if(!(Number.isFinite(m)&&m>=0&&Number.isFinite(env.hw)&&env.hw>0&&Number.isFinite(env.bow)&&env.bow>0&&Number.isFinite(env.stern)&&env.stern>0))return!1;
 if(!hullSafe(ctx,x0,z0,ux0,uz0,vesselClass,m))return!1;
 if(!hullSafe(ctx,x1,z1,ux1,uz1,vesselClass,m))return!1;
 const transDist=Math.hypot(x1-x0,z1-z0);
 const a0=Math.atan2(ux0,uz0);
 let dAng=Math.atan2(ux1,uz1)-a0;
 while(dAng>Math.PI)dAng-=2*Math.PI;
 while(dAng<-Math.PI)dAng+=2*Math.PI;
 const rotRadius=Math.hypot(Math.max(env.bow,env.stern)+m,env.hw+m);
 const effDist=transDist+Math.abs(dAng)*rotRadius;
 const steps=Math.max(1,Math.ceil(effDist/NAV_POLICY.sweptStepUnits));
 for(let i=1;i<steps;i++){
  const f=i/steps,mx=x0+(x1-x0)*f,mz=z0+(z1-z0)*f,ang=a0+dAng*f;
  if(!hullSafe(ctx,mx,mz,Math.sin(ang),Math.cos(ang),vesselClass,m))return!1;
 }
 return!0;
}

/* ตรวจการซ้อนทับ OBB-SAT แบบ Fail-Closed (อินพุตไม่สมบูรณ์หรือเวกเตอร์ศูนย์ให้ถือว่าชน/ไม่ปลอดภัยเสมอ) */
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
export function computeDecisionHorizon(speed,tauDec,crossingDur=0,rateHz=1){
 const v=Math.max(0,speed||0),tau=Math.max(0,tauDec||0);
 const brakeSec=tau*2.2+(v>0?(NAV_POLICY.envelopes.cargo.bow+NAV_POLICY.extraClearance)/Math.max(.2,v):0);
 const latencySec=1/Math.max(.5,rateHz||1);
 return Math.max(NAV_POLICY.initialDecisionHorizonSec,brakeSec+latencySec,crossingDur>0?crossingDur+latencySec+3:0);
}

/* เร่งสถานะเฉพาะเรือตามเวลาที่ผ่านไปโดยไม่เล่นซ้ำทุกติ๊กสะสม และไม่แตะ catchUpInterval ของระบบ Core อื่น */
export function catchUpVesselVoyage(dtRaw,maxStep=.25){
 if(!Number.isFinite(dtRaw)||dtRaw<=0)return{dt:0,catchUp:!1,elapsed:0,analyticAdvance:0};
 const cap=Number.isFinite(maxStep)&&maxStep>0?maxStep:.25;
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
export function applyCargoCatchUp(ctx,fleet,analyticDt,laneFrame){
 if(!ctx||!fleet?.length||!Number.isFinite(analyticDt)||analyticDt<=0||!ctx._navCorridorMeta?.certified||"function"!=typeof laneFrame)return 0;
 const dtCap=Math.min(analyticDt,NAV_POLICY.maxCatchUpSec);
 const envC=NAV_POLICY.envelopes.cargo,extra=NAV_POLICY.extraClearance,rl=ctx.runLength;
 if(!(Number.isFinite(rl)&&rl>0))return 0;
 const pA=new ctx.THREE.Vector3,fA=new ctx.THREE.Vector3,pB=new ctx.THREE.Vector3,fB=new ctx.THREE.Vector3;
 /* สร้าง Snapshot ตำแหน่งและช่วงกวาดเชิงอนุรักษ์ของเรือที่ active ทุกลำ (รวมลำที่อยู่นอกกล้อง/ซ่อนอยู่) */
 const snap=[];
 for(const u of fleet){
  if(!u||!u.active||!u.path||!Number.isFinite(u.s))continue;
  const spd=Math.max(0,u.curSpeed??ctx.speed*.675);
  const off=u.av?u.av.curOff:0;
  const s0=u.s,s1=Math.max(-rl,Math.min(rl,s0+u.dir*spd*dtCap));
  const samples=[];
  const dist=Math.abs(s1-s0),nSt=Math.max(1,Math.ceil(dist/2));
  for(let k=0;k<=nSt;k++){
   const sk=s0+(s1-s0)*(k/nSt);
   laneFrame(u.path,sk,u.dir,pB,fB);
   samples.push({s:sk,x:pB.x-fB.z*off,z:pB.z+fB.x*off,fx:fB.x,fz:fB.z});
  }
  snap.push({vessel:u,dir:u.dir,s0,s1,off,spd,samples});
 }
 const accepted=new Map();
 const excl=ctx._navCorridorMeta.exclusiveIntervals||[];
 const nLock=ctx.navTraffic?.getNarrowLock?.();
 const resMap=ctx.navTraffic?.reservations;
 let advanced=0;
 for(const item of snap){
  const o=item.vessel;
  if(item.spd<=1e-4)continue;
  const maxTravel=item.spd*dtCap;
  const stepN=Math.max(1,Math.ceil(maxTravel/NAV_POLICY.sweptStepUnits));
  let safeS=item.s0,usedSteps=0;
  laneFrame(o.path,safeS,o.dir,pA,fA);
  let prevX=pA.x-fA.z*item.off,prevZ=pA.z+fA.x*item.off,prevFx=fA.x,prevFz=fA.z;
  const mySweep=[{s:safeS,x:prevX,z:prevZ,fx:prevFx,fz:prevFz}];
  const li=o.dir>0?0:1;
  for(let k=1;k<=stepN;k++){
   const sCand=Math.max(-rl,Math.min(rl,item.s0+o.dir*(maxTravel*(k/stepN))));
   if(Math.abs(sCand-safeS)<1e-6)break;
   laneFrame(o.path,sCand,o.dir,pA,fA);
   const cx=pA.x-fA.z*item.off,cz=pA.z+fA.x*item.off,fx=fA.x,fz=fA.z;
   /* 1. ตรวจกรอบตัวเรือกวาดผ่านต่อเนื่อง (Translation + Rotation + 15 จุดความลึก) */
   if(!sweptHullSafe(ctx,prevX,prevZ,prevFx,prevFz,cx,cz,fx,fz,"cargo",NAV_POLICY.bankMargin))break;
   /* 2. ตรวจ Exclusive Lock และช่วงช่องแคบที่สวนทางไม่ได้ */
   let blocked=!1;
   if(nLock&&nLock.owner&&nLock.owner!==o){
    const dLock=(nLock.exitS-sCand)*o.dir;
    if(dLock>-envC.bow-extra-4&&dLock<40)blocked=!0;
   }
   if(!blocked&&excl.length){
    for(const iv of excl){
     const r=li===0?iv.lane0:iv.lane1;
     if(sCand>=r[0]&&sCand<=r[1]&&(!nLock||nLock.owner!==o)){blocked=!0;break}
    }
   }
   /* 3. ตรวจพื้นที่จองเรือข้ามฟากที่ยังมีอยู่ */
   if(!blocked&&resMap?.size){
    for(const res of resMap.values()){
     const sr=res.sRange?.[li];
     if(!sr||!(sr.min<=sr.max))continue;
     const entryS=o.dir>0?sr.min:sr.max;
     const dEntry=(entryS-sCand)*o.dir;
     if(dEntry<=envC.bow+extra+4&&(o.dir>0?sCand<=sr.max+envC.stern+extra:sCand>=sr.min-envC.stern-extra)){blocked=!0;break}
    }
   }
   /* 4. ตรวจระยะห่างเรือทิศเดียวกัน + OBB สวนทางกับ Snapshot และ Sweeps ที่ยอมรับแล้ว */
   if(!blocked){
    for(const other of snap){
     if(other.vessel===o)continue;
     const otherList=accepted.get(other.vessel)||other.samples;
     if(other.dir===o.dir){
      const refS=accepted.has(other.vessel)?otherList[otherList.length-1].s:other.s0;
      const gap=(refS-sCand)*o.dir;
      if(gap>-envC.stern-envC.bow-extra&&gap<24){blocked=!0;break}
     }else{
      for(const os of otherList){
       if(Math.hypot(os.x-cx,os.z-cz)>14)continue;
       if(obbOverlap(cx,cz,fx,fz,envC.bow,envC.stern,envC.hw,os.x,os.z,os.fx,os.fz,envC.bow,envC.stern,envC.hw,extra)){blocked=!0;break}
      }
      if(blocked)break;
     }
    }
   }
   if(blocked)break;
   safeS=sCand;prevX=cx;prevZ=cz;prevFx=fx;prevFz=fz;usedSteps=k;
   if(k%4===0||k===stepN)mySweep.push({s:safeS,x:prevX,z:prevZ,fx:prevFx,fz:prevFz});
  }
  accepted.set(o,mySweep);
  if(usedSteps>0&&safeS!==item.s0){
   o.s=safeS;
   o.age=(o.age||0)+dtCap*(usedSteps/stepN);
   /* อัปเดตตำแหน่ง ทิศทาง และจุดปลายการประมาณค่าร่วมกันอย่างสอดคล้องผ่าน placeBoat */
   if("function"==typeof ctx.placeBoat){
    const uNorm=ctx.THREE.MathUtils.clamp((o.s+rl)/(2*rl),0,1);
    ctx.placeBoat(o.g,o.path,uNorm,o.dir);
    if(Math.abs(item.off)>1e-4){
     laneFrame(o.path,o.s,o.dir,pA,fA);
     o.g.position.x+=-fA.z*item.off;o.g.position.z+=fA.x*item.off;
    }
   }
   advanced++;
  }
 }
 return advanced;
}

/* ตรวจการเร่งสถานะเชิงวิเคราะห์เรือข้ามฟากตามพารามิเตอร์ f.path / f.elapsed จริง (ไม่ข้ามเฟส ไม่ปล่อยเข้าพื้นที่ขัดแย้งโดยเวลาอย่างเดียว และต่ออายุ Reservation จนท้ายเรือพ้นจริง) */
export function applyFerryCatchUp(ctx,fleet,analyticDt,samplePathFn){
 if(!ctx||!fleet?.length||!Number.isFinite(analyticDt)||analyticDt<=0)return 0;
 const dtCap=Math.min(analyticDt,NAV_POLICY.maxCatchUpSec);
 const envF=NAV_POLICY.envelopes.ferry,envC=NAV_POLICY.envelopes.cargo,extra=NAV_POLICY.extraClearance;
 const p0=new ctx.THREE.Vector3,p1=new ctx.THREE.Vector3,pT0=new ctx.THREE.Vector3,pT1=new ctx.THREE.Vector3;
 const activeCargo=(ctx.cargoFleet||[]).filter(c=>c&&c.active&&c.g?.position);
 let advanced=0;
 for(const f of fleet){
  if(!f||!f.active)continue;
  f.age=(f.age||0)+dtCap;
  if(f.n)f.walkTime=(f.walkTime||0)+dtCap;
  if(f.retry>0)f.retry=Math.max(0,f.retry-dtCap);
  /* ต่ออายุ Reservation ที่เรือข้ามฟากถือครองอยู่เสมอจนกว่าท้ายเรือจะพ้นพื้นที่ขัดแย้งจริง */
  if(f._navId&&ctx.navTraffic?.reservations?.has(f._navId)){
   const res=ctx.navTraffic.reservations.get(f._navId);
   if(res)res.tEnd+=dtCap;
  }
  const moving="sail"===f.phase||"berth"===f.phase||"collect"===f.phase||"park"===f.phase||"north"===f.phase||"upstream"===f.phase||"return"===f.phase;
  if(!moving||!f.path||!(f.duration>0)||"function"!=typeof samplePathFn)continue;
  const maxEl=Math.min(f.duration-.05,(f.elapsed||0)+dtCap);
  if(maxEl<=(f.elapsed||0)+1e-4)continue;
  const spanDist=(f.path.length||10)*((maxEl-(f.elapsed||0))/f.duration);
  const steps=Math.max(1,Math.ceil(spanDist/NAV_POLICY.sweptStepUnits));
  let safeEl=f.elapsed||0,moved=!1;
  samplePathFn(f,safeEl,p0);
  let prevYaw=Number.isFinite(f.g?.rotation?.y)?f.g.rotation.y:0;
  for(let k=1;k<=steps;k++){
   const elCand=(f.elapsed||0)+(maxEl-(f.elapsed||0))*(k/steps);
   samplePathFn(f,elCand,p1);
   samplePathFn(f,Math.max(0,elCand-.05),pT0);
   samplePathFn(f,Math.min(f.duration,elCand+.05),pT1);
   let fx1=pT1.x-pT0.x,fz1=pT1.z-pT0.z;
   const fl1=Math.hypot(fx1,fz1);
   if(!(fl1>1e-6)){fx1=Math.sin(prevYaw);fz1=Math.cos(prevYaw)}else{fx1/=fl1;fz1/=fl1}
   const inDock=(ctx.ports||[]).some(pt=>isInPontoonContactZone(p0.x,p0.z,pt)&&isInPontoonContactZone(p1.x,p1.z,pt));
   const mUse=inDock?0:NAV_POLICY.bankMargin;
   if(!sweptHullSafe(ctx,p0.x,p0.z,Math.sin(prevYaw),Math.cos(prevYaw),p1.x,p1.z,fx1,fz1,"ferry",mUse))break;
   let hitCargo=!1;
   for(const c of activeCargo){
    const cp=c.g.position,cy=c.g.rotation?.y||0;
    if(Math.hypot(cp.x-p1.x,cp.z-p1.z)>14)continue;
    if(obbOverlap(p1.x,p1.z,fx1,fz1,envF.bow,envF.stern,envF.hw,cp.x,cp.z,Math.sin(cy),Math.cos(cy),envC.bow,envC.stern,envC.hw,extra)){hitCargo=!0;break}
   }
   if(hitCargo)break;
   safeEl=elCand;p0.copy(p1);prevYaw=Math.atan2(fx1,fz1);moved=!0;
  }
  if(moved&&f.g?.position){
   f.elapsed=safeEl;
   f.g.position.set(p0.x,ctx.getWaterY()+.075,p0.z);
   f.g.rotation.y=prevYaw;
   advanced++;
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
 /* ไม่ลบ Reservation หรือ Narrow Lock ที่ยังมีผลอยู่ เปลี่ยนสถานะเป็น Mapping Invalid เพื่อกันการเข้าใหม่จนกว่าจะ Reconcile */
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
 const len0=c0.getLength(),len1=c1.getLength();
 if(!(Number.isFinite(len0)&&len0>1&&Number.isFinite(len1)&&len1>1))return{passed:!1,reason:"INVALID_CURVE_LENGTH"};
 const n0=Math.max(1,Math.ceil(len0/NAV_POLICY.sweptStepUnits));
 const n1=Math.max(1,Math.ceil(len1/NAV_POLICY.sweptStepUnits));
 const sampleLane=(curve,n,dir)=>{
  const arr=[];
  for(let i=0;i<=n;i++){
   const u=i/n,sVal=-rl+2*rl*u;
   const p=curve.getPointAt(u),a=curve.getPointAt(Math.max(0,u-.002)),b=curve.getPointAt(Math.min(1,u+.002));
   let fx=(b.x-a.x)*dir,fz=(b.z-a.z)*dir;const l=Math.hypot(fx,fz);
   if(!(l>1e-9))return null;
   arr.push({i,u,sVal,x:p.x,z:p.z,fx:fx/l,fz:fz/l});
  }
  return arr;
 };
 const s0=sampleLane(c0,n0,1),s1=sampleLane(c1,n1,-1);
 if(!s0||!s1)return{passed:!1,reason:"INVALID_TANGENT"};
 let depthFail0=0,depthFail1=0;
 if(!hullSafe(ctx,s0[0].x,s0[0].z,s0[0].fx,s0[0].fz,"cargo",mBank))depthFail0++;
 for(let i=1;i<s0.length;i++){
  if(!sweptHullSafe(ctx,s0[i-1].x,s0[i-1].z,s0[i-1].fx,s0[i-1].fz,s0[i].x,s0[i].z,s0[i].fx,s0[i].fz,"cargo",mBank))depthFail0++;
 }
 if(!hullSafe(ctx,s1[0].x,s1[0].z,s1[0].fx,s1[0].fz,"cargo",mBank))depthFail1++;
 for(let i=1;i<s1.length;i++){
  if(!sweptHullSafe(ctx,s1[i-1].x,s1[i-1].z,s1[i-1].fx,s1[i-1].fz,s1[i].x,s1[i].z,s1[i].fx,s1[i].fz,"cargo",mBank))depthFail1++;
 }
 /* Spatial Broad-Phase แบบตารางสำหรับตรวจ Cross-Lane OBB ทุกคู่ (รวมคู่ที่ sVal ไม่เท่ากันบนทางโค้ง) */
 const cellSz=12,expandR=Math.hypot(Math.max(envC.bow,envC.stern),envC.hw)+xClr*.5+.5;
 const grid=new Map();
 const addCell=(cx,cz,idx)=>{const k=cx+","+cz;let b=grid.get(k);if(!b){b=[];grid.set(k,b)}b.push(idx)};
 for(let j=0;j<s1.length;j++){
  const q=s1[j];
  const x0=Math.floor((q.x-expandR)/cellSz),x1=Math.floor((q.x+expandR)/cellSz);
  const z0=Math.floor((q.z-expandR)/cellSz),z1=Math.floor((q.z+expandR)/cellSz);
  for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++)addCell(gx,gz,j);
 }
 let crossPairsChecked=0,conflictPairs=0;
 const conflicts0=[],conflicts1=[];
 const seen=new Int32Array(s1.length);
 let stamp=1;
 for(let i=0;i<s0.length;i++){
  const p=s0[i];stamp++;
  const gx=Math.floor(p.x/cellSz),gz=Math.floor(p.z/cellSz);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
   const bucket=grid.get((gx+dx)+","+(gz+dz));
   if(!bucket)continue;
   for(let bi=0;bi<bucket.length;bi++){
    const j=bucket[bi];
    if(seen[j]===stamp)continue;
    seen[j]=stamp;
    const q=s1[j];
    if(Math.hypot(p.x-q.x,p.z-q.z)>2*expandR)continue;
    crossPairsChecked++;
    if(obbOverlap(p.x,p.z,p.fx,p.fz,envC.bow,envC.stern,envC.hw,q.x,q.z,q.fx,q.fz,envC.bow,envC.stern,envC.hw,xClr)){
     conflictPairs++;
     conflicts0.push(p.sVal);
     conflicts1.push(q.sVal);
    }
   }
  }
 }
 /* รวมช่วงที่ขัดแย้งเป็น Exclusive Directional Intervals พร้อมระยะหัว-ท้ายเรือ */
 const mergeRanges=vals=>{
  if(!vals.length)return[];
  vals.sort((a,b)=>a-b);
  const pad=envC.bow+envC.stern+xClr+2;
  const out=[[Math.max(-rl,vals[0]-pad),Math.min(rl,vals[0]+pad)]];
  for(let i=1;i<vals.length;i++){
   const lo=Math.max(-rl,vals[i]-pad),hi=Math.min(rl,vals[i]+pad),last=out[out.length-1];
   if(lo<=last[1])last[1]=Math.max(last[1],hi);
   else out.push([lo,hi]);
  }
  return out;
 };
 const ex0=mergeRanges(conflicts0),ex1=mergeRanges(conflicts1);
 const exclusiveIntervals=[];
 for(let i=0;i<Math.max(ex0.length,ex1.length);i++){
  const r0=ex0[i]||ex0[ex0.length-1],r1=ex1[i]||ex1[ex1.length-1];
  if(r0&&r1)exclusiveIntervals.push({lane0:r0,lane1:r1});
 }
 /* ตรวจว่าหากมี Exclusive Interval ต้องมีพื้นที่รอปลอดภัยนอกช่วงขัดแย้ง (ไม่ล้นสุดปลายเส้นทางทั้งสองฝั่ง) */
 let uncoveredConflicts=0;
 for(const iv of exclusiveIntervals){
  const hasWait0=(iv.lane0[0]>-rl+12)||(iv.lane0[1]<rl-12);
  const hasWait1=(iv.lane1[0]>-rl+12)||(iv.lane1[1]<rl-12);
  if(!hasWait0||!hasWait1)uncoveredConflicts++;
 }
 const passed=depthFail0===0&&depthFail1===0&&uncoveredConflicts===0;
 return{
  passed,
  samples0:s0.length,samples1:s1.length,
  len0:+len0.toFixed(2),len1:+len1.toFixed(2),
  depthFail0,depthFail1,
  crossPairsChecked,conflictPairs,
  uncoveredConflicts,
  exclusiveIntervals,
  simultaneousPassingFull:conflictPairs===0
 };
}

/* สร้างร่องน้ำสวนทางที่ผ่านการรับรองจากเรขาคณิตแม่น้ำจริง แบบ Fail-Closed (ไม่มีค่าสำรอง และรักษา Reservation เดิมขณะ Reconcile) */
export function buildCertifiedCargoLanes(ctx){
 if(!ctx)return!1;
 const key=_cacheKey(ctx);
 if(_sameKey(ctx._navCacheKey,key)&&ctx.cargoLanes?.length===2&&ctx._navCorridorMeta?.certified){
  ctx._navBuildStats=ctx._navBuildStats||{builds:0,cacheHits:0,lastBuildMs:0};
  ctx._navBuildStats.cacheHits++;
  return!0;
 }
 ctx.cargoLanes=[];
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
 const envC=NAV_POLICY.envelopes.cargo,envF=NAV_POLICY.envelopes.ferry,extra=NAV_POLICY.extraClearance;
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
   /* ในเขตสัมผัสโป๊ะที่ได้รับอนุญาต: ตรวจตัวเรือจริงเต็มลำ (margin = 0); นอกเขตโป๊ะ: คงระยะเผื่อตลิ่ง 0.9 เต็ม */
   const mUse=inContact?0:NAV_POLICY.bankMargin;
   if(!sweptHullSafe(ctx,p0.x,p0.z,fx0,fz0,p1.x,p1.z,fx1,fz1,"ferry",mUse)){
    return{ok:!1,reason:inContact?"DOCK_HULL_FAIL":"OPEN_SWEEP_FAIL",failIdx:i,x:+p1.x.toFixed(2),z:+p1.z.toFixed(2),segments:segs};
   }
   segs++;
  }
  return{ok:!0,reason:null,segments:segs};
 };
 const out=[];
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi];
  if(!port.wait?.length)continue;
  if(!Array.isArray(port.waitSafe))port.waitSafe=port.wait.map(()=>!1);
  for(let wi=0;wi<port.wait.length;wi++){
   const poseCertified=port.waitSafe[wi]===!0;
   const appRes=port.approaches?.[wi]?checkPathWater(port.approaches[wi],[port]):{ok:!1,reason:"MISSING_APPROACH"};
   /* ตรวจเส้นทางขาเข้าที่จำเป็นทั้งหมดจากท่าฝั่งตรงข้าม (หากเส้นทางหายถือว่าไม่ผ่าน) */
   let routeOk=!0,routeFail=null,reqRoutes=0;
   for(const other of ctx.ports){
    if(other.dir===port.dir)continue;
    reqRoutes++;
    const rCurve=other.routes?.get?.(port)?.[wi];
    const rRes=rCurve?checkPathWater(rCurve,[other,port]):{ok:!1,reason:"MISSING_INBOUND_ROUTE"};
    if(!rRes.ok){routeOk=!1;routeFail=rRes;break}
   }
   /* ตรวจเส้นทางขาออกที่จำเป็นทั้งหมดจากท่านี้สู่ท่าฝั่งตรงข้าม */
   let outRouteOk=!0,outRouteFail=null;
   for(const other of ctx.ports){
    if(other.dir===port.dir)continue;
    const oList=port.routes?.get?.(other);
    if(!oList?.length){outRouteOk=!1;outRouteFail={ok:!1,reason:"MISSING_OUTBOUND_ROUTE"};break}
    for(const oCurve of oList){
     const oRes=checkPathWater(oCurve,[port,other]);
     if(!oRes.ok){outRouteOk=!1;outRouteFail=oRes;break}
    }
    if(!outRouteOk)break;
   }
   const finalSafe=poseCertified&&appRes.ok&&routeOk&&reqRoutes>0;
   port.waitSafe[wi]=finalSafe;
   out.push({port:pi,slot:wi,poseCertified,approachOk:appRes.ok,approachFail:appRes.ok?null:appRes,routeOk,routeFail,outRouteOk,outRouteFail,reqRoutes,waitSafe:finalSafe});
  }
  /* ตรวจรับรองเส้นทางพิเศษ (north / south) แยกอิสระสำหรับท่าที่มีเส้นทางพิเศษ */
  port.specialSafe={north:!1,south:!1};
  if(port.north&&port.upstream&&port.back?.length){
   const n1=checkPathWater(port.north,[port]);
   const n2=checkPathWater(port.upstream,[]);
   const n3=port.back.every(b=>checkPathWater(b,[port]).ok);
   port.specialSafe.north=n1.ok&&n2.ok&&n3;
   port.specialAudit=port.specialAudit||{};
   port.specialAudit.north={north:n1,upstream:n2,backOk:n3,certified:port.specialSafe.north};
  }
  if(port.southRoute&&port.southInbound&&port.southBack?.length){
   const s1=checkPathWater(port.southRoute,[port]);
   const s2=checkPathWater(port.southInbound,[]);
   const s3=port.southBack.every(b=>checkPathWater(b,[port]).ok);
   port.specialSafe.south=s1.ok&&s2.ok&&s3;
   port.specialAudit=port.specialAudit||{};
   port.specialAudit.south={southRoute:s1,southInbound:s2,southBackOk:s3,certified:port.specialSafe.south};
  }
 }
 ctx._navPortPathAudit=out;
 return out;
}

/* สร้างตัวประสานงานจราจรทางน้ำส่วนกลาง (navTraffic) — ล็อกวงจรชีวิต Reservation ด้วยตำแหน่งตัวเรือจริงทุกมุม (แยกจาก render visibility) */
export function createNavTraffic(ctx,deps){
 const envC=NAV_POLICY.envelopes.cargo,envF=NAV_POLICY.envelopes.ferry;
 const _resMap=new Map();
 let _navSeq=1,_narrowLock=null,_mappingInvalid=!1;
 const _p3=new ctx.THREE.Vector3,_p4=new ctx.THREE.Vector3;

 /* ตรวจการพ้นพื้นที่ขัดแย้งจากตำแหน่งตัวเรือจริง (ศูนย์กลาง + หัว + ท้าย + 4 มุมตัวเรือ) ห้ามใช้ !f.g.visible เป็นหลักฐานว่าพ้นทาง */
 const _isFerryPhysicallyClear=f=>{
  if(!f)return!0;
  /* ปล่อยได้เฉพาะเมื่อเรือถูกถอดออกจากการจำลองแล้วเท่านั้น (ไม่ดู render visibility) */
  if(!f.active)return!0;
  if(_mappingInvalid||!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified)return!1;
  const fPos=f.g?.position,fYaw=f.g?.rotation?.y;
  if(!fPos||!Number.isFinite(fPos.x)||!Number.isFinite(fPos.z)||!Number.isFinite(fYaw))return!1;
  const ffx=Math.sin(fYaw),ffz=Math.cos(fYaw),rx=-ffz,rz=ffx;
  const pts=[
   [fPos.x,fPos.z],
   [fPos.x+ffx*envF.bow,fPos.z+ffz*envF.bow],
   [fPos.x-ffx*envF.stern,fPos.z-ffz*envF.stern],
   [fPos.x+ffx*envF.bow+rx*envF.hw,fPos.z+ffz*envF.bow+rz*envF.hw],
   [fPos.x+ffx*envF.bow-rx*envF.hw,fPos.z+ffz*envF.bow-rz*envF.hw],
   [fPos.x-ffx*envF.stern+rx*envF.hw,fPos.z-ffz*envF.stern+rz*envF.hw],
   [fPos.x-ffx*envF.stern-rx*envF.hw,fPos.z-ffz*envF.stern-rz*envF.hw]
  ];
  const clearDist=envC.hw+NAV_POLICY.extraClearance+deps.maxStarboardOff+1.5;
  for(let li=0;li<2;li++){
   const lane=ctx.cargoLanes[li],dir=0===li?1:-1;
   for(const[px,pz]of pts){
    const pr=deps.projectS(lane,dir,px,pz);
    /* Fail-Closed: หาก projectS ล้มเหลวให้ถือว่ายังไม่พ้นทาง */
    if(!pr||!Number.isFinite(pr.dist)||pr.dist<=clearDist)return!1;
   }
  }
  return!0;
 };

 const _reconcile=()=>{
  if(!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified)return;
  _mappingInvalid=!1;
  const padLat=envC.hw+Math.max(envF.bow,envF.stern)+NAV_POLICY.extraClearance+deps.maxStarboardOff+1.2;
  for(const[id,res]of _resMap){
   const f=res.ferry;
   if(!f||!f.active){_resMap.delete(id);continue}
   if(res.pendingRelease&&_isFerryPhysicallyClear(f)){_resMap.delete(id);continue}
   /* ฉาย sRange ใหม่บนร่องน้ำที่เพิ่งสร้าง และผนวกรวมช่วงเดิมหากยังไม่พ้นทาง */
   if(res.pts?.length){
    const nextRange=[{min:1/0,max:-1/0},{min:1/0,max:-1/0}];
    for(let i=0;i<res.pts.length;i+=2){
     for(let li=0;li<2;li++){
      const pr=deps.projectS(ctx.cargoLanes[li],0===li?1:-1,res.pts[i],res.pts[i+1]);
      if(pr&&pr.dist<=padLat){
       if(pr.s<nextRange[li].min)nextRange[li].min=pr.s;
       if(pr.s>nextRange[li].max)nextRange[li].max=pr.s;
      }
     }
    }
    res.sRange=nextRange;
   }
  }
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
  isMappingInvalid:()=>_mappingInvalid,
  markMappingInvalid:()=>{_mappingInvalid=!0},
  reconcile:_reconcile,
  hullSafe:(cx,cz,fx,fz,cls="cargo",m)=>hullSafe(ctx,cx,cz,fx,fz,cls,m),
  sweptHullSafe:(x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls="cargo",m)=>sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls,m),
  reservations:_resMap,
  getNarrowLock:()=>_narrowLock,
  setNarrowLock:v=>{_narrowLock=v},
  nextId:()=>_navSeq++,
  /* clearAll สงวนไว้เฉพาะการตรวจสอบ: คงสิทธิ์เรือที่ยังไม่พ้นทางจริงไว้เสมอ */
  clearAll:()=>{
   for(const[id,res]of _resMap){
    if(_isFerryPhysicallyClear(res.ferry))_resMap.delete(id);
    else res.pendingRelease=!0;
   }
   if(_narrowLock&&(!_narrowLock.owner||!_narrowLock.owner.active))_narrowLock=null;
  },
  release:f=>{
   if(!f||!f._navId)return;
   const res=_resMap.get(f._navId);
   if(!res)return;
   if(_isFerryPhysicallyClear(f))_resMap.delete(f._navId);
   else res.pendingRelease=!0;
  },
  reserve:(f,pts,dur,tDelay=0)=>{
   if(!f||!pts||!pts.length)return;
   if(!f._navId)f._navId=_navSeq++;
   const prev=_resMap.get(f._navId);
   if(_mappingInvalid||!ctx.cargoLanes?.length||!ctx._navCorridorMeta?.certified){
    if(prev)prev.pendingRelease=!0;
    return;
   }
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
   if(!touches){
    /* ห้ามลบ Reservation เดิมในสาขา no-touch หากยังไม่ยืนยันว่าเรือพ้นพื้นที่ขัดแย้งจริง */
    if(prev){
     if(_isFerryPhysicallyClear(f))_resMap.delete(f._navId);
     else prev.pendingRelease=!0;
    }
    return;
   }
   /* ห้ามเขียนทับพื้นที่เดิมด้วยช่วงที่แคบกว่าจนกว่าพื้นที่เดิมจะพ้นจริง */
   if(prev&&!_isFerryPhysicallyClear(f)){
    for(let li=0;li<2;li++){
     if(prev.sRange?.[li]?.min<=prev.sRange?.[li]?.max){
      sRange[li].min=Math.min(sRange[li].min,prev.sRange[li].min);
      sRange[li].max=Math.max(sRange[li].max,prev.sRange[li].max);
     }
    }
   }
   const now=ctx.clock||0;
   const horizonPad=Math.max(4,computeDecisionHorizon(ctx.speed||.8,3,dur,NAV_POLICY.rates.tier0)-dur);
   _resMap.set(f._navId,{id:f._navId,ferry:f,phase:f.phase,tStart:now+tDelay,tEnd:now+tDelay+dur+horizonPad,pendingRelease:!1,sRange,pts,dur});
  },
  cargoYieldCap:(c,baseCap)=>{
   if(_mappingInvalid)return 0;
   if(!_resMap.size)return baseCap;
   const li=c.dir>0?0:1,now=ctx.clock||0,vCur=c.curSpeed??ctx.speed;
   const ud=c.g.userData,loadM=1+.5*Math.max(0,Math.min(1,ud.cargoFrac??0)),tauDec=(ud.tauDec??2.5)*loadM;
   const horizon=computeDecisionHorizon(vCur,tauDec,0,NAV_POLICY.rates.tier0);
   const stopDist=Math.max(vCur*tauDec+envC.bow+NAV_POLICY.extraClearance+2.5,vCur*horizon*.75);
   let outCap=baseCap;
   for(const[id,res]of _resMap){
    const f=res.ferry;
    const clearNow=_isFerryPhysicallyClear(f);
    if(!f||!f.active){_resMap.delete(id);continue}
    if(res.pendingRelease&&clearNow){_resMap.delete(id);continue}
    /* เวลาหมดอายุ (now > tEnd) ทำหน้าที่กระตุ้นการประเมินซ้ำเท่านั้น ไม่ปล่อยสิทธิ์จนกว่าท้ายเรือจะพ้นจริง */
    if(now>res.tEnd){
     const nonCross="idle"===f.phase||"away"===f.phase||"board"===f.phase||"unload"===f.phase||"rest"===f.phase;
     if(clearNow&&(res.pendingRelease||nonCross)){_resMap.delete(id);continue}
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
