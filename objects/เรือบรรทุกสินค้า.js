import{coreSpatial,lodTier}from"../core/เขตควบคุมพื้นที่.js";
import{LIGHTING_EFFECTS as _LE}from"../core/ระบบแสง.js";
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน — ใช้สถานะและตัวแปรร่วมจากแผนที่เดิม */
export function*open(t){
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน */
function e(){if(t.cargoLanes=[],t.cargoBoot=!0,_corReady=!1,_narrowLock=null,t.navTraffic?.clearAll(),!t.cargoPath)return;const e=t.cargoPath.getLength(),o=t.cargoStart*e+20;for(const n of[1,-1]){const r=[];for(let a=-t.runLength;a<=t.runLength;a+=2){const g=(o+a)/e,i=t.cargoPath.getPointAt(g),c=t.cargoPath.getPointAt(g+.008).sub(t.cargoPath.getPointAt(g-.008)).normalize();r.push(i.addScaledVector(new t.THREE.Vector3(-c.z,0,c.x),1.32*n))}const a=new t.THREE.CatmullRomCurve3(r);a.arcLengthDivisions=700,t.cargoLanes.push(a)}}Object.defineProperties(t,{at:{get:()=>a},sailing:{get:()=>n},buildLanes:{get:()=>e,set:t=>{e=t}},updateCargo:{get:()=>r,set:t=>{r=t}}}),yield;
/* ระบบความปลอดภัยเดินเรือร่วม: Dynamic Ship Domain, Predictive Crossing Reservation, Safe Gate, Narrow Channel และสุ่มเรือประจำเซสชัน */
const _p0=new t.THREE.Vector3,_p1=new t.THREE.Vector3,_p2=new t.THREE.Vector3,_p3=new t.THREE.Vector3,_p4=new t.THREE.Vector3;
const _HW=.34*1.85,_HBOW=2.09*2.15,_HSTERN=1.71*2.15,_EXTRA_CLR=2*_HW,_FHW=.17*1.5,_FHL=1.075*1.6;
const _MARGIN=.9,_HWM=_HW+_MARGIN,_BFW=_HBOW+_MARGIN,_BST=_HSTERN+_MARGIN;
const _COR_N=176,_corMaxR=[new Float32Array(_COR_N+1),new Float32Array(_COR_N+1)],_corBaseOk=[new Uint8Array(_COR_N+1),new Uint8Array(_COR_N+1)];
let _corReady=!1,_corWaterKey=-9999,_corLaneRef=null,_decTick=0,_narrowLock=null,_navSeq=1;
/* สร้างเมล็ดสุ่มประจำเซสชัน 1 ครั้งต่อการเปิดหน้าเว็บ (ไม่สุ่มซ้ำรายเฟรมหรือตามมุมกล้อง) */
const _makeSessionSeed=()=>{try{if(globalThis.crypto?.getRandomValues){const b=new Uint32Array(1);globalThis.crypto.getRandomValues(b);return(b[0]^Date.now())>>>0}}catch{}return(Date.now()^Math.floor(Math.random()*4294967295))>>>0};
let _rngState=_makeSessionSeed();
const _navRng=()=>{_rngState=(_rngState+0x6d2b79f5)>>>0;let z=_rngState;z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);return((z^(z>>>14))>>>0)/4294967296};
const _laneFrame=(path,sVal,dir,outPos,outFwd)=>{
const u=t.THREE.MathUtils.clamp((sVal+t.runLength)/(2*t.runLength),0,1),u0=Math.max(0,u-.004),u1=Math.min(1,u+.004);
path.getPointAt(u,outPos),path.getPointAt(u0,_p1),path.getPointAt(u1,_p2);
const dx=(_p2.x-_p1.x)*dir,dz=(_p2.z-_p1.z)*dir,dl=Math.hypot(dx,dz)||1;
outFwd.set(dx/dl,0,dz/dl);return outPos
};
/* ตรวจความลึกน้ำแบบ Fail-Closed (ไม่มีฟังก์ชันอ่านภูมิประเทศหรือได้ค่าไม่สมบูรณ์ถือว่าไม่ปลอดภัยทันที) */
const _ptWet=(x,z,wy,minDepth)=>{
const samp=t.sampleRepairedTerrain;if("function"!=typeof samp)return!1;
const h=samp(x,z);return Number.isFinite(h)&&h<=wy-minDepth
};
/* ตรวจกรอบตัวเรือเต็มพื้นที่ (หัว-ท้าย-กลาง-มุมและขอบรอบลำ + ระยะเผื่อตลิ่ง 0.9 หน่วยทั้งสองฝั่ง) */
const _hullSafe=(cx,cz,fx,fz,wy)=>{
const rx=-fz,rz=fx;
if(!_ptWet(cx,cz,wy,.28))return!1;
if(!_ptWet(cx+fx*_BFW,cz+fz*_BFW,wy,.22))return!1;
if(!_ptWet(cx-fx*_BST,cz-fz*_BST,wy,.22))return!1;
if(!_ptWet(cx+rx*_HWM,cz+rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx-rx*_HWM,cz-rz*_HWM,wy,.22))return!1;
const mf=_BFW*.5,ms=_BST*.5;
if(!_ptWet(cx+fx*mf+rx*_HWM,cz+fz*mf+rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx+fx*mf-rx*_HWM,cz+fz*mf-rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx-fx*ms+rx*_HWM,cz-fz*ms+rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx-fx*ms-rx*_HWM,cz-fz*ms-rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx+fx*_BFW+rx*_HWM,cz+fz*_BFW+rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx+fx*_BFW-rx*_HWM,cz+fz*_BFW-rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx-fx*_BST+rx*_HWM,cz-fz*_BST+rz*_HWM,wy,.22))return!1;
if(!_ptWet(cx-fx*_BST-rx*_HWM,cz-fz*_BST-rz*_HWM,wy,.22))return!1;
return!0
};
/* ตรวจพื้นที่กวาดผ่าน (Swept Hull) ระหว่างตำแหน่งเดิมกับตำแหน่งถัดไปที่เสนอจริง */
const _sweptHullSafe=(x0,z0,fx0,fz0,x1,z1,fx1,fz1,wy)=>{
if(!_hullSafe(x1,z1,fx1,fz1,wy))return!1;
const dist=Math.hypot(x1-x0,z1-z0);
if(dist>.35){
const mx=.5*(x0+x1),mz=.5*(z0+z1),mfx=fx0+fx1,mfz=fz0+fz1,ml=Math.hypot(mfx,mfz)||1;
if(!_hullSafe(mx,mz,mfx/ml,mfz/ml,wy))return!1
}
return!0
};
/* ตรวจการซ้อนทับ OBB-SAT ระหว่างกรอบเรือ 2 ลำ (รองรับระยะหัว-ท้ายไม่สมมาตร + ระยะปลอดภัยกว้างเท่าลำเรือสินค้า) */
const _obbOverlap=(ax,az,afx,afz,aBow,aStern,aHw,bx,bz,bfx,bfz,bBow,bStern,bHw,extra)=>{
const aHl=.5*(aBow+aStern),aShift=.5*(aBow-aStern),acx=ax+afx*aShift,acz=az+afz*aShift,arx=-afz,arz=afx;
const bHl=.5*(bBow+bStern),bShift=.5*(bBow-bStern),bcx=bx+bfx*bShift,bcz=bz+bfz*bShift,brx=-bfz,brz=bfx;
const dx=bcx-acx,dz=bcz-acz,pad=.5*extra,aL=aHl+pad,aW=aHw+pad,bL=bHl+pad,bW=bHw+pad;
const axes=[[afx,afz],[arx,arz],[bfx,bfz],[brx,brz]];
for(let i=0;i<4;i++){
const ex=axes[i][0],ez=axes[i][1];
const pA=Math.abs(afx*ex+afz*ez)*aL+Math.abs(arx*ex+arz*ez)*aW;
const pB=Math.abs(bfx*ex+bfz*ez)*bL+Math.abs(brx*ex+brz*ez)*bW;
if(Math.abs(dx*ex+dz*ez)>pA+pB)return!1
}
return!0
};
/* แคชขอบเขตเดินเรือปลอดภัยล่วงหน้าทั้ง 2 เลน (ตรวจร่องน้ำเดิมและระยะเบี่ยงขวา คำนวณใหม่เมื่อระดับน้ำหรือเลนเปลี่ยน) */
const _ensureCorridor=()=>{
const wk=t.state?t.state.waterLevelPct:-1;
if(_corReady&&_corWaterKey===wk&&_corLaneRef===t.cargoLanes[0])return!0;
if(!t.cargoLanes.length||"function"!=typeof t.sampleRepairedTerrain){_corReady=!1;return!1}
const wy=t.getWaterY(),rl=t.runLength;
for(let li=0;li<2;li++){
const path=t.cargoLanes[li],dir=0===li?1:-1,arr=_corMaxR[li],baseOk=_corBaseOk[li];
for(let k=0;k<=_COR_N;k++){
const sVal=-rl+2*rl*(k/_COR_N);
_laneFrame(path,sVal,dir,_p0,_p2);
const rx=-_p2.z,rz=_p2.x;
let best=-1;
const ok0=_hullSafe(_p0.x,_p0.z,_p2.x,_p2.z,wy);
baseOk[k]=ok0?1:0;
if(ok0){
best=0;
for(const cand of[.8,1.4,2.1,CARGO_CFG.maxStarboardOff]){
if(_hullSafe(_p0.x+rx*cand,_p0.z+rz*cand,_p2.x,_p2.z,wy))best=cand;else break
}}
arr[k]=best
}}
_corReady=!0,_corWaterKey=wk,_corLaneRef=t.cargoLanes[0];return!0
};
const _broadSafe=(dir,sStart,sEnd,reqOff)=>{
if(!_corReady)return!1;
const li=dir>0?0:1,arr=_corMaxR[li],baseOk=_corBaseOk[li],rl=t.runLength;
const k0=Math.max(0,Math.min(_COR_N,Math.floor((Math.min(sStart,sEnd)+rl)/(2*rl)*_COR_N)));
const k1=Math.max(0,Math.min(_COR_N,Math.ceil((Math.max(sStart,sEnd)+rl)/(2*rl)*_COR_N)));
for(let k=k0;k<=k1;k++)if(!baseOk[k]||arr[k]<reqOff)return!1;
return!0
};
/* คาดการณ์ตำแหน่ง ทิศทาง และระยะเบี่ยงของเรือสินค้า ณ เวลา dt ข้างหน้า (รวมความเฉื่อยและแผนเปลี่ยนเลนจริง) */
const _predictCargo=(c,dt,outPos,outFwd)=>{
const ud=c.g.userData,v0=c.curSpeed??t.speed,vTgt=ud.targetSpeed??t.speed,av=c.av;
const loadM=1+.5*Math.max(0,Math.min(1,ud.cargoFrac??0)),tau=(vTgt>=v0?ud.tauAcc??4:ud.tauDec??2.5)*loadM;
const adv=dt<=0?0:vTgt*dt+(v0-vTgt)*tau*(1-Math.exp(-dt/Math.max(.1,tau)));
const sF=c.s+adv*c.dir;
_laneFrame(c.path,sF,c.dir,outPos,outFwd);
let off=av?av.curOff:0,slope=0;
if(av&&("SHIFT"===av.state||"RECOVER"===av.state)){
const d=av.dist+Math.max(0,adv),uQ=Math.min(1,d/CARGO_CFG.shiftDist);
const sQ=uQ*uQ*uQ*(uQ*(6*uQ-15)+10),dsQ=30*uQ*uQ*(1-uQ)*(1-uQ)/CARGO_CFG.shiftDist;
off=av.startOff+(av.tgtOff-av.startOff)*sQ,slope=uQ<1?(av.tgtOff-av.startOff)*dsQ:0
}
if(Math.abs(off)>1e-4){outPos.x+=-outFwd.z*off,outPos.z+=outFwd.x*off}
if(Math.abs(slope)>1e-4){
const yd=Math.atan2(-slope,1),cs=Math.cos(yd),sn=Math.sin(yd),fx=outFwd.x,fz=outFwd.z;
outFwd.set(fx*cs-fz*sn,0,fx*sn+fz*cs)
}
return sF
};
/* ตรวจเส้นทางเปลี่ยนเลนแบบ Quintic ตลอดช่วง (รวมหัว-ท้าย-ขอบและมุมเลี้ยวจริงทุกช่วงย่อย) */
const _transitionSafe=(path,sStart,dir,fromOff,toOff,shiftSpan,holdSpan)=>{
if(!_ensureCorridor())return!1;
const wy=t.getWaterY(),rl=t.runLength,maxOff=Math.max(fromOff,toOff);
if(!_broadSafe(dir,sStart,sStart+dir*(shiftSpan+holdSpan),maxOff))return!1;
const tot=shiftSpan+holdSpan,steps=Math.max(12,Math.ceil(tot/2));
for(let i=0;i<=steps;i++){
const d=tot*(i/steps),ss=sStart+dir*d;
if(Math.abs(ss)>=rl-2)continue;
let off=toOff,slope=0;
if(d<shiftSpan){const u=d/shiftSpan,sQ=u*u*u*(u*(6*u-15)+10),dsQ=30*u*u*(1-u)*(1-u)/shiftSpan;off=fromOff+(toOff-fromOff)*sQ,slope=(toOff-fromOff)*dsQ}
_laneFrame(path,ss,dir,_p0,_p2);
const rx=-_p2.z,rz=_p2.x,cx=_p0.x+rx*off,cz=_p0.z+rz*off;
const yawD=Math.atan2(-slope,1),cY=Math.cos(yawD),sY=Math.sin(yawD);
const hfx=_p2.x*cY-_p2.z*sY,hfz=_p2.x*sY+_p2.z*cY;
if(!_hullSafe(cx,cz,hfx,hfz,wy))return!1
}
return!0
};
/* ระบบจองพื้นที่ตัดกันและตัดสินสิทธิ์ร่วมระหว่างเรือสินค้ากับเรือข้ามฟากทุกเส้นทาง (ปกติ/เชียงของ/สามเหลี่ยมทองคำ) */
const _resMap=new Map;
const _projectS=(path,dir,x,z)=>{
const samples=path.samples;
if(!samples)return null;
let bestD=1e9,bestI=0;
for(let i=0;i<=samples.n;i+=4){const p=samples.pts[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bestD){bestD=d;bestI=i}}
let lo=Math.max(0,bestI-4),hi=Math.min(samples.n,bestI+4);
for(let i=lo;i<=hi;i++){const p=samples.pts[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bestD){bestD=d;bestI=i}}
return{s:-t.runLength+2*t.runLength*(bestI/samples.n),dist:Math.sqrt(bestD)}
};
t.navTraffic={
EXTRA_CLR:_EXTRA_CLR,HW:_HW,HBOW:_HBOW,HSTERN:_HSTERN,FHW:_FHW,FHL:_FHL,
predictCargo:_predictCargo,
obbOverlap:_obbOverlap,
reservations:_resMap,
clearAll:()=>{_resMap.clear();_narrowLock=null},
release:f=>{if(f&&f._navId)_resMap.delete(f._navId)},
reserve:(f,pts,dur,tDelay=0)=>{
if(!f||!pts||!pts.length||!t.cargoLanes.length)return;
if(!f._navId)f._navId=_navSeq++;
const sRange=[{min:1/0,max:-1/0},{min:1/0,max:-1/0}];
const padLat=_HW+_FHL+_EXTRA_CLR+CARGO_CFG.maxStarboardOff+1.2;
let touches=!1;
for(let i=0;i<pts.length;i+=2){
const px=pts[i],pz=pts[i+1];
for(let li=0;li<2;li++){
const pr=_projectS(t.cargoLanes[li],0===li?1:-1,px,pz);
if(pr&&pr.dist<=padLat){touches=!0;if(pr.s<sRange[li].min)sRange[li].min=pr.s;if(pr.s>sRange[li].max)sRange[li].max=pr.s}
}}
if(!touches){_resMap.delete(f._navId);return}
const now=t.clock||0;
_resMap.set(f._navId,{id:f._navId,ferry:f,phase:f.phase,tStart:now+tDelay,tEnd:now+tDelay+dur+4,sRange,pts,dur})
},
/* ตรวจว่าเรือสินค้าต้องชะลอให้เรือข้ามฟากที่ได้รับสิทธิ์และกำลังข้ามร่องน้ำพ้นเส้นทางก่อนหรือไม่ */
cargoYieldCap:(c,baseCap)=>{
if(!_resMap.size)return baseCap;
const li=c.dir>0?0:1,now=t.clock||0,vCur=c.curSpeed??t.speed;
const ud=c.g.userData,loadM=1+.5*Math.max(0,Math.min(1,ud.cargoFrac??0)),tauDec=(ud.tauDec??2.5)*loadM;
const stopDist=vCur*tauDec+_HBOW+_EXTRA_CLR+2.5;
let outCap=baseCap;
for(const[id,res]of _resMap){
const f=res.ferry;
if(!f||!f.active||"idle"===f.phase||"away"===f.phase||"board"===f.phase||"unload"===f.phase||"rest"===f.phase||now>res.tEnd){_resMap.delete(id);continue}
const sr=res.sRange[li];
if(!(sr.min<=sr.max))continue;
/* ตรวจตำแหน่งปัจจุบันและอนาคตอันใกล้ของเรือข้ามฟากว่ายังอยู่ในหรือกำลังเข้าสู่แนวเรือสินค้าหรือไม่ */
const fPos=f.g.position,fYaw=f.g.rotation.y,ffx=Math.sin(fYaw),ffz=Math.cos(fYaw);
_laneFrame(c.path,c.s,c.dir,_p3,_p4);
const curOff=c.av?c.av.curOff:0;
const cx=_p3.x-_p4.z*curOff,cz=_p3.z+_p4.x*curOff;
const prF=_projectS(c.path,c.dir,fPos.x,fPos.z);
const entryS=c.dir>0?sr.min:sr.max,exitS=c.dir>0?sr.max:sr.min;
const distToEntry=(entryS-c.s)*c.dir,distToExit=(exitS-c.s)*c.dir;
if(distToExit<-_HSTERN-_EXTRA_CLR)continue;
/* หากเรือข้ามฟากผ่านพ้นแนวกวาดของเรือสินค้านี้ไปแล้ว (ห่างด้านข้างเกินระยะปลอดภัยและกำลังออกห่าง) ไม่ต้องชะลอ */
if(prF&&prF.dist>_HW+_FHL+_EXTRA_CLR+CARGO_CFG.maxStarboardOff+1.5&&distToEntry<0)continue;
if(_obbOverlap(cx,cz,_p4.x,_p4.z,_HBOW,_HSTERN,_HW,fPos.x,fPos.z,ffx,ffz,_FHL,_FHL,_FHW,_EXTRA_CLR+1.2)){
outCap=0;break
}
if(distToEntry>-_HBOW-_EXTRA_CLR&&distToEntry<stopDist+14){
const safeGap=Math.max(0,distToEntry-_HBOW-_EXTRA_CLR-1.5);
const ratio=Math.min(1,safeGap/Math.max(4,stopDist));
outCap=Math.min(outCap,baseCap*ratio*ratio);
if(safeGap<2.2)outCap=0
}
}
return outCap
}
};
const o=(e,o,n)=>{if(!e._navId)e._navId=_navSeq++;e.dir=n,e.s=o,e.age=0,e.active=!0,e.path=t.cargoLanes[n>0?0:1],e.g.visible=!0,t.varyCargo(e.g,n),e.g.userData.targetSpeed??=t.speed*(e.g.userData.speedMul??.675),e.curSpeed=e.g.userData.targetSpeed,e.av?((e.av.state="CRUISE"),(e.av.curOff=0),(e.av.startOff=0),(e.av.tgtOff=0),(e.av.dist=0),(e.av.lock=null),(e.av.wait=0)):e.av={state:"CRUISE",curOff:0,startOff:0,tgtOff:0,dist:0,lock:null,wait:0}},n=(e,o)=>{const out=new t.THREE.Vector3;_predictCargo(e,o,out,_p2);return out};
/* ตรวจว่าจุดเริ่มต้นสุ่มประจำเซสชันปลอดภัยทั้งตลิ่ง ระยะห่างทิศเดียวกัน เรือสวน และเรือข้ามฟาก */
const _canSpawnAt=(sVal,dir,placed,wy)=>{
const li=dir>0?0:1,path=t.cargoLanes[li];
if(!_broadSafe(dir,sVal-2,sVal+2,0))return!1;
_laneFrame(path,sVal,dir,_p0,_p2);
if(!_hullSafe(_p0.x,_p0.z,_p2.x,_p2.z,wy))return!1;
for(const u of placed){
if(u.dir===dir&&Math.abs(u.s-sVal)<94)return!1;
if(u.dir!==dir){
_laneFrame(u.path,u.s,u.dir,_p3,_p4);
if(_obbOverlap(_p0.x,_p0.z,_p2.x,_p2.z,_HBOW,_HSTERN,_HW,_p3.x,_p3.z,_p4.x,_p4.z,_HBOW,_HSTERN,_HW,_EXTRA_CLR+6))return!1
}}
for(const f of t.ferryFleet||[]){
if(!f.active&&!f.g.visible)continue;
const fp=f.g.position,fy=f.g.rotation.y;
if(_obbOverlap(_p0.x,_p0.z,_p2.x,_p2.z,_HBOW,_HSTERN,_HW,fp.x,fp.z,Math.sin(fy),Math.cos(fy),_FHL,_FHL,_FHW,_EXTRA_CLR+4))return!1
}
return!0
};
/* สุ่มกระจายเรือสินค้าประจำเซสชัน (ไม่ใช้พิกัดตายตัว 6 จุดเดิม คงสมดุลทิศทางและจำนวนตามภาระเครื่อง) */
const _bootSessionFleet=(wantCount,wy)=>{
const pool=t.cargoFleet.map((_,i)=>i);
for(let i=pool.length-1;i>0;i--){const j=Math.floor(_navRng()*(i+1));const tmp=pool[i];pool[i]=pool[j];pool[j]=tmp}
const dirs=[];
const startDir=_navRng()<.5?1:-1;
for(let i=0;i<wantCount;i++)dirs.push(i%2?(-startDir):startDir);
const placed=[],rl=t.runLength-16;
for(let idx=0;idx<wantCount;idx++){
const boat=t.cargoFleet[pool[idx]],dir=dirs[idx];
let chosenS=null;
for(let att=0;att<36;att++){
const candS=-rl+2*rl*_navRng();
if(_canSpawnAt(candS,dir,placed,wy)){chosenS=candS;break}
}
if(null!==chosenS){
o(boat,chosenS,dir);
t.placeBoat(boat.g,boat.path,t.THREE.MathUtils.clamp((boat.s+t.runLength)/(2*t.runLength),0,1),dir);
placed.push(boat)
}
}
};
function r(e,n,r){
if(!t.cargoLanes.length)return;
_ensureCorridor();
const a=2===t.loadLevel?3:r?5:6;
const wy=t.getWaterY();
if(n&&t.cargoBoot&&!t.draining.length&&_corReady){t.cargoBoot=!1;_bootSessionFleet(a,wy)}
const runPlan=(_decTick++%2===0);
/* ปลดล็อกช่องแคบเมื่อเรือเจ้าของสิทธิ์ผ่านพ้นช่วงแคบไปแล้ว */
if(_narrowLock){
const own=_narrowLock.owner;
if(!own||!own.active||!own.g.visible||(own.s-_narrowLock.exitS)*own.dir>_HSTERN+_EXTRA_CLR+4)_narrowLock=null
}
for(const o of t.cargoFleet){
if(!o.active&&!o.g.visible)continue;
if(!o._navId)o._navId=_navSeq++;
const ud=o.g.userData,baseTgt=ud.targetSpeed??(ud.targetSpeed=t.speed*(ud.speedMul??.675));
let cap=baseTgt;
/* ระยะห่างเรือสินค้าทิศเดียวกันคงเดิม 94 หน่วย */
for(const u of t.cargoFleet){if(u===o||(!u.active&&!u.g.visible)||u.dir!==o.dir)continue;const gap=(u.s-o.s)*o.dir;if(gap>0&&gap<94)cap=Math.min(cap,Math.max(0,(u.curSpeed??t.speed)*Math.min(1,(gap-18)/76)))}
/* ยอมให้เรือข้ามฟากที่ได้รับสิทธิ์จองเส้นทางและกำลังข้ามร่องน้ำพ้นทางก่อน */
cap=t.navTraffic.cargoYieldCap(o,cap);
const av=o.av||(o.av={state:"CRUISE",curOff:0,startOff:0,tgtOff:0,dist:0,lock:null,wait:0}),cur0=o.curSpeed??baseTgt;
if(runPlan){
let risk=!1,threat=null,minSep=1e9,cpaT=0;
_laneFrame(o.path,o.s,o.dir,_p0,_p2);
const afx=_p2.x,afz=_p2.z,pAx=o.g.position.x,pAz=o.g.position.z,vAx=afx*cur0,vAz=afz*cur0;
for(const u of t.cargoFleet){
if(u===o||(!u.active&&!u.g.visible)||u.dir===o.dir)continue;
_laneFrame(u.path,u.s,u.dir,_p3,_p4);
const vB=u.curSpeed??t.speed,rx=u.g.position.x-pAx,rz=u.g.position.z-pAz,vx=_p4.x*vB-vAx,vz=_p4.z*vB-vAz,vv=vx*vx+vz*vz;
if(vv<1e-4)continue;
const tcpa=Math.max(0,Math.min(CARGO_CFG.cpaHorizon,-(rx*vx+rz*vz)/vv));
const dcpa=Math.hypot(rx+vx*tcpa,rz+vz*tcpa),along=rx*afx+rz*afz;
const reqLat=2*_HW+_EXTRA_CLR;
if(along>-10&&along<72&&tcpa>0&&dcpa<reqLat+1.2&&dcpa<minSep){minSep=dcpa,risk=!0,threat=u,cpaT=tcpa}
}
if(risk&&threat){
if("CRUISE"===av.state||"RECOVER"===av.state||"APPROACH"===av.state){
let bestOff=0;
/* เลือกระยะเบี่ยงที่น้อยที่สุดที่เพียงพอและปลอดภัย (2.8 เป็นเพดานไม่ใช่เป้าหมาย) */
if(_corReady){
for(const cand of[.8,1.4,2.1,CARGO_CFG.maxStarboardOff]){
if(cand<av.curOff-.05)continue;
if(!_transitionSafe(o.path,o.s,o.dir,av.curOff,cand,CARGO_CFG.shiftDist,14))continue;
_laneFrame(o.path,o.s+cur0*cpaT*o.dir,o.dir,_p3,_p4);
const pxA=_p3.x-_p4.z*cand,pzA=_p3.z+_p4.x*cand;
_predictCargo(threat,cpaT,_p0,_p2);
if(!_obbOverlap(pxA,pzA,_p4.x,_p4.z,_HBOW,_HSTERN,_HW,_p0.x,_p0.z,_p2.x,_p2.z,_HBOW,_HSTERN,_HW,_EXTRA_CLR)){bestOff=cand;break}
}}
if(bestOff>0){av.state="SHIFT",av.startOff=av.curOff,av.tgtOff=bestOff,av.dist=0,av.lock=threat,av.wait=0}
else{
/* Narrow Channel Traffic Arbitration: สวนกันไม่ได้ในช่องแคบ ให้ผ่านทีละทิศทางตามลำดับถึงก่อน/ID คงที่ */
av.state="APPROACH",av.lock=threat;
const sMeet=o.s+cur0*cpaT*o.dir;
if(!_narrowLock){
const win=o._navId<threat._navId;
const own=win?o:threat;
_narrowLock={owner:own,exitS:own===o?(sMeet+o.dir*18):(threat.s+(threat.curSpeed??t.speed)*cpaT*threat.dir+threat.dir*18)}
}
if(_narrowLock&&_narrowLock.owner!==o){
const holdGap=(sMeet-o.s)*o.dir-24;
cap=holdGap<=2?0:Math.min(cap,baseTgt*Math.min(.55,holdGap/24))
}else{cap=Math.min(cap,baseTgt*.55)}
}
}
}else if("SHIFT"===av.state||"PASSING"===av.state){
let cleared=!0;
if(av.lock&&(av.lock.active||av.lock.g.visible)){const rx=av.lock.g.position.x-pAx,rz=av.lock.g.position.z-pAz,along=rx*afx+rz*afz;if(along>-12)cleared=!1}
if(cleared&&_transitionSafe(o.path,o.s,o.dir,av.curOff,0,CARGO_CFG.shiftDist,4)){av.state="RECOVER",av.startOff=av.curOff,av.tgtOff=0,av.dist=0,av.lock=null}
}else if("APPROACH"===av.state){av.state="CRUISE",av.lock=null}
}else if("APPROACH"===av.state){
if(_narrowLock&&_narrowLock.owner!==o)cap=Math.min(cap,baseTgt*.25);else cap=Math.min(cap,baseTgt*.55)
}
let cur=cur0;const loadM=1+.5*Math.max(0,Math.min(1,ud.cargoFrac??0)),tau=(cap>=cur?ud.tauAcc??4:ud.tauDec??2.5)*loadM;
cur=cap<cur&&cap<baseTgt?cur+(cap-cur)*(1-Math.exp(-e/Math.max(.1,tau))):cur+(cap-cur)*(1-Math.exp(-e/Math.max(.1,tau)));
if(cap===0&&cur<.02)cur=0;
let sNext=o.s+cur*o.dir*e,offNext=av.curOff,latSlope=0,nextState=av.state,nextDist=av.dist;
if("SHIFT"===av.state||"RECOVER"===av.state){
nextDist=av.dist+cur*e;
const uQ=Math.min(1,nextDist/CARGO_CFG.shiftDist),sQ=uQ*uQ*uQ*(uQ*(6*uQ-15)+10),dsQ=30*uQ*uQ*(1-uQ)*(1-uQ)/CARGO_CFG.shiftDist;
offNext=av.startOff+(av.tgtOff-av.startOff)*sQ,latSlope=(av.tgtOff-av.startOff)*dsQ;
if(uQ>=1){offNext=av.tgtOff,nextState="SHIFT"===av.state?"PASSING":"CRUISE"}
}
/* Mandatory Safe Movement Gate: ตรวจกรอบกวาดผ่านจริงทุกสถานะ (รวม CRUISE และ off=0) ก่อน commit ตำแหน่ง */
if(Math.abs(sNext)<t.runLength-4){
_laneFrame(o.path,o.s,o.dir,_p3,_p4);
const prevX=_p3.x-_p4.z*av.curOff,prevZ=_p3.z+_p4.x*av.curOff;
_laneFrame(o.path,sNext,o.dir,_p0,_p2);
const rxN=-_p2.z,rzN=_p2.x,cxN=_p0.x+rxN*offNext,czN=_p0.z+rzN*offNext;
const ydN=Math.atan2(-latSlope,1),cN=Math.cos(ydN),sN=Math.sin(ydN);
const fxN=_p2.x*cN-_p2.z*sN,fzN=_p2.x*sN+_p2.z*cN;
const stepSafe=_corReady&&_sweptHullSafe(prevX,prevZ,_p4.x,_p4.z,cxN,czN,fxN,fzN,wy);
if(!stepSafe){
if(Math.abs(av.curOff)>1e-4&&_transitionSafe(o.path,o.s,o.dir,av.curOff,0,CARGO_CFG.shiftDist,4)){
nextState="RECOVER",av.startOff=av.curOff,av.tgtOff=0,nextDist=0,av.lock=null,sNext=o.s,offNext=av.curOff,latSlope=0
}else{
const tauB=(ud.tauDec??2.5)*loadM;
cur=cur*Math.exp(-e/Math.max(.1,tauB)),sNext=o.s,offNext=av.curOff,latSlope=0,nextDist=av.dist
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
if(n||t.cargoFleet.some(t=>t.active||t.g.visible)||(t.cargoBoot=!0),!n||t.draining.length||t.cargoBoot||!_corReady)return;
const g=t.cargoFleet.filter(t=>t.active||t.g.visible);if(g.length>=a)return;
/* สุ่มเลือกเรือว่างและทิศทางเข้าฉากจากสตรีมเซสชันโดยไม่วนดัชนีตายตัว */
const free=t.cargoFleet.filter(t=>!t.active&&!t.g.visible);if(!free.length)return;
const pickBoat=free[Math.floor(_navRng()*free.length)];
const dOrder=_navRng()<.5?[1,-1]:[-1,1];
for(const d of dOrder){
const entryS=-d*t.runLength;
if(g.every(u=>u.dir!==d||t.runLength+u.s*d>94)&&_broadSafe(d,entryS+d*4,entryS+d*10,0)){
o(pickBoat,entryS,d),t.placeBoat(pickBoat.g,pickBoat.path,d>0?0:1,d),pickBoat.renderAlpha=0,t.fadeObject(pickBoat.g,0);break
}}}const a=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp(o/e.duration,0,1))}
/* ระบบสร้างโมเดลเรือบรรทุกสินค้า 3 ตระกูล 5 แบบ สินค้าผ้าใบ แสง LED 5750K (โคม+ลำแสง+ผิวน้ำรวมแบบ Bounded Union) ความเฉื่อย และคลื่นประจำลำ */
const centralTier=lodTier;
/* ค่าคงที่เฉพาะเรือบรรทุกสินค้าที่ได้รับอนุมัติ เก็บไว้จุดเดียวไม่กระจายซ้ำ */
const CARGO_CFG={colorHex:_LE.cargo.ledColorHex,waterOffset:_LE.cargo.waterOffset,targetHullLengths:1.6,spreadRad:_LE.cargo.spreadRad,hullLength:3.8,hullWidth:.68,speedMin:.6,speedSpan:.15,tauAccMin:3,tauAccSpan:2,tauDecMin:2,tauDecSpan:1,cpaHorizon:40,maxStarboardOff:2.8,shiftDist:40,flagTiltRad:.392699};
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