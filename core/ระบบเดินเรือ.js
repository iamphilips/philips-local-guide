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
 laneSepTarget:3.55,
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

/* ตรวจกรอบกวาดผ่านต่อเนื่องทุกช่วงย่อย <= 0.25 หน่วย (รองรับการหมุนและทุกตำแหน่งระหว่างจุดวัด) */
export function sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,vesselClass="cargo",margin){
 if(!hullSafe(ctx,x1,z1,fx1,fz1,vesselClass,margin))return!1;
 const dist=Math.hypot(x1-x0,z1-z0);
 if(dist<=NAV_POLICY.sweptStepUnits)return!0;
 const steps=Math.max(2,Math.ceil(dist/NAV_POLICY.sweptStepUnits));
 for(let i=1;i<steps;i++){
  const f=i/steps,mx=x0+(x1-x0)*f,mz=z0+(z1-z0)*f;
  const mfx=fx0+(fx1-fx0)*f,mfz=fz0+(fz1-fz0)*f,ml=Math.hypot(mfx,mfz)||1;
  if(!hullSafe(ctx,mx,mz,mfx/ml,mfz/ml,vesselClass,margin))return!1;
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

/* เร่งสถานะเฉพาะเรือตามเวลาที่ผ่านไปโดยไม่เล่นซ้ำทุกติ๊กสะสม และไม่แตะ catchUpInterval ของระบบ Core อื่น */
export function catchUpVesselVoyage(dtRaw,maxStep=.25){
 const d=Math.max(0,dtRaw||0);
 if(d<=maxStep)return{dt:d,catchUp:!1,elapsed:d};
 return{dt:Math.min(d,maxStep),catchUp:!0,elapsed:d};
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

/* สแกนช่วงน้ำลึกผ่านเกณฑ์ 0.22 หน่วยโลกที่เชื่อมต่อกับแนวร่องน้ำหลัก เพื่อหาขอบเขตด้านข้างที่ปลอดภัยจริงของเรือสินค้า */
function _scanSafeCargoBand(ctx,cx,cz,tx,tz){
 const nx=-tz,nz=tx,dH=NAV_POLICY.depthHullMinWorld,env=NAV_POLICY.envelopes.cargo,m=NAV_POLICY.bankMargin;
 const pts=[];
 for(let q=-32;q<=32.001;q+=.35)pts.push([q,ptWetWorld(ctx,cx+q*nx,cz+q*nz,dH)]);
 const ints=[];
 let on=!1,sQ=0;
 for(let i=0;i<pts.length;i++){
  if(pts[i][1]&&!on){on=!0;sQ=pts[i][0]}
  else if(!pts[i][1]&&on){on=!1;ints.push([sQ,pts[i-1][0]])}
 }
 if(on)ints.push([sQ,pts[pts.length-1][0]]);
 if(!ints.length)return null;
 let main=ints[0],bestD=1/0;
 for(const iv of ints){
  const d=(0>=iv[0]&&0<=iv[1])?0:Math.min(Math.abs(iv[0]),Math.abs(iv[1]));
  if(d<bestD){bestD=d;main=iv}
 }
 const lo=main[0]+env.hw+m,hi=main[1]-env.hw-m;
 if(lo>hi)return null;
 let minOk=null,maxOk=null;
 const nSt=Math.max(1,Math.ceil((hi-lo)/.35));
 for(let i=0;i<=nSt;i++){
  const q=lo+(hi-lo)*(i/nSt);
  const px=cx+q*nx,pz=cz+q*nz;
  if(hullSafe(ctx,px,pz,tx,tz,"cargo",m)&&hullSafe(ctx,px,pz,-tx,-tz,"cargo",m)){
   if(minOk===null)minOk=q;
   maxOk=q;
  }
 }
 if(minOk===null)return null;const pad=Math.min(.75,Math.max(0,(maxOk-minOk-3.55)*.35));return{minQ:minOk+pad,maxQ:maxOk-pad,rawMinQ:minOk,rawMaxQ:maxOk,width:maxOk-minOk-2*pad};
}

/* สร้างร่องน้ำสวนทางที่ผ่านการรับรองจากเรขาคณิตแม่น้ำจริง (ไม่ใช้ระยะเบี่ยงคงที่ ±1.32 ตลอดแนว) */
export function buildCertifiedCargoLanes(ctx){
 if(!ctx)return!1;
 ctx.cargoLanes=[];
 ctx.cargoBoot=!0;
 ctx.navTraffic?.clearAll?.();
 if(!ctx.cargoPath)return!1;
 const key=_cacheKey(ctx);
 const totalLen=ctx.cargoPath.getLength(),oLen=ctx.cargoStart*totalLen+20,rl=ctx.runLength;
 const halfSep=NAV_POLICY.laneSepTarget*.5;
 const samples=[];
 const singleChannelRanges=[];
 for(let a=-rl;a<=rl;a+=1){
  const g=ctx.THREE.MathUtils.clamp((oLen+a)/totalLen,.002,.998);
  const p=ctx.cargoPath.getPointAt(g);
  const p0=ctx.cargoPath.getPointAt(Math.max(0,g-.006)),p1=ctx.cargoPath.getPointAt(Math.min(1,g+.006));
  let tx=p1.x-p0.x,tz=p1.z-p0.z;const tl=Math.hypot(tx,tz)||1;tx/=tl;tz/=tl;
  const band=_scanSafeCargoBand(ctx,p.x,p.z,tx,tz);
  let q0=1.9,q1=-1.9,single=!1;
  if(band){
   const span=band.maxQ-band.minQ,mid=.5*(band.minQ+band.maxQ);
   const sepHere=span>=6.0?4.05:NAV_POLICY.laneSepTarget,hSep=sepHere*.5;
   if(span>=NAV_POLICY.laneSepTarget){
    /* ปรับระยะห่างร่องน้ำตามความกว้างช่องน้ำจริง: กว้าง 4.05 หน่วยช่วงโค้งกว้าง และ 3.55 หน่วยช่วงผ่านสันดอน */
    let c0=Math.max(band.minQ+hSep,Math.min(band.maxQ-hSep,0));
    if(0<band.minQ+hSep||0>band.maxQ-hSep)c0=mid;
    q0=Math.min(band.maxQ,c0+hSep);
    q1=Math.max(band.minQ,c0-hSep);
   }else if(span>=NAV_POLICY.laneSepMin){
    q0=band.maxQ;q1=band.minQ;
   }else{
    /* ช่องแคบที่สวนทางพร้อมกันไม่ได้: จัดแนวกลางปลอดภัยและบันทึกช่วงสำหรับ Directional Reservation */
    q0=mid;q1=mid;single=!0;
    singleChannelRanges.push(a);
   }
  }
  samples.push({a,p,tx,tz,q0,q1,band,single});
 }
 /* เกลี่ยค่าเบี่ยงด้านข้างอย่างนุ่มนวลและตรวจรับรองตามทิศทางโค้งจริงของแต่ละเลน (Actual Spline Tangent + OBB) */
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
  if(b){
   v0=Math.max(b.minQ,Math.min(b.maxQ,v0));
   v1=Math.max(b.minQ,Math.min(b.maxQ,v1));
   if(!samples[i].single&&v0-v1<NAV_POLICY.laneSepMin){
    const need=.5*(NAV_POLICY.laneSepMin-(v0-v1));
    v0=Math.min(b.maxQ,v0+need);v1=Math.max(b.minQ,v1-need);
   }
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
 for(let pass=0;pass<12;pass++){
  let fixed=0;
  for(let i=0;i<nS;i++){
   const s=samples[i],b=s.band;
   if(!b)continue;
   const rMin=b.rawMinQ??b.minQ,rMax=b.rawMaxQ??b.maxQ,mid=.5*(rMin+rMax);
   const p0=ptAt(sm0,i),t0=tanAt(sm0,i,1);
   const ok0=hullSafe(ctx,p0[0],p0[1],t0[0],t0[1],"cargo",mCert);
   if(!ok0){
    const step=sm0[i]>mid?-.25:.25;
    sm0[i]=Math.max(rMin,Math.min(rMax,sm0[i]+step));
    if(i>0)sm0[i-1]=Math.max(samples[i-1].band?.rawMinQ??-30,Math.min(samples[i-1].band?.rawMaxQ??30,sm0[i-1]+step*.5));
    if(i+1<nS)sm0[i+1]=Math.max(samples[i+1].band?.rawMinQ??-30,Math.min(samples[i+1].band?.rawMaxQ??30,sm0[i+1]+step*.5));
    fixed++;
   }
   const p1=ptAt(sm1,i),t1=tanAt(sm1,i,-1);
   const ok1=hullSafe(ctx,p1[0],p1[1],t1[0],t1[1],"cargo",mCert);
   if(!ok1){
    const step=sm1[i]>mid?-.25:.25;
    sm1[i]=Math.max(rMin,Math.min(rMax,sm1[i]+step));
    if(i>0)sm1[i-1]=Math.max(samples[i-1].band?.rawMinQ??-30,Math.min(samples[i-1].band?.rawMaxQ??30,sm1[i-1]+step*.5));
    if(i+1<nS)sm1[i+1]=Math.max(samples[i+1].band?.rawMinQ??-30,Math.min(samples[i+1].band?.rawMaxQ??30,sm1[i+1]+step*.5));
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
 ctx.cargoLanes=[c0,c1];
 ctx._navCacheKey=key;
 ctx._navCorridorMeta={singleChannelRanges,stationCount:nS,certified:!0};
 return!0;
}

/* ตรวจและปรับเฉพาะพิกัดจุดรอเรือข้ามฟาก (ไม่ย้ายท่าเรือ/โป๊ะ) ให้อยู่นอกกรอบปะทะเรือสินค้าทั้งสองเลนและผ่านเกณฑ์ความลึกเต็มลำ */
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
 const results=[];
 for(let pi=0;pi<ctx.ports.length;pi++){
  const port=ctx.ports[pi],yaw=Number.isFinite(port.angle)?port.angle:0,ffx=Math.sin(yaw),ffz=Math.cos(yaw);
  if(!port.wait?.length)continue;
  for(let wi=0;wi<port.wait.length;wi++){
   const wp=port.wait[wi];
   const okNow=hullSafe(ctx,wp.x,wp.z,ffx,ffz,"ferry",NAV_POLICY.bankMargin)&&isOutsideCargo(wp.x,wp.z,yaw);
   if(okNow){results.push({port:pi,slot:wi,adjusted:!1,x:wp.x,z:wp.z});continue}
   /* ค้นหาจุดรอใหม่ในระบบพิกัดท้องถิ่นของท่าเรือฝั่งตลิ่ง (ไม่ย้ายท่าเรือหรือโป๊ะ) โดยรักษาความลึกและห่างกรอบเรือสินค้า */
   let chosen=null;
   if("function"==typeof port.point){
    const cands=[
     [1.95,-9.6],[2.15,-9.2],[1.85,-8.8],[2.25,-8.2],[1.65,-8.4],[2.45,-7.6],[1.95,-10.4],[1.55,-7.8]
    ];
    for(const[lx,lz]of cands){
     const cand=port.point(lx,lz);
     const dOther=wi>0&&port.wait[0]?Math.hypot(cand.x-port.wait[0].x,cand.z-port.wait[0].z):99;
     if(dOther<4.0)continue;
     if(hullSafe(ctx,cand.x,cand.z,ffx,ffz,"ferry",NAV_POLICY.bankMargin)&&isOutsideCargo(cand.x,cand.z,yaw)){
      chosen=cand;break;
     }
    }
   }
   if(chosen){
    wp.copy(chosen);
    results.push({port:pi,slot:wi,adjusted:!0,x:wp.x,z:wp.z});
   }else{
    results.push({port:pi,slot:wi,adjusted:!1,unresolved:!0,x:wp.x,z:wp.z});
   }
  }
 }
 return results;
}

/* สร้างตัวประสานงานจราจรทางน้ำส่วนกลาง (navTraffic) ใช้ร่วมกันทั้งเรือสินค้าและเรือข้ามฟากทุกเส้นทาง */
export function createNavTraffic(ctx,deps){
 const envC=NAV_POLICY.envelopes.cargo,envF=NAV_POLICY.envelopes.ferry;
 const _resMap=new Map();
 let _navSeq=1,_narrowLock=null;
 const _p3=new ctx.THREE.Vector3,_p4=new ctx.THREE.Vector3;

 return{
  EXTRA_CLR:NAV_POLICY.extraClearance,
  HW:envC.hw,HBOW:envC.bow,HSTERN:envC.stern,
  FHW:envF.hw,FBOW:envF.bow,FSTERN:envF.stern,
  FHL:Math.max(envF.bow,envF.stern),
  INITIAL_HORIZON_SEC:NAV_POLICY.initialDecisionHorizonSec,
  predictCargo:deps.predictCargo,
  obbOverlap,
  computeDecisionHorizon,
  hullSafe:(cx,cz,fx,fz,cls="cargo",m)=>hullSafe(ctx,cx,cz,fx,fz,cls,m),
  sweptHullSafe:(x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls="cargo",m)=>sweptHullSafe(ctx,x0,z0,fx0,fz0,x1,z1,fx1,fz1,cls,m),
  reservations:_resMap,
  getNarrowLock:()=>_narrowLock,
  setNarrowLock:v=>{_narrowLock=v},
  nextId:()=>_navSeq++,
  clearAll:()=>{_resMap.clear();_narrowLock=null},
  release:f=>{if(f&&f._navId)_resMap.delete(f._navId)},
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
   _resMap.set(f._navId,{id:f._navId,ferry:f,phase:f.phase,tStart:now+tDelay,tEnd:now+tDelay+dur+horizonPad,sRange,pts,dur});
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
    if(!f||!f.active||"idle"===f.phase||"away"===f.phase||"board"===f.phase||"unload"===f.phase||"rest"===f.phase||now>res.tEnd){_resMap.delete(id);continue}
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

export function isNavCacheValid(ctx){
 return _sameKey(ctx?._navCacheKey,_cacheKey(ctx));
}
