import{humans as createHumans,agent as createAgent,activate as setAgentActive,think as stepThink,talk as startTalk,trade as startTrade,cancel as cancelAction,lineUp as joinQueue,crowdBudget}from"../core/ระบบผู้คน.js";
/* ค่ากำหนดตลาดทั้งหมด (เปิดใช้งานเฉพาะถนนคนเดินเชียงแสน ส่วนตลาดอื่นเก็บเป็นค่ากำหนดล่วงหน้าเท่านั้น) */
export const MARKET_CONFIGS={
chiang_saen_walking_street:{name:"ถนนคนเดินเชียงแสน",rows:3,schedule:"evening_night",ballPitMax:1,ballPitProb:.55,implement:!0},
sunday_morning_market:{name:"ตลาดเช้าวันอาทิตย์",rows:3,schedule:"sunday_morning",ballPitMax:1,ballPitProb:.35,implement:!1},
sinsomboon_market:{name:"ตลาดสินสมบูรณ์",rows:2,schedule:"all_day_night",ballPitMax:0,ballPitProb:0,layout:"roadside_and_opposite_front",implement:!1},
thursday_klongthom:{name:"ตลาดคลองถมวันพฤหัสบดี",rows:5,schedule:"thursday_evening_night",ballPitMax:1,ballPitProb:.45,layout:"private_depth_5_rows",implement:!1}
};
/* เมล็ดสุ่มคงที่ต่อการโหลดหน้าเว็บ 1 ครั้ง (ไม่สุ่มใหม่เมื่อขยับกล้อง เปลี่ยนเวลา หรือเปิด-ปิดตลาดซ้ำ) */
let sessionSeed=null;
function getSessionSeed(testSeed){
if(Number.isFinite(testSeed))return(testSeed>>>0)||1;
if(sessionSeed!==null)return sessionSeed;
let s=0;
try{
if(typeof crypto!=="undefined"&&crypto.getRandomValues){
const a=new Uint32Array(1);crypto.getRandomValues(a);s=a[0];
}
}catch(_){}
if(!s)s=((Date.now()^(Math.random()*4294967296))>>>0)||25690517;
sessionSeed=s;
return sessionSeed;
}
function makeRng(seed,salt){
let a=(seed^salt)>>>0;
return()=>{a=(a+0x6d2b79f5)>>>0;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296};
}
/* สลับลำดับด้วย Fisher-Yates แบบกำหนดเมล็ดสุ่ม */
function shuffle(rng,arr){
const a=arr.slice();
for(let i=a.length-1;i>0;i--){
const j=Math.floor(rng()*(i+1));
const tmp=a[i];a[i]=a[j];a[j]=tmp;
}
return a;
}
/* สุ่มเลือกสินค้าตามค่าน้ำหนักที่ประกาศไว้ในแต่ละหมวด */
function pickWeighted(rng,items){
let sum=0;
for(let i=0;i<items.length;i++)sum+=items[i].weight||1;
let r=rng()*sum;
for(let i=0;i<items.length;i++){
r-=items[i].weight||1;
if(r<=0)return items[i];
}
return items[items.length-1];
}
/* ขอบเขตเรขาคณิตท้องถิ่นจริงของโครงสร้างร้านค้า 6 แบบ (รวมหลังคา ร่ม ด้ามรถเข็น สินค้า ก้อม และพื้นที่พ่อค้าแม่ค้า พร้อมออฟเซ็ตไม่สมมาตร) */
function structBounds(struct,row,faceDir){
if(struct==="tent"){
const hw=row==="center"?.205:.22,hl=row==="center"?.21:.215;
return{cx:0,cz:0,hw,hl,physHw:hw,physHl:hl};
}
/* ร่มแม่ค้าขนาดใหญ่ (เส้นผ่านศูนย์กลาง 1.28 เท่าความยาวโต๊ะ เสาตั้งหลังโต๊ะไม่ทะลุแผ่นโต๊ะ) แยกกรอบร่มด้านบนออกจากสิ่งกีดขวางระดับพื้น */
if(struct==="umbrella")return{cx:-.045*faceDir,cz:0,hw:.23,hl:.215,physHw:.175,physHl:.175};
if(struct==="cart")return{cx:-.035*faceDir,cz:.019,hw:.165,hl:.209,physHw:.165,physHl:.209};
if(struct==="tarp")return{cx:-.005*faceDir,cz:0,hw:.205,hl:.19,physHw:.205,physHl:.19};
if(struct==="rack")return{cx:-.05*faceDir,cz:0,hw:.15,hl:.19,physHw:.15,physHl:.19};
return{cx:-.035*faceDir,cz:0,hw:.165,hl:.19,physHw:.165,physHl:.19};
}
/* ถนนคนเดินเชียงแสน Low-Poly เชื่อมระบบผู้ฅน พฤติกรรม ภาษา แสง และงบฝูงชนส่วนกลาง 100% */
export default function buildWalkingStreet(cx,cy,cz,scaleHint,p={}){
const THREE=p.THREE;
if(!THREE)return null;
const dtx=p.dtx||(v=>String(v||""));
const parent=p.group||p.monumentGroup||p.scene;
if(!parent)return null;
/* ล้างเฉพาะชุดเดิมของตลาดนี้ (ถอน updater, hoverables, ทรัพยากรตลาด/พูลผู้ฅน และคืนสิทธิ์งบฝูงชนส่วนกลาง ไม่แตะของแลนด์มาร์กอื่น) */
const oldGroup=parent.getObjectByName("chiang-saen-walking-street");
if(oldGroup){
if(Array.isArray(p.updaters)&&oldGroup.userData._updater){
const ui=p.updaters.indexOf(oldGroup.userData._updater);
if(ui>=0)p.updaters.splice(ui,1);
}
if(Array.isArray(p.hoverables)&&Array.isArray(oldGroup.userData._hoverables)){
for(const hm of oldGroup.userData._hoverables){
const hi=p.hoverables.indexOf(hm);
if(hi>=0)p.hoverables.splice(hi,1);
}
}
if(typeof oldGroup.userData._dispose==="function")oldGroup.userData._dispose();
parent.remove(oldGroup);
crowdBudget.unregister("market:chiang_saen");
}
const root=new THREE.Group;
root.name="chiang-saen-walking-street";
root.visible=!1;
parent.add(root);
/* แปลงพิกัด GPS และอ้างอิงแนวกลางเมชถนนริมโขงเดิมเต็มระยะโดยไม่ย่อหรือเลื่อนขอบเขตตลาด */
const latLngToXZ=p.latLngToXZ||((lat,lng)=>{const a=20.2747;return{x:(lng-100.08257)*(111320*Math.cos(a*Math.PI/180))/3485*100,z:111320*-(lat-a)/3485*100}});
const groundY=(x,z)=>"function"==typeof p.getElevationAtXZ?p.getElevationAtXZ(x,z)+.16:"function"==typeof p.sampleRepairedTerrain?p.sampleRepairedTerrain(x,z)*(p.scaleY||6.5)+.16:Number.isFinite(cy)?cy:1.8;
const rwScale=p.roadWidthScale||1.1;
const zSouth=latLngToXZ(20.27485,100.08815).z;
const zNorth=latLngToXZ(20.27765,100.08802).z;
const rawRoad=p.marketRoad||[];
const pathPts=[];
for(let i=rawRoad.length-1;i>0;i--){
const a=rawRoad[i],b=rawRoad[i-1];
if(a.z<zNorth||b.z>zSouth||a.z===b.z)continue;
const t0=Math.max(0,(a.z-zSouth)/(a.z-b.z)),t1=Math.min(1,(a.z-zNorth)/(a.z-b.z));
if(t0>t1)continue;
const q0=a.clone().lerp(b,t0),q1=a.clone().lerp(b,t1);
if(!pathPts.length||pathPts.at(-1).distanceToSquared(q0)>1e-10)pathPts.push(q0);
if(pathPts.at(-1).distanceToSquared(q1)>1e-10)pathPts.push(q1);
}
if(pathPts.length<2){parent.remove(root);return null;}
const arc=[0];
for(let i=1;i<pathPts.length;i++)arc.push(arc[i-1]+Math.hypot(pathPts[i].x-pathPts[i-1].x,pathPts[i].z-pathPts[i-1].z));
const totalLen=arc.at(-1);
const sampleAt=(u,out=new THREE.Vector3)=>{
const d=Math.max(0,Math.min(1,u))*totalLen;
let i=1;while(i<arc.length-1&&arc[i]<d)i++;
return out.copy(pathPts[i-1]).lerp(pathPts[i],(d-arc[i-1])/(arc[i]-arc[i-1]||1));
};
const tmpA=new THREE.Vector3,tmpB=new THREE.Vector3;
const tangentAt=(u,out=new THREE.Vector3)=>{
sampleAt(u-.012,tmpA);sampleAt(u+.012,tmpB);
return out.subVectors(tmpB,tmpA).setY(0).normalize();
};
root.userData.marketPath=pathPts.map(pt=>[pt.x,pt.z]);
root.userData.marketRenderRate=0;
/* แปลงพิกัดท้องถิ่นเป็นพิกัดโลก (ใช้ร่วมกันทั้งตัวตรวจ OBB และตัวสร้างเรขาคณิตจริง) */
const xform=(ox,oy,oz,cs,sn,lx,ly,lz)=>[ox+cs*lx+sn*lz,oy+ly,oz-sn*lx+cs*lz];
/* แยกสตรีมตัวสุ่ม 4 สายอิสระจาก Seed เดียวต่อการโหลดหน้า (ผัง / สินค้า / สี / พฤติกรรม) */
const seed=getSessionSeed(p.testSeed);
const rngLayout=makeRng(seed,0x9e3779b9);
const rngMerch=makeRng(seed,0x85ebca6b);
const rngColor=makeRng(seed,0xc2b2ae35);
const rngBehav=makeRng(seed,0x27d4eb2f);
const pick=(rng,arr)=>arr[Math.floor(rng()*arr.length)%arr.length];
/* 1. วางผังแบบสมดุลซ้าย-ขวา กระจายแถวกลางเมื่อมีงบ และตรวจฟุตปรินต์จริงแบบ OBB-SAT */
const cfg=MARKET_CONFIGS.chiang_saen_walking_street;
const bpProb=Number.isFinite(p.marketConfig?.ballPitProb)?p.marketConfig.ballPitProb:cfg.ballPitProb;
const forcedBudget=Number.isFinite(p.testSlotBudget)?Math.max(30,Math.min(50,Math.round(p.testSlotBudget))):null;
const slotBudget=forcedBudget??(30+Math.floor(rngLayout()*21));
const edgeOff=.62*rwScale;
const nSteps=Math.max(19,Math.floor(totalLen/.45));
const candidates=[];
for(let i=0;i<=nSteps;i++){
const u=.02+.96*(i/nSteps);
const pt=sampleAt(u,new THREE.Vector3);
const tg=tangentAt(u,new THREE.Vector3);
const yaw=Math.atan2(tg.x,tg.z);
const rx=tg.z,rz=-tg.x;
for(const side of[-1,1]){
const sx=pt.x+rx*(side*edgeOff),sz=pt.z+rz*(side*edgeOff);
candidates.push({id:candidates.length,row:side<0?"left":"right",side,idx:i,u,lat:side*edgeOff,x:sx,y:groundY(sx,sz),z:sz,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.21,hl:.21,used:!1});
}
if(i>=2&&i<=nSteps-2&&i%6!==3){
candidates.push({id:candidates.length,row:"center",side:i%2?1:-1,idx:i,u,lat:0,x:pt.x,y:groundY(pt.x,pt.z),z:pt.z,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.20,hl:.20,used:!1});
}
}
/* ตรวจการซ้อนทับในแนวระนาบ XZ แบบ OBB-SAT แม่นยำตามทิศถนนจริง (ใช้กรอบจริง + เขตทางเข้าบ้านบอล) */
const occupied=[];
const obbSeparated=(a,b,pad)=>{
const dx=b.x-a.x,dz=b.z-a.z;
const ax0=a.rx,az0=a.rz,ax1=a.tx,az1=a.tz,bx0=b.rx,bz0=b.rz,bx1=b.tx,bz1=b.tz;
const axes=[[ax0,az0],[ax1,az1],[bx0,bz0],[bx1,bz1]];
for(let k=0;k<4;k++){
const ax=axes[k][0],az=axes[k][1];
const dist=Math.abs(dx*ax+dz*az);
const pa=Math.abs(ax0*ax+az0*az)*a.hw+Math.abs(ax1*ax+az1*az)*a.hl;
const pb=Math.abs(bx0*ax+bz0*az)*b.hw+Math.abs(bx1*ax+bz1*az)*b.hl;
if(dist>=pa+pb+pad)return!0;
}
return!1;
};
const fitsFootprint=(box,pad=.008,ignore=null)=>{
if(!(box.hw>0&&box.hl>0&&Number.isFinite(box.x+box.z+box.hw+box.hl)))return!1;
for(let i=0;i<occupied.length;i++){
if(occupied[i]===ignore)continue;
if(!obbSeparated(box,occupied[i],pad))return!1;
}
return!0;
};
/* สร้างกล่อง OBB จากโครงสร้างร้านค้าจริงด้วย xform เดียวกับตอนสร้างเมช */
const makeStallBox=(st,struct)=>{
const b=structBounds(struct,st.row,-st.side);
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw);
const wp=xform(st.x,st.y,st.z,cs,sn,b.cx,0,b.cz);
return{x:wp[0],z:wp[2],hw:b.hw,hl:b.hl,physHw:b.physHw,physHl:b.physHl,rx:st.rx,rz:st.rz,tx:st.tx,tz:st.tz,u:st.u,lat:st.lat,tag:"stall",stall:st};
};
/* จองพื้นที่บ้านลมขยาย 1.9 เท่า (ตรวจพื้นที่จริงที่หัวหรือท้ายตลาดก่อนสร้าง ไม่ย่อขนาดและไม่ขยายขอบเขตตลาด) */
let ballPit=null,playgroundOmittedReason=null;
const BP_SCALE=1.9,BP_SIZE=.86*BP_SCALE,BP_RADIUS=.072*BP_SCALE,BP_HALF=.5*BP_SIZE,BP_OUTER=BP_HALF+.03;
const corridorHalf=edgeOff+.23;
const wantBallPit=typeof p.testBallPit==="boolean"?p.testBallPit:(cfg.ballPitMax>0&&rngLayout()<bpProb);
if(wantBallPit&&slotBudget>=30){
const endChoice=typeof p.testBallPitEnd==="number"?(p.testBallPitEnd?1:0):(rngLayout()<.5?0:1);
const tryEnds=endChoice===0?[0,1]:[1,0];
const bpTheme=p.testBallPitTheme==="space_adventure"||p.testBallPitTheme==="rainbow_castle"?p.testBallPitTheme:(rngColor()<.5?"space_adventure":"rainbow_castle");
if(BP_OUTER>corridorHalf+.01){
playgroundOmittedReason="corridor_too_narrow_for_1.9x";
}else{
for(const endIdx of tryEnds){
const uBp=endIdx===0?(BP_OUTER+.18)/totalLen:1-(BP_OUTER+.18)/totalLen;
const pt=sampleAt(uBp,new THREE.Vector3);
const tg=tangentAt(uBp,new THREE.Vector3);
/* หมุนแกน +X ของบ้านลมให้หันเข้าด้านในตลาดตามแนวถนน (หัวหัน +tg, ท้ายหัน -tg) เพื่อให้สไลด์ซ้าย 85% / ปีนขวา 15% คงที่ทั้งสองปลาย */
const roadYaw=Math.atan2(tg.x,tg.z);
const bpYaw=roadYaw+(endIdx===0?-.5*Math.PI:.5*Math.PI);
const bpCs=Math.cos(bpYaw),bpSn=Math.sin(bpYaw);
const bpRx=bpCs,bpRz=-bpSn,bpTx=bpSn,bpTz=bpCs;
const bx=pt.x,bz=pt.z;
const bpBox={x:bx,z:bz,hw:BP_OUTER,hl:BP_OUTER,physHw:BP_OUTER,physHl:BP_OUTER,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uBp,lat:0,tag:"ball_pit"};
const ex=bx+bpRx*(BP_HALF+.22),ez=bz+bpRz*(BP_HALF+.22);
const entryBox={x:ex,z:ez,hw:.20,hl:.42,physHw:.20,physHl:.42,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uBp+(endIdx===0?1:-1)*(BP_HALF+.22)/totalLen,lat:0,tag:"bp_entry"};
if(uBp>.02&&uBp<.98&&fitsFootprint(bpBox,.015)){
const by=groundY(bx,bz);
ballPit={end:endIdx===0?"head":"tail",u:uBp,side:0,lat:0,x:bx,y:by,z:bz,yaw:bpYaw,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,size:BP_SIZE,radius:BP_RADIUS,scale:BP_SCALE,theme:bpTheme,slotsConsumed:4,footprintSlotsEst:+(4*BP_SCALE*BP_SCALE).toFixed(2),box:bpBox,entryBox};
occupied.push(bpBox,entryBox);
for(const c of candidates){
if(!obbSeparated(c,bpBox,.02)||!obbSeparated(c,entryBox,.015))c.used=!0;
}
break;
}
}
if(!ballPit)playgroundOmittedReason="no_valid_end_clearance";
}
}
/* จัดสรรโควตาซ้าย-ขวาสมดุลและกระจายแถวกลางเมื่อมีงบ (40/50) */
const normalTarget=slotBudget-(ballPit?4:0);
let remainingSlots=normalTarget;
const leftPool=candidates.filter(c=>c.row==="left"&&!c.used);
const rightPool=candidates.filter(c=>c.row==="right"&&!c.used);
const centerPool=candidates.filter(c=>c.row==="center"&&!c.used);
const selectedStalls=[];
const trySelect=c=>{
if(!c||c.used||remainingSlots<=0)return!1;
const box={x:c.x,z:c.z,hw:c.hw,hl:c.hl,physHw:c.hw,physHl:c.hl,rx:c.rx,rz:c.rz,tx:c.tx,tz:c.tz,u:c.u,lat:c.lat,tag:"stall",stall:c};
if(!fitsFootprint(box,.008))return!1;
c.used=!0;c.box=box;
occupied.push(box);
selectedStalls.push(c);
remainingSlots--;
return!0;
};
const pickLargestGap=(pool)=>{
const avail=pool.filter(c=>!c.used);
if(!avail.length)return null;
const chosen=pool.filter(c=>c.used);
let best=null,bestScore=-1;
for(let i=0;i<avail.length;i++){
const c=avail[i];
let minDist=1;
for(let j=0;j<chosen.length;j++){const d=Math.abs(c.u-chosen[j].u);if(d<minDist)minDist=d;}
const score=minDist+.010*rngLayout();
if(score>bestScore){bestScore=score;best=c;}
}
return best;
};
const centerQuota=slotBudget<=32?0:Math.min(centerPool.length,Math.max(2,Math.round((slotBudget-30)*.42)));
const edgeQuota=Math.min(leftPool.length+rightPool.length,normalTarget-centerQuota);
const oddLeft=rngLayout()<.5?1:0;
let leftQuota=Math.min(leftPool.length,Math.floor(edgeQuota/2)+(edgeQuota%2?oddLeft:0));
let rightQuota=Math.min(rightPool.length,edgeQuota-leftQuota);
if(leftQuota+rightQuota<edgeQuota){
const rem=edgeQuota-(leftQuota+rightQuota);
if(leftQuota<leftPool.length)leftQuota=Math.min(leftPool.length,leftQuota+rem);
else rightQuota=Math.min(rightPool.length,rightQuota+rem);
}
let lCount=0,rCount=0,cCount=0;
if(leftPool.length&&lCount<leftQuota&&trySelect(leftPool[0]))lCount++;
if(leftPool.length>1&&lCount<leftQuota&&trySelect(leftPool[leftPool.length-1]))lCount++;
if(rightPool.length&&rCount<rightQuota&&trySelect(rightPool[0]))rCount++;
if(rightPool.length>1&&rCount<rightQuota&&trySelect(rightPool[rightPool.length-1]))rCount++;
let guard=0;
while((lCount<leftQuota||rCount<rightQuota)&&remainingSlots>0&&guard++<80){
const doLeft=lCount<leftQuota&&(rCount>=rightQuota||lCount<=rCount);
const pool=doLeft?leftPool:rightPool;
const cand=pickLargestGap(pool);
if(!cand){if(doLeft)leftQuota=lCount;else rightQuota=rCount;continue;}
if(trySelect(cand)){if(doLeft)lCount++;else rCount++;}else cand.used=!0;
}
guard=0;
while(cCount<centerQuota&&remainingSlots>0&&guard++<60){
const cand=pickLargestGap(centerPool);
if(!cand)break;
if(trySelect(cand))cCount++;else cand.used=!0;
}
guard=0;
while(remainingSlots>0&&guard++<80){
const preferLeft=lCount<=rCount;
const p1=preferLeft?leftPool:rightPool,p2=preferLeft?rightPool:leftPool;
let cand=pickLargestGap(p1)||pickLargestGap(p2);
if(cand){
if(trySelect(cand)){if(cand.row==="left")lCount++;else rCount++;}else cand.used=!0;
continue;
}
if(slotBudget>32){
cand=pickLargestGap(centerPool);
if(cand){if(trySelect(cand))cCount++;else cand.used=!0;continue;}
}
break;
}
/* 2. จัดกลุ่มสินค้า 7 หมวด 21 ชนิดพร้อมตรวจฟุตปรินต์จริงก่อนยืนยันทุกแผง (ไม่บังคับซ้อนทับ) */
const CATALOG=[
{group:"food",product:"grilled",weight:1.4,structs:["tent","cart","table"]},
{group:"food",product:"bagged_curry",weight:1.2,structs:["tent","table","umbrella"]},
{group:"food",product:"fried",weight:1.1,structs:["tent","cart","umbrella"]},
{group:"food",product:"noodles",weight:1.0,structs:["tent","cart"]},
{group:"local_produce",product:"tarp_veg",weight:1.1,structs:["tarp"]},
{group:"local_produce",product:"fruit",weight:1.1,structs:["tent","umbrella","table","tarp"]},
{group:"local_produce",product:"fresh_fish",weight:.8,structs:["tent","umbrella","tarp","table"]},
{group:"local_produce",product:"eggs",weight:.8,structs:["tent","table","umbrella"]},
{group:"snacks",product:"local_sweets",weight:1.0,structs:["tent","table","umbrella"]},
{group:"snacks",product:"popcorn",weight:.8,structs:["tent","cart","table"]},
{group:"snacks",product:"roti",weight:.9,structs:["tent","cart"]},
{group:"drinks",product:"herbal_drink",weight:1.0,structs:["tent","umbrella","table","cart"]},
{group:"drinks",product:"coconut",weight:.9,structs:["tent","umbrella","table","tarp"]},
{group:"clothing",product:"clothes",weight:1.3,structs:["tent","rack"]},
{group:"clothing",product:"shoes",weight:1.0,structs:["tent","tarp","table"]},
{group:"community",product:"woven_bamboo",weight:.9,structs:["tent","tarp","table"]},
{group:"community",product:"flowers",weight:.9,structs:["tent","umbrella","tarp","table"]},
{group:"community",product:"household",weight:.9,structs:["tent","table"]},
{group:"community",product:"plants",weight:.8,structs:["tent","tarp","table"]},
{group:"toys",product:"balloons_toys",weight:.9,structs:["tent","umbrella","cart","table"]}
];
const GROUPS=["food","local_produce","snacks","drinks","clothing","community","toys"];
const zoneOrder=shuffle(rngMerch,GROUPS);
const zoneCenters={};
zoneOrder.forEach((g,i)=>{zoneCenters[g]=(i+.5)/zoneOrder.length;});
/* แทนที่กล่องจองชั่วคราวด้วยกล่องฟุตปรินต์จริงเมื่อตรวจผ่านเท่านั้น */
const commitStallBox=(st,newBox)=>{
const idx=occupied.indexOf(st.box);
if(idx>=0)occupied[idx]=newBox;
else occupied.push(newBox);
st.box=newBox;st.hw=newBox.hw;st.hl=newBox.hl;
};
const dropStall=(st)=>{
const oi=occupied.indexOf(st.box);
if(oi>=0)occupied.splice(oi,1);
st.dropped=!0;
};
/* วางร้านไอศกรีมโบราณสูงสุด 2 ร้าน โดยตรวจฟุตปรินต์รถเข็นจริงก่อนยืนยันทุกครั้ง */
const iceCreamStalls=[];
if(selectedStalls.length>=12){
const sortedByU=selectedStalls.slice().sort((a,b)=>a.u-b.u);
const firstPool=shuffle(rngMerch,sortedByU.slice(0,Math.max(1,Math.floor(sortedByU.length*.25))));
for(let i=0;i<firstPool.length;i++){
const cand=firstPool[i];
const cartBox=makeStallBox(cand,"cart");
if(fitsFootprint(cartBox,.006,cand.box)){
commitStallBox(cand,cartBox);
cand.group="drinks";cand.product="ice_cream";cand.struct="cart";
iceCreamStalls.push(cand);
break;
}
}
if(iceCreamStalls.length===1&&rngMerch()<.75){
const firstIc=iceCreamStalls[0];
const farPool=shuffle(rngMerch,sortedByU.filter(s=>s!==firstIc&&Math.abs(s.u-firstIc.u)*totalLen>=totalLen*.55));
for(let i=0;i<farPool.length;i++){
const cand=farPool[i];
const cartBox=makeStallBox(cand,"cart");
if(fitsFootprint(cartBox,.006,cand.box)){
commitStallBox(cand,cartBox);
cand.group="drinks";cand.product="ice_cream";cand.struct="cart";
iceCreamStalls.push(cand);
break;
}
}
}
}
/* กำหนดโควตาหมวดหมู่สมดุลและตรวจโครงสร้างจริงทุกแผง (ไม่ยอมรับ fallback ที่ทับซ้อน หากวางไม่ได้ให้ลองช่องสำรองหรือถอดแผงออก) */
const groupCounts={food:0,local_produce:0,snacks:0,drinks:iceCreamStalls.length,clothing:0,community:0,toys:0};
const groupMax={
food:Math.max(6,Math.round(selectedStalls.length*.30)),
local_produce:Math.max(4,Math.round(selectedStalls.length*.22)),
snacks:Math.max(4,Math.round(selectedStalls.length*.18)),
drinks:Math.max(3,Math.round(selectedStalls.length*.14)),
clothing:Math.max(3,Math.round(selectedStalls.length*.16)),
community:Math.max(4,Math.round(selectedStalls.length*.18)),
toys:Math.max(2,Math.round(selectedStalls.length*.10))
};
const byGroup={};
for(const g of GROUPS)byGroup[g]=CATALOG.filter(c=>c.group===g);
/* คำนวณเป้าสัดส่วนโครงสร้างถนนคนเดิน (เต็นท์ 70%, ร่ม 15%, โต๊ะเปิด 5%, ผ้าใบพื้น 3%, รถเข็น 5%, ราวผ้า 2%) ด้วยวิธี Largest Remainder */
const STRUCT_PCT={tent:70,umbrella:15,table:5,tarp:3,cart:5,rack:2};
const STRUCT_KEYS=["tent","umbrella","table","tarp","cart","rack"];
const structTarget={};
{
const N=selectedStalls.length;
const rems=[];
let sumFloor=0;
for(const k of STRUCT_KEYS){
const exact=N*STRUCT_PCT[k]/100,fl=Math.floor(exact);
structTarget[k]=fl;sumFloor+=fl;rems.push({k,r:exact-fl});
}
rems.sort((a,b)=>b.r-a.r);
for(let i=0;i<N-sumFloor;i++)structTarget[rems[i%rems.length].k]++;
}
const structRemain={...structTarget};
structRemain.cart=Math.max(0,structRemain.cart-iceCreamStalls.length);
/* จัดลำดับแผงให้วางแถวริมซ้าย-ขวา (เน้นเต็นท์นำสายตา) ก่อนแถวกลาง */
selectedStalls.sort((a,b)=>(a.row==="center"?1:0)-(b.row==="center"?1:0)||a.u-b.u);
const tryFitStructOn=(st,structs,ignoreBox)=>{
const ordered=structs.slice().sort((a,b)=>{
const ra=structRemain[a]||0,rb=structRemain[b]||0;
const ba=(st.row!=="center"&&a==="tent"&&ra>0)?2:0;
const bb=(st.row!=="center"&&b==="tent"&&rb>0)?2:0;
if(bb!==ba)return bb-ba;
if((rb>0)!==(ra>0))return(rb>0?1:0)-(ra>0?1:0);
if(rb!==ra)return rb-ra;
return(a==="tent"?-1:b==="tent"?1:0);
});
for(let i=0;i<ordered.length;i++){
const sc=ordered[i];
const box=makeStallBox(st,sc);
if(fitsFootprint(box,.006,ignoreBox))return{struct:sc,box};
}
return null;
};
for(let si=0;si<selectedStalls.length;si++){
const st=selectedStalls[si];
if(st.product)continue;
let bestG=null,bestW=-1;
for(const g of GROUPS){
if(groupCounts[g]>=groupMax[g])continue;
const dist=Math.abs(st.u-zoneCenters[g]);
const clusterW=Math.exp(-dist*dist*16)+(groupCounts[g]===0?1.35:0)+.35*rngMerch();
if(clusterW>bestW){bestW=clusterW;bestG=g;}
}
const g=bestG||pick(rngMerch,GROUPS);
const item=pickWeighted(rngMerch,byGroup[g]);
/* ลองโครงสร้างที่อนุญาตของสินค้านี้ก่อน แล้วค่อยลองโครงสร้างที่เข้ากันได้ในหมวดเดียวกัน */
let fit=tryFitStructOn(st,item.structs,st.box);
let chosenItem=item;
if(!fit){
const altItems=shuffle(rngMerch,byGroup[g]);
for(let a=0;a<altItems.length&&!fit;a++){
fit=tryFitStructOn(st,altItems[a].structs,st.box);
if(fit)chosenItem=altItems[a];
}
}
if(fit){
commitStallBox(st,fit.box);
st.group=g;st.product=chosenItem.product;st.struct=fit.struct;
if(structRemain[fit.struct]>0)structRemain[fit.struct]--;
groupCounts[g]++;
continue;
}
/* หากจุดเดิมวางโครงสร้างใดไม่ได้เลย ให้ลองช่องสำรองว่างในแถวเดียวกัน (จำกัดไม่เกิน 6 ช่อง) */
const rowPool=st.row==="left"?leftPool:st.row==="right"?rightPool:centerPool;
const altCands=rowPool.filter(c=>!c.used).sort((a,b)=>Math.abs(a.u-st.u)-Math.abs(b.u-st.u)).slice(0,6);
let relocated=!1;
for(let k=0;k<altCands.length;k++){
const ac=altCands[k];
const f2=tryFitStructOn(ac,item.structs,st.box);
if(f2){
dropStall(st);
ac.used=!0;ac.box=f2.box;ac.hw=f2.box.hw;ac.hl=f2.box.hl;
ac.group=g;ac.product=item.product;ac.struct=f2.struct;
if(structRemain[f2.struct]>0)structRemain[f2.struct]--;
occupied.push(f2.box);
selectedStalls[si]=ac;
groupCounts[g]++;
relocated=!0;
break;
}
}
if(!relocated)dropStall(st);
}
/* คัดเฉพาะร้านค้าที่ผ่านการตรวจฟุตปรินต์จริงทั้งหมดแล้วคำนวณยอดจริงใหม่ทั้งหมด */
const finalStalls=selectedStalls.filter(s=>!s.dropped&&s.product&&s.struct);
const finalIce=finalStalls.filter(s=>s.product==="ice_cream");
const finalGroups={food:0,local_produce:0,snacks:0,drinks:0,clothing:0,community:0,toys:0};
let finalL=0,finalR=0,finalC=0;
for(const s of finalStalls){
finalGroups[s.group]=(finalGroups[s.group]||0)+1;
if(s.row==="left")finalL++;else if(s.row==="right")finalR++;else finalC++;
}
const capacityShortfall=Math.max(0,normalTarget-finalStalls.length);
/* 3. รวมเรขาคณิตแบบ Static Batching (ลด Draw Calls และคืนหน่วยความจำแม่แบบทันทีหลังรวม) */
const solidPos=[],solidCol=[],cablePos=[],cableCol=[],bulbPos=[],bulbCol=[],coarsePos=[],coarseCol=[];
const bpWallPos=[],bpWallCol=[],bpBallNearP=[],bpBallNearC=[],bpBallMidP=[],bpBallMidC=[];
const toNI=g=>g.index?g.toNonIndexed():g;
const unitBox=toNI(new THREE.BoxGeometry(1,1,1));
const unitCyl=toNI(new THREE.CylinderGeometry(.5,.5,1,7));
const unitCone=toNI(new THREE.ConeGeometry(.5,1,6));
const unitIco=toNI(new THREE.IcosahedronGeometry(.5,0));
const m4=new THREE.Matrix4,q4=new THREE.Quaternion,e4=new THREE.Euler,s4=new THREE.Vector3,p4=new THREE.Vector3,vTmp=new THREE.Vector3,tmpCol=new THREE.Color;
const tri=(ax,ay,az,bx,by,bz,cx2,cy2,cz2,hex,P=solidPos,C=solidCol)=>{
tmpCol.setHex(hex);
P.push(ax,ay,az,bx,by,bz,cx2,cy2,cz2);
C.push(tmpCol.r,tmpCol.g,tmpCol.b,tmpCol.r,tmpCol.g,tmpCol.b,tmpCol.r,tmpCol.g,tmpCol.b);
};
const quad=(ox,oy,oz,cs,sn,a,b,c,d,hex,P=solidPos,C=solidCol)=>{
const pA=xform(ox,oy,oz,cs,sn,a[0],a[1],a[2]),pB=xform(ox,oy,oz,cs,sn,b[0],b[1],b[2]);
const pC=xform(ox,oy,oz,cs,sn,c[0],c[1],c[2]),pD=xform(ox,oy,oz,cs,sn,d[0],d[1],d[2]);
tri(pA[0],pA[1],pA[2],pB[0],pB[1],pB[2],pC[0],pC[1],pC[2],hex,P,C);
tri(pA[0],pA[1],pA[2],pC[0],pC[1],pC[2],pD[0],pD[1],pD[2],hex,P,C);
};
const pushGeo=(geo,px,py,pz,sx,sy,sz,hex,ry=0,rx=0,rz=0,P=solidPos,C=solidCol)=>{
e4.set(rx,ry,rz,"YXZ");q4.setFromEuler(e4);p4.set(px,py,pz);s4.set(sx,sy,sz);m4.compose(p4,q4,s4);
tmpCol.setHex(hex);
const attr=geo.attributes.position;
for(let i=0;i<attr.count;i++){
vTmp.fromBufferAttribute(attr,i).applyMatrix4(m4);
P.push(vTmp.x,vTmp.y,vTmp.z);
C.push(tmpCol.r,tmpCol.g,tmpCol.b);
}
};
const pushLocal=(geo,ox,oy,oz,cs,sn,yaw,lx,ly,lz,sx,sy,sz,hex,rx=0,rz=0,P=solidPos,C=solidCol)=>{
const pt=xform(ox,oy,oz,cs,sn,lx,ly,lz);
pushGeo(geo,pt[0],pt[1],pt[2],sx,sy,sz,hex,yaw,rx,rz,P,C);
};
const SOLID_TENTS=[0x2359a8,0xd6342a,0x2d8a4e,0xeab518,0xe8ecfa,0xd93878,0x388e8e,0xea6a24,0x3b82b6];
const DUAL_TENTS=[[0x2359a8,0xe8ecfa,0x2359a8,0xe8ecfa],[0xd6342a,0xe8ecfa,0xd6342a,0xe8ecfa],[0xea6a24,0xe8ecfa,0xea6a24,0xe8ecfa],[0x2d8a4e,0xeab518,0x2d8a4e,0xeab518],[0xd93878,0xe8ecfa,0x2359a8,0xe8ecfa],[0xd6342a,0xeab518,0x2359a8,0x2d8a4e]];
const UMB_RAINBOW=[0xd6342a,0xeab518,0x2d8a4e,0x2359a8,0xd93878,0x38bcc8];
const WOOD_COLORS=[0xebcca8,0xf8f0dc,0xd6be95];
const CRATE_COLORS=[0x2564eb,0xeab518,0xdc2626,0x16a34a];
const CLOTH_COLORS=[0xe11d48,0x2563eb,0xf59e0b,0x10b981,0xf4f4f5,0x7c3aed,0xf97316,0x14b8a6];
const WARM_BULB=0xfff4c4,LANTERN_GLOW=0xffdd88,EMBER_COL=0xff4d1a;
const glowLocalPts=[];
const grillPts=[];
const vendorSpots=[];
const shopSpots=[];
/* ตัวช่วยสร้างกลุ่มสินค้าตามประเภท 21 ชนิดด้วยโทนสีธรรมชาติและขนาดเหลื่อมล้ำสมจริง */
const addMerchandise=(st,ox,oy,oz,cs,sn,yaw,tx,ty,tw,td)=>{
const pr=st.product;
if(pr==="grilled"){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.032,0,.58*tw,.048,.62*td,0x27272a);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.058,0,.46*tw,.014,.50*td,EMBER_COL,0,0,bulbPos,bulbCol);
for(let k=-1;k<=1;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.072,k*.14*td,.34*tw,.012,.04,0xb45309);
const sp=xform(ox,oy,oz,cs,sn,tx,ty+.11,0);
grillPts.push({x:sp[0],y:sp[1],z:sp[2]});
}else if(pr==="bagged_curry"){
const cols=[0xd97706,0x65a30d,0xdc2626,0xeab308,0xb45309,0x16a34a];
for(let k=-2;k<=2;k++){
const c=pick(rngColor,cols),sc=.85+.3*rngColor();
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+(k%2)*.03,ty+.025*sc,k*.16*td,.048*sc,.042*sc,.048*sc,c);
pushLocal(unitCone,ox,oy,oz,cs,sn,yaw,tx+(k%2)*.03,ty+.052*sc,k*.16*td,.018,.024,.018,0xfef3c7);
}
}else if(pr==="fried"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.024,-.15*td,.12,.038,.12,0x3f3f46);
for(let k=0;k<4;k++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+((k%2)-.5)*.06,ty+.026,.05*td+k*.045,.042,.028,.042,pick(rngColor,[0xd97706,0xf59e0b,0xb45309]));
}else if(pr==="noodles"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.045,-.18*td,.10,.075,.10,0xd4d4d8);
for(let k=0;k<3;k++)pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.022,.02*td+k*.09*td,.068,.028,.068,0xf8fafc);
}else if(pr==="tarp_veg"){
const cols=[0x15803d,0x4d7c0f,0x22c55e,0xf97316,0xdc2626,0xeab308];
for(let k=-2;k<=2;k++)for(let m=-1;m<=1;m++){
const sc=.8+.4*rngColor();
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+m*.09,ty+.022*sc,k*.15*td,.055*sc,.034*sc,.055*sc,pick(rngColor,cols));
}
}else if(pr==="fruit"){
const cols=[0xfacc15,0xf97316,0xef4444,0x22c55e,0xa855f7];
for(let k=-1;k<=1;k++){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.022,k*.28*td,.62*tw,.038,.22*td,pick(rngColor,CRATE_COLORS));
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.050,k*.28*td,.44*tw,.038,.16*td,pick(rngColor,cols));
}
}else if(pr==="fresh_fish"){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.018,0,.72*tw,.024,.76*td,0xe0f2fe);
for(let k=-2;k<=2;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.034,k*.15*td,.11,.018,.032,pick(rngColor,[0x64748b,0x94a3b8,0x475569]));
}else if(pr==="eggs"){
for(let k=-1;k<=1;k++){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.018,k*.26*td,.62*tw,.022,.20*td,0x9ca3af);
for(let e=-1;e<=1;e++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+e*.045,ty+.034,k*.26*td,.026,.024,.026,0xfde68a);
}
}else if(pr==="local_sweets"){
const cols=[0x4ade80,0xfde047,0xfb7185,0xfef3c7,0xc084fc];
for(let k=-2;k<=2;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.018,k*.16*td,.58*tw,.022,.11*td,pick(rngColor,cols));
}else if(pr==="popcorn"){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.065,0,.48*tw,.11,.46*td,0xfef08a);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.125,0,.52*tw,.018,.50*td,0xdc2626);
}else if(pr==="roti"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.020,-.12*td,.13,.024,.13,0x27272a);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.034,-.12*td,.085,.008,.085,0xfde047);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.025,.16*td,.09,.036,.12,0xfef9c3);
}else if(pr==="herbal_drink"){
const cols=[0xb91c1c,0xd97706,0x15803d,0x7c3aed,0xeab308];
for(let k=-2;k<=2;k++)pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.042,k*.15*td,.044,.068,.044,pick(rngColor,cols));
}else if(pr==="coconut"){
for(let k=-2;k<=2;k++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+(k%2)*.03,ty+.032,k*.15*td,.062,.058,.062,pick(rngColor,[0x16a34a,0x4d7c0f,0xfef3c7]));
}else if(pr==="ice_cream"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.055,0,.14,.095,.14,0x94a3b8);
pushLocal(unitCone,ox,oy,oz,cs,sn,yaw,tx,ty+.11,.15*td,.042,.055,.042,0xfef3c7);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.14,.15*td,.038,.032,.038,0xf472b6);
}else if(pr==="clothes"){
for(let k=-2;k<=2;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.024,k*.16*td,.56*tw,.034,.12*td,pick(rngColor,CLOTH_COLORS));
}else if(pr==="shoes"){
for(let k=-2;k<=2;k++)for(const s2 of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx+s2*.055,ty+.018,k*.15*td,.062,.024,.032,pick(rngColor,[0x18181b,0xf4f4f5,0xdc2626,0x2563eb,0x92400e]));
}else if(pr==="woven_bamboo"){
for(let k=-1;k<=1;k++)pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.040,k*.26*td,.11,.068,.11,pick(rngColor,[0xd9a05b,0xc28742,0xe6be8a]));
}else if(pr==="flowers"){
const cols=[0xfacc15,0xf97316,0xf472b6,0xfef9c3,0xef4444];
for(let k=-2;k<=2;k++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.034,k*.15*td,.06,.048,.06,pick(rngColor,cols));
}else if(pr==="plants"){
for(let k=-1;k<=1;k++){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.028,k*.26*td,.068,.048,.068,0xb45309);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.072,k*.26*td,.088,.072,.088,pick(rngColor,[0x15803d,0x22c55e,0x4d7c0f]));
}
}else if(pr==="balloons_toys"){
const cols=[0xef4444,0x3b82f6,0xfacc15,0xec4899,0x22c55e];
for(let k=-1;k<=1;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.026,k*.24*td,.075,.042,.075,pick(rngColor,cols));
for(let k=0;k<4;k++){
const bx=tx+(k%2-.5)*.08,bz=(k-1.5)*.08;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,bx,ty+.14,bz,.006,.22,.006,0x334155,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,bx,ty+.27+(k%2)*.04,bz,.062,.072,.062,pick(rngColor,cols));
}
}else{
for(let k=-1;k<=1;k++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.028,k*.26*td,.52*tw,.042,.18*td,pick(rngColor,[0x60a5fa,0xfbbf24,0x9ca3af,0x34d399]));
}
};
/* สร้างโครงสร้างร้านค้า 6 แบบ พร้อมโคมไฟ/หลอดไฟที่ยึดติดกับโครงสร้างจริง */
for(const st of finalStalls){
const ox=st.x,oy=st.y,oz=st.z,yaw=st.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
const faceDir=-st.side;
const W=st.row==="center"?.41:.44,D=st.row==="center"?.42:.43;
const hw=.5*W,hd=.5*D;
let vendorSeated=!1,vendorLocalX=-faceDir*.14,vendorLocalZ=(rngBehav()-.5)*.08;
if(st.struct==="tent"){
/* คืนสัดส่วนและรูปทรงเต็นท์ผ้าใบรุ่นแรก (ขาบาง 4 มุม คานบน 4 ด้าน หลังคาปิรามิดหลากสี + ชายผ้าใบ โต๊ะขาโปร่ง 4 ขา) */
const H=.42+.04*rngColor(),roofH=.22+.05*rngColor(),flap=.055;
const palette=rngColor()<.52?pick(rngColor,DUAL_TENTS):(()=>{const c=pick(rngColor,SOLID_TENTS);return[c,c,c,c]})();
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,sx*(hw-.02),.5*H,sz*(hd-.02),.022,H,.022,0x333a42);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,H,hd-.02,W-.02,.018,.018,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,H,.02-hd,W-.02,.018,.018,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,hw-.02,H,0,.018,.018,D-.02,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,.02-hw,H,0,.018,.018,D-.02,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,H,0,W-.04,.014,.014,0x334155);
const apex=xform(ox,oy,oz,cs,sn,0,H+roofH,0);
const crn=[xform(ox,oy,oz,cs,sn,-hw,H,-hd),xform(ox,oy,oz,cs,sn,hw,H,-hd),xform(ox,oy,oz,cs,sn,hw,H,hd),xform(ox,oy,oz,cs,sn,-hw,H,hd)];
for(let k=0;k<4;k++){
const a=crn[k],b=crn[(k+1)%4],col=palette[k];
tri(apex[0],apex[1],apex[2],b[0],b[1],b[2],a[0],a[1],a[2],col);
tri(apex[0],apex[1],apex[2],a[0],a[1],a[2],b[0],b[1],b[2],col);
tri(apex[0],apex[1],apex[2],b[0],b[1],b[2],a[0],a[1],a[2],col,coarsePos,coarseCol);
const ax=k===0?-hw:k===1||k===2?hw:-hw,az=k===0||k===1?-hd:hd;
const bx=k===0||k===1?hw:-hw,bz=k===0?-hd:k===1||k===2?hd:-hd;
quad(ox,oy,oz,cs,sn,[ax,H,az],[bx,H,bz],[bx,H-flap,bz],[ax,H-flap,az],col);
quad(ox,oy,oz,cs,sn,[bx,H,bz],[ax,H,az],[ax,H-flap,az],[bx,H-flap,bz],col);
}
const tx=faceDir*(.22*hw),tw=.42*W,td=.76*D,ty=.17;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty,0,tw,.025,td,pick(rngColor,WOOD_COLORS));
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx+sx*.42*tw,.5*ty,sz*.42*td,.016,ty,.016,0x64748b);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,tx,ty+.013,tw,td);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,H-.03,0,.007,.06,.007,0x111827,0,0,cablePos,cableCol);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,0,H-.062,0,.022,.018,.022,0x1f2937,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,0,H-.084,0,.038,.042,.038,WARM_BULB,0,0,bulbPos,bulbCol);
glowLocalPts.push({x:ox,y:oy+.025,z:oz,r:1.12*Math.max(W,D)});
}else if(st.struct==="umbrella"){
/* ร่มแม่ค้าตลาดแบบดั้งเดิม 8 กลีบ เส้นผ่านศูนย์กลาง 1.28 เท่าความยาวโต๊ะ เสาตรงอยู่หลังโต๊ะไม่ทะลุแผ่นโต๊ะหรือตัวแม่ค้า */
const ty=.16,tw=.22,td=.34,tx=faceDir*.04;
const poleX=tx-faceDir*(.5*tw+.028),poleZ=0;
const H=.45,rad=.215;
const patRoll=rngColor();
const UMB_PATTERNS=[
[0xd6363a,0xd6363a,0xd6363a,0xd6363a,0xd6363a,0xd6363a,0xd6363a,0xd6363a],
[0x2d8a4e,0x2d8a4e,0x2d8a4e,0x2d8a4e,0x2d8a4e,0x2d8a4e,0x2d8a4e,0x2d8a4e],
[0x235998,0x235998,0x235998,0x235998,0x235998,0x235998,0x235998,0x235998],
[0xd6363a,0x235998,0xd6363a,0x235998,0xd6363a,0x235998,0xd6363a,0x235998],
[0x2d8a4e,0xe8ece2,0x2d8a4e,0xe8ece2,0x2d8a4e,0xe8ece2,0x2d8a4e,0xe8ece2],
[0xd6363a,0xeab518,0xd6363a,0xeab518,0xd6363a,0xeab518,0xd6363a,0xeab518],
[0xd6363a,0xeab518,0x2d8a4e,0x235998,0xea6424,0xd93b78,0x388e6e,0xe8ece2]
];
const upat=UMB_PATTERNS[Math.floor(patRoll*UMB_PATTERNS.length)%UMB_PATTERNS.length];
const pWorld=xform(ox,oy,oz,cs,sn,poleX,0,poleZ);
const pBaseDy=groundY(pWorld[0],pWorld[2])-oy;
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,poleX,pBaseDy+.016,poleZ,.068,.032,.068,0x334155);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,poleX,pBaseDy+.5*(H+.10-pBaseDy),poleZ,.020,H+.10-pBaseDy,.020,0x475359);
const apex=xform(ox,oy,oz,cs,sn,poleX,H+.10,poleZ);
for(let k=0;k<8;k++){
const a0=k*Math.PI/4,a1=(k+1)*Math.PI/4;
const p0=xform(ox,oy,oz,cs,sn,poleX+Math.cos(a0)*rad,H,poleZ+Math.sin(a0)*rad);
const p1=xform(ox,oy,oz,cs,sn,poleX+Math.cos(a1)*rad,H,poleZ+Math.sin(a1)*rad);
const col=upat[k];
tri(apex[0],apex[1],apex[2],p1[0],p1[1],p1[2],p0[0],p0[1],p0[2],col);
tri(apex[0],apex[1],apex[2],p0[0],p0[1],p0[2],p1[0],p1[1],p1[2],col);
tri(apex[0],apex[1],apex[2],p1[0],p1[1],p1[2],p0[0],p0[1],p0[2],col,coarsePos,coarseCol);
}
/* โต๊ะขาโปร่ง 4 ขา + สินค้า + พ่อค้าแม่ค้ายืนข้างเสาไม่ทับกัน */
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty,0,tw,.022,td,pick(rngColor,WOOD_COLORS));
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx+sx*.42*tw,.5*ty,sz*.42*td,.015,ty,.015,0x64748b);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,tx,ty+.011,tw,td);
vendorLocalX=poleX-faceDir*.07;vendorLocalZ=(rngBehav()<.5?1:-1)*.085;
/* สายไฟห้อยจากโครงซี่ร่มด้านในเหนือโต๊ะ (เยื้องจากเสา ไม่ลอยกลางอากาศ) */
const ribX=poleX+faceDir*.11,ribY=H+.042;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,.5*(poleX+ribX),H+.055,0,Math.abs(ribX-poleX),.010,.010,0x334155,0,0,cablePos,cableCol);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,ribX,ribY-.032,0,.006,.064,.006,0x111827,0,0,cablePos,cableCol);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,ribX,ribY-.068,0,.018,.014,.018,0x1f2937,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,ribX,ribY-.088,0,.034,.038,.034,WARM_BULB,0,0,bulbPos,bulbCol);
glowLocalPts.push({x:ox+cs*tx,y:oy+.025,z:oz-sn*tx,r:1.05*Math.max(W,D)});
}else if(st.struct==="table"){
const ty=.165,tw=.26,td=.38;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,ty,0,tw,.022,td,pick(rngColor,WOOD_COLORS));
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,ty,0,tw,.022,td,pick(rngColor,WOOD_COLORS),0,0,coarsePos,coarseCol);
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,sx*.42*tw,.5*ty,sz*.42*td,.015,ty,.015,0x64748b);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,0,ty+.011,tw,td);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.024,.36*td,.026,.014,.026,0x334155);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.048,.36*td,.028,.034,.028,LANTERN_GLOW,0,0,bulbPos,bulbCol);
pushLocal(unitCone,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.072,.36*td,.038,.016,.038,0x334155);
glowLocalPts.push({x:ox,y:oy+.025,z:oz,r:.82*Math.max(W,D)});
}else if(st.struct==="tarp"){
const tarpCol=pick(rngColor,[0x2563eb,0x1d4ed8,0xea580c,0x16a34a,0xd97706]);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.008,0,.32,.012,.38,tarpCol);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.008,0,.32,.012,.38,tarpCol,0,0,coarsePos,coarseCol);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,faceDir*.06,.014,.28,.34);
vendorSeated=!0;vendorLocalX=-faceDir*.15;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,vendorLocalX,.068,0,.095,.018,.095,0x92400e);
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,vendorLocalX+sx*.034,.034,sz*.034,.014,.068,.014,0x78350f);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.14,.020,.16,.024,.014,.024,0x334155);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.14,.042,.16,.026,.032,.026,LANTERN_GLOW,0,0,bulbPos,bulbCol);
glowLocalPts.push({x:ox,y:oy+.025,z:oz,r:.78*Math.max(W,D)});
}else if(st.struct==="cart"){
const bodyCol=pick(rngColor,[0xdc2626,0x2563eb,0xf59e0b,0x16a34a,0xe8ecfa]);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.15,0,.22,.12,.36,bodyCol);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.15,0,.22,.12,.36,bodyCol,0,0,coarsePos,coarseCol);
for(const sz of[-.11,.11])pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,0,.055,sz,.11,.028,.11,0x18181b,0,.5*Math.PI);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.21,.22,.18,.016,.016,0x475569);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.38,0,.26,.016,.38,pick(rngColor,SOLID_TENTS));
for(const sx of[-.10,.10])for(const sz of[-.16,.16])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,sx,.29,sz,.014,.18,.014,0x475569);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,0,.21,.20,.32);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.08,.365,0,.008,.03,.008,0x111827,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,faceDir*.08,.338,0,.032,.034,.032,WARM_BULB,0,0,bulbPos,bulbCol);
glowLocalPts.push({x:ox,y:oy+.025,z:oz,r:.86*Math.max(W,D)});
}else{
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.34,0,.018,.018,.38,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.34,0,.018,.018,.38,0x475359,0,0,coarsePos,coarseCol);
for(const sz of[-.18,.18]){
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.17,sz,.018,.34,.018,0x475359);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.012,sz,.20,.016,.022,0x475359);
}
for(let k=-2;k<=2;k++){
const c=pick(rngColor,CLOTH_COLORS);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.24,k*.065,.095,.14,.048,c);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.24,k*.065,.095,.14,.048,c,0,0,coarsePos,coarseCol);
}
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.36,0,.04,.010,.010,0x1f2937,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,faceDir*.065,.345,0,.028,.030,.028,WARM_BULB,0,0,bulbPos,bulbCol);
glowLocalPts.push({x:ox,y:oy+.025,z:oz,r:.80*Math.max(W,D)});
}
const vp=xform(ox,oy,oz,cs,sn,vendorLocalX,0,vendorLocalZ);
vendorSpots.push({x:vp[0],y:oy,z:vp[2],yaw:yaw+(faceDir>0?.5*Math.PI:-.5*Math.PI),isBBQ:st.product==="grilled",seated:vendorSeated,stall:st});
const sp=xform(ox,oy,oz,cs,sn,faceDir*(hw+.17),0,0);
shopSpots.push({x:sp[0],z:sp[2],faceYaw:yaw+(faceDir>0?-.5*Math.PI:.5*Math.PI)});
}
/* ลบโคมไฟถนนสาธารณะที่ระบบตลาดสร้างขึ้นออกทั้งหมด คงไว้เฉพาะไฟร้านค้าและไฟ 4 มุมบ้านลม */
/* 4. สร้างบ้านลมเป่าลมขนาด 1.9 เท่าแบบ Inflated Rounded Geometry มีเฉพาะธีมอวกาศและปราสาทสายรุ้ง (สไลเดอร์ซ้าย 85% + ปีนขวา 15%) */
let bpData=null;
if(ballPit){
const bx=ballPit.x,by=ballPit.y,bz=ballPit.z,yaw=ballPit.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
const sc=ballPit.scale,S=ballPit.size,hS=.5*S,cr=ballPit.radius;
const floorT=.05*sc,wallH=.18*sc,wallT=.075*sc,towerH=.42*sc;
const bpFace=1,rightSign=1;
const isSpace=ballPit.theme==="space_adventure";
const pal=isSpace?{floor:0x1e3a8a,w0:0x2563eb,w1:0x06b6d4,w2:0x7c3aed,w3:0x38bdf8,tower:0x4f46e5,cap:0xfacc15,slide:0x22d3ee,climb:0xf59e0b,deck:0x312e81,seam:0x93c5fd}:{floor:0x38bdf8,w0:0xef4444,w1:0xfacc15,w2:0x3b82f6,w3:0x22c55e,tower:0xec4899,cap:0xfacc15,slide:0xfacc15,climb:0xef4444,deck:0x2563eb,seam:0xfef08a};
/* ฐานเป่าลมหนานุ่ม + ขอบโค้ง (ไม่เป็นกล่องเหลี่ยมคม) */
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,0,.5*floorT,0,S-1.4*cr,floorT,S-1.4*cr,pal.floor,0,0,bpWallPos,bpWallCol);
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,0,.5*wallH,0,S,wallH,S,pal.w0,0,0,coarsePos,coarseCol);
/* ท่อผนังเป่าลมโค้งพอง 2 ชั้นพร้อมแถบรอยตะเข็บ */
for(const layer of[0,1]){
const ly=floorT*.55+layer*(wallH*.46),rTube=wallT*(layer===0?.62:.54);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,0,ly,-(hS-.5*wallT),rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w0,0,.5*Math.PI,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,0,ly,hS-.5*wallT,rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w1,0,.5*Math.PI,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,-(hS-.5*wallT),ly,0,rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w2,.5*Math.PI,0,bpWallPos,bpWallCol);
for(const sz of[-.27*sc,.27*sc])pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,hS-.5*wallT,ly,sz,rTube*2,.22*sc,rTube*2,layer?pal.seam:pal.w3,.5*Math.PI,0,bpWallPos,bpWallCol);
}
/* เสาทรงกลมเป่าลม 4 มุมพร้อมยอดโค้ง */
for(const sx of[-1,1])for(const sz of[-1,1]){
const cx=sx*(hS-cr),cz=sz*(hS-cr);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,cx,.5*towerH,cz,2.05*cr,towerH,2.05*cr,pal.tower,0,0,bpWallPos,bpWallCol);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,cx,towerH+.02*sc,cz,1.95*cr,1.35*cr,1.95*cr,pal.cap,0,0,bpWallPos,bpWallCol);
}
/* ของตกแต่งประจำธีม (รูปทรงเรขาคณิตสามัญ ไม่มีตัวละครลิขสิทธิ์หรือโลโก้) */
if(isSpace){
/* ธีมอวกาศ: จรวดสามัญบนเสาหลัง + ดาวเคราะห์วงแหวน + ดาวดวงเล็ก */
const rx0=-(hS-cr),rz0=-(hS-cr);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,rx0,towerH+.12*sc,rz0,.09*sc,.18*sc,.09*sc,0xe2e8f0,0,0,bpWallPos,bpWallCol);
pushLocal(unitCone,bx,by,bz,cs,sn,yaw,rx0,towerH+.25*sc,rz0,.095*sc,.10*sc,.095*sc,0xef4444,0,0,bpWallPos,bpWallCol);
const px0=-(hS-cr),pz0=(hS-cr);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,px0,towerH+.14*sc,pz0,.13*sc,.13*sc,.13*sc,0x38bdf8,0,0,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,px0,towerH+.14*sc,pz0,.24*sc,.016*sc,.24*sc,0xfacc15,.22,.18,bpWallPos,bpWallCol);
for(const sz of[-.22*sc,0,.22*sc])pushLocal(unitIco,bx,by,bz,cs,sn,yaw,-(hS-.5*wallT),wallH+.08*sc,sz,.048*sc,.048*sc,.048*sc,0xfef08a,0,0,bpWallPos,bpWallCol);
}else{
/* ธีมปราสาทสายรุ้ง: ยอดหอคอยทรงกรวย + ซุ้มโค้งสายรุ้ง 5 สีเหนือทางเข้า */
for(const sx of[-1,1])for(const sz of[-1,1]){
pushLocal(unitCone,bx,by,bz,cs,sn,yaw,sx*(hS-cr),towerH+.14*sc,sz*(hS-cr),1.55*cr,.20*sc,1.55*cr,sz<0?0xef4444:0x3b82f6,0,0,bpWallPos,bpWallCol);
}
const rbCols=[0xef4444,0xf97316,0xfacc15,0x22c55e,0x3b82f6];
for(let k=0;k<5;k++){
const ang=-.62+k*.31;
const az=Math.sin(ang)*(.24*sc),ay=wallH+.14*sc+Math.cos(ang)*(.14*sc);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,hS-.5*wallT,ay,az,.085*sc,.09*sc,.105*sc,rbCols[k],0,0,bpWallPos,bpWallCol);
}
}
/* สไลเดอร์กว้าง 85% ด้านซ้าย + ทางปีน 15% ด้านขวา (มองจากทางเข้า) พร้อมขอบข้างโค้งเป่าลม */
const slideW=.64*sc,slide85=.85*slideW,climb15=.15*slideW;
const deckH=.34*sc,backX=-(hS-.16*sc),frontX=.08*sc;
const slideZCenter=-rightSign*.5*climb15,climbZCenter=rightSign*.5*slide85;
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,backX,.5*deckH,0,.20*sc,deckH,slideW,pal.deck,0,0,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,backX,deckH,0,.07*sc,slideW,.07*sc,pal.seam,.5*Math.PI,0,bpWallPos,bpWallCol);
const slopeDx=frontX-backX,slopeDy=deckH-floorT,slopeLen=Math.hypot(slopeDx,slopeDy);
const slopeAng=Math.atan2(slopeDy,Math.abs(slopeDx));
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,.5*(backX+frontX),.5*(deckH+floorT),slideZCenter,slopeLen,.045*sc,slide85,pal.slide,0,-slopeAng,bpWallPos,bpWallCol);
for(const bs of[-1,1])pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,.5*(backX+frontX),.5*(deckH+floorT)+.03*sc,slideZCenter+bs*(.5*slide85),.032*sc,slopeLen,.032*sc,pal.seam,0,.5*Math.PI-slopeAng,bpWallPos,bpWallCol);
const climbSteps=[];
for(let k=0;k<4;k++){
const f=(k+.5)/4;
const sx=frontX+(backX-frontX)*f,sy=floorT+(deckH-floorT)*f;
climbSteps.push({x:sx,y:sy,z:climbZCenter});
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,sx,sy-.014*sc,climbZCenter,.055*sc,.026*sc,climb15,pal.climb,0,0,bpWallPos,bpWallCol);
}
const ballCols=isSpace?[0x38bdf8,0x818cf8,0xfacc15,0x22d3ee,0xc084fc,0xf472b6]:[0xef4444,0x3b82f6,0xfacc15,0x22c55e,0xf97316,0xec4899];
for(let k=0;k<32;k++){
const lx=.06*sc+(.34*sc)*rngColor()+(rngColor()-.5)*(.10*sc);
const lz=(rngColor()-.5)*(S-.26*sc);
const col=pick(rngColor,ballCols);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,lx,floorT+.022+.02*rngColor(),lz,.065,.065,.065,col,0,0,bpBallNearP,bpBallNearC);
if(k<14)pushLocal(unitIco,bx,by,bz,cs,sn,yaw,lx,floorT+.028,lz,.082,.082,.082,col,0,0,bpBallMidP,bpBallMidC);
}
/* ไฟเสาเล็ก 4 มุมบ้านลม (ปรับพิกัดตามมุมขนาดใหม่ แต่คงขนาดหลอดเล็ก ไม่ใช่ไฟถนน) */
for(const sx of[-1,1])for(const sz of[-1,1]){
const px=sx*(hS+.025),pz=sz*(hS+.025);
const poleH=.44*sc;
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,px,.5*poleH,pz,.020,poleH,.020,0x334155);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,px,poleH+.018,pz,.038,.040,.038,WARM_BULB,0,0,bulbPos,bulbCol);
}
glowLocalPts.push({x:bx,y:by+.025,z:bz,r:1.15*S});
bpData={bx,by,bz,yaw,cs,sn,bpFace,rightSign,hS,S,sc,floorT,wallH,deckH,backX,frontX,slideW,slide85,climb15,slideZCenter,climbZCenter,slopeAng,climbSteps,theme:ballPit.theme};
}
unitBox.dispose();unitCyl.dispose();unitCone.dispose();unitIco.dispose();
const ownedGeos=[],ownedMats=[],ownedHoverables=[],ownedMeshes=new Set;
const makeBatch=(posArr,colArr,mat,renderOrder,name)=>{
if(!posArr.length)return null;
const g=new THREE.BufferGeometry;
g.setAttribute("position",new THREE.Float32BufferAttribute(posArr,3));
g.setAttribute("color",new THREE.Float32BufferAttribute(colArr,3));
g.computeVertexNormals();
ownedGeos.push(g);
const m=new THREE.Mesh(g,mat);
m.renderOrder=renderOrder;
if(name)m.name=name;
ownedMeshes.add(m);
root.add(m);
return m;
};
const matMain=new THREE.MeshLambertMaterial({vertexColors:!0,flatShading:!0,emissive:"#ffcf86",emissiveIntensity:0,transparent:!0,opacity:0});
const matBulb=new THREE.MeshBasicMaterial({vertexColors:!0,transparent:!0,opacity:0,depthWrite:!1});
ownedMats.push(matMain,matBulb);
const reviewMeta={name:dtx("ถนนคนเดินเชียงแสน"),nameEn:"Chiang Saen Walking Street",typeKey:"typeMonument",reviewEnabled:!0,geoId:p.item?.id||"20.273900-100.088150-ws01",placeId:"ChIJcSISRHZF1jAR-QtAiy_ExiE",lat:20.2762,lng:100.08814,mapsUrl:"https://maps.app.goo.gl/r4YL19figJn1qf5x6"};
const mainMesh=makeBatch(solidPos,solidCol,matMain,6,"market-main");
if(mainMesh){
mainMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(mainMesh);ownedHoverables.push(mainMesh);}
}
const cableMesh=makeBatch(cablePos,cableCol,matMain,6,"market-cables");
const coarseMesh=makeBatch(coarsePos,coarseCol,matMain,6,"market-coarse");
if(coarseMesh){
coarseMesh.visible=!1;
coarseMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(coarseMesh);ownedHoverables.push(coarseMesh);}
}
const bulbMesh=makeBatch(bulbPos,bulbCol,matBulb,8,"market-bulbs");
/* การยุบเด้งของพื้นและผนังบ้านลมบน GPU (7-10% ของความหนาพื้นเป่าลมตามจำนวนเด็กที่เล่นอยู่ภายในจริง 0-8 ฅน ฐานยึดติดพื้น) */
const bpKidVecs=Array.from({length:8},()=>new THREE.Vector4(0,0,0,0));
const bounceUniforms={
uTime:{value:0},
uFloorBase:{value:ballPit?ballPit.y:0},
uFloorThick:{value:bpData?bpData.floorT:.095},
uCap:{value:0},
uWallFlex:{value:.015},
uKids:{value:bpKidVecs}
};
let bpWallMesh=null,bpBallNearMesh=null,bpBallMidMesh=null;
if(bpWallPos.length){
const matBp=new THREE.MeshLambertMaterial({vertexColors:!0,flatShading:!0,emissive:"#ffcf86",emissiveIntensity:0,transparent:!0,opacity:0});
matBp.onBeforeCompile=sh=>{
sh.uniforms.uTime=bounceUniforms.uTime;
sh.uniforms.uFloorBase=bounceUniforms.uFloorBase;
sh.uniforms.uFloorThick=bounceUniforms.uFloorThick;
sh.uniforms.uCap=bounceUniforms.uCap;
sh.uniforms.uWallFlex=bounceUniforms.uWallFlex;
sh.uniforms.uKids=bounceUniforms.uKids;
const header="uniform float uTime;uniform float uFloorBase;uniform float uFloorThick;uniform float uCap;uniform float uWallFlex;uniform vec4 uKids[8];\n";
const body=`#include <begin_vertex>
float relY=position.y-uFloorBase;
float anchorMask=smoothstep(0.008,0.025,relY);
float floorMask=anchorMask*(1.0-smoothstep(uFloorThick*1.05,uFloorThick*1.65,relY));
float wallMask=smoothstep(uFloorThick*1.1,uFloorThick*2.6,relY);
float impSum=0.0;
for(int i=0;i<8;i++){
if(uKids[i].w>0.5){
vec2 dd=position.xz-uKids[i].xy;
float d2=dot(dd,dd);
impSum+=uKids[i].z*exp(-d2*14.0);
}
}
float clampedImp=min(impSum,uCap);
transformed.y-=clampedImp*uFloorThick*floorMask;
transformed.y+=sin(uTime*3.2+position.x*4.0+position.z*4.0)*uFloorThick*uWallFlex*clampedImp*wallMask;`;
sh.vertexShader=header+sh.vertexShader.replace("#include <begin_vertex>",body);
};
ownedMats.push(matBp);
bpWallMesh=makeBatch(bpWallPos,bpWallCol,matBp,6,"market-ballpit");
bpBallNearMesh=makeBatch(bpBallNearP,bpBallNearC,matMain,6,"market-balls-near");
bpBallMidMesh=makeBatch(bpBallMidP,bpBallMidC,matMain,6,"market-balls-mid");
if(bpBallMidMesh)bpBallMidMesh.visible=!1;
}
/* แสงอุ่นตกกระทบพื้น 2 ระดับ (Near/Mid รายร้าน และ Far รวมกลุ่มตามขอบเขตผังตลาดจริง ไม่ซ้อนทับ) */
const glowPlane=new THREE.PlaneGeometry(1,1);glowPlane.rotateX(-.5*Math.PI);ownedGeos.push(glowPlane);
const glowUniforms={uFade:{value:0}};
const matGlow=new THREE.ShaderMaterial({uniforms:glowUniforms,transparent:!0,depthWrite:!1,blending:THREE.AdditiveBlending,vertexShader:"varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}",fragmentShader:"uniform float uFade;varying vec2 vUv;void main(){float d=length(vUv-0.5)*2.0;float a=smoothstep(1.0,0.0,d);a=a*a*0.34*uFade;gl_FragColor=vec4(1.0,0.78,0.42,a);}"});
ownedMats.push(matGlow);
const glowLocalMesh=new THREE.InstancedMesh(glowPlane,matGlow,Math.max(1,glowLocalPts.length));
const dummy=new THREE.Object3D;
for(let i=0;i<glowLocalPts.length;i++){
const g=glowLocalPts[i];
dummy.position.set(g.x,g.y,g.z);dummy.rotation.set(0,0,0);dummy.scale.set(g.r,1,g.r);dummy.updateMatrix();
glowLocalMesh.setMatrixAt(i,dummy.matrix);
}
glowLocalMesh.name="market-glow-local";glowLocalMesh.instanceMatrix.needsUpdate=!0;glowLocalMesh.renderOrder=5;ownedMeshes.add(glowLocalMesh);root.add(glowLocalMesh);
const minU=finalStalls.length?Math.min(...finalStalls.map(s=>s.u)):.02;
const maxU=finalStalls.length?Math.max(...finalStalls.map(s=>s.u)):.98;
const farChunks=4,spanU=Math.max(.2,maxU-minU);
const glowFarMesh=new THREE.InstancedMesh(glowPlane,matGlow,farChunks);
for(let i=0;i<farChunks;i++){
const u=minU+spanU*(i+.5)/farChunks,pt=sampleAt(u,new THREE.Vector3),tg=tangentAt(u,new THREE.Vector3);
dummy.position.set(pt.x,groundY(pt.x,pt.z)+.03,pt.z);
dummy.rotation.set(0,Math.atan2(tg.x,tg.z),0);
dummy.scale.set(2.1*rwScale,1,(spanU*totalLen)/farChunks+.75);
dummy.updateMatrix();
glowFarMesh.setMatrixAt(i,dummy.matrix);
}
glowFarMesh.name="market-glow-far";glowFarMesh.instanceMatrix.needsUpdate=!0;glowFarMesh.renderOrder=5;glowFarMesh.visible=!1;ownedMeshes.add(glowFarMesh);root.add(glowFarMesh);
/* ควันปิ้งย่างบน GPU เฉพาะเมื่อมีร้านปิ้งย่างจริงในผัง */
let smokeMesh=null;
const smokeUniforms={uTime:{value:0},uFade:{value:0}};
if(grillPts.length>0){
const sCount=Math.min(28,2*grillPts.length);
const sGeo=new THREE.InstancedBufferGeometry,oct=new THREE.OctahedronGeometry(.042,0);
sGeo.index=oct.index;sGeo.attributes.position=oct.attributes.position;
const sOff=new Float32Array(3*sCount),sPh=new Float32Array(sCount);
for(let i=0;i<sCount;i++){
const g=grillPts[i%grillPts.length];
sOff[3*i]=g.x;sOff[3*i+1]=g.y;sOff[3*i+2]=g.z;sPh[i]=rngBehav();
}
sGeo.setAttribute("aOff",new THREE.InstancedBufferAttribute(sOff,3));
sGeo.setAttribute("aPh",new THREE.InstancedBufferAttribute(sPh,1));
ownedGeos.push(sGeo);
const matSmoke=new THREE.ShaderMaterial({uniforms:smokeUniforms,transparent:!0,depthWrite:!1,vertexShader:"attribute vec3 aOff;attribute float aPh;uniform float uTime;varying float vL;void main(){float l=fract(uTime*0.18+aPh);vL=l;vec3 p=position*(0.55+l*1.45);p.x+=sin(uTime*1.1+aPh*6.28)*0.04*l;p.y+=l*0.40;gl_Position=projectionMatrix*modelViewMatrix*vec4(aOff+p,1.0);}",fragmentShader:"uniform float uFade;varying float vL;void main(){float a=sin(vL*3.14159)*0.22*uFade;gl_FragColor=vec4(0.95,0.92,0.88,a);}"});
ownedMats.push(matSmoke);
smokeMesh=new THREE.Mesh(sGeo,matSmoke);smokeMesh.name="market-smoke";smokeMesh.frustumCulled=!1;smokeMesh.renderOrder=9;ownedMeshes.add(smokeMesh);root.add(smokeMesh);
}
/* 5. คำนวณช่องทางเดินปลอดภัยและจุดกิจกรรมล่วงหน้า 1 ครั้งต่อผังจากสิ่งกีดขวางภาคพื้นจริง */
const ptClear=(x,z,pad=.075,includeEntry=!0)=>{
for(let i=0;i<occupied.length;i++){
const o=occupied[i];
if(!includeEntry&&o.tag==="bp_entry")continue;
const dx=x-o.x,dz=z-o.z;
const lx=Math.abs(dx*o.rx+dz*o.rz),lz=Math.abs(dx*o.tx+dz*o.tz);
const hw=o.physHw??o.hw,hl=o.physHl??o.hl;
if(lx<hw+pad&&lz<hl+pad)return!1;
}
return!0;
};
/* ขอบเขตทางเดินผู้ฅนที่ปลอดสิ่งกีดขวาง (ไม่เดินทะลุบ้านลมขยาย 1.9 เท่า และตรวจ Swept Segment ตลอดช่วงด้วยรัศมีตัวฅน) */
const walkMinU=ballPit&&ballPit.end==="head"?Math.min(.45,ballPit.u+(BP_OUTER+.52)/totalLen):0;
const walkMaxU=ballPit&&ballPit.end==="tail"?Math.max(.55,ballPit.u-(BP_OUTER+.52)/totalLen):1;
const LANE_N=48;
const safeLeftLat=new Float32Array(LANE_N+1);
const safeRightLat=new Float32Array(LANE_N+1);
const latOptionsL=[-.32,-.28,-.36,-.22,-.40,-.16,-.44,0,.22,.30,.36];
const latOptionsR=[.32,.28,.36,.22,.40,.16,.44,0,-.22,-.30,-.36];
const clearanceAt=(wx,wz)=>{
let m=99;
for(let j=0;j<occupied.length;j++){
const o=occupied[j];
const dx=wx-o.x,dz=wz-o.z;
const d=Math.max(Math.abs(dx*o.rx+dz*o.rz)-(o.physHw??o.hw),Math.abs(dx*o.tx+dz*o.tz)-(o.physHl??o.hl));
if(d<m)m=d;
}
return m;
};
const segMinClearance=(u0,lat0,u1,lat1)=>{
let m=99;
for(let s=0;s<=4;s++){
const f=s/4,u=u0+(u1-u0)*f,l=lat0+(lat1-lat0)*f;
const pt=sampleAt(u,tmpA),tg=tangentAt(u,tmpB),rx=tg.z,rz=-tg.x;
const c=clearanceAt(pt.x+rx*l,pt.z+rz*l);
if(c<m)m=c;
}
return m;
};
const buildSafeLane=(arr,defLat,opts)=>{
let minClr=99;
for(let i=0;i<=LANE_N;i++){
const u=walkMinU+(walkMaxU-walkMinU)*(i/LANE_N);
const prevU=i>0?walkMinU+(walkMaxU-walkMinU)*((i-1)/LANE_N):u;
const prevL=i>0?arr[i-1]:defLat;
let chosen=null,bestC=-99;
const tryList=[defLat,...opts];
for(let k=0;k<tryList.length;k++){
const l=tryList[k];
const c=i===0?clearanceAt(sampleAt(u,tmpA).x+tangentAt(u,tmpB).z*l,sampleAt(u,tmpA).z-tangentAt(u,tmpB).x*l):segMinClearance(prevU,prevL,u,l);
if(c>=.075){chosen=l;bestC=c;break;}
if(c>bestC){bestC=c;chosen=l;}
}
/* ไม่ยอมรับค่าตกหล่นที่ติดลบ หากช่องนี้ไม่ผ่านจะคงระยะที่ปลอดภัยกว่าจากจุดก่อนหน้า */
arr[i]=bestC>=0?chosen:(i>0?prevL:0);
if(i>0){
const sc=segMinClearance(prevU,arr[i-1],u,arr[i]);
if(sc<minClr)minClr=sc;
}
}
return minClr;
};
const minPedClearance=Math.min(buildSafeLane(safeLeftLat,-.32*rwScale,latOptionsL),buildSafeLane(safeRightLat,.32*rwScale,latOptionsR));
const sampleSafeLat=(u,aisle)=>{
const arr=aisle<0?safeLeftLat:safeRightLat;
const norm=(u-walkMinU)/Math.max(1e-4,walkMaxU-walkMinU);
const f=Math.max(0,Math.min(1,norm))*LANE_N,i0=Math.min(LANE_N-1,f|0),fr=f-i0;
return arr[i0]+(arr[i0+1]-arr[i0])*fr;
};
/* กระจายจุดกิจกรรม (คู่คุย/ยืนกิน) ทั่วความยาวตลาด หลบร้านค้า บ้านบอล และปากทางเข้า */
const activityAnchors=[];
for(let k=0;k<22;k++){
const u=.08+.84*(k/21);
const pt=sampleAt(u,tmpA),tg=tangentAt(u,tmpB),rx=tg.z,rz=-tg.x,yaw=Math.atan2(tg.x,tg.z);
for(const lat of[0,-.32*rwScale,.32*rwScale]){
const ax=pt.x+rx*lat,az=pt.z+rz*lat;
if(ptClear(ax,az,.11,!0)){
activityAnchors.push({u,x:ax,y:groundY(ax,az),z:az,yaw,isCenter:lat===0});
break;
}
}
}
const shuffledAnchors=shuffle(rngBehav,activityAnchors);
/* 6. ระบบผู้ฅน กิจกรรมลานกลาง และเด็กเล่นบ้านบอล (ใช้ core/ระบบผู้คน.js + crowdBudget ส่วนกลางเท่านั้น) */
const SHIRT_FALLBACK=[0xeaa851,0xb24a57,0x5f92a8,0xede0c0,0x268b82,0xbf7850,0x72776c,0x8ca873];
const vendorCount=Math.min(vendorSpots.length,Math.max(14,Math.round(finalStalls.length*.55)));
const childCount=bpData?Math.min(8,4+Math.floor(rngBehav()*5)):0;
const walkerBase=44,chatPairs=Math.min(8,Math.max(4,Math.floor(activityAnchors.length/2))),eatCount=8;
const totalPool=walkerBase+2*chatPairs+eatCount+vendorCount+childCount;
const humanPool=createHumans(THREE,root,"ผู้ฅนตลาด",totalPool,0x5c3c1e,7);
const owners=[];
const pierWalkers=Math.max(6,Math.round(.22*walkerBase));
for(let i=0;i<walkerBase;i++){
const isPier=i<pierWalkers;
const aisle=i%2===0?-1:1;
const dir=i%4<2?1:-1;
owners.push({kind:"stroll",pier:isPier,aisle,jitter:.03*(rngBehav()-.5),u:walkMinU+rngBehav()*(walkMaxU-walkMinU),dir,laneOff:aisle*.31*rwScale,speed:(.075+.060*rngBehav())/Math.max(1,totalLen),scale:.48+(i%3)*.022,phase:6.283*rngBehav(),dwell:!isPier&&rngBehav()<.28?2+4.5*rngBehav():0,nextDwell:2.5+6*rngBehav(),lookSide:aisle,color:SHIRT_FALLBACK[i%SHIRT_FALLBACK.length]});
}
let anchorCursor=0;
for(let i=0;i<chatPairs;i++){
const an=shuffledAnchors[anchorCursor++%Math.max(1,shuffledAnchors.length)];
const cx2=an?an.x:sampleAt(.5,tmpA).x,cz2=an?an.z:sampleAt(.5,tmpA).z,yaw2=an?an.yaw:0;
const cs2=Math.cos(yaw2),sn2=Math.sin(yaw2);
for(let k=0;k<2;k++){
const s2=k===0?-1:1,px=cx2+sn2*.11*s2,pz=cz2+cs2*.11*s2;
owners.push({kind:"chat",pairIdx:owners.length+(k===0?1:-1),x:px,y:groundY(px,pz),z:pz,yaw:yaw2+(k===0?0:Math.PI),scale:.48+((i+k)%3)*.022,phase:6.283*rngBehav(),color:SHIRT_FALLBACK[(i*2+k+2)%SHIRT_FALLBACK.length]});
}
}
for(let i=0;i<eatCount;i++){
const an=shuffledAnchors[anchorCursor++%Math.max(1,shuffledAnchors.length)];
const ex=an?an.x+(rngBehav()-.5)*.05:sampleAt(.5,tmpA).x;
const ez=an?an.z+(rngBehav()-.5)*.05:sampleAt(.5,tmpA).z;
const yaw2=an?an.yaw:0;
owners.push({kind:"eat",x:ex,y:groundY(ex,ez),z:ez,yaw:yaw2+1.4*(rngBehav()-.5),scale:.48+(i%3)*.022,phase:6.283*rngBehav(),color:SHIRT_FALLBACK[(i+4)%SHIRT_FALLBACK.length]});
}
const vendorStart=owners.length;
for(let i=0;i<vendorCount;i++){
const vs=vendorSpots[Math.floor(i*vendorSpots.length/vendorCount)];
owners.push({kind:"vendor",x:vs.x,y:vs.y,z:vs.z,yaw:vs.yaw,scale:.50,phase:6.283*rngBehav(),isBBQ:vs.isBBQ,seated:vs.seated,color:SHIRT_FALLBACK[(i+5)%SHIRT_FALLBACK.length]});
}
const vendorEnd=owners.length;
/* เด็กเล่นบ้านบอล 4–8 ฅน พร้อมตัวจับเวลาเลือกเป้าหมายอิสระและการจองช่องสไลด์ปลอดการชน */
const childStart=owners.length;
for(let i=0;i<childCount;i++){
const sessionDur=60+120*rngBehav();
const cooldownDur=15+30*rngBehav();
const initLx=bpData.bpFace*(.12*bpData.sc+.14*bpData.sc*rngBehav());
const initLz=(rngBehav()-.5)*(bpData.hS*1.25);
const wp=xform(bpData.bx,bpData.by,bpData.bz,bpData.cs,bpData.sn,initLx,bpData.floorT,initLz);
owners.push({
kind:"child",x:wp[0],y:wp[1],z:wp[2],yaw:bpData.yaw,scale:.33+.04*rngBehav(),phase:6.283*rngBehav(),
state:i===0?"approach":"play",stateT:rngBehav()*2.2,
targetAge:0,retryTimer:0,
lx:initLx,ly:.05,lz:initLz,
targetLx:initLx,targetLz:initLz,
climbProg:0,slideProg:0,climbMoved:!1,isMoving:!1,
slideRes:null,
latZ:bpData.slideZCenter+(rngBehav()-.5)*(bpData.slide85-.14),
exitZ:(rngBehav()-.5)*.28,
sessionLeft:sessionDur*(.3+.7*rngBehav()),cooldownDur,sessionDur,
sitBlend:0,pitch:0,heading:bpData.yaw,childFade:1,bounceImp:0,
color:SHIRT_FALLBACK[(i+1)%SHIRT_FALLBACK.length]
});
}
const childEnd=owners.length;
const agents=owners.map((ow,i)=>{const a=createAgent(200+i,root);a.owner=ow;a.pos=new THREE.Vector3(ow.x||0,ow.y||0,ow.z||0);a.index=i;a.role=ow.kind;return a;});
const order=agents.map(a=>a.index).sort((a,b)=>(31*a)%owners.length-(31*b)%owners.length);
/* ตารางแนวเดินตามโค้งถนน + แขนงเชื่อมท่าเรือหน้าอำเภอ */
const nCurve=Math.max(128,Math.ceil(12*totalLen));
const curvePts=Array.from({length:nCurve+1},(_,i)=>sampleAt(i/nCurve));
const curveTan=curvePts.map((_,i)=>tangentAt(i/nCurve));
const endPad=.14;
const pierGPS=latLngToXZ(20.2749481,100.0887042);
const marketHead=sampleAt(.06);
const pierStart=new THREE.Vector3(pierGPS.x,groundY(pierGPS.x,pierGPS.z),pierGPS.z);
const pierMid=new THREE.Vector3(.5*(pierStart.x+marketHead.x)+.18,0,.5*(pierStart.z+marketHead.z)+.12);
pierMid.y=groundY(pierMid.x,pierMid.z);
const pierCurve=new THREE.CatmullRomCurve3([pierStart,pierMid,marketHead.clone()]);
const pierSpanU=Math.max(.12,Math.max(.5,pierCurve.getLength())/Math.max(1,totalLen));
const pierPts=Array.from({length:25},(_,i)=>pierCurve.getPointAt(i/24));
const pierTan=Array.from({length:25},(_,i)=>pierCurve.getTangentAt(i/24).normalize());
const vDir=new THREE.Vector3;
function placeWalker(ag,ow){
if(ow.pier&&ow.u<0){
const f=Math.max(0,Math.min(1,(ow.u+pierSpanU)/pierSpanU)),idx=24*f,i0=Math.min(23,idx|0),fr=idx-i0;
const tg=vDir.lerpVectors(pierTan[i0],pierTan[i0+1],fr).normalize();
const lo=(sampleSafeLat(.06,ow.aisle)+ow.jitter)*(.65+.35*f);
ag.pos.lerpVectors(pierPts[i0],pierPts[i0+1],fr);ag.pos.x+=tg.z*lo;ag.pos.z-=tg.x*lo;
ow.heading=Math.atan2(tg.x*ow.dir,tg.z*ow.dir);
return;
}
const u=ow.pier?.06+ow.u:ow.u;
const safeLat=sampleSafeLat(u,ow.aisle)+ow.jitter;
if(u<0){
const tg=curveTan[0],d=u*totalLen;
ag.pos.copy(curvePts[0]).addScaledVector(tg,d);ag.pos.x+=tg.z*safeLat;ag.pos.z-=tg.x*safeLat;
ow.heading=Math.atan2(tg.x*ow.dir,tg.z*ow.dir);return;
}
if(u>1){
const tg=curveTan[nCurve],d=(u-1)*totalLen;
ag.pos.copy(curvePts[nCurve]).addScaledVector(tg,d);ag.pos.x+=tg.z*safeLat;ag.pos.z-=tg.x*safeLat;
ow.heading=Math.atan2(tg.x*ow.dir,tg.z*ow.dir);return;
}
const idx=u*nCurve,i0=Math.min(nCurve-1,idx|0),fr=idx-i0;
const tg=vDir.lerpVectors(curveTan[i0],curveTan[i0+1],fr);
ag.pos.lerpVectors(curvePts[i0],curvePts[i0+1],fr);ag.pos.x+=tg.z*safeLat;ag.pos.z-=tg.x*safeLat;
ow.heading=Math.atan2(tg.x*ow.dir,tg.z*ow.dir);
}
/* ช่วยขยับเด็กต่อเนื่องไปยังจุดหมายท้องถิ่นโดยไม่วาร์ป */
function moveTowardLocal(ow,tx,tz,speed,dt){
const dx=tx-ow.lx,dz=tz-ow.lz,dist=Math.hypot(dx,dz);
if(dist<1e-4)return!0;
const step=Math.min(dist,speed*dt);
ow.lx+=dx/dist*step;ow.lz+=dz/dist*step;
return dist<=step+1e-4;
}
/* ค้นหาตำแหน่งสไลด์ที่ว่างจริงบนพื้นที่กว้าง 85% (สุ่มได้สูงสุด 4 ครั้ง หากไม่มีที่ว่างคืน null เพื่อรอ ไม่บังคับชน) */
function findSafeSlideZ(ow){
const minZ=bpData.slideZCenter-.5*bpData.slide85+.075;
const maxZ=bpData.slideZCenter+.5*bpData.slide85-.075;
if(maxZ<=minZ)return null;
for(let tries=0;tries<4;tries++){
const pickZ=minZ+rngBehav()*(maxZ-minZ);
let clash=!1;
for(let k=childStart;k<childEnd;k++){
const o=owners[k];
if(o===ow||!o.slideRes)continue;
/* ตรวจพื้นที่ลงบ่อจริงและระยะห่างแนวนอน (ไม่ข้ามการตรวจด้วยเกณฑ์ slideProg > 0.72 เพียงอย่างเดียว) */
const landingBusy=o.state==="land"||(o.state==="slide"&&o.slideProg>.65&&Math.hypot(o.lx-bpData.frontX,o.lz-pickZ)<.26);
if(landingBusy&&Math.abs(o.slideRes.z-pickZ)<.16){clash=!0;break;}
if(o.state!=="land"&&Math.abs(o.slideRes.z-pickZ)<.145){clash=!0;break;}
}
if(!clash)return pickZ;
}
return null;
}
/* เลือกเป้าหมายเดินเล่นใหม่ในพื้นที่บ่อบอลอย่างปลอดภัย (ห่างผนัง ตีนบันได จุดลงสไลด์ และเด็กฅนอื่น) */
function pickPlayTarget(ow){
const minX=bpData.bpFace>0?bpData.frontX+.06:-(bpData.hS-.14);
const maxX=bpData.bpFace>0?bpData.hS-.14:-(bpData.frontX+.06);
const maxZ=bpData.hS-.11;
const footX=bpData.frontX+bpData.bpFace*.06,footZ=bpData.climbZCenter;
for(let tries=0;tries<6;tries++){
const tx=minX+rngBehav()*(maxX-minX);
const tz=(rngBehav()*2-1)*maxZ;
if(Math.hypot(tx-footX,tz-footZ)<.13)continue;
let clash=!1;
for(let k=childStart;k<childEnd;k++){
const o=owners[k];
if(o===ow||o.state!=="play")continue;
if(Math.hypot(tx-o.lx,tz-o.lz)<.14){clash=!0;break;}
}
if(!clash){ow.targetLx=tx;ow.targetLz=tz;ow.targetAge=0;return;}
}
/* หากไม่พบจุดว่าง ให้พักอยู่กับที่ชั่วคราวโดยไม่สุ่มซ้ำทุกเฟรม */
ow.targetLx=ow.lx;ow.targetLz=ow.lz;ow.targetAge=0;
}
function releaseSlideRes(ow){ow.slideRes=null;}
/* อัปเดตความเด้งพื้นบ้านลม 7-10% ของความหนาพื้นจริงตามจำนวนเด็กภายใน 0-8 ฅน พร้อมคืนตัวหน่วง ~0.45 วินาที */
function bpDeformCap(activeInside){
if(activeInside<=0)return 0;
if(activeInside<=3)return .07*(activeInside/3);
return Math.min(.10,.07+.0075*(activeInside-4));
}
function sampleFloorDeform(wx,wz){
if(!bpData||bounceUniforms.uCap.value<=0)return 0;
let s=0;
for(let i=0;i<8;i++){
const v=bpKidVecs[i];
if(v.w>.5){
const dx=wx-v.x,dz=wz-v.y;
s+=v.z*Math.exp(-(dx*dx+dz*dz)*14);
}
}
return Math.min(s,bounceUniforms.uCap.value)*bpData.floorT;
}
function updatePlaygroundBounce(dt,isOpen){
if(!bpData){bounceUniforms.uCap.value=0;return;}
let inside=0;
const decay=Math.exp(-dt/.45);
for(let i=0;i<8;i++)bpKidVecs[i].set(0,0,0,0);
if(isOpen){
for(let k=childStart;k<childEnd&&inside<8;k++){
const ow=owners[k];
const isInside=ow.state==="play"||ow.state==="approach"||ow.state==="land";
if(isInside){
const targetImp=ow.state==="land"?1:(ow.isMoving?.68:.35);
ow.bounceImp=ow.bounceImp*decay+targetImp*(1-decay);
bpKidVecs[inside].set(ow.x,ow.z,ow.bounceImp,1);
inside++;
}else{
ow.bounceImp*=decay;
}
}
}
bounceUniforms.uCap.value=bpDeformCap(inside);
}
/* อัปเดตสถานะเด็กเล่นบ้านบอล 9 สถานะต่อเนื่อง (แก้ปัญหาสุ่มเป้าทุกเฟรมและป้องกันการชนบนสไลเดอร์) */
function stepChild(ag,ow,dt){
if(!bpData)return;
ow.sessionLeft-=dt;
ow.climbMoved=!1;
ow.isMoving=!1;
if(ow.state==="cooldown"){
releaseSlideRes(ow);
ow.childFade=0;
if(ow.sessionLeft<=0){
ow.state="reentry";ow.stateT=0;ow.sessionLeft=ow.sessionDur;
ow.lx=bpData.bpFace*(bpData.hS+.24);ow.ly=.01;ow.lz=ow.exitZ;
ow.reentryStage=0;ow.childFade=0;
}
return;
}
ow.stateT+=dt;
const prevLx=ow.lx,prevLz=ow.lz;
let targetSit=0,targetPitch=0,targetYaw=ow.heading;
const faceBackYaw=bpData.yaw+(bpData.bpFace>0?-.5*Math.PI:.5*Math.PI);
const faceFrontYaw=bpData.yaw+(bpData.bpFace>0?.5*Math.PI:-.5*Math.PI);
if(ow.state==="reentry"){
ow.childFade=Math.min(1,ow.childFade+dt*2.2);
ow.ly=.03;
const gx=ow.reentryStage===0?bpData.bpFace*(bpData.hS-.04):bpData.bpFace*.16;
const gz=ow.reentryStage===0?0:ow.latZ*.6;
if(moveTowardLocal(ow,gx,gz,.26,dt)){
if(ow.reentryStage===0)ow.reentryStage=1;
else{ow.state="play";ow.stateT=0;ow.targetAge=0;ow.childFade=1;pickPlayTarget(ow);}
}
const dx=ow.lx-prevLx,dz=ow.lz-prevLz;
if(dx*dx+dz*dz>1e-7){ow.isMoving=!0;targetYaw=bpData.yaw+Math.atan2(dx,dz);}
}else if(ow.state==="exit"){
releaseSlideRes(ow);
ow.ly=.04;
const gx=ow.exitStage===0?bpData.bpFace*(bpData.hS-.04):bpData.bpFace*(bpData.hS+.24);
const gz=ow.exitStage===0?0:ow.exitZ;
if(ow.exitStage===1)ow.childFade=Math.max(0,ow.childFade-dt*1.8);
if(moveTowardLocal(ow,gx,gz,.25,dt)){
if(ow.exitStage===0)ow.exitStage=1;
else{ow.state="cooldown";ow.sessionLeft=ow.cooldownDur;ow.sitBlend=0;ow.pitch=0;ow.childFade=0;return;}
}
const dx=ow.lx-prevLx,dz=ow.lz-prevLz;
if(dx*dx+dz*dz>1e-7){ow.isMoving=!0;targetYaw=bpData.yaw+Math.atan2(dx,dz);}
}else if(ow.state==="play"){
releaseSlideRes(ow);
ow.childFade=1;
if(ow.sessionLeft<=0){ow.state="exit";ow.exitStage=0;ow.stateT=0;}
else{
/* ใช้ตัวจับเวลา targetAge แยกจาก stateT เพื่อไม่สุ่มเป้าหมายใหม่ทุกเฟรม */
ow.targetAge+=dt;
const reached=moveTowardLocal(ow,ow.targetLx,ow.targetLz,.18,dt);
if(reached||ow.targetAge>=1.8)pickPlayTarget(ow);
/* แยกเด็กที่ชิดกันหรือทับตำแหน่งเดียวกันด้วยทิศทางกำหนดแน่นอน (ไม่หารด้วยศูนย์) */
for(let k=childStart;k<childEnd;k++){
const other=owners[k];
if(other===ow||other.state!=="play")continue;
const dx=ow.lx-other.lx,dz=ow.lz-other.lz,d=Math.hypot(dx,dz);
if(d<.13){
let nx,nz;
if(d>1e-4){nx=dx/d;nz=dz/d;}
else{const ang=ow.phase+k*2.39996;nx=Math.cos(ang);nz=Math.sin(ang);}
const push=(.13-d)*.5;
ow.lx+=nx*push;ow.lz+=nz*push;
}
}
const minX=bpData.bpFace>0?bpData.frontX+.04:-(bpData.hS-.12);
const maxX=bpData.bpFace>0?bpData.hS-.12:-(bpData.frontX+.04);
ow.lx=Math.max(minX,Math.min(maxX,ow.lx));
ow.lz=Math.max(-(bpData.hS-.10),Math.min(bpData.hS-.10,ow.lz));
const mdx=ow.lx-prevLx,mdz=ow.lz-prevLz;
if(mdx*mdx+mdz*mdz>1e-7){ow.isMoving=!0;targetYaw=bpData.yaw+Math.atan2(mdx,mdz);}
ow.ly=bpData.floorT-sampleFloorDeform(ow.x,ow.z)+(ow.isMoving?.014*Math.abs(Math.sin(ow.stateT*3.1+ow.phase)):0);
if(ow.stateT>3.0+2.6*(ow.phase%1)){ow.state="approach";ow.stateT=0;ow.retryTimer=0;}
}
}else if(ow.state==="approach"){
ow.ly=bpData.floorT-sampleFloorDeform(ow.x,ow.z);
const footX=bpData.frontX+bpData.bpFace*.06,footZ=bpData.climbZCenter;
const arrived=moveTowardLocal(ow,footX,footZ,.22,dt);
const dx=ow.lx-prevLx,dz=ow.lz-prevLz;
if(dx*dx+dz*dz>1e-7){ow.isMoving=!0;targetYaw=bpData.yaw+Math.atan2(dx,dz);}
else targetYaw=faceBackYaw;
if(arrived){
let blocked=!1;
for(let k=childStart;k<childEnd;k++){
const o=owners[k];
if(o!==ow&&o.state==="climb"&&o.climbProg<.28){blocked=!0;break;}
}
if(!blocked){ow.state="climb";ow.stateT=0;ow.climbProg=0;ow.retryTimer=0;}
}
}else if(ow.state==="climb"){
/* ปีนทางขวา 15% ตามพิกัดขั้นเหยียบจริง 4 ขั้น เว้นระยะไม่ซ้อนตัว และรอพื้นที่สไลด์ว่างจริงก่อนขึ้นแท่นบน */
let aheadMin=2;
for(let k=childStart;k<childEnd;k++){
const o=owners[k];
if(o!==ow&&o.state==="climb"&&o.climbProg>ow.climbProg&&o.climbProg<aheadMin)aheadMin=o.climbProg;
}
const prevProg=ow.climbProg;
const canAdvance=(aheadMin-ow.climbProg)>.26;
if(canAdvance&&ow.climbProg<.95)ow.climbProg=Math.min(.95,ow.climbProg+dt/2.6);
if(ow.climbProg>=.95){
ow.retryTimer-=dt;
if(ow.retryTimer<=0){
const pickZ=findSafeSlideZ(ow);
if(pickZ!==null){
ow.slideRes={z:pickZ};
ow.latZ=pickZ;
ow.climbProg=1;
ow.lx=bpData.backX;ow.ly=bpData.deckH;ow.lz=bpData.climbZCenter;
ow.state="top_blend";ow.stateT=0;
}else{
/* ยังไม่มีที่ว่างบนสไลเดอร์: ยืนรออย่างปลอดภัยบนขั้นบนสุดและลองตรวจซ้ำทุก 0.25 วินาที */
ow.retryTimer=.25;
}
}
}
if(ow.state==="climb"){
ow.climbMoved=(ow.climbProg-prevProg)>1e-5;
const stepIdx=Math.min(3,Math.floor(ow.climbProg*4));
const frac=Math.min(1,(ow.climbProg*4-stepIdx)*1.35);
const s0=stepIdx===0?{x:bpData.frontX,y:.06}:bpData.climbSteps[stepIdx-1];
const s1=bpData.climbSteps[stepIdx];
ow.lx=s0.x+(s1.x-s0.x)*frac;
ow.ly=s0.y+(s1.y-s0.y)*frac;
ow.lz=bpData.climbZCenter;
targetYaw=faceBackYaw;
targetPitch=.26*(1-.4*ow.climbProg);
}
}else if(ow.state==="top_blend"){
ow.lx=bpData.backX;ow.ly=bpData.deckH;
const arrived=moveTowardLocal(ow,bpData.backX,ow.latZ,.32,dt);
const f=Math.min(1,ow.stateT/.65);
ow.isMoving=!arrived;
targetYaw=faceFrontYaw;
targetSit=f;
if(arrived&&f>=1){ow.state="slide";ow.stateT=0;ow.slideProg=0;}
}else if(ow.state==="slide"){
ow.slideProg=Math.min(1,ow.slideProg+dt/1.45);
const f=ow.slideProg;
const ease=f<.75?(f/.75)*(f/.75)*.82:.82+((f-.75)/.25)*(2-(f-.75)/.25)*.18;
ow.lx=bpData.backX+(bpData.frontX-bpData.backX)*ease;
ow.ly=bpData.deckH-(bpData.deckH-.07)*ease;
ow.lz=ow.latZ;
targetYaw=faceFrontYaw;
targetSit=1;
targetPitch=-.34*bpData.slopeAng;
if(f>=1){ow.state="land";ow.stateT=0;}
}else{
const f=Math.min(1,ow.stateT/.55);
ow.lx=bpData.frontX+bpData.bpFace*.10*f;
ow.ly=.07-.02*f;
ow.lz=ow.latZ;
targetYaw=faceFrontYaw;
targetSit=1-f;
if(f>=1){
releaseSlideRes(ow);
ow.state="play";ow.stateT=0;ow.targetAge=0;
pickPlayTarget(ow);
}
}
ow.sitBlend+=(targetSit-ow.sitBlend)*Math.min(1,dt*8);
ow.pitch+=(targetPitch-ow.pitch)*Math.min(1,dt*8);
const wp=xform(bpData.bx,bpData.by,bpData.bz,bpData.cs,bpData.sn,ow.lx,ow.ly,ow.lz);
ag.pos.set(wp[0],wp[1],wp[2]);
ow.heading=targetYaw;
}
let simClock=0;
function decide(ag,now){
const ow=ag.owner;
if(ow.retired||ow.retiring||ow.kind==="child"||ag.queue||ag.partner||ag.item||now<ag.pauseUntil)return;
if(ow.kind==="chat"&&ow.pairIdx!==undefined){
const mate=agents[ow.pairIdx];
if(mate&&!mate.owner.retired&&!mate.owner.retiring&&startTalk(ag,mate,now,"market",4+2*ag.phase))ag.pauseUntil=now+8;
}else if(ow.kind==="eat"){
ag.item=1+(ag.index%2);ag.deadline=now+3;ag.pauseUntil=now+6+4*ag.phase;
}else if(ow.kind==="stroll"&&ow.dwell>1.5&&!ow.ordered){
let best=null,bestD=.95;
for(let k=vendorStart;k<vendorEnd;k++){
const va=agents[k],d2=va.pos.distanceToSquared(ag.pos);
if(d2<bestD&&!va.next&&va.active){bestD=d2;best=va;}
}
if(best&&(best.client?joinQueue(ag,best,now):startTrade(ag,best,now))){
ow.ordered=!0;
ow.look=Math.atan2(best.pos.x-ag.pos.x,best.pos.z-ag.pos.z);
}
}
}
function stepAgents(dt,isOpen,inView,cam){
simClock+=dt;
if(!isOpen){
if(agents[0]?.active){
for(let i=0;i<agents.length;i++){
setAgentActive(agents[i],!1);
if(owners[i].kind==="child")releaseSlideRes(owners[i]);
}
}
if(!inView||fade<.002)return;
}
humanPool.viewOnly(inView?cam:null);
for(let i=0;i<agents.length;i++){
const ag=agents[i],ow=ag.owner;
const inactive=ow.retired||(ow.kind==="child"&&ow.state==="cooldown");
if(isOpen&&inactive){
if(ag.active)setAgentActive(ag,!1);
if(ow.kind==="child")stepChild(ag,ow,dt);
continue;
}
setAgentActive(ag,isOpen);
if(!isOpen&&ow.kind==="child"){
releaseSlideRes(ow);
if(bpData&&(ow.state==="climb"||ow.state==="top_blend"||ow.state==="slide"||ow.state==="land")){
ow.state="play";ow.stateT=0;ow.targetAge=0;ow.sitBlend=0;ow.pitch=0;
ow.lx=bpData.bpFace*(.12+.14*(ow.phase%1));ow.ly=.05;ow.lz=(ow.phase%.5-.25)*(bpData.hS*1.1);
pickPlayTarget(ow);
}
}
if(isOpen&&ow.kind==="child"){stepChild(ag,ow,dt);}
else if(isOpen&&ow.kind==="stroll"){
if(!Number.isFinite(ow.u+ow.speed+ow.dwell)){cancelAction(ag);ow.u=ow.safe??.5;ow.dwell=0;ow.speed=.1/totalLen;}
if(ow.dwell>0){
ow.dwell=Math.max(0,ow.dwell-dt);
if(!ow.dwell){if(ag.queue||ag.slot)cancelAction(ag);ow.atShop=!1;ow.ordered=!1;ow.look=null;}
}else{
const prev=ow.u,uMin=ow.pier?Math.max(walkMinU,-pierSpanU):walkMinU,uMax=ow.pier?Math.min(walkMaxU,.82):walkMaxU,uSpan=Math.max(.15,uMax-uMin);
ow.u=((ow.u-uMin+ow.speed*ow.dir*dt)%uSpan+uSpan)%uSpan+uMin;
ag.stall=ow.u===prev?ag.stall+dt:0;
if(ag.stall>4){cancelAction(ag);ow.speed=.1/totalLen;ag.stall=0;}
ow.safe=ow.u;
if(ow.pier?ow.u>.04&&ow.u<.72:ow.u>.04&&ow.u<.96){
ow.nextDwell-=dt;
if(ow.nextDwell<=0){ow.dwell=3.5+5.0*rngBehav();ow.nextDwell=6+10*rngBehav();}
}
}
if(!inView&&!ow.dwell||(ow.dwell&&ow.heading&&wasVis&&ow.atShop)){}else{placeWalker(ag,ow);ow.atShop=ow.dwell>0;}
}
const tier=inView?humanPool.classify(ag,ag.pos):3;
stepThink(ag,dt,tier,simClock,decide);
}
updatePlaygroundBounce(dt,isOpen);
}
/* 7. ลูปอัปเดตเชื่อมเวลา ความเข้มแสงส่วนกลางจริง LOD และการลดภาระ CPU นอกมุมกล้อง */
let fade=0,lightLvl=0,animT=0,accum=0,offAccum=0,lod=0,wasVis=!1;
const centerPt=sampleAt(.5),boundSphere=new THREE.Sphere(centerPt,.5*totalLen+4.8);
const frustum=new THREE.Frustum,projMat=new THREE.Matrix4;
const update=(dt=0,lightParam,modeArg,camArg)=>{
const cam=camArg||p.camera||null;
const stepDt=Math.min(.5,Math.max(0,dt));
const mode=(m=>{
if(m==="morning"||m==="golden"||m==="night")return m;
if(typeof p.getWorldMode==="function")return p.getWorldMode();
if(p.worldMode)return p.worldMode;
const el=typeof document!=="undefined"&&document.getElementById("stage-wrap");
return el&&el.getAttribute("data-map-theme")==="light"?"morning":"night";
})(modeArg);
const isOpen=mode==="golden"||mode==="night";
const isNight=mode==="night";
const tgtFade=isOpen?1:0;
/* เชื่อมความเข้มแสงส่วนกลางจริงจาก lightParam / p.light?.g (M() = clamp(matMonument.emissiveIntensity/0.14, 0, 1)) */
const rawLight=Number.isFinite(lightParam)?lightParam:(Number.isFinite(p.light?.g)?p.light.g:NaN);
const hasCentral=Number.isFinite(rawLight);
const centralNorm=hasCentral?Math.max(0,Math.min(1,rawLight)):0;
/* ค่า 0 จากส่วนกลางถือเป็นค่าจริง (เมื่อปิดไฟส่วนกลางหรือยังไม่ถึงช่วงเรืองแสง) จะไม่ทับด้วยความสว่างท้องถิ่น */
const tgtLight=!isOpen?0:(hasCentral?centralNorm:(isNight?1:.45));
if(cam){cam.updateMatrixWorld();frustum.setFromProjectionMatrix(projMat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));}
const inView=!cam||frustum.intersectsSphere(boundSphere);
const camDist=cam?cam.position.distanceTo(centerPt):0;
if(!inView){
root.userData.marketRenderRate=0;root.visible=!1;wasVis=!1;accum=0;
if(!isOpen){fade=lightLvl=0;offAccum=0;stepAgents(stepDt,!1,!1,null);return;}
offAccum+=stepDt;
if(offAccum>=.5){stepAgents(Math.min(.5,offAccum),!0,!1,null);offAccum=0;}
return;
}
if(offAccum>0){stepAgents(Math.min(.5,offAccum),isOpen,!0,cam);offAccum=0;}
stepAgents(stepDt,isOpen,!0,cam);
if(!isOpen&&(dt===0||fade<=.002)){fade=lightLvl=0;root.userData.marketRenderRate=0;root.visible=!1;wasVis=!1;return;}
lod=lod===0?(camDist>28?1:0):lod===1?(camDist<24?0:camDist>60?2:1):lod===2?(camDist<54?1:camDist>105?3:2):(camDist<95?2:3);
const rate=[12,6,3,1][lod];
root.userData.marketRenderRate=isOpen?rate:0;
if(!wasVis){wasVis=!0;accum=0;}
const k=1-Math.exp(-3*stepDt);
fade+=(tgtFade-fade)*k;
lightLvl+=(tgtLight-lightLvl)*k;
if(!isOpen&&fade<.025){fade=lightLvl=0;root.visible=!1;wasVis=!1;return;}
if(fade<=.002){root.visible=!1;return;}
accum+=stepDt;
if(accum<1/rate&&dt!==0)return;
const gDt=Math.min(.5,accum);accum=0;animT+=gDt;
root.visible=!0;
const useCoarse=lod>=2;
if(mainMesh)mainMesh.visible=!useCoarse;
if(cableMesh)cableMesh.visible=lod===0;
if(coarseMesh)coarseMesh.visible=useCoarse;
if(bulbMesh)bulbMesh.visible=lod<2;
if(bpWallMesh)bpWallMesh.visible=!useCoarse;
if(bpBallNearMesh)bpBallNearMesh.visible=lod===0;
if(bpBallMidMesh)bpBallMidMesh.visible=lod===1;
glowLocalMesh.visible=lod<2;
glowFarMesh.visible=lod===2;
if(smokeMesh)smokeMesh.visible=lod<2;
matMain.opacity=fade;matMain.emissiveIntensity=.17*lightLvl;
matBulb.opacity=fade*(.35+.65*lightLvl);
if(bpWallMesh){bpWallMesh.material.opacity=fade;bpWallMesh.material.emissiveIntensity=.17*lightLvl;}
humanPool.style.emissiveIntensity=.14*lightLvl;
glowUniforms.uFade.value=fade*lightLvl;
smokeUniforms.uFade.value=fade*(.45+.55*lightLvl);
smokeUniforms.uTime.value=animT;
bounceUniforms.uTime.value=animT;
root.userData.marketLight={centralNorm,tgtLight,lightLvl,mode};
const loadLvl=typeof p.getLoadLevel==="function"?p.getLoadLevel():p.loadLevel||0;
const modeMul=isNight?1:.72;
const lodMul=[1,.62,.28,0][lod];
const eligible=lod===3?0:Math.max(vendorCount,Math.floor(owners.length*modeMul*lodMul));
const isProtected=(ow,ag)=>ow.kind==="vendor"||(ow.kind==="child"&&ow.state!=="cooldown")||!!(ag.slot||ag.client||ag.queue||ag.next||ag.partner||ag.item>0||ag.busy||ag.action!=="idle")||(ow.kind==="stroll"&&ow.dwell>0);
let prot=0,active=0;
for(let i=0;i<owners.length;i++){
const ow=owners[i];
if(!ow.retired&&!(ow.kind==="child"&&ow.state==="cooldown")){active++;if(isProtected(ow,agents[i]))prot++;}
}
const res=crowdBudget.update("market:chiang_saen",gDt,loadLvl,eligible,prot,Math.min(18,vendorCount));
if(active>res.target&&res.budget>0){
for(let i=order.length-1;i>=0&&active>res.target&&res.budget>0;i--){
const idx=order[i],ow=owners[idx],ag=agents[idx];
if(ow.retired||ow.retiring||isProtected(ow,ag))continue;
if(ow.kind==="stroll"){
const uMin=ow.pier?Math.max(walkMinU,-pierSpanU):walkMinU,uMax=ow.pier?Math.min(walkMaxU,.82):walkMaxU;
const e0=Math.max(0,Math.min(1,(ow.u-uMin)/(ow.pier?.35*pierSpanU:endPad+.04)));
const e1=Math.max(0,Math.min(1,(uMax-ow.u)/(ow.pier?.12:endPad+.04)));
if(Math.min(e0,e1)<.08||ag.tier===3){ow.retired=!0;setAgentActive(ag,!1);active--;crowdBudget.consume("market:chiang_saen",1);}
}else if(ag.tier===3){ow.retired=!0;setAgentActive(ag,!1);active--;crowdBudget.consume("market:chiang_saen",1);}
else{ow.retiring=!0;ow.retFade=ow.retFade??1;crowdBudget.consume("market:chiang_saen",1);}
}
}else if(active<res.target&&res.budget>0){
for(let i=0;i<order.length&&active<res.target&&res.budget>0;i++){
const idx=order[i],ow=owners[idx],ag=agents[idx];
if(!ow.retired||ow.kind==="child")continue;
ow.retired=!1;ow.retiring=!1;ow.retFade=0;
if(ow.kind==="stroll"){ow.u=ow.dir>0?walkMinU:walkMaxU;ow.dwell=0;placeWalker(ag,ow);}
active++;crowdBudget.consume("market:chiang_saen",1);
}
}
humanPool.reset();
let rendered=0;
if(lod<3){
for(let i=0;i<order.length;i++){
const idx=order[i],ow=owners[idx],ag=agents[idx];
if(ow.retired||(ow.kind==="child"&&ow.state==="cooldown"))continue;
if(ow.retiring){
if(isProtected(ow,ag))ow.retiring=!1;
else{ow.retFade=Math.max(0,(ow.retFade??1)-gDt/.4);if(ow.retFade<=.001){ow.retired=!0;ow.retiring=!1;setAgentActive(ag,!1);continue;}}
}else if((ow.retFade??1)<1)ow.retFade=Math.min(1,(ow.retFade??0)+gDt/.4);
const tier=humanPool.classify(ag,ag.pos);
if(tier===3)continue;
let stride=0,sit=0,rHand=ag.arm,lHand=0,alpha=fade*(ow.retFade??1),yaw=ow.yaw,roll=0,pitch=0;
dummy.position.copy(ag.pos);
if(ow.kind==="stroll"){
const sw=Math.sin(3.4*animT+ow.phase);
stride=ow.dwell>0?0:.62*sw;
const uMin=ow.pier?Math.max(walkMinU,-pierSpanU):walkMinU,uMax=ow.pier?Math.min(walkMaxU,.82):walkMaxU;
const e0=Math.max(0,Math.min(1,(ow.u-uMin)/(ow.pier?.35*pierSpanU:endPad+.04)));
const e1=Math.max(0,Math.min(1,(uMax-ow.u)/(ow.pier?.12:endPad+.04)));
const edge=Math.min(e0,e1);
alpha*=edge*edge*(3-2*edge);
dummy.position.y=groundY(ag.pos.x,ag.pos.z)+.022*Math.abs(stride);
yaw=ow.dwell>0?(ow.look??ow.heading+1.25*ow.lookSide):ow.heading;
}else if(ow.kind==="vendor"){
sit=ow.seated?1:0;
if(ow.seated)dummy.position.y-=0.025;
yaw+=.15*Math.sin(.8*animT+ow.phase);
if(!ag.partner)rHand=ow.isBBQ?.45+.35*Math.sin(2.4*animT+ow.phase):.35*Math.max(0,Math.sin(1.2*animT+ow.phase));
}else if(ow.kind==="child"){
alpha*=ow.childFade??1;
sit=ow.sitBlend;pitch=ow.pitch;yaw=ow.heading;
if(ow.state==="climb"){
if(ow.climbMoved){
const ph=ow.climbProg*Math.PI*8;
stride=.55*Math.sin(ph);
rHand=.55+.45*Math.max(0,Math.sin(ph));
lHand=.55+.45*Math.max(0,-Math.sin(ph));
}
}else if(ow.state==="slide"){
rHand=.35+.35*Math.sin(4.2*animT+ow.phase);
lHand=.35+.35*Math.cos(3.8*animT+ow.phase);
}else if(ow.isMoving){
stride=.45*Math.sin(4.5*animT+ow.phase);
}
}else{
pitch=.04*Math.sin(1.7*animT+ow.phase);roll=.03*Math.sin(1.1*animT+ow.phase);
}
if(ag.action==="listen")pitch+=.055*Math.sin(4*animT+ow.phase);
const prevYaw=ow.facing??yaw;
ow.facing=prevYaw+Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw))*(1-Math.exp(-6*gDt));
dummy.rotation.set(pitch,ow.facing,roll);
dummy.scale.setScalar(ow.scale);
dummy.updateMatrix();
humanPool.put(tier,dummy.matrix,ow.color,stride,sit,alpha,rHand*(.75+.25*Math.sin(2.3*animT+ow.phase)),lHand,ag.item);
rendered++;
}
}
humanPool.end();
const mc=root.userData.marketCrowd||(root.userData.marketCrowd={});
mc.logical=owners.length;mc.eligible=eligible;mc.protected=prot;mc.optional=res.optional;mc.target=res.target;mc.active=active;mc.rendered=rendered;mc.scale=res.scale;mc.cooldown=res.cooldown;mc.level=res.level;mc.fallbackSuppressions=humanPool.fallbackSuppressions;
};
/* ตรวจการซ้อนทับจากกล่องเรขาคณิตสุดท้ายจริงทุกชิ้น (รวมบ้านบอลและเขตทางเข้า) */
let actualOverlaps=0;
for(let a=0;a<occupied.length;a++){
for(let b=a+1;b<occupied.length;b++){
if((occupied[a].tag==="ball_pit"&&occupied[b].tag==="bp_entry")||(occupied[b].tag==="ball_pit"&&occupied[a].tag==="bp_entry"))continue;
if(!obbSeparated(occupied[a],occupied[b],0))actualOverlaps++;
}
}
root.userData.marketLayout={
seed,slotBudget,
stallsTotal:finalStalls.length,
leftCount:finalL,rightCount:finalR,centerCount:finalC,
leftRightDiff:Math.abs(finalL-finalR),
ballPit:ballPit?{end:ballPit.end,u:ballPit.u,side:ballPit.side,x:bpData.bx,z:bpData.bz,yaw:bpData.yaw,bpFace:bpData.bpFace,scale:ballPit.scale,size:ballPit.size,theme:ballPit.theme,slotsConsumed:4,footprintSlotsEst:ballPit.footprintSlotsEst,rightSign:bpData.rightSign,climbZCenter:bpData.climbZCenter,slideZCenter:bpData.slideZCenter}:null,
playgroundOmittedReason,
playgroundBudgetConflict:!!(ballPit&&capacityShortfall>0),
iceCreamCount:finalIce.length,
iceCreamSep:finalIce.length===2?Math.abs(finalIce[0].u-finalIce[1].u)*totalLen:null,
grillCount:grillPts.length,
activityAnchors:activityAnchors.length,
vendorCount,vendorCoverage:finalStalls.length?+(vendorCount/finalStalls.length).toFixed(3):0,
childCount,capacityShortfall,
totalSlotsUsed:finalStalls.length+(ballPit?4:0),
extent:[finalStalls.length?minU:0,finalStalls.length?maxU:0],
overlaps:actualOverlaps,
minPedClearance:+minPedClearance.toFixed(4),
groups:finalGroups,
structShare:(()=>{const act={tent:0,umbrella:0,table:0,tarp:0,cart:0,rack:0};for(const s of finalStalls)act[s.struct]=(act[s.struct]||0)+1;const n=Math.max(1,finalStalls.length);const pct={},dev={};for(const k of STRUCT_KEYS){pct[k]=+(100*act[k]/n).toFixed(1);dev[k]=+(pct[k]-STRUCT_PCT[k]).toFixed(1);}return{targetPct:STRUCT_PCT,targetCounts:structTarget,actualCounts:act,actualPct:pct,deviations:dev};})(),
publicStreetLampsRemoved:!0,
stalls:finalStalls.map(s=>({x:s.x,z:s.z,yaw:s.yaw,u:s.u,row:s.row,faceDir:s.faceDir,prod:s.product,group:s.group,struct:s.struct}))
};
root.userData._updater=update;
root.userData._hoverables=ownedHoverables;
root.userData._children=owners.slice(childStart,childEnd);
root.userData._bounceCap=()=>bounceUniforms.uCap.value;
root.userData._dispose=()=>{
for(let i=0;i<agents.length;i++){
cancelAction(agents[i]);
setAgentActive(agents[i],!1);
if(owners[i].kind==="child")releaseSlideRes(owners[i]);
}
humanPool.reset();humanPool.end();
/* คืนทรัพยากรเฉพาะเมชของตลาดและอินสแตนซ์พูลผู้ฅนที่สร้างภายใต้ root นี้เท่านั้น (ไม่แตะทรัพยากรกลาง) */
const disposedMats=new Set(ownedMats);
for(const child of root.children){
if(!ownedMeshes.has(child)&&child.isInstancedMesh){
child.geometry?.dispose?.();
if(child.material&&!disposedMats.has(child.material)){disposedMats.add(child.material);child.material.dispose?.();}
child.dispose?.();
}
}
for(const g of ownedGeos)g.dispose();
for(const m of ownedMats)m.dispose();
};
crowdBudget.register("market:chiang_saen",{base:owners.length,min:Math.min(18,vendorCount)});
if(Array.isArray(p.updaters))p.updaters.push(update);
update(0,p.light?.g,p.worldMode);
return{group:root,update};
}