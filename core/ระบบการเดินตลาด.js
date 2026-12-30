import{registerBalloonZone}from"./ระบบลูกโป่ง.js";
import{humans,agent,activate,cancel,think,talk,talkGroup,leave,turn,isConversing,trade,lineUp,share,level,smoothTurn,crowdBudget}from"./ระบบผู้คน.js";
import{obbSeparated}from"./ระบบตลาด.js";

/* ระบบการเดินตลาดส่วนกลาง: ประตูเข้า-ออกสองทิศทางหัว-ท้าย, การเดินแบบวางแผนล่วงหน้า, กลุ่มผู้ฅน, แม่ค้าประจำ 100% และ Adaptive Human Intelligence 10/5/2/0.5 Hz */

const BODY_RADIUS=.068;
const WALK_SPEED_BASE=.22;
const FADE_RATE=1.45; /* เฟดร่างกายภายนอกเขตตลาดอย่างนุ่มนวล (~0.69 วิ ต่างจากของถือ 0.4 วิ) */

// ตารางและเฟดกลางร่วมทุกตลาด เวลาเปิดอิงฉากเดิม วันอิงเวลาไทย
const MARKET_FADE_SECONDS=2.4;
function scheduled(cfg,mode,day){
 if(!cfg.implement)return false;
 const evening=mode==="golden"||mode==="night";
 switch(cfg.schedule){
 case "daily":return true;
 case "sunday_morning":return day===0&&mode==="morning";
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
const gap=market.gap,rad=BODY_RADIUS+.009;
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

const vendorCount=finalStalls.length;
const childCount=ballPit?(3+Math.floor(rngBehav()*3)):0;
const maxVisitors=(market.areaWalkGraph&&marketId==="thursday_klongthom")?Math.max(8,Math.min(24,Number.isFinite(cfg.visitorPoolMax)?cfg.visitorPoolMax:16)):Math.max(24,Math.min(48,Number.isFinite(cfg.visitorPoolMax)?cfg.visitorPoolMax:38));
const unregisterZone=registerBalloonZone(market);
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
ag.seed=market.seed;
const ow={
kind:"vendor",ag,stall:st,stallId:st.stallId,
x:va.x,y:va.seated?va.seatTopWorld-.118*.42:va.y,z:va.z,yaw:va.yaw,seated:va.seated,stoolY:va.stoolY,
ps:.42,alpha:0,gait:0,shiftT:rngBehav()*6.28,
reservedBy:null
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
ag.role="visitor";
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
turns:0,preloaded:0,headAdmissions:0,tailAdmissions:0,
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
const r=rngGroup();
/* คู่รักมากที่สุด รองลงมาเดี่ยวและกลุ่มเพื่อน และครอบครัวน้อยที่สุด (ตามลำดับเชิงคุณภาพที่กำหนด) */
return r<.44?"couple":r<.70?"solo":r<.92?"friends":"family";
};
const groupSizeOf=(type)=>type==="solo"?1:type==="couple"?2:type==="friends"?3:Math.min(4,3+(rngGroup()<.4?1:0));

/* ทางไป-กลับกำหนดครั้งเดียวต่อกลุ่ม ใช้ช่องว่างที่ผ่านการตรวจเท่านั้น */
const free=[],members=[],ordered=[],grid=new Int16Array(4096),next=new Int16Array(totalPool);
for(let i=0;i<owners.length;i++)owners[i].index=i;
function key(x,z){return ((Math.floor(x/.22)&63)<<6)|(Math.floor(z/.22)&63)}
function add(v){
 const k=key(v.x,v.z);v.cell=k;next[v.index]=grid[k];grid[k]=v.index;
}
function unlink(v){
 const k=v.cell;
 if(grid[k]===v.index)grid[k]=next[v.index];
 else for(let i=grid[k];i>=0;i=next[i])if(next[i]===v.index){next[i]=next[v.index];break}
}
function occupiedBy(v,x,z,spacing=.15,advanceS=NaN){
 const cx=Math.floor(x/.22),cz=Math.floor(z/.22);
 const ax=v?.x??x,az=v?.z??z,dx=x-ax,dz=z-az,ll=dx*dx+dz*dz;
 const r=Math.ceil((spacing+Math.sqrt(ll))/.22);
 for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
  for(let k=grid[(((cx+i)&63)<<6)|((cz+j)&63)];k>=0;k=next[k]){
   const u=owners[k];if(v===u)continue;
   // ป้องกันเดินตีคู่จนปิดทางกันเองเมื่อช่วงถัดไปแคบลง
   if(Number.isFinite(advanceS)&&u.dir===v.dir&&!u.turning&&
     (u.s-v.s)*v.dir>0&&(u.s-advanceS)*v.dir<.156)return u;
   const ux=u.x-ax,uz=u.z-az,f=ll?Math.min(1,Math.max(0,(ux*dx+uz*dz)/ll)):1;
   if((ux-dx*f)**2+(uz-dz*f)**2<spacing*spacing)return u;
  }
 }
 return null;
}
const inside=(s,a,b)=>s>Math.min(a,b)&&s<Math.max(a,b);

/* ขณะประตูแน่นให้รอในพูล ไม่ตั้งแถวบนถนน */
let pending=null,initial=true,nextEntry=0;
function clearEntry(side){
 const gate=gateways[side];
 for(const v of ordered){
  const d=(v.s-gate.lastObstacleS)*gate.dir;
  if(d<1.33&&(v.turning||!v.leg&&v.dir!==gate.dir)||d<.85&&(v.stuckT>.25||v.dir===gate.dir))return false;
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
   const st=pick(candidates);
   steps.push({leg,s:st.s,stall:st,act:pick(["look","talk","buy"]),duration:.75+v.ag.trait*.32+1.35*rngBehav()});
  }
  if(candidates.length>3&&rngBehav()<.42){
   const extra=pick(candidates);
   if(Math.abs(extra.s-steps.at(-1).s)>1.1)steps.push({leg,s:extra.s,stall:extra,act:"look",duration:.6+rngBehav()})
  }
  const watch=ballPit&&ballPit.s+(ballPit.end==="tail"?1:-1)*(.36-.18*index);
  if(ballPit&&g.groupType==="family"&&dir===-gap.bank&&inside(watch,lo,hi)){
   steps.push({leg,s:watch,act:"watch",duration:5.4,stall:null})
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
  const lat=lane(s,dir);locate(s,lat,tmp);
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
  v.stuckT=v.dwellT=0;v.targetStall=null;v.waiting=false;
  v.rx=v.x;v.rz=v.z;v.y=v.ry=groundY(v.x,v.z);
  locate(v.s+dir*.03,v.lat,aux);
  v.yaw=v.ag.heading=Math.atan2(aux.x-v.x,aux.z-v.z);
  v.ag.pos.set(v.x,v.y,v.z);
  add(v);metrics[g.origin+"Admissions"]++;
 }
 metrics.groupCounts[g.groupType]++;
 return true;
}
/* ระบบเดินอิสระบนกราฟช่องทางเดินสำหรับตลาดแบบพื้นที่ปิด (ไม่ใช้เส้นตรงหัว-ท้ายของถนนคนเดิน) */
const areaG=market.areaWalkGraph||null;
const _staggerV=(id)=>{if(!cfg.staggerFade)return 1;const t=.12+.24*(id%7)/6,r=.66+.24*(id%7)/6;if(openAlpha<=t)return 0;if(openAlpha>=r)return 1;const n=(openAlpha-t)/(r-t);return n*n*(3-2*n)};
const _areaPath=(fromId,toId)=>{if(!areaG||fromId===toId)return[toId];const vis=new Set([fromId]),q=[[fromId]];while(q.length){const path=q.shift(),u=path[path.length-1];for(const v of areaG.nodes[u].adj){if(v===toId)return[...path,v];if(!vis.has(v)){vis.add(v);q.push([...path,v])}}}return[toId]};
const _areaSpawnGate=()=>{if(!areaG||!free.length)return!1;const v=free.pop(),gId=areaG.gates[rngBehav()<.5?0:1],gn=areaG.nodes[gId],inner=areaG.nodes.filter(x=>x.tag!=="gate_left"&&x.tag!=="gate_right");if(!inner.length)return!1;const tgt=inner[Math.floor(rngBehav()*inner.length)];activate(v.ag,!0,v.ag.trait,{});v.gateState="WALKING";v.turning=!1;v.stuckT=0;v.leg=0;v.sit=0;v.gait=rngBehav()*6.28;v.walkSpd=.29+rngBehav()*.11;v.speed=v.walkSpd;v.aNode=gId;v.aPath=_areaPath(gId,tgt.id).slice(1);v.aStopT=0;v.aTrips=1;v.aExiting=!1;v.aFadeIn=0;v.x=gn.x;v.z=gn.z;v.y=groundY(v.x,v.z);v.yaw=Math.atan2(tgt.x-gn.x,tgt.z-gn.z);v.ag.heading=v.yaw;v.alpha=0;ordered.push(v);return!0};
const _areaStep=(v,dt,opening)=>{const g=areaG;if(!g||!v.ag.active)return!1;if(null==v.aNode){const startN=opening?g.gates[rngBehav()<.5?0:1]:g.nodes[Math.floor(rngBehav()*g.nodes.length)].id;v.aNode=startN;v.aPath=[];v.aStopT=0;v.aTrips=0;v.aExiting=!1;v.aFadeIn=1;v.turning=!1;v.stuckT=0;v.leg=0;v.sit=0;v.gait=rngBehav()*6.28;v.walkSpd=.29+rngBehav()*.11;v.x=g.nodes[startN].x;v.z=g.nodes[startN].z;v.y=groundY(v.x,v.z)}const baseA=_staggerV(v.ag.id);if(v.aFadeIn<1)v.aFadeIn=Math.min(1,v.aFadeIn+dt*1.4);if(v.aStopT>0){v.aStopT-=dt;v.speed=0;v.alpha=baseA*v.aFadeIn;return!0}if(!v.aPath.length){if(!opening||v.aTrips>=3+Math.floor(rngBehav()*4)){const gId=g.gates[rngBehav()<.5?0:1];if(v.aNode===gId){activate(v.ag,!1);v.gateState="INACTIVE";v.aNode=null;v.alpha=0;return!0}v.aPath=_areaPath(v.aNode,gId).slice(1);v.aExiting=!0}else{const inner=g.nodes.filter(x=>x.tag!=="gate_left"&&x.tag!=="gate_right"&&x.adj.length>0&&x.id!==v.aNode);const tgt=inner[Math.floor(rngBehav()*inner.length)];v.aPath=_areaPath(v.aNode,tgt.id).slice(1);v.aTrips++;v.aExiting=!1}}const nextId=v.aPath[0],tn=g.nodes[nextId],dx=tn.x-v.x,dz=tn.z-v.z,dist=Math.hypot(dx,dz),ws=v.walkSpd||.32,spd=ws*dt;if(dist<=spd+.03){v.x=tn.x;v.z=tn.z;v.y=groundY(v.x,v.z);v.aNode=nextId;v.aPath.shift();if(!v.aPath.length){if(v.aExiting){activate(v.ag,!1);v.gateState="INACTIVE";v.aNode=null;v.alpha=0;return!0}v.aStopT=1.4+rngBehav()*3.2;v.speed=0}}else{v.x+=dx/dist*spd;v.z+=dz/dist*spd;v.y=groundY(v.x,v.z);v.yaw=Math.atan2(dx,dz);v.ag.heading=v.yaw;v.speed=ws;v.gait=(v.gait||0)+spd*11}v.alpha=v.aExiting&&v.aPath.length<=1?baseA*Math.min(1,dist/.45):baseA*v.aFadeIn;return!0};
function warmStart(n){if(areaG){const inner=areaG.nodes.filter(x=>x.tag!=="gate_left"&&x.tag!=="gate_right"&&x.adj.length>0);for(let k=0;k<n&&free.length&&inner.length;k++){const v=free.pop(),nd=inner[(k*7+Math.floor(rngBehav()*inner.length))%inner.length];activate(v.ag,!0,v.ag.trait,{});v.gateState="WALKING";v.turning=!1;v.stuckT=0;v.leg=0;v.sit=0;v.gait=rngBehav()*6.28;v.walkSpd=.29+rngBehav()*.11;v.speed=v.walkSpd;v.aNode=nd.id;v.aPath=[];v.aStopT=rngBehav()*2.2;v.aTrips=Math.floor(rngBehav()*2);v.aExiting=!1;v.aFadeIn=1;v.x=nd.x+(rngBehav()-.5)*.18;v.z=nd.z+(rngBehav()-.5)*.18;v.y=groundY(v.x,v.z);v.yaw=rngBehav()*Math.PI*2;v.ag.heading=v.yaw;v.alpha=_staggerV(v.ag.id);ordered.push(v)}return}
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
 unlink(v);activate(v.ag,false);v.gateState="INACTIVE";v.alpha=0;v.speed=0;
 v.route=null;v.groupMembers=null;v.itinerary=null;v.targetStall=null;v.ag.alpha=0;v.ag.pos.set(0,0,0);
 metrics[v.originGate+"Exits"]++;v.originGate=null;
}
function stop(v,a){
 const shop=a.stall?.vendorOwner;
 if(shop&&Math.hypot(shop.x-v.x,shop.z-v.z)>.64)return;
 v.dwellT=a.duration;v.speed=0;v.targetStall=shop;v.gateState="BROWSING";
 if(a.act==="buy"&&shop&&trade(v.ag,shop.ag,simTime))v.dwellT=Math.max(1.45,v.dwellT);
 if(a.act==="watch"||a.act==="talk"){
  const near=[v];
  for(const u of v.groupMembers){
   if(u===v||u.groupId!==v.groupId||!u.ag.active||u.turning||u.ag.busy||u.ag.item||u.ag.partner||u.ag.conv||u.ag.slot||u.alpha<1||inMouth(u.s)||Math.hypot(v.x-u.x,v.z-u.z)>.56)continue;
   near.push(u)
  }
  if(near.length>=3&&!v.ag.partner&&!v.ag.item&&!v.ag.busy&&talkGroup(near.map(x=>x.ag),simTime,"market",1.8)){
   for(let j=0;j<near.length;j++){
    const u=near[j];u.dwellT=Math.max(1.8,u.dwellT);u.speed=0;u.gateState="BROWSING";u.targetStall=near[(j+1)%near.length]
   }
   return;
  }
  for(const u of v.groupMembers){
   if(u===v||!u.ag.active||u.groupId!==v.groupId||Math.hypot(v.x-u.x,v.z-u.z)>.53||u.turning||u.alpha<1||inMouth(u.s))continue;
   if(talk(v.ag,u.ag,simTime,"market_pair",2)){
    v.dwellT=Math.max(2,v.dwellT);u.dwellT=Math.max(u.dwellT,2);u.gateState="BROWSING";
    v.targetStall=u;u.targetStall=v;return;
   }
  }
  if(shop)talk(v.ag,shop.ag,simTime,"market",1.35);
 }
 if(!shop)v.targetStall={x:ballPit.x,z:ballPit.z};
}
function advance(v,dt){if(areaG){_areaStep(v,dt,progress>0&&scheduled(cfg,(typeof p.getWorldMode==="function"?p.getWorldMode():p.worldMode)||"golden",4));return}
 const ag=v.ag,dir=v.dir,g=v.route;
 if(v.dwellT>0){
  v.dwellT=Math.max(0,v.dwellT-dt);v.speed=0;
  const q=v.targetStall;
  if(q?.ag&&q.kind==="visitor"&&(q.groupId!==v.groupId||!q.ag.active))v.targetStall=null;
  if(v.targetStall)v.yaw=smoothTurn(ag,Math.atan2(q.x-v.x,q.z-v.z),dt);
  if(!v.dwellT){v.gateState="WALKING";v.targetStall=null}
  return;
 }
 const gate=gateways[g.origin],pace=v.maxSpeed;
 const step=Math.min(pace*dt,(v.speed+dt*.75)*dt);
 let ns=v.s+step*dir,nl=lane(ns,dir),cross=v.cross;
 if(!v.leg&&!v.turning&&dir*(g.bend-v.s)<=step){
  /* จองทั้งทางข้ามและช่องรับฝั่งตรงข้ามก่อนเลี้ยว ป้องกันการปิดทางสวน */
  let blocked=false;
  for(const r of locks)if(r.route.turn==="cross"&&Math.abs(r.route.bend-g.bend)<.65){blocked=true;break}
  // ให้ผู้ที่อยู่เลยจุดเริ่มเลี้ยวไปแล้วออกจากแนวโค้งก่อนเสมอ
  for(let k=2;g.turn==="cross"&&k<=4&&!blocked;k++){
   const at=g.bend+dir*k*.075;
   locate(at,lane(at,dir),aux);
   const front=occupiedBy(null,aux.x,aux.z,.145);
   if(front&&front.kind==="visitor"&&dir*(front.s-v.s)>0)blocked=true;
  }
  for(let i=-2;g.turn==="cross"&&i<=2&&!blocked;i++){
   const at=g.bend-dir*i*.115;
   locate(at,lane(at,-dir),aux);const body=occupiedBy(null,aux.x,aux.z,.17);if(body&&body!==v)blocked=true;
  }
  // ปลายตลาดเป็นโค้งเดินต่อเนื่อง ใช้การตรวจระยะจริง ไม่ปิดประตูตลอดเวลาที่มีผู้เลี้ยว
  if(g.turn==="cross")for(const u of ordered){
   if(u!==v&&u.ag.active&&u.dir===dir&&(v.s-u.s)*dir>0&&(v.s-u.s)*dir<.147){blocked=true;break}
  }
  if(g.turn==="end")for(const u of ordered){
   if(u.ag.active&&u.dir===-dir&&!u.leg&&dir*(u.s-g.bend)>-.23){blocked=true;break}
  }
  if(blocked){
   if(g.turn==="cross"&&v.stuckT>.85){v.route=g.fallback;v.stuckT=0}
   else{v.speed=0;v.stuckT+=dt;return}
  }else{v.turning=true;v.cross=0;if(g.turn==="cross")v.speed=0;locks.push(v)}

 }
 if(v.turning){
  cross=Math.min(1,v.cross+step/(g.turn==="end"?.96:2*laneBase+.065));
  const bulge=g.turn==="end"?v.bow:.038;
  ns=g.bend+dir*bulge*Math.sin(Math.PI*cross);
  const blend=g.turn==="end"?.5-.5*Math.cos(Math.PI*cross):cross;
  nl=lane(g.bend,dir)*(1-blend)+lane(g.bend,-dir)*blend;
 }
 if(!v.turning){
  const room=Math.min(1,Math.abs(ns-g.bend)*2);
  const wish=v.bias+v.sway*Math.sin(ns*2.3+v.phase);
  const target=nl+room*wish*width(ns,dir,wish);
  nl=v.lat+Math.max(-.65*step,Math.min(.65*step,target-v.lat));
 }
 locate(ns,nl,aim);
 const dx=aim.x-v.x,dz=aim.z-v.z,len=Math.hypot(dx,dz);
 if(len>1e-8){
  const target=Math.atan2(dx,dz);
  v.yaw=smoothTurn(ag,target,dt);
  if(Math.cos(v.yaw-target)<.94){v.speed=0;return}
 }
 if(!v.turning)for(const x of locks){
 const ahead=(x.route.bend-v.s)*dir;
 if(x.route.turn==="cross"&&ahead>0&&ahead<.28){v.speed=0;v.stuckT+=dt;return}
}
const other=occupiedBy(v,aim.x,aim.z,.15,v.turning?NaN:ns);
 if(other||!pointClear(aim.x,aim.z,BODY_RADIUS)){
  v.speed=0;v.stuckT+=dt;
  if(v.turning&&v.cross===0&&v.stuckT>1.5&&g.turn==="cross"){locks.splice(locks.indexOf(v),1);
   v.route=g.fallback;v.turning=false;v.stuckT=0;
  }
  return;
 }
 unlink(v);v.s=ns;v.lat=nl;v.x=aim.x;v.z=aim.z;v.y=groundY(v.x,v.z);v.gait+=len*17;
 v.speed=len/Math.max(.001,dt);v.stuckT=0;
 v.rx=v.x;v.rz=v.z;v.ry=v.y;ag.pos.set(v.x,v.y,v.z);add(v);
 if(v.turning){
  v.cross=cross;
  if(cross>=1){locks.splice(locks.indexOf(v),1);v.leg=1;v.dir=-dir;v.turning=false;v.cross=0;metrics.turns++}
  return;
 }
 const exterior=gate.dir*(v.s-gate.fadeBoundaryS),length=Math.abs(gate.externalSpawnS-gate.fadeBoundaryS);
 v.alpha=Math.min(1,Math.max(0,1+exterior/length));
 if(v.leg&&gate.dir*(v.s-gate.externalSpawnS)<=0){release(v);return}
 v.gateState=exterior>=0?"WALKING":v.leg?"FADE_OUT_WHILE_WALKING":"FADE_IN_WHILE_WALKING";
 while(v.stepIdx<v.itinerary.length){
  const act=v.itinerary[v.stepIdx];
  if(act.leg>v.leg||act.leg===v.leg&&(act.s-v.s)*dir>0)break;
  v.stepIdx++;
  if(act.leg===v.leg&&Math.abs(v.s-act.s)<.075){stop(v,act);break}
 }
}
function traffic(dt,opening,inView,tier){
 grid.fill(-1);free.length=ordered.length=0;
 for(const v of vendorOwners)add(v);
 for(const v of childOwners)if(v.alpha>0)add(v);
 let protectedCount=minProtected;
 for(const v of visitorOwners)if(v.ag.active){
  add(v);ordered.push(v);
  if(v.ag.partner||v.ag.slot||v.ag.conv||v.gateState==="FADE_OUT_WHILE_WALKING")protectedCount++;
 }else free.push(v);
 const cb=crowdBudget.update(marketId,dt,load, totalPool,protectedCount,minProtected);
 const left=opening?Math.max(0,cb.target-minProtected-ordered.length):0;
 if(initial&&opening){initial=false;const initCnt=areaG?Math.min(left,Array.isArray(cfg.initialActiveVisitors)?cfg.initialActiveVisitors[0]+Math.floor(rngBehav()*(cfg.initialActiveVisitors[1]-cfg.initialActiveVisitors[0]+1)):8+Math.floor(rngBehav()*3)):Math.max(8,Math.round(left*.6));warmStart(initCnt);nextEntry=simTime+2.5+rngBehav()*2.5}
 else if(left>0&&simTime>=nextEntry){
 if(areaG){const cnt=Math.min(left,cb.budget>=2&&rngBehav()<.45?2:1);let ok=0;for(let k=0;k<cnt;k++)if(_areaSpawnGate())ok++;if(ok){crowdBudget.consume(marketId,ok);nextEntry=simTime+2.4+rngBehav()*3.2}else nextEntry=simTime+1.5}
 else{  pending??=intention(Math.min(4,cb.target-minProtected));
  if(pending.size>cb.target-minProtected)pending=null;
  if(pending&&!clearEntry(pending.origin)){
   nextEntry=simTime+1.2;pending=null
  }
  if(pending&&pending.size<=left&&cb.budget>=pending.size&&admit(pending,false)){
   nextEntry=simTime+2.8+rngBehav()*3.6;
   crowdBudget.consume(marketId,pending.size);pending=null;
  }
 }
 }
 ordered.sort(order);
 for(const v of ordered){
  advance(v,dt);
  if(v.ag.active)updateMind(v,dt,inView?tier:3)
 }
}
function order(a,b){return Number(b.turning)-Number(a.turning)||b.stuckT-a.stuckT||a.ag.id-b.ag.id}
function updateMind(v,dt,tier){
 if(v.kind==="visitor")v.ag.plan.cursor=v.turning?2:v.leg?v.alpha<1?4:3:v.alpha<1?0:1;
 if(v.kind==="child")v.ag.plan.cursor=v.state==="slide"?4:v.state==="climb"?2:v.state==="sit"?3:v.state==="play"?1:v.state==="exit"?5:0;
 if(v.kind==="vendor")v.ag.plan.cursor=v.ag.client?2:v.ag.partner?1:0;
 v.ag.ps=v.ps;v.ag.alpha=v.alpha*openAlpha;v.ag.sit=v.sit||+!!v.seated;const t=v.ag.ticks;think(v.ag,dt,tier,simTime,null);
 metrics.decisionTicksByTier[tier]+=v.ag.ticks-t;
}
let load=0;

/* 5. ระบบยุบเด้งพื้นบ้านลม 7-10% ตามจำนวนเด็กภายใน 0-5 ฅน (ใช้สูตรเดียวกับ GPU Shader) */
function bpDeformCap(activeInside){
if(activeInside<=0)return 0;
if(activeInside<=3)return .07;
return Math.min(.10,.07+.015*(activeInside-3));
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
 if(x.alpha>.01&&x.lx>=bpData.frontX-.04&&x.lx<bpData.frontX+.16&&Math.abs(x.lz-z)<.13)return null;
}
 return z;
}
function pickPlayTarget(ow){nextRound(ow)}
function stepChild(ow,dt,isOpen){
if(!bpData)return;
const{bx,by,bz,cs,sn,hS,floorT,deckH,backX,frontX,climbZCenter,climbSteps}=bpData;
ow.stateT+=dt;ow.targetAge+=dt;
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
 for(const u of childOwners){
  if(ow===u||u.alpha<.01||Math.abs(ow.ly-u.ly)>.16)continue;
  const gap=(u.lx-nx)**2+(u.lz-nz)**2;
  if(gap<.115**2&&gap<=(u.lx-ow.lx)**2+(u.lz-ow.lz)**2){ok=false;break}
 }
 if(ok){if(k){ow.detour=Math.sign(turn);ow.avoid=.42}break}
}
if(!ok)return false;
const mx=nx-ow.lx,mz=nz-ow.lz;
ow.lx=nx;ow.lz=nz;ow.gait+=step*14;
const desired=Math.atan2(mx*cs+mz*sn,-mx*sn+mz*cs);
ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
return (nx-tx)**2+(nz-tz)**2<1e-6;
};
if(ow.lastState!==ow.state){
 ow.lastState=ow.state;ow.bestD=Infinity;ow.stalled=ow.avoid=0;ow.detour=ow.lz>0?-1:1;
}
ow.sit=0;ow.ag.busy=ow.state==="climb";
if(ow.state==="cooldown"){
ow.alpha=0;ow.ly=0;
if(ow.stateT>ow.cooldownDur&&isOpen&&!childOwners.some(k=>k!==ow&&
 (k.state==="exit"||k.state==="approach"||k.state==="enter"||k.alpha>.01&&k.lx>hS-.13&&Math.abs(k.lz)<.22))){
 ow.lx=hS+.14;ow.lz=.09;ow.state="approach";ow.stateT=0;
}
}else if(ow.state==="approach"){
ow.ly=0;
if(moveLocal(hS-.04,.09,.20)){ow.state="enter";ow.stateT=0;}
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
ow.slideProg=Math.min(1,ow.slideProg+dt*(.55+.75*ow.slideProg));
ow.lx=backX+.05+(frontX-backX-.05)*ow.slideProg;
ow.lz=ow.slideZ;
ow.ly=deckH+(floorT-deckH)*ow.slideProg+.022*bpData.sc*Math.sin(Math.PI*ow.slideProg);
const desired=Math.atan2(cs,-sn);
ow.yaw=smoothTurn(ow.ag,desired,dt,2*Math.PI/3);
if(ow.slideProg>=1){ow.state="landing";ow.stateT=0;}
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

/* 7. ตรรกะการตัดสินใจผ่านระบบพฤติกรรมส่วนกลาง (10/5/2/0.5 Hz) */
/* 9. ลูปอัปเดตหลักของระบบการเดินตลาด (Adaptive Intelligence 10/5/2/0.5 Hz + Render Interpolation) */
const tmpMat=new THREE.Matrix4,tmpPos=new THREE.Vector3,tmpQuat=new THREE.Quaternion,tmpScale=new THREE.Vector3,tmpEuler=new THREE.Euler,tmpSphere=new THREE.Sphere;
const frustum=new THREE.Frustum,projMat=new THREE.Matrix4;
let staffed=false,simTime=0,openAlpha=0,progress=0,lodTier=0;

function update(dtRaw,lightParam,modeArg,camArg){
const dt=Math.min(.25,Math.max(0,Number.isFinite(dtRaw)?dtRaw:0));
simTime+=dt;
const mode=modeArg||(typeof p.getWorldMode==="function"?p.getWorldMode():p.worldMode)||"golden";
const isOpen=scheduled(cfg,mode,(Math.floor((Date.now()+25200000)/86400000)+4)%7);
const loadLevel=typeof p.getLoadLevel==="function"?p.getLoadLevel():(p.loadLevel||0);

/* เฟดเปิด/ปิดตลาดอย่างนุ่มนวล */
progress=Math.max(0,Math.min(1,progress+(isOpen?dt:-dt)/MARKET_FADE_SECONDS));
openAlpha=progress*progress*(3-2*progress);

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
root.userData.marketRenderRate=progress===0&&!isOpen?0:inView&&progress<1?12:inView?(lodTier===0?12:lodTier===1?8:4):1;

/* อัปเดตแสงและเรขาคณิตของตลาดจากค่าส่วนกลางจริง */
const centralGain=market.resolveCentralGain(lightParam);
market.applyVisualState(openAlpha,centralGain,lodTier,simTime);

if(progress===0&&!isOpen){
initial=true;nextEntry=0;
for(const v of visitorOwners)if(v.ag.active){activate(v.ag,false);v.gateState="INACTIVE";v.route=null;v.itinerary=v.groupMembers=null}
if(staffed){
 for(const v of vendorOwners)activate(v.ag,false);
 for(const v of childOwners){activate(v.ag,false);v.alpha=0;v.imp=0}
 staffed=false;
}
pending=null;locks.length=0;
pool.reset();pool.end();
return;
}

if(!staffed){
 for(const v of vendorOwners){activate(v.ag,true,v.ag.trait,{station:v.stallId});v.ag.heading=v.yaw}
 for(let j=0;j<childOwners.length;j++){
  const v=childOwners[j];activate(v.ag,true,v.ag.trait,{rounds:v.rounds});
  v.roundIdx=0;nextRound(v);v.state="play";v.stateT=j*.33;v.stepIdx=0;v.ly=bpData.floorT;
  v.lx=bpData.frontX+.14+.22*Math.floor(j/4);v.lz=(j%4-1.5)*.23;
 }
 staffed=true;
}
load=loadLevel;
if(bpData){
 bounceUniforms.uTime.value=simTime;
 for(const v of childOwners){stepChild(v,dt,progress>0);updateMind(v,dt,inView?lodTier:3)}
 updatePlaygroundBounce(dt,progress>0);
}
traffic(dt,isOpen,inView,lodTier);
/* เฟดทยอยผู้ขายและเด็กบ้านลมตามจังหวะเปิด-ปิดตลาดส่วนกลาง */
const _staggerP=(e,t,r)=>{if(e<=t)return 0;if(e>=r)return 1;const n=(e-t)/(r-t);return n*n*(3-2*n)};if(cfg.staggerFade&&childOwners.length)for(let ci=0;ci<childOwners.length;ci++)childOwners[ci].alpha*=_staggerP(openAlpha,.14+.16*(ci%4)/3,.70+.16*(ci%4)/3);for(let vi=0;vi<vendorOwners.length;vi++){const vo=vendorOwners[vi];vo.alpha=cfg.staggerFade?_staggerP(openAlpha,.08+.24*(vi*7%11)/10,.62+.24*(vi*7%11)/10):1;
 if(inView&&lodTier===0)vo.shiftT+=dt;
 updateMind(vo,dt,inView&&lodTier===0?(vo.ag.partner?0:2):3);
}
/* เรนเดอร์เฉพาะเมื่ออยู่ในมุมกล้อง (นอกมุมกล้อง render=0 แต่ตรรกะยังเดินต่อที่ 0.5 Hz) */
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
if(tier===3)continue;
// ท่าค้าขายตามนิสัยและคู่สนทนา ใช้กระดูกจำลองใน shader เดิม ไม่ย้ายจุดยืน
const selling=ow.kind==="vendor"&&tier===0;
let reach=0,offer=0,shift=0;
if(selling){
 const t=ow.shiftT*(.82+.11*ag.trait),beat=Math.max(0,Math.sin(t*1.47));
 const effort=ag.client?.85:ag.partner?.62:.42;
 reach=effort*beat*beat;offer=effort*.78*Math.max(0,Math.sin(t*1.47-1.54));
 shift=Math.sin(t*1.04)*(.045+.11*beat);
}
tmpEuler.set(0,ow.yaw+shift,0);
tmpQuat.setFromEuler(tmpEuler);
tmpScale.setScalar(ow.ps);
tmpMat.compose(tmpPos,tmpQuat,tmpScale);
const stride=ow.kind==="vendor"?shift*(ow.seated?.38:.92):(ow.speed>.01||ow.kind==="child"&&!ow.sit?Math.sin(ow.gait)*.85:0);
const sit=ow.kind==="vendor"?(ow.seated?1:0):(ow.sit||0);
const climbing=ow.kind==="child"&&ow.state==="climb";
const handR=climbing?.52+.4*Math.sin(ow.gait):Math.max(ag.arm||0,reach);
const handL=climbing?.52-.4*Math.sin(ow.gait):selling?.075+offer:0;
const far=tier>=1; pool.put(tier,tmpMat,0xffffff,tier===2||far&&ow.kind==="vendor"?0:stride,sit,far?a*(tier===1?.45:.22):a,far?0:handR,far?0:handL,far?0:ag.item||0);
}
pool.end();
}

function dispose(){
unregisterZone?.();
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