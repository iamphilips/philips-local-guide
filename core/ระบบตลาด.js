/* ระบบตลาดส่วนกลาง: วางผัง 3 แถวสมดุล สินค้า 21 ชนิด โครงสร้าง 6 แบบ บ้านลม 1.9x และเชื่อมแสงส่วนกลาง (ไม่สร้างระบบผู้ฅนหรือแสงแยก) */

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

export { getSessionSeed, makeRng, shuffle, pickWeighted, structBounds };

/* ตรวจการซ้อนทับ OBB-SAT บนระนาบ XZ ตามแกนถนนจริง */
export function obbSeparated(a,b,pad=0){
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
}

/* สร้างผังตลาด เรขาคณิตคงที่ บ้านลม 1.9x และชุดข้อมูลอ่านอย่างเดียวสำหรับระบบการเดินตลาดและแสงส่วนกลาง */
export function buildMarketCore(cfg,p={}){
const THREE=p.THREE,parent=p.group||p.monumentGroup;
if(!THREE||!parent||!cfg||!cfg.implement)return null;
const dtx=typeof p.dtx==="function"?p.dtx:s=>s;
const marketId=cfg.id||"market";
const root=new THREE.Group;
root.name=cfg.rootName||marketId;
root.visible=!1;
const latLngToXZ=typeof p.latLngToXZ==="function"?p.latLngToXZ:null;
const rawRoad=Array.isArray(p.marketRoad)&&p.marketRoad.length>=2?p.marketRoad:null;
if(!rawRoad||!latLngToXZ)return null;

/* อ่านแนวถนนเต็ม (Read-Only) และตัดช่วงตลาดตามพิกัดที่รับรองไว้โดยไม่แก้เมชถนนเดิม */
const fullPts=rawRoad.map(v=>v.clone());
const fullCum=[0];
for(let i=1;i<fullPts.length;i++)fullCum.push(fullCum[i-1]+Math.hypot(fullPts[i].x-fullPts[i-1].x,fullPts[i].z-fullPts[i-1].z));
const fullLen=fullCum[fullCum.length-1];
const sampleFullAtS=(sVal,out)=>{
const clamped=Math.max(0,Math.min(fullLen,sVal));
let lo=0,hi=fullCum.length-1;
while(hi-lo>1){const mid=(lo+hi)>>1;if(fullCum[mid]<=clamped)lo=mid;else hi=mid;}
const seg=Math.max(1e-6,fullCum[hi]-fullCum[lo]);
return out.lerpVectors(fullPts[lo],fullPts[hi],(clamped-fullCum[lo])/seg);
};
const tangentFullAtS=(sVal,out)=>{
const d=Math.min(.15,fullLen*.01);
const a=sampleFullAtS(sVal-d,new THREE.Vector3),b=sampleFullAtS(sVal+d,new THREE.Vector3);
out.set(b.x-a.x,0,b.z-a.z);
return out.lengthSq()>1e-9?out.normalize():out.set(0,0,1);
};

const pStart=latLngToXZ(cfg.bounds.startLat,cfg.bounds.startLng);
const pEnd=latLngToXZ(cfg.bounds.endLat,cfg.bounds.endLng);
const findNearestS=(x,z)=>{
let bestD=1e9,bestS=0;
for(let i=0;i<fullPts.length;i++){
const d=Math.hypot(fullPts[i].x-x,fullPts[i].z-z);
if(d<bestD){bestD=d;bestS=fullCum[i];}
}
return bestS;
};
const sStartFull=findNearestS(pStart.x,pStart.z);
const sEndFull=findNearestS(pEnd.x,pEnd.z);
const roadDir=sEndFull>=sStartFull?1:-1;
const totalLen=Math.abs(sEndFull-sStartFull);
if(totalLen<1.5)return null;

/* แปลงระยะตามความยาวตลาด s (0..totalLen) หรือ u (0..1) เป็นพิกัดบนแนวถนนจริง (รวมโซนภายนอก s < 0 และ s > totalLen) */
const sampleRoadS=(sLocal,out=new THREE.Vector3)=>sampleFullAtS(sStartFull+roadDir*sLocal,out);
const tangentRoadS=(sLocal,out=new THREE.Vector3)=>{
tangentFullAtS(sStartFull+roadDir*sLocal,out);
if(roadDir<0)out.negate();
return out;
};
const sampleAt=(u,out=new THREE.Vector3)=>sampleRoadS(Math.max(0,Math.min(1,u))*totalLen,out);
const tangentAt=(u,out=new THREE.Vector3)=>tangentRoadS(Math.max(0,Math.min(1,u))*totalLen,out);

const rwScale=Number.isFinite(p.roadWidthScale)?p.roadWidthScale:1.1;
const getElev=typeof p.getElevationAtXZ==="function"?p.getElevationAtXZ:null;
const groundY=(x,z)=>{
if(getElev){const y=getElev(x,z);if(Number.isFinite(y))return y+.004;}
return sampleAt(.5).y+.004;
};
const xform=(ox,oy,oz,cs,sn,lx,ly,lz)=>[ox+lx*cs+lz*sn,oy+ly,oz-lx*sn+lz*cs];

/* แยกสตรีมตัวสุ่ม 4 สายอิสระจาก Seed เดียวต่อการโหลดหน้า (ผัง / สินค้า / สี / พฤติกรรม) */
const baseSeed=getSessionSeed(p.testSeed);
const marketSalt=marketId.split("").reduce((a,c)=>((a<<5)-a+c.charCodeAt(0))|0,0)>>>0;
const seed=(baseSeed^marketSalt)>>>0;
const rngLayout=makeRng(seed,0x13579bdf);
const rngMerch=makeRng(seed,0x2468ace1);
const rngColor=makeRng(seed,0x9e3779b9);
const rngBehav=makeRng(seed,0x7f4a7c15);
const pick=(rng,arr)=>arr[Math.floor(rng()*arr.length)%arr.length];

/* 1. วางผัง 3 แถวหนาแน่นสมดุลซ้าย-กลาง-ขวา และตรวจฟุตปรินต์จริงแบบ OBB-SAT */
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
candidates.push({id:candidates.length,row:side<0?"left":"right",side,idx:i,u,s:u*totalLen,lat:side*edgeOff,x:sx,y:groundY(sx,sz),z:sz,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.21,hl:.21,used:!1});
}
/* แถวกลางกระจายต่อเนื่องเว้นช่องข้ามถนนทุก 5 ช่วงเพื่อให้ข้ามฝั่งได้ปลอดภัย */
if(i>=2&&i<=nSteps-2&&i%5!==3){
candidates.push({id:candidates.length,row:"center",side:i%2?1:-1,idx:i,u,s:u*totalLen,lat:0,x:pt.x,y:groundY(pt.x,pt.z),z:pt.z,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.20,hl:.20,used:!1});
}
}

const occupied=[];
const fitsFootprint=(box,pad=.008,ignore=null)=>{
if(!(box.hw>0&&box.hl>0&&Number.isFinite(box.x+box.z+box.hw+box.hl)))return!1;
for(let i=0;i<occupied.length;i++){
if(occupied[i]===ignore)continue;
if(!obbSeparated(box,occupied[i],pad))return!1;
}
return!0;
};
const makeStallBox=(st,struct)=>{
const b=structBounds(struct,st.row,-st.side);
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw);
const wp=xform(st.x,st.y,st.z,cs,sn,b.cx,0,b.cz);
return{x:wp[0],z:wp[2],hw:b.hw,hl:b.hl,physHw:b.physHw,physHl:b.physHl,rx:st.rx,rz:st.rz,tx:st.tx,tz:st.tz,u:st.u,s:st.s,lat:st.lat,tag:"stall",stall:st};
};

/* จองพื้นที่บ้านลมขยาย 1.9 เท่า (บังคับ 1 หลังสำหรับถนนคนเดินที่หัวหรือท้ายตลาด ไม่สุ่มตัดทิ้ง ไม่ย่อขนาด) */
let ballPit=null,playgroundOmittedReason=null,bpDisplacedSlots=0;
const BP_SCALE=1.9,BP_SIZE=.86*BP_SCALE,BP_RADIUS=.072*BP_SCALE,BP_HALF=.5*BP_SIZE,BP_OUTER=BP_HALF+.03;
const corridorHalf=edgeOff+.23;
const bpRequired=!!cfg.ballPitRequired;
const wantBallPit=typeof p.testBallPit==="boolean"?p.testBallPit:(bpRequired||(cfg.ballPitMax>0&&rngLayout()<(cfg.ballPitProb||0)));
if(wantBallPit){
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
const roadYaw=Math.atan2(tg.x,tg.z);
const bpYaw=roadYaw+(endIdx===0?-.5*Math.PI:.5*Math.PI);
const bpCs=Math.cos(bpYaw),bpSn=Math.sin(bpYaw);
const bpRx=bpCs,bpRz=-bpSn,bpTx=bpSn,bpTz=bpCs;
const bx=pt.x,bz=pt.z;
const bpBox={x:bx,z:bz,hw:BP_OUTER,hl:BP_OUTER,physHw:BP_OUTER,physHl:BP_OUTER,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uBp,s:uBp*totalLen,lat:0,tag:"ball_pit"};
const ex=bx+bpRx*(BP_OUTER+.21),ez=bz+bpRz*(BP_OUTER+.21);
const entryU=uBp+(endIdx===0?1:-1)*(BP_OUTER+.21)/totalLen;
const entryBox={x:ex,z:ez,hw:.20,hl:.42,physHw:.20,physHl:.42,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:entryU,s:entryU*totalLen,lat:0,tag:"bp_entry"};
if(uBp>.02&&uBp<.98&&fitsFootprint(bpBox,.015)){
const by=groundY(bx,bz);
ballPit={end:endIdx===0?"head":"tail",u:uBp,s:uBp*totalLen,side:0,lat:0,x:bx,y:by,z:bz,yaw:bpYaw,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,size:BP_SIZE,radius:BP_RADIUS,scale:BP_SCALE,theme:bpTheme,slotsConsumed:4,footprintSlotsEst:+(4*BP_SCALE*BP_SCALE).toFixed(2),box:bpBox,entryBox};
occupied.push(bpBox,entryBox);
for(const c of candidates){
if(!obbSeparated(c,bpBox,.02)||!obbSeparated(c,entryBox,.015)){c.used=!0;bpDisplacedSlots++;}
}
ballPit.displacedSlots=bpDisplacedSlots;
break;
}
}
if(!ballPit)playgroundOmittedReason="no_valid_end_clearance";
}
}
if(bpRequired&&!ballPit){
return{status:"BLOCKED",reason:playgroundOmittedReason||"required_playground_no_valid_site",root:null,update:()=>{},dispose:()=>{}};
}

/* จัดสรรโควตา 3 แถวสมดุลซ้าย-กลาง-ขวาทุกช่วงงบ (ยกเลิกเงื่อนไข centerQuota=0 เมื่อ <=32 แล้ว) */
const leftPool=candidates.filter(c=>c.row==="left"&&!c.used);
const rightPool=candidates.filter(c=>c.row==="right"&&!c.used);
const centerPool=candidates.filter(c=>c.row==="center"&&!c.used);
const totalUsableSlots=leftPool.length+rightPool.length+centerPool.length;
const normalTarget=Math.min(totalUsableSlots,Math.max(24,slotBudget-(ballPit?4:0)));
let remainingSlots=normalTarget;
const selectedStalls=[];
const trySelect=c=>{
if(!c||c.used||remainingSlots<=0)return!1;
const box={x:c.x,z:c.z,hw:c.hw,hl:c.hl,physHw:c.hw,physHl:c.hl,rx:c.rx,rz:c.rz,tx:c.tx,tz:c.tz,u:c.u,s:c.s,lat:c.lat,tag:"stall",stall:c};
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

/* แบ่งสัดส่วน 3 แถว: ซ้าย ~37%, ขวา ~37%, กลาง ~26% (อย่างน้อย 4 ร้านในแถวกลางเสมอ) */
const centerQuota=Math.min(centerPool.length,Math.max(4,Math.round(normalTarget*.26)));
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
/* ยึดหมุดหัว-ท้ายทั้งแถวซ้าย ขวา และกลางให้ตลาดเต็มความยาวถนน */
if(leftPool.length&&lCount<leftQuota&&trySelect(leftPool[0]))lCount++;
if(leftPool.length>1&&lCount<leftQuota&&trySelect(leftPool[leftPool.length-1]))lCount++;
if(rightPool.length&&rCount<rightQuota&&trySelect(rightPool[0]))rCount++;
if(rightPool.length>1&&rCount<rightQuota&&trySelect(rightPool[rightPool.length-1]))rCount++;
if(centerPool.length&&cCount<centerQuota&&trySelect(centerPool[0]))cCount++;
if(centerPool.length>1&&cCount<centerQuota&&trySelect(centerPool[centerPool.length-1]))cCount++;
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
let cand=pickLargestGap(p1)||pickLargestGap(p2)||pickLargestGap(centerPool);
if(!cand)break;
if(trySelect(cand)){if(cand.row==="left")lCount++;else if(cand.row==="right")rCount++;else cCount++;}else cand.used=!0;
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

/* คำนวณตำแหน่งร้านค้า/ลูกค้าที่แม่นยำและรหัส stallId คงที่ให้ทุกร้าน */
const marketFixtures=[];
for(let i=0;i<finalStalls.length;i++){
const st=finalStalls[i];
st.stallId=marketId+"_st_"+i;
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw),faceDir=-st.side;
const cOff=st.struct==="ground_tarp"?(.22*faceDir):st.struct==="cart"?(.20*faceDir):(.24*faceDir);
const cw=xform(st.x,st.y,st.z,cs,sn,cOff,0,0);
st.customerAnchor={x:cw[0],y:groundY(cw[0],cw[2]),z:cw[2],yaw:Math.atan2(st.x-cw[0],st.z-cw[2])};
}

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

/* บันทึกจุดหลอดไฟร้านค้าจริงลงใน marketFixtures สำหรับช่องแสงส่วนกลาง */
for(const st of finalStalls){
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw);
const ly=st.struct==="tent"?.345:st.struct==="umbrella"?.31:st.struct==="ground_tarp"?.042:.19;
const wp=xform(st.x,st.y,st.z,cs,sn,0,ly,0);
marketFixtures.push({id:st.stallId+"_lamp",x:wp[0],y:wp[1],z:wp[2],r:.42,alpha:.82,tint:[1,.78,.42]});
}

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

if(ballPit&&bpData){
const{bx,by,bz,cs,sn,hS,sc}=bpData;
for(const sx of[-1,1])for(const sz of[-1,1]){
const px=sx*(hS+.025),pz=sz*(hS+.025),poleH=.44*sc;
const wp=xform(bx,by,bz,cs,sn,px,poleH+.018,pz);
marketFixtures.push({id:marketId+"_bp_"+(sx>0?"p":"n")+(sz>0?"p":"n"),x:wp[0],y:wp[1],z:wp[2],r:.48,alpha:.9,tint:[1,.82,.48]});
}
}

/* จับคู่ vendorAnchor ที่สร้างจากโครงสร้างร้านค้าจริงเข้ากับ finalStalls 1:1 (100% Fixed Vendors) */
for(let i=0;i<finalStalls.length;i++){
const st=finalStalls[i];
const vs=vendorSpots[i]||null;
if(vs){
st.vendorAnchor={x:vs.x,y:vs.y,z:vs.z,yaw:vs.yaw,seated:!!vs.seated,stoolY:vs.stoolY||0,row:st.row,u:st.u,stallId:st.stallId};
}else{
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw),faceDir=-st.side;
const vw=xform(st.x,st.y,st.z,cs,sn,-.14*faceDir,0,0);
st.vendorAnchor={x:vw[0],y:groundY(vw[0],vw[2]),z:vw[2],yaw:Math.atan2(faceDir*cs,-faceDir*sn),seated:st.struct==="ground_tarp",stoolY:0,row:st.row,u:st.u,stallId:st.stallId};
}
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
const reviewMeta=cfg.reviewMeta?{...cfg.reviewMeta,name:dtx(cfg.reviewMeta.name),geoId:p.item?.id||cfg.reviewMeta.geoId}:null;
const mainMesh=makeBatch(solidPos,solidCol,matMain,6,"market-main");
if(mainMesh&&reviewMeta){
mainMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(mainMesh);ownedHoverables.push(mainMesh);}
}
const cableMesh=makeBatch(cablePos,cableCol,matMain,6,"market-cables");
const coarseMesh=makeBatch(coarsePos,coarseCol,matMain,6,"market-coarse");
if(coarseMesh){
coarseMesh.visible=!1;
if(reviewMeta){
coarseMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(coarseMesh);ownedHoverables.push(coarseMesh);}
}
}
const bulbMesh=makeBatch(bulbPos,bulbCol,matBulb,8,"market-bulbs");

/* การยุบเด้งของพื้นและผนังบ้านลมบน GPU (7-10% ของความหนาพื้นเป่าลมตามจำนวนเด็กภายใน 0-8 ฅน) */
const bpKidVecs=Array.from({length:8},()=>new THREE.Vector4(0,0,0,0));
const bounceUniforms={
uTime:{value:0},
uFloorBase:{value:ballPit?ballPit.y:0},
uFloorThick:{value:bpData?bpData.floorT:.095},
uCap:{value:0},
uWallFlex:{value:.015},
uKids:{value:bpKidVecs}
};
let bpWallMesh=null,bpBallNearMesh=null,bpBallMidMesh=null,matBp=null;
if(bpWallPos.length){
matBp=new THREE.MeshLambertMaterial({vertexColors:!0,flatShading:!0,emissive:"#ffcf86",emissiveIntensity:0,transparent:!0,opacity:0});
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

/* แสงอุ่นตกกระทบพื้น 2 ระดับ (Near/Mid รายร้าน และ Far รวมกลุ่ม) */
const glowMat=new THREE.ShaderMaterial({
transparent:!0,depthWrite:!1,uniforms:{uGain:{value:0}},
vertexShader:"varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
fragmentShader:"uniform float uGain;varying vec2 vUv;void main(){float d=length(vUv*2.-1.);float a=smoothstep(1.,0.,d);a=a*a*0.36*uGain;if(a<0.004)discard;gl_FragColor=vec4(1.0,0.82,0.48,a);}"
});
ownedMats.push(glowMat);
const buildGlowMesh=(pts,name)=>{
if(!pts.length)return null;
const pos=[],uv=[],idx=[];
for(let i=0;i<pts.length;i++){
const q=pts[i],r=q.r,b=i*4;
pos.push(q.x-r,q.y,q.z-r,q.x+r,q.y,q.z-r,q.x+r,q.y,q.z+r,q.x-r,q.y,q.z+r);
uv.push(0,0,1,0,1,1,0,1);
idx.push(b,b+2,b+1,b,b+3,b+2);
}
const g=new THREE.BufferGeometry;
g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
g.setIndex(idx);
ownedGeos.push(g);
const m=new THREE.Mesh(g,glowMat);
m.name=name;m.renderOrder=5;ownedMeshes.add(m);root.add(m);
return m;
};
const glowNearMesh=buildGlowMesh(glowLocalPts,"market-glow-near");
const glowFarPts=[];
const nCluster=Math.min(5,Math.max(2,Math.ceil(finalStalls.length/8)));
for(let k=0;k<nCluster;k++){
const u=.12+.76*(k/Math.max(1,nCluster-1));
const pt=sampleAt(u,new THREE.Vector3);
glowFarPts.push({x:pt.x,y:groundY(pt.x,pt.z)+.02,z:pt.z,r:1.05});
}
const glowFarMesh=buildGlowMesh(glowFarPts,"market-glow-far");
if(glowFarMesh)glowFarMesh.visible=!1;

/* ลงทะเบียนหลอดไฟจริงเข้าช่องแสงเฉพาะตลาดของ core/ระบบแสง.js (ไม่แตะไฟเมืองรวม) */
const unregMarketGlow=typeof p.lighting?.registerMarketGlow==="function"?p.lighting.registerMarketGlow(marketId,marketFixtures):null;

/* ควันปิ้งย่างบน GPU เฉพาะเมื่อมีร้านปิ้งย่างจริงในผัง */
let smokeMesh=null,smokeMat=null;
if(grillPts.length){
const sN=grillPts.length*2;
const sPos=new Float32Array(sN*3),sSeed=new Float32Array(sN);
for(let i=0;i<sN;i++){
const g=grillPts[i%grillPts.length];
sPos[i*3]=g.x;sPos[i*3+1]=g.y;sPos[i*3+2]=g.z;
sSeed[i]=rngBehav();
}
const sg=new THREE.BufferGeometry;
sg.setAttribute("position",new THREE.BufferAttribute(sPos,3));
sg.setAttribute("aSeed",new THREE.BufferAttribute(sSeed,1));
ownedGeos.push(sg);
smokeMat=new THREE.ShaderMaterial({
transparent:!0,depthWrite:!1,uniforms:{uTime:{value:0},uAlpha:{value:0}},
vertexShader:"attribute float aSeed;uniform float uTime;varying float vAge;void main(){float age=fract(uTime*0.26+aSeed);vAge=age;vec3 p=position;p.y+=age*0.58;p.x+=sin(uTime*1.3+aSeed*6.28)*0.07*age;p.z+=cos(uTime*1.1+aSeed*6.28)*0.06*age;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((10.0+16.0*age)/max(1.0,-mv.z),2.0,16.0);}",
fragmentShader:"uniform float uAlpha;varying float vAge;void main(){float d=length(gl_PointCoord-0.5)*2.;float a=smoothstep(1.,0.,d)*sin(vAge*3.14159)*0.34*uAlpha;if(a<0.01)discard;gl_FragColor=vec4(0.92,0.92,0.95,a);}"
});
ownedMats.push(smokeMat);
smokeMesh=new THREE.Points(sg,smokeMat);
smokeMesh.name="market-grill-smoke";smokeMesh.renderOrder=9;ownedMeshes.add(smokeMesh);root.add(smokeMesh);
}

/* คำนวณขอบเขตสิ่งกีดขวางภาคพื้นจริงและประตูเข้า-ออกสองทิศทางหัว-ท้าย (อิงตำแหน่งร้านค้าและบ้านลมสุดท้ายจริง) */
const groundObstacles=[];
let minObsS=totalLen,maxObsS=0;
for(let i=0;i<occupied.length;i++){
const o=occupied[i];
if(o.tag==="bp_entry")continue;
const hw=o.physHw??o.hw,hl=o.physHl??o.hl;
if(hw>0&&hl>0)groundObstacles.push({x:o.x,z:o.z,hw,hl,rx:o.rx,rz:o.rz,tx:o.tx,tz:o.tz,tag:o.tag,u:o.u,s:o.s??(o.u*totalLen)});
const obsS=o.s??(o.u*totalLen);
const halfAlong=o.tag==="ball_pit"?BP_OUTER:hl;
if(obsS-halfAlong<minObsS)minObsS=obsS-halfAlong;
if(obsS+halfAlong>maxObsS)maxObsS=obsS+halfAlong;
}
const headLastS=Math.max(0,minObsS);
const tailLastS=Math.min(totalLen,maxObsS);
const gateways={
head:{
id:"head",dir:1,lastObstacleS:headLastS,
safeTurnS:headLastS-.45,
fadeBoundaryS:headLastS-.48,
externalSpawnS:headLastS-1.05,
pointAtS:(s)=>sampleRoadS(s,new THREE.Vector3),
tangentAtS:(s)=>tangentRoadS(s,new THREE.Vector3)
},
tail:{
id:"tail",dir:-1,lastObstacleS:tailLastS,
safeTurnS:tailLastS+.45,
fadeBoundaryS:tailLastS+.48,
externalSpawnS:tailLastS+1.05,
pointAtS:(s)=>sampleRoadS(s,new THREE.Vector3),
tangentAtS:(s)=>tangentRoadS(s,new THREE.Vector3)
}
};

/* ตรวจการซ้อนทับจากกล่องเรขาคณิตสุดท้ายจริงทุกชิ้น */
let overlapCount=0;
for(let i=0;i<occupied.length;i++){
for(let j=i+1;j<occupied.length;j++){
if(!obbSeparated(occupied[i],occupied[j],0))overlapCount++;
}
}

/* คำนวณจุดศูนย์กลางและรัศมีขอบเขตสำหรับ Frustum Culling */
const centerPt=sampleAt(.5,new THREE.Vector3);
const boundCenter=new THREE.Vector3(centerPt.x,groundY(centerPt.x,centerPt.z)+.5,centerPt.z);
const boundRadius=Math.max(3.5,.58*totalLen+2.4);

const rowCounts={
left:finalStalls.filter(s=>s.row==="left").length,
center:finalStalls.filter(s=>s.row==="center").length,
right:finalStalls.filter(s=>s.row==="right").length
};
const structCounts={};
for(const s of finalStalls)structCounts[s.struct]=(structCounts[s.struct]||0)+1;

/* อัปเดตความเข้มแสงและ LOD เรขาคณิตจากค่าส่วนกลางจริง (ไม่มีการทับค่า night=1 เอง) */
function resolveCentralGain(lightParam){
if(typeof p.lighting?.marketGain==="function")return Math.max(0,Math.min(1,p.lighting.marketGain()));
if(typeof p.lightingGain==="function")return Math.max(0,Math.min(1,p.lightingGain()));
if(Number.isFinite(lightParam))return Math.max(0,Math.min(1,lightParam));
if(Number.isFinite(p.light?.g))return Math.max(0,Math.min(1,p.light.g));
return 0;
}
function applyVisualState(openAlpha,centralGain,lodTier,simTime){
root.visible=openAlpha>.01;
const effLight=Math.max(0,Math.min(1,centralGain))*openAlpha;
matMain.opacity=openAlpha;
matMain.emissiveIntensity=.38*effLight;
if(matBp){matBp.opacity=openAlpha;matBp.emissiveIntensity=.28*effLight;}
matBulb.opacity=effLight;
glowMat.uniforms.uGain.value=effLight;
if(typeof p.lighting?.setMarketGlowGain==="function")p.lighting.setMarketGlowGain(marketId,openAlpha);
if(smokeMat){smokeMat.uniforms.uTime.value=simTime;smokeMat.uniforms.uAlpha.value=openAlpha*(lodTier<2?1:0);}
if(mainMesh)mainMesh.visible=lodTier<2;
if(cableMesh)cableMesh.visible=lodTier===0;
if(coarseMesh)coarseMesh.visible=lodTier>=2;
if(bpWallMesh)bpWallMesh.visible=lodTier<2;
if(bpBallNearMesh)bpBallNearMesh.visible=lodTier===0;
if(bpBallMidMesh)bpBallMidMesh.visible=lodTier===1;
if(glowNearMesh)glowNearMesh.visible=lodTier<2&&effLight>.01;
if(glowFarMesh)glowFarMesh.visible=lodTier>=2&&effLight>.01;
if(smokeMesh)smokeMesh.visible=lodTier<2&&openAlpha>.05;
if(bulbMesh)bulbMesh.visible=effLight>.01;
return effLight;
}

/* คืนทรัพยากรเฉพาะที่ตลาดนี้สร้างขึ้นเท่านั้น (ไม่แตะทรัพยากรกลางหรือแลนด์มาร์กอื่น) */
let disposed=!1;
function dispose(){
if(disposed)return;
disposed=!0;
if(unregMarketGlow)try{unregMarketGlow();}catch{}
else if(typeof p.lighting?.unregisterMarketGlow==="function")try{p.lighting.unregisterMarketGlow(marketId);}catch{}
if(Array.isArray(p.hoverables)){
for(const h of ownedHoverables){const idx=p.hoverables.indexOf(h);if(idx>=0)p.hoverables.splice(idx,1);}
}
for(const g of ownedGeos)try{g.dispose();}catch{}
for(const m of ownedMats)try{m.dispose();}catch{}
root.removeFromParent();
}

parent.add(root);

const stats={
status:"READY",
marketId,seed,slotBudget,normalTarget,totalUsableSlots,
bpDisplacedSlots,
actualStalls:finalStalls.length,
rowCounts,structCounts,
hasBallPit:!!ballPit,
ballPitEnd:ballPit?.end||null,
ballPitTheme:ballPit?.theme||null,
ballPitScale:ballPit?.scale||0,
ballPitSize:ballPit?.size||0,
ballPitRadius:ballPit?.radius||0,
playgroundOmittedReason,
fixtureCount:marketFixtures.length,
publicStreetLamps:0,
overlapCount,
totalLen:+totalLen.toFixed(4),
headLastS:+headLastS.toFixed(4),
tailLastS:+tailLastS.toFixed(4),
startXZ:[+sampleAt(0).x.toFixed(3),+sampleAt(0).z.toFixed(3)],
endXZ:[+sampleAt(1).x.toFixed(3),+sampleAt(1).z.toFixed(3)]
};

return{
status:"READY",
marketId,root,seed,rngBehav,
totalLen,rwScale,edgeOff,
sampleAt,tangentAt,sampleRoadS,tangentRoadS,groundY,xform,
finalStalls,occupied,groundObstacles,gateways,
ballPit,bpData,bpKidVecs,bounceUniforms,
marketFixtures,boundCenter,boundRadius,
stats,
resolveCentralGain,
applyVisualState,
dispose
};
}
