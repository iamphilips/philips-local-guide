import{humans,agent,activate,cancel,think,talk,talkGroup,leave,turn,isConversing,trade,lineUp,share,level,smoothTurn,crowdBudget}from"./ระบบผู้คน.js";
import{obbSeparated}from"./ระบบตลาด.js";

/* ระบบการเดินตลาดส่วนกลาง: ประตูเข้า-ออกสองทิศทางหัว-ท้าย, การเดินแบบวางแผนล่วงหน้า, กลุ่มผู้ฅน, แม่ค้าประจำ 100% และ Adaptive Human Intelligence 10/5/2/0.5 Hz */

const BODY_RADIUS=.068;
const WALK_SPEED_BASE=.22;
const FADE_RATE=1.45; /* เฟดร่างกายภายนอกเขตตลาดอย่างนุ่มนวล (~0.69 วิ ต่างจากของถือ 0.4 วิ) */

export function createMarketWalk(market,cfg,p={}){
const THREE=p.THREE;
const{
marketId,root,rngBehav,totalLen,edgeOff,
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

/* คำนวณค่าออฟเซ็ตช่องทางเดินซ้าย/ขวา (-1 / +1) ตลอดช่วงถนนตลาด */
const nWalk=36;
const laneLats=[new Float32Array(nWalk+1),new Float32Array(nWalk+1)];
const laneBase=.30*(market.rwScale||1.1);
const crossStations=[];
for(let k=0;k<=nWalk;k++){
const s=k/nWalk*totalLen;
const pt=sampleRoadS(s,new THREE.Vector3);
const tg=tangentRoadS(s,new THREE.Vector3);
const rx=tg.z,rz=-tg.x;
for(let li=0;li<2;li++){
const sign=li===0?-1:1;
let chosen=sign*laneBase;
const tries=[sign*laneBase,sign*(laneBase*.78),sign*(laneBase*1.16),sign*(laneBase*.52)];
for(const lat of tries){
if(pointClear(pt.x+rx*lat,pt.z+rz*lat,BODY_RADIUS+.025)){chosen=lat;break;}
}
laneLats[li][k]=chosen;
}
/* ตรวจจุดข้ามฝั่งกลางตลาดที่ผ่าน Swept-Disk ตลอดเส้นเชื่อมซ้าย-ขวา */
if(k>=4&&k<=nWalk-4){
const ax=pt.x+rx*laneLats[0][k],az=pt.z+rz*laneLats[0][k];
const bx=pt.x+rx*laneLats[1][k],bz=pt.z+rz*laneLats[1][k];
if(segClear(ax,az,bx,bz,BODY_RADIUS+.02))crossStations.push(s);
}
}
const sampleLaneLat=(laneIdx,s)=>{
const f=Math.max(0,Math.min(1,s/totalLen))*nWalk;
const i0=Math.min(nWalk-1,Math.floor(f)),t=f-i0;
return laneLats[laneIdx][i0]+(laneLats[laneIdx][i0+1]-laneLats[laneIdx][i0])*t;
};
const roadPoint=(s,lat,out=new THREE.Vector3)=>{
const pt=sampleRoadS(s,new THREE.Vector3);
const tg=tangentRoadS(s,new THREE.Vector3);
const rx=tg.z,rz=-tg.x;
const wx=pt.x+rx*lat,wz=pt.z+rz*lat;
return out.set(wx,groundY(wx,wz),wz);
};

/* 2. จองพูลผู้ฅนส่วนกลาง (100% แม่ค้าประจำทุกร้าน + เด็กบ้านลม 4-8 ฅน + ผู้เดินตลาด) */
const vendorCount=finalStalls.length;
const childCount=ballPit?(4+Math.floor(rngBehav()*5)):0;
const maxVisitors=Math.max(24,Math.min(48,Number.isFinite(cfg.visitorPoolMax)?cfg.visitorPoolMax:38));
const totalPool=vendorCount+childCount+maxVisitors;
const pool=humans(THREE,root,cfg.poolName||"ผู้ฅนถนนคนเดิน",totalPool,0,7);

const agents=[];
const owners=[];
const vendorOwners=[];
const childOwners=[];
const visitorOwners=[];
let nextAgentId=1;

/* แม่ค้าประจำ 100% (vendorCount === finalStalls.length) */
for(let i=0;i<vendorCount;i++){
const st=finalStalls[i],va=st.vendorAnchor;
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="vendor";
ag.pos={x:va.x,y:va.y,z:va.z};
ag.heading=va.yaw;
activate(ag,!0,ag.trait);
const ow={
kind:"vendor",ag,stall:st,stallId:st.stallId,
x:va.x,y:va.y,z:va.z,yaw:va.yaw,seated:va.seated,stoolY:va.stoolY||0,
ps:.42,alpha:0,gait:0,shiftT:rngBehav()*6.28,
reservedBy:null
};
agents.push(ag);owners.push(ow);vendorOwners.push(ow);
st.vendorOwner=ow;
}

/* เด็กเล่นบ้านลม 4-8 ฅน (คงพฤติกรรม 9 สถานะเดิมที่ผ่านตรวจรับแล้ว) */
for(let i=0;i<childCount;i++){
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="child";
ag.pos={x:bpData.bx,y:bpData.by,z:bpData.bz};
activate(ag,!0,ag.trait);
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
imp:0
};
agents.push(ag);owners.push(ow);childOwners.push(ow);
}

/* พูลผู้เดินตลาด (เริ่มต้น INACTIVE / alpha=0 ทุกคน — ห้ามโผล่กลางตลาดตั้งแต่โหลดครั้งแรก) */
for(let i=0;i<maxVisitors;i++){
const ag=agent(nextAgentId++,marketId,((i%3)+1));
ag.role="visitor";
ag.pos={x:0,y:0,z:0};
const ow={
kind:"visitor",ag,
gateState:"INACTIVE",
originGate:null,
groupId:0,groupType:"solo",groupMembers:null,
itinerary:null,stepIdx:0,
lane:0,s:0,lat:0,dir:1,
x:0,y:0,z:0,rx:0,ry:0,rz:0,
yaw:0,speed:0,maxSpeed:WALK_SPEED_BASE,
ps:.40+.05*rngBehav(),alpha:0,gait:0,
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
headAdmissions:0,tailAdmissions:0,
headExits:0,tailExits:0,
originExitViolations:0,
midMarketFadeViolations:0,
soloTalkViolations:0,
snapTurnViolations:0,
maxActiveChildren:0,
maxBounceRatio:0,
decisionTicksByTier:[0,0,0,0],
groupCounts:{solo:0,couple:0,friends:0,family:0}
};

/* 3. วางแผนการเดินแบบ Destination-Based Browsing 1 ครั้งนอกตลาดก่อนเข้า */
let nextGroupId=1;
const pickGroupType=()=>{
const r=rngBehav();
/* คู่รักมากที่สุด รองลงมาเดี่ยวและกลุ่มเพื่อน และครอบครัวน้อยที่สุด (ตามลำดับเชิงคุณภาพที่กำหนด) */
return r<.44?"couple":r<.70?"solo":r<.92?"friends":"family";
};
const groupSizeOf=(type)=>type==="solo"?1:type==="couple"?2:type==="friends"?3:Math.min(4,3+(rngBehav()<.4?1:0));

function buildItinerary(originId){
const dir=originId==="head"?1:-1;
const startLane=originId==="head"?0:1;
const oppLane=1-startLane;
const r=rngBehav();
const mode=r<.45?"full_length":r<.75?"mid_cross":r<.90?"multi_cross":r<.97?"same_aisle":"specific_shops";
const stops=[];
const pickStallsOnLane=(laneIdx,minS,maxS,maxCount)=>{
const wantRow=laneIdx===0?"left":"right";
const poolS=finalStalls.filter(st=>(st.row===wantRow||st.row==="center")&&st.s>=minS&&st.s<=maxS);
if(!poolS.length)return[];
const picked=[];
const n=Math.min(maxCount,poolS.length);
for(let k=0;k<n;k++){
const st=poolS[Math.floor(rngBehav()*poolS.length)%poolS.length];
if(!picked.includes(st))picked.push(st);
}
picked.sort((a,b)=>dir>0?a.s-b.s:b.s-a.s);
return picked;
};

const minS=gateways.head.lastObstacleS,maxS=gateways.tail.lastObstacleS;
if(mode==="full_length"){
for(const st of pickStallsOnLane(startLane,minS,maxS,2))stops.push({type:"stall",stall:st,lane:startLane,s:st.s,dir});
const farGate=originId==="head"?gateways.tail:gateways.head;
stops.push({type:"end_turn",s:farGate.safeTurnS,targetLane:oppLane,targetDir:-dir});
for(const st of pickStallsOnLane(oppLane,minS,maxS,2).reverse())stops.push({type:"stall",stall:st,lane:oppLane,s:st.s,dir:-dir});
}else if(mode==="mid_cross"&&crossStations.length){
const cs=pick(crossStations);
const lo=Math.min(originId==="head"?minS:cs,originId==="head"?cs:maxS);
const hi=Math.max(originId==="head"?minS:cs,originId==="head"?cs:maxS);
for(const st of pickStallsOnLane(startLane,lo,hi,1))stops.push({type:"stall",stall:st,lane:startLane,s:st.s,dir});
stops.push({type:"cross",s:cs,targetLane:oppLane,targetDir:-dir});
for(const st of pickStallsOnLane(oppLane,lo,hi,1).reverse())stops.push({type:"stall",stall:st,lane:oppLane,s:st.s,dir:-dir});
}else if(mode==="multi_cross"&&crossStations.length>=2){
const c1=crossStations[Math.floor(crossStations.length*.33)];
const c2=crossStations[Math.floor(crossStations.length*.66)];
const firstC=dir>0?c1:c2,secondC=dir>0?c2:c1;
stops.push({type:"cross",s:firstC,targetLane:oppLane,targetDir:dir});
stops.push({type:"cross",s:secondC,targetLane:startLane,targetDir:dir});
const farGate=originId==="head"?gateways.tail:gateways.head;
stops.push({type:"end_turn",s:farGate.safeTurnS,targetLane:oppLane,targetDir:-dir});
}else if(mode==="same_aisle"&&crossStations.length){
const cs=pick(crossStations);
stops.push({type:"uturn",s:cs,targetLane:startLane,targetDir:-dir});
}else{
const stList=pickStallsOnLane(startLane,minS,maxS,2);
for(const st of stList)stops.push({type:"stall",stall:st,lane:startLane,s:st.s,dir});
const turnS=crossStations.length?pick(crossStations):(originId==="head"?gateways.tail.safeTurnS:gateways.head.safeTurnS);
stops.push({type:"cross",s:turnS,targetLane:oppLane,targetDir:-dir});
}
return{mode,stops};
}

let admitCooldown=0;
function tryAdmitGroup(freeVisitors,maxAdd){
if(!freeVisitors.length||maxAdd<=0)return 0;
const gType=pickGroupType();
const wantSize=Math.min(groupSizeOf(gType),freeVisitors.length,maxAdd);
if(wantSize<=0)return 0;
/* สมดุลประตูหัวและท้ายตามการใช้งานจริง + สุ่มไม่ให้เป็นจังหวะตายตัว */
let headLoad=0,tailLoad=0;
for(const v of visitorOwners){
if(v.gateState==="FADE_IN_WHILE_WALKING"||v.gateState==="FADE_OUT_WHILE_WALKING"){
if(v.originGate==="head")headLoad++;else if(v.originGate==="tail")tailLoad++;
}
}
const pHead=headLoad<tailLoad?.68:tailLoad<headLoad?.32:.5;
const originId=rngBehav()<pHead?"head":"tail";
const gate=gateways[originId];
const lane=originId==="head"?0:1;
const dir=gate.dir;
const itin=buildItinerary(originId);
const gId=nextGroupId++;
const members=[];
const baseSpd=WALK_SPEED_BASE*(.88+.24*rngBehav());

for(let k=0;k<wantSize;k++){
const ow=freeVisitors[k];
const trait=1+Math.floor(rngBehav()*3);
activate(ow.ag,!0,trait);
ow.gateState="RESERVED_AT_ORIGIN";
ow.originGate=originId;
ow.groupId=gId;
ow.groupType=wantSize===1?"solo":gType;
ow.groupMembers=members;
ow.itinerary=itin;
ow.stepIdx=0;
ow.lane=lane;
ow.dir=dir;
/* เว้นระยะเริ่มต้นนอกตลาดให้สมาชิกกลุ่มไม่ทับเท้ากัน */
const staggerS=k*.18*dir;
ow.s=gate.externalSpawnS-staggerS;
const sideStagger=wantSize===2?(k===0?-.05:.05):(k%2?-.045:.045);
ow.lat=sampleLaneLat(lane,originId==="head"?0:totalLen)+sideStagger;
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=ow.rx=pt.x;ow.y=ow.ry=pt.y;ow.z=ow.rz=pt.z;
ow.yaw=Math.atan2(tg.x*dir,tg.z*dir);
ow.ag.heading=ow.yaw;
ow.ag.pos.x=ow.x;ow.ag.pos.y=ow.y;ow.ag.pos.z=ow.z;
ow.alpha=0;
ow.speed=0;
ow.maxSpeed=baseSpd*(.96+.08*rngBehav());
ow.gait=0;ow.dwellT=0;ow.targetStall=null;ow.stuckT=0;ow.lastS=ow.s;ow.turning=!1;
ow.gateState="FADE_IN_WHILE_WALKING";
members.push(ow);
}
if(originId==="head")metrics.headAdmissions+=wantSize;else metrics.tailAdmissions+=wantSize;
metrics.groupCounts[members[0].groupType]=(metrics.groupCounts[members[0].groupType]||0)+1;
return wantSize;
}

/* 4. ตาราง Spatial Hash Grid สำหรับหลบหลีกผู้ฅนระยะใกล้ (ไม่วนเทียบทุกคู่) */
const grid=new Map;
const cellKey=(x,z)=>((Math.floor(x/.4)&0xffff)<<16)|(Math.floor(z/.4)&0xffff);
function rebuildSpatialGrid(){
grid.clear();
for(let i=0;i<visitorOwners.length;i++){
const ow=visitorOwners[i];
if(ow.gateState==="INACTIVE"||ow.gateState==="RELEASED")continue;
const k=cellKey(ow.x,ow.z);
let arr=grid.get(k);
if(!arr){arr=[];grid.set(k,arr);}
arr.push(ow);
}
}
function computeSeparation(ow){
let fx=0,fz=0,blocked=!1;
const cx=Math.floor(ow.x/.4),cz=Math.floor(ow.z/.4);
const minDist=BODY_RADIUS*2.25;
for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
const arr=grid.get((((cx+dx)&0xffff)<<16)|((cz+dz)&0xffff));
if(!arr)continue;
for(let i=0;i<arr.length;i++){
const other=arr[i];
if(other===ow)continue;
const rx=ow.x-other.x,rz=ow.z-other.z;
const d2=rx*rx+rz*rz;
if(d2<minDist*minDist&&d2>1e-8){
const d=Math.sqrt(d2),push=(minDist-d)/minDist;
fx+=(rx/d)*push;fz+=(rz/d)*push;
const fwd=Math.sin(ow.yaw)*(-rx/d)+Math.cos(ow.yaw)*(-rz/d);
if(fwd>.55&&d<BODY_RADIUS*1.8)blocked=!0;
}
}
}
return{fx,fz,blocked};
}

/* 5. ระบบยุบเด้งพื้นบ้านลม 7-10% ตามจำนวนเด็กภายใน 0-8 ฅน (ใช้สูตรเดียวกับ GPU Shader) */
function bpDeformCap(activeInside){
if(activeInside<=0)return 0;
if(activeInside<=3)return .07*(activeInside/3);
return Math.min(.10,.07+.0075*(activeInside-4));
}
function sampleFloorDeform(wx,wz){
if(!bpData||!bounceUniforms.uCap.value)return 0;
let sum=0;
for(let i=0;i<8;i++){
const v=bpKidVecs[i];
if(v.w>.5){
const dx=wx-v.x,dz=wz-v.z;
sum+=v.z*Math.exp(-(dx*dx+dz*dz)*14);
}
}
return Math.min(sum,bounceUniforms.uCap.value)*bpData.floorT;
}
function updatePlaygroundBounce(dt,isOpen){
if(!bpData)return;
let activeInside=0;
for(let i=0;i<childOwners.length;i++){
const ow=childOwners[i];
const inside=isOpen&&ow.alpha>.2&&(ow.state==="play"||ow.state==="landing"||ow.state==="enter");
const targetImp=inside?(ow.state==="landing"?1:.68):0;
const damp=1-Math.exp(-dt/0.45);
ow.imp+=(targetImp-ow.imp)*damp;
if(inside)activeInside++;
if(i<8)bpKidVecs[i].set(ow.x,ow.z,ow.imp,ow.imp>.01?1:0);
}
for(let i=childOwners.length;i<8;i++)bpKidVecs[i].set(0,0,0,0);
const cap=isOpen?bpDeformCap(activeInside):0;
bounceUniforms.uCap.value+=(cap-bounceUniforms.uCap.value)*(1-Math.exp(-dt/0.45));
if(activeInside>metrics.maxActiveChildren)metrics.maxActiveChildren=activeInside;
if(bounceUniforms.uCap.value>metrics.maxBounceRatio)metrics.maxBounceRatio=bounceUniforms.uCap.value;
}

/* 6. อัปเดตเด็กเล่นบ้านลม 9 สถานะ (คงความสมจริงเดิม: ปีนขั้นจริง นั่งสไลด์ 85% ไม่ชนกัน) */
function findSafeSlideZ(ow){
if(!bpData)return null;
const zMin=bpData.slideZCenter-.42*bpData.slide85;
const zMax=bpData.slideZCenter+.42*bpData.slide85;
for(let t=0;t<4;t++){
const cand=zMin+(zMax-zMin)*rngBehav();
let ok=!0;
for(const other of childOwners){
if(other===ow)continue;
if((other.state==="slide"||other.state==="sit"||other.state==="landing")&&Math.abs((other.slideZ??other.lz)-cand)<.16){ok=!1;break;}
}
if(ok)return cand;
}
return null;
}
function pickPlayTarget(ow){
const lim=.42*bpData.S;
for(let t=0;t<6;t++){
const tx=bpData.frontX+.08+(lim-bpData.frontX-.12)*rngBehav();
const tz=(rngBehav()*2-1)*(lim-.08);
let ok=!0;
for(const other of childOwners){
if(other===ow)continue;
if(Math.hypot(other.lx-tx,other.lz-tz)<.18){ok=!1;break;}
}
if(ok){ow.tx=tx;ow.tz=tz;ow.targetAge=0;return;}
}
ow.tx=ow.lx;ow.tz=ow.lz;ow.targetAge=0;
}
function stepChild(ow,dt,isOpen){
if(!bpData)return;
const{bx,by,bz,cs,sn,hS,floorT,deckH,backX,frontX,climbZCenter,climbSteps}=bpData;
ow.stateT+=dt;ow.targetAge+=dt;
ow.alpha=isOpen?Math.min(1,ow.alpha+dt*1.8):Math.max(0,ow.alpha-dt*2.2);
const moveLocal=(tx,tz,spd)=>{
const dx=tx-ow.lx,dz=tz-ow.lz,d=Math.hypot(dx,dz);
if(d<1e-4)return!0;
const step=Math.min(d,spd*dt);
ow.lx+=dx/d*step;ow.lz+=dz/d*step;ow.gait+=step*14;
const desired=Math.atan2(dx*cs+dz*sn,-dx*sn+dz*cs);
ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
return d<=step+1e-3;
};
ow.sit=0;
if(ow.state==="cooldown"){
ow.lx=hS+.16;ow.lz=0;ow.ly=0;
if(ow.stateT>ow.cooldownDur&&isOpen){ow.state="approach";ow.stateT=0;}
}else if(ow.state==="approach"){
ow.ly=0;
if(moveLocal(hS-.04,0,.20)){ow.state="enter";ow.stateT=0;}
}else if(ow.state==="enter"){
ow.ly=floorT;
if(moveLocal(frontX+.14,(rngBehav()-.5)*.22,.22)){ow.state="play";ow.stateT=0;pickPlayTarget(ow);}
}else if(ow.state==="play"){
ow.ly=floorT;
if(ow.targetAge>2.2)pickPlayTarget(ow);
moveLocal(ow.tx,ow.tz,.22);
if(ow.stateT>4.5+rngBehav()*3){
if(rngBehav()<.22){ow.state="exit";ow.stateT=0;}
else{ow.state="climb";ow.stateT=0;ow.stepIdx=0;}
}
}else if(ow.state==="climb"){
const stp=climbSteps[Math.min(climbSteps.length-1,ow.stepIdx)];
ow.ly=stp.y;
if(moveLocal(stp.x,stp.z,.18)){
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
if(moveLocal(backX+.05,ow.slideZ,.20)&&ow.stateT>.45){ow.state="slide";ow.stateT=0;ow.slideProg=0;}
}else if(ow.state==="slide"){
ow.sit=1;
ow.slideProg=Math.min(1,ow.slideProg+dt*(.55+.75*ow.slideProg));
ow.lx=backX+(frontX-backX)*ow.slideProg;
ow.lz=ow.slideZ;
ow.ly=deckH+(floorT-deckH)*ow.slideProg;
const desired=Math.atan2(cs,-sn);
ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
if(ow.slideProg>=1){ow.state="landing";ow.stateT=0;}
}else if(ow.state==="landing"){
ow.ly=floorT;
if(moveLocal(frontX+.18,ow.slideZ,.24)||ow.stateT>.9){ow.state="play";ow.stateT=0;pickPlayTarget(ow);}
}else if(ow.state==="exit"){
ow.ly=floorT;
if(moveLocal(hS+.14,0,.22)){ow.state="cooldown";ow.stateT=0;ow.cooldownDur=3+rngBehav()*5;}
}
const wp=xform(bx,by,bz,cs,sn,ow.lx,ow.ly,ow.lz);
const deform=(ow.state==="play"||ow.state==="landing"||ow.state==="enter")?sampleFloorDeform(wp[0],wp[2]):0;
ow.x=wp[0];ow.y=wp[1]-deform;ow.z=wp[2];
ow.ag.pos.x=ow.x;ow.ag.pos.y=ow.y;ow.ag.pos.z=ow.z;
}

/* 7. ตรรกะการตัดสินใจผ่านระบบพฤติกรรมส่วนกลาง (10/5/2/0.5 Hz) */
function decideVisitor(ag,now){
const ow=ag._ow;
if(!ow||ow.gateState!=="BROWSING")return;
if(ag.partner||ag.conv||ag.slot||ag.queue||ag.item)return;
/* สนทนากับสมาชิกกลุ่มเดียวกัน (2-3 ฅน) หรือร้านค้าใกล้ตัว (ห้ามพูดฅนเดียวเด็ดขาด) */
if(ow.groupMembers&&ow.groupMembers.length>=2&&rngBehav()<.06*ag.trait){
const avail=ow.groupMembers.map(m=>m.ag).filter(m=>m.active&&!m.partner&&!m.conv&&!m.busy&&!m.item);
if(avail.length>=3)talkGroup(avail.slice(0,3),now,"market_group",3.8);
else if(avail.length===2)talk(avail[0],avail[1],now,"market_pair",3.5);
}
}

/* 8. อัปเดตการเคลื่อนที่และเกตเวย์ของผู้เดินตลาด */
function releaseVisitor(ow){
if(ow.targetStall&&ow.targetStall.vendorOwner?.reservedBy===ow)ow.targetStall.vendorOwner.reservedBy=null;
ow.targetStall=null;
cancel(ow.ag);
activate(ow.ag,!1);
ow.gateState="INACTIVE";
ow.originGate=null;
ow.groupMembers=null;
ow.itinerary=null;
ow.alpha=0;ow.speed=0;
}

function stepVisitor(ow,dt,now,isOpen){
const st=ow.gateState;
if(st==="INACTIVE"||st==="RELEASED")return;
const origGate=gateways[ow.originGate];

/* ตรวจว่าอยู่ในช่วงเฟดภายนอกตลาดหรือไม่ */
if(st==="FADE_IN_WHILE_WALKING"){
const tgtS=ow.originGate==="head"?origGate.lastObstacleS:origGate.lastObstacleS;
const dir=origGate.dir;
ow.speed=Math.min(ow.maxSpeed,ow.speed+.8*dt);
ow.s+=dir*ow.speed*dt;
ow.gait+=ow.speed*dt*14;
ow.alpha=Math.min(1,ow.alpha+FADE_RATE*dt);
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=pt.x;ow.y=pt.y;ow.z=pt.z;
ow.yaw=smoothTurn(ow.ag,Math.atan2(tg.x*dir,tg.z*dir),dt,2*Math.PI/3);
const entered=dir>0?(ow.s>=tgtS):(ow.s<=tgtS);
if(entered){ow.alpha=1;ow.gateState=isOpen?"BROWSING":"RETURN_TO_ORIGIN";}
}else if(st==="BROWSING"){
if(!isOpen&&!ow.ag.slot&&!ow.ag.partner&&!ow.ag.conv){
ow.gateState="RETURN_TO_ORIGIN";
return;
}
/* ตรวจว่าไม่ควรมีการเฟดกลางตลาด */
if(ow.alpha<.99)metrics.midMarketFadeViolations++;
const stops=ow.itinerary?.stops||[];
if(ow.stepIdx>=stops.length){
ow.gateState="RETURN_TO_ORIGIN";
return;
}
const cur=stops[ow.stepIdx];
if(cur.type==="stall"){
if(ow.dwellT>0){
ow.dwellT-=dt;
ow.speed=Math.max(0,ow.speed-1.4*dt);
const anchor=cur.stall.customerAnchor;
ow.yaw=smoothTurn(ow.ag,anchor.yaw,dt,2*Math.PI/3);
if(ow.dwellT<=0){
if(cur.stall.vendorOwner?.reservedBy===ow)cur.stall.vendorOwner.reservedBy=null;
ow.targetStall=null;ow.stepIdx++;
}
}else{
const diff=cur.s-ow.s;
if(Math.abs(diff)<.14){
/* จองจุดหน้าแผงและอาจซื้อขาย/คุยกับแม่ค้าจริง */
const vo=cur.stall.vendorOwner;
if(vo&&!vo.reservedBy){
vo.reservedBy=ow;ow.targetStall=cur.stall;
ow.dwellT=1.4+ow.ag.trait*.9+rngBehav()*1.2;
if(rngBehav()<.45&&!ow.ag.item&&!ow.ag.partner&&!ow.ag.conv)trade(ow.ag,vo.ag,now);
else if(rngBehav()<.35&&!ow.ag.partner&&!ow.ag.conv)talk(ow.ag,vo.ag,now,"market_stall",2.8);
}else{
ow.stepIdx++;
}
}else{
const sep=computeSeparation(ow);
const moveDir=diff>0?1:-1;
const tgtSpd=sep.blocked?.03:ow.maxSpeed;
ow.speed+=(tgtSpd-ow.speed)*Math.min(1,dt*5);
ow.s+=moveDir*ow.speed*dt;
const tgtLat=sampleLaneLat(ow.lane,ow.s);
ow.lat+=(tgtLat-ow.lat)*Math.min(1,dt*3.5);
ow.gait+=ow.speed*dt*14;
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=pt.x+sep.fx*.02;ow.y=pt.y;ow.z=pt.z+sep.fz*.02;
ow.yaw=smoothTurn(ow.ag,Math.atan2(tg.x*moveDir,tg.z*moveDir),dt,2*Math.PI/3);
}
}
}else if(cur.type==="end_turn"||cur.type==="cross"||cur.type==="uturn"){
const diff=cur.s-ow.s;
if(!ow.turning&&Math.abs(diff)>.12){
const moveDir=diff>0?1:-1;
ow.speed+=(ow.maxSpeed-ow.speed)*Math.min(1,dt*5);
ow.s+=moveDir*ow.speed*dt;
ow.gait+=ow.speed*dt*14;
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=pt.x;ow.y=pt.y;ow.z=pt.z;
ow.yaw=smoothTurn(ow.ag,Math.atan2(tg.x*moveDir,tg.z*moveDir),dt,2*Math.PI/3);
}else{
/* กลับตัวอย่างนุ่มนวลในเขตปลอดภัย (Safe Turning Zone / Cross-Aisle) จำกัดอัตราหมุน 2π/3 rad/s */
ow.turning=!0;
const tgtLat=sampleLaneLat(cur.targetLane,ow.s);
const dLat=tgtLat-ow.lat;
const tg=tangentRoadS(ow.s,new THREE.Vector3);
const rx=tg.z,rz=-tg.x;
const targetHeading=Math.abs(dLat)>.05?Math.atan2(rx*Math.sign(dLat),rz*Math.sign(dLat)):Math.atan2(tg.x*cur.targetDir,tg.z*cur.targetDir);
const prevYaw=ow.yaw;
ow.yaw=smoothTurn(ow.ag,targetHeading,dt,2*Math.PI/3);
if(Math.abs(Math.atan2(Math.sin(ow.yaw-prevYaw),Math.cos(ow.yaw-prevYaw)))>Math.PI*.85)metrics.snapTurnViolations++;
const angErr=Math.abs(Math.atan2(Math.sin(targetHeading-ow.yaw),Math.cos(targetHeading-ow.yaw)));
if(Math.abs(dLat)>.05){
if(angErr<.7){
const stepLat=Math.min(Math.abs(dLat),.16*dt)*Math.sign(dLat);
ow.lat+=stepLat;ow.gait+=Math.abs(stepLat)*14;
}
}else if(angErr<.25){
ow.lane=cur.targetLane;ow.dir=cur.targetDir;ow.turning=!1;ow.stepIdx++;
}
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
ow.x=pt.x;ow.y=pt.y;ow.z=pt.z;
}
}
}else if(st==="RETURN_TO_ORIGIN"){
/* เดินกลับไปยังประตูต้นทางเดิม (originGate) เท่านั้น ห้ามออกผิดฝั่ง */
const exitDir=-origGate.dir;
const sep=computeSeparation(ow);
const tgtSpd=sep.blocked?.04:ow.maxSpeed;
ow.speed+=(tgtSpd-ow.speed)*Math.min(1,dt*5);
ow.s+=exitDir*ow.speed*dt;
const tgtLat=sampleLaneLat(ow.lane,ow.s);
ow.lat+=(tgtLat-ow.lat)*Math.min(1,dt*3.5);
ow.gait+=ow.speed*dt*14;
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=pt.x+sep.fx*.015;ow.y=pt.y;ow.z=pt.z+sep.fz*.015;
ow.yaw=smoothTurn(ow.ag,Math.atan2(tg.x*exitDir,tg.z*exitDir),dt,2*Math.PI/3);
const crossedOut=ow.originGate==="head"?(ow.s<=origGate.lastObstacleS):(ow.s>=origGate.lastObstacleS);
if(crossedOut){
/* ตรวจความถูกต้องว่ากำลังออกทางประตูต้นทางจริง */
const wrongSide=ow.originGate==="head"?(ow.s>gateways.tail.lastObstacleS):(ow.s<gateways.head.lastObstacleS);
if(wrongSide)metrics.originExitViolations++;
ow.gateState="FADE_OUT_WHILE_WALKING";
}
}else if(st==="FADE_OUT_WHILE_WALKING"){
const exitDir=-origGate.dir;
ow.speed=Math.min(ow.maxSpeed,ow.speed+.5*dt);
ow.s+=exitDir*ow.speed*dt;
ow.gait+=ow.speed*dt*14;
ow.alpha=Math.max(0,ow.alpha-FADE_RATE*dt);
const pt=roadPoint(ow.s,ow.lat,new THREE.Vector3);
const tg=tangentRoadS(ow.s,new THREE.Vector3);
ow.x=pt.x;ow.y=pt.y;ow.z=pt.z;
ow.yaw=smoothTurn(ow.ag,Math.atan2(tg.x*exitDir,tg.z*exitDir),dt,2*Math.PI/3);
if(ow.alpha<=.001){
if(ow.originGate==="head")metrics.headExits++;else metrics.tailExits++;
ow.gateState="RELEASED";
releaseVisitor(ow);
return;
}
}
ow.ag.pos.x=ow.x;ow.ag.pos.y=ow.y;ow.ag.pos.z=ow.z;
/* ตรวจห้ามพูดฅนเดียว */
if(ow.ag.action==="talk"&&!isConversing(ow.ag))metrics.soloTalkViolations++;
}

/* ผูก reference กลับเพื่อไม่ต้องจัดสรร closure ใหม่ */
for(const ow of owners)ow.ag._ow=ow;

/* 9. ลูปอัปเดตหลักของระบบการเดินตลาด (Adaptive Intelligence 10/5/2/0.5 Hz + Render Interpolation) */
const tmpMat=new THREE.Matrix4,tmpPos=new THREE.Vector3,tmpQuat=new THREE.Quaternion,tmpScale=new THREE.Vector3,tmpEuler=new THREE.Euler,tmpSphere=new THREE.Sphere;
const frustum=new THREE.Frustum,projMat=new THREE.Matrix4;
let simTime=0,openAlpha=0,lodTier=0;

function update(dtRaw,lightParam,modeArg,camArg){
const dt=Math.min(.25,Math.max(0,Number.isFinite(dtRaw)?dtRaw:0));
simTime+=dt;
const mode=modeArg||(typeof p.getWorldMode==="function"?p.getWorldMode():p.worldMode)||"golden";
const isOpen=mode==="golden"||mode==="night";
const loadLevel=typeof p.getLoadLevel==="function"?p.getLoadLevel():(p.loadLevel||0);

/* เฟดเปิด/ปิดตลาดอย่างนุ่มนวล */
const targetOpen=isOpen?1:0;
openAlpha+=(targetOpen-openAlpha)*Math.min(1,dt*2.4);
if(Math.abs(openAlpha-targetOpen)<.005)openAlpha=targetOpen;

/* เชื่อมบริบทเวลาโลกเข้าพูลผู้ฅน (ซ่อนร่มส่วนตัวคืนแห้งอัตโนมัติ) */
pool.setContext({worldMode:mode,isRaining:!1});

/* คำนวณ LOD + Frustum Culling ของทั้งตลาด 1 ครั้งต่อเฟรม */
let inView=!0,camDistSq=400;
if(camArg&&camArg.isCamera){
camArg.updateMatrixWorld();
projMat.multiplyMatrices(camArg.projectionMatrix,camArg.matrixWorldInverse);
frustum.setFromProjectionMatrix(projMat);
inView=frustum.intersectsSphere(tmpSphere.set(boundCenter,boundRadius));
camDistSq=camArg.position.distanceToSquared(boundCenter);
lodTier=level(lodTier,camDistSq,inView);
}else{
lodTier=0;
}
root.userData.marketRenderRate=inView?(lodTier===0?12:lodTier===1?8:4):1;

/* อัปเดตแสงและเรขาคณิตของตลาดจากค่าส่วนกลางจริง */
const centralGain=market.resolveCentralGain(lightParam);
market.applyVisualState(openAlpha,centralGain,lodTier,simTime);

if(openAlpha<=.005&&!isOpen){
pool.reset();pool.end();
return;
}

/* งบฝูงชนส่วนกลาง (คุ้มครองแม่ค้า 100% + เด็กเล่นบ้านลม + ผู้กำลังซื้อขาย/สนทนา) */
let activeVisitors=0,protectedVisitors=0;
const freeVisitors=[];
for(let i=0;i<visitorOwners.length;i++){
const ow=visitorOwners[i];
if(ow.gateState==="INACTIVE")freeVisitors.push(ow);
else{
activeVisitors++;
if(ow.ag.slot||ow.ag.partner||ow.ag.conv||ow.gateState==="FADE_OUT_WHILE_WALKING")protectedVisitors++;
}
}
const protectedTotal=minProtected+protectedVisitors;
const cb=crowdBudget.update(marketId,dt,loadLevel,totalPool,protectedTotal,minProtected);
const targetVisitors=isOpen?Math.max(0,cb.target-minProtected):0;

admitCooldown=Math.max(0,admitCooldown-dt);
if(isOpen&&activeVisitors<targetVisitors&&freeVisitors.length&&admitCooldown<=0){
const availSlots=Math.min(4,targetVisitors-activeVisitors,freeVisitors.length);
if(cb.budget>=Math.min(2,availSlots)||activeVisitors<6){
const taken=crowdBudget.consume(marketId,availSlots);
const added=tryAdmitGroup(freeVisitors,Math.max(availSlots,taken));
if(added>0)admitCooldown=.45+rngBehav()*.65;
}
}

/* อัปเดตตาราง Spatial Grid + การเคลื่อนที่ + Adaptive Intelligence 10/5/2/0.5 Hz */
rebuildSpatialGrid();
if(bpData){
bounceUniforms.uTime.value=simTime;
for(let i=0;i<childOwners.length;i++)stepChild(childOwners[i],dt,isOpen);
updatePlaygroundBounce(dt,isOpen);
}
for(let i=0;i<visitorOwners.length;i++)stepVisitor(visitorOwners[i],dt,simTime,isOpen);
for(let i=0;i<vendorOwners.length;i++){
const vo=vendorOwners[i];
vo.alpha=openAlpha;
vo.shiftT+=dt;
const tier=inView?(vo.ag.client||vo.ag.partner?0:2):3;
const prevTicks=vo.ag.ticks;
think(vo.ag,dt,tier,simTime,null);
if(vo.ag.ticks>prevTicks)metrics.decisionTicksByTier[tier]+=vo.ag.ticks-prevTicks;
}
for(let i=0;i<visitorOwners.length;i++){
const ow=visitorOwners[i];
if(ow.gateState==="INACTIVE")continue;
const tier=inView?lodTier:3;
const prevTicks=ow.ag.ticks;
think(ow.ag,dt,tier,simTime,decideVisitor);
if(ow.ag.ticks>prevTicks)metrics.decisionTicksByTier[tier]+=ow.ag.ticks-prevTicks;
}

/* เรนเดอร์เฉพาะเมื่ออยู่ในมุมกล้อง (นอกมุมกล้อง render=0 แต่ตรรกะยังเดินต่อที่ 0.5 Hz) */
if(!inView){
pool.reset();pool.end();
return;
}
pool.begin(camArg||null);
for(let i=0;i<owners.length;i++){
const ow=owners[i];
if(ow.kind==="visitor"&&(ow.gateState==="INACTIVE"||ow.alpha<=.001))continue;
const a=ow.alpha*openAlpha;
if(a<=.001)continue;
const ag=ow.ag;
/* Interpolation นุ่มนวลแยกจากจังหวะตัดสินใจ */
if(ow.kind==="visitor"){
const sm=Math.min(1,dt*14);
ow.rx+=(ow.x-ow.rx)*sm;ow.ry+=(ow.y-ow.ry)*sm;ow.rz+=(ow.z-ow.rz)*sm;
}else{
ow.rx=ow.x;ow.ry=ow.y;ow.rz=ow.z;
}
tmpPos.set(ow.rx,ow.ry,ow.rz);
const tier=pool.classify(ag,tmpPos,.45);
if(tier===3)continue;
tmpEuler.set(0,ow.yaw,0);
tmpQuat.setFromEuler(tmpEuler);
tmpScale.setScalar(ow.ps);
tmpMat.compose(tmpPos,tmpQuat,tmpScale);
const stride=ow.kind==="vendor"?0:(ow.speed>.01||ow.kind==="child"?Math.sin(ow.gait)*.85:0);
const sit=ow.kind==="vendor"?(ow.seated?1:0):(ow.sit||0);
const handR=ag.arm||0;
const handL=ow.kind==="vendor"?(.08+.06*Math.sin(ow.shiftT)):0;
pool.put(tier,tmpMat,0xffffff,stride,sit,a,handR,handL,ag.item||0);
}
pool.end();
}

function dispose(){
for(const ow of owners){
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
metrics:{...metrics,groupCounts:{...metrics.groupCounts}}
})
};
}
