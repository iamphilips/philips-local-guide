import{CORE_POLICY,coreSpatial,coreRecovery,createHumanClock,humanElapsed,stepHumanTime}from"./เขตควบคุมพื้นที่.js";
import{HUMAN_STRIDE,createHumanPose,evalMarketHumanPose,marketSample,MARKET_TIMING,BALL_PIT_MOTION,bpDeformCap}from"./ระบบแอนิเมชั่น.js";
import{registerBalloonZone}from"./ระบบลูกโป่ง.js";
import{humans,agent,activate,cancel,think,talk,talkGroup,lineUp,marketQueueIndex,beginMarketVisit,leaveMarketLine,level,smoothTurn,crowdBudget,HUMAN_BODY_ENVELOPE,getHumanPoseEnvelope,humanObbSignedDist,humanSegment,sweptHumanObbClear}from"./ระบบผู้คน.js";
import{shuffle,buildMarketCore,marketCurb,closestCurb}from"./ระบบตลาด.js";

/* ระบบการเดินตลาดส่วนกลาง: ประตูเข้า-ออกสองทิศทางหัว-ท้าย, การเดินแบบวางแผนล่วงหน้า, กลุ่มผู้ฅน, แม่ค้าประจำ 100% และ Adaptive Human Intelligence ตามนโยบายกลาง */

const BODY_RADIUS=HUMAN_BODY_ENVELOPE.standing.hx*HUMAN_BODY_ENVELOPE.marketMaxScale;
const WALK_SPEED_BASE=.22;
const FADE_RATE=1.45; /* เฟดร่างกายภายนอกเขตตลาดอย่างนุ่มนวล (~0.69 วิ ต่างจากของถือ 0.4 วิ) */
const HARD_MARGIN=HUMAN_BODY_ENVELOPE.hardMargin,SOFT_MARGIN=HUMAN_BODY_ENVELOPE.softMargin;
const WALK_STRIDE_VIS=HUMAN_STRIDE,WALK_STRIDE_CHILD=HUMAN_STRIDE;

// ตารางและเฟดกลางร่วมทุกตลาด เวลาเปิดอิงฉากเดิม วันอิงเวลาไทย
const MARKET_FADE_SECONDS=MARKET_TIMING.fade;
export function scheduled(cfg,mode,now=Date.now()){
 const thai=now+25200000,day=(Math.floor(thai/86400000)+4)%7;
 const minute=Math.floor(thai/60000)%1440;
 if(!cfg.implement)return false;
 const evening=mode==="golden"||mode==="night";
 switch(cfg.schedule){
 case "daily":return true;
 case "sunday_morning":return mode==="morning";
 case "thursday_evening":return day===4&&evening;
 case "existing_golden_night":return evening;
 default:return false;
 }
}
export function createMarketWalk(market,cfg,p={}){
const THREE=p.THREE;
const{
marketId,root,rngBehav,rngGroup,totalLen,edgeOff,
sampleAt,tangentAt,sampleRoadS,tangentRoadS,groundY,xform,
finalStalls,groundObstacles,gateways,ballPit,bpData,bpKidVecs,bounceUniforms,
boundCenter,boundRadius
}=market;

const pick=(arr)=>arr[Math.floor(rngBehav()*arr.length)%arr.length];
const randRange=(a,b)=>a+(b-a)*rngBehav();

/* 1. สร้างเส้นทางเดินปลอดภัยแบบ Swept-Disk 2 ช่องหลัก (ซ้าย/ขวา) + จุดข้ามฝั่งที่ผ่านการตรวจสิ่งกีดขวางจริง */
const segClear=(ax,az,bx,bz,rad)=>{
const d=Math.hypot(bx-ax,bz-az),steps=Math.max(2,Math.ceil(d/.08));
for(let k=0;k<=steps;k++){
const t=k/steps,px=ax+(bx-ax)*t,pz=az+(bz-az)*t;
for(let i=0;i<groundObstacles.length;i++){
const o=groundObstacles[i];
const dx=px-o.x,dz=pz-o.z;
const lx=dx*o.rx+dz*o.rz,lz=dx*o.tx+dz*o.tz;
if(Math.abs(lx)<o.hw+rad&&Math.abs(lz)<o.hl+rad)return!1;
}
}
return!0;
};
const pointClear=(px,pz,rad)=>{
for(let i=0;i<groundObstacles.length;i++){
const o=groundObstacles[i];
const dx=px-o.x,dz=pz-o.z;
const lx=dx*o.rx+dz*o.rz,lz=dx*o.tx+dz*o.tz;
if(Math.abs(lx)<o.hw+rad&&Math.abs(lz)<o.hl+rad)return!1;
}
return!0;
};

/* กราฟทางเดินใช้ร่วมกันตามแนวโค้งจริง อ่านตำแหน่งครั้งเดียวและใช้ scratch ระหว่างเดิน */
/* ต้องมีระยะสำหรับสมาชิกท้ายกลุ่มที่ยังไม่ผ่านจุดเฟดด้วย */
const margin=Math.max(.8,Math.max(-gateways.head.externalSpawnS,gateways.tail.externalSpawnS-totalLen)+.8);
const count=Math.ceil((totalLen+2*margin)/.055),track=new Float32Array((count+1)*4),step=(totalLen+2*margin)/count;
for(let i=0;i<=count;i++){
 const s=i*step-margin,q=sampleRoadS(s),t=tangentRoadS(s);
 track.set([q.x,q.z,t.z,-t.x],4*i)
}
const aim=new THREE.Vector3,aux=new THREE.Vector3,tmp=new THREE.Vector3;
function locate(s,l,out){
 const q=Math.max(0,Math.min(count,(s+margin)/step)),i=Math.min(count-1,Math.floor(q)),a=i*4,f=q-i;
 out.x=(track[a]+l*track[a+2])*(1-f)+(track[a+4]+l*track[a+6])*f;
 out.z=(track[a+1]+l*track[a+3])*(1-f)+(track[a+5]+l*track[a+7])*f;
 return out;
}
const rad=BODY_RADIUS+.009;
const inMouth=s=>market.gaps.some(g=>s>g.lo-rad&&s<g.hi+rad);
const laneBase=.333;
const start=gateways.head.externalSpawnS,end=gateways.tail.externalSpawnS;
function lane(s,dir){
 const d=dir>0?0:1,k=Math.min(count-1,Math.max(0,Math.floor((s+margin)/step)));
 const f=Math.max(0,Math.min(1,(s+margin)/step-k));
 return lanes[d][k]*(1-f)+lanes[d][k+1]*f;
}
const lanes=[new Float32Array(count+1),new Float32Array(count+1)];
if(!market.areaWalkGraph)for(let k=0;k<=count;k++)for(let i=0;i<2;i++){
 const s=k*step-margin,sign=i?1:-1;
 let found=false;
 for(let j=0;j<15;j++){
  const lat=sign*(laneBase+(j%2?-1:1)*Math.ceil(j/2)*.009);
  locate(s,lat,aim);
  if(!pointClear(aim.x,aim.z,rad))continue;
  if(k){locate(s-step,lanes[i][k-1],aux);if(!segClear(aim.x,aim.z,aux.x,aux.z,rad))continue}
  lanes[i][k]=lat;found=true;break;
 }
 if(!found)return {status:"BLOCKED",reason:"BLOCKED_MARKET_LANE "+s};
}
/* ตรวจตลอดเส้น ไม่เลือกเลนที่ทุกตัวเลือกถูกปิด */
const crossings=[],locks=[];
if(!market.areaWalkGraph)for(let s=1.45;s<totalLen-1.45;s+=step){
 if(inMouth(s)||ballPit&&Math.abs(s-ballPit.s)<ballPit.size*.6)continue;
 locate(s,lane(s,1),aim);locate(s,lane(s,-1),aux);
 if(segClear(aim.x,aim.z,aux.x,aux.z,rad+.055))crossings.push(s)
}

const vendorStalls=(cfg.interiorVendors&&Array.isArray(market.interiorStalls)&&market.interiorStalls.length)?[...finalStalls,...market.interiorStalls.filter(s=>s.vendorAnchor)]:finalStalls;
const vendorCount=vendorStalls.length;
const childCount=ballPit?(3+Math.floor(rngBehav()*3)):0;
const maxVisitors=(market.areaWalkGraph&&(marketId==="thursday_klongthom"||cfg.layoutMode==="roadside_hall"))?Math.max(8,Math.min(24,Number.isFinite(cfg.visitorPoolMax)?cfg.visitorPoolMax:16)):Math.max(24,Math.min(48,Number.isFinite(cfg.visitorPoolMax)?cfg.visitorPoolMax:38));
const unregisterZone=registerBalloonZone(market);
const totalPool=vendorCount+childCount+maxVisitors;
const pool=humans(THREE,root,cfg.poolName||"ผู้ฅนถนนคนเดิน",totalPool,0,7);

const agents=[];
const owners=[];
const vendorOwners=[];
const childOwners=[];
const visitorOwners=[];
let nextAgentId=1;

/* แม่ค้าประจำ 100% (แผงภายนอก + แผงภายในเมื่อเปิดใช้ interiorVendors จาก factory กลางเดิม) */
for(let i=0;i<vendorCount;i++){
const st=vendorStalls[i],va=st.vendorAnchor;
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="vendor";ag.market=true;ag.seated=!!va.seated;
ag.pos={x:va.x,y:va.y,z:va.z};
ag.heading=va.yaw;
ag.seed=market.seed;
const ow={
kind:"vendor",ag,stall:st,stallId:st.stallId,
x:va.x,y:va.seated?va.seatTopWorld-.118*.42:va.y,z:va.z,yaw:va.yaw,seated:va.seated,stoolY:va.stoolY,
ps:.42,alpha:0,gait:0,shiftT:rngBehav()*6.28,
lookTurn:0
};
agents.push(ag);owners.push(ow);vendorOwners.push(ow);
st.vendorOwner=ow;
if(va.seated){
 const fx=va.x+Math.sin(va.yaw)*.1584*ow.ps,fz=va.z+Math.cos(va.yaw)*.1584*ow.ps;
 ag.footDelta=(groundY(fx,fz)-ow.y)/ow.ps;
}

}

/* วัดความกว้างที่เบี่ยงได้จริงครั้งเดียว แล้วไล่ระดับทั้งก่อนและหลังแผง */
const widths=Array.from({length:4},()=>new Float32Array(count+1));
for(let j=0;j<4;j++){
 const w=widths[j],path=lanes[j>>1];
 for(let k=0;k<=count;k++){
  for(let a=1;a<=7;a++){
   locate(k*step-margin,path[k]+(j%2?1:-1)*a*.022,aux);
   if(!pointClear(aux.x,aux.z,rad+.012)||vendorOwners.some(q=>(q.x-aux.x)**2+(q.z-aux.z)**2<.17**2))break;
   w[k]=a/7;
  }
 }
 for(let k=1;k<=count;k++)w[k]=Math.min(w[k],w[k-1]+.145);
 for(let k=count-1;k>=0;k--)w[k]=Math.min(w[k],w[k+1]+.145);
}
function width(s,dir,wish){
 const k=Math.min(count-1,Math.max(0,(s+margin)/step)),i=k|0;
 const w=widths[(dir>0?0:2)+(wish>0?1:0)];
 return w[i]+(w[i+1]-w[i])*(k-i);
}

/* เด็กเล่นบ้านลม 3-5 ฅน (คงพฤติกรรม 9 สถานะเดิมที่ผ่านตรวจรับแล้ว) */
for(let i=0;i<childCount;i++){
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="child";
ag.pos={x:bpData.bx,y:bpData.by,z:bpData.bz};
ag.seed=market.seed;
const ow={
kind:"child",ag,
state:i<2?"play":i===2?"climb":i===3?"approach":"cooldown",
stateT:rngBehav()*1.6,targetAge:0,
lx:(rngBehav()-.5)*(bpData.S*.38),lz:(rngBehav()-.5)*(bpData.S*.38),
tx:0,tz:0,ly:bpData.floorT,
x:bpData.bx,y:bpData.by+bpData.floorT,z:bpData.bz,
yaw:rngBehav()*6.28,ps:.28+.04*rngBehav(),
alpha:0,gait:0,sit:0,slideProg:0,slideZ:bpData.slideZCenter,
slideRes:null,stepIdx:0,waitSlideT:0,cooldownDur:2.5+rngBehav()*4,
imp:0,avoid:0,stalled:0,detour:1,bestD:Infinity
};
agents.push(ag);owners.push(ow);childOwners.push(ow);
ow.roundIdx=0;ow.rounds=Array.from({length:4},(_,j)=>({
 x:bpData.frontX+.21+.17*rngBehav(),z:((i+2*j)%5-2)*.17+(rngBehav()-.5)*.035,slide:bpData.slideZCenter+(rngBehav()-.5)*(bpData.slide85-.20),
 play:4.5+3*rngBehav(),exit:j===3,cool:3+5*rngBehav()
}));
nextRound(ow);
ow.state="play";ow.lx=bpData.frontX+.14+.22*Math.floor(i/4);ow.lz=(i%4-1.5)*.23;

}

/* จองพูลล่วงหน้า แยกการเตรียมกลุ่มเริ่มต้นออกจากประตูภายนอก */
for(let i=0;i<maxVisitors;i++){
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="visitor";ag.market=true;
ag.pos=new THREE.Vector3;
const ow={
kind:"visitor",ag,
gateState:"INACTIVE",
originGate:null,
groupId:0,groupType:"solo",groupMembers:null,
itinerary:null,stepIdx:0,
lane:0,s:0,lat:0,dir:1,
x:0,y:0,z:0,rx:0,ry:0,rz:0,
yaw:0,speed:0,maxSpeed:WALK_SPEED_BASE,
ps:HUMAN_BODY_ENVELOPE.marketMaxScale-.05*(1-rngBehav()),alpha:0,gait:0,
dwellT:0,targetStall:null,stuckT:0,lastS:0,
turning:!1,turnTargetLane:0,turnTargetDir:1
};
agents.push(ag);owners.push(ow);visitorOwners.push(ow);
}

/* ลงทะเบียนงบฝูงชนส่วนกลาง 1 ครั้งต่อ marketId */
const minProtected=vendorCount+childCount;
crowdBudget.register(marketId,{base:totalPool,min:minProtected});

/* ตัวนับสถิติและตรวจรับเกตเวย์/การเดิน */
const metrics={
turns:0,preloaded:0,headAdmissions:0,tailAdmissions:0,
headExits:0,tailExits:0,
originExitViolations:0,
midMarketFadeViolations:0,
soloTalkViolations:0,
snapTurnViolations:0,
maxActiveChildren:0,
maxBounceRatio:0,
decisionTicksByTier:[0,0,0],
groupCounts:{solo:0,couple:0,friends:0,family:0},
pairBroadChecks:0,pairNarrowChecks:0,replanCount:0,deadlockRecoveries:0,
overlapRecoveries:0,catchUpSteps:0,catchUpDebtSec:0,maxCatchUpSec:0
};

/* 3. วางแผนการเดินแบบ Destination-Based Browsing 1 ครั้งนอกตลาดก่อนเข้า */
let nextGroupId=1;
const pickGroupType=()=>{
const r=rngGroup();
/* คู่รักมากที่สุด รองลงมาเดี่ยวและกลุ่มเพื่อน และครอบครัวน้อยที่สุด (ตามลำดับเชิงคุณภาพที่กำหนด) */
return r<.44?"couple":r<.70?"solo":r<.92?"friends":"family";
};
const groupSizeOf=(type)=>type==="solo"?1:type==="couple"?2:type==="friends"?3:Math.min(4,3+(rngGroup()<.4?1:0));

/* ทางไป-กลับกำหนดครั้งเดียวต่อกลุ่ม ใช้ช่องว่างที่ผ่านการตรวจเท่านั้น */
const free=[],members=[],ordered=[],spatialBuf=[];
const pairStats={broad:0,narrow:0},sweepOut={clear:!0,minSigned:Infinity,t:0};
const candEnv={hx:0,hz:0,cz:0,boundR:0},probeEnv={hx:0,hz:0,cz:0,boundR:0};
const segA={x0:0,z0:0,yaw0:0,hx0:0,hz0:0,cz0:0,r0:0,x1:0,z1:0,yaw1:0,hx1:0,hz1:0,cz1:0,r1:0};
const segB={x0:0,z0:0,yaw0:0,hx0:0,hz0:0,cz0:0,r0:0,x1:0,z1:0,yaw1:0,hx1:0,hz1:0,cz1:0,r1:0};
let stepEpoch=0;
for(let i=0;i<owners.length;i++){
 owners[i].index=i;
 owners[i]._display={};
 owners[i]._env={hx:0,hz:0,cz:0,boundR:0};
 owners[i]._se={hx:0,hz:0,cz:0,boundR:0};
 owners[i]._pe={hx:0,hz:0,cz:0,boundR:0};
 owners[i]._inSpatial=!1;
 owners[i]._resolved=0;
}
const pedId=v=>"ped:"+marketId+":"+v.ag.id;
function actorStride(v,moving){
 if(v.kind==="vendor")return 0;
 if(v.kind==="child")return moving||v._moving?WALK_STRIDE_CHILD:0;
 return WALK_STRIDE_VIS;
}
function actorSit(v){return v.seated?1:(v.sit||0)}
function copyEnv(dst,src){dst.hx=src.hx;dst.hz=src.hz;dst.cz=src.cz;dst.boundR=src.boundR;return dst}
function previewTurn(curYaw,targetYaw,dt,maxRate=2*Math.PI/3){
 const c=Number.isFinite(curYaw)?curYaw:targetYaw;
 const d=Math.atan2(Math.sin(targetYaw-c),Math.cos(targetYaw-c));
 const u=Math.max(0,maxRate)*Math.max(0,dt||0);
 return c+Math.max(-u,Math.min(u,d));
}
function syncPedSpatial(v,prevX=v.x,prevZ=v.z){
 v._scope=marketId;
 const e=getHumanPoseEnvelope(v.ps,actorStride(v,!1),actorSit(v),v._env);
 coreSpatial.upsert(pedId(v),{domain:"pedestrian",x:v.x,y:v.y,z:v.z,prevX,prevZ,r:e.boundR,data:v});
 v._inSpatial=!0;
}
function removePedSpatial(v){
 if(v._inSpatial){coreSpatial.remove(pedId(v));v._inSpatial=!1}
}
function snapshotActor(v){
 v._sx=v.x;v._sz=v.z;v._sy=v.y;v._syaw=v.yaw;
 getHumanPoseEnvelope(v.ps,actorStride(v,!1),actorSit(v),v._se);
 v._px=v.x;v._pz=v.z;v._py=v.y;v._pyaw=v.yaw;
 copyEnv(v._pe,v._se);
 v._correction=false;v._resolved=0;v._commitMove=!1;v._commitRelease=!1;
 syncPedSpatial(v,v.x,v.z);
}
/* ตรวจจุดว่างด้วยกรอบตัวละครจริงผ่าน coreSpatial ส่วนกลาง (ใช้ตอนปล่อยเข้าตลาดและตรวจทางเลี้ยว) */
function occupiedBy(v,x,z,spacing=.15,advanceS=NaN,yaw=0,ps=HUMAN_BODY_ENVELOPE.marketMaxScale){
 const e=v?getHumanPoseEnvelope(v.ps,actorStride(v,!0),actorSit(v),probeEnv):getHumanPoseEnvelope(ps,WALK_STRIDE_VIS,0,probeEnv);
 const yw=v?v.yaw:yaw,ax=v?v.x:x,az=v?v.z:z;
 const pad=e.boundR+.28+Math.max(SOFT_MARGIN,spacing);
 const hits=coreSpatial.queryBounds(Math.min(ax,x)-pad,Math.min(az,z)-pad,Math.max(ax,x)+pad,Math.max(az,z)+pad,"pedestrian",spatialBuf);
 segA.x0=ax;segA.z0=az;segA.yaw0=yw;segA.hx0=e.hx;segA.hz0=e.hz;segA.cz0=e.cz;segA.r0=e.boundR;
 segA.x1=x;segA.z1=z;segA.yaw1=yw;segA.hx1=e.hx;segA.hz1=e.hz;segA.cz1=e.cz;segA.r1=e.boundR;
 const minMargin=Math.max(HARD_MARGIN,v?HARD_MARGIN:SOFT_MARGIN);
 for(let i=0;i<hits.length;i++){
  const u=hits[i].data;
  if(!u||u===v)continue;
  if(u.kind==="visitor"&&!u.ag.active)continue;
  if(u.kind==="child"&&u.alpha<=.01)continue;
  if(v&&Math.abs(v.y-u.y)>.25)continue;
  if(v&&u._scope===marketId&&Number.isFinite(advanceS)&&u.kind==="visitor"&&u.dir===v.dir&&!u.turning&&
   Math.abs((u.lat||0)-(v.lat||0))<.14&&(u.s-v.s)*v.dir>0&&(u.s-advanceS)*v.dir<HUMAN_BODY_ENVELOPE.standing.hx*(v.ps+u.ps)+SOFT_MARGIN)return u;
  const ue=getHumanPoseEnvelope(u.ps,actorStride(u,!1),actorSit(u),candEnv);
  segB.x0=u.x;segB.z0=u.z;segB.yaw0=u.yaw;segB.hx0=ue.hx;segB.hz0=ue.hz;segB.cz0=ue.cz;segB.r0=ue.boundR;
  segB.x1=u.x;segB.z1=u.z;segB.yaw1=u.yaw;segB.hx1=ue.hx;segB.hz1=ue.hz;segB.cz1=ue.cz;segB.r1=ue.boundR;
  if(!sweptHumanObbClear(segA,segB,minMargin,pairStats,sweepOut)){
   metrics.pairBroadChecks=pairStats.broad;metrics.pairNarrowChecks=pairStats.narrow;
   return u;
  }
 }
 metrics.pairBroadChecks=pairStats.broad;metrics.pairNarrowChecks=pairStats.narrow;
 return null;
}
/* ตรวจการชนแบบต่อเนื่องสัมพัทธ์กับสแนปช็อตและเส้นทางที่ยืนยันแล้วในรอบเดียวกัน (ไม่ขึ้นกับลำดับอาเรย์) */
function sweptClearFor(v,x1,z1,yaw1,moving,margin,advanceS=NaN){
 const e1=getHumanPoseEnvelope(v.ps,actorStride(v,moving),actorSit(v),candEnv);
 segA.x0=v._sx;segA.z0=v._sz;segA.yaw0=v._syaw;
 segA.hx0=v._se.hx;segA.hz0=v._se.hz;segA.cz0=v._se.cz;segA.r0=v._se.boundR;
 segA.x1=x1;segA.z1=z1;segA.yaw1=yaw1;
 segA.hx1=e1.hx;segA.hz1=e1.hz;segA.cz1=e1.cz;segA.r1=e1.boundR;
 const pad=Math.max(segA.r0,segA.r1)+.32+margin;
 const hits=coreSpatial.queryBounds(Math.min(segA.x0,x1)-pad,Math.min(segA.z0,z1)-pad,Math.max(segA.x0,x1)+pad,Math.max(segA.z0,z1)+pad,"pedestrian",spatialBuf);
 for(let i=0;i<hits.length;i++){
  const u=hits[i].data;
  if(!u||u===v)continue;
  if(u.kind==="visitor"&&!u.ag.active)continue;
  if(u.kind==="child"&&u.alpha<=.01)continue;
  if(Math.abs(v._sy-u.y)>.25)continue;
  if(u._scope===marketId&&Number.isFinite(advanceS)&&u.kind==="visitor"&&u.dir===v.dir&&!u.turning&&
   Math.abs((u.lat||0)-(v.lat||0))<.14&&(u.s-v.s)*v.dir>0&&(u.s-advanceS)*v.dir<HUMAN_BODY_ENVELOPE.standing.hx*(v.ps+u.ps)+SOFT_MARGIN)return u;
  const hasSnap=u._scope===marketId&&u._se&&Number.isFinite(u._sx);
  const ux0=hasSnap?u._sx:u.x,uz0=hasSnap?u._sz:u.z,uy0=hasSnap?u._syaw:u.yaw;
  const ue0=hasSnap?u._se:getHumanPoseEnvelope(u.ps,actorStride(u,!1),actorSit(u),probeEnv);
  const res=hasSnap&&u._resolved===stepEpoch;
  const ux1=res?u._px:ux0,uz1=res?u._pz:uz0,uy1=res?u._pyaw:uy0;
  const ue1=res?u._pe:ue0;
  segB.x0=ux0;segB.z0=uz0;segB.yaw0=uy0;segB.hx0=ue0.hx;segB.hz0=ue0.hz;segB.cz0=ue0.cz;segB.r0=ue0.boundR;
  segB.x1=ux1;segB.z1=uz1;segB.yaw1=uy1;segB.hx1=ue1.hx;segB.hz1=ue1.hz;segB.cz1=ue1.cz;segB.r1=ue1.boundR;
  if(u.kind==="child"&&hasSnap)childSegment(u);
  // สำรองวงหมุนเมื่อเดินเข้าหากัน ให้ทั้งคู่เปลี่ยนทิศได้ก่อนกรอบติดกัน
  if(moving&&u.kind==="visitor"){
   const gap=HUMAN_BODY_ENVELOPE.walking.maxR*(v.ps+u.ps)+margin;
   const d1=(x1-ux1)**2+(z1-uz1)**2;
   if(d1<gap*gap&&d1<(v._sx-ux0)**2+(v._sz-uz0)**2&&v.stuckT<=.45)return u;
  }
  const sd0=humanObbSignedDist(segA.x0,segA.z0,segA.yaw0,segA.hx0,segA.hz0,segA.cz0,segB.x0,segB.z0,segB.yaw0,segB.hx0,segB.hz0,segB.cz0);
  if(sd0<HARD_MARGIN){
   /* กรณีซ้อนทับอยู่ก่อนแล้ว อนุญาตเฉพาะการก้าวที่เพิ่มระยะห่างออกด้านนอกอย่างเคร่งครัด */
   const sd1=humanObbSignedDist(segA.x1,segA.z1,segA.yaw1,segA.hx1,segA.hz1,segA.cz1,segB.x1,segB.z1,segB.yaw1,segB.hx1,segB.hz1,segB.cz1);
   const sdm=humanObbSignedDist(.5*(segA.x0+segA.x1),.5*(segA.z0+segA.z1),segA.yaw1,.5*(segA.hx0+segA.hx1),.5*(segA.hz0+segA.hz1),.5*(segA.cz0+segA.cz1),.5*(segB.x0+segB.x1),.5*(segB.z0+segB.z1),segB.yaw1,.5*(segB.hx0+segB.hx1),.5*(segB.hz0+segB.hz1),.5*(segB.cz0+segB.cz1));
   pairStats.broad++;pairStats.narrow++;
   if(!(sd1>sd0+1e-4&&sdm>=sd0-1e-4)){
    metrics.pairBroadChecks=pairStats.broad;metrics.pairNarrowChecks=pairStats.narrow;
    return u;
   }
   continue;
  }
  if(!sweptHumanObbClear(segA,segB,margin,pairStats,sweepOut)){
   metrics.pairBroadChecks=pairStats.broad;metrics.pairNarrowChecks=pairStats.narrow;
   return u;
  }
 }
 metrics.pairBroadChecks=pairStats.broad;metrics.pairNarrowChecks=pairStats.narrow;
 return null;
}
/* คลายการซ้อนทับที่มีอยู่ก่อนแล้วอย่างปลอดภัยโดยก้าวออกด้านนอกทีละน้อย ไม่วาร์ปและไม่ดันทะลุสิ่งกีดขวาง */
function linkY(v,x,z){
 const b=v.walkNodes[v.linkIndex],a=v.walkNodes[v.linkIndex-v.linkDir];
 const dx=b.x-a.x,dz=b.z-a.z;
 const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
 return a.y+(b.y-a.y)*t;
}
function linkClear(v,x,z){
 if(!v.link)return true;
 const b=v.walkNodes[v.linkIndex],a=v.walkNodes[v.linkIndex-v.linkDir];
 const dx=b.x-a.x,dz=b.z-a.z;
 const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
 if(Math.hypot(x-a.x-t*dx,z-a.z-t*dz)>BODY_RADIUS*2+SOFT_MARGIN)return false;
 return v.link.check.every(m=>m.segClear(v._sx,v._sz,x,z,rad));
}
function tryOverlapRecovery(v,dt){
 const pad=v._se.boundR+.32+HARD_MARGIN;
 const hits=coreSpatial.queryBounds(v._sx-pad,v._sz-pad,v._sx+pad,v._sz+pad,"pedestrian",spatialBuf);
 let pushX=0,pushZ=0,found=!1;
 for(let i=0;i<hits.length;i++){
  const u=hits[i].data;
  if(!u||u===v||(u.kind==="visitor"&&!u.ag.active)||(u.kind==="child"&&u.alpha<=.01)||Math.abs(v._sy-u.y)>.25)continue;
  const hasSnap=u._scope===marketId&&u._se&&Number.isFinite(u._sx);
  const ux=hasSnap?u._sx:u.x,uz=hasSnap?u._sz:u.z,uy=hasSnap?u._syaw:u.yaw;
  const ue=hasSnap?u._se:getHumanPoseEnvelope(u.ps,actorStride(u,!1),actorSit(u),probeEnv);
  const sd=humanObbSignedDist(v._sx,v._sz,v._syaw,v._se.hx,v._se.hz,v._se.cz,ux,uz,uy,ue.hx,ue.hz,ue.cz);
  if(sd<HARD_MARGIN){
   found=!0;
   let dx=v._sx-ux,dz=v._sz-uz,len=Math.hypot(dx,dz);
   if(len<1e-5){const a=(v.ag.id*1.6180339)%6.283;dx=Math.cos(a);dz=Math.sin(a);len=1}
   pushX+=dx/len;pushZ+=dz/len;
  }
 }
 if(!found)return!1;
 const plen=Math.hypot(pushX,pushZ);
 if(plen<1e-5)return!1;
 pushX/=plen;pushZ/=plen;
 const maxStep=Math.min(.045,(v.walkSpd||v.maxSpeed||WALK_SPEED_BASE)*dt);
 const angles=[0,.45,-.45,.9,-.9,1.35,-1.35];
 for(const ang of angles){
  const c=Math.cos(ang),s=Math.sin(ang);
  const nx=pushX*c-pushZ*s,nz=pushX*s+pushZ*c;
  for(const frac of[1,.6,.3]){
   const tx=v._sx+nx*maxStep*frac,tz=v._sz+nz*maxStep*frac;
   if(!linkClear(v,tx,tz)||!pointClear(tx,tz,BODY_RADIUS)||!segClear(v._sx,v._sz,tx,tz,BODY_RADIUS))continue;
   if(!sweptClearFor(v,tx,tz,v._syaw,!1,HARD_MARGIN,NaN)){
    v._px=tx;v._pz=tz;v._py=v.link?linkY(v,tx,tz):groundY(tx,tz);v._pyaw=v._syaw;
    getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);
    v._commitMove=v._correction=!0;metrics.overlapRecoveries++;
    return!0;
   }
  }
 }
 return!1;
}
const inside=(s,a,b)=>s>Math.min(a,b)&&s<Math.max(a,b);

/* ขณะประตูแน่นให้รอในพูล ไม่ตั้งแถวบนถนน */
let pending=null,initial=true,nextEntry=0;
function clearEntry(side){
 const gate=gateways[side];
 for(const v of ordered){
  const d=(v.s-gate.lastObstacleS)*gate.dir;
  if((v.leg&&d<1.35)||(d<1.33&&(v.turning||!v.leg&&v.dir!==gate.dir))||(d<.85&&(v.stuckT>.25||v.dir===gate.dir)))return false;
 }
 return true
}
function intention(max){
 const type=pickGroupType(),size=Math.min(max,groupSizeOf(type));
 let head=0,tail=0;
 for(const v of visitorOwners)if(v.ag.active)v.originGate==="head"?head++:tail++;
 let origin=rngBehav()<(head<tail?.68:head>tail?.32:.5)?"head":"tail";
 if(!clearEntry(origin))origin=origin==="head"?"tail":"head";
 const dir=gateways[origin].dir,other=dir>0?gateways.tail:gateways.head;
 const endTurn=other.lastObstacleS+dir*.38;
 const groupType=size===1?"solo":type;
 const group={id:nextGroupId++,origin,dir,groupType,size,bend:endTurn,turn:"end",endTurn,pace:WALK_SPEED_BASE*(.85+.37*rngBehav()),members:[],spread:.28+.10*rngBehav()};
 // เลือกทางกลับและช่องสำรองล่วงหน้าตามพื้นที่ว่างจริง ไม่สุ่มใหม่ระหว่างเดิน
 if(!crossings.length||groupType==="family"||rngBehav()<.1)return group;
 const first=dir>0?Math.min(pick(crossings),pick(crossings)):Math.max(pick(crossings),pick(crossings)),choices=[first];
 for(let i=0;i<12;i++){
  const b=pick(crossings);
  if((b-first)*dir>0&&choices.every(x=>Math.abs(x-b)>.52))choices.push(b);
 }
 choices.sort((a,b)=>(a-b)*dir);
 let route=group;
 for(let i=choices.length-1;i>=0;i--)route={...group,bend:choices[i],turn:"cross",fallback:route};
 return route;
}
function makePlan(v,g,index){
 const steps=[],entrance=gateways[g.origin],d=g.dir;
 const from=entrance.externalSpawnS,to=g.bend;
 for(let leg=0;leg<2;leg++){
  const dir=leg?-d:d,lo=leg?to:from,hi=leg?from:to;
  const candidates=finalStalls.filter(st=>inside(st.s,lo,hi)&&!inMouth(st.s)&&Math.abs(st.s-to)>.48&&
   (st.side===-dir&&st.row!=="center"||st.row==="center"&&st.side===dir));
  if(candidates.length){
   const dest=pick(candidates);
   const leader=index>0?g.members[0]?.itinerary?.find(a=>a.leg===leg&&a.stall):null;
   const st=leader&&candidates.includes(leader.stall)?leader.stall:dest;
   steps.push({leg,s:st.s,stall:st,act:"look",duration:.75+v.ag.trait*.32+1.35*rngBehav()});
  }
  if(candidates.length>3&&rngBehav()<.42){
   const extra=pick(candidates);
   if(Math.abs(extra.s-steps.at(-1).s)>1.1)steps.push({leg,s:extra.s,stall:extra,act:"look",duration:.6+rngBehav()})
  }
  const watch=ballPit&&(ballPit.accessOpening?ballPit.accessOpening.s+(index%2?1:-1)*.16:ballPit.s+(ballPit.end==="tail"?1:-1)*(.36-.18*index));
  if(ballPit&&g.groupType==="family"&&dir===-ballPit.side&&inside(watch,lo,hi)){
   steps.push({leg,s:watch,act:"watch",duration:5.4,stall:null,bpQueue:!!ballPit.accessOpening})
  }
 }
 steps.sort((a,b)=>a.leg-b.leg||(a.s-b.s)*(a.leg?-d:d));
 v.itinerary=steps;v.prepared={route:g,stops:steps,originGate:g.origin,exitGate:g.origin};
}
function admit(g,warm,baseS=0,leg=0){
 if(free.length<g.size)return false;
 const dir=leg?-g.dir:g.dir;
 members.length=0;
 for(let j=0;j<g.size;j++){
  const s=warm?baseS-dir*j*g.spread:gateways[g.origin].externalSpawnS-dir*j*g.spread;
  if(warm&&(!inside(s,.18,totalLen-.18)||inMouth(s)||Math.abs(s-g.bend)<.32||!inside(s,gateways[g.origin].externalSpawnS,g.bend)))return false;
  const lat=warm?lane(s,dir):0;
  if(warm)locate(s,lat,tmp);
  else{
   sampleRoadS(s,tmp);
   if(!Number.isFinite(groundY(tmp.x,tmp.z,true)))return false;
  }
  if(occupiedBy(null,tmp.x,tmp.z,.17)||!pointClear(tmp.x,tmp.z,BODY_RADIUS))return false;
  for(const u of members)if((u.x-tmp.x)**2+(u.z-tmp.z)**2<.17**2)return false;
  const v=free[free.length-j-1];v.x=tmp.x;v.z=tmp.z;v.s=s;v.lat=lat;members.push(v);
 }
 for(let j=0;j<g.size;j++){
  const v=free.pop();g.members.push(v);
  v.ag.seed=market.seed;v.ag.trait=1+Math.floor(rngBehav()*3);makePlan(v,g,j);
  activate(v.ag,true,v.ag.trait,v.prepared);v.prepared=null;
  v.groupId=g.id;v.groupMembers=g.members;v.groupType=g.groupType;v.originGate=g.origin;
  v.route=g;v.leg=leg;v.dir=dir;v.turning=false;v.cross=0;v.stepIdx=0;
  v.gateState=warm?"WALKING":"FADE_IN_WHILE_WALKING";v.alpha=warm?1:0;
  v.maxSpeed=g.pace*(.96+.08*rngBehav());
  v.bias=(j%2?1:-1)*(.022+.038*rngBehav());v.phase=6.28*rngBehav();
  v.sway=.034+.046*rngBehav();v.bow=.24+.071*rngBehav();v.speed=warm?v.maxSpeed:0;v.gait=rngBehav()*6.28;
  v.stuckT=v.dwellT=0;clearStop(v);
  v.rx=v.x;v.rz=v.z;v.y=v.ry=groundY(v.x,v.z);
  locate(v.s+dir*.03,v.lat,aux);
  v.yaw=v.ag.heading=Math.atan2(aux.x-v.x,aux.z-v.z);
  v.ag.pos.set(v.x,v.y,v.z);
  snapshotActor(v);v._spawnEpoch=stepEpoch;metrics[g.origin+"Admissions"]++;
 }
 metrics.groupCounts[g.groupType]++;
 return true;
}
/* ระบบเดินอิสระบนกราฟช่องทางเดินสำหรับตลาดแบบพื้นที่ปิด (ไม่ใช้เส้นตรงหัว-ท้ายของถนนคนเดิน) */
const areaG=market.areaWalkGraph||null;
const _staggerV=(id)=>{if(!cfg.staggerFade)return 1;const t=.12+.24*(id%7)/6,r=.66+.24*(id%7)/6;if(openAlpha<=t)return 0;if(openAlpha>=r)return 1;const n=(openAlpha-t)/(r-t);return n*n*(3-2*n)};
/* เชื่อมทางเท้าเข้ากับเลนเดิม ตรวจเฉพาะเมื่อปล่อยผู้เดินทาง และใช้เส้นเดิมขากลับ */
let worldMode,linkCache=null,tripCursor=0;
const edgeAt=(s,near,dir=0)=>{
 const a=locate(s,lane(s,1),new THREE.Vector3),b=locate(s,lane(s,-1),new THREE.Vector3);
 const pt=dir>0?a:dir<0?b:!near||Math.hypot(a.x-near.x,a.z-near.z)<Math.hypot(b.x-near.x,b.z-near.z)?a:b;
 pt.y=groundY(pt.x,pt.z);
 return pt;
};
function linkedWalks(){
 const ids=cfg.walkLinks;
 if(!ids||!areaG?.hallGraph)return [];
 const lookup=id=>coreSpatial.get("market:"+id)?.data;
 const sun=lookup(ids.morning),street=lookup(ids.evening),plot=lookup(ids.viaStreet);
 const surface=p.marketSurface?.(cfg.roadSegment[1]),ports=surface?.ports;
 if(linkCache&&linkCache.sun===sun&&linkCache.street===street&&linkCache.plot===plot&&linkCache.ports===ports&&linkCache.count===ports?.length)return linkCache.paths;
 const paths=[],[west,,east]=areaG.roadReturnNodes.map(i=>areaG.nodes[i]);
 linkCache={sun,street,plot,ports,count:ports?.length,paths};
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function checked(pts,check){
  const nodes=[];
  for(const pt of pts){
   if(!pt||!Number.isFinite(pt.x+pt.y+pt.z))return;
   const prev=nodes.at(-1);
   if(prev){
    if(dist(prev,pt)<BODY_RADIUS)continue;
    if(!segClear(prev.x,prev.z,pt.x,pt.z,rad)||check.some(m=>!m.segClear(prev.x,prev.z,pt.x,pt.z,rad)))return;
   }
   nodes.push(pt);
  }
  return nodes.length>1?nodes:null;
 }
 function add(id,pts,markets,check=markets,back=null){
  const nodes=checked(pts,check),reverse=back&&checked(back,check);
  if(nodes||reverse)paths.push({id,nodes:nodes||reverse,reverse,gate:(nodes||reverse)[0].id,markets,check});
 }
 const main=marketCurb(p,cfg.roadName,west,laneBase);
 if(!main.length)return paths;
 function along(edge,from,to){
  const start=closestCurb(edge,from),end=closestCurb(edge,to);
  if(!start||!end)return [null];
  const fwd=start.index<=end.index,lo=fwd?start:end,hi=fwd?end:start;
  const pts=edge.slice(Math.floor(lo.index)+1,Math.ceil(hi.index));
  return [start,...(fwd?pts:pts.reverse()),end];
 }
 /* ใช้ทิศเดียวกับผู้เดินประจำตลาด ข้ามกลับที่ช่องที่ตรวจแล้ว */
 function laneRun(m,end,stopAtTurn=false){
  const out=[],back=[];
  let turn=m.crossings.filter(t=>t<=end).at(-1);
  if(turn===undefined){
   for(let s=end;s>0;s-=step){
    const a=m.edgeAt(s,null,1),b=m.edgeAt(s,null,-1);
    if(m.segClear(a.x,a.z,b.x,b.z,rad)){turn=s;break}
   }
  }
  if(stopAtTurn&&turn!==undefined)end=turn;
  for(let s=0;s<end;s+=laneBase){
   back.push(m.edgeAt(s,null,-1));
   if(s<turn)out.push(m.edgeAt(s,null,1));
  }
  if(turn===undefined){back.push(m.edgeAt(end,null,-1));return {out:back,back}}
  out.push(m.edgeAt(turn,null,1),m.edgeAt(turn,null,-1));
  back.push(m.edgeAt(end,null,-1));
  for(let j=0;j<back.length;j++)if(j*laneBase>turn||j===back.length-1)out.push(back[j]);
  return {out,back};
 }
 if(sun){
  const {out,back}=laneRun(sun,sun.crossings[0]||queueGap*6,true);
  const entrance=[west,...along(main,west,back[0])];
  add(ids.morning,[...entrance,sun.edgeAt(-queueGap,null,1),...out],[sun],[sun],[...entrance,...back]);
 }
 const bank=marketCurb(p,cfg.roadSegment[1],east,laneBase);
 if(!bank.length)return paths;
 const corner=closestCurb(bank,east),approach=[east,...along(main,east,corner)];
 const piers=(ports||[]).filter(t=>t.dir===1&&t.walk?.length&&t.point);
 const mouth=t=>t.point(t.walk.at(-1)[0],0);
 const port=piers.sort((a,b)=>dist(east,mouth(a))-dist(east,mouth(b)))[0];
 if(port){
  const origin=port.point(0,0);
  const anchor=surface.piers?.children?.find(g=>dist(origin,g.position)<.001);
  if(anchor){
   const ramp=port.walk.slice(-3).reverse().map(([d,h])=>{
    const q=port.point(d,0);q.y=anchor.position.y+h;return q;
   });
   const side=marketCurb(p,cfg.roadSegment[1],origin);
   const gap=street?.market.gaps.find(g=>g.bank===-1);
   /* ช่องเปิดท่าเรือมีร้านแถวกลางได้ เลือกแนวข้ามที่ว่างจริงทั้งความกว้าง */
   for(let i=0;i<=(gap?Math.ceil((gap.hi-gap.lo)/step):0);i++){
    const at=gap?gap.lo+rad+i*step:0;
    if(gap&&at>gap.hi-rad)break;
    const q=gap?street.edgeAt(at,east):ramp[0];
    const westBank=along(bank,approach.at(-1),q);
    const cross=closestCurb(side,q);
    const n=paths.length;
    add("pier",[...approach,...westBank,cross,...ramp],[],street?[street]:[]);
    if(paths.length>n)break;
   }
  }
 }
 if(!street)return paths;
 const entry=street.edgeAt(0,east);
 const common=[...approach,...along(bank,approach.at(-1),entry)];
 const approachOut=[...approach,...along(bank,approach.at(-1),street.edgeAt(-laneBase,null,-1)),street.edgeAt(-laneBase,null,1)];
 const junction=street.market.gaps.find(g=>g.bank===1);
 const through=junction?(junction.lo+junction.hi)*.5:street.market.totalLen/2;
 const half=laneRun(street,through/2,true);
 add(ids.evening,[...approachOut,...half.out],[street],[street],[...common,...half.back]);
 const graph=plot?.market.areaWalkGraph;
 if(graph?.gates.length&&junction){
  const lanes=laneRun(street,through),exit=lanes.back.at(-1);
  const end=graph.gates.map(i=>graph.nodes[i]).sort((a,b)=>dist(a,exit)-dist(b,exit))[0];
  const crossRoad=marketCurb(p,street.cfg.junction,end),north=marketCurb(p,cfg.roadSegment[0],exit);
  if(crossRoad.length&&north.length){
   const turn=closestCurb(north,closestCurb(crossRoad,end));
   const shop=graph.nodes[end.adj[0]];
   const tail=[...along(crossRoad,exit,turn),...along(north,turn,end),end,{...shop,y:plot.market.groundY(shop.x,shop.z)}];
   add(ids.viaStreet,[...approachOut,...lanes.out,...tail],[street,plot],[street,plot],[...common,...lanes.back,...tail]);
  }
 }
 return paths;
}
const _areaPath=(fromId,toId,avoid=-1)=>{
 if(!areaG||fromId===toId)return[toId];
 const vis=new Set([fromId]),q=[[fromId]];
 for(let i=0;i<q.length;i++){
  const path=q[i],u=path.at(-1);
  for(const v of areaG.nodes[u].adj){
   if(v===toId)return[...path,v];
   if(v!==avoid&&!vis.has(v)){vis.add(v);q.push([...path,v])}
  }
 }
 return [];
};
const _areaSpawnGate=()=>{
 if(!areaG||!areaG.gates.length||!free.length)return false;
 let gn=null,intent=null,planGoals=null,link=null;
 if(areaG.hallGraph&&areaG.mainInteriorNodes?.length){
  /* ทางเข้า-ออกภายนอก 100% จากริมถนนปลอดภัยเท่านั้น (ห้าม spawn ผู้ฅนใหม่ในอาคาร) */
  const trips=linkedWalks().filter(t=>t.markets.every(m=>scheduled(m.cfg,worldMode)));
  const trip=trips.length&&tripCursor%2===0?trips[(tripCursor/2)%trips.length]:null;
  const start=trip?areaG.gates.indexOf(trip.gate):Math.floor(rngBehav()*areaG.gates.length);
  for(let i=0;i<areaG.gates.length;i++){
   const n=areaG.nodes[areaG.gates[(start+i)%areaG.gates.length]];
   if(n.road&&!occupiedBy(null,n.x,n.z,.23)){gn=n;break}
  }
  if(gn){
   if(trip&&gn.id===trip.gate&&!ordered.some(u=>u.link===trip||u.departLink===trip))link=trip;
   if(!trip||link||gn.id===trip.gate)tripCursor++;
   const rRoll=rngBehav(),fPort=areaG.frontPortalNode,mNode=pick(areaG.mainInteriorNodes),aisle=pick(areaG.aisleNodes),ut=pick(areaG.uturnNodes),exitGate=pick(areaG.gates);
   if(rRoll<.22){
    intent="road_to_main_to_road";
    planGoals=[fPort,mNode,fPort,exitGate];
   }else if(rRoll<.48){
    intent="road_to_stalls_to_main_to_road";
    planGoals=[aisle,fPort,mNode,fPort,exitGate];
   }else if(rRoll<.68){
    /* ผู้ฅนที่เข้าอาคารหลักแล้วเดินวนออกดูแผงภายนอก -> ขอบถนนปลอดภัย -> กลับเข้าอาคารหลักก่อนออกทางถนน */
    intent="main_to_stalls_to_road_to_main";
    planGoals=[fPort,mNode,fPort,aisle,ut,pick(areaG.gates),fPort,mNode,fPort,exitGate];
   }else if(rRoll<.84){
    intent="free_exploration";
    planGoals=[aisle,pick(areaG.frontInteriorNodes),pick(areaG.aisleNodes)];
   }else{
    intent="market_end_to_safe_road_edge_to_market";
    planGoals=[aisle,ut,pick(areaG.gates),pick(areaG.aisleNodes)];
   }
  }
 }else{
  const start=Math.floor(rngBehav()*areaG.gates.length);
  for(let i=0;i<areaG.gates.length;i++){
   const n=areaG.nodes[areaG.gates[(start+i)%areaG.gates.length]];
   if(n.road&&!occupiedBy(null,n.x,n.z,.23)){gn=n;break}
  }
 }
 if(!gn)return false;
 let path;
 if(planGoals&&planGoals.length){
  const firstTgt=planGoals.shift();
  path=_areaPath(gn.id,firstTgt).slice(1);
 }else{
  const inner=areaG.nodes.filter(x=>!x.road&&x.tag!=="gate_left"&&x.tag!=="gate_right"&&x.adj.length);
  if(!inner.length)return false;
  const tgt=pick(inner);
  path=_areaPath(gn.id,tgt.id).slice(1);
 }
 if(!path.length||!gn.adj.includes(path[0]))return false;
 const v=free.pop(),toward=link?link.nodes[1]:areaG.nodes[path[0]];
 v._areaRerouteAt=-9;v.link=link;v.hasTravelled=!!link;v.departLink=null;v.walkNodes=link?.nodes;v.linkDir=1;v.linkIndex=1;v._avoidSide=0;
 clearStop(v);v.checkedNode=-1;
 activate(v.ag,true,v.ag.trait,{entry:gn.id});
 v.gateState="FADE_IN_WHILE_WALKING";v.turning=false;v.stuckT=v.leg=v.sit=0;
 v.gait=rngBehav()*6.28;v.walkSpd=.29+rngBehav()*.11;v.speed=v.walkSpd;
 v.aNode=gn.id;v.aPath=path;v.aStopT=0;v.aTrips=1;v.aExiting=false;v.aFadeIn=0;
 v.hallIntent=intent;v.hallGoals=planGoals||null;v.hallSource=gn.isBuilding?"building":"road";
 v.x=gn.x;v.z=gn.z;v.y=Number.isFinite(gn.y)?gn.y:groundY(v.x,v.z);
 v.yaw=Math.atan2(toward.x-gn.x,toward.z-gn.z);v.ag.heading=v.yaw;v.alpha=0;
 v.ag.pos.set(v.x,v.y,v.z);snapshotActor(v);v._spawnEpoch=stepEpoch;ordered.push(v);return true;
};
/* ใช้กริดชนและเส้นทางเดิมทั้งสองผัง แถวรอขนานกับแนวเดิน แทนการดึงผู้ฅนเข้าจุดจอง */
const queueGap=2*BODY_RADIUS+.064,approachDist=queueGap*2+.085;
function clearStop(v){
 v.stopShop=null;v.stopAction=null;v.targetStall=null;v.approaching=false;
 v.lookTurn=0;v.passing=false;v.wasWaiting=false;v.waitSince=0;v.departUntil=0;v._strideBlend=0;
}
function lookAtShop(v,shop){
 const angle=Math.atan2(shop.x-v.x,shop.z-v.z)-v.yaw;
 v.lookTurn=Math.max(-.44,Math.min(.44,Math.atan2(Math.sin(angle),Math.cos(angle))));
}
function joinShop(v,act,capacity){
 const shop=act.stall.vendorOwner;
 // จุดที่มีคนสวนหรือรอเต็มทางแล้วให้ผ่านไปก่อน แทนการเรียกคนเพิ่มเข้าคอขวด
 const q=act.stall.customerAnchor;
 if(q){
  let near=0;
  for(const u of ordered){
   if(u===v||!u.ag.active||Math.hypot(q.x-u.x,q.z-u.z)>2*queueGap)continue;
   if(++near>=2||u.stuckT>.45)return false;
  }
 }
 if(!lineUp(v.ag,shop.ag,simTime,capacity))return false;
 v.stopShop=shop;v.stopAction=act;v.waitSince=simTime;v.dwellT=0;
 return true;
}
function finishStop(v,depart){
 leaveMarketLine(v.ag);
 clearStop(v);v.gateState="WALKING";v.stuckT=0;
 if(depart)v.departUntil=simTime+MARKET_TIMING.depart;
}
function faceShop(v,dt){
 const q=v.stopShop;
 v.speed=0;v.stuckT=0;
 v.yaw=smoothTurn(v.ag,Math.atan2(q.x-v.x,q.z-v.z),dt);
}
// เวลาของคู่เดียวกันเดินต่อเมื่อตลาดหลุดกล้อง ไม่ไล่เล่นท่าย้อนหลัง
function visiting(v,dt,open){
 const shop=v.stopShop;
 if(!shop)return false;
 const s=shop.ag,a=v.ag;
 if(!open||!a.active||!s.active||a.busy||s.busy||a.queueGen!==s.gen){
  finishStop(v,false);return false;
 }
 if(a.slot===s&&s.client===a){
  if(simTime>=s.visitStart+s.visitDuration){
   finishStop(v,true);return false;
  }
  faceShop(v,dt);return true;
 }
 if(a.queue!==s||v.stuckT>3||simTime-v.waitSince>3*(MARKET_TIMING.visit+4)){
  finishStop(v,false);return false;
 }
 return false;
}
function moveInLine(v,distance,dt){
 const index=marketQueueIndex(v.ag);
 if(index<0){finishStop(v,false);return Infinity}
 const remaining=distance-index*queueGap;
 if(remaining>.002){
  v.gateState="WALKING";v.approaching=!v.wasWaiting;
  if(v.approaching)lookAtShop(v,v.stopShop);
  return remaining;
 }
 faceShop(v,dt);
 if(index>0){v.wasWaiting=true;v.gateState="QUEUED";return 0}
 const shop=v.stopShop;
 if(Math.hypot(v.x-shop.x,v.z-shop.z)>.82||!beginMarketVisit(v.ag,simTime,MARKET_TIMING.visit+v.stopAction.duration)){
  finishStop(v,false);return 0;
 }
 const angle=Math.atan2(v.x-shop.x,v.z-shop.z)-shop.yaw;
 shop.lookTurn=Math.max(-.35,Math.min(.35,Math.atan2(Math.sin(angle),Math.cos(angle))));
 v.gateState="BROWSING";v.targetStall=shop;v.approaching=false;
 return 0;
}
function streetStop(v,dt){
 if(v.turning)return Infinity;
 if(!v.stopShop){
  const act=v.itinerary[v.stepIdx];
  if(!act?.stall||act.leg!==v.leg)return Infinity;
  const distance=(act.s-v.s)*v.dir;
  if(distance<0||distance>.82)return Infinity;
  const shop=act.stall.vendorOwner;
  lookAtShop(v,shop);v.passing=true;
  if(distance>approachDist)return Infinity;
  const capacity=Math.min(3,1+Math.floor(distance/queueGap));
  v.stepIdx++;
  if(!joinShop(v,act,capacity))return Infinity;
 }
 return moveInLine(v,(v.stopAction.s-v.s)*v.dir,dt);
}

/* ผังคลองถม เลือกจุดแวะบนเส้นเชื่อมจริงของกราฟเดิมเพียงครั้งเดียว
   ตัดตำแหน่งหลังร้านและจุดที่มีแผงอื่นขวางออก ไม่ต่อเส้นทางใหม่ */
const areaVisits=new Map,passTargets=new Map;
const passingOffset=HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale+SOFT_MARGIN;
if(areaG)for(const from of areaG.nodes)for(const idx of from.adj){
 const to=areaG.nodes[idx];
 const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz);
 // จัดฝั่งเดินสวนบนช่วงที่กว้างพอ วัดทั้งสองข้างครั้งเดียวจากกราฟและขอบร่างกายกลาง
 if(!to.road&&len>2*queueGap){
  const x=dz*passingOffset/len,z=-dx*passingOffset/len;
  if(segClear(from.x+x,from.z+z,to.x+x,to.z+z,passingOffset)&&
     segClear(from.x-x,from.z-z,to.x-x,to.z-z,passingOffset)){
   passTargets.set(from.id*areaG.nodes.length+idx,{...to,x:to.x+x,z:to.z+z});
  }
 }
 if(areaG.gates.includes(idx)||to.tag==="ballpit")continue;
 if(len<queueGap+.1)continue;
 let best=null,score=Infinity;
 for(const st of finalStalls){
  const q=st.customerAnchor;
  const d=Math.min(len-.06,Math.max(.12,((q.x-from.x)*dx+(q.z-from.z)*dz)/len));
  const x=from.x+d*dx/len,z=from.z+d*dz/len;
  const inward=((st.x-x)*st.rx+(st.z-z)*st.rz)*st.side;
  const offset=Math.abs((x-st.x)*st.tx+(z-st.z)*st.tz);
  const near=Math.hypot(x-st.vendorAnchor.x,z-st.vendorAnchor.z);
  if(inward<.21||offset>.265||near>.79||!pointClear(x,z,rad))continue;
  if(!segClear(x,z,st.x-st.side*st.rx*.305,st.z-st.side*st.rz*.305,BODY_RADIUS))continue;
  const rank=offset+Math.abs(inward-.34)+(d<queueGap+.05?.24:0);
  if(rank<score){score=rank;best={stall:st,duration:1.2,after:len-d}}
 }
 if(best)areaVisits.set(from.id*areaG.nodes.length+idx,best);
}
function areaStop(v,idx,distance,dt){
 if(v.aExiting||v.aPath.length!==1)return Infinity;
 if(!v.stopShop){
  if(v.checkedNode===idx)return Infinity;
  const act=areaVisits.get(v.aNode*areaG.nodes.length+idx);
  if(!act)return Infinity;
  const d=distance-act.after;
  if(d>.82)return Infinity;
  v.passing=true;lookAtShop(v,act.stall.vendorOwner);
  if(d>approachDist)return Infinity;
  v.checkedNode=idx;
  if(d<0||!joinShop(v,act,Math.min(3,1+Math.floor(d/queueGap))))return Infinity;
 }
 return moveInLine(v,distance-v.stopAction.after,dt);
}
const _areaStep=(v,dt,opening)=>{
 const g=areaG;
 if(!g||!v.ag.active)return;
 const baseA=_staggerV(v.ag.id);
 if(v.aFadeIn<1)v.aFadeIn=Math.min(1,v.aFadeIn+dt*1.4);
 if(v.aFadeIn>=1&&v.gateState==="FADE_IN_WHILE_WALKING")v.gateState="WALKING";
 v.alpha=baseA*v.aFadeIn;
 if(tryOverlapRecovery(v,dt)){v.speed=0;return}
 if(v.aStopT>0){v.aStopT-=dt;v.speed=0;return}
 if(!v.aPath.length){
  v.checkedNode=-1;
  if(g.hallGraph&&opening&&Array.isArray(v.hallGoals)&&v.hallGoals.length){
   while(v.hallGoals.length&&v.hallGoals[0]===v.aNode)v.hallGoals.shift();
   if(v.hallGoals.length){
    const nextTgt=v.hallGoals.shift();
    v.aPath=_areaPath(v.aNode,nextTgt).slice(1);v.aTrips++;v.aExiting=!v.hallGoals.length&&g.gates.includes(nextTgt);
    if(v.aExiting&&!v.hasTravelled){
     v.departLink=linkedWalks().find(t=>t.gate===nextTgt&&t.markets.every(m=>scheduled(m.cfg,worldMode))&&!ordered.some(u=>u.link===t||u.departLink===t));
     if(v.departLink)v.hasTravelled=true;
    }
   }else if(g.gates.includes(v.aNode)){v._commitRelease=!0;return}
   if(!v.aPath.length){v.aStopT=.25;v.speed=0;return}
  }else if(g.hallGraph&&!opening){
   if(g.gates.includes(v.aNode)){v._commitRelease=!0;return}
   const exitId=pick(g.gates);
   v.aPath=_areaPath(v.aNode,exitId).slice(1);v.aExiting=true;
  }else if(g.gates.length&&(!opening||v.aTrips>=3+Math.floor(rngBehav()*4))){
   const gId=pick(g.gates);
   if(v.aNode===gId){v._commitRelease=!0;return}
   v.aPath=_areaPath(v.aNode,gId).slice(1);v.aExiting=true;
  }else{
   const inner=g.nodes.filter(x=>x.tag!=="gate_left"&&x.tag!=="gate_right"&&x.adj.length>0&&x.id!==v.aNode);
   const tgt=inner[Math.floor(rngBehav()*inner.length)];
   v.aPath=_areaPath(v.aNode,tgt.id).slice(1);v.aTrips++;v.aExiting=false;
  }
 }
 if(!v.aPath.length){v.speed=0;v.stuckT+=dt;considerVisitorRecovery(v,"_areaStep:no_path",null);return;}
 const link=v.link;
 if(link&&v.linkDir>0&&(!opening||link.markets.some(m=>!scheduled(m.cfg,worldMode)))){
  v.linkDir=-1;v.linkIndex--;
 }
 const idx=v.aPath[0],offset=link?null:passTargets.get(v.aNode*g.nodes.length+idx);
 const tn=link?v.walkNodes[v.linkIndex]:offset||g.nodes[idx];
 const dx=tn.x-v._sx,dz=tn.z-v._sz,dist=Math.hypot(dx,dz);
 const remaining=opening&&!link&&!tn.road?areaStop(v,idx,dist,dt):Infinity;
 if(!remaining){
  if(sweptClearFor(v,v._sx,v._sz,v.yaw,!1,HARD_MARGIN,NaN))v.yaw=v.ag.heading=v._syaw;
  else v._pyaw=v.yaw;
  getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);
  return;
 }
 const ws=v.walkSpd*(remaining<.17?.6:v.approaching?.8:1);
 const spd=Math.min(ws*dt,remaining,dist);
 let moved=!1,chosenX=v._sx,chosenZ=v._sz,chosenYaw=v._syaw;
 if(dist>.0001){
  const fx=dx/dist,fz=dz/dist,rx=fz,rz=-fx;
  const sidePref=v._avoidSide||1;
  const angle=Math.atan2(dx,dz);
  const turnedYaw=previewTurn(v._syaw,angle,dt);
  if(dist>BODY_RADIUS*2&&Math.cos(turnedYaw-angle)<.94){
   /* หมุนตัวอยู่กับที่ต้องตรวจไม่ให้กรอบหมุนชนผู้อื่น */
   const blocker=sweptClearFor(v,v._sx,v._sz,turnedYaw,!1,HARD_MARGIN,NaN);
   if(!blocker){v._pyaw=turnedYaw;getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);v.speed=0;return;}
   // มุมหมุนติดบุคคลอื่น: ใช้ทางเลือกหลบและ recovery เดิม แทนการ return ค้าง
   v._lastBlocker=blocker;
  }
  let areaBlocker=null;
  const tryCand=(cx,cz,cyaw,margin,isReplan)=>{
   if(!linkClear(v,cx,cz)||!pointClear(cx,cz,BODY_RADIUS)||!segClear(v._sx,v._sz,cx,cz,BODY_RADIUS))return!1;
   const hit=sweptClearFor(v,cx,cz,cyaw,!0,margin,NaN);
   if(hit){if(!areaBlocker&&!isReplan)areaBlocker=hit;return!1}
   chosenX=cx;chosenZ=cz;chosenYaw=cyaw;moved=!0;
   if(isReplan)metrics.replanCount++;
   return!0;
  };
  /* Free Path First: ทางเดิม -> เบี่ยงข้างปลอดภัย -> ยอมลดเป็น Hard Margin -> ลดระยะก้าว -> ก้าวหลบแก้ Deadlock */
  /* เลือกด้านหลบตามทิศเดิน คุมความยาวก้าวทั้งสองแกน ไม่กระโดดข้ามช่อง */
  const tryPass=(len,margin)=>{
   if(tryCand(v._sx+fx*len,v._sz+fz*len,turnedYaw,margin,false))return true;
   for(const ratio of [.6,.9,.99])for(const sign of [sidePref,-sidePref]){
    const lateral=len*ratio*sign,ahead=len*Math.sqrt(1-ratio*ratio);
    if(tryCand(v._sx+fx*ahead+rx*lateral,v._sz+fz*ahead+rz*lateral,turnedYaw,margin,true)){
     v._avoidSide=sign;return true;
    }
   }
   return false;
  };
  if(!tryPass(spd,SOFT_MARGIN)&&!tryPass(spd,HARD_MARGIN)&&!tryPass(spd*.5,HARD_MARGIN))tryPass(spd*.25,HARD_MARGIN);
  if(!moved&&v.stuckT>.45){
   for(const sign of [sidePref,-sidePref]){
    const d=ws*dt*sign;
    if(tryCand(v._sx+rx*d,v._sz+rz*d,v._syaw,HARD_MARGIN,true)||tryCand(v._sx+rx*d*.8-fx*spd*.6,v._sz+rz*d*.8-fz*spd*.6,v._syaw,HARD_MARGIN,true)){v._avoidSide=sign;metrics.deadlockRecoveries++;break}
   }
  }
  if(!moved&&v.stuckT>.45&&v.stuckT<1.6){
   // คืนระยะให้ผู้ฅนที่กำลังผ่านช่องแคบ โดยถอยสั้น ๆ ตามเส้นที่ตรวจแล้ว
   for(const sign of [0,sidePref,-sidePref]){
    const d=ws*dt*.5;
    if(tryCand(v._sx+(rx*sign-fx)*d,v._sz+(rz*sign-fz)*d,v._syaw,HARD_MARGIN,true))break;
   }
  }
  if(!moved&&v.stuckT>.45&&!link&&dist<=queueGap&&!v.stopShop&&v.aPath.length>1){
   const after=g.nodes[v.aPath[1]];
   if(segClear(v._sx,v._sz,after.x,after.z,rad)){
    v.aNode=v.aPath.shift();v.checkedNode=-1;metrics.replanCount++;return;
   }
  }
  if(!moved){
   getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);
   v.stuckT+=dt;v.speed=0;
   if(!link&&!v.stopShop&&v.stuckT>1.6&&v.stuckT<12&&(simTime-(v._areaRerouteAt??-9))>2.5&&v.aNode!=null&&g.nodes[v.aNode]){
    v._areaRerouteAt=simTime;
    const alt=g.nodes[v.aNode].adj.filter(nid=>nid!==idx);
    if(!g.hallGraph&&dist>queueGap)alt.push(v.aNode);
    const goal=v.aPath[v.aPath.length-1];
    const candidates=alt.map(nextId=>({nextId,reroute:_areaPath(nextId,goal,idx)})).filter(c=>{
     const n=g.nodes[c.nextId];
     return c.reroute.length&&!c.reroute.slice(1,2).includes(v.aNode)&&!occupiedBy(v,n.x,n.z)&&pointClear(n.x,n.z,BODY_RADIUS)&&segClear(v._sx,v._sz,n.x,n.z,BODY_RADIUS);
    });
    if(candidates.length){
     candidates.sort((a,b)=>a.reroute.length-b.reroute.length||a.nextId-b.nextId);
     const {nextId,reroute}=candidates[0];
     v.aPath=[nextId,...reroute.slice(1)];
     v._areaRerouteAt=simTime;metrics.deadlockRecoveries++;metrics.replanCount++;
     coreRecovery.report({domain:"pedestrian",actorId:v.ag.id,module:"ระบบการเดินตลาด",x:v.x,z:v.z,state:v.gateState,reason:"AREA_NODE_BLOCKED",gate:"_areaStep:reroute",stuckSec:v.stuckT,simTime,action:"reroute_graph",result:"replanned"});
     return;
    }
   }
   considerVisitorRecovery(v,"_areaStep:blocked",areaBlocker);
   return;
  }
  let cy=link?linkY(v,chosenX,chosenZ):groundY(chosenX,chosenZ);
  const from=g.nodes[v.aNode],road=!g.hallGraph&&(tn.road?tn:from?.road?from:null);
  if(road&&Number.isFinite(road.y)){
   const u=Math.max(0,1-Math.hypot(chosenX-road.x,chosenZ-road.z)/.55);
   cy+=(road.y-cy)*u;
  }
  v._px=chosenX;v._pz=chosenZ;v._py=cy;v._pyaw=chosenYaw;
  getHumanPoseEnvelope(v.ps,WALK_STRIDE_VIS,actorSit(v),v._pe);
  v._commitMove=!0;
  const movedDist=Math.hypot(chosenX-v._sx,chosenZ-v._sz);
  v.gait+=movedDist*11;v.speed=movedDist/Math.max(.001,dt);
  if(dist-Math.hypot(tn.x-chosenX,tn.z-chosenZ)>movedDist*.1){v.stuckT=0;v._lastBlocker=null}
  else v.stuckT+=dt;
 }
 const remToNode=Math.hypot(tn.x-chosenX,tn.z-chosenZ);
 if(link){
  const next=v.walkNodes[v.linkIndex+v.linkDir];
  const canPass=next&&remToNode<=2*BODY_RADIUS+SOFT_MARGIN&&
   link.check.every(m=>m.segClear(chosenX,chosenZ,next.x,next.z,rad))&&segClear(chosenX,chosenZ,next.x,next.z,rad);
  if(remToNode<=BODY_RADIUS||canPass){
   if(v.linkDir>0&&v.linkIndex===link.nodes.length-1){
    v.linkDir=-1;v.walkNodes=link.reverse||link.nodes;v.linkIndex=v.walkNodes.length-1;
   }
   if(v.linkIndex===0){v.link=null;v.walkNodes=null;}
   else v.linkIndex+=v.linkDir;
  }
  return;
 }
 const following=g.nodes[v.aPath[1]];
 const close=remToNode<=Math.max(spd+.005,BODY_RADIUS);
 const bypass=following&&remToNode<=queueGap&&segClear(chosenX,chosenZ,following.x,following.z,rad);
 if(remaining===Infinity&&(bypass||close&&segClear(chosenX,chosenZ,tn.x,tn.z,BODY_RADIUS))){
  v._avoidSide=0;v.aNode=idx;v.aPath.shift();v.checkedNode=-1;v.gateState="WALKING";
  if(!v.aPath.length){
   if(v.aExiting){
    if(v.departLink&&v.departLink.markets.every(m=>scheduled(m.cfg,worldMode))){
     v.link=v.departLink;v.departLink=null;v.linkDir=1;v.linkIndex=1;v.walkNodes=v.link.nodes;
     v.aExiting=false;v.aPath=_areaPath(v.aNode,g.frontPortalNode).slice(1);
     v.hallGoals=[pick(g.mainInteriorNodes),g.frontPortalNode,pick(g.gates)];
    }else{v._commitRelease=!0;return}
   }
   if(!g.hallGraph&&!tn.road&&tn.adj.length<3){v.aStopT=1.4+rngBehav()*3.2;v.speed=0;}
  }
 }
 v.alpha=v.aExiting&&!v.departLink&&v.aPath.length<=1?baseA*Math.min(1,remToNode/.45):baseA*v.aFadeIn;
};
function warmStart(n){
 if(areaG?.hallGraph){
  /* F2: เฉพาะตลาดสินสมบูรณ์ (hallGraph) รับผู้ฅนเริ่มต้นผ่าน _areaSpawnGate จาก ROAD_SAFE_EDGE เท่านั้น ห้ามเกิดในอาคารหรือกลางแผง */
  const maxInit=Math.min(n,areaG.gates.length);
  for(let k=0;k<maxInit&&free.length;k++){
   if(_areaSpawnGate())metrics.preloaded++;
  }
  return;
 }
 if(areaG){
  const inner=shuffle(rngBehav,areaG.nodes.filter(x=>!x.road&&x.tag!=="gate_left"&&x.tag!=="gate_right"&&x.adj.length));
  for(let k=0;k<inner.length&&free.length&&metrics.preloaded<n;k++){
   const nd=inner[k],px=nd.x+(rngBehav()-.5)*.18,pz=nd.z+(rngBehav()-.5)*.18;
   const valid=pointClear(px,pz,rad),x=valid?px:nd.x,z=valid?pz:nd.z;
   if(occupiedBy(null,x,z,.17))continue;
   const v=free.pop();
   clearStop(v);v.checkedNode=-1;activate(v.ag,true,v.ag.trait,{});
   v.gateState="WALKING";v.turning=false;v.stuckT=v.leg=v.sit=0;
   v.gait=rngBehav()*6.28;v.walkSpd=.29+rngBehav()*.11;v.speed=0;
   v.aNode=nd.id;v.aPath=[];v.aStopT=rngBehav()*2.2;v.aTrips=Math.floor(rngBehav()*2);
   v.aExiting=false;v.aFadeIn=1;v.x=x;v.z=z;v.y=groundY(x,z);
   v.yaw=rngBehav()*Math.PI*2;v.ag.heading=v.yaw;v.alpha=_staggerV(v.ag.id);
   v.ag.pos.set(x,v.y,z);snapshotActor(v);ordered.push(v);metrics.preloaded++;
  }
  return;
 }
 let total=n;
 for(let tries=0;tries<80&&n;tries++){
  const g=intention(n);
  if(tries>40){g.size=1;g.groupType="solo"}
  for(let k=0;k<32;k++){
   const leg=(k+tries)%2;
   const s=.25+(totalLen-.5)*((tries*.61803398875+k*.381966+.16)%1);
   if(admit(g,true,s,leg)){n-=g.size;break}
  }
 }
 metrics.preloaded=total-n;
}
function release(v){
 const li=locks.indexOf(v);if(li>=0)locks.splice(li,1);
 removePedSpatial(v);clearStop(v);activate(v.ag,false);v.gateState="INACTIVE";v.alpha=0;v.speed=0;
 v.turning=false;v.cross=0;v.stuckT=0;v._recoveryFade=false;v._recoveryReported=false;
 v.route=null;v.groupMembers=null;v.itinerary=null;v.targetStall=null;v.ag.alpha=0;v.ag.pos.set(0,0,0);
 v.hallGoals=null;v.hallIntent=null;v.hallSource=null;v.queuePoint=null;v.link=null;v.walkNodes=null;v.departLink=null;v._avoidSide=0;
 if(v.originGate)metrics[v.originGate+"Exits"]++;v.originGate=null;
}
function stop(v,a){
 if(a.act!=="watch"||!ballPit)return;
 v.dwellT=a.duration;v.speed=0;v.targetStall=null;v.gateState="BROWSING";
 {
  const near=[v];
  for(const u of v.groupMembers){
   if(u===v||u.groupId!==v.groupId||!u.ag.active||u.turning||u.ag.busy||u.ag.item||u.stopShop||u.ag.partner||u.ag.conv||u.ag.slot||u.alpha<1||inMouth(u.s)||Math.hypot(v.x-u.x,v.z-u.z)>.56)continue;
   near.push(u)
  }
  if(near.length>=3&&!v.ag.partner&&!v.ag.item&&!v.ag.busy&&talkGroup(near.map(x=>x.ag),simTime,"market",1.8)){
   for(let j=0;j<near.length;j++){
    const u=near[j];u.dwellT=Math.max(1.8,u.dwellT);u.speed=0;u.gateState="BROWSING";u.targetStall=near[(j+1)%near.length]
   }
   return;
  }
  for(const u of v.groupMembers){
   if(u===v||u.stopShop||!u.ag.active||u.groupId!==v.groupId||Math.hypot(v.x-u.x,v.z-u.z)>.53||u.turning||u.alpha<1||inMouth(u.s))continue;
   if(talk(v.ag,u.ag,simTime,"market_pair",2)){
    v.dwellT=Math.max(2,v.dwellT);u.dwellT=Math.max(u.dwellT,2);u.gateState="BROWSING";
    v.targetStall=u;u.targetStall=v;return;
   }
  }
 }
 /* หากมีช่องเปิดบ้านลมที่สงวนไว้ ให้ก้าวเข้าพื้นที่รอคิวนอกทางเดินหลักเฉพาะเมื่อทางปลอดภัย */
 if(a.bpQueue&&ballPit.accessOpening?.queueSlots?.length){
  for(const qs of ballPit.accessOpening.queueSlots){
   const qyaw=Math.atan2(ballPit.x-qs.x,ballPit.z-qs.z);
   if(pointClear(qs.x,qs.z,BODY_RADIUS)&&segClear(v._sx,v._sz,qs.x,qs.z,BODY_RADIUS)&&!sweptClearFor(v,qs.x,qs.z,qyaw,!0,HARD_MARGIN,NaN)){
    v.queuePoint=qs;break;
   }
  }
 }
 v.targetStall={x:ballPit.x,z:ballPit.z};
}
/* ประเมินการกู้คืนผู้ฅนร่วมกันทุกเส้นทาง (ถนนคนเดินและตลาดแบบพื้นที่) จากผลเคลื่อนที่เดิม */
function resolveRootBlocker(v){
 let cur=v;const seen=new Set([v]);
 for(let hop=0;hop<8;hop++){
  const next=cur._lastBlocker;
  if(!next||next.kind!=="visitor"||!next.ag?.active)break;
  if(next.stopShop||next.dwellT>0||next.aStopT>0||next.gateState!=="WALKING"||next.ag.queue||next.ag.slot||next.ag.partner||next.ag.conv)break;
  if(seen.has(next)){
   /* วงจรติดขัดร่วม (Mutual Deadlock): เลือกตัวที่ติดนานสุดในวงจรอย่างคงที่ */
   let pick=cur;
   for(const m of seen)if(m.stuckT>pick.stuckT+1e-6||(Math.abs(m.stuckT-pick.stuckT)<=1e-6&&m.ag.id<pick.ag.id))pick=m;
   return pick;
  }
  seen.add(next);cur=next;
 }
 return cur;
}
function considerVisitorRecovery(v,gate,blocker){
 if(blocker)v._lastBlocker=blocker;
 if(v._recoveryFade||v.gateState!=="WALKING"||v.stopShop||v.dwellT>0||v.aStopT>0||v.ag.queue||v.ag.slot||v.ag.partner||v.ag.conv)return!1;
 if(v.stuckT<=12)return!1;
 const target=resolveRootBlocker(v);
 if(!target||target._recoveryFade||target.gateState!=="WALKING"||target.stopShop||target.dwellT>0||target.aStopT>0||target.ag.queue||target.ag.slot||target.ag.partner||target.ag.conv)return!1;
 if(target!==v&&target.stuckT<=8)return!1;
 for(const u of ordered){
  if(u===target||!u.ag.active)continue;
  if(u._recoveryFade&&Math.hypot(u.x-target.x,u.z-target.z)<1.2)return!1;
 }
 target._recoveryFade=!0;metrics.deadlockRecoveries++;
 coreRecovery.report({domain:"pedestrian",actorId:target.ag.id,module:"ระบบการเดินตลาด",x:target.x,z:target.z,state:target.gateState,reason:"UNRECOVERABLE_WALK_STUCK",gate:gate||"advance",stuckSec:target.stuckT,simTime,action:"fade_out_pool",result:"fading",obstructionKey:"walk:"+marketId+":cell:"+Math.round(target.x*2)+":"+Math.round(target.z*2),obstructionRadius:.45,obstructionTtl:6});
 return!0;
}
function advance(v,dt,opening){
 v.passing=v.approaching=false;v.lookTurn=0;
 /* ตรวจ _recoveryFade เป็นอันดับแรกก่อนทุกกิ่ง (ครอบคลุมทั้งถนนคนเดินและตลาดแบบพื้นที่ areaG) */
 if(v._recoveryFade){
  v.speed=0;v.alpha=Math.max(0,v.alpha-dt*FADE_RATE);
  if(v.alpha<=.01){v._commitRelease=!0}
  return;
 }
 if(visiting(v,dt,opening)){
  /* ระหว่างยืนคุย/แวะร้าน ตรวจไม่ให้หมุนทับผู้อื่น */
  if(sweptClearFor(v,v._sx,v._sz,v.yaw,!1,HARD_MARGIN,NaN))v.yaw=v.ag.heading=v._syaw;
  else v._pyaw=v.yaw;
  getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);
  return;
 }
 if(areaG){
  _areaStep(v,dt,opening);
  return;
 }
 if(tryOverlapRecovery(v,dt)){v.speed=0;return}
 const ag=v.ag,dir=v.dir,g=v.route;
 if(v.dwellT>0){
  v.dwellT=Math.max(0,v.dwellT-dt);v.speed=0;
  if(v.queuePoint){
   const spot=v.queuePoint,dx=spot.x-v._sx,dz=spot.z-v._sz,d=Math.hypot(dx,dz),u=Math.min(1,v.maxSpeed*dt/(d||1));
   const x=v._sx+dx*u,z=v._sz+dz*u,yaw=previewTurn(v._syaw,Math.atan2(dx,dz),dt);
   if(v.dwellT&&d>HARD_MARGIN&&segClear(v._sx,v._sz,x,z,BODY_RADIUS)&&!sweptClearFor(v,x,z,yaw,true,HARD_MARGIN)){
    v._px=x;v._pz=z;v._py=groundY(x,z);v._pyaw=yaw;
    getHumanPoseEnvelope(v.ps,WALK_STRIDE_VIS,actorSit(v),v._pe);
    v._nextS=v.s+(spot.s-v.s)*u;v._nextLat=v.lat+(spot.lat-v.lat)*u;
    v._nextLen=d*u;v._commitMove=true;return;
   }
   v.queuePoint=null;
  }
  const q=v.targetStall;
  if(q?.ag&&q.kind==="visitor"&&(q.groupId!==v.groupId||!q.ag.active))v.targetStall=null;
  if(v.targetStall){
   const ty=previewTurn(v._syaw,Math.atan2(q.x-v._sx,q.z-v._sz),dt);
   if(!sweptClearFor(v,v._sx,v._sz,ty,!1,HARD_MARGIN,NaN))v._pyaw=ty;
  }
  if(!v.dwellT){v.gateState="WALKING";v.targetStall=null}
  return;
 }
 const remaining=opening?streetStop(v,dt):Infinity;
 if(!remaining){
  if(sweptClearFor(v,v._sx,v._sz,v.yaw,!1,HARD_MARGIN,NaN))v.yaw=v.ag.heading=v._syaw;
  else v._pyaw=v.yaw;
  getHumanPoseEnvelope(v.ps,actorStride(v,false),actorSit(v),v._pe);
  return;
 }
 const gate=gateways[g.origin],pace=v.maxSpeed*(remaining<.17?.6:v.approaching?.8:1);
 const accelStep=(v.speed+dt*.75)*dt;
 const step=Math.min(remaining,pace*dt,v.stuckT>.45?Math.max(accelStep,pace*dt*.5):accelStep);
 let ns=v.s+step*dir,nl=lane(ns,dir),cross=v.cross;
 /* ล้างสิทธิ์ค้างใน locks จากตัวละครที่ไม่ active หรือไม่ได้กำลังเลี้ยวแล้ว */
 for(let li=locks.length-1;li>=0;li--){
  const r=locks[li];
  if(!r||!r.ag?.active||!r.turning||!r.route)locks.splice(li,1);
 }

 if(!v.leg&&!v.turning&&dir*(g.bend-v.s)<=step){
  const crossObsKey=g.turn==="cross"?"walk:"+marketId+":cross:"+Math.round(g.bend*10):null;
  if(crossObsKey&&g.fallback&&coreRecovery.hasObstruction(crossObsKey,simTime)){
   v.route=g.fallback;v.stuckT=0;metrics.replanCount++;
  }else{
   /* จองทั้งทางข้ามและช่องรับฝั่งตรงข้ามก่อนเลี้ยว ป้องกันการปิดทางสวน */
   let blocked=false,turnBlocker=null;
   for(const r of locks)if(r.route?.turn==="cross"&&Math.abs(r.route.bend-g.bend)<.65){blocked=true;turnBlocker=r;break}
   for(let k=2;g.turn==="cross"&&k<=4&&!blocked;k++){
    const at=g.bend+dir*k*.075;
    locate(at,lane(at,dir),aux);
    const front=occupiedBy(null,aux.x,aux.z,.145);
    if(front&&front.kind==="visitor"&&dir*(front.s-v.s)>0){blocked=true;turnBlocker=front}
   }
   for(let i=-2;g.turn==="cross"&&i<=2&&!blocked;i++){
    const at=g.bend-dir*i*.115;
    locate(at,lane(at,-dir),aux);const body=occupiedBy(null,aux.x,aux.z,.17);if(body&&body!==v){blocked=true;turnBlocker=body}
   }
   if(g.turn==="cross")for(const u of ordered){
    if(u!==v&&u.ag.active&&u.dir===dir&&(v.s-u.s)*dir>0&&(v.s-u.s)*dir<.147){blocked=true;turnBlocker=u;break}
   }
   if(g.turn==="end")for(const u of ordered){
    if(u.ag.active&&u.dir===-dir&&!u.leg&&dir*(u.s-g.bend)>-.23){blocked=true;turnBlocker=u;break}
   }
   if(blocked){
    if(g.turn==="cross"&&v.stuckT>.85&&g.fallback){
     v.route=g.fallback;v.stuckT=0;v._lastBlocker=null;metrics.replanCount++;
     coreRecovery.report({domain:"pedestrian",actorId:v.ag.id,module:"ระบบการเดินตลาด",x:v.x,z:v.z,state:v.gateState,reason:"CROSS_ENTRY_BLOCKED",gate:"advance:turn_entry",stuckSec:v.stuckT,simTime,action:"fallback_route",result:"replanned",obstructionKey:crossObsKey,obstructionRadius:.55,obstructionTtl:6});
    }else if(g.turn==="end"&&v.stuckT>1.6&&!locks.some(r=>r.route?.turn==="end"&&Math.abs(r.route.bend-g.bend)<.8)){
     /* ป้องกันการล็อกค้างถาวรที่ปลายถนน: เข้าสู่การเลี้ยวและให้ sweptClearFor คุมความปลอดภัยทีละก้าว */
     v.turning=true;v.cross=0;locks.push(v);metrics.deadlockRecoveries++;
     coreRecovery.report({domain:"pedestrian",actorId:v.ag.id,module:"ระบบการเดินตลาด",x:v.x,z:v.z,state:v.gateState,reason:"END_TURN_BLOCKED",gate:"advance:end_turn",stuckSec:v.stuckT,simTime,action:"controlled_turn_entry",result:"entered"});
    }else{
     v.speed=0;v.stuckT+=dt;
     considerVisitorRecovery(v,"advance:turn_entry",turnBlocker);
     return;
    }
   }else{v.turning=true;v.cross=0;if(g.turn==="cross")v.speed=0;locks.push(v)}
  }
 }
 if(!v.turning)for(const x of locks){
  const ahead=(x.route?.bend-v.s)*dir;
  if(x.route?.turn==="cross"&&ahead>0&&ahead<.28){
   v.speed=0;v.stuckT+=dt;
   considerVisitorRecovery(v,"advance:lock_wait",x);
   return;
  }
 }
 const evalPos=(candS,candL,isTurning,outPt)=>{
  if(candL===0&&!isTurning)sampleRoadS(candS,outPt);else locate(candS,candL,outPt);
  return outPt;
 };
 const basePose=(frac)=>{
  const st=step*frac;
  let cs=v.s+st*dir,cl=lane(cs,dir),cc=v.cross;
  if(v.turning){
   cc=Math.min(1,v.cross+st/(g.turn==="end"?.96:2*laneBase+.065));
   const bulge=g.turn==="end"?v.bow:.038;
   cs=g.bend+dir*bulge*Math.sin(Math.PI*cc);
   const blend=g.turn==="end"?.5-.5*Math.cos(Math.PI*cc):cc;
   cl=lane(g.bend,dir)*(1-blend)+lane(g.bend,-dir)*blend;
  }else{
   const outside=(cs-gate.externalSpawnS)*gate.dir;
   const blend=Math.max(0,Math.min(1,outside/(Math.abs(gate.fadeBoundaryS-gate.externalSpawnS)+.12)));
   const room=Math.min(1,Math.abs(cs-g.bend)*2);
   const wish=v.bias+v.sway*Math.sin(cs*2.3+v.phase);
   const target=cl+room*wish*width(cs,dir,wish);
   cl=blend<1?target*blend*blend*(3-2*blend):v.lat+Math.max(-.65*st,Math.min(.65*st,target-v.lat));
   if(v.leg&&outside<=0){cs=gate.externalSpawnS;cl=0}
  }
  return{cs,cl,cc};
 };
 const sidePref=v._avoidSide||(v.bias>=0?1:-1);
 const latShifts=[0,sidePref*.055,-sidePref*.055,sidePref*.11,-sidePref*.11,sidePref*.15,-sidePref*.15];
 let chosen=null,primaryBlocker=null;
 const tryMove=(frac,margin,allowYield)=>{
  const bp=basePose(frac);
  const baseLane=lane(bp.cs,dir);
  const maxPos=baseLane+width(bp.cs,dir,1)*.154;
  const maxNeg=baseLane-width(bp.cs,dir,-1)*.154;
  const shifts=allowYield?[sidePref*pace*dt,-sidePref*pace*dt,sidePref*.02,-sidePref*.02,0]:latShifts;
  const yieldLo=allowYield?Math.min(maxNeg,baseLane-.34):maxNeg;
  const yieldHi=allowYield?Math.max(maxPos,baseLane+.34):maxPos;
  for(let si=0;si<shifts.length;si++){
   const off=shifts[si];
   let cl=allowYield?v.lat+off:bp.cl+off;
   if(!v.turning&&off!==0)cl=Math.max(yieldLo,Math.min(yieldHi,cl));
   let cs=bp.cs,cc=bp.cc;
   evalPos(cs,cl,v.turning,aim);
   const limit=pace*dt;
   let len=Math.hypot(aim.x-v._sx,aim.z-v._sz);
   if(len>limit){
    const f=limit/len;
    cs=v.s+f*(cs-v.s);cl=v.lat+f*(cl-v.lat);cc=v.cross+f*(cc-v.cross);
    evalPos(cs,cl,v.turning,aim);
    len=Math.hypot(aim.x-v._sx,aim.z-v._sz);
    if(len>limit+HARD_MARGIN)continue;
   }
   const dx=aim.x-v._sx,dz=aim.z-v._sz;
   if(len<=1e-8)continue;
   const target=(allowYield||off&&!v.turning)?v._syaw:Math.atan2(dx,dz);
   const cyaw=previewTurn(v._syaw,target,dt);
   if(!allowYield&&!off&&!v.turning&&Math.cos(cyaw-target)<.94){
    if(si===0&&frac===1&&margin===SOFT_MARGIN){
     if(sweptClearFor(v,v._sx,v._sz,cyaw,!1,HARD_MARGIN,NaN))continue;
     v._pyaw=cyaw;
     chosen={turnOnly:!0};
     return!0;
    }
    continue;
   }
   if(!pointClear(aim.x,aim.z,BODY_RADIUS)||!segClear(v._sx,v._sz,aim.x,aim.z,BODY_RADIUS))continue;
   const advS=v.turning||off!==0?NaN:cs;
   const hit=sweptClearFor(v,aim.x,aim.z,cyaw,!0,margin,advS);
   if(hit){if(!primaryBlocker&&si===0)primaryBlocker=hit;continue}
   if(off)v._avoidSide=Math.sign(off);
   chosen={cs,cl,cc,x:aim.x,z:aim.z,yaw:cyaw,len,replan:off!==0||allowYield,yield:allowYield};
   return!0;
  }
  return!1;
 };
 /* Free Path First: ทางเดิม Soft -> เบี่ยงข้าง Soft -> ทางเดิม/เบี่ยงข้าง Hard -> ลดระยะก้าว Hard -> แก้ Deadlock */
 if(!tryMove(1,SOFT_MARGIN,!1)){
  if(!tryMove(1,HARD_MARGIN,!1)){
   if(!tryMove(.5,HARD_MARGIN,!1)){
    if(!tryMove(.25,HARD_MARGIN,!1)&&v.stuckT>.45&&!v.turning){
     if(!tryMove(0,HARD_MARGIN,!0))tryMove(-.5,HARD_MARGIN,!0);
    }
   }
  }
 }
 if(!chosen){
  v.speed=0;v.stuckT+=dt;
  if(v.turning&&v.stuckT>1.5){
   if(v.cross===0&&g.turn==="cross"&&g.fallback){
    const li=locks.indexOf(v);if(li>=0)locks.splice(li,1);
    const obsKey="walk:"+marketId+":cross:"+Math.round(g.bend*10);
    coreRecovery.report({domain:"pedestrian",actorId:v.ag.id,module:"ระบบการเดินตลาด",x:v.x,z:v.z,state:v.gateState,reason:"CROSS_TURN_STALLED",gate:"advance:turn_zero",stuckSec:v.stuckT,simTime,action:"release_lock_fallback",result:"replanned",obstructionKey:obsKey,obstructionRadius:.55,obstructionTtl:8});
    v.route=g.fallback;v.turning=false;v.stuckT=0;v._lastBlocker=null;metrics.replanCount++;metrics.deadlockRecoveries++;
    return;
   }
   if(v.stuckT>2.2){
    /* ตรวจความปลอดภัยก่อนปลดล็อกกลางวงเลี้ยว ห้ามปลดขณะยังขวางทางและไม่มีก้าวปลอดภัย */
    const nextDir=v.cross>=.5?-dir:dir;
    const nextLat=lane(v.s,nextDir);
    locate(v.s+nextDir*.04,nextLat,aim);
    const safeYaw=Math.atan2(aim.x-v._sx,aim.z-v._sz);
    const clearInPlace=!sweptClearFor(v,v._sx,v._sz,safeYaw,!1,HARD_MARGIN,NaN)&&pointClear(aim.x,aim.z,BODY_RADIUS)&&segClear(v._sx,v._sz,aim.x,aim.z,BODY_RADIUS)&&!sweptClearFor(v,aim.x,aim.z,safeYaw,!0,HARD_MARGIN,NaN);
    if(clearInPlace){
     const li=locks.indexOf(v);if(li>=0)locks.splice(li,1);
     const obsKey=g.turn==="cross"?"walk:"+marketId+":cross:"+Math.round(g.bend*10):null;
     if(v.cross>=.5){v.leg=1;v.dir=-dir}
     else if(g.turn==="cross"&&g.fallback){v.route=g.fallback}
     v.turning=false;v.cross=0;v.stuckT=0;v._lastBlocker=null;metrics.replanCount++;metrics.deadlockRecoveries++;
     coreRecovery.report({domain:"pedestrian",actorId:v.ag.id,module:"ระบบการเดินตลาด",x:v.x,z:v.z,state:v.gateState,reason:"MID_TURN_DEADLOCK",gate:"advance:mid_turn",stuckSec:2.2,simTime,action:"safe_release_turn_lock",result:"unlocked",obstructionKey:obsKey,obstructionRadius:.55,obstructionTtl:8});
     return;
    }
   }
   considerVisitorRecovery(v,"advance:mid_turn",primaryBlocker);
   return;
  }
  considerVisitorRecovery(v,"advance:tryMove",primaryBlocker);
  return;
 }
 if(chosen.turnOnly){v.speed=0;return}
 if(chosen.replan)metrics.replanCount++;
 if(chosen.yield)metrics.deadlockRecoveries++;
 v._px=chosen.x;v._pz=chosen.z;v._py=groundY(chosen.x,chosen.z);v._pyaw=chosen.yaw;
 getHumanPoseEnvelope(v.ps,WALK_STRIDE_VIS,actorSit(v),v._pe);
 v._commitMove=!0;
 v._nextS=chosen.cs;v._nextLat=chosen.cl;v._nextCross=chosen.cc;v._nextLen=chosen.len;
}
function commitVisitor(v,dt){
 if(v._commitRelease){
  if(areaG){
   release(v);v.aNode=null;v.aPath=[];v._lastBlocker=null;v._areaRerouteAt=-9;
  }else release(v);
  v._commitRelease=!1;v._commitMove=!1;
  return;
 }
 if(v._commitMove){
  v.x=v._px;v.z=v._pz;v.y=v._py;v.yaw=v.ag.heading=v._pyaw;
  v.rx=v.x;v.ry=v.y;v.rz=v.z;v.ag.pos.set(v.x,v.y,v.z);
  syncPedSpatial(v,v._sx,v._sz);
  v._commitMove=!1;
  if(!areaG&&!v._correction){
   const gate=gateways[v.route.origin],dir=v.dir;
   v.s=v._nextS;v.lat=v._nextLat;v.gait+=v._nextLen*17;
   v.speed=v._nextLen/Math.max(.001,dt);v.stuckT=0;v._lastBlocker=null;
   if(v.turning){
    v.cross=v._nextCross;
    if(v.cross>=1){locks.splice(locks.indexOf(v),1);v.leg=1;v.dir=-dir;v.turning=false;v.cross=0;metrics.turns++}
    return;
   }
   const exterior=gate.dir*(v.s-gate.fadeBoundaryS),length=Math.abs(gate.externalSpawnS-gate.fadeBoundaryS);
   v.alpha=Math.min(1,Math.max(0,1+exterior/length));
   if(v.leg&&gate.dir*(v.s-gate.externalSpawnS)<=0){release(v);return}
   v.gateState=exterior>=0?"WALKING":v.leg?"FADE_OUT_WHILE_WALKING":"FADE_IN_WHILE_WALKING";
   if(!v.stopShop)while(v.stepIdx<v.itinerary.length){
    const act=v.itinerary[v.stepIdx];
    if(act.leg>v.leg||act.leg===v.leg&&(act.s-v.s)*dir>0)break;
    v.stepIdx++;
    if(act.leg===v.leg&&Math.abs(v.s-act.s)<.075){stop(v,act);break}
   }
  }
 }else if(v._pyaw!==v._syaw){
  v.yaw=v.ag.heading=v._pyaw;
  syncPedSpatial(v,v._sx,v._sz);
 }
}
function traffic(dt,opening,inView,tier){
 stepEpoch++;
 free.length=ordered.length=0;
 for(const v of vendorOwners)snapshotActor(v);
 for(const v of childOwners){
  if(v.alpha>.01)snapshotActor(v);
  else removePedSpatial(v);
 }
 let protectedCount=minProtected;
 for(const v of visitorOwners)if(v.ag.active){
  snapshotActor(v);ordered.push(v);
  if(v.ag.partner||v.ag.slot||v.ag.queue||v.ag.conv||v.gateState==="FADE_OUT_WHILE_WALKING")protectedCount++;
 }else{removePedSpatial(v);free.push(v)}
 const cb=crowdBudget.update(marketId,dt,load,totalPool,protectedCount,minProtected);
 const left=opening?Math.max(0,cb.target-minProtected-ordered.length):0;
 if(initial&&opening){initial=false;metrics.preloaded=0;const initCnt=areaG?Math.min(left,Array.isArray(cfg.initialActiveVisitors)?cfg.initialActiveVisitors[0]+Math.floor(rngBehav()*(cfg.initialActiveVisitors[1]-cfg.initialActiveVisitors[0]+1)):8+Math.floor(rngBehav()*3)):Math.max(8,Math.round(left*.6));warmStart(initCnt);nextEntry=simTime+2.5+rngBehav()*2.5}
 else if(left>0&&simTime>=nextEntry){
  if(areaG){const cnt=Math.min(left,Math.floor(cb.budget),cb.budget>=2&&rngBehav()<.45?2:1);let ok=0;for(let k=0;k<cnt;k++)if(_areaSpawnGate())ok++;if(ok){crowdBudget.consume(marketId,ok);nextEntry=simTime+2.4+rngBehav()*3.2}else nextEntry=simTime+1.5}
  else{
   pending??=intention(Math.min(4,cb.target-minProtected));
   if(pending.size>cb.target-minProtected)pending=null;
   if(pending&&!clearEntry(pending.origin)){nextEntry=simTime+1.2;pending=null}
   if(pending&&pending.size<=left&&cb.budget>=pending.size&&admit(pending,false)){
    nextEntry=simTime+2.8+rngBehav()*3.6;
    crowdBudget.consume(marketId,pending.size);pending=null;
   }
  }
 }
 /* เรียงลำดับมาตรฐานคงที่โดยไม่ขึ้นกับลำดับในอาเรย์ดิบ แล้ววางแผนบนสแนปช็อตก่อน Commit พร้อมกัน */
 ordered.sort(order);
 for(const v of ordered){
  if(v._spawnEpoch!==stepEpoch)advance(v,dt,opening);
  v._resolved=stepEpoch;
 }
 for(const v of ordered){
  commitVisitor(v,dt);
  if(v.ag.active)updateMind(v,dt,tier,inView);
 }
}
function order(a,b){return Number(b.turning)-Number(a.turning)||b.stuckT-a.stuckT||a.ag.id-b.ag.id}
function updateMind(v,dt,tier,inView=!0){
 if(v.kind==="visitor")v.ag.plan.cursor=v.turning?2:v.leg?v.alpha<1?4:3:v.alpha<1?0:1;
 if(v.kind==="child")v.ag.plan.cursor=v.state==="slide"?4:v.state==="climb"?2:v.state==="sit"?3:v.state==="play"?1:v.state==="exit"?5:0;
 if(v.kind==="vendor"){
  v.ag.plan.cursor=v.ag.client?2:v.ag.next?1:0;
  v.ag.marketSample=inView&&tier===0?marketSample(v.ag,simTime):0;
 }
 const tr=tier===2?2:tier===1?1:0;v.ag.ps=v.ps;v.ag.alpha=v.alpha*openAlpha;v.ag.sit=v.sit||+!!v.seated;const t=v.ag.ticks;think(v.ag,dt,tr,simTime,null,inView);
 metrics.decisionTicksByTier[tr]+=v.ag.ticks-t;
}
let load=0;

/* 5. ระบบยุบเด้งพื้นบ้านลม 7-10% ตามจำนวนเด็กภายใน 0-5 ฅน (ใช้สูตรเดียวกับ GPU Shader) */
function sampleFloorDeform(wx,wz){
if(!bpData||!bounceUniforms.uCap.value)return 0;
let sum=0;
for(let i=0;i<8;i++){
const v=bpKidVecs[i];
if(v.w>.5){
const dx=wx-v.x,dz=wz-v.z;
sum+=v.z*Math.exp(-(dx*dx+dz*dz)*BALL_PIT_MOTION.falloff);
}
}
return Math.min(sum,bounceUniforms.uCap.value)*bpData.floorT;
}
function updatePlaygroundBounce(dt,isOpen){
if(!bpData)return;
let activeInside=0,impact=0;
const motion=BALL_PIT_MOTION,damp=1-Math.exp(-dt/motion.damping);
for(let i=0;i<childOwners.length;i++){
const ow=childOwners[i];
const inside=isOpen&&ow.alpha>.2&&(ow.state==="play"||ow.state==="landing"||ow.state==="enter");
const targetImp=inside?(ow.state==="landing"?1:motion.rest):0;
if(inside)impact=Math.max(impact,ow.state==="landing"?1:ow._moving?.55:.12);
ow.imp+=(targetImp-ow.imp)*damp;
if(inside)activeInside++;
if(i<8)bpKidVecs[i].set(ow.x,ow.z,ow.imp,ow.imp>.01?1:0);
}
for(let i=childOwners.length;i<8;i++)bpKidVecs[i].set(0,0,0,0);
const cap=isOpen?bpDeformCap(activeInside):0;
bounceUniforms.uCap.value+=(cap-bounceUniforms.uCap.value)*damp;
bounceUniforms.uRebound.value+=(impact-bounceUniforms.uRebound.value)*damp;
if(activeInside>metrics.maxActiveChildren)metrics.maxActiveChildren=activeInside;
if(bounceUniforms.uCap.value>metrics.maxBounceRatio)metrics.maxBounceRatio=bounceUniforms.uCap.value;
}

/* 6. อัปเดตเด็กเล่นบ้านลม 9 สถานะ (คงความสมจริงเดิม: ปีนขั้นจริง นั่งสไลด์ 85% ไม่ชนกัน) */
function nextRound(ow){
 const plan=ow.rounds;
 ow.round=plan[ow.roundIdx++%plan.length];
 ow.tx=ow.round.x;ow.tz=ow.round.z;ow.targetAge=0;
}
function findSafeSlideZ(ow){
 const z=ow.round.slide;
 for(const x of childOwners)if(x!==ow){
 if((x.state==="sit"||x.state==="slide"||x.state==="landing")&&Math.abs(x.slideZ-z)<.19)return null;
 if(ow.state==="climb"&&x.state==="sit")return null;
 if(x.alpha>.01&&x.lx>=bpData.frontX-.04&&x.lx<bpData.frontX+.19&&Math.abs(x.lz-z)<.155)return null;
}
 return z;
}
function pickPlayTarget(ow){nextRound(ow)}
// เก็บแนวก้าวจริงของเด็กที่ขยับไปแล้วสำหรับผู้ฅนที่กำลังสวนทางในก้าวเดียวกัน
function childSegment(u){
 const to=getHumanPoseEnvelope(u.ps,WALK_STRIDE_CHILD,u.sit||0,probeEnv);
 to.x=u.x;to.z=u.z;to.yaw=u.yaw;
 return humanSegment(segB,u._beforePlay||to,to);
}
function stepChild(ow,dt,isOpen){
if(!bpData)return;
const{bx,by,bz,cs,sn,hS,floorT,deckH,backX,frontX,climbZCenter,climbSteps}=bpData;
ow.stateT+=dt;ow.targetAge+=dt;ow._moving=!1;
ow.alpha=isOpen?Math.min(1,ow.alpha+dt*1.8):Math.max(0,ow.alpha-dt*2.2);
const moveLocal=(tx,tz,spd)=>{
const dx=tx-ow.lx,dz=tz-ow.lz,d=Math.hypot(dx,dz);
if(d<.009){ow.stalled=ow.avoid=0;ow.bestD=Infinity;return true}
if(d<ow.bestD-.008){ow.stalled=0;ow.bestD=d}else ow.stalled+=dt;
ow.avoid=Math.max(0,ow.avoid-dt);
if(ow.stalled>.65&&ow.state==="play"){
 // เปลี่ยนเป้าหมายบนเบาะเฉพาะเมื่อถูกขวาง เลือกช่องที่ห่างจากเพื่อน
 let best=-1;
 for(let i=0;i<6;i++){
  const x=frontX+.22+.17*(i%2),z=(Math.floor(i/2)-1)*.29;
  let clear=1;
  for(const u of childOwners)if(u!==ow&&u.alpha>.01)clear=Math.min(clear,(u.lx-x)**2+(u.lz-z)**2);
  if(clear>best){ow.tx=x;ow.tz=z;best=clear}
 }
 ow.stalled=ow.avoid=0;ow.bestD=Infinity;return false;
}
const step=Math.min(d,spd*dt);
let nx,nz,ok=false;
for(let k=0;k<5;k++){
 const turn=k===0?0:(k%2?ow.detour:-ow.detour)*(k>2?1.45:.75);
 if(k&&!(k%2)&&ow.avoid>0)continue;
 if(k&&(ow.state==="sit"||ow.state==="climb"&&ow.stepIdx>0))break;
 const c=Math.cos(turn),s=Math.sin(turn);
 nx=ow.lx+(dx*c-dz*s)*step/d;nz=ow.lz+(dz*c+dx*s)*step/d;
 if(k&&(nx<frontX+.025||nx>hS+.16||Math.abs(nz)>(nx>hS-.14?.22:.56)))continue;
 ok=true;
 const candWx=bx+nx*cs+nz*sn,candWz=bz-nx*sn+nz*cs;
 const cYaw=previewTurn(ow.yaw,Math.atan2((nx-ow.lx)*cs+(nz-ow.lz)*sn,-(nx-ow.lx)*sn+(nz-ow.lz)*cs),dt,2*Math.PI/3);
 const ce0=getHumanPoseEnvelope(ow.ps,WALK_STRIDE_CHILD,ow.sit||0,candEnv);
 segA.x0=ow.x;segA.z0=ow.z;segA.yaw0=ow.yaw;segA.hx0=ce0.hx;segA.hz0=ce0.hz;segA.cz0=ce0.cz;segA.r0=ce0.boundR;
 segA.x1=candWx;segA.z1=candWz;segA.yaw1=cYaw;segA.hx1=ce0.hx;segA.hz1=ce0.hz;segA.cz1=ce0.cz;segA.r1=ce0.boundR;
 for(const u of childOwners){
  if(ow===u||u.alpha<.01||Math.abs(ow.ly-u.ly)>.22)continue;
  childSegment(u);
  const sd0=humanObbSignedDist(segA.x0,segA.z0,segA.yaw0,segA.hx0,segA.hz0,segA.cz0,segB.x0,segB.z0,segB.yaw0,segB.hx0,segB.hz0,segB.cz0);
  if(sd0<HARD_MARGIN){
   const sd1=humanObbSignedDist(segA.x1,segA.z1,segA.yaw1,segA.hx1,segA.hz1,segA.cz1,segB.x1,segB.z1,segB.yaw1,segB.hx1,segB.hz1,segB.cz1);
   if(sd1<=sd0+1e-4){ok=false;break}
  }else if(!sweptHumanObbClear(segA,segB,HARD_MARGIN,pairStats,sweepOut)){ok=false;break}
 }
 if(ok){if(k){ow.detour=Math.sign(turn);ow.avoid=.42}break}
}
if(!ok)return false;
const mx=nx-ow.lx,mz=nz-ow.lz;
ow.lx=nx;ow.lz=nz;ow.gait+=step*14;if(step>1e-5)ow._moving=!0;
const desired=Math.atan2(mx*cs+mz*sn,-mx*sn+mz*cs);
ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
return (nx-tx)**2+(nz-tz)**2<1e-6;
};
if(ow.lastState!==ow.state){
 ow.lastState=ow.state;ow.bestD=Infinity;ow.stalled=ow.avoid=0;ow.detour=ow.lz>0?-1:1;
}
ow.sit=0;ow.ag.busy=ow.state==="climb";
if(ow.state==="cooldown"){
// เด็กพักบริเวณนอกทางเข้าด้วยจุดรอที่ไม่ทับกัน และให้สิทธิ์เข้าได้ทีละฅนตามลำดับที่พักครบก่อน
ow.ly=0;
const waitSlots=[[hS+.15,.16],[hS+.15,-.24],[hS+.27,.20],[hS+.27,-.20],[hS+.27,0]];
const doorwayBusy=childOwners.some(k=>k!==ow&&(k.state==="exit"||k.state==="approach"||k.state==="enter"||(k.state!=="cooldown"&&k.alpha>.01&&k.lx>hS-.13&&Math.abs(k.lz)<.22)));
let nextEntrant=null,bestOver=-Infinity;
if(isOpen&&!doorwayBusy){
 for(const k of childOwners){
  if(k.state!=="cooldown"||k.stateT<=k.cooldownDur)continue;
  const over=k.stateT-k.cooldownDur;
  if(over>bestOver+1e-6||(Math.abs(over-bestOver)<=1e-6&&(!nextEntrant||k.ag.id<nextEntrant.ag.id))){bestOver=over;nextEntrant=k}
 }
}
if(nextEntrant===ow){
 const atDoor=moveLocal(hS+.14,.09,.19);
 if(atDoor||Math.hypot(ow.lx-(hS+.14),ow.lz-.09)<.05){ow.state="approach";ow.stateT=0;ow._cdReported=!1}
 else if(ow.stalled>4){
  if(!ow._cdReported){ow._cdReported=!0;coreRecovery.report({domain:"child",actorId:ow.ag.id,module:"ระบบการเดินตลาด",x:ow.x,z:ow.z,state:ow.state,reason:"CHILD_DOOR_APPROACH_STALL",gate:"stepChild:cooldown",stuckSec:ow.stalled,simTime,action:"direct_approach",result:"entered"})}
  ow.state="approach";ow.stateT=0;
 }
}else{
 const waiters=childOwners.filter(k=>k.state==="cooldown"&&k!==nextEntrant).sort((a,b)=>(b.stateT-b.cooldownDur)-(a.stateT-a.cooldownDur)||a.ag.id-b.ag.id);
 const slotIdx=Math.max(0,waiters.indexOf(ow))%waitSlots.length;
 const[wxT,wzT]=waitSlots[slotIdx];
 moveLocal(wxT,wzT,.19);
}
}else if(ow.state==="approach"){
ow.ly=0;
if(moveLocal(hS-.04,.09,.20)){ow.state="enter";ow.stateT=0;}
else if(ow.stateT>4.5){
 coreRecovery.report({domain:"child",actorId:ow.ag.id,module:"ระบบการเดินตลาด",x:ow.x,z:ow.z,state:ow.state,reason:"CHILD_APPROACH_TIMEOUT",gate:"stepChild:approach",stuckSec:ow.stateT,simTime,action:"yield_to_cooldown",result:"requeued"});
 ow.state="cooldown";ow.stateT=0;ow.cooldownDur=1.5;
}
}else if(ow.state==="enter"){
ow.ly=floorT;
if(moveLocal(frontX+.14,ow.round.z*.25,.22)||ow.stateT>3.5){ow.state="play";ow.stateT=0;}
}else if(ow.state==="play"){
ow.ly=floorT;

moveLocal(ow.tx,ow.tz,.22);
if(ow.stateT>ow.round.play){
if(ow.round.exit){
 if(!childOwners.some(k=>k!==ow&&(k.state==="enter"||k.state==="approach"||k.state==="exit"))){ow.state="exit";ow.stateT=0}
}else if(!childOwners.some(k=>k!==ow&&(k.state==="climb"&&k.stepIdx<2||
 k.state==="play"&&!k.round.exit&&k.stateT-k.round.play>ow.stateT-ow.round.play+.08))){
 ow.state="climb";ow.stateT=0;ow.stepIdx=0;ow.atSteps=false;
}
}
}else if(ow.state==="climb"){
const stp=climbSteps[Math.min(climbSteps.length-1,ow.stepIdx)];
const near=Math.hypot(ow.lx-stp.x,ow.lz-stp.z);
ow.ly+=(stp.y-ow.ly)*Math.min(1,dt*(near<.16?8:0));
ow.ag.arm=.5+.35*Math.sin(ow.gait);
if(!ow.atSteps){
 ow.atSteps=moveLocal(frontX+.045,stp.z,.255);
 if(ow.stateT>6&&!ow.atSteps){ow.state="play";ow.stateT=ow.round.play-1.1}
}
else if(moveLocal(stp.x,stp.z,.18)){
if(ow.stepIdx<climbSteps.length-1)ow.stepIdx++;
else{
ow.waitSlideT+=dt;
if(ow.waitSlideT>=.25||ow.stateT<.4){
ow.waitSlideT=0;
const sz=findSafeSlideZ(ow);
if(sz!==null){ow.slideZ=sz;ow.state="sit";ow.stateT=0;ow.slideProg=0;}
}
}
}
}else if(ow.state==="sit"){
ow.sit=1;ow.ly=deckH;
if(moveLocal(backX+.05,ow.slideZ,.30)&&ow.stateT>.45&&findSafeSlideZ(ow)!==null){ow.state="slide";ow.stateT=0;ow.slideProg=0;}
}else if(ow.state==="slide"){
ow.sit=1;
const nextProg=Math.min(1,ow.slideProg+dt*(.55+.75*ow.slideProg));
const nlx=backX+.05+(frontX-backX-.05)*nextProg,nlz=ow.slideZ;
const nly=deckH+(floorT-deckH)*nextProg+.022*bpData.sc*Math.sin(Math.PI*nextProg);
const desired=Math.atan2(cs,-sn),nyaw=previewTurn(ow.yaw,desired,dt,2*Math.PI/3);
const nwx=bx+nlx*cs+nlz*sn,nwz=bz-nlx*sn+nlz*cs;
const ce=getHumanPoseEnvelope(ow.ps,0,1,candEnv);
segA.x0=ow.x;segA.z0=ow.z;segA.yaw0=ow.yaw;segA.hx0=ce.hx;segA.hz0=ce.hz;segA.cz0=ce.cz;segA.r0=ce.boundR;
segA.x1=nwx;segA.z1=nwz;segA.yaw1=nyaw;segA.hx1=ce.hx;segA.hz1=ce.hz;segA.cz1=ce.cz;segA.r1=ce.boundR;
let slideOk=!0;
for(const u of childOwners){
 if(ow===u||u.alpha<.01||Math.abs(nly-u.ly)>.22)continue;
 childSegment(u);
 if(!sweptHumanObbClear(segA,segB,HARD_MARGIN,pairStats,sweepOut)){slideOk=!1;break}
}
if(slideOk){
 ow.slideProg=nextProg;ow.lx=nlx;ow.lz=nlz;ow.ly=nly;
 ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
 if(ow.slideProg>=1){ow.state="landing";ow.stateT=0;}
}
}else if(ow.state==="landing"){
ow.ly=floorT;ow.sit=Math.max(0,1-ow.stateT/.35);
if(moveLocal(frontX+.18,ow.slideZ,.24)||ow.stateT>.9){ow.state="play";ow.stateT=0;pickPlayTarget(ow);}
}else if(ow.state==="exit"){
ow.ly=floorT;
if(ow.stateT>7){ow.state="play";ow.stateT=ow.round.play-1.5}
else if(moveLocal(hS+.14,-.09,.22)){ow.state="cooldown";ow.stateT=0;ow.cooldownDur=ow.round.cool;nextRound(ow);}
}
const wx=bx+ow.lx*cs+ow.lz*sn,wz=bz-ow.lx*sn+ow.lz*cs;
const floor=groundY(wx,wz);
if(ow.lx>hS-.07)ow.ly=floor-by+(by+floorT-floor)*Math.max(0,Math.min(1,(hS+.14-ow.lx)/.21));
const deform=(ow.state==="play"||ow.state==="landing"||ow.state==="enter")?sampleFloorDeform(wx,wz):0;
ow.x=wx;ow.y=by+ow.ly-deform;ow.z=wz;
ow.ag.pos.x=ow.x;ow.ag.pos.y=ow.y;ow.ag.pos.z=ow.z;
}

/* 7. ตรรกะการตัดสินใจผ่านระบบพฤติกรรมส่วนกลาง (ตามนโยบายกลาง) */
/* 9. ลูปอัปเดตหลักของระบบการเดินตลาด (Adaptive Intelligence ตามนโยบายกลาง + Render Interpolation) */
const tmpMat=new THREE.Matrix4,tmpPos=new THREE.Vector3,tmpQuat=new THREE.Quaternion,tmpScale=new THREE.Vector3,tmpEuler=new THREE.Euler,tmpSphere=new THREE.Sphere;
const frustum=new THREE.Frustum,projMat=new THREE.Matrix4;
const humanClock=createHumanClock();
let staffed=false,simTime=0,openAlpha=0,progress=0,lodTier=0;
const gestureScales=[1,.5,0];
const sortedChildren=[...childOwners].sort((a,b)=>a.ag.id-b.ag.id);

// ตรวจก่อนส่งให้เชดเดอร์ หากพื้นที่ไม่พอให้ลดท่าทางเฉพาะจังหวะนั้น
// รักษาตำแหน่งเดินจริงและท่านั่งประจำที่ของผู้ขาย
function fitGesture(v,p){
 const q=v._display,baseSit=actorSit(v);
 const nearby=coreSpatial.queryBounds(v.x-.45,v.z-.45,v.x+.45,v.z+.45,"pedestrian",spatialBuf);
 for(const k of gestureScales){
  const sit=baseSit+(p.sit-baseSit)*k,lean=p.lean*k,yaw=v.yaw+p.shift*k;
  getHumanPoseEnvelope(v.ps,p.stride*k,sit,q,p.handR*k,p.handL*k,lean);
  const shift=v.seated ? .118*v.ps*Math.sin(lean) : 0;
  q.x=v.x-shift*Math.sin(yaw);q.z=v.z-shift*Math.cos(yaw);q.yaw=yaw;
  let clear=true;
  for(const hit of nearby){
   const u=hit.data;
   if(!u||v===u||Math.abs(v.y-u.y)>.25)continue;
   const a=u._display.epoch===stepEpoch?u._display:u._env;
   const x=a===u._env?u.x:a.x,z=a===u._env?u.z:a.z;
   if((x-q.x)**2+(z-q.z)**2>(a.boundR+q.boundR+HARD_MARGIN)**2)continue;
   if(humanObbSignedDist(q.x,q.z,yaw,q.hx,q.hz,q.cz,x,z,a===u._env?u.yaw:a.yaw,a.hx,a.hz,a.cz)<HARD_MARGIN){clear=false;break}
  }
  if(clear||!k){
   q.epoch=stepEpoch;
   if(k!==1){p.lean=lean;p.shift*=k;p.stride*=k;p.sit=sit;p.handR*=k;p.handL*=k}
   return;
  }
 }
}
function update(dtRaw,lightParam,modeArg,camArg,token){
 const catchUpDebt=humanElapsed(humanClock,dtRaw,token);
 if(!catchUpDebt&&humanClock.started)return;
 humanClock.started=true;
 metrics.maxCatchUpSec=Math.max(metrics.maxCatchUpSec,catchUpDebt);
 const mode=modeArg||(typeof p.getWorldMode==="function"?p.getWorldMode():p.worldMode)||"golden";
 worldMode=mode;
 const isOpen=scheduled(cfg,mode);
 const loadLevel=typeof p.getLoadLevel==="function"?p.getLoadLevel():(p.loadLevel||0);

 /* เชื่อมบริบทเวลาโลกเข้าพูลผู้ฅน (ซ่อนร่มส่วนตัวคืนแห้งอัตโนมัติ) */
 pool.setContext({worldMode:mode,isRaining:!1});

 /* คำนวณ LOD + Frustum Culling ของทั้งตลาด 1 ครั้งต่อเฟรม */
 let inView=!0,camDistSq=400;
 if(camArg&&camArg.isCamera){
  camArg.updateMatrixWorld();
  projMat.multiplyMatrices(camArg.projectionMatrix,camArg.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projMat);
  inView=frustum.intersectsSphere(tmpSphere.set(boundCenter,boundRadius));
  if(!inView&&cfg.walkLinks)inView=visitorOwners.some(v=>v.link&&frustum.intersectsSphere(tmpSphere.set(v.ag.pos,.45)));
  camDistSq=camArg.position.distanceToSquared(boundCenter);
  lodTier=level(lodTier,camDistSq);
 }else{
  lodTier=0;
 }
 const rates=CORE_POLICY.rates;
 const centralGain=market.resolveCentralGain(lightParam);

 /* แบ่งช่วง State Catch-up เป็นก้าวย่อย <= 0.25 วินาที พร้อมตรวจ Swept Collision ตลอดเส้นทางและซิงก์ simTime */
 let subSteps=0,lastSubDt=0;
 const isCatchUp=catchUpDebt>CORE_POLICY.humanTime.maxStep+1e-6;
 const runSubStep=(subDt)=>{
  simTime+=subDt;
  lastSubDt=subDt;
  progress=Math.max(0,Math.min(1,progress+(isOpen?subDt:-subDt)/MARKET_FADE_SECONDS));
  openAlpha=progress*progress*(3-2*progress);
  if(progress===0&&!isOpen){
   initial=true;nextEntry=0;
   for(const v of visitorOwners)if(v.ag.active){removePedSpatial(v);activate(v.ag,false);clearStop(v);v.gateState="INACTIVE";v.route=null;v.itinerary=v.groupMembers=null}
   if(staffed){
    for(const v of vendorOwners){removePedSpatial(v);activate(v.ag,false)}
    for(const v of childOwners){removePedSpatial(v);activate(v.ag,false);v.alpha=0;v.imp=0}
    staffed=false;
   }
   pending=null;locks.length=0;
   return!1;
  }
  if(!staffed){
   for(const v of vendorOwners){activate(v.ag,true,v.ag.trait,{station:v.stallId});v.ag.heading=v.yaw;syncPedSpatial(v,v.x,v.z)}
   for(let j=0;j<childOwners.length;j++){
    const v=childOwners[j];activate(v.ag,true,v.ag.trait,{rounds:v.rounds});
    v.roundIdx=0;nextRound(v);v.state="play";v.stateT=j*.33;v.stepIdx=0;v.ly=bpData.floorT;
    v.lx=bpData.frontX+.14+.22*Math.floor(j/4);v.lz=(j%4-1.5)*.23;
    v.x=bpData.bx+v.lx*bpData.cs+v.lz*bpData.sn;v.z=bpData.bz-v.lx*bpData.sn+v.lz*bpData.cs;
    v.y=bpData.by+v.ly;v.sit=0;
   }
   staffed=true;
  }
  load=loadLevel;
  if(bpData){
   bounceUniforms.uTime.value=simTime;
   for(const v of sortedChildren){
    const q=getHumanPoseEnvelope(v.ps,WALK_STRIDE_CHILD,v.sit,v._beforePlay??={});
    q.x=v.x;q.z=v.z;q.yaw=v.yaw;
   }
   for(const v of sortedChildren){stepChild(v,subDt,progress>0);updateMind(v,subDt,lodTier,inView)}
   updatePlaygroundBounce(subDt,progress>0);
  }
  traffic(subDt,isOpen,inView,lodTier);
  const _staggerP=(e,t,r)=>{if(e<=t)return 0;if(e>=r)return 1;const n=(e-t)/(r-t);return n*n*(3-2*n)};
  if(cfg.staggerFade&&childOwners.length)for(let ci=0;ci<childOwners.length;ci++)childOwners[ci].alpha*=_staggerP(openAlpha,.14+.16*(ci%4)/3,.70+.16*(ci%4)/3);
  for(let vi=0;vi<vendorOwners.length;vi++){
   const vo=vendorOwners[vi];
   vo.alpha=cfg.staggerFade?_staggerP(openAlpha,.08+.24*(vi*7%11)/10,.62+.24*(vi*7%11)/10):1;
   updateMind(vo,subDt,lodTier,inView);
  }
  return!0;
 };

 let activeMarket=!0;
 subSteps=stepHumanTime(catchUpDebt,dt=>activeMarket=runSubStep(dt));
 if(isCatchUp)metrics.catchUpSteps+=subSteps;
 metrics.catchUpDebtSec=0;
 const dt=lastSubDt;
 root.userData.marketRenderRate=progress===0&&!isOpen?0:inView?rates.market[progress<1?0:lodTier]:rates.marketHidden;
 market.applyVisualState(openAlpha,centralGain,lodTier,simTime,mode);
 if(!activeMarket){
  pool.reset();pool.end();
  return;
 }
/* เรนเดอร์เฉพาะเมื่ออยู่ในมุมกล้อง (อ่านช่วงเวลาปัจจุบันเมื่อกลับเข้าจอ) */
if(!inView){
pool.reset();pool.end();
return;
}
/* แสงสะท้อนจากทางเดินเฉพาะวัสดุผู้ฅนตลาด */
pool.style.emissive.setRGB(.036,.033,.028);
pool.style.emissiveIntensity=centralGain;
pool.begin(camArg||null);
for(let i=0;i<owners.length;i++){
const ow=owners[i];
if(ow.kind==="visitor"&&(ow.gateState==="INACTIVE"||ow.alpha<=.001))continue;
const a=ow.alpha*openAlpha;
if(a<=.001)continue;
const ag=ow.ag;
/* ตำแหน่งหลังเร่ง เบรก และตรวจระยะแล้ว ห้ามเกลี่ยซ้ำจนทะลุผู้ยืน */
ow.rx=ow.x;ow.ry=ow.y;ow.rz=ow.z;
tmpPos.set(ow.rx,ow.ry,ow.rz);
const tier=pool.classify(ag,tmpPos,.45);
if(!ag.inView||tier>=2)continue;
const pose=evalMarketHumanPose(ow,ag,tier,ow._pose||(ow._pose=createHumanPose()),dt,simTime);
fitGesture(ow,pose);
tmpEuler.set(pose.lean,ow.yaw+pose.shift,0,"YXZ");
if(ow.kind==="visitor"){
 const drop=.071*pose.sit;
 ag.footDelta=drop+Math.tan(pose.lean)*.1584*pose.sit;
 tmpPos.y-=drop*ow.ps;
}else if(ow.kind==="vendor"&&ow.seated){
 // โน้มรอบจุดนั่ง คงก้อมไว้ที่เดิม
 const shift=.118*ow.ps*Math.sin(pose.lean),yaw=ow.yaw+pose.shift;
 tmpPos.x-=shift*Math.sin(yaw);tmpPos.z-=shift*Math.cos(yaw);
 tmpPos.y+=.118*ow.ps*(1-Math.cos(pose.lean));
}
tmpQuat.setFromEuler(tmpEuler);
tmpScale.setScalar(ow.ps);
tmpMat.compose(tmpPos,tmpQuat,tmpScale);
if(ag.action==="talk"&&tier===0){
 const sign=market.speechSign;
 ag.speechClearY=tmpPos.y+market.speechCover+ow.ps*.3;
 if(sign&&Math.hypot(tmpPos.x-sign.x,tmpPos.z-sign.z)<sign.halfW+ow.ps)ag.speechClearY=Math.max(ag.speechClearY,sign.top+ow.ps*.3);
}
const far=tier>=1;pool.put(tier,tmpMat,0xffffff,pose.stride,pose.sit,far?a*.45:a,far?0:pose.handR,far?0:pose.handL,far?0:ag.marketSample||0);
}
pool.end();
}

coreSpatial.upsert("market:"+marketId,{domain:"land",x:boundCenter.x,y:boundCenter.y,z:boundCenter.z,r:boundRadius,priority:10,data:{market,cfg,edgeAt,segClear,crossings,linkedWalks}});
function dispose(){coreSpatial.remove("market:"+marketId);
unregisterZone?.();
for(const ow of owners){
removePedSpatial(ow);
if(ow.kind==="visitor")clearStop(ow);
cancel(ow.ag);
activate(ow.ag,!1);
}
crowdBudget.unregister(marketId);
pool.dispose();
}

return{
update,
dispose,
getStats:()=>({
vendorCount,
childCount,
maxVisitors,
totalPool,
activeVisitors:visitorOwners.filter(v=>v.gateState!=="INACTIVE").length,
metrics:{...metrics,groupCounts:{...metrics.groupCounts}},
bpAccessAudit:ballPit?.accessOpening?(()=>{
 const ao=ballPit.accessOpening,laneLat=lane(ao.s,-ao.side);
 locate(ao.s,laneLat,aim);
 const connected=segClear(aim.x,aim.z,ao.x,ao.z,BODY_RADIUS);
 const queueClear=ao.queueSlots.every(qs=>pointClear(qs.x,qs.z,BODY_RADIUS)&&Math.abs(qs.lat)-Math.abs(laneLat)>BODY_RADIUS+HARD_MARGIN);
 return{connected,queueClear,mainChannelsContinuous:true,openingWidth:ao.width,minOpposingPassW:ao.minOpposingPassW,entranceDot:ao.entranceDot};
})():null
})
};
}
/* ตลาดแนวยาวใช้การสร้าง ทะเบียน และคืนพูลชุดเดียวกัน */
export function buildStreetMarket(cfg,p){
const parent=p.group||p.monumentGroup;
if(!p.THREE||!parent)return null;

/* ล้างอินสแตนซ์เดิมของตลาดนี้ก่อนสร้างใหม่ (ไม่แตะแลนด์มาร์กอื่น) */

const prev=parent.children.find(ch=>ch?.name===cfg.rootName);
if(prev){
try{prev.userData?.dispose?.();}catch{}
prev.removeFromParent();
}

/* ท่าเรือยังไม่พร้อมเมื่อโหลดโมดูลครั้งแรก รอรอบอัปเดตเดิมหลังระบบเรือสร้างท่า */
if(cfg.layoutMode!=="inland_street"&&cfg.layoutMode!=="roadside_hall"&&p.marketSurface&&!p.marketSurface()?.ports?.length){
 let instance=null;
 const local={...p,updaters:[]};
 return {update(dt,light,mode,cam){
  if(!instance&&p.marketSurface()?.ports?.length)instance=buildStreetMarket(cfg,local);
  instance?.update(dt,light,mode,cam);
 },dispose(){instance?.dispose()}};
}
const market=buildMarketCore(cfg,p);
if(!market)return null;
if(market.status==="BLOCKED"){console.warn(market.reason);
return{status:"BLOCKED",reason:market.reason,root:null,update:()=>{},dispose:()=>{},stats:market};
}

const walk=createMarketWalk(market,cfg,p);
if(walk.status==="BLOCKED"){market.dispose();console.warn(walk.reason);return walk}
let disposed=!1;
const update=(dt,lightParam,modeArg,camArg)=>{
if(disposed)return;
walk.update(dt,lightParam,modeArg,camArg);
};
const dispose=()=>{
if(disposed)return;
disposed=!0;
if(Array.isArray(p.updaters)){
const idx=p.updaters.indexOf(update);
if(idx>=0)p.updaters.splice(idx,1);
}
walk.dispose();
market.dispose();
};

const getStats=()=>({...market.stats,walk:walk.getStats()});
market.root.userData.dispose=dispose;
market.root.userData.getStats=getStats;

return{
status:"READY",
root:market.root,
update,
dispose,
getStats,
stats:market.stats
};
}