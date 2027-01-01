/* เขตควบคุมร่วม: ลงทะเบียนก่อนสร้างภูมิประเทศและสุ่มออฟเจ็ก ใช้พิกัดจริงและรัศมีหน่วยฉาก */
const t=new WeakMap,e=new WeakMap,r={id:"ซากจานบิน",lat:20.259,lng:100.058,radii:{vegetation:7.8,farm:8.4,building:8.4,campfire:14.4}};function n(e){let n=t.get(e);return n||(n=new Map([[r.id,r]]),t.set(e,n)),n}export function registerZone(t,{id:e,lat:o,lng:a,radii:i}){if("string"!=typeof e||!e||e===r.id||!Number.isFinite(o)||!Number.isFinite(a)||Math.abs(o)>90||Math.abs(a)>180||!i)throw Error("ข้อมูลเขตควบคุมไม่ถูกต้อง");const s={};for(const t of Object.keys(i)){if(!Number.isFinite(i[t])||i[t]<0)throw Error("รัศมีเขตควบคุมไม่ถูกต้อง");s[t]=i[t]}n(t).set(e,{id:e,lat:o,lng:a,radii:s})}export function removeZone(t,e){return e!==r.id&&n(t).delete(e)}
/* สร้างตัวตรวจหนึ่งครั้งต่อการสุ่ม ไม่แปลงพิกัดในทุกจุด */export function zoneQuery(t,e){const r=[];for(const o of n(t).values()){const n=o.radii[e];n>0&&r.push({...t.latLngToXZ(o.lat,o.lng),r:n})}return(t,e,n=0)=>r.some(r=>(t-r.x)**2+(e-r.z)**2<(r.r+Math.max(0,n))**2)}export function wreckPosition(t){const{offsetX:n,offsetZ:o}=t.state;let a=e.get(t);return a&&a.offsetX===n&&a.offsetZ===o||(a={...t.latLngToXZ(r.lat,r.lng),offsetX:n,offsetZ:o},e.set(t,a)),a}
/* รอยไถลและหลุมจริงในเมชภูมิประเทศ ขอบลาดต่อเนื่อง */const o=t=>(t=(t=>Math.max(0,Math.min(1,t)))(t))*t*(3-2*t);export function craterMask(t,e,r){const n=wreckPosition(t),a=(e-n.x)/1.2,i=(r-n.z)/1.2;if(Math.abs(a)>7||Math.abs(i)>7)return 0;const s=.91*a+.414*i,f=.414*-a+.91*i,c=1-o((Math.hypot(s/3.5,f/2.7)-.18)/.82),u=.42*(1-o(Math.hypot((s+3.3)/2.8,f/.95)));return Math.max(c,u)}export function craterDepth(t,e,r){return.768*craterMask(t,e,r)}export function nearCrater(t,e,r,n=0){const o=wreckPosition(t);return Math.abs(e-o.x)<8.4+n&&Math.abs(r-o.z)<7.2+n}
/* นโยบายสถาปัตยกรรมคอร์ส่วนกลาง (Single Source of Truth — ไม่มี import ป้องกัน Circular Dependency) */
const _F=Object.freeze;
/* คลองถม เว้นทางเข้าฝั่งถนน แทรกไม้ขนาดเล็กด้านหลังและเว้นช่วงกว้างขึ้นทางใต้
   พิกัดสำรองใช้เฉพาะเมื่อจุดแรกติดแนวไม้เดิม ถนน หรือติดเขตห้ามปลูก */
export const KLONGTHOM_TREE_INFILL=_F({
 seed:63103,roadPad:.2,
 zones:_F([
  _F({limit:3,min:.49,max:.71,gap:.80,points:_F([[15.07,-28.58],[14.94,-26.74],[14.2,-29.09],[14.52,-21.06],[14.73,-28.49],[14.5,-29.14]])}),
  _F({limit:4,min:.57,max:.82,gap:1.48,points:_F([[13.65,-20.16],[10.25,-19.4],[12.13,-17.79],[14.08,-16.06],[11.06,-15.24],[14.26,-18.6],[10.18,-17.24]])})
 ])
});
/* ตลาดสินสมบูรณ์: เพิ่มไม้ยืนต้นพื้นถิ่นเฉพาะด้านหลังอาคารหลักและฝั่ง 1129 (เว้นแถบ 20% ฝั่งตลาดวันอาทิตย์ เว้นตัวอาคาร ชายคา แผง และพื้นที่สำรอง 1129) */
export const SINSOMBOON_TREE_INFILL=_F({
 seed:64217,roadPad:.44,
 zones:_F([
  _F({limit:7,min:.62,max:.92,gap:1.50,points:_F([[11.10,10.65],[12.80,10.70],[14.55,10.55],[10.75,12.20],[12.35,12.25],[13.95,12.15],[15.40,11.75],[11.65,11.45],[13.45,11.45],[15.05,11.05],[10.95,11.10],[15.25,12.40]])}),
  _F({limit:3,min:.58,max:.84,gap:1.50,points:_F([[15.30,6.15],[15.40,7.80],[15.30,9.45],[15.25,6.95],[15.45,8.65],[15.20,5.55]])})
 ])
});
/* จุดเสนอปลูกที่ผ่านการสำรวจพื้นที่ว่างฝั่ง 1129 และหลังอาคาร ตรวจระยะจริงซ้ำผ่าน tryTree */
export const SINSOMBOON_EXTRA_TREES=_F({
 marketSide:_F({
  seed:65309,limit:12,min:.56,max:.82,gap:.98,roadPad:.42,
  points:_F([[14.78,5.26],[15.12,7.52],[14.72,8.69],[15.08,9.86],[14.80,10.93],[15.18,12.04],[10.52,9.76],[12.04,10.12],[13.08,10.59],[11.92,11.34],[12.94,11.74],[12.60,12.73],[10.54,11.70],[13.35,11.08],[14.95,5.52],[15.04,8.05],[15.03,9.04],[15.05,10.18],[15.06,11.41],[15.72,5.35],[14.85,9.78],[15.88,7.05],[15.92,8.72],[14.62,13.05],[15.85,10.35],[15.78,12.88],[13.35,13.18],[11.82,13.22],[14.78,11.72],[15.94,6.12],[15.86,7.95],[15.90,9.55],[15.82,11.45],[12.55,12.95],[10.92,13.15],[14.22,12.62],[15.62,12.15],[14.55,9.25],[15.75,4.95]])
 }),
 thaiRiverbank:_F({
  seed:66413,limit:30,min:.70,max:1.04,gap:SINSOMBOON_TREE_INFILL.zones[0].gap,roadPad:.45,
  maxAbsZ:135,offMin:1.25,offMax:4.8,maxTries:1400
 })
});

export const CORE_POLICY=_F({
 chunkSize:20,largeObjectRadius:10,
 lod:_F({
  standard:_F({b0:28,h0:2,b1:46,h1:4,in1:900,out0:676,in2:2500,out1:1764}),
  nessie:_F({b0:70,h0:4,b1:185,h1:8,in1:5476,out0:4356,in2:37249,out1:31329})
 }),
 humanTime:_F({maxElapsed:30,maxStep:.25}),
 rates:_F({
  pier:_F({near:12,mid:6,far:4}),
  air:_F({near:25,mid:15,far:9,hidden:2}),
  landmarkCap:_F([12,10,7]),
  human:_F([5,.2,0]),
  market:_F([12,8,4]),marketHidden:1,
  childActivity:_F([.1,.1,0]),
  vehicle:_F([1,1,.5]),
  offscreen:0
 }),
 wake:_F({horizonSec:.6,frustumMargin:12,queueCap:32,desktopJobsPerFrame:4,mobileJobsPerFrame:2}),
 renderer:_F({
  mobileMaxPx:800,
  desktopFps:_F([60,45,30]),
  mobileFps:_F([25,20]),
  desktopBudgetMs:_F([4,4,8]),
  mobileBudgetMs:_F([6,6]),
  downIntervalRatio:1.18,downCpuRatio:.62,downHoldMs:1500,
  upIntervalRatio:1.04,upCpuRatio:.38,upHoldMs:4e3
 })
});

/* คำนวณระดับรายละเอียด Tier 0–2 พร้อม Hysteresis (ยกเลิก Tier 3 เด็ดขาด แยกสถานะ visibility ออกต่างหาก) */
export function lodTier(cur,distSq,profile="standard"){
 const p=CORE_POLICY.lod[profile]||CORE_POLICY.lod.standard;
 const c=cur===2?2:cur===1?1:0;
 if(!Number.isFinite(distSq))return c;
 if(c===0)return distSq>p.in2?2:distSq>p.in1?1:0;
 if(c===1)return distSq<p.out0?0:distSq>p.in2?2:1;
 return distSq<p.out0?0:distSq<p.out1?1:2;
}

/* คำนวณการก้าวเวลาข้ามช่วงนอกกล้องโดยตรง ไม่ย้อนจำลองทีละ Tick */
export function catchUpInterval(lastSimTime,nowSimTime,maxStep=30){
 const dt=Math.max(0,(nowSimTime||0)-(lastSimTime||0));
 return Math.min(maxStep,dt);
}

/* ดัชนีแบ่งพื้นที่แบบ Sparse (20×20 หน่วย + ดัชนีวัตถุขนาดใหญ่ radius > 10 รองรับ Actual & Swept Bounds) */
export function createSpatialIndex(cs=CORE_POLICY.chunkSize,lr=CORE_POLICY.largeObjectRadius){
 const cells=new Map,items=new Map,large=new Map;
 const key=(gx,gz)=>gx+","+gz;
 function unlink(it){
  if(it.isLarge)large.delete(it.id);
  for(const k of it.cells){const s=cells.get(k);if(s){s.delete(it.id);if(!s.size)cells.delete(k)}}
  it.cells.length=0;
 }
 function upsert(id,spec){
  if(!id||!spec)return null;
  let it=items.get(id);
  const cx=Number(spec.x)||0,cy=Number(spec.y)||0,cz=Number(spec.z)||0,r=Math.max(0,Number(spec.r)||0);
  const minX=Number.isFinite(spec.minX)?spec.minX:cx-r,maxX=Number.isFinite(spec.maxX)?spec.maxX:cx+r;
  const minZ=Number.isFinite(spec.minZ)?spec.minZ:cz-r,maxZ=Number.isFinite(spec.maxZ)?spec.maxZ:cz+r;
  const sx0=Number.isFinite(spec.prevX)?Math.min(minX,spec.prevX-r):minX;
  const sx1=Number.isFinite(spec.prevX)?Math.max(maxX,spec.prevX+r):maxX;
  const sz0=Number.isFinite(spec.prevZ)?Math.min(minZ,spec.prevZ-r):minZ;
  const sz1=Number.isFinite(spec.prevZ)?Math.max(maxZ,spec.prevZ+r):maxZ;
  const x0=Math.floor(sx0/cs),x1=Math.floor(sx1/cs),z0=Math.floor(sz0/cs),z1=Math.floor(sz1/cs);
  const span=(x1-x0+1)*(z1-z0+1),isLarge=r>lr||span>4;
  if(!it){it={id,domain:spec.domain||"land",x:cx,y:cy,z:cz,r,minX:sx0,maxX:sx1,minZ:sz0,maxZ:sz1,isLarge,cells:[],gen:1,data:spec.data||null,wakeFn:spec.wakeFn||null,priority:spec.priority||0};items.set(id,it)}
  else{
   if(it.isLarge===isLarge&&it.x0===x0&&it.x1===x1&&it.z0===z0&&it.z1===z1){
    it.x=cx;it.y=cy;it.z=cz;it.r=r;it.minX=sx0;it.maxX=sx1;it.minZ=sz0;it.maxZ=sz1;
    if(spec.data!==undefined)it.data=spec.data;if(spec.wakeFn!==undefined)it.wakeFn=spec.wakeFn;
    return it;
   }
   unlink(it);
   it.domain=spec.domain||it.domain;it.x=cx;it.y=cy;it.z=cz;it.r=r;it.minX=sx0;it.maxX=sx1;it.minZ=sz0;it.maxZ=sz1;it.isLarge=isLarge;it.gen++;
   if(spec.data!==undefined)it.data=spec.data;if(spec.wakeFn!==undefined)it.wakeFn=spec.wakeFn;if(spec.priority!=null)it.priority=spec.priority;
  }
  it.x0=x0;it.x1=x1;it.z0=z0;it.z1=z1;
  if(isLarge){large.set(id,it)}
  else{
   for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++){
    const k=key(gx,gz);let s=cells.get(k);if(!s)cells.set(k,s=new Set);s.add(id);it.cells.push(k);
   }
  }
  return it;
 }
 function remove(id){const it=items.get(id);if(!it)return!1;unlink(it);items.delete(id);return!0}
 function queryBounds(minX,minZ,maxX,maxZ,domain="all",out=[]){
  out.length=0;const seen=new Set;
  const x0=Math.floor(minX/cs),x1=Math.floor(maxX/cs),z0=Math.floor(minZ/cs),z1=Math.floor(maxZ/cs);
  for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++){
   const s=cells.get(key(gx,gz));if(!s)continue;
   for(const id of s){
    if(seen.has(id))continue;seen.add(id);
    const it=items.get(id);
    if(it&&(domain==="all"||it.domain===domain)&&it.maxX>=minX&&it.minX<=maxX&&it.maxZ>=minZ&&it.minZ<=maxZ)out.push(it);
   }
  }
  for(const it of large.values()){
   if(seen.has(it.id))continue;
   if((domain==="all"||it.domain===domain)&&it.maxX>=minX&&it.minX<=maxX&&it.maxZ>=minZ&&it.minZ<=maxZ)out.push(it);
  }
  return out;
 }
 function clear(){cells.clear();items.clear();large.clear()}
 return{upsert,remove,queryBounds,clear,get:id=>items.get(id),stats:()=>({total:items.size,large:large.size,cells:cells.size,chunkSize:cs})};
}

/* ตัวจัดตารางงานคอร์ส่วนกลาง: นาฬิกาจำลองแบบ Monotonic + Predictive Wake-up + งบเวลาเบื้องหลังแบบมีขอบเขต */
export function createCoreScheduler(spatial){
 const clock={simTime:0,paused:!1,frameId:0,pause(){this.paused=!0},resume(){this.paused=!1},tick(dt){if(!this.paused)this.simTime+=Math.max(0,Math.min(.25,dt||0));this.frameId++;return this.simTime}};
 const queue=new Map,intervals=[],camPrev={x:0,z:0,tx:0,tz:0,ready:!1},queryBuf=[];
 let lastWakeMs=0,lastJobsRun=0,lastBudgetMs=0,oldestAgeMs=0;
 function enqueue(id,fn,priority=0,critical=!1,gen=0){
  if(!id||"function"!=typeof fn)return!1;
  const now=performance.now();
  const cur=queue.get(id);
  if(cur){cur.fn=fn;cur.priority=Math.max(cur.priority,priority);cur.critical=cur.critical||critical;cur.gen=gen;return!0}
  if(queue.size>=CORE_POLICY.wake.queueCap){
   let dropKey=null,dropPri=Infinity;
   for(const[k,v]of queue)if(!v.critical&&v.priority<dropPri){dropPri=v.priority;dropKey=k}
   if(dropKey!==null&&(critical||priority>dropPri))queue.delete(dropKey);
   else if(!critical)return!1;
  }
  queue.set(id,{id,fn,priority,critical,gen,enqueuedAt:now});
  return!0;
 }
 function cancel(id){return queue.delete(id)}
 function predictWake(camPos,targetPos,dt){
  if(!camPos||!targetPos)return;
  const h=CORE_POLICY.wake.horizonSec,m=CORE_POLICY.wake.frustumMargin;
  const invDt=dt>.004?1/dt:0;
  const vx=camPrev.ready?(targetPos.x-camPrev.tx)*invDt:0,vz=camPrev.ready?(targetPos.z-camPrev.tz)*invDt:0;
  camPrev.x=camPos.x;camPrev.z=camPos.z;camPrev.tx=targetPos.x;camPrev.tz=targetPos.z;camPrev.ready=!0;
  const px=targetPos.x+Math.max(-40,Math.min(40,vx*h)),pz=targetPos.z+Math.max(-40,Math.min(40,vz*h));
  const dist=Math.hypot(camPos.x-targetPos.x,camPos.z-targetPos.z);
  const rad=Math.min(95,Math.max(24,dist*.72)+m);
  const hits=spatial.queryBounds(Math.min(targetPos.x,px)-rad,Math.min(targetPos.z,pz)-rad,Math.max(targetPos.x,px)+rad,Math.max(targetPos.z,pz)+rad,"all",queryBuf);
  for(let i=0;i<hits.length;i++){
   const it=hits[i];
   if(!it.wakeFn)continue;
   const d=Math.hypot(it.x-px,it.z-pz);
   enqueue(it.id,it.wakeFn,(it.priority||0)+Math.max(0,100-d),d<rad*.5,it.gen);
  }
 }
 function runBudget(frameStartMs,targetPeriodMs,isMobile,fpsIdx){
  const capArr=isMobile?CORE_POLICY.renderer.mobileBudgetMs:CORE_POLICY.renderer.desktopBudgetMs;
  const maxBg=capArr[Math.min(fpsIdx,capArr.length-1)]??4;
  const used=performance.now()-frameStartMs;
  const headroom=Math.max(0,targetPeriodMs*.65-used);
  const budget=Math.min(maxBg,headroom);
  lastBudgetMs=budget;lastJobsRun=0;oldestAgeMs=0;
  if(budget<=.15||!queue.size)return 0;
  const now=performance.now(),maxJobs=isMobile?CORE_POLICY.wake.mobileJobsPerFrame:CORE_POLICY.wake.desktopJobsPerFrame;
  const list=[...queue.values()].sort((a,b)=>(Number(b.critical)-Number(a.critical))||((b.priority+(now-b.enqueuedAt)*.01)-(a.priority+(now-a.enqueuedAt)*.01)));
  if(list.length)oldestAgeMs=now-list[list.length-1].enqueuedAt;
  const t0=performance.now();
  for(let i=0;i<list.length&&lastJobsRun<maxJobs;i++){
   const job=list[i];queue.delete(job.id);
   try{const more=job.fn(job.gen);if(more===!0)enqueue(job.id,job.fn,job.priority,job.critical,job.gen)}catch{}
   lastJobsRun++;
   if(performance.now()-t0>=budget)break;
  }
  lastWakeMs=performance.now()-t0;
  return lastJobsRun;
 }
 function recordFrame(intervalMs){if(intervalMs>0&&intervalMs<500){intervals.push(intervalMs);if(intervals.length>120)intervals.shift()}}
 function pct(arr,p){if(!arr.length)return 0;const s=[...arr].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.floor(p*(s.length-1)))]}
 function diagnostics(){
  const p50=pct(intervals,.5),p95=pct(intervals,.95),p99=pct(intervals,.99);
  return{simTime:clock.simTime,paused:clock.paused,frameId:clock.frameId,queueLen:queue.size,oldestAgeMs:Math.round(oldestAgeMs),lastJobsRun,lastBudgetMs:+lastBudgetMs.toFixed(2),lastWakeMs:+lastWakeMs.toFixed(2),frameMs:{p50:+p50.toFixed(2),p95:+p95.toFixed(2),p99:+p99.toFixed(2)},actualFps:p50>0?+(1e3/p50).toFixed(1):0,spatial:spatial.stats()};
 }
 return{clock,enqueue,cancel,predictWake,runBudget,recordFrame,diagnostics};
}

export const coreSpatial=createSpatialIndex();
export const coreScheduler=createCoreScheduler(coreSpatial);

/* เวลาเดียวต่อกลุ่มในเฟรมเดิม รับเวลาที่ผ่านไปหรือผลต่างนาฬิกาเพียงครั้งเดียว */
export function createHumanClock(){
 return {at:coreScheduler.clock.simTime,frame:-1,token:undefined,seconds:0};
}
export function humanElapsed(state,raw,token){
 const clock=coreScheduler.clock,limit=CORE_POLICY.humanTime.maxElapsed;
 const delta=catchUpInterval(state.at,clock.simTime,limit);
 state.at=clock.simTime;
 if(clock.paused||token!==undefined&&token===state.token||clock.frameId>0&&state.frame===clock.frameId)return 0;
 state.frame=clock.frameId;
 if(token!==undefined)state.token=token;
 const elapsed=Math.min(limit,Math.max(delta,Number.isFinite(raw)?raw:0));
 state.seconds+=elapsed;
 return elapsed;
}
export function stepHumanTime(dt,step){
 const {maxElapsed,maxStep}=CORE_POLICY.humanTime;
 let left=Number.isFinite(dt)?Math.max(0,Math.min(dt,maxElapsed)):0,count=0;
 do{
  const part=Math.min(left,maxStep);
  left-=part;count++;
  if(step(part,left)===false)break;
 }while(left>1e-9);
 return count;
}

/* อัตราแสดงผู้ฅนที่โป๊ะเท่านั้น คงเกณฑ์ระยะเดิมของแต่ละสถานะ */
export function pierHumanRate(port,distanceSq){
 const {near,mid,far}=CORE_POLICY.rates.pier;
 const group=port.crowd;
 if(port.ashore||group&&(group.walkTime<31||group.retreat!=null))return distanceSq<1600?near:mid;
 if(distanceSq<900)return group?near:mid;
 return distanceSq<2500&&group?mid:far;
}

/* ระบบกู้คืนภาวะติดขัดส่วนกลางแบบ Event-Driven ใช้ร่วมกันทุกประเภทออบเจ็กต์เคลื่อนที่ (ไม่เพิ่ม Timer/Loop) */
export function createRecoveryCore(maxLog=128){
 const obstructions=new Map(),logMap=new Map(),logList=[];
 const prune=now=>{
  if(!Number.isFinite(now))return;
  for(const[k,o]of obstructions)if(o.expiresAt<=now)obstructions.delete(k);
 };
 function report(ev){
  if(!ev||!ev.domain||!ev.reason)return null;
  const now=Number.isFinite(ev.simTime)?ev.simTime:coreScheduler.clock.simTime;
  prune(now);
  const key=[ev.domain,ev.module||"",ev.reason,ev.gate||"",ev.obstructionKey||""].join("|");
  let rec=logMap.get(key);
  if(rec){
   rec.count++;rec.lastSimTime=now;rec.lastActorId=ev.actorId??rec.lastActorId;
   rec.lastState=ev.state||rec.lastState;rec.lastAction=ev.action||rec.lastAction;
   rec.lastResult=ev.result||rec.lastResult;rec.maxStuckSec=Math.max(rec.maxStuckSec,Number(ev.stuckSec)||0);
   if(Number.isFinite(ev.x)&&Number.isFinite(ev.z)){rec.x=+ev.x.toFixed(3);rec.z=+ev.z.toFixed(3)}
  }else{
   rec={
    key,domain:ev.domain,module:ev.module||"",reason:ev.reason,gate:ev.gate||"",
    obstructionKey:ev.obstructionKey||null,count:1,firstSimTime:now,lastSimTime:now,
    lastActorId:ev.actorId??null,lastState:ev.state||"",lastAction:ev.action||"",
    lastResult:ev.result||"",maxStuckSec:Number(ev.stuckSec)||0,
    x:Number.isFinite(ev.x)?+ev.x.toFixed(3):null,z:Number.isFinite(ev.z)?+ev.z.toFixed(3):null
   };
   logMap.set(key,rec);logList.push(rec);
   if(logList.length>maxLog){const old=logList.shift();if(old)logMap.delete(old.key)}
  }
  if(ev.obstructionKey&&Number(ev.obstructionTtl)>0){
   const prev=obstructions.get(ev.obstructionKey);
   const ttl=Math.max(1,Number(ev.obstructionTtl));
   obstructions.set(ev.obstructionKey,{
    key:ev.obstructionKey,domain:ev.domain,
    x:Number.isFinite(ev.x)?ev.x:prev?.x??0,z:Number.isFinite(ev.z)?ev.z:prev?.z??0,
    r:Number.isFinite(ev.obstructionRadius)?ev.obstructionRadius:prev?.r??.5,
    reason:ev.reason,gate:ev.gate||"",reportedAt:now,expiresAt:now+ttl,
    hits:(prev?.hits||0)+1
   });
  }
  return rec;
 }
 function hasObstruction(key,now=coreScheduler.clock.simTime){
  if(!key)return!1;
  const o=obstructions.get(key);
  if(!o)return!1;
  if(Number.isFinite(now)&&o.expiresAt<=now){obstructions.delete(key);return!1}
  return!0;
 }
 function isNearObstruction(domain,x,z,now=coreScheduler.clock.simTime){
  if(!obstructions.size||!Number.isFinite(x)||!Number.isFinite(z))return null;
  for(const[k,o]of obstructions){
   if(Number.isFinite(now)&&o.expiresAt<=now){obstructions.delete(k);continue}
   if(domain&&o.domain!==domain)continue;
   if((o.x-x)**2+(o.z-z)**2<=o.r*o.r)return o;
  }
  return null;
 }
 function clearObstruction(key){return key?obstructions.delete(key):!1}
 function clearAll(){obstructions.clear();logMap.clear();logList.length=0}
 return{
  report,hasObstruction,isNearObstruction,clearObstruction,clearAll,
  getLog:()=>logList.map(r=>({...r})),
  getObstructions:(now=coreScheduler.clock.simTime)=>{prune(now);return Array.from(obstructions.values(),o=>({...o}))},
  stats:()=>({logEntries:logList.length,activeObstructions:obstructions.size})
 };
}
export const coreRecovery=createRecoveryCore();