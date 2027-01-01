import{BALL_PIT_MOTION,applyBallPitMotion,HALL_TURBINE_MOTION}from"./ระบบแอนิเมชั่น.js";
import{LIGHTING_MARKET as _LM}from"./ระบบแสง.js";
import{HUMAN_BODY_ENVELOPE}from"./ระบบผู้คน.js";
/* การแบ่งช่วงตลาดส่วนกลาง 3 โซน (Single Source of Truth สำหรับการประเมินจุดวางบ้านลมริมถนน) */
export const MARKET_ZONE_SEGMENTS=Object.freeze([
 {id:"head",uMin:.05,uMax:.35},
 {id:"middle",uMin:.35,uMax:.65},
 {id:"tail",uMin:.65,uMax:.95}
]);
/* อ่านเฉพาะสามเหลี่ยมในบริเวณตลาด ไม่เขียนทับเมชถนน ตลิ่ง หรือท่า */
export function marketSurface(THREE,road,land,ports,line,start,end,water,piers,inland=false){
 if(!road||!land||(!inland&&!ports?.length)||!line.length)return null;
 const key=(x,z)=>x+z*65536,grid=new Map,V=new THREE.Vector3;
 const minX=Math.min(start.x,end.x)-4,maxX=Math.max(start.x,end.x)+4,minZ=Math.min(start.z,end.z)-4,maxZ=Math.max(start.z,end.z)+4;
 // ประกอบสำเนาจาก parent โดยไม่สั่งอัปเดตเมทริกซ์ของวัตถุที่ล็อก
 function readWorld(node){
  const out=new THREE.Matrix4,local=new THREE.Matrix4;
  for(let m=node;m;m=m.parent){
   if(!m.matrixWorldAutoUpdate&&m.matrixWorldAutoUpdate!==undefined)return out.premultiply(m.matrixWorld);
   out.premultiply(m.matrixAutoUpdate?local.compose(m.position,m.quaternion,m.scale):m.matrix);
  }
  return out
 }
 function add(mesh,street){
  const matrix=readWorld(mesh);
  const geo=mesh.geometry,a=geo.attributes.position,idx=geo.index?.array;
  const p=new Float64Array(a.count*3);
  for(let i=0;i<a.count;i++)V.fromBufferAttribute(a,i).applyMatrix4(matrix).toArray(p,3*i);

  for(let i=0,n=idx?idx.length:a.count;i<n;i+=3){
   const j=3*(idx?idx[i]:i),k=3*(idx?idx[i+1]:i+1),l=3*(idx?idx[i+2]:i+2);
   const x=p[j],y=p[j+1],z=p[j+2],x1=p[k],z1=p[k+2],x2=p[l],z2=p[l+2];
   const lX=Math.min(x,x1,x2),hX=Math.max(x,x1,x2),lZ=Math.min(z,z1,z2),hZ=Math.max(z,z1,z2);
   if(lX>maxX||lZ>maxZ||hX<minX||hZ<minZ)continue;
   const D=(x1-x)*(z2-z)-(x2-x)*(z1-z);
   if(Math.abs(D)<1e-12)continue;
   const tri={x,y,z,x1,z1,x2,z2,ax:(z2-z)/D,az:(x-x2)/D,bx:(z-z1)/D,bz:(x1-x)/D,dy:p[k+1]-y,ey:p[l+1]-y,street};
   for(let X=Math.floor(lX);X<=hX;X++)for(let Z=Math.floor(lZ);Z<=hZ;Z++){
    const id=key(X,Z);if(!grid.has(id))grid.set(id,[]);grid.get(id).push(tri);
   }
  }
 }
 add(road,true);add(land,false);
 function height(x,z,roadOnly=false){
  const q=grid.get(key(Math.floor(x),Math.floor(z)));if(!q)return NaN;
  for(let i=0;i<q.length;i++){
   const t=q[i];if(roadOnly&&!t.street)break;
   const dx=x-t.x,dz=z-t.z,a=t.ax*dx+t.az*dz,b=t.bx*dx+t.bz*dz;
   if(a>=-1e-6&&b>=-1e-6&&a+b<=1.000001)return t.y+a*t.dy+b*t.ey;
  }
  return NaN;
 }
 function mouth(){
  let best=null;
  for(const port of ports){
   if(!port?.point||!port.walk?.length)continue;
   const d=port.walk.at(-1)[0],center=port.point(d,0);
   if(center.x<minX||center.x>maxX||center.z<minZ||center.z>maxZ)continue;
   const cs=Math.cos(port.angle),sn=Math.sin(port.angle);
   /* อ่านขอบบนของปากทางจริง รวมจุดหักของพื้นทางลาด คัดกลุ่มจากตำแหน่งโป๊ะ */
   const origin=port.point(0,0),points=[];
   let anchor=null;
   for(const g of piers?.children||[]){
    const m=readWorld(g).elements;
    if(Math.hypot(m[12]-origin.x,m[14]-origin.z)<.001){if(anchor)return null;anchor=g}
   }
   if(!anchor)return null;
   for(const m of anchor.children){
    const a=m.geometry?.attributes?.position;
    if(!a||m.isInstancedMesh||m.material?.map)continue;
    const transform=readWorld(m);
    for(let j=0;j<a.count;j++){
     V.fromBufferAttribute(a,j).applyMatrix4(transform);
     const dx=V.x-center.x,dz=V.z-center.z;
     if(Math.abs(dx*cs-dz*sn)>.10)continue;
     const w=dx*sn+dz*cs;
     const q=points.find(p=>Math.abs(p.w-w)<1e-5);
     if(q){if(V.y>q.y){q.y=V.y;q.x=V.x;q.z=V.z}}
     else points.push({x:V.x,y:V.y,z:V.z,w});
    }
   }
   points.sort((a,b)=>a.w-b.w);
   if(points.length<3||!points.some(p=>Math.abs(p.w)<1e-4)||points[0].w>=0||points.at(-1).w<=0)return null;
   if(best)return null;
   best={points,center,cs,sn};
  }
  return best;
 }
 // ค่าสูงสุดของหน้าสามเหลี่ยมบนพื้นที่ตัด อยู่ที่จุดยอดหรือจุดตัดขอบเท่านั้น
 function supportPeak(bx,bz,c,s,r){
  const seen=new Set,reach=r*Math.SQRT2;
  let peak=-Infinity;
  function sample(x,z){const y=height(x,z);if(Number.isFinite(y))peak=Math.max(peak,y)}
  for(const i of[-r,r])for(const j of[-r,r])sample(bx+c*i+s*j,bz-s*i+c*j);
  function edge(ax,az,ex,ez){
   const x=c*(ax-bx)-s*(az-bz),z=s*(ax-bx)+c*(az-bz),u=c*(ex-ax)-s*(ez-az),v=s*(ex-ax)+c*(ez-az);
   if(Math.abs(x)<=r&&Math.abs(z)<=r)sample(ax,az);
   for(let k=-1;k<=1;k+=2){
    const a=(k*r-x)/u,b=(k*r-z)/v;
    if(a>0&&a<1&&Math.abs(z+a*v)<=r)sample(ax+(ex-ax)*a,az+(ez-az)*a);
    if(b>0&&b<1&&Math.abs(x+b*u)<=r)sample(ax+(ex-ax)*b,az+(ez-az)*b);
   }
  }
  for(let i=Math.floor(bx-reach);i<=bx+reach;i++)for(let j=Math.floor(bz-reach);j<=bz+reach;j++){
   const row=grid.get(key(i,j));if(!row)continue;
   for(const t of row){
    if(seen.has(t))continue;seen.add(t);
    edge(t.x,t.z,t.x1,t.z1);edge(t.x1,t.z1,t.x2,t.z2);edge(t.x2,t.z2,t.x,t.z);
   }
  }
  return peak;
 }
 return {height,water,mouth:inland?null:mouth(),supportPeak};
}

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
/* หมายเลขจากรายการสินค้าที่เลือก ใช้ร่วมกันทุกตลาด ชนิดเดิมยังเป็นตัวกำหนดหมวดและพื้นที่ */
export const MARKET_PRODUCTS=Object.freeze([
 [1,"tarp_veg","ผักสวนครัว"],[3,"chili_eggplant","พริกและมะเขือ"],[4,"mushrooms","เห็ดพื้นบ้าน"],
 [6,"phulae","สับปะรดภูแล"],[7,"banana_coconut","กล้วยและมะพร้าว"],[8,"watermelon","แตงโม"],
 [9,"orange_mango","ส้มและมะม่วง"],[10,"fruit","ผลไม้รวม"],[15,"local_sweets","ขนมไทยหลากสี"],
 [17,"herbal_drink","น้ำผลไม้และน้ำสมุนไพร"],[19,"prepared_food","อาหารปรุงสำเร็จ"],
 [20,"snack_bags","ขนมถุงหลากสี"],[21,"fresh_fish","ปลาน้ำจืด"],[22,"dried_fish","ปลาแห้ง"],
 [25,"eggs","ไข่ไก่และไข่เป็ด"],[28,"spices","พริกแห้งและเครื่องเทศ"],[30,"pickles","อาหารหมักดอง"],
 [33,"jeans","กางเกงยีนส์",2],[35,"clothes","เสื้อผ้ามือสอง",3],[37,"winter","เสื้อกันหนาว",3],
 [40,"bags_hats","กระเป๋าผ้าและหมวก"],[41,"woven_bamboo","เครื่องจักสาน"],[44,"flowers","ดอกไม้สด"],
 [45,"plants","ต้นกล้าและไม้กระถาง"],[49,"plasticware","ของใช้พลาสติก"]
].map(([id,key,name,racks=0])=>Object.freeze({id,key,name,racks})));
const productByKey=new Map(MARKET_PRODUCTS.map(p=>[p.key,p]));
/* สลับเฉพาะสินค้าซ้ำในหมวดที่วางได้ รักษาร้านแรกของแต่ละชนิด ตู้ป๊อบคอร์น เตา และรถไอศกรีม */
const productVariants={
 local_produce:["tarp_veg","chili_eggplant","mushrooms","phulae","banana_coconut","watermelon","orange_mango","fruit","fresh_fish","dried_fish","eggs","spices","pickles"],
 food:["prepared_food","pickles","spices"],snacks:["snack_bags","local_sweets"],
 drinks:["banana_coconut","herbal_drink"],clothing:["bags_hats"],
 community:["plasticware","bags_hats","woven_bamboo","plants","flowers"]
};
const rackStyles=MARKET_PRODUCTS.filter(p=>p.racks);
/* จำนวนครั้งที่แม่แบบเดิมอ่านลำดับสีร่วม เก็บจังหวะสำหรับเต็นท์ ร่ม และบ้านลมถัดไป */
const colorSteps={tarp_veg:30,fruit:6,fresh_fish:5,eggs:0,local_sweets:5,herbal_drink:5,
 coconut:5,bagged_curry:10,clothes:5,shoes:10,woven_bamboo:3,flowers:5,plants:3,household:3};
function assignMarketProducts(stalls,seed){
 const rng=makeRng(seed,0x39ca1317),seen=new Set,choices=new Map;
 const garments=shuffle(rng,rackStyles);
 let rail=0;
 for(const st of stalls){
  const key=st.product;
  st.baseProduct=key;
  if(key==="clothes"){
   // รักษาแผงก้อมและโต๊ะบังคับริมทางไว้ให้กระเป๋าและหมวก ราวผ้าใช้พื้นที่จองเดิม
   if(st.forceStruct||st.struct==="tarp"||st.struct==="table")st.product="bags_hats";
   else{
    st.reservedTent=st.struct==="tent";
    st.struct="rack";
    st.product=garments[rail++%garments.length].key;
   }
  }else if(seen.has(key)&&key in colorSteps){
   let variants=choices.get(st.group);
   if(!variants?.length){
    variants=shuffle(rng,productVariants[st.group]||[]).sort((a,b)=>Number(seen.has(b))-Number(seen.has(a)));
    choices.set(st.group,variants);
   }
   if(variants.length)st.product=variants.pop();
  }
  seen.add(st.product);
  st.template=productByKey.get(st.product)||null;
 }
}

/* ริมถนนจากคู่ vertex ของผิวที่วาดจริง เลือกด้านด้วยจุดอ้างอิงบนแผนที่ */
export function marketCurb(p,name,sidePoint,offset=Infinity){
 const mesh=p.marketSurface?.(name)?.road,attr=mesh?.geometry?.attributes?.position;
 const line=p.marketLine?.(name);
 if(!line?.length||!attr||attr.count!==2*line.length)return [];
 const inset=HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin+HUMAN_BODY_ENVELOPE.softMargin;
 let best=Infinity,side=1;
 for(let i=0;i<line.length;i++){
  const q=line[i],dx=sidePoint.x-q.x,dz=sidePoint.z-q.z,d=dx*dx+dz*dz;
  if(d<best){
   best=d;
   side=dx*(attr.getX(i*2)+mesh.position.x-q.x)+dz*(attr.getZ(i*2)+mesh.position.z-q.z)>=0?1:-1;
  }
 }
 return line.map((q,i)=>{
  const dx=attr.getX(i*2)+mesh.position.x-q.x,dz=attr.getZ(i*2)+mesh.position.z-q.z;
  const width=Math.hypot(dx,dz);
  const f=side*Math.max(0,Math.min(width-inset,offset))/(width||1);
  return {x:q.x+dx*f,y:q.y+(attr.getY(i*2)+mesh.position.y-q.y)*f,z:q.z+dz*f};
 });
}
export function closestCurb(line,node){
 let shortest=Infinity,join=null;
 for(let j=1;j<line.length;j++){
  const l=line[j-1],r=line[j],dx=r.x-l.x,dz=r.z-l.z;
  const t=Math.max(0,Math.min(1,((node.x-l.x)*dx+(node.z-l.z)*dz)/(dx*dx+dz*dz||1)));
  const x=l.x+dx*t,z=l.z+dz*t,d=Math.hypot(node.x-x,node.z-z);
  if(d<shortest){shortest=d;join={x,z,y:l.y+(r.y-l.y)*t,index:j-1+t}}
 }
 return join;
}
export function buildMarketCore(cfg,p={}){
const THREE=p.THREE,parent=p.group||p.monumentGroup;
if(!THREE||!parent||!cfg||!cfg.implement)return null;
const dtx=typeof p.dtx==="function"?p.dtx:s=>s;
const marketId=cfg.id||"market";
const root=new THREE.Group;
root.name=cfg.rootName||marketId;
root.visible=!1;
const latLngToXZ=typeof p.latLngToXZ==="function"?p.latLngToXZ:null;
/* ตัวแปรผังตลาดร่วมและตัวจับคู่ธีมบ้านลมประจำเซสชัน */
const rwScale=Number.isFinite(p.roadWidthScale)?p.roadWidthScale:1.1,blocked=e=>({status:"BLOCKED",reason:e,root:null}),baseSeed=getSessionSeed(p.testSeed),marketSalt=marketId.split("").reduce((e,t)=>(e<<5)-e+t.charCodeAt(0)|0,0)>>>0,seed=(baseSeed^marketSalt)>>>0,rngLayout=makeRng(seed,0x13579bdf),rngMerch=makeRng(seed,0x2468ace1),rngColor=makeRng(seed,0x9e3779b9),rngBehav=makeRng(seed,0x7f4a7c15),rngGroup=makeRng(seed,0x053b28a1),pick=(e,t)=>t[Math.floor(e()*t.length)%t.length];
const sessionTheme=BALL_PIT_THEMES.includes(p.testBallPitTheme)?p.testBallPitTheme:getSessionBallPitTheme(marketId,baseSeed);
let totalLen=0,edgeOff=.62*rwScale,depth=1,stretch=1,groundY=null,sampleRoadS=null,tangentRoadS=null,sampleAt=null,tangentAt=null,gap=null,gaps=[],occupied=[],candidates=[],selectedStalls=[],ballPit=null,playgroundOmittedReason=null,bpDisplacedSlots=0,bpEndAudit=null,sixZoneAudit=null,crossingClip=null,metersPerUnit=34.85,minSpanM=0,slotBudget=0,normalTarget=0,totalUsableSlots=0,areaWalkGraph=null,hallSpec=null,fitsFootprint=null,makeStallBox=null;
const BP_SCALE=1.9,BP_SIZE=.86*BP_SCALE,BP_RADIUS=.072*BP_SCALE,BP_HALF=.5*BP_SIZE,BP_OUTER=BP_HALF+.03,xform=(e,t,r,n,o,a,s,i)=>[e+a*n+i*o*stretch,t+s,r-a*o+i*n*stretch];
const [minShops,maxShops]=cfg.stallRange||[30,50];
slotBudget=Number.isFinite(p.testSlotBudget)?Math.max(minShops,Math.min(maxShops,Math.round(p.testSlotBudget))):minShops+Math.floor(rngLayout()*(maxShops-minShops+1));
if("area_b_plot"===cfg.layoutMode){
/* โหมดผังพื้นที่กระชับ: อ่านขอบถนนและลำต้นไม้จริงจากระบบส่วนกลาง (Read-only) หันหน้าทุกร้านและบ้านลมออกถนนฝั่งซ้าย และสร้างกราฟทางเดินใหม่จากพื้นที่ว่างจริง */
const anc=cfg.roadAnchor,polyLL=cfg.boundaryPolygon;
if(!anc||!Array.isArray(polyLL)||polyLL.length<4)return blocked("BLOCKED_KLONGTHOM_BOUNDARY");
const pA=latLngToXZ(anc.startLat,anc.startLng),pB=latLngToXZ(anc.endLat,anc.endLng);
const dxA=pB.x-pA.x,dzA=pB.z-pA.z;
totalLen=Math.hypot(dxA,dzA);
if(totalLen<2)return blocked("BLOCKED_KLONGTHOM_BOUNDARY");
const etx=dxA/totalLen,etz=dzA/totalLen;
/* คำนวณเวกเตอร์เข้าแปลง (ตะวันออก) และออกถนน (ตะวันตก) จากจุดศูนย์กลางโพลีกอนจริง */
const polyXZ=polyLL.map(([la,ln])=>latLngToXZ(la,ln));
let pcx=0,pcz=0;for(const pt of polyXZ){pcx+=pt.x;pcz+=pt.z}pcx/=polyXZ.length;pcz/=polyXZ.length;
let esx=-etz,esz=etx;
if((pcx-pA.x)*esx+(pcz-pA.z)*esz<0){esx=-esx;esz=-esz}
const outX=-esx,outZ=-esz;
/* มุม yaw ของแผงร้านค้า (แกนบริการท้องถิ่นคือ -X เมื่อ side=+1 ซึ่งตรงกับ (-esx,-esz) = หันออกถนนฝั่งซ้ายพอดี) */
const stallYaw=Math.atan2(etx,etz),stCs=Math.cos(stallYaw),stSn=Math.sin(stallYaw);
/* มุม yaw ของบ้านลม (แกนทางเข้าและสไลเดอร์ท้องถิ่นคือ +X ซึ่งตรงกับ (cos, -sin) = (-esx,-esz) = หันออกถนนฝั่งซ้ายพอดี) */
const bpYawWest=Math.atan2(esz,-esx),bpCsW=Math.cos(bpYawWest),bpSnW=Math.sin(bpYawWest);
const pRefM=latLngToXZ(anc.startLat+.001,anc.startLng);
const refDistU=Math.hypot(pRefM.x-pA.x,pRefM.z-pA.z);
metersPerUnit=refDistU>1e-6?111.32/refDistU:34.85;
const toW=(a,s)=>({x:pA.x+etx*a+esx*s,z:pA.z+etz*a+esz*s});
const toLocal=(wx,wz)=>{const rx=wx-pA.x,rz=wz-pA.z;return{a:rx*etx+rz*etz,s:rx*esx+rz*esz}};
groundY=(x,z)=>{const h=typeof p.getElevationAtXZ==="function"?p.getElevationAtXZ(x,z):typeof p.sampleRepairedTerrain==="function"?p.sampleRepairedTerrain(x,z)*(p.scaleY||6.5):2.5;return Number.isFinite(h)?h:2.5};
const waterLvl=Number.isFinite(p.marketSurface?.()?.water)?p.marketSurface().water:1.04;
sampleRoadS=(sL,out=new THREE.Vector3)=>{const w=toW(sL,.22);return out.set(w.x,groundY(w.x,w.z),w.z)};
tangentRoadS=(sL,out=new THREE.Vector3)=>out.set(etx,0,etz);
sampleAt=(u,out=new THREE.Vector3)=>sampleRoadS(Math.max(0,Math.min(1,u))*totalLen,out);
tangentAt=(u,out=new THREE.Vector3)=>out.set(etx,0,etz);

/* แคชพื้นที่แบบสถิตครั้งเดียวตอนสร้างตลาด: โพลีกอน, ลำต้นไม้จริง (Read-only), และสามเหลี่ยมถนนจริง */
let minX=1e9,maxX=-1e9,minZ=1e9,maxZ=-1e9,polyArea=0;
for(let i=0;i<polyXZ.length;i++){
const a=polyXZ[i],b=polyXZ[(i+1)%polyXZ.length];
polyArea+=a.x*b.z-b.x*a.z;
if(a.x<minX)minX=a.x;if(a.x>maxX)maxX=a.x;if(a.z<minZ)minZ=a.z;if(a.z>maxZ)maxZ=a.z;
}
polyArea=Math.abs(polyArea)*.5;
if(polyArea<4)return blocked("BLOCKED_KLONGTHOM_BOUNDARY");
const ptInPoly=(x,z)=>{let inside=!1;for(let i=0,j=polyXZ.length-1;i<polyXZ.length;j=i++){const xi=polyXZ[i].x,zi=polyXZ[i].z,xj=polyXZ[j].x,zj=polyXZ[j].z;if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/((zj-zi)||1e-9)+xi))inside=!inside}return inside};
const segX=(ax,az,bx,bz,cx,cz,dx,dz)=>{const ccw=(p1x,p1z,p2x,p2z,p3x,p3z)=>(p3z-p1z)*(p2x-p1x)-(p2z-p1z)*(p3x-p1x);const d1=ccw(ax,az,bx,bz,cx,cz),d2=ccw(ax,az,bx,bz,dx,dz),d3=ccw(cx,cz,dx,dz,ax,az),d4=ccw(cx,cz,dx,dz,bx,bz);return((d1>1e-7&&d2<-1e-7)||(d1<-1e-7&&d2>1e-7))&&((d3>1e-7&&d4<-1e-7)||(d3<-1e-7&&d4>1e-7))};
const boxCorners=b=>[[b.x+b.rx*b.hw+b.tx*b.hl,b.z+b.rz*b.hw+b.tz*b.hl],[b.x-b.rx*b.hw+b.tx*b.hl,b.z-b.rz*b.hw+b.tz*b.hl],[b.x-b.rx*b.hw-b.tx*b.hl,b.z-b.rz*b.hw-b.tz*b.hl],[b.x+b.rx*b.hw-b.tx*b.hl,b.z+b.rz*b.hw-b.tz*b.hl]];
const boxInPoly=b=>{const cs=boxCorners(b);for(let i=0;i<4;i++)if(!ptInPoly(cs[i][0],cs[i][1]))return!1;for(let i=0;i<4;i++){const c1=cs[i],c2=cs[(i+1)&3];for(let j=0;j<polyXZ.length;j++){const p1=polyXZ[j],p2=polyXZ[(j+1)%polyXZ.length];if(segX(c1[0],c1[1],c2[0],c2[1],p1.x,p1.z,p2.x,p2.z))return!1}}return!0};

/* อ่านข้อมูลลำต้นไม้จริงจากระบบต้นไม้ส่วนกลาง (Read-only) หากยังไม่พร้อมให้ระงับการสร้างตลาด */
const treeClearU=Number.isFinite(cfg.treeClearanceU)?cfg.treeClearanceU:1;
const treeTrunks=[],roadTris=[];
if(p.scene){
p.scene.updateMatrixWorld(!0);
const m4=new THREE.Matrix4,vp=new THREE.Vector3,vq=new THREE.Quaternion,vs=new THREE.Vector3;
const vA=new THREE.Vector3,vB=new THREE.Vector3,vC=new THREE.Vector3;
p.scene.traverse(obj=>{
if(obj.isInstancedMesh&&obj.geometry?.type==="CylinderGeometry"&&obj.count>100){
obj.geometry.computeBoundingBox();
const bb=obj.geometry.boundingBox;
const baseRad=bb?Math.max(Math.abs(bb.max.x),Math.abs(bb.min.x),Math.abs(bb.max.z),Math.abs(bb.min.z)):1;
for(let i=0;i<obj.count;i++){
obj.getMatrixAt(i,m4);m4.premultiply(obj.matrixWorld);m4.decompose(vp,vq,vs);
if(vp.x<minX-3.2||vp.x>maxX+3.2||vp.z<minZ-3.2||vp.z>maxZ+3.2)continue;
const rad=Math.max(vs.x,vs.z)*baseRad;
if(rad<.075)continue;
const dup=treeTrunks.find(t=>Math.hypot(t.x-vp.x,t.z-vp.z)<.45);
if(dup){if(rad>dup.r){dup.r=rad;dup.x=vp.x;dup.z=vp.z}}else treeTrunks.push({x:vp.x,z:vp.z,r:rad});
}
}else if(obj.isMesh&&!obj.isInstancedMesh&&!(obj.name&&obj.name.startsWith("market-"))){
const col=obj.material?.color?.getHex?.();
if(col===0xa3a7aa||col===0x777b80){
const pos=obj.geometry?.attributes?.position;if(!pos)return;
const idx=obj.geometry.index,nT=idx?idx.count/3:pos.count/3;
for(let t=0;t<nT;t++){
const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2;
vA.fromBufferAttribute(pos,i0).applyMatrix4(obj.matrixWorld);
vB.fromBufferAttribute(pos,i1).applyMatrix4(obj.matrixWorld);
vC.fromBufferAttribute(pos,i2).applyMatrix4(obj.matrixWorld);
const mx=(vA.x+vB.x+vC.x)/3,mz=(vA.z+vB.z+vC.z)/3;
if(mx>=minX-2&&mx<=maxX+2&&mz>=minZ-2&&mz<=maxZ+2)roadTris.push([vA.x,vA.z,vB.x,vB.z,vC.x,vC.z]);
}
}
}
});
}
if(!treeTrunks.length)return blocked("BLOCKED_VEGETATION_UNREADY");

/* ตัดหน้าตัดแนวถนนจริงด้วยสมการเส้นตัดขอบสามเหลี่ยมถนนทุกชิ้นที่ระยะ a (ไม่ใช่แค่จุดยอด) */
const sampleRoadEdgeS=a=>{
let bestS=0;
for(const t of roadTris){
const p0=toLocal(t[0],t[1]),p1=toLocal(t[2],t[3]),p2=toLocal(t[4],t[5]);
const pts=[p0,p1,p2];
for(let e=0;e<3;e++){
const u=pts[e],v=pts[(e+1)%3];
if((u.a<=a&&v.a>=a)||(v.a<=a&&u.a>=a)){
const da=v.a-u.a;
const frac=Math.abs(da)>1e-6?(a-u.a)/da:.5;
const si=u.s+(v.s-u.s)*frac;
if(si>=-.30&&si<=.30&&si>bestS)bestS=si;
}
}
}
return bestS;
};

const distBoxToPt=(b,px,pz)=>{const dx=px-b.x,dz=pz-b.z,lu=dx*b.rx+dz*b.rz,lv=dx*b.tx+dz*b.tz;const cu=Math.max(-b.hw,Math.min(b.hw,lu)),cv=Math.max(-b.hl,Math.min(b.hl,lv));return Math.hypot(lu-cu,lv-cv)};
const clearOfTrees=(b,extra=treeClearU)=>{for(const tr of treeTrunks){if(distBoxToPt(b,tr.x,tr.z)<tr.r+extra-1e-6)return!1}return!0};
const minTreeClearanceOf=b=>{let best=1e9;for(const tr of treeTrunks){const d=distBoxToPt(b,tr.x,tr.z)-tr.r;if(d<best)best=d}return best};
const ptInTri=(px,pz,t)=>{const d1=(px-t[2])*(t[1]-t[3])-(t[0]-t[2])*(pz-t[3]),d2=(px-t[4])*(t[3]-t[5])-(t[2]-t[4])*(pz-t[5]),d3=(px-t[0])*(t[5]-t[1])-(t[4]-t[0])*(pz-t[1]);return!(((d1<0)||(d2<0)||(d3<0))&&((d1>0)||(d2>0)||(d3>0)))};
const hitsRoad=b=>{if(!roadTris.length)return!1;const cs=boxCorners(b);for(const t of roadTris){for(let i=0;i<4;i++)if(ptInTri(cs[i][0],cs[i][1],t))return!0;if(ptInTri(b.x,b.z,t))return!0}return!1};
const dryBox=b=>{const cs=boxCorners(b);for(let i=0;i<4;i++)if(groundY(cs[i][0],cs[i][1])<=waterLvl+.14)return!1;return groundY(b.x,b.z)>waterLvl+.14};

makeStallBox=(st,sc)=>{const sb=structBounds(sc,depth);return{x:st.x,z:st.z,rx:st.rx,rz:st.rz,tx:st.tx,tz:st.tz,hw:sb.hw,hl:sb.hl}};
fitsFootprint=(box,pad=.008,ignore=null)=>{
if(!boxInPoly(box)||hitsRoad(box)||!dryBox(box)||!clearOfTrees(box,treeClearU))return!1;
for(const o of occupied)if(o!==ignore&&!obbSeparated(box,o,pad))return!1;
return!0;
};

/* ทดลองจัดวางตลาดกระชับ (20-30 แผง) โดยสลับปลายบ้านลมอัตโนมัติหากฝั่งแรกจุไม่ถึง 20 แผง */
const minStalls=Array.isArray(cfg.stallRange)?cfg.stallRange[0]:20;
const maxStalls=Array.isArray(cfg.stallRange)?cfg.stallRange[1]:30;
const bpTheme=sessionTheme;
const bpOrder=rngLayout()<.5
?[{end:"right",a:4.45,s:4.02},{end:"left",a:3.15,s:2.18}]
:[{end:"left",a:3.15,s:2.18},{end:"right",a:4.45,s:4.02}];
/* ช่องเดินเข้าสู่ด้านใน 3 ช่อง (ตลอดแนวหน้าตลาด, หางยื่นด้านใต้ 3 ล็อกอยู่ช่วง a=5.65..6.85) */
const openAs=[1.48,3.45,5.15],openHalf=.28;
const inOpening=a=>openAs.some(oa=>Math.abs(a-oa)<openHalf);
const frontAs=[.38,.90,1.95,2.45,2.95,3.95,4.45,5.75,6.22,6.68];
const innerRowS=[1.28,2.08,2.88,3.68,4.48];
const innerAs=[.45,.95,1.95,2.45,2.95,3.95,4.45,4.95];

let chosenPack=null;
for(const bpTry of bpOrder){
occupied=[];
ballPit=null;
const wpB=toW(bpTry.a,bpTry.s);
const bpRx=bpCsW,bpRz=-bpSnW,bpTx=bpSnW,bpTz=bpCsW;
const bpBox={x:wpB.x,z:wpB.z,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,hw:BP_OUTER+.04,hl:BP_OUTER+.04};
const entryBox={x:wpB.x+bpRx*(BP_OUTER+.30),z:wpB.z+bpRz*(BP_OUTER+.30),rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,hw:.22,hl:.34};
if(!fitsFootprint(bpBox,.02)||!fitsFootprint(entryBox,.02))continue;
ballPit={end:bpTry.end,u:bpTry.a/totalLen,s:bpTry.a,side:1,lat:bpTry.s,x:wpB.x,y:groundY(wpB.x,wpB.z),z:wpB.z,yaw:bpYawWest,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,size:BP_SIZE,radius:BP_RADIUS,scale:BP_SCALE,theme:bpTheme,box:bpBox,entryBox};
occupied.push(bpBox);occupied.push(entryBox);

let rejTree=0,rejPoly=0,rejRoad=0;
const frontPool=[];
for(let i=0;i<frontAs.length;i++){
const a=frontAs[i];if(inOpening(a))continue;
const edgeS=sampleRoadEdgeS(a),sPos=edgeS+.24,wp=toW(a,sPos);
/* side:+1 + yaw=atan2(etx,etz) ทำให้หน้าร้านหันออกถนนฝั่งซ้าย (-esx,-esz) ทุกแผง */
const st={id:0,u:a/totalLen,s:a,row:"center",side:1,lat:sPos,x:wp.x,y:groundY(wp.x,wp.z),z:wp.z,rx:stCs,rz:-stSn,tx:stSn,tz:stCs,yaw:stallYaw,isFrontage:!0,isSouthTail:a>=5.5,forceStruct:"tarp",box:null};
st.box=makeStallBox(st,"tarp");
if(!boxInPoly(st.box)){rejPoly++;continue}
if(hitsRoad(st.box)){rejRoad++;continue}
if(!clearOfTrees(st.box,treeClearU)){rejTree++;continue}
if(fitsFootprint(st.box,.012))frontPool.push(st);
}
const targetTables=Math.max(1,Math.round(frontPool.length*(cfg.frontage?.tableRatio||.2)));
for(let i=0,tCnt=0;i<frontPool.length&&tCnt<targetTables;i++){
const idx=(i*3+1)%frontPool.length;
const tb=makeStallBox(frontPool[idx],"table");
if(fitsFootprint(tb,.012)){frontPool[idx].forceStruct="table";frontPool[idx].box=tb;tCnt++}
}
const innerPool=[];
for(let r=0;r<innerRowS.length;r++){
const sPos=innerRowS[r];
for(let ci=0;ci<innerAs.length;ci++){
const a=innerAs[ci];if(inOpening(a))continue;
const wp=toW(a,sPos);
/* แผงด้านในทั้ง 5 แถวหันหน้าไปทางถนนฝั่งซ้ายเหมือนกันทุกแผง (forward dot outwardNormal >= 0.99) */
const st={id:0,u:a/totalLen,s:a,row:r%2===0?"left":"right",innerRow:r+1,side:1,lat:sPos,x:wp.x,y:groundY(wp.x,wp.z),z:wp.z,rx:stCs,rz:-stSn,tx:stSn,tz:stCs,yaw:stallYaw,isFrontage:!1,box:null};
st.box=makeStallBox(st,"tent");
if(!boxInPoly(st.box)){rejPoly++;continue}
if(hitsRoad(st.box)){rejRoad++;continue}
if(!clearOfTrees(st.box,treeClearU)){rejTree++;continue}
if(fitsFootprint(st.box,.012))innerPool.push(st);
}
}
const usable=frontPool.length+innerPool.length;
if(usable>=minStalls){
chosenPack={ballPit,occupied:[...occupied],frontPool,innerPool,rej:{tree:rejTree,poly:rejPoly,road:rejRoad}};
break;
}
}
if(!chosenPack)return blocked("BLOCKED_KLONGTHOM_CAPACITY");
ballPit=chosenPack.ballPit;
occupied=chosenPack.occupied;
const {frontPool,innerPool}=chosenPack;
totalUsableSlots=frontPool.length+innerPool.length;
normalTarget=Math.min(totalUsableSlots,Math.max(minStalls,Math.min(maxStalls,slotBudget)));
selectedStalls=[];
for(const st of frontPool){if(selectedStalls.length>=normalTarget)break;if(fitsFootprint(st.box,.012)){occupied.push(st.box);selectedStalls.push(st)}}
const shInner=shuffle(rngLayout,innerPool);
for(const st of shInner){if(selectedStalls.length>=normalTarget)break;if(fitsFootprint(st.box,.012)){occupied.push(st.box);selectedStalls.push(st)}}
if(selectedStalls.length<minStalls)return blocked("BLOCKED_KLONGTHOM_CAPACITY");
for(let i=0;i<selectedStalls.length;i++)selectedStalls[i].id=i;
candidates=[...frontPool,...innerPool];

/* สร้างกราฟทางเดินใหม่ทั้งหมดจากพื้นที่ว่างจริงหลังวางร้านค้า บ้านลม และต้นไม้ */
const pedRad=.14;
const ptWalkClear=(x,z)=>{
if(groundY(x,z)<=waterLvl+.14)return!1;
for(const tr of treeTrunks)if(Math.hypot(x-tr.x,z-tr.z)<tr.r+pedRad+.06)return!1;
for(const ob of occupied)if(distBoxToPt(ob,x,z)<pedRad+.02)return!1;
return!0;
};
const segWalkClear=(ax,az,bx,bz)=>{
const d=Math.hypot(bx-ax,bz-az),steps=Math.max(2,Math.ceil(d/.14));
for(let i=1;i<steps;i++){const t=i/steps;if(!ptWalkClear(ax+(bx-ax)*t,az+(bz-az)*t))return!1}
return!0;
};
const gNodes=[];
const addN=(a,s,tag)=>{
const w=toW(a,s);let wx=w.x,wz=w.z;
if(!ptWalkClear(wx,wz)){
const offs=[[0,.16],[0,-.16],[.16,0],[-.16,0],[.22,.22],[-.22,.22],[.22,-.22],[-.22,-.22]];
let ok=!1;
for(const [da,ds] of offs){const w2=toW(a+da,s+ds);if(ptWalkClear(w2.x,w2.z)){wx=w2.x;wz=w2.z;ok=!0;break}}
if(!ok&&tag!=="gate_left"&&tag!=="gate_right")return-1;
}
const id=gNodes.length;gNodes.push({id,x:wx,z:wz,a,s,tag,adj:[]});return id;
};
const linkN=(i,j)=>{
if(i<0||j<0||i===j)return!1;
const a=gNodes[i],b=gNodes[j];
if(a.adj.includes(j))return!0;
if(segWalkClear(a.x,a.z,b.x,b.z)){a.adj.push(j);b.adj.push(i);return!0}
const mx=(a.x+b.x)*.5,mz=(a.z+b.z)*.5,dx=b.x-a.x,dz=b.z-a.z,dl=Math.hypot(dx,dz)||1,px=-dz/dl,pz=dx/dl;
for(const off of [.28,-.28,.48,-.48]){
const dx2=mx+px*off,dz2=mz+pz*off;
if(ptWalkClear(dx2,dz2)&&segWalkClear(a.x,a.z,dx2,dz2)&&segWalkClear(dx2,dz2,b.x,b.z)){
const mid=gNodes.length,lc=toLocal(dx2,dz2);gNodes.push({id:mid,x:dx2,z:dz2,a:lc.a,s:lc.s,tag:"detour",adj:[i,j]});
a.adj.push(mid);b.adj.push(mid);return!0;
}
}
return!1;
};
/* ประตูถนนซ้าย (เหนือ) และขวา (ใต้) เชื่อมเฉพาะถนนฝั่งตะวันตกเท่านั้น */
const gLeft=addN(.06,.78,"gate_left"),gRight=addN(totalLen-.06,.78,"gate_right");
const fAs=[.75,1.48,2.45,3.45,4.45,5.15,6.05];
const fIds=fAs.map(a=>addN(a,.78,"front"));
const chain=[gLeft,...fIds.filter(x=>x>=0),gRight];
for(let i=0;i<chain.length-1;i++)linkN(chain[i],chain[i+1]);
const laneS=[1.68,2.48,3.28,4.08,4.82];
const openIdx=[fIds[1],fIds[3],fIds[5]];
const gridIds=[];
for(let li=0;li<laneS.length;li++){
const row=[];
for(let oi=0;oi<openAs.length;oi++)row.push(addN(openAs[oi],laneS[li],"aisle"));
gridIds.push(row);
for(let oi=0;oi<row.length-1;oi++)linkN(row[oi],row[oi+1]);
}
for(let oi=0;oi<openAs.length;oi++){
linkN(openIdx[oi],gridIds[0][oi]);
for(let li=0;li<laneS.length-1;li++)linkN(gridIds[li][oi],gridIds[li+1][oi]);
}
const bpEntLc=toLocal(ballPit.entryBox.x,ballPit.entryBox.z);
const bpNode=addN(bpEntLc.a,bpEntLc.s,"ballpit");
if(bpNode>=0){
const near=gNodes.filter(n=>n.id!==bpNode&&n.tag!=="gate_left"&&n.tag!=="gate_right").sort((u,v)=>Math.hypot(u.x-gNodes[bpNode].x,u.z-gNodes[bpNode].z)-Math.hypot(v.x-gNodes[bpNode].x,v.z-gNodes[bpNode].z));
for(let k=0;k<Math.min(4,near.length);k++)if(linkN(bpNode,near[k].id))break;
}
/* ตัดโหนดที่แยกตัวออก แล้วตรวจ BFS จากทั้งสองประตูให้ถึงทุกโหนดที่คงอยู่ */
const bfs=src=>{const v=new Set([src]),q=[src];while(q.length){const u=q.shift();for(const w of gNodes[u].adj)if(!v.has(w)){v.add(w);q.push(w)}}return v};
const reachL=bfs(gLeft),reachR=bfs(gRight);
const kept=gNodes.filter(n=>reachL.has(n.id)&&reachR.has(n.id));
const idMap=new Map(kept.map((n,idx)=>[n.id,idx]));
const cleanNodes=kept.map((n,idx)=>({...n,id:idx,adj:n.adj.filter(j=>idMap.has(j)).map(j=>idMap.get(j))}));
const fwdDotStall=+((-stCs)*outX+(stSn)*outZ).toFixed(4);
const fwdDotBp=+(bpCsW*outX+(-bpSnW)*outZ).toFixed(4);
areaWalkGraph={nodes:cleanNodes,gates:[idMap.get(gLeft),idMap.get(gRight)],connectedFromBoth:reachL.has(gRight)&&reachR.has(gLeft),reachableCount:cleanNodes.length,polyArea:+polyArea.toFixed(2),treeTrunks,minTreeClearance:+Math.min(...selectedStalls.map(s=>minTreeClearanceOf(s.box)),minTreeClearanceOf(ballPit.box)).toFixed(3),fwdDotStall,fwdDotBp,rejected:chosenPack.rej};
if(!areaWalkGraph.connectedFromBoth||cleanNodes.length<8)return blocked("BLOCKED_KLONGTHOM_GRAPH");
/* ทางเข้าออกคลองถมผูกกับเส้นกึ่งกลางถนนที่โหลดจริง ใช้จุดเปิดหน้าแถวเดิม
   จุดบนกราฟเป็นทางเดินเท่านั้น ไม่สร้างถนนหรือเปลี่ยนขอบแปลง */
const access=p.marketLine?.(cfg.accessRoadName);
const street=marketCurb(p,access?.length>1?cfg.accessRoadName:"ถนนสาย 2",cleanNodes[idMap.get(openIdx[0])]||cleanNodes[0]);
const roadGates=[];
if(street?.length>1)for(const id of [openIdx[0],openIdx[2],openIdx[1],gLeft,gRight]){
 if(roadGates.length===2)break;
 const node=cleanNodes[idMap.get(id)];
 if(!node)continue;
 const join=closestCurb(street,node);
 if(!join||Math.hypot(node.x-join.x,node.z-join.z)>2||!ptWalkClear(join.x,join.z)||!segWalkClear(node.x,node.z,join.x,join.z))continue;
 const k=cleanNodes.length;
 cleanNodes.push({...join,...toLocal(join.x,join.z),id:k,tag:roadGates.length?"gate_right":"gate_left",adj:[node.id],road:true});
 node.adj.push(k);roadGates.push(k);
}
areaWalkGraph.gates=roadGates;
areaWalkGraph.reachableCount=cleanNodes.length;

}else if("roadside_hall"===cfg.layoutMode){
/* โหมดตลาดริมถนนพร้อมอาคารเชื่อม 2 ส่วน (หน้า 1:1 หลังคาเตี้ย + หลัก 3:4 จั่วตามยาวฝั่งใต้ถนนพหลโยธิน): อ่านเส้นถนน-ทางแยก-ระดับดินจาก Core จริงทั้งหมด */
if(!latLngToXZ||!cfg.pin)return blocked("BLOCKED_HALL_PIN");
const pinXZ=latLngToXZ(cfg.pin.lat,cfg.pin.lng);
const pRefM=latLngToXZ(cfg.pin.lat+.001,cfg.pin.lng);
const refDistU=Math.hypot(pRefM.x-pinXZ.x,pRefM.z-pinXZ.z);
if(!(refDistU>1e-6))return blocked("BLOCKED_UNVERIFIED_METRE_SCALE");
metersPerUnit=111.32/refDistU;
/* F4: อ่านเส้นถนนพหลโยธินและถนนตัดผ่านทั้งสองแยกจาก marketLine ของ Core จริง (ไม่ใช้พิกัดแยก hardcode) */
const rawLine=p.marketLine?.(cfg.roadName);
const segNames=Array.isArray(cfg.roadSegment)&&cfg.roadSegment.length>=2?cfg.roadSegment:[];
const readCrossLine=nm=>{
 if(!nm)return null;
 const direct=p.marketLine?.(nm);
 if(direct?.length>=2)return direct;
 if(nm.includes("1129"))return p.marketLine?.("1129");
 return null;
};
const crossA=readCrossLine(segNames[0]),crossB=readCrossLine(segNames[1]);
if(!rawLine?.length||rawLine.length<2||!crossA?.length||!crossB?.length)return blocked("BLOCKED_HALL_ROAD_LINE");
const findRoadJunction=(mainPts,crossPts)=>{
 let bestD=1e9,bestPt=null,bestIdx=0;
 for(let i=0;i<mainPts.length;i++){
  const mp=mainPts[i];
  for(let j=0;j<crossPts.length;j++){
   const cp=crossPts[j],d=Math.hypot(mp.x-cp.x,mp.z-cp.z);
   if(d<bestD){bestD=d;bestPt={x:mp.x,z:mp.z};bestIdx=i;}
  }
 }
 return bestD<.8?{pt:bestPt,idx:bestIdx,dist:bestD}:null;
};
const jA=findRoadJunction(rawLine,crossA),jB=findRoadJunction(rawLine,crossB);
if(!jA||!jB)return blocked("BLOCKED_HALL_ROAD_JUNCTIONS");
const segA=jA.pt,segB=jB.pt;
const rdx=segB.x-segA.x,rdz=segB.z-segA.z,roadSegLen=Math.hypot(rdx,rdz);
if(roadSegLen<6)return blocked("BLOCKED_HALL_ROAD_SPAN");
const etx=rdx/roadSegLen,etz=rdz/roadSegLen;
/* ตรวจความเบี่ยงเบนระหว่าง chord กับ polyline จริงตลอดช่วงถนนที่ใช้งาน */
let maxChordDev=0;
const idxLo=Math.min(jA.idx,jB.idx),idxHi=Math.max(jA.idx,jB.idx);
for(let i=idxLo;i<=idxHi;i++){
 const pt=rawLine[i],dev=Math.abs((pt.x-segA.x)*(-etz)+(pt.z-segA.z)*etx);
 if(dev>maxChordDev)maxChordDev=dev;
}
/* เวกเตอร์ตั้งฉากฝั่งถนนตาม roadSide และฝั่งเดียวกับหมุด */
let esx=-etz,esz=etx;
if((pinXZ.x-segA.x)*esx+(pinXZ.z-segA.z)*esz<0){esx=-esx;esz=-esz;}
const sPin=(pinXZ.x-segA.x)*etx+(pinXZ.z-segA.z)*etz;
/* ค่าตัวละครและระยะสวนทางปลอดภัยจาก HUMAN_BODY_ENVELOPE จริง */
const pedBodyW=2*HUMAN_BODY_ENVELOPE.standing.hx*HUMAN_BODY_ENVELOPE.marketMaxScale;
const pedSweptD=2*HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale;
const minOpposingPassW=2*pedBodyW+HUMAN_BODY_ENVELOPE.hardMargin+2*HUMAN_BODY_ENVELOPE.softMargin;
const minSweptOpposingW=2*pedSweptD+HUMAN_BODY_ENVELOPE.hardMargin+2*HUMAN_BODY_ENVELOPE.softMargin;
/* F4: อ่านความกว้างถนนจริงจากเมชถนนใน marketSurface ก่อน หากไม่มีจึงใช้สัดส่วนถนนสายรองตาม rwScale */
let roadHalfW=NaN;
const roadMesh=p.marketSurface?.(cfg.roadName)?.road;
const roadPosAttr=roadMesh?.geometry?.attributes?.position;
if(roadPosAttr&&roadPosAttr.count>=2){
 let bestD=1e9;
 for(let i=0;i+1<roadPosAttr.count;i+=2){
  const x0=roadPosAttr.getX(i)+roadMesh.position.x,z0=roadPosAttr.getZ(i)+roadMesh.position.z;
  const x1=roadPosAttr.getX(i+1)+roadMesh.position.x,z1=roadPosAttr.getZ(i+1)+roadMesh.position.z;
  const mx=.5*(x0+x1),mz=.5*(z0+z1),d=Math.hypot(mx-pinXZ.x,mz-pinXZ.z);
  if(d<bestD){bestD=d;roadHalfW=.5*Math.hypot(x1-x0,z1-z0);}
 }
}
if(!Number.isFinite(roadHalfW)||roadHalfW<.2)roadHalfW=.54*rwScale;
/* F4: คำนวณ pitch และ stallEnvHw จาก structBounds จริงของ Market Core */
const tentSpec=structBounds("tent","left",1);
const stallEnvHw=tentSpec.physHw??tentSpec.hw;
const pitch=+(2*(tentSpec.physHl??tentSpec.hl)+.05).toFixed(4);
const slotsPerRow=10,doorStart=4,doorEnd=5;
const stallSpanU=(slotsPerRow-1)*pitch;
const uturnPadU=+((tentSpec.physHl??tentSpec.hl)+HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin+HUMAN_BODY_ENVELOPE.softMargin+.18).toFixed(4);
totalLen=stallSpanU+2*uturnPadU;
const startS=Math.max(1.2,Math.min(roadSegLen-totalLen-1.2,sPin-.5*totalLen));
const endS=startS+totalLen;
const westClearU=startS,eastClearU=roadSegLen-endS;
if(westClearU<1.0||eastClearU<1.0)return blocked("BLOCKED_INTERSECTION_CLEARANCE");
const originX=segA.x+etx*startS,originZ=segA.z+etz*startS;
const toW=(a,s)=>({x:originX+etx*a+esx*s,z:originZ+etz*a+esz*s});
/* F4: อ่านระดับ Land จริงจาก Core เท่านั้น (ไม่ใช้ค่า fallback 2.5) */
const rawTerrainY=(x,z)=>{
 if(typeof p.getElevationAtXZ==="function")return p.getElevationAtXZ(x,z);
 if(typeof p.sampleRepairedTerrain==="function")return p.sampleRepairedTerrain(x,z)*(p.scaleY||6.5);
 return NaN;
};
if(!Number.isFinite(rawTerrainY(pinXZ.x,pinXZ.z)))return blocked("BLOCKED_HALL_TERRAIN");
/* กระชับทางเดินกลางให้ใกล้เป้าหมาย aisleTargetU (0.41u) โดยยังผ่านเกณฑ์สวนทาง swept envelope จริง และไม่ล้ำเลนรถ */
const aisleTarget=Number.isFinite(cfg.aisleTargetU)?cfg.aisleTargetU:.41;
const aisleClearU=+Math.max(aisleTarget,minSweptOpposingW).toFixed(4);
const walkEnvR0=HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin;
const vendorStandR=HUMAN_BODY_ENVELOPE.standing.hx*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin;
const sRoadReturn=+(roadHalfW-maxChordDev-walkEnvR0-HUMAN_BODY_ENVELOPE.softMargin).toFixed(4);
/* S2: ขยับแถวแรกชิดขอบถนนพหลโยธินที่สุดโดยไม่ให้ฐานแผง สินค้า หรือแม่ค้าล้ำผิวถนน (ชายร่มเกยขอบถนนได้ตาม clearance จริง) */
const sRow1=+(roadHalfW+maxChordDev+Math.max(stallEnvHw,.168+vendorStandR)).toFixed(4);
const sRow1Front=sRow1+stallEnvHw;
const sRow2Front=sRow1Front+aisleClearU;
const sAisle=+(0.5*(sRow1Front+sRow2Front)).toFixed(4);
const sRow2=+(sRow2Front+stallEnvHw).toFixed(4);
const sRow2Back=sRow2+stallEnvHw;
/* S3: อาคารเชื่อม 2 ส่วนตั้งฉากแนวถนน: ส่วนหน้า 16:9 (หลังคาเตี้ย) + อาคารหลัก 3:4 (จั่วตามยาวทอดลึกเข้าด้านหลัง) */
const bldgCenterA=.5*totalLen;
const doorHalfW=pitch;
const sFrontStart=+(sRow2Back+.08).toFixed(4);
const frontWidth=+(5*pitch).toFixed(4);
const frontRatioCfg=cfg.building?.front?.ratio;
const frontDepth=Array.isArray(frontRatioCfg)&&frontRatioCfg[0]>0&&frontRatioCfg[1]>0?+(frontWidth*frontRatioCfg[1]/frontRatioCfg[0]).toFixed(4):+(frontWidth*9/16).toFixed(4);
const sMainStart=+(sFrontStart+frontDepth).toFixed(4);
const mainWidth=+(6*pitch).toFixed(4);
const mainDepth=+(mainWidth*4/3).toFixed(4);
const sMainBack=+(sMainStart+mainDepth).toFixed(4);
const portalHalfW=pitch;
const frontOpenHalfW=Math.max(portalHalfW,.5*frontWidth-.14);
const frontWallH=.56,frontEaveH=.58,frontBackH=.70;
const mainEaveH=.76,mainRidgeH=1.24;
/* ตรวจระดับ Land จริงทุกมุม ขอบ จุดรองรับภายใน และประตูทางเข้าครั้งเดียวตอนสร้าง */
const terrainSamples=[];
const sampleFootprint=(w,s0,s1)=>{
 for(const fa of[-.5,-.25,0,.25,.5])for(const fs of[0,.25,.5,.75,1]){
  const pt=toW(bldgCenterA+fa*w,s0+fs*(s1-s0));
  const h=rawTerrainY(pt.x,pt.z);
  if(Number.isFinite(h))terrainSamples.push(h);
 }
};
sampleFootprint(frontWidth,sFrontStart,sMainStart);
sampleFootprint(mainWidth,sMainStart,sMainBack);
const rampLen=.22;
const portalOutPt=toW(bldgCenterA,sFrontStart-rampLen);
const portalOutY=rawTerrainY(portalOutPt.x,portalOutPt.z);
const rearOutPt=toW(bldgCenterA,sMainBack+rampLen);
const rearDoorLandY=rawTerrainY(rearOutPt.x,rearOutPt.z);
if(Number.isFinite(portalOutY))terrainSamples.push(portalOutY);
if(Number.isFinite(rearDoorLandY))terrainSamples.push(rearDoorLandY);
if(!terrainSamples.length||!Number.isFinite(portalOutY)||!Number.isFinite(rearDoorLandY))return blocked("BLOCKED_HALL_TERRAIN");
const minTerrainY=Math.min(...terrainSamples),maxTerrainY=Math.max(...terrainSamples);
const floorClearance=.045;
const floorTopY=maxTerrainY+floorClearance;
const skirtBottomY=minTerrainY-.28;
const rampStartY=portalOutY+.008;
/* F1: ตัวอ่านระดับพื้นเดินเฉพาะ hall จาก geometry พื้นอาคารและทางลาดจริง (floorTopY ในอาคาร, interpolated ramp บนทางลาด, rawTerrainY ภายนอก) */
const rim=marketCurb(p,cfg.roadName,toW(bldgCenterA,sRow1));
const roadLevels=(rim.length?rim:rawLine).slice(idxLo,idxHi+1).map(pt=>({a:(pt.x-originX)*etx+(pt.z-originZ)*etz,y:pt.y})).sort((a,b)=>a.a-b.a);
const hallWalkY=(x,z)=>{
 const dx=x-originX,dz=z-originZ;
 const a=dx*etx+dz*etz,s=dx*esx+dz*esz;
 if(s<sRow1&&s>=-roadHalfW&&a>=roadLevels[0].a&&a<=roadLevels[roadLevels.length-1].a){
  for(let i=1;i<roadLevels.length;i++){
   const l=roadLevels[i-1],r=roadLevels[i];
   if(r.a<a)continue;
   const y=l.y+(r.y-l.y)*(a-l.a)/(r.a-l.a||1);
   return s<=roadHalfW?y:y+(rawTerrainY(x,z)-y)*(s-roadHalfW)/(sRow1-roadHalfW);
  }
 }
 const da=Math.abs(a-bldgCenterA);
 if(s>=sFrontStart&&s<=sMainStart&&da<=.5*frontWidth+.03)return floorTopY;
 if(s>=sMainStart&&s<=sMainBack&&da<=.5*mainWidth+.03)return floorTopY;
 if(s>=sFrontStart-rampLen&&s<sFrontStart&&da<=frontOpenHalfW+.05){
  const t=Math.max(0,Math.min(1,(s-(sFrontStart-rampLen))/rampLen));
  return rampStartY+(floorTopY-rampStartY)*t;
 }
 return rawTerrainY(x,z);
};
groundY=hallWalkY;
sampleRoadS=(sL,out=new THREE.Vector3)=>{const w=toW(sL,sAisle);return out.set(w.x,groundY(w.x,w.z),w.z);};
tangentRoadS=(sL,out=new THREE.Vector3)=>out.set(etx,0,etz);
sampleAt=(u,out=new THREE.Vector3)=>sampleRoadS(Math.max(0,Math.min(1,u))*totalLen,out);
tangentAt=(u,out=new THREE.Vector3)=>out.set(etx,0,etz);
edgeOff=1.9;
const stallYaw=Math.atan2(etx,etz),stCs=Math.cos(stallYaw),stSn=Math.sin(stallYaw);
const rxVec=stCs,rzVec=-stSn,txVec=stSn,tzVec=stCs;
const axisSign=(rxVec*esx+rzVec*esz)>=0?1:-1;
makeStallBox=(st,struct)=>{
 const b=structBounds(struct,st.row,-st.side);
 const hw=b.physHw??b.hw,hl=b.physHl??b.hl;
 const bx=st.x+st.rx*b.cx+st.tx*b.cz,bz=st.z+st.rz*b.cx+st.tz*b.cz;
 return{x:bx,z:bz,rx:st.rx,rz:st.rz,tx:st.tx,tz:st.tz,hw,hl,u:st.u,s:st.s,side:st.side,row:st.row,tag:st.isInterior?"interior_stall":"stall"};
};
/* สิ่งกีดขวางผนังอาคารทั้ง 2 ส่วน (เปิดหน้าส่วนหน้า เชื่อมประตูภายใน ไม่มีทางออกด้านข้างและด้านหลัง) */
const pushWallBox=(aC,sC,hwS,hlA,tag="building_wall")=>{
 const wc=toW(aC,sC);
 occupied.push({x:wc.x,z:wc.z,rx:esx,rz:esz,tx:etx,tz:etz,hw:hwS,hl:hlA,s:aC,u:aC/totalLen,side:1,row:"building",tag});
};
for(const sd of[-1,1])pushWallBox(bldgCenterA+sd*(.5*frontWidth-.05),sFrontStart+.5*frontDepth,.5*frontDepth-.04,.05);
const jWingW=.5*mainWidth-portalHalfW;
if(jWingW>.04){
 for(const sd of[-1,1])pushWallBox(bldgCenterA+sd*(portalHalfW+.5*jWingW),sMainStart+.05,.05,.5*jWingW);
}
for(const sd of[-1,1])pushWallBox(bldgCenterA+sd*(.5*mainWidth-.05),sMainStart+.5*mainDepth,.5*mainDepth-.04,.05);
pushWallBox(bldgCenterA,sMainBack-.05,.05,.5*mainWidth);
fitsFootprint=(box,pad=.01,ignore=null)=>{
 for(const o of occupied){if(o===ignore)continue;if(!obbSeparated(box,o,pad))return!1;}
 return!0;
};
/* สร้างล็อกแผงภายนอก 2 แถวคงที่ 16 แผง (8 แผง/แถว เว้นช่องทางเข้ากลาง 2 ล็อก/แถว) */
const row1NightTents=new Set([0,2,6,8,9]);
const row1GoldenTents=new Set([0,9]);
const row1MorningTents=new Set([0]);
const row1Umbs=new Set([1,3,7]);
const row2Umbs=new Set([1,7]);
const hallPeriodCounts={morning:{tent:0,umbrella:0,tarp:0},golden:{tent:0,umbrella:0,tarp:0},night:{tent:0,umbrella:0,tarp:0}};
for(let i=0;i<slotsPerRow;i++){
 if(i>=doorStart&&i<=doorEnd)continue;
 const a=uturnPadU+i*pitch;
 const w1=toW(a,sRow1),side1=-axisSign;
 const st1={id:selectedStalls.length,slotIdx:i,row:"left",side:side1,isFrontRow:!0,u:a/totalLen,s:a,lat:sRow1,x:w1.x,y:groundY(w1.x,w1.z),z:w1.z,yaw:stallYaw,rx:rxVec,rz:rzVec,tx:txVec,tz:tzVec,hw:stallEnvHw,hl:tentSpec.hl,used:!0};
 const p1={
  morning:row1MorningTents.has(i)?"tent":row1Umbs.has(i)?"umbrella":"tarp",
  golden:row1GoldenTents.has(i)?"tent":row1Umbs.has(i)?"umbrella":"tarp",
  night:row1NightTents.has(i)?"tent":row1Umbs.has(i)?"umbrella":"tarp"
 };
 st1.periodStructs=p1;st1.forceStruct=p1.morning;
 const b1=makeStallBox(st1,"tent");
 if(fitsFootprint(b1,.008)){st1.box=b1;occupied.push(b1);selectedStalls.push(st1);for(const k of["morning","golden","night"])hallPeriodCounts[k][p1[k]]++;}
 const w2=toW(a,sRow2),side2=axisSign;
 const st2={id:selectedStalls.length,slotIdx:i,row:"right",side:side2,isFrontRow:!1,u:a/totalLen,s:a,lat:sRow2,x:w2.x,y:groundY(w2.x,w2.z),z:w2.z,yaw:stallYaw,rx:rxVec,rz:rzVec,tx:txVec,tz:tzVec,hw:stallEnvHw,hl:tentSpec.hl,used:!0};
 const p2={
  morning:row2Umbs.has(i)?"umbrella":"tarp",
  golden:row2Umbs.has(i)?"umbrella":"tarp",
  night:row2Umbs.has(i)?"umbrella":"tarp"
 };
 st2.periodStructs=p2;st2.forceStruct=p2.morning;
 const b2=makeStallBox(st2,"tent");
 if(fitsFootprint(b2,.008)){st2.box=b2;occupied.push(b2);selectedStalls.push(st2);for(const k of["morning","golden","night"])hallPeriodCounts[k][p2[k]]++;}
}
totalUsableSlots=selectedStalls.length;
normalTarget=selectedStalls.length;
if(selectedStalls.length<minShops||selectedStalls.length>maxShops)return blocked("BLOCKED_HALL_STALL_COUNT");
/* แผงภายในอาคารจากแม่แบบกลางจริง (table จาก Market Core) วางเฉพาะพื้นที่เหลือข้างทางเดินกลาง */
const interiorStalls=[];
const intYaw=Math.atan2(esx,esz),intCs=Math.cos(intYaw),intSn=Math.sin(intYaw);
const intRx=intCs,intRz=-intSn,intTx=intSn,intTz=intCs;
const intAxisSign=(intRx*etx+intRz*etz)>=0?1:-1;
const placeInteriorBay=(bayName,sStart,sEnd,volW,countPerSide,structType,innerOffset=null)=>{
 const sb=structBounds(structType,"left",1);
 const bayDepth=sEnd-sStart;
 const endPad=Math.min(.38,Math.max(sb.hl+.03,((bayDepth-countPerSide*2*sb.hl)/(countPerSide+1))+sb.hl));
 const usableDepth=bayDepth-2*endPad;
 if(usableDepth<.45)return;
 const stepS=usableDepth/Math.max(1,countPerSide-1);
 const bayOffsetA=innerOffset??(.5*volW-.38);
 for(let k=0;k<countPerSide;k++){
  const sPos=countPerSide===1?.5*(sStart+sEnd):(sStart+endPad+k*stepS);
  for(const sd of[-1,1]){
   const aPos=bldgCenterA+sd*bayOffsetA;
   const wi=toW(aPos,sPos);
   const sideVal=(sd<0?-1:1)*intAxisSign;
   const stI={
    id:100+interiorStalls.length,stallId:marketId+"_int_"+interiorStalls.length,
    isInterior:!0,bay:bayName,row:sd<0?"left":"right",side:sideVal,
    struct:structType,forceStruct:structType,
    u:aPos/totalLen,s:aPos,lat:sPos,x:wi.x,y:floorTopY,z:wi.z,
    yaw:intYaw,rx:intRx,rz:intRz,tx:intTx,tz:intTz,hw:sb.hw,hl:sb.hl,used:!0
   };
   const bi=makeStallBox(stI,structType);
   if(fitsFootprint(bi,.015)){stI.box=bi;occupied.push(bi);interiorStalls.push(stI);}
  }
 }
};
placeInteriorBay("front",sFrontStart,sMainStart,frontWidth,3,"table");
placeInteriorBay("main",sMainStart,sMainBack,mainWidth,4,"table");
 // แถวกลางสองข้างเว้นแกนเดินหลักโดยคำนวณจากแม่แบบโต๊ะและขอบเขตผู้ฅนกลาง
 const tableEnv=structBounds("table","left",1);
 const innerRowA=Math.max(portalHalfW,tableEnv.hw+minSweptOpposingW*.5+HUMAN_BODY_ENVELOPE.softMargin);
 placeInteriorBay("front",sFrontStart,sMainStart,frontWidth,1,"table",innerRowA);
 placeInteriorBay("main",sMainStart,sMainBack,mainWidth,4,"table",innerRowA);
/* F3: สร้างกราฟทางเดิน 7 ช่วงและตรวจทุก edge สองทิศด้วย swept envelope และสิ่งกีดขวางจริงทั้งหมดก่อนเชื่อม */
const gNodes=[];
const addHN=(a,s,tag,extra={})=>{
 const w=toW(a,s),id=gNodes.length;
 gNodes.push({id,x:w.x,z:w.z,y:hallWalkY(w.x,w.z),a,s,tag,adj:[],...extra});
 return id;
};
const walkEnvR=HUMAN_BODY_ENVELOPE.walking.maxR*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin;
let edgeChecks=0,blockedEdgeCount=0;
const edgeSweptClear=(ni,nj)=>{
 const dx=nj.x-ni.x,dz=nj.z-ni.z,len=Math.hypot(dx,dz);
 const steps=Math.max(2,Math.ceil(len/.08));
 const ux=len>1e-6?dx/len:etx,uz=len>1e-6?dz/len:etz;
 const rxE=uz,rzE=-ux;
 for(let k=0;k<=steps;k++){
  const t=k/steps,px=ni.x+dx*t,pz=ni.z+dz*t;
  const pedBox={x:px,z:pz,rx:rxE,rz:rzE,tx:ux,tz:uz,hw:walkEnvR,hl:walkEnvR};
  for(const ob of occupied){
   if(!obbSeparated(pedBox,ob,0))return!1;
  }
 }
 return!0;
};
const linkHN=(i,j)=>{
 if(i<0||j<0||i===j)return!1;
 edgeChecks++;
 if(!edgeSweptClear(gNodes[i],gNodes[j])){blockedEdgeCount++;return!1;}
 if(!gNodes[i].adj.includes(j))gNodes[i].adj.push(j);
 if(!gNodes[j].adj.includes(i))gNodes[j].adj.push(i);
 return!0;
};
const aHead=.12,aMid=bldgCenterA;
/* S5: สำรองพื้นที่ว่างหัวตลาดฝั่ง 1129 โดยคงระยะปลอดภัยก่อนแนวถนน 1129 >= 1.05u และเชื่อมทางเดิน/จุดกลับตัวสองทิศทาง */
const eastCorridorSafeClear=Math.max(1.05,roadHalfW+walkEnvR0+HUMAN_BODY_ENVELOPE.softMargin+.34);
const eastCorridorExt=cfg.reserveEastCorridor?+Math.max(0,eastClearU-eastCorridorSafeClear).toFixed(4):0;
const aTail=+(totalLen-.12+eastCorridorExt).toFixed(4);
/* 1. ROAD_SAFE_EDGE (ตำแหน่งเข้าออกริมถนนพหลโยธินฝั่งปลอดภัย: หัวตลาด ช่องกลาง และปลาย corridor 1129 ไม่มี spawn/exit บน 1129) */
const nRoadW=addHN(aHead,sRoadReturn,"ROAD_SAFE_EDGE",{road:!0});
const nRoadC=addHN(aMid,sRoadReturn,"ROAD_SAFE_EDGE",{road:!0});
const nRoadE=addHN(aTail,sRoadReturn,"ROAD_SAFE_EDGE",{road:!0});
/* 2. FRONT_ROW_GAP */
const nFrontGap=addHN(aMid,sRow1,"FRONT_ROW_GAP");
linkHN(nRoadW,nRoadC);linkHN(nRoadC,nRoadE);linkHN(nRoadC,nFrontGap);
/* 3. OUTDOOR_AISLE + corridor สำรองฝั่ง 1129 + U-turn หัว-ท้าย */
const nUHead=addHN(aHead,sAisle,"uturn_head");
const nUTail=addHN(aTail,sAisle,"uturn_tail");
const nAL1=addHN(uturnPadU+.5*pitch,sAisle,"OUTDOOR_AISLE");
const nAL2=addHN(uturnPadU+2.5*pitch,sAisle,"OUTDOOR_AISLE");
const nACW=addHN(+(aMid-.24).toFixed(4),sAisle,"OUTDOOR_AISLE");
const nAC=addHN(aMid,sAisle,"OUTDOOR_AISLE");
const nACE=addHN(+(aMid+.24).toFixed(4),sAisle,"OUTDOOR_AISLE");
const nAR1=addHN(uturnPadU+6.5*pitch,sAisle,"OUTDOOR_AISLE");
const nAR2=addHN(uturnPadU+8.5*pitch,sAisle,"OUTDOOR_AISLE");
const nCorrMid=eastCorridorExt>.25?addHN(+(totalLen+.5*eastCorridorExt).toFixed(4),sAisle,"RESERVED_CORRIDOR_1129"):null;
linkHN(nRoadW,nUHead);linkHN(nRoadE,nUTail);
linkHN(nUHead,nAL1);linkHN(nAL1,nAL2);linkHN(nAL2,nACW);linkHN(nACW,nAC);linkHN(nAC,nACE);linkHN(nACE,nAR1);linkHN(nAR1,nAR2);
if(nCorrMid!==null){linkHN(nAR2,nCorrMid);linkHN(nCorrMid,nUTail);}else{linkHN(nAR2,nUTail);}
linkHN(nFrontGap,nAC);linkHN(nFrontGap,nACW);linkHN(nFrontGap,nACE);
/* 4. FRONT_PORTAL -> 5. FRONT_INTERIOR_AISLE -> 6. MAIN_PORTAL -> 7. MAIN_INTERIOR_AISLE */
const nFrontPortal=addHN(aMid,sFrontStart,"FRONT_PORTAL",{isIndoor:!0});
const nFrontInt1=addHN(aMid,sFrontStart+.35*frontDepth,"FRONT_INTERIOR_AISLE",{isIndoor:!0,isBuilding:!0});
const nFrontInt2=addHN(aMid,sFrontStart+.72*frontDepth,"FRONT_INTERIOR_AISLE",{isIndoor:!0,isBuilding:!0});
const nMainPortal=addHN(aMid,sMainStart,"MAIN_PORTAL",{isIndoor:!0,isBuilding:!0});
const nMainInt1=addHN(aMid,sMainStart+.28*mainDepth,"MAIN_INTERIOR_AISLE",{isIndoor:!0,isBuilding:!0});
const nMainInt2=addHN(aMid,sMainStart+.56*mainDepth,"MAIN_INTERIOR_AISLE",{isIndoor:!0,isBuilding:!0});
const nMainTurn=addHN(aMid,sMainStart+.80*mainDepth,"MAIN_INTERIOR_AISLE",{isIndoor:!0,isBuilding:!0});
linkHN(nAC,nFrontPortal);linkHN(nACW,nFrontPortal);linkHN(nACE,nFrontPortal);
linkHN(nFrontPortal,nFrontInt1);linkHN(nFrontInt1,nFrontInt2);
linkHN(nFrontInt2,nMainPortal);
linkHN(nMainPortal,nMainInt1);linkHN(nMainInt1,nMainInt2);linkHN(nMainInt2,nMainTurn);
const bfsH=src=>{const v=new Set([src]),q=[src];while(q.length){const u=q.shift();for(const w of gNodes[u].adj)if(!v.has(w)){v.add(w);q.push(w);}}return v;};
const reachH=bfsH(nRoadW);
if(blockedEdgeCount>0||!reachH.has(nRoadE)||!reachH.has(nMainTurn)||reachH.size!==gNodes.length)return blocked("BLOCKED_HALL_GRAPH");
areaWalkGraph={
 nodes:gNodes,gates:[nRoadW,nRoadE],buildingGates:[],
 frontPortalNode:nFrontPortal,mainPortalNode:nMainPortal,doorNode:nFrontPortal,
 frontInteriorNodes:[nFrontInt1,nFrontInt2],mainInteriorNodes:[nMainInt1,nMainInt2,nMainTurn],
 uturnNodes:[nUHead,nUTail],aisleNodes:nCorrMid!==null?[nAL1,nAL2,nAC,nAR1,nAR2,nCorrMid]:[nAL1,nAL2,nAC,nAR1,nAR2],roadReturnNodes:[nRoadW,nRoadC,nRoadE],corridor1129ExtU:eastCorridorExt,
 hallGraph:!0,sourcePriority:{road:100,building:0},
 connectedFromBoth:!0,reachableCount:gNodes.length,edgeChecks,blockedEdgeCount,treeTrunks:[]
};
const isSinsomboonHall=cfg?.id==="sinsomboon_market";
const s5WinSpec=isSinsomboonHall?{count:4,widthU:.64,heightU:.26,bottomU:.36,topU:.62,frameThicknessU:.03,
 openings:[1/3,2/3].map(f=>({s0:sMainStart+f*mainDepth-.32,s1:sMainStart+f*mainDepth+.32}))}:null;
 const roofRise=mainRidgeH-mainEaveH+.02,roofHalf=mainWidth*.5+.08;
 const ventOffset=mainWidth*.25;
 const ventSeat=mainRidgeH-roofRise*ventOffset/roofHalf;
 const s6TurbSpec=isSinsomboonHall?{count:6,baseBottomY:ventSeat-.05,baseRadiusU:.085,baseHeightU:.10,domeRadiusU:.12,domeDiameterU:.24,domeHeightU:.16,vaneCount:12,animated:!0,
 placements:[-1,1].flatMap(side=>[.23,.5,.77].map(f=>({centerA:bldgCenterA+side*ventOffset,centerS:sMainStart+f*mainDepth})))}:null;
hallSpec={
 toW,etx,etz,esx,esz,stallYaw,stCs,stSn,totalLen,pitch,slotsPerRow,doorStart,doorEnd,
 roadHalfW,sRoadReturn,sRow1,sAisle,sRow2,aisleClearU,minOpposingPassW,minSweptOpposingW,
 sFrontStart,frontWidth,frontDepth,sMainStart,mainWidth,mainDepth,sMainBack,
 bldgCenterA,doorHalfW,portalHalfW,frontOpenHalfW,
 frontWallH,frontEaveH,frontBackH,mainEaveH,mainRidgeH,
 minTerrainY,maxTerrainY,floorTopY,skirtBottomY,portalOutY,rearDoorLandY,rearOpenH:Math.min(mainEaveH-.08,.68),rampStartY,rampLen,hallWalkY,
 sideWindows:s5WinSpec,roofTurbine:s6TurbSpec,
 roadSegLen,maxChordDev,westClearU,eastClearU,hallPeriodCounts,interiorStalls,
 dimensions:{
  simulated:!0,
  frontWidthU:+frontWidth.toFixed(4),frontDepthU:+frontDepth.toFixed(4),frontRatio:+(frontWidth/frontDepth).toFixed(4),
  mainWidthU:+mainWidth.toFixed(4),mainDepthU:+mainDepth.toFixed(4),mainRatio:+(mainWidth/mainDepth).toFixed(4),
  frontWidthM:+(frontWidth*metersPerUnit).toFixed(2),frontDepthM:+(frontDepth*metersPerUnit).toFixed(2),
  mainWidthM:+(mainWidth*metersPerUnit).toFixed(2),mainDepthM:+(mainDepth*metersPerUnit).toFixed(2),
  frontRoofHeightU:+frontBackH.toFixed(3),mainRidgeHeightU:+mainRidgeH.toFixed(3),
  outdoorStallCount:selectedStalls.length,interiorStallCount:interiorStalls.length,
  aisleClearWidthU:+aisleClearU.toFixed(4),aisleClearWidthM:+(aisleClearU*metersPerUnit).toFixed(2),
  minSweptOpposingU:+minSweptOpposingW.toFixed(4),
  roadHalfWU:+roadHalfW.toFixed(4),maxChordDevU:+maxChordDev.toFixed(4),
  floorTopY:+floorTopY.toFixed(4),minTerrainY:+minTerrainY.toFixed(4),maxTerrainY:+maxTerrainY.toFixed(4),
  edgeChecks,blockedEdgeCount,
  sRow1U:+sRow1.toFixed(4),sRoadReturnU:+sRoadReturn.toFixed(4),
  umbrellaRoadOverhangU:+Math.max(0,roadHalfW-(sRow1-.045-.23)).toFixed(4),
  eastCorridorExtU:+eastCorridorExt.toFixed(4),
  eastCorridorRemainTo1129U:+(eastClearU-eastCorridorExt).toFixed(4),
  rearVisualOpeningW:cfg.building?.main?.rearVisualOpening?+(2*portalHalfW).toFixed(4):0,
  sideWindowCount:s5WinSpec?s5WinSpec.count:0,
  sideWindowW:s5WinSpec?s5WinSpec.widthU:0,
  sideWindowH:s5WinSpec?s5WinSpec.heightU:0,
  roofTurbineCount:s6TurbSpec?s6TurbSpec.count:0,
  roofTurbineVanes:s6TurbSpec?s6TurbSpec.vaneCount:0,
  roofTurbineTopY:s6TurbSpec?+(floorTopY+s6TurbSpec.baseBottomY+s6TurbSpec.baseHeightU+s6TurbSpec.domeHeightU).toFixed(4):0,
  westJunctionClearM:+(westClearU*metersPerUnit).toFixed(2),eastJunctionClearM:+(eastClearU*metersPerUnit).toFixed(2)
 }
};
}else{
const inland=cfg.layoutMode==="inland_street";
const rawRoad=inland?p.marketLine?.(cfg.roadName):p.marketRoad;
if(!rawRoad?.length||rawRoad.length<2||!latLngToXZ)return blocked("BLOCKED_STREET_LINE");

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
let sStartFull=findNearestS(pStart.x,pStart.z);
const sEndFull=findNearestS(pEnd.x,pEnd.z);
const roadDir=sEndFull>=sStartFull?1:-1;
totalLen=Math.abs(sEndFull-sStartFull);
if(totalLen<1.5)return null;
/* อัตราแปลงหน่วยแผนที่เป็นเมตรจากฟังก์ชันพิกัดกลางจริง (ไม่เดาค่า) */
const pRefM=latLngToXZ(cfg.bounds.startLat+.001,cfg.bounds.startLng);
const refDistU=Math.hypot(pRefM.x-pStart.x,pRefM.z-pStart.z);
metersPerUnit=refDistU>1e-6?111.32/refDistU:0;
/* ตัดจากหัวและท้ายตามระยะสะสมของถนนจริง ไม่เปลี่ยนพิกัดหรือเมชถนน */
if(cfg.trimHeadM!==undefined||cfg.trimTailM!==undefined){
 const head=cfg.trimHeadM??0,tail=cfg.trimTailM??0;
 if(!Number.isFinite(head)||!Number.isFinite(tail)||head<0||tail<0||!(metersPerUnit>0)||totalLen-(head+tail)/metersPerUnit<1.5)return blocked("BLOCKED_STREET_LENGTH");
 sStartFull+=roadDir*head/metersPerUnit;totalLen-=(head+tail)/metersPerUnit;
}
minSpanM=Number.isFinite(cfg.minMerchantSpanM)?cfg.minMerchantSpanM:0;
if(minSpanM>0&&!(metersPerUnit>0))return{status:"BLOCKED",reason:"BLOCKED_UNVERIFIED_METRE_SCALE",root:null,update:()=>{},dispose:()=>{}};

/* แปลงระยะตามความยาวตลาด s (0..totalLen) หรือ u (0..1) เป็นพิกัดบนแนวถนนจริง (รวมโซนภายนอก s < 0 และ s > totalLen) */
sampleRoadS=(sLocal,out=new THREE.Vector3)=>sampleFullAtS(sStartFull+roadDir*sLocal,out);
tangentRoadS=(sLocal,out=new THREE.Vector3)=>{
tangentFullAtS(sStartFull+roadDir*sLocal,out);
if(roadDir<0)out.negate();
return out;
};
/* ตัดท้ายตลาดก่อนขอบสี่แยกตามแนวถนนจริงโดยไม่ล้ำข้ามแยก */
let preCrossAt=NaN,preCrossHalf=rwScale*.65;
if(inland&&cfg.stopBeforeCross&&cfg.crossStreet){
 const crossing=p.marketLine?.(cfg.crossStreet);
 const projFull=q=>{
  let err=Infinity,sVal=0;
  for(let i=1;i<fullPts.length;i++){
   const a=fullPts[i-1],b=fullPts[i],x=b.x-a.x,z=b.z-a.z;
   const u=Math.min(1,Math.max(0,((q.x-a.x)*x+(q.z-a.z)*z)/(x*x+z*z||1)));
   const e=(q.x-a.x-u*x)**2+(q.z-a.z-u*z)**2;
   if(e<err){err=e;sVal=roadDir*(fullCum[i-1]+u*(fullCum[i]-fullCum[i-1])-sStartFull)}
  }
  return sVal;
 };
 let at=0,best=Infinity;
 for(const q of crossing||[]){
  const sVal=projFull(q),pt=sampleRoadS(sVal),d=Math.hypot(pt.x-q.x,pt.z-q.z);
  if(d<best){best=d;at=sVal}
 }
 if(!crossing?.length||best>.1||at-preCrossHalf<1.5)return blocked("BLOCKED_STREET_CROSSING");
 preCrossAt=at;
 totalLen=Math.min(totalLen,at-preCrossHalf);
 crossingClip={crossStreet:cfg.crossStreet,centerS:+at.toFixed(4),centerM:+(at*metersPerUnit).toFixed(2),edgeS:+(at-preCrossHalf).toFixed(4),edgeM:+((at-preCrossHalf)*metersPerUnit).toFixed(2),clippedTotalLenM:+(totalLen*metersPerUnit).toFixed(2)};
}
sampleAt=(u,out=new THREE.Vector3)=>sampleRoadS(Math.max(0,Math.min(1,u))*totalLen,out);
tangentAt=(u,out=new THREE.Vector3)=>tangentRoadS(Math.max(0,Math.min(1,u))*totalLen,out);

const inputs=p.marketSurface?.(cfg.roadName);
const surface=inputs&&marketSurface(THREE,inputs.road,inputs.land,inputs.ports,fullPts,pStart,pEnd,inputs.water,inputs.piers,inland);
if(inland&&!surface)return blocked("BLOCKED_STREET_SURFACE");
if(!inland&&!surface?.mouth)return blocked("BLOCKED_PIER_ANCHOR");
groundY=surface.height;

/* แยกสตรีมตัวสุ่ม 4 สายอิสระจาก Seed เดียวต่อการโหลดหน้า (ผัง / สินค้า / สี / พฤติกรรม) */

/* 1. วางผัง 3 แถวหนาแน่นสมดุลซ้าย-กลาง-ขวา และตรวจฟุตปรินต์จริงแบบ OBB-SAT */
// ปรับความยาวแผงตามจำนวนจริง เผื่อช่องเดิน ทางแยก และบ้านลม โดยไม่บีบเลนผู้ฅน
const nSteps=Math.max(19,Math.floor((totalLen-.36)/.4524),Math.ceil((slotBudget+20)/2.8));
depth=Math.min(1,(totalLen-.36)/nSteps/.49);
candidates=[];
const rngPassage=makeRng(seed,0x4171a3cb),aisles=new Set;
// จุดว่างกลางแถวเป็นตัวเลือก ตรวจช่องที่เดินได้จริงอีกครั้งเมื่อรู้ชนิดร้าน
for(let j=0;5*j+5<=nSteps-2;j++)aisles.add(3+5*j+Math.floor(3*rngPassage()));
for(let i=0;i<=nSteps;i++){
const u=(.18+(totalLen-.36)*i/nSteps)/totalLen;
const pt=sampleAt(u,new THREE.Vector3);
const tg=tangentAt(u,new THREE.Vector3);
const yaw=Math.atan2(tg.x,tg.z);
const rx=tg.z,rz=-tg.x;
for(const side of[-1,1]){
const sx=pt.x+rx*(side*edgeOff),sz=pt.z+rz*(side*edgeOff);
candidates.push({id:candidates.length,row:side<0?"left":"right",side,idx:i,u,s:u*totalLen,lat:side*edgeOff,x:sx,y:groundY(sx,sz),z:sz,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.21,hl:.21*depth,used:!1});
}
/* เว้นช่องกลางตามผังของรอบนี้ */
if(i>=2&&i<=nSteps-2&&!aisles.has(i)){
candidates.push({id:candidates.length,row:"center",side:i%2?1:-1,idx:i,u,s:u*totalLen,lat:0,x:pt.x,y:groundY(pt.x,pt.z),z:pt.z,yaw,rx,rz,tx:tg.x,tz:tg.z,hw:.20,hl:.20*depth,used:!1});
}
}

/* ช่องขึ้นโป๊ะ 2 ล็อก คำนวณจากรอยต่อจริงในแกนท่า ไม่ยึดพิกเซลหรือทิศกล้อง */
const pitch=Math.max(.462,(totalLen-.36)/nSteps);
const project=q=>{
 let err=Infinity,s=0;
 for(let i=1;i<fullPts.length;i++){
  const a=fullPts[i-1],b=fullPts[i],x=b.x-a.x,z=b.z-a.z;
  const u=Math.min(1,Math.max(0,((q.x-a.x)*x+(q.z-a.z)*z)/(x*x+z*z||1)));
  const e=(q.x-a.x-u*x)**2+(q.z-a.z-u*z)**2;
  if(e<err){err=e;s=roadDir*(fullCum[i-1]+u*(fullCum[i]-fullCum[i-1])-sStartFull)}
 }
 return s;
};
let bank=1;
if(inland){
 if(cfg.stopBeforeCross&&Number.isFinite(preCrossAt)){
  /* บันทึกเขตห้ามล้ำสี่แยกทัพม่านไว้ตรวจซ้ำกับแผงและบ้านลม */
  const pt=sampleRoadS(preCrossAt),tg=tangentRoadS(preCrossAt);
  const opening={x:pt.x,z:pt.z,hw:edgeOff+.45,hl:preCrossHalf,rx:tg.z,rz:-tg.x,tx:tg.x,tz:tg.z};
  gaps.push({lo:preCrossAt-opening.hl,hi:preCrossAt+opening.hl,width:2*opening.hl,opening});
  for(const c of candidates)if(!obbSeparated(c,opening,.02))c.reserved=true;
 }else{
  // เว้นแยกถนนทัพม่านทั้งสามแถว ตรวจจากจุดร่วมของเส้นถนนเดิม
  const crossing=p.marketLine?.(cfg.crossStreet);
  let at=0,best=Infinity;
  for(const q of crossing||[]){
   const s=project(q),pt=sampleRoadS(s),d=Math.hypot(pt.x-q.x,pt.z-q.z);
   if(d<best){best=d;at=s}
  }
  if(best>.1||at<=pitch||at>=totalLen-pitch)return blocked("BLOCKED_STREET_CROSSING");
  const pt=sampleRoadS(at),tg=tangentRoadS(at);
  const opening={x:pt.x,z:pt.z,hw:edgeOff+.45,hl:rwScale*.65,rx:tg.z,rz:-tg.x,tx:tg.x,tz:tg.z};
  gaps.push({lo:at-opening.hl,hi:at+opening.hl,width:2*opening.hl,opening});
  for(const c of candidates)if(!obbSeparated(c,opening,.02))c.reserved=true;
 }
}else{
const {points,center,cs:portC,sn:portS}=surface.mouth;
const cuts=points.map(project),lo=Math.min(...cuts),hi=Math.max(...cuts),mid=(lo+hi)/2;
if(lo<0||hi>totalLen||hi-lo>pitch*2)return blocked("BLOCKED_TWO_SLOT_CLEARANCE");
const foot=sampleRoadS(mid),tg0=tangentRoadS(mid);
bank=Math.sign((center.x-foot.x)*tg0.z-(center.z-foot.z)*tg0.x);
if(!bank)return blocked("BLOCKED_PIER_ANCHOR");
const opening={x:center.x+portC*.12,z:center.z-portS*.12,hw:.42,hl:pitch,rx:portC,rz:-portS,tx:portS,tz:portC};
gap={lo:mid-pitch,hi:mid+pitch,width:pitch*2,bank,opening,edgePoints:points.length,reserved:[]};
const bankPlaces=candidates.filter(c=>c.row!=="center"&&c.side===bank);
const ordered=bankPlaces.slice().sort((a,b)=>Math.abs(a.s-mid)-Math.abs(b.s-mid));
for(const c of ordered.slice(0,2)){c.reserved=true;gap.reserved.push(c.idx)}
const shift=(c,s)=>{
 const pt=sampleRoadS(s),tg=tangentRoadS(s);
 c.s=s;c.u=s/totalLen;c.rx=tg.z;c.rz=-tg.x;c.tx=tg.x;c.tz=tg.z;c.yaw=Math.atan2(tg.x,tg.z);
 c.x=pt.x+c.rx*c.lat;c.z=pt.z+c.rz*c.lat;c.y=groundY(c.x,c.z);
};
// เว้นสองล็อกเดิมแม้แผงจะถี่ขึ้น กระจายร้านที่เหลือทั้งสองด้าน
function spread(row,at,half){
 for(const dir of [-1,1]){
  const list=row.filter(c=>!c.reserved&&(c.s-at)*dir>=0).sort((a,b)=>dir*(a.s-b.s));
  const first=at+dir*(half+.245*depth+.02),last=dir<0?.18*depth:totalLen-.18*depth;
  for(let j=0;j<list.length;j++)shift(list[j],list.length===1?first:first+(last-first)*j/(list.length-1));
 }
}
spread(bankPlaces,mid,pitch);
gaps=[gap];
if(cfg.junction){
 const line=p.marketLine?.(cfg.junction)||[];
 // ปลายซอยที่ใกล้แนวตลาด วัดจากแกนเมชถนนจริง ใช้จุดต่อเดิมเมื่อยังไม่มีแนวซอย
 const ends=line.length?[line[0],line[line.length-1]]:[cfg.junctionPoint];
 let at=0,dist=Infinity;
 for(const q of ends){
  const a=project(q),v=sampleRoadS(a),d=Math.hypot(q.x-v.x,q.z-v.z);
  if(d<dist){at=a;dist=d}
 }
 if(at>pitch&&at<totalLen-pitch){
  const v=sampleRoadS(at),t=tangentRoadS(at),lat=-bank*edgeOff;
  const cut={x:v.x+t.z*lat,z:v.z-t.x*lat,rx:t.z,rz:-t.x,tx:t.x,tz:t.z,hw:.32,hl:pitch};
  const row=candidates.filter(c=>c.row!=="center"&&c.side===-bank);
  const reserved=row.slice().sort((a,b)=>Math.abs(a.s-at)-Math.abs(b.s-at)).slice(0,2);
  for(const c of reserved)c.reserved=true;
  spread(row,at,pitch);
  gaps.push({lo:at-pitch,hi:at+pitch,width:2*pitch,bank:-bank,opening:cut,reserved:reserved.map(c=>c.idx)});
 }
}
occupied=[];
}
fitsFootprint=(box,pad=.008,ignore=null)=>{
if(gaps.some(g=>!obbSeparated(g.opening,box,Math.max(.008,pad))))return false;
if(!(box.hw>0&&box.hl>0&&Number.isFinite(box.x+box.z+box.hw+box.hl)))return!1;
for(let i=0;i<occupied.length;i++){
if(occupied[i]===ignore)continue;
if(!obbSeparated(box,occupied[i],pad))return!1;
}
return!0;
};
makeStallBox=(st,struct)=>{
const b=structBounds(struct,st.row,-st.side);b.cz*=depth;b.hl*=depth;b.physHl*=depth;
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw);
const wp=xform(st.x,st.y,st.z,cs,sn,b.cx,0,b.cz);
return{x:wp[0],z:wp[2],hw:b.hw,hl:b.hl,physHw:b.physHw,physHl:b.physHl,rx:st.rx,rz:st.rz,tx:st.tx,tz:st.tz,u:st.u,s:st.s,lat:st.lat,tag:"stall",stall:st};
};

/* จองพื้นที่บ้านลมขยาย 1.9 เท่า (ค้นหาโซนหัว-ท้ายแบบ Adaptive และตรวจผังชั่วคราวทั้งสองฝั่งก่อนสุ่ม 50:50) */

const corridorHalf=edgeOff+.23;
const bpRequired=!!cfg.ballPitRequired;
const wantBallPit=typeof p.testBallPit==="boolean"?p.testBallPit:(bpRequired||(cfg.ballPitMax>0&&rngLayout()<(cfg.ballPitProb||0)));
if(wantBallPit&&cfg.ballPitPlacementMode==="roadside_six_zone"){
/* ประเมินจุดวางบ้านลมริมถนนทั้ง 6 โซน-ฝั่ง (head/middle/tail x ซ้าย/ขวา) จากข้อมูล Core จริง */
const bpTheme=sessionTheme;
const pedBodyW=2*HUMAN_BODY_ENVELOPE.standing.hx*HUMAN_BODY_ENVELOPE.marketMaxScale;
const minOpposingPassW=2*pedBodyW+HUMAN_BODY_ENVELOPE.hardMargin+2*HUMAN_BODY_ENVELOPE.softMargin;
const mainLaneOuter=.333+HUMAN_BODY_ENVELOPE.standing.hx*HUMAN_BODY_ENVELOPE.marketMaxScale+HUMAN_BODY_ENVELOPE.hardMargin;
const sceneTrees=[];
if(p.scene){
 p.scene.updateMatrixWorld?.(!0);
 const m4=new THREE.Matrix4,vp=new THREE.Vector3,vq=new THREE.Quaternion,vs=new THREE.Vector3;
 const minX=Math.min(pStart.x,pEnd.x)-5,maxX=Math.max(pStart.x,pEnd.x)+5,minZ=Math.min(pStart.z,pEnd.z)-5,maxZ=Math.max(pStart.z,pEnd.z)+5;
 p.scene.traverse?.(obj=>{
  if(obj.isInstancedMesh&&obj.geometry?.type==="CylinderGeometry"&&obj.count>100){
   obj.geometry.computeBoundingBox?.();
   const bb=obj.geometry.boundingBox;
   const baseRad=bb?Math.max(Math.abs(bb.max.x),Math.abs(bb.min.x),Math.abs(bb.max.z),Math.abs(bb.min.z)):1;
   for(let i=0;i<obj.count;i++){
    obj.getMatrixAt(i,m4);m4.premultiply(obj.matrixWorld);m4.decompose(vp,vq,vs);
    if(vp.x<minX||vp.x>maxX||vp.z<minZ||vp.z>maxZ)continue;
    const rad=Math.max(vs.x,vs.z)*baseRad;
    if(rad>=.075)sceneTrees.push({x:vp.x,z:vp.z,r:rad});
   }
  }
 });
}
const boxClearTrees=(b,pad=.25)=>{
 for(const tr of sceneTrees){
  const dx=tr.x-b.x,dz=tr.z-b.z;
  const lx=Math.max(0,Math.abs(dx*b.rx+dz*b.rz)-b.hw);
  const lz=Math.max(0,Math.abs(dx*b.tx+dz*b.tz)-b.hl);
  if(Math.hypot(lx,lz)<tr.r+pad)return!1;
 }
 return!0;
};
const feasible=[];
sixZoneAudit=[];
const evalCell=(zone,side)=>{
 const rowName=side<0?"left":"right";
 const rowSlots=candidates.filter(c=>c.row===rowName&&!c.reserved).sort((a,b)=>a.idx-b.idx);
 const zMid=(zone.uMin+zone.uMax)*.5;
 const pairs=[];
 for(let i=0;i+1<rowSlots.length;i++){
  const a0=rowSlots[i],a1=rowSlots[i+1];
  if(a1.idx!==a0.idx+1)continue;
  const uMid=(a0.u+a1.u)*.5;
  if(uMid<zone.uMin||uMid>zone.uMax)continue;
  pairs.push([a0,a1,Math.abs(uMid-zMid)]);
 }
 pairs.sort((a,b)=>a[2]-b[2]);
 let bestRej="no_adjacent_slots";
 for(const [sA,sB] of pairs){
  const openingSpan=Math.abs(sB.s-sA.s)+sA.hl+sB.hl;
  if(openingSpan<minOpposingPassW){bestRej="opening_narrower_than_opposing_envelope";continue;}
  const sMid=(sA.s+sB.s)*.5,uMid=sMid/totalLen;
  const pt=sampleRoadS(sMid,new THREE.Vector3),tg=tangentRoadS(sMid,new THREE.Vector3);
  const roadYaw=Math.atan2(tg.x,tg.z);
  /* หันทางเข้า (+bpRx,+bpRz) เข้าหาแกนกลางถนนผ่านช่องเปิดที่สงวนไว้ */
  const bpYaw=side>0?roadYaw+Math.PI:roadYaw;
  const bpCs=Math.cos(bpYaw),bpSn=Math.sin(bpYaw);
  const bpRx=bpCs,bpRz=-bpSn,bpTx=bpSn,bpTz=bpCs;
  const toRoadDot=bpRx*(-side*tg.z)+bpRz*(side*tg.x);
  if(toRoadDot<.999){bestRej="entrance_not_facing_road";continue;}
  let chosenLat=NaN,chosenTop=-Infinity,chosenLand=0;
  for(const extraOut of [0,.06,.12,.18]){
   const lat=side*(edgeOff+.25+BP_OUTER+extraOut);
   const bx=pt.x+tg.z*lat,bz=pt.z-tg.x*lat;
   let ok=true,streetCnt=0,landCnt=0,top=-Infinity;
   for(let gi=-6;gi<=6&&ok;gi++)for(let gj=-6;gj<=6&&ok;gj++){
    const gx=bx+BP_OUTER*(gi*bpRx+gj*bpTx)/6,gz=bz+BP_OUTER*(gi*bpRz+gj*bpTz)/6;
    const h=groundY(gx,gz);
    if(!Number.isFinite(h)||(Number.isFinite(surface.water)&&h<=surface.water+.05)){ok=false;break;}
    if(Number.isFinite(groundY(gx,gz,true))){streetCnt++;ok=false;break;}
    landCnt++;top=Math.max(top,h);
   }
   if(!ok||streetCnt>0){bestRej=streetCnt>0?"overlaps_road":"invalid_terrain_or_water";continue;}
   const candBox={x:bx,z:bz,hw:BP_OUTER,hl:BP_OUTER,physHw:BP_OUTER,physHl:BP_OUTER,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uMid,s:sMid,lat,tag:"ball_pit"};
   if(!boxClearTrees(candBox,.25)){bestRej="blocked_by_tree";continue;}
   if(!fitsFootprint(candBox,.015)){bestRej="blocked_by_gap_or_obstacle";continue;}
   chosenLat=lat;chosenTop=top;chosenLand=landCnt;break;
  }
  if(!Number.isFinite(chosenLat))continue;
  const bx=pt.x+tg.z*chosenLat,bz=pt.z-tg.x*chosenLat;
  const bpBox={x:bx,z:bz,hw:BP_OUTER,hl:BP_OUTER,physHw:BP_OUTER,physHl:BP_OUTER,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uMid,s:sMid,lat:chosenLat,tag:"ball_pit"};
  /* พื้นที่ทางเข้าและรอคิวอยู่ภายใน 2 ช่องร้านค้าที่สงวนไว้ ไม่ล้ำทางเดินหลัก 2 ช่อง */
  const latEntry=side*edgeOff;
  const entryHw=.20,entryHl=Math.min(.42,openingSpan*.45);
  if(Math.abs(latEntry)-entryHw<=mainLaneOuter){bestRej="queue_intrudes_main_channel";continue;}
  const ex=pt.x+tg.z*latEntry,ez=pt.z-tg.x*latEntry;
  const entryBox={x:ex,z:ez,hw:entryHw,hl:entryHl,physHw:entryHw,physHl:entryHl,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uMid,s:sMid,lat:latEntry,tag:"bp_entry"};
  if(!fitsFootprint(entryBox,.015)){bestRej="entry_blocked";continue;}
  /* ตรวจจำนวนร้านค้าคงเหลือชั่วคราวหลังสงวน 2 ช่องติดกัน */
  let usable=0;
  for(const c of candidates){
   if(c.reserved||c===sA||c===sB)continue;
   if(!obbSeparated(c,bpBox,.02)||!obbSeparated(c,entryBox,.015))continue;
   usable++;
  }
  if(usable<minShops){bestRej="insufficient_stalls_after_reservation";continue;}
  const by=Math.max(chosenTop,surface.supportPeak?surface.supportPeak(bx,bz,bpCs,bpSn,BP_OUTER):chosenTop);
  const qLat=side*(edgeOff+.04);
  const queueSlots=[-.18,.18].map(ds=>{
   const qs=sMid+ds,qp=sampleRoadS(qs,new THREE.Vector3),qt=tangentRoadS(qs,new THREE.Vector3);
   return{s:qs,lat:qLat,x:qp.x+qt.z*qLat,z:qp.z-qt.x*qLat};
  });
  return{ok:!0,zone:zone.id,side,slotA:sA,slotB:sB,openingSpan:+openingSpan.toFixed(4),usable,site:{
   end:zone.id,zone:zone.id,u:uMid,s:sMid,side,lat:chosenLat,x:bx,y:by,z:bz,yaw:bpYaw,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,
   size:BP_SIZE,radius:BP_RADIUS,scale:BP_SCALE,landCount:chosenLand,streetCount:0,theme:bpTheme,
   slotsConsumed:2,reservedSlots:[sA.id,sB.id],reservedIdx:[sA.idx,sB.idx],
   accessOpening:{s:sMid,u:uMid,side,lat:latEntry,x:ex,z:ez,width:+openingSpan.toFixed(4),minOpposingPassW:+minOpposingPassW.toFixed(4),entranceDot:+toRoadDot.toFixed(4),queueSlots},
   box:bpBox,entryBox
  }};
 }
 return{ok:!1,zone:zone.id,side,reason:bestRej};
};
for(const zone of MARKET_ZONE_SEGMENTS){
 for(const side of [-1,1]){
  const ev=evalCell(zone,side);
  sixZoneAudit.push({zone:zone.id,side:side<0?"left":"right",ok:ev.ok,reason:ev.ok?"feasible":ev.reason,openingSpan:ev.openingSpan??null,usable:ev.usable??null});
  if(ev.ok)feasible.push(ev);
 }
}
if(feasible.length){
 let pick=null;
 if(p.testBallPitZone&&Number.isFinite(p.testBallPitSide)){
  pick=feasible.find(c=>c.zone===p.testBallPitZone&&c.side===p.testBallPitSide)||null;
 }else{
  pick=feasible[Math.floor(rngLayout()*feasible.length)];
 }
 if(pick){
  ballPit=pick.site;
  /* สงวนช่องร้านค้า 2 ช่องติดกันก่อนจัดสรรร้านค้าและกิจกรรมทั้งหมด */
  pick.slotA.reserved=!0;pick.slotA.used=!0;
  pick.slotB.reserved=!0;pick.slotB.used=!0;
  bpDisplacedSlots=2;
  ballPit.displacedSlots=2;
  occupied.push(ballPit.box,ballPit.entryBox);
 }else{
  playgroundOmittedReason="requested_zone_infeasible";
 }
}else{
 playgroundOmittedReason="no_feasible_six_zone_site";
}
}else if(wantBallPit){
const bpTheme=sessionTheme;
if(!Number.isFinite(surface.water)){
playgroundOmittedReason="corridor_too_narrow_for_1.9x";
}else{
const baseInsets=[.18,.38,.58,.78,1.18];
const makeEndInsets=()=>{
if(!cfg.adaptiveEndZone)return baseInsets;
const list=baseInsets.slice(),maxIn=Math.max(1.18,totalLen*.45-BP_OUTER);
for(let v=1.18+pitch;v<=maxIn+1e-6;v+=pitch)list.push(+v.toFixed(4));
return list;
};
const endInsets=makeEndInsets();
/* ค้นหาตำแหน่งบ้านลมที่ใกล้ปลายตลาดที่สุดในโซนฝั่งนั้น โดยไม่ทับทางแยก T และผ่านการตรวจพื้น 625 จุด */
const findBestForEnd=(endIdx)=>{
let rejGap=0,rejGround=0,rejBounds=0;
for(const inset of endInsets){
const sBp=endIdx===0?(BP_OUTER+inset):(totalLen-(BP_OUTER+inset));
if(endIdx===0&&sBp>totalLen*.45)break;
if(endIdx===1&&sBp<totalLen*.55)break;
const uBp=sBp/totalLen;
if(!(uBp>.02&&uBp<.98)){rejBounds++;continue;}
const pt=sampleAt(uBp,new THREE.Vector3);
const tg=tangentAt(uBp,new THREE.Vector3);
const roadYaw=Math.atan2(tg.x,tg.z);
const bpYaw=roadYaw+(endIdx===0?-.5*Math.PI:.5*Math.PI);
const bpCs=Math.cos(bpYaw),bpSn=Math.sin(bpYaw);
const bpRx=bpCs,bpRz=-bpSn,bpTx=bpSn,bpTz=bpCs;
/* ให้ขอบด้านในกินถนนเพียงเล็กน้อย ที่เหลืออยู่บนบกริมตลิ่ง */
const lat=bank*(BP_HALF+.49*rwScale);
const bx=pt.x+tg.z*lat,bz=pt.z-tg.x*lat;
let supported=true,landCount=0,streetCount=0,top=-Infinity;
for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
 const x=bx+BP_OUTER*(i*bpRx+j*bpTx)/12,z=bz+BP_OUTER*(i*bpRz+j*bpTz)/12;
 const h=groundY(x,z);
 if(!Number.isFinite(h)||h<=surface.water)supported=false;
 top=Math.max(top,h);
 if(Number.isFinite(groundY(x,z,true)))streetCount++;else landCount++;
}
if(!supported||!streetCount||landCount<=streetCount){rejGround++;continue;}
const bpBox={x:bx,z:bz,hw:BP_OUTER,hl:BP_OUTER,physHw:BP_OUTER,physHl:BP_OUTER,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:uBp,s:sBp,lat,tag:"ball_pit"};
const ex=bx+bpRx*(BP_OUTER+.21),ez=bz+bpRz*(BP_OUTER+.21);
const entryU=uBp+(endIdx===0?1:-1)*(BP_OUTER+.21)/totalLen;
const entryBox={x:ex,z:ez,hw:.20,hl:.42,physHw:.20,physHl:.42,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,u:entryU,s:entryU*totalLen,lat,tag:"bp_entry"};
if(!fitsFootprint(bpBox,.015)||!fitsFootprint(entryBox,.015)){rejGap++;continue;}
const by=Math.max(top,surface.supportPeak(bx,bz,bpCs,bpSn,BP_OUTER));
return{ok:!0,site:{end:endIdx===0?"head":"tail",inset,u:uBp,s:sBp,side:bank,lat,x:bx,y:by,z:bz,yaw:bpYaw,rx:bpRx,rz:bpRz,tx:bpTx,tz:bpTz,size:BP_SIZE,radius:BP_RADIUS,scale:BP_SCALE,landCount,streetCount,theme:bpTheme,slotsConsumed:4,footprintSlotsEst:+(4*BP_SCALE*BP_SCALE).toFixed(2),box:bpBox,entryBox},rejGap,rejGround,rejBounds};
}
return{ok:!1,site:null,rejGap,rejGround,rejBounds};
};
/* ตรวจความเป็นไปได้ของผังร้านค้าชั่วคราว (Provisional Allocation) โดยไม่กระทบสถานะตัวสุ่มจริง */
const evalProvisional=(res)=>{
if(!res.ok)return{...res,provisionalOk:!1,usable:0,spanM:0};
const {box:bpBox,entryBox}=res.site;
let usable=0,minS=Infinity,maxS=-Infinity;
for(const c of candidates){
if(c.reserved)continue;
if(!obbSeparated(c,bpBox,.02)||!obbSeparated(c,entryBox,.015))continue;
const cBox={x:c.x,z:c.z,hw:c.hw,hl:c.hl,rx:c.rx,rz:c.rz,tx:c.tx,tz:c.tz};
if(gaps.some(g=>!obbSeparated(g.opening,cBox,.008)))continue;
usable++;
if(c.s<minS)minS=c.s;
if(c.s>maxS)maxS=c.s;
}
const spanM=usable>=2&&metersPerUnit>0?(maxS-minS)*metersPerUnit:0;
const meetsCount=usable>=minShops;
const meetsSpan=minSpanM<=0||spanM>=minSpanM;
return{...res,provisionalOk:meetsCount&&meetsSpan,usable,spanM:+spanM.toFixed(2)};
};
if(cfg.adaptiveEndZone){
const headEval=evalProvisional(findBestForEnd(0));
const tailEval=evalProvisional(findBestForEnd(1));
bpEndAudit={
head:{ok:headEval.provisionalOk,usable:headEval.usable,spanM:headEval.spanM,inset:headEval.site?.inset??null,landCount:headEval.site?.landCount??0,streetCount:headEval.site?.streetCount??0,rejGap:headEval.rejGap,rejGround:headEval.rejGround},
tail:{ok:tailEval.provisionalOk,usable:tailEval.usable,spanM:tailEval.spanM,inset:tailEval.site?.inset??null,landCount:tailEval.site?.landCount??0,streetCount:tailEval.site?.streetCount??0,rejGap:tailEval.rejGap,rejGround:tailEval.rejGround}
};
let chosenEval=null;
if(typeof p.testBallPitEnd==="number"){
chosenEval=p.testBallPitEnd?tailEval:headEval;
if(!chosenEval.provisionalOk)playgroundOmittedReason=p.testBallPitEnd?"tail_end_infeasible":"head_end_infeasible";
}else if(headEval.provisionalOk&&tailEval.provisionalOk){
chosenEval=rngLayout()<.5?headEval:tailEval;
}else{
playgroundOmittedReason=!headEval.provisionalOk&&!tailEval.provisionalOk?"both_ends_infeasible":(!headEval.provisionalOk?"head_end_infeasible":"tail_end_infeasible");
}
if(chosenEval&&chosenEval.provisionalOk){
ballPit=chosenEval.site;
occupied.push(ballPit.box,ballPit.entryBox);
for(const c of candidates){
if(c.reserved)continue;
if(!obbSeparated(c,ballPit.box,.02)||!obbSeparated(c,ballPit.entryBox,.015)){c.used=!0;bpDisplacedSlots++;}
}
ballPit.displacedSlots=bpDisplacedSlots;
}
}else{
const endChoice=typeof p.testBallPitEnd==="number"?(p.testBallPitEnd?1:0):(rngLayout()<.5?0:1);
const tryEnds=endChoice===0?[0,1]:[1,0];
for(const endIdx of tryEnds){
const res=findBestForEnd(endIdx);
if(res.ok){
ballPit=res.site;
occupied.push(ballPit.box,ballPit.entryBox);
for(const c of candidates){
if(c.reserved)continue;
if(!obbSeparated(c,ballPit.box,.02)||!obbSeparated(c,ballPit.entryBox,.015)){c.used=!0;bpDisplacedSlots++;}
}
ballPit.displacedSlots=bpDisplacedSlots;
break;
}
}
if(!ballPit)playgroundOmittedReason="no_valid_end_clearance";
}
}
}
if(bpRequired&&!ballPit){
return{status:"BLOCKED",reason:playgroundOmittedReason||"required_playground_no_valid_site",root:null,update:()=>{},dispose:()=>{}};
}

/* จัดสรรโควตา 3 แถวสมดุลซ้าย-กลาง-ขวาทุกช่วงงบ (ยกเลิกเงื่อนไข centerQuota=0 เมื่อ <=32 แล้ว) */
const leftPool=candidates.filter(c=>c.row==="left"&&!c.reserved&&!c.used);
const rightPool=candidates.filter(c=>c.row==="right"&&!c.reserved&&!c.used);
const centerPool=candidates.filter(c=>c.row==="center"&&!c.reserved&&!c.used);
totalUsableSlots=leftPool.length+rightPool.length+centerPool.length;
normalTarget=Math.min(totalUsableSlots,slotBudget);
let remainingSlots=normalTarget;
selectedStalls=[];
const trySelect=c=>{
if(!c||c.reserved||c.used||remainingSlots<=0)return!1;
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

}
/* 2. จัดกลุ่มสินค้า 7 หมวด 21 ชนิดพร้อมตรวจฟุตปรินต์จริงก่อนยืนยันทุกแผง (ไม่บังคับซ้อนทับ) */
const CATALOG=[
{group:"food",product:"grilled",weight:2.3,structs:["tent","cart","table"]},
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
const baseStructs=st.isFrontage?[st.forceStruct||"tarp",st.forceStruct==="table"?"tarp":"table"]:(st.forceStruct?[st.forceStruct,...structs.filter(x=>x!==st.forceStruct)]:structs.slice());
const ordered=st.forceStruct?baseStructs:baseStructs.sort((a,b)=>{
if(st.row==="center"&&structRemain.tarp>0&&(a==="tarp"||b==="tarp"))return a==="tarp"?-1:1;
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
if(sc==="tarp"&&st.row!=="center"&&st.forceStruct!=="tarp")continue;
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
if(!relocated){
 const alt=tryFitStructOn(st,["table","tent"],st.box);
 if(alt){commitStallBox(st,alt.box);st.group="food";st.struct=alt.struct;st.product="grilled";groupCounts.food++}
 else dropStall(st);
}
}
/* คัดเฉพาะร้านค้าที่ผ่านการตรวจฟุตปรินต์จริงทั้งหมดแล้วคำนวณยอดจริงใหม่ทั้งหมด */
const finalStalls=selectedStalls.filter(s=>!s.dropped&&s.product&&s.struct);
/* รักษาแผงนั่งก้อมในผังที่ยาวขึ้นโดยใช้ช่องกลางเดิม ตรวจขนาดกับร้านข้างเคียงก่อนแทน */
if(!finalStalls.some(st=>st.struct==="tarp")){
 const zone=zoneCenters.local_produce;
 const choices=finalStalls.filter(st=>st.row==="center"&&st.product!=="ice_cream"&&groupCounts[st.group]>1)
  .sort((a,b)=>Math.abs(a.u-zone)-Math.abs(b.u-zone));
 for(const st of choices){
  const box=makeStallBox(st,"tarp");
  if(!fitsFootprint(box,.006,st.box))continue;
  commitStallBox(st,box);st.struct="tarp";st.group="local_produce";st.product="tarp_veg";break;
 }
}
// จัดเตาจริงในโซนอาหารก่อนส่งตำแหน่งให้ระบบควัน
const hot=finalStalls.filter(st=>st.group==="food"&&["tent","cart","table"].includes(st.struct))
 .sort((a,b)=>Math.abs(a.u-zoneCenters.food)-Math.abs(b.u-zoneCenters.food));
let fires=hot.filter(st=>st.product==="grilled").length;
for(const st of hot){
 if(fires>=Math.ceil(finalStalls.length*.08))break;
 if(st.product!=="grilled"){st.product="grilled";fires++}
}
const finalIce=finalStalls.filter(s=>s.product==="ice_cream");
const finalGroups={food:0,local_produce:0,snacks:0,drinks:0,clothing:0,community:0,toys:0};
let finalL=0,finalR=0,finalC=0;
for(const s of finalStalls){
finalGroups[s.group]=(finalGroups[s.group]||0)+1;
if(s.row==="left")finalL++;else if(s.row==="right")finalR++;else finalC++;
}
const capacityShortfall=Math.max(0,normalTarget-finalStalls.length);

assignMarketProducts(finalStalls,seed);
/* คำนวณตำแหน่งร้านค้า/ลูกค้าที่แม่นยำและรหัส stallId คงที่ให้ทุกร้าน */
const marketFixtures=[],lamp=new THREE.Vector3;
for(let i=0;i<finalStalls.length;i++){
const st=finalStalls[i];
st.stallId=marketId+"_st_"+i;
const cs=Math.cos(st.yaw),sn=Math.sin(st.yaw),faceDir=-st.side;
const cOff=st.struct==="tarp"?(.22*faceDir):st.struct==="cart"?(.20*faceDir):(.24*faceDir);
const cw=xform(st.x,st.y,st.z,cs,sn,cOff,0,0);
st.customerAnchor={x:cw[0],y:groundY(cw[0],cw[2]),z:cw[2],yaw:Math.atan2(st.x-cw[0],st.z-cw[2])};
}

/* 3. รวมเรขาคณิตแบบ Static Batching (ลด Draw Calls และคืนหน่วยความจำแม่แบบทันทีหลังรวม) */
let solidPos=[],solidCol=[],cablePos=[],cableCol=[],bulbPos=[],bulbCol=[],coarsePos=[],coarseCol=[];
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
const rngTone=makeRng(seed,0xb02177);
const tones=_LM.tones;
let tone,missingSupport=false;
const pushLocal=(geo,ox,oy,oz,cs,sn,yaw,lx,ly,lz,sx,sy,sz,hex,rx=0,rz=0,P=solidPos,C=solidCol)=>{
const pt=xform(ox,oy,oz,cs,sn,lx,ly,lz);
const bottom=ly-.5*sy;
if(Math.abs(bottom)<1e-6&&rx===0&&rz===0&&(geo===unitBox||geo===unitCyl)){
 const y=groundY(pt[0],pt[2]);
 if(Number.isFinite(y)){const dy=oy-y;pt[1]-=.5*dy;sy+=dy;}else missingSupport=true;
}
if(hex===WARM_BULB||hex===LANTERN_GLOW){lamp.set(...pt);hex=tone[0]}
const before=P.length;
pushGeo(geo,pt[0],pt[1],pt[2],sx,sy,sz,hex,yaw,rx,rz,P,C);
if(stretch!==1)for(let j=before;j<P.length;j+=3){
 const dz=((P[j]-pt[0])*sn+(P[j+2]-pt[2])*cs)*(stretch-1);
 P[j]+=sn*dz;P[j+2]+=cs*dz;
}
if(geo===unitBox&&ly===.008&&sy===.012)for(let j=before;j<P.length;j+=3)P[j+1]+=groundY(P[j],P[j+2])-oy;
};
const SOLID_TENTS=[0x2359a8,0xd6342a,0x2d8a4e,0xeab518,0xe8ecfa,0xd93878,0x388e8e,0xea6a24,0x3b82b6];
const DUAL_TENTS=[[0x2359a8,0xe8ecfa,0x2359a8,0xe8ecfa],[0xd6342a,0xe8ecfa,0xd6342a,0xe8ecfa],[0xea6a24,0xe8ecfa,0xea6a24,0xe8ecfa],[0x2d8a4e,0xeab518,0x2d8a4e,0xeab518],[0xd93878,0xe8ecfa,0x2359a8,0xe8ecfa],[0xd6342a,0xeab518,0x2359a8,0x2d8a4e]];
const UMB_RAINBOW=[0xd6342a,0xeab518,0x2d8a4e,0x2359a8,0xd93878,0x38bcc8];
const WOOD_COLORS=[0xebcca8,0xf8f0dc,0xd6be95];
const CRATE_COLORS=[0x2564eb,0xeab518,0xdc2626,0x16a34a];
const CLOTH_COLORS=[0xe11d48,0x2563eb,0xf59e0b,0x10b981,0xf4f4f5,0x7c3aed,0xf97316,0x14b8a6];
const WARM_BULB=0xfff4c4,LANTERN_GLOW=0xffdd88,EMBER_COL=_LM.stallLamp.emberColor;
const grillPts=[];
const vendorSpots=[];
const shopSpots=[];
/* รายละเอียดสินค้าใช้เมชต้นแบบและแบตช์เดิม พิกัดแนวนอนเป็นสัดส่วนพื้นวางจริง */
const drawProducts=(st,ox,oy,oz,cs,sn,yaw,tx,ty,tw,td)=>{
 const id=st.template.id,face=-st.side;
 const seedColor=makeRng(seed,0x1ace7013^st.id),choose=palette=>pick(seedColor,palette);
 const put=(geo,x,y,z,w,h,d,c,rx=0,rz=0)=>{
  const px=tx+x*tw*face,pz=z*td;
  let base=oy;
  if(st.struct==="tarp"){
   const pt=xform(ox,oy,oz,cs,sn,px,0,pz),floor=groundY(pt[0],pt[2]);
   if(Number.isFinite(floor))base=floor;
  }
  pushLocal(geo,ox,base,oz,cs,sn,yaw,px,ty+y,pz,w*tw,h,d*td,c,rx,rz*face);
  if(st.isInterior)pushLocal(geo,ox,base,oz,cs,sn,yaw,px,ty+y,pz,w*tw,h,d*td,c,rx,rz*face,coarsePos,coarseCol);
 };
 const box=(...a)=>put(unitBox,...a),round=(...a)=>put(unitIco,...a);
 const can=(...a)=>put(unitCyl,...a),tip=(...a)=>put(unitCone,...a);
 const leaves=[0x478637,0x82b945,0x63a448,0xa7ce58],red=0xd7472d,yellow=0xffc43d,ivory=0xffedbf;
 const tray=(c)=>box(0,.008,0,.82,.016,.84,c);
 // ปรับสีและรูปทรงจากสินค้าเดิม โดยไม่สุ่มระหว่างเฟรม
 switch(id){
 case 1:case 3:case 4:{
  tray(0xb48a55);
  for(let k=-1;k<=1;k++)for(const i of [-1,1]){
   const x=i*.19,z=k*.24;
   if(id===1){
    round(x,.035,z,.26,.046,.18,choose(leaves));
    tip(x+.05,.062,z,.16,.068,.14,choose(leaves),.38,-.42);
    tip(x-.07,.064,z,.16,.073,.14,choose(leaves),-.4,.48);
   }else if(id===3){
    if(i===1){
     round(x,.04,z,.26,.056,.16,k===0?0x834b98:0x94bf58);
     tip(x,.071,z,.11,.022,.074,0x367744);
    }else for(const sign of [-1,1])tip(x,.03,z+sign*.045,.09,.058,.07,k?red:0xf78229,0,1.28);
   }else{
    const h=k===0?.041:.03;
    box(x,.016+h*.5,z,.078,h,.05,ivory);
    round(x,.016+h,z,.29,.036,.174,choose([0x956039,0xd6a772,0xf1d7a2]));
   }
  }break;
 }
 case 6:
  for(let k=-1;k<=1;k++){
   const x=k===0?.10:-.09,z=k*.278;
   round(x,.041,z,.38,.095,.217,k===0?0xf6b328:0xe19428);
   for(const j of [-1,0,1])tip(x+j*.067,.102,z,.13,.056,.085,leaves[1+j],0,-j*.57);
  }break;
 case 7:
  for(let k=-1;k<=1;k++){
   round(-.15,.032,k*.24,.32,.072,.19,choose([0x72973d,0x99ac42,0xd7c886]));
   can(-.15,.064,k*.24,.13,.006,.073,ivory);
   for(const j of [-1,0,1])round(.15+.043*Math.abs(j),.023,k*.24+j*.057,.28,.036,.064,yellow,.15,j*.32);
  }break;
 case 8:
  for(let k=-1;k<=1;k++){
   const z=k*.28;
   round(-.105,.041,z,.44,.094,.24,0x28643c);
   round(-.105,.041,z,.30,.098,.248,0x76a440);
   round(.22,.019,z,.207,.042,.21,0xb8d85c);
   round(.22,.029,z,.196,.04,.183,0xed5547);
  }break;
 case 9:case 10:
  for(let k=-1;k<=1;k++){
   const z=k*.279;
   box(0,.015,z,.76,.03,.24,choose(CRATE_COLORS));
   for(let j=-1;j<=1;j++){
    const mango=id===9&&k===1;
    round(j*.225,.043,z,.237,mango?.067:.053,mango?.185:.145,
     id===10?choose([0xfacc15,0xf97316,0xe95641,0x75ae4a,0xa855b5]):mango?yellow:0xfd8622,mango?.45:0);
   }
  }break;
 case 15:
  tray(0x467c4d);
  for(let k=-2;k<=2;k++){
   const z=k*.152,c=choose([0x81cb74,0xfccc49,0xee8394,0xc084cc,0xf7e997]);
   box(0,.029,z,.63,.026,.12,c);box(0,.046,z,.63,.008,.12,ivory);
  }break;
 case 17:
  for(let k=-2;k<=2;k++){
   const z=k*.16,x=(k%2)*.11;
   can(x,.038,z,.22,.076,.126,[0x9b3354,0xec9b22,0x699c41,0x774284,0xe34132][k+2]);
   can(x,.08,z,.234,.008,.14,ivory);
   box(x,.097,z,.022,.03,.016,0xe5f6fb,.13);
  }break;
 case 19:
  for(let k=-1;k<=1;k++){
   const z=k*.271;
   box(0,.018,z,.79,.036,.24,0xb8c1c3);
   box(0,.039,z,.675,.009,.19,[0xbf592a,0x7f993c,0xe4972f][k+1]);
   for(const j of [-1,1])round(j*.14,.048,z,.16,.023,.08,j<0?0x5f923d:ivory);
  }break;
 case 20:
  for(let k=-2;k<=2;k++){
   const z=k*.155,h=.069+.017*(k&1);
   box(0,h*.5,z,.32,h,.124,CLOTH_COLORS[k+2]);
   box(0,h,z,.18,.013,.14,ivory);
   box(.164,h*.51,z,.012,.021,.085,0xffe49a);
  }break;
 case 21:case 22:
  tray(id===21?0xcde5ee:0xbb915e);
  for(let k=-2;k<=2;k++){
   const z=k*.15,c=id===21?choose([0x647c89,0x7195a1,0x536677]):choose([0xcc8845,0xb67437,0xe0a44f]);
   round(.054,.031,z,.54,.031,.12,c);
   tip(-.258,.031,z,.15,.029,.135,c,0,-Math.PI/2);
   round(.207,.044,z,.047,.009,.025,0x2b3036);
  }break;
 case 25:
  for(let k=-1;k<=1;k++){
   const z=k*.264;
   box(0,.012,z,.77,.024,.216,0x95a6a4);
   for(let j=-1;j<=1;j++)round(j*.22,.04,z,.18,.047,.113,k===0?0xfff8e3:0xd7965f);
  }break;
 case 28:case 30:case 41:case 49:
  for(let k=-1;k<=1;k++){
   const z=k*.27;
   if(id===28){
    can(0,.021,z,.43,.042,.235,0xc49c62);
    round(0,.044,z,.36,.047,.194,[0xb33120,0xd48428,0x8b5f39][k+1]);
    if(k<0)for(const j of [-1,0,1])tip(.12*j,.062,z,.062,.05,.051,red,.8,j*.4);
   }else if(id===30){
    can(0,.043,z,.36,.086,.19,[0xb88932,0xa0a240,0xc97339][k+1]);
    can(0,.088,z,.32,.011,.186,k?red:0x418a9a);
    box(.158,.045,z,.023,.028,.091,ivory);
   }else if(id===41){
    can(0,.034,z,.44,.068,.232,choose([0xd9a05b,0xc28742,0xe6be8a]));
    can(0,.066,z,.47,.012,.248,0xebbe7f);
    can(0,.072,z,.39,.003,.21,0x855432);
    can(0,.027,z,.454,.008,.24,0x9c6332);
   }else{
    const hue=[0x31bbb5,0xe85b83,0x439ad9];
    for(let j=0;j<3;j++)can(0,.016+j*.021,z,.4+j*.036,.032,.211+j*.013,hue[(j+k+1)%3]);
    can(0,.073,z,.367,.004,.19,0x375d86);
   }
  }break;
 case 40:
  for(const k of [-1,0,1]){
   const z=k*.255;
   if(k===0){can(0,.012,z,.57,.022,.26,0xe0ad5e);can(0,.042,z,.38,.044,.18,0xd69547)}
   else{
    box(0,.032,z,.28,.064,.205,k>0?0xd96047:0x2d9690);
    for(const j of [-1,1])box(0,.079,z+j*.059,.037,.036,.019,ivory);
    box(0,.096,z,.037,.009,.138,ivory);
   }
  }break;
 case 44:case 45:
  for(let k=-1;k<=1;k++){
   const z=k*.265;
   can(0,.027,z,.315,.054,.173,id===44?0x39918c:0xb45329);
   box(0,.072,z,.033,.05,.021,0x518448);
   for(const j of [-1,1])round(j*.113,.089,z,.276,.042,.105,choose(leaves),0,j*.48);
   if(id===44){
    for(let j=-1;j<=1;j++)round(j*.128,.113,z+j*.034,.182,.044,.124,choose([0xfacc15,0xf97316,0xf472b6,0xfff6ce,0xef4444]));
   }else tip(0,.112,z,.24,.067,.129,choose(leaves));
  }break;
 }
};
/* ร้านเสื้อผ้าใช้ตำแหน่งว่างในขอบเขตแผงเดิม เสาไฟอยู่ด้านข้างของราว หันเลนส์เข้าหาจุดกึ่งกลางเสมอ */
const rackSpots=[];
const addRacks=(st,ox,oy,oz,cs,sn,yaw,face)=>{
 const {id,racks}=st.template,metal=0x475359,jeans=[0x355273,0x254469,0x537ca3,0x738fa9,0x293d55];
 const rng=makeRng(seed,st.id^0xbc8255f),start=solidPos.length,farStart=coarsePos.length;
 const bar=(x,y,z,w,h,d,color,far=false,rx=0)=>{
  pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,x*face,y,z,w,h,d,color,rx);
  if(far)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,x*face,y,z,w,h,d,color,0,0,coarsePos,coarseCol);
 };
 for(let i=0;i<racks;i++){
  const x=(racks===2?i:i-1)*.064;
  bar(x,.34,0,.012,.014,.356,metal,true);
  for(const z of [-.174,.174]){
   bar(x,.17,z,.011,.34,.011,metal);
   bar(x,.006,z,.056,.012,.017,metal);
  }
  for(let j=-2;j<=2;j++){
   const z=.062*j,c=pick(rng,id===33?jeans:CLOTH_COLORS),h=id===37?.153:.12;
   bar(x,.323,z,.007,.025,.007,metal);
   if(id===33){
    bar(x,.289,z,.046,.052,.042,c);
    for(const side of [-1,1])bar(x,.201,z+side*.012,.041,.13,.018,c);
    bar(x,.301,z,.048,.009,.043,0xa2b6cb);
   }else{
    bar(x,.315-h/2,z,.044,h,.034,c);
    for(const side of [-1,1])bar(x,id===37?.256:.287,z+side*.022,.04,id===37?.092:.043,.012,c,false,side*.15);
    if(id===37){
     bar(x,.31,z,.048,.026,.037,0xe3d9bf);
     bar(x+.022,.232,z,.004,.134,.004,0x344052);
    }
   }
   // ระยะไกลใช้เพียงเงารวมของชุด ไม่เพิ่มเมชแยก
   pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,x*face,.241,z,.045,id===33?.171:h,.046,c,0,0,coarsePos,coarseCol);
  }
 }
 const pole=xform(ox,oy,oz,cs,sn,.082*face,0,-.145),base=groundY(pole[0],pole[2]);
 const source=new THREE.Vector3(pole[0],oy+.46,pole[2]);
 const target=new THREE.Vector3(...xform(ox,oy,oz,cs,sn,(racks===2?.032:0)*face,.232,0));
 const axis=target.clone().sub(source).normalize(),az=Math.atan2(axis.x,axis.z);
 const tilt=Math.atan2(-axis.y,Math.hypot(axis.x,axis.z)),lens=source.clone().addScaledVector(axis,.023);
 const spec=_LM.spotlight,ph=source.y-base;
 if(!Number.isFinite(ph)||ph<=0){missingSupport=true;return}
 for(const [P,C] of [[solidPos,solidCol],[coarsePos,coarseCol]]){
  pushGeo(unitCyl,source.x,base+ph*.5,source.z,.012,ph,.012,spec.poleColor,0,0,0,P,C);
  pushGeo(unitBox,source.x,source.y,source.z,.068,.042,.042,spec.housingColor,az,tilt,0,P,C);
 }
 pushGeo(unitBox,lens.x,lens.y,lens.z,.055,.031,.004,spec.lensColor,az,tilt,0,bulbPos,bulbCol);
 rackSpots.push({id:st.stallId+"_rack_spot",x:lens.x,y:lens.y,z:lens.z,axis,target,
  r:spec.r*_LM.rackSpot.glowScale,alpha:spec.alpha,tint:spec.tint,start,end:solidPos.length,farStart,farEnd:coarsePos.length});
};
const addMerchandise=(st,ox,oy,oz,cs,sn,yaw,tx,ty,tw,td)=>{
const pr=st.product;
if(st.template){
 for(let i=0;i<colorSteps[st.baseProduct];i++)rngColor();
 drawProducts(st,ox,oy,oz,cs,sn,yaw,tx,ty,tw,td);
 return;
}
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
const steam=xform(ox,oy,oz,cs,sn,tx,ty+0.049,-0.15*td);grillPts.push({x:steam[0],y:steam[1],z:steam[2]});
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.024,-.15*td,.12,.038,.12,0x3f3f46);
for(let k=0;k<4;k++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+((k%2)-.5)*.06,ty+.026,.05*td+k*.045,.042,.028,.042,pick(rngColor,[0xd97706,0xf59e0b,0xb45309]));
}else if(pr==="noodles"){
const steam=xform(ox,oy,oz,cs,sn,tx,ty+0.086,-0.18*td);grillPts.push({x:steam[0],y:steam[1],z:steam[2]});
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.045,-.18*td,.10,.075,.10,0xd4d4d8);
for(let k=0;k<3;k++)pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.022,.02*td+k*.09*td,.068,.028,.068,0xf8fafc);
}else if(pr==="popcorn"){
// ถาดข้าวโพดคั่ว ถ้วยลาย และหลังคาตู้โปร่ง
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.016,0,.65*tw,.022,.62*td,0xfaf1d7);
for(const a of [-1,1])for(const b of [-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx+a*.28*tw,ty+.077,b*.27*td,.009,.13,.009,0xb45309);
for(const k of [-1,0,1]){
 pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.05,k*.18*td,.055,.05,.055,k?0xe84435:0xfff7e2);
 pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.081,k*.18*td,.067,.05,.066,k?0xffdf74:0xffeda2);
}
for(let j=-2;j<=2;j++)pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.145,j*.136*td,.72*tw,.014,.136*td,j%2?0xfff7e2:0xd84032);
}else if(pr==="roti"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.020,-.12*td,.13,.024,.13,0x27272a);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.034,-.12*td,.085,.008,.085,0xfde047);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx,ty+.025,.16*td,.09,.036,.12,0xfef9c3);
}else if(pr==="coconut"){
for(let k=-2;k<=2;k++)pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx+(k%2)*.03,ty+.032,k*.15*td,.062,.058,.062,pick(rngColor,[0x16a34a,0x4d7c0f,0xfef3c7]));
}else if(pr==="ice_cream"){
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,tx,ty+.055,0,.14,.095,.14,0x94a3b8);
pushLocal(unitCone,ox,oy,oz,cs,sn,yaw,tx,ty+.11,.15*td,.042,.055,.042,0xfef3c7);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,tx,ty+.14,.15*td,.038,.032,.038,0xf472b6);
}else if(pr==="shoes"){
for(let k=-2;k<=2;k++)for(const s2 of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,tx+s2*.055,ty+.018,k*.15*td,.062,.024,.032,pick(rngColor,[0x18181b,0xf4f4f5,0xdc2626,0x2563eb,0x92400e]));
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
stretch=depth;
// ระยะโครงป้ายและชายคาอ้างจากผังเดียวกับเมชหลังคาและไฟ
const facade=hallSpec?{
 width:hallSpec.frontWidth-.24,aspect:4.4,
 front:hallSpec.sFrontStart-.14,back:hallSpec.sMainStart+.02,signS:hallSpec.sFrontStart-.18,
 bottom:hallSpec.frontEaveH+.01,halfT:.012,spots:3
}:null;
if(facade)facade.height=+(facade.width/facade.aspect).toFixed(4);
const hallPeriodBufs=hallSpec?{morning:null,golden:null,night:null}:null;
// ส่งเฉพาะแนวคลุมจริงให้ Core ลูกโป่ง แยกจากสิ่งกีดขวางของผู้เดิน
const balloonCovers=[];
const _emitStallLoop=(stList,period=null)=>{
for(const st of stList){
tone=pick(rngTone,tones);
const offsets=[-.21,-.12,0,.12,.21];
let support=-Infinity;
for(const i of offsets)for(const j of offsets)support=Math.max(support,groundY(st.x+st.rx*i+st.tx*j*depth,st.z+st.rz*i+st.tz*j*depth));
if(!Number.isFinite(support))return blocked("BLOCKED_SUPPORT");
if(st.struct==="cart"){
 const a=groundY(st.x-.11*depth*st.tx,st.z-.11*depth*st.tz),b=groundY(st.x+.11*depth*st.tx,st.z+.11*depth*st.tz);
 st.y=Math.max(a,b,support-.08);
}else if(st.struct!=="tarp")st.y=support;
const ox=st.x,oy=st.y,oz=st.z,yaw=st.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
const faceDir=-st.side;
const W=st.row==="center"?.41:.44,D=st.row==="center"?.42:.43;
const hw=.5*W,hd=.5*D;
const canopy=(offset,halfW,halfD,top)=>balloonCovers.push({
 x:ox+offset*cs,z:oz-offset*sn,rx:cs,rz:-sn,tx:sn,tz:cs,
 hw:halfW,hl:halfD*stretch,top:oy+top,period
});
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
st.coverH=H+roofH;canopy(0,hw,hd,st.coverH);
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
}else if(st.struct==="umbrella"){
/* ร่มแม่ค้าตลาดแบบดั้งเดิม 8 กลีบ เส้นผ่านศูนย์กลาง 1.28 เท่าความยาวโต๊ะ เสาตรงอยู่หลังโต๊ะไม่ทะลุแผ่นโต๊ะหรือตัวแม่ค้า */
const ty=.16,tw=.22,td=.34,tx=faceDir*.04;
const poleX=tx-faceDir*(.5*tw+.028),poleZ=0;
const H=.45,rad=.215;st.coverH=H+rad;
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
canopy(poleX,rad,rad,apex[1]-oy);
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
}else if(st.struct==="table"){
const ty=.165,tw=.26,td=.38;
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,ty,0,tw,.022,td,pick(rngColor,WOOD_COLORS));
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,ty,0,tw,.022,td,pick(rngColor,WOOD_COLORS),0,0,coarsePos,coarseCol);
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,sx*.42*tw,.5*ty,sz*.42*td,.015,ty,.015,0x64748b);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,0,ty+.011,tw,td);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.024,.36*td,.026,.014,.026,0x334155);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.048,.36*td,.028,.034,.028,LANTERN_GLOW,0,0,bulbPos,bulbCol);
pushLocal(unitCone,ox,oy,oz,cs,sn,yaw,faceDir*.07,ty+.072,.36*td,.038,.016,.038,0x334155);
}else if(st.struct==="tarp"){
const tarpCol=pick(rngColor,[0x2563eb,0x1d4ed8,0xea580c,0x16a34a,0xd97706]);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.008,0,.32,.012,.38,tarpCol);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.008,0,.32,.012,.38,tarpCol,0,0,coarsePos,coarseCol);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,faceDir*.06,.014,.28,.34);
vendorSeated=true;vendorLocalX=-faceDir*.15;vendorLocalZ=0;
const seatBase=groundY(ox+cs*vendorLocalX,oz-sn*vendorLocalX);
pushLocal(unitBox,ox,seatBase,oz,cs,sn,yaw,vendorLocalX,.068,0,.095,.018,.095,0x92400e);
for(const sx of[-1,1])for(const sz of[-1,1])pushLocal(unitBox,ox,seatBase,oz,cs,sn,yaw,vendorLocalX+sx*.034,.034,sz*.034,.014,.068,.014,0x78350f);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.14,.020,.16,.024,.014,.024,0x334155);
pushLocal(unitCyl,ox,oy,oz,cs,sn,yaw,faceDir*.14,.042,.16,.026,.032,.026,LANTERN_GLOW,0,0,bulbPos,bulbCol);
}else if(st.struct==="cart"){
const bodyCol=pick(rngColor,[0x14a39a,0x2563eb,0xf59e0b,0x16a34a,0xe8ecfa]);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.15,0,.22,.12,.36,bodyCol);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.15,0,.22,.12,.36,bodyCol,0,0,coarsePos,coarseCol);
for(const side of [-1,1])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,side*.111,.17,0,.005,.023,.35,0xfff7df);
for(const sz of[-.11,.11]){
const wy=groundY(ox+sz*sn*depth,oz+sz*cs*depth),r=.055;
const support=oy+.10-wy-r;
if(support>0)pushLocal(unitBox,ox,wy,oz,cs,sn,yaw,0,r+support*.5,sz,.022,support,.024,0x475569);
pushLocal(unitCyl,ox,wy,oz,cs,sn,yaw,0,r,sz,r*2,.028,r*2,0x18181b,0,.5*Math.PI);
}
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,.21,.22,.18,.016,.016,0x475569);
const cartRoof={y:.38,w:.26,h:.016,d:.38};
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,0,cartRoof.y,0,cartRoof.w,cartRoof.h,cartRoof.d,pick(rngColor,SOLID_TENTS));
canopy(0,cartRoof.w*.5,cartRoof.d*.5,cartRoof.y+cartRoof.h*.5);
for(const sx of[-.10,.10])for(const sz of[-.16,.16])pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,sx,.29,sz,.014,.18,.014,0x475569);
addMerchandise(st,ox,oy,oz,cs,sn,yaw,0,.21,.20,.32);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.08,.365,0,.008,.03,.008,0x111827,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,faceDir*.08,.338,0,.032,.034,.032,WARM_BULB,0,0,bulbPos,bulbCol);
}else{
// คงลำดับสีโครงร้านถัดไปและหลอดเดิมบนราวกลาง
for(let k=0;k<(st.reservedTent?10:5);k++)rngColor();
addRacks(st,ox,oy,oz,cs,sn,yaw,faceDir);
pushLocal(unitBox,ox,oy,oz,cs,sn,yaw,faceDir*.04,.36,0,.04,.010,.010,0x1f2937,0,0,cablePos,cableCol);
pushLocal(unitIco,ox,oy,oz,cs,sn,yaw,faceDir*.065,.345,0,.028,.030,.028,WARM_BULB,0,0,bulbPos,bulbCol);
}
const vp=xform(ox,oy,oz,cs,sn,vendorLocalX,0,vendorLocalZ);
const footY=groundY(vp[0],vp[2]),seatTopWorld=vendorSeated?footY+.077:null;
marketFixtures.push({id:st.stallId+"_lamp",period,x:lamp.x,y:lamp.y,z:lamp.z,r:_LM.stallLamp.r,alpha:_LM.stallLamp.alpha,tint:tone[1]});
vendorSpots.push({x:vp[0],y:footY,seatTopWorld,z:vp[2],yaw:yaw+(faceDir>0?.5*Math.PI:-.5*Math.PI),isBBQ:st.product==="grilled",seated:vendorSeated,stall:st});
const sp=xform(ox,oy,oz,cs,sn,faceDir*(hw+.17),0,0);
shopSpots.push({x:sp[0],z:sp[2],faceYaw:yaw+(faceDir>0?-.5*Math.PI:.5*Math.PI)});
}
/* ลบโคมไฟถนนสาธารณะที่ระบบตลาดสร้างขึ้นออกทั้งหมด คงไว้เฉพาะไฟร้านค้าและสปอร์ตไลท์บ้านลมเสาเดียว */

};
if(hallSpec){
 /* สร้างชุดเมช 3 ช่วงเวลา (morning/golden/night) ครั้งเดียวจากแม่แบบร้านกลางเดิม ผังและ slotId คงที่ */
 for(const per of ["morning","golden","night"]){
  solidPos=[];solidCol=[];cablePos=[];cableCol=[];bulbPos=[];bulbCol=[];coarsePos=[];coarseCol=[];
  for(const st of finalStalls){st.struct=st.periodStructs[per];}
  _emitStallLoop(finalStalls,per);
  hallPeriodBufs[per]={solidPos,solidCol,cablePos,cableCol,bulbPos,bulbCol,coarsePos,coarseCol};
 }
 for(const st of finalStalls){st.struct=st.periodStructs.morning;}
 solidPos=[];solidCol=[];cablePos=[];cableCol=[];bulbPos=[];bulbCol=[];coarsePos=[];coarseCol=[];
 /* สร้างพื้นคอนกรีตต่อเนื่องตามระดับ Land จริง ฐานรากปิดช่องว่าง ทางลาดเชื่อมถนน โครงเหล็กแดง และแผงภายในจากแม่แบบกลางจริง */
 const hs=hallSpec;
 const fA0=hs.bldgCenterA-.5*hs.frontWidth,fA1=hs.bldgCenterA+.5*hs.frontWidth;
 const mA0=hs.bldgCenterA-.5*hs.mainWidth,mA1=hs.bldgCenterA+.5*hs.mainWidth;
 const oA0=hs.bldgCenterA-hs.frontOpenHalfW,oA1=hs.bldgCenterA+hs.frontOpenHalfW;
 const pA0=hs.bldgCenterA-hs.portalHalfW,pA1=hs.bldgCenterA+hs.portalHalfW;
 const bY=hs.floorTopY;
 const hPt=(a,y,s)=>{const w=hs.toW(a,s);return[w.x,y,w.z];};
 const hQuad=(a0,y0,s0,a1,y1,s1,a2,y2,s2,a3,y3,s3,hex,P=solidPos,C=solidCol)=>{
  const p0=hPt(a0,y0,s0),p1=hPt(a1,y1,s1),p2=hPt(a2,y2,s2),p3=hPt(a3,y3,s3);
  tri(...p0,...p1,...p2,hex,P,C);tri(...p0,...p2,...p3,hex,P,C);
  tri(...p0,...p2,...p1,hex,P,C);tri(...p0,...p3,...p2,hex,P,C);
 };
 const floorHex=0x9aa4ae,skirtHex=0x8c96a0,redFrame=new THREE.Color(_LM.redSign.background).getHex(),trimTeal=0x4a8f8f,coarseWall=_LM.zincRoof.color;
 /* พื้นอาคารต่อเนื่องทั้งส่วนหน้า (1:1) และอาคารหลัก (3:4) เหนือระดับดินสูงสุด ไม่ตัดดินและไม่ลอย */
 hQuad(fA0,bY,hs.sFrontStart,fA1,bY,hs.sFrontStart,fA1,bY,hs.sMainStart,fA0,bY,hs.sMainStart,floorHex);
 hQuad(mA0,bY,hs.sMainStart,mA1,bY,hs.sMainStart,mA1,bY,hs.sMainBack,mA0,bY,hs.sMainBack,floorHex);
 /* ทางลาดคอนกรีตเชื่อมระดับพื้นภายนอกสู่ประตูหน้าอาคาร */
 hQuad(oA0,hs.rampStartY,hs.sFrontStart-hs.rampLen,oA1,hs.rampStartY,hs.sFrontStart-hs.rampLen,oA1,bY,hs.sFrontStart,oA0,bY,hs.sFrontStart,floorHex);
 /* F5: ฐานราก/สเกิร์ตแนบพื้นดินรอบอาคาร โดยเว้นช่วงปากทางลาดด้านหน้า (oA0..oA1) ไม่ตัดขวางทางเข้า */
 const skY=hs.skirtBottomY;
 if(oA0>fA0+.01)hQuad(fA0,skY,hs.sFrontStart,oA0,skY,hs.sFrontStart,oA0,bY,hs.sFrontStart,fA0,bY,hs.sFrontStart,skirtHex);
 if(fA1>oA1+.01)hQuad(oA1,skY,hs.sFrontStart,fA1,skY,hs.sFrontStart,fA1,bY,hs.sFrontStart,oA1,bY,hs.sFrontStart,skirtHex);
 /* ขอบข้างทางลาดลงดิน */
 hQuad(oA0,skY,hs.sFrontStart-hs.rampLen,oA0,skY,hs.sFrontStart,oA0,bY,hs.sFrontStart,oA0,hs.rampStartY,hs.sFrontStart-hs.rampLen,skirtHex);
 hQuad(oA1,skY,hs.sFrontStart-hs.rampLen,oA1,skY,hs.sFrontStart,oA1,bY,hs.sFrontStart,oA1,hs.rampStartY,hs.sFrontStart-hs.rampLen,skirtHex);
 hQuad(fA0,skY,hs.sFrontStart,fA0,skY,hs.sMainStart,fA0,bY,hs.sMainStart,fA0,bY,hs.sFrontStart,skirtHex);
 hQuad(fA1,skY,hs.sFrontStart,fA1,skY,hs.sMainStart,fA1,bY,hs.sMainStart,fA1,bY,hs.sFrontStart,skirtHex);
 hQuad(mA0,skY,hs.sMainStart,fA0,skY,hs.sMainStart,fA0,bY,hs.sMainStart,mA0,bY,hs.sMainStart,skirtHex);
 hQuad(fA1,skY,hs.sMainStart,mA1,skY,hs.sMainStart,mA1,bY,hs.sMainStart,fA1,bY,hs.sMainStart,skirtHex);
 hQuad(mA0,skY,hs.sMainStart,mA0,skY,hs.sMainBack,mA0,bY,hs.sMainBack,mA0,bY,hs.sMainStart,skirtHex);
 hQuad(mA1,skY,hs.sMainStart,mA1,skY,hs.sMainBack,mA1,bY,hs.sMainBack,mA1,bY,hs.sMainStart,skirtHex);
 const rearOpen=!!cfg.building?.main?.rearVisualOpening;
 if(rearOpen){
  if(pA0>mA0+.01)hQuad(mA0,skY,hs.sMainBack,pA0,skY,hs.sMainBack,pA0,bY,hs.sMainBack,mA0,bY,hs.sMainBack,skirtHex);
  if(mA1>pA1+.01)hQuad(pA1,skY,hs.sMainBack,mA1,skY,hs.sMainBack,mA1,bY,hs.sMainBack,pA1,bY,hs.sMainBack,skirtHex);
  const rLandY=hs.rearDoorLandY+.008;
  hQuad(pA0,bY,hs.sMainBack,pA1,bY,hs.sMainBack,pA1,rLandY,hs.sMainBack+hs.rampLen,pA0,rLandY,hs.sMainBack+hs.rampLen,floorHex);
  hQuad(pA0,skY,hs.sMainBack,pA0,skY,hs.sMainBack+hs.rampLen,pA0,rLandY,hs.sMainBack+hs.rampLen,pA0,bY,hs.sMainBack,skirtHex);
  hQuad(pA1,skY,hs.sMainBack,pA1,skY,hs.sMainBack+hs.rampLen,pA1,rLandY,hs.sMainBack+hs.rampLen,pA1,bY,hs.sMainBack,skirtHex);
  hQuad(pA0,skY,hs.sMainBack+hs.rampLen,pA1,skY,hs.sMainBack+hs.rampLen,pA1,rLandY,hs.sMainBack+hs.rampLen,pA0,rLandY,hs.sMainBack+hs.rampLen,skirtHex);
 }else{
  hQuad(mA0,skY,hs.sMainBack,mA1,skY,hs.sMainBack,mA1,bY,hs.sMainBack,mA0,bY,hs.sMainBack,skirtHex);
 }
 /* โครงเหล็กแดงด้านหน้าส่วนเปิดโล่ง (เสาซ้าย-ขวา + คานบน + ขอบชายคาฟ้าอมเขียว) */
 hQuad(fA0,bY+hs.frontWallH-.05,hs.sFrontStart-.01,fA1,bY+hs.frontWallH-.05,hs.sFrontStart-.01,fA1,bY+hs.frontWallH+.02,hs.sFrontStart-.01,fA0,bY+hs.frontWallH+.02,hs.sFrontStart-.01,redFrame);
 for(const colA of[fA0+.04,fA1-.04]){
  hQuad(colA-.03,bY,hs.sFrontStart-.015,colA+.03,bY,hs.sFrontStart-.015,colA+.03,bY+hs.frontWallH,hs.sFrontStart-.015,colA-.03,bY+hs.frontWallH,hs.sFrontStart-.015,redFrame);
 }
 /* กรอบประตูเชื่อมภายในสีแดง (ระหว่างส่วนหน้าและอาคารหลัก) */
 for(const colA of[pA0-.02,pA1+.02]){
  hQuad(colA-.02,bY,hs.sMainStart-.01,colA+.02,bY,hs.sMainStart-.01,colA+.02,bY+hs.frontWallH,hs.sMainStart-.01,colA-.02,bY+hs.frontWallH,hs.sMainStart-.01,redFrame);
 }
 hQuad(pA0,bY+hs.frontWallH-.04,hs.sMainStart-.01,pA1,bY+hs.frontWallH-.04,hs.sMainStart-.01,pA1,bY+hs.frontWallH+.01,hs.sMainStart-.01,pA0,bY+hs.frontWallH+.01,hs.sMainStart-.01,redFrame);
 /* ขอบชายคาหน้าสีฟ้าอมเขียวใต้แนวหลังคาหน้า */
 hQuad(fA0-.05,bY+hs.frontEaveH-.04,facade.front,fA1+.05,bY+hs.frontEaveH-.04,facade.front,fA1+.05,bY+hs.frontEaveH,facade.front,fA0-.05,bY+hs.frontEaveH,facade.front,trimTeal);
 /* S4: กรอบช่องเปิดด้านหลังอาคารหลักสีแดง (สูง 0.68u เปิดเพื่อการมองเห็นเท่านั้น ผนัง collision ด้านหลังยังคงปิดเต็มแนว) */
 const rOpenH=hs.rearOpenH||hs.frontWallH;
 const hallLight=(a,y,s,i)=>{
  const pos=hs.toW(a,s);
  marketFixtures.push({id:marketId+"_opening_"+i,aperture:true,x:pos.x,y:y+bY,z:pos.z,r:_LM.stallLamp.r,alpha:_LM.stallLamp.alpha*.55,tint:tones[i%tones.length][1]});
 };
 let li=0;
 for(const a of[mA0,mA1])for(const o of hs.sideWindows?.openings||[])hallLight(a,(hs.sideWindows.bottomU+hs.sideWindows.topU)*.5,(o.s0+o.s1)*.5,li++);
 // รวมโครง โคมและเลนส์ในแบตช์เดิมทั้งระยะใกล้และไกล งดจุดแสงกลางประตู
 const A=hs.bldgCenterA,F=facade,angle=Math.atan2(hs.esx,hs.esz),steel=_LM.spotlight.poleColor;
 const part=(a,y,s,w,h,d,c,tilt=0,lit=false,geo=unitBox,roll=0)=>{
  const pt=hPt(a,bY+y,s);
  pushGeo(geo,...pt,w,h,d,c,angle,tilt,roll,lit?bulbPos:solidPos,lit?bulbCol:solidCol);
  return pt;
 };
 const light=(id,pt,opt,tint)=>marketFixtures.push({id:marketId+"_"+id,aperture:true,
  x:pt[0],y:pt[1],z:pt[2],r:opt.r,alpha:opt.alpha,tint});
 const slope=Math.atan2(hs.frontBackH-hs.frontEaveH,F.back-F.front);
 const tubeLen=hs.pitch*.85,white=tones[tones.length-1];
 for(const side of [-1,1]){
  const a=A+side*hs.frontWidth*.25;
  for(let i=0;i<3;i++){
   const s=hs.sFrontStart+hs.frontDepth*(i+.5)/3;
   const y=hs.frontEaveH+(s-F.front)*Math.tan(slope);
   part(a,y-.009,s,tubeLen+.035,.02,.058,steel,-slope);
   const pt=part(a,y-.029,s,tubeLen,.026,.026,white[0],0,true,unitCyl,Math.PI/2);
   light("tube_front_"+side+"_"+i,pt,_LM.stallLamp,white[1]);
  }
  const aBack=A+side*hs.mainWidth*.25,yBack=hs.mainEaveH-.042;
  part(aBack,yBack,hs.sMainBack+.011,tubeLen+.035,.058,.024,steel);
  const pt=part(aBack,yBack,hs.sMainBack+.033,tubeLen,.026,.026,white[0],0,true,unitCyl,Math.PI/2);
  light("tube_rear_"+side,pt,_LM.stallLamp,white[1]);
  // เหล็กตั้งขนาบแผ่นป้าย เชื่อมคานรับใต้ชายคาและแขนยึดเฉียงกลับเข้าตัวอาคาร
  const post=A+side*(F.width*.5+.012),base=hs.frontWallH-.018;
  part(post,(base+F.bottom+F.height)*.5,F.signS,.028,F.bottom+F.height-base,.038,steel);
  part(post,base,(hs.sFrontStart+F.signS)*.5,.034,.03,hs.sFrontStart-F.signS+.02,steel);
  const run=F.front-F.signS+hs.pitch*.25,baseY=hs.frontEaveH+hs.pitch*.25*Math.tan(slope);
  const rise=F.bottom+F.height*.48-baseY;
  part(post,baseY+rise*.5,F.signS+run*.5,.019,.019,Math.hypot(rise,run),steel,Math.atan2(rise,run));
 }
 for(const y of [F.bottom-.01,F.bottom+F.height+.01])part(A,y,F.signS,F.width+.052,.024,.038,steel);
 // ก้านยื่นออกจากคานล่าง หน้าเลนส์หันขึ้นหากึ่งกลางป้าย
 for(let i=0;i<F.spots;i++){
  const a=A+F.width*((i+.5)/F.spots-.5),reach=F.height*.44,y=F.bottom-.023;
  const tilt=-Math.atan2(F.bottom+F.height*.5-y,reach);
  part(a,y,F.signS-reach*.5,.017,.022,reach,steel);
  part(a,y,F.signS-reach,.106,.058,.058,_LM.spotlight.housingColor,tilt);
  const pt=part(a,y-.031*Math.sin(tilt),F.signS-reach+.031*Math.cos(tilt),.088,.044,.008,_LM.spotlight.lensColor,tilt,true);
  light("sign_spot_"+i,pt,_LM.spotlight,_LM.spotlight.tint);
 }
 const rearFrame=_LM.zincRoof.color;
 if(rearOpen){
  for(const colA of[pA0-.02,pA1+.02]){
   hQuad(colA-.02,bY,hs.sMainBack+.01,colA+.02,bY,hs.sMainBack+.01,colA+.02,bY+rOpenH,hs.sMainBack+.01,colA-.02,bY+rOpenH,hs.sMainBack+.01,rearFrame);
  }
  hQuad(pA0,bY+rOpenH-.04,hs.sMainBack+.01,pA1,bY+rOpenH-.04,hs.sMainBack+.01,pA1,bY+rOpenH+.01,hs.sMainBack+.01,pA0,bY+rOpenH+.01,hs.sMainBack+.01,rearFrame);
 }
 // พื้นอาคารและฐานรากใช้เรขาคณิตเดียวกันทั้งสาม LOD
 for(let i=0;i<solidPos.length;i++){coarsePos.push(solidPos[i]);coarseCol.push(solidCol[i]);}
 /* S8+S9: แผงภายในอาคารจากแม่แบบกลางจริง คืนจุดแม่ค้าประจำแผง (14 แผง) และโคมไฟแผงกลางเดิมสำหรับแสงตอน night */
 if(hs.interiorStalls?.length){
  assignMarketProducts(hs.interiorStalls,seed^0x5a3c91);
  const vLen=vendorSpots.length,sLen=shopSpots.length;
  _emitStallLoop(hs.interiorStalls);
  const intV=vendorSpots.slice(vLen);
  for(let k=0;k<hs.interiorStalls.length;k++){
   const stI=hs.interiorStalls[k],vs=intV[k]||null;
   if(vs)stI.vendorAnchor={x:vs.x,y:vs.y,z:vs.z,yaw:vs.yaw,seated:!!vs.seated,seatTopWorld:vs.seatTopWorld,stoolY:vs.seatTopWorld??vs.y,row:stI.row,u:stI.u,stallId:stI.stallId};
  }
  vendorSpots.length=vLen;shopSpots.length=sLen;
 }
 /* หลังคาและผนังเมทัลชีตใช้ hallRoofMesh ร่วมทุก LOD อยู่แล้ว ไม่วาดผนัง coarse ซ้อนจนเกิด z-fighting */
}else{
 _emitStallLoop(finalStalls);
}
let bpData=null,spot=null;
stretch=1;
const coarseHouseStart=coarsePos.length;
let spotlightAudit=null,recvSurf=null;
if(ballPit){
const bx=ballPit.x,by=ballPit.y,bz=ballPit.z,yaw=ballPit.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
const sc=ballPit.scale,S=ballPit.size,hS=.5*S,cr=ballPit.radius;
const floorT=.05*sc,wallH=.18*sc,wallT=.075*sc,towerH=.42*sc;
const bpFace=1,rightSign=1;
const bpTh=ballPit.theme,isSpace=bpTh==="space_adventure";
const isMelon=bpTh==="watermelon",isUfo=bpTh==="alien_ufo";
/* ชุดสีแม่แบบบ้านลมเพิ่มเติม 8 ธีม (ใช้คีย์สีเดิมของ Core ทั้งหมด ไม่เพิ่มเทกซ์เจอร์หรือวัสดุใหม่) */
const extraPal={
 phulae_pineapple:{floor:0xfef08a,w0:0xeab308,w1:0xfacc15,w2:0xd97706,w3:0x22c55e,tower:0x16a34a,cap:0x4ade80,slide:0xf59e0b,climb:0x15803d,deck:0xca8a04,seam:0xfef9c3},
 blue_whale:{floor:0xdbeafe,w0:0x2563eb,w1:0x3b82f6,w2:0x1d4ed8,w3:0x60a5fa,tower:0x1e40af,cap:0x38bdf8,slide:0x38bdf8,climb:0x0284c7,deck:0x1e3a8a,seam:0xf0f9ff},
 giant_pumpkin:{floor:0xffedd5,w0:0xea580c,w1:0xf97316,w2:0xc2410c,w3:0xfb923c,tower:0x15803d,cap:0x4ade80,slide:0xf59e0b,climb:0x166534,deck:0x9a3412,seam:0xfed7aa},
 sleeping_cat:{floor:0xfef3c7,w0:0xf59e0b,w1:0xfbbf24,w2:0xd97706,w3:0xfde68a,tower:0xb45309,cap:0xf472b6,slide:0xfbbf24,climb:0xc2410c,deck:0x92400e,seam:0xfffbeb},
 pirate_ship:{floor:0xfef3c7,w0:0x92400e,w1:0xb45309,w2:0xdc2626,w3:0xf59e0b,tower:0x78350f,cap:0xfacc15,slide:0xef4444,climb:0x9a3412,deck:0x7c2d12,seam:0xf8fafc},
 rainbow_donut:{floor:0xfde68a,w0:0xf472b6,w1:0x38bdf8,w2:0xfacc15,w3:0xa78bfa,tower:0xd97706,cap:0xec4899,slide:0xf472b6,climb:0xf59e0b,deck:0xb45309,seam:0xfef3c7},
 candy_volcano:{floor:0xfce7f3,w0:0x9333ea,w1:0xec4899,w2:0xf97316,w3:0xfacc15,tower:0x7e22ce,cap:0xf43f5e,slide:0xfb7185,climb:0xa855f7,deck:0x6b21a8,seam:0xfef08a},
 eight_arm_octopus:{floor:0xe0f2fe,w0:0x8b5cf6,w1:0xa855f7,w2:0xf43f5e,w3:0x38bdf8,tower:0x7c3aed,cap:0xfbbf24,slide:0xc084fc,climb:0x6d28d9,deck:0x5b21b6,seam:0xfde68a}
}[bpTh]||null;
const isRounded=isMelon||isUfo||!!extraPal;
const pal=extraPal||(isMelon?{floor:0xfde9a1,w0:0x17814e,w1:0x8dca43,w2:0xf84955,w3:0xfe815a,tower:0x49ae55,cap:0xf9ce54,slide:0xff6470,climb:0x1b9562,deck:0xe0334e,seam:0xfff4c9}
 :isUfo?{floor:0x638cd6,w0:0x6753ad,w1:0x27b7ac,w2:0x80e6c6,w3:0xff8e7d,tower:0x484b9b,cap:0xffce69,slide:0x40cad0,climb:0xff9a66,deck:0x4756a8,seam:0xabf1ec}
 :isSpace?{floor:0x1e3a8a,w0:0x2563eb,w1:0x06b6d4,w2:0x7c3aed,w3:0x38bdf8,tower:0x4f46e5,cap:0xfacc15,slide:0x22d3ee,climb:0xf59e0b,deck:0x312e81,seam:0x93c5fd}:{floor:0x38bdf8,w0:0xef4444,w1:0xfacc15,w2:0x3b82f6,w3:0x22c55e,tower:0xec4899,cap:0xfacc15,slide:0xfacc15,climb:0xef4444,deck:0x2563eb,seam:0xfef08a});
/* ฐานเป่าลมหนานุ่ม + ขอบโค้ง (ไม่เป็นกล่องเหลี่ยมคม) */
/* ผิวพื้นแบ่งช่องให้ shader ยุบเฉพาะรอยเท้า ขอบล่างตามตลิ่ง */
const nFloor=12;
function pad(i,j,y){
 let x=S*(i/nFloor-.5),z=S*(j/nFloor-.5);
 const dx=Math.max(0,Math.abs(x)-hS+cr),dz=Math.max(0,Math.abs(z)-hS+cr),r=Math.hypot(dx,dz);
 if(r>cr){x-=Math.sign(x)*dx*(1-cr/r);z-=Math.sign(z)*dz*(1-cr/r)}
 const pt=xform(bx,by,bz,cs,sn,x,y,z);
 if(!y)pt[1]=groundY(pt[0],pt[2]);
 return pt;
}
function panel(a,b,c,d,col){
 tri(...a,...b,...c,col,bpWallPos,bpWallCol);tri(...a,...c,...d,col,bpWallPos,bpWallCol)
}
for(let i=0;i<nFloor;i++){
 for(let j=0;j<nFloor;j++)panel(pad(i,j,floorT),pad(i,j+1,floorT),pad(i+1,j+1,floorT),pad(i+1,j,floorT),pal.floor);
 for(const [x,z,dx,dz] of [[0,i,0,1],[i,nFloor,1,0],[nFloor,nFloor-i,0,-1],[nFloor-i,0,-1,0]])
  panel(pad(x,z,0),pad(x+dx,z+dz,0),pad(x+dx,z+dz,floorT),pad(x,z,floorT),pal.w0);
}
// ระยะไกลใช้เส้นรอบฐานมนจากพื้นจริงและหน้าตัดคลื่นลดรูปในแบตช์เดิม
const rim=[];
for(const i of [0,1,11])rim.push([0,i]);
for(const i of [0,1,11])rim.push([i,12]);
for(const i of [12,11,1])rim.push([12,i]);
for(const i of [12,11,1])rim.push([i,0]);
for(let i=0;i<rim.length;i++){
 const a=rim[i],b=rim[(i+1)%rim.length],u=pad(...a,floorT),v=pad(...b,floorT);
 tri(...pad(6,6,floorT),...u,...v,pal.floor,coarsePos,coarseCol);
 tri(...pad(...a,0),...pad(...b,0),...v,pal.w0,coarsePos,coarseCol);
 tri(...pad(...a,0),...v,...u,pal.w0,coarsePos,coarseCol);
}
/* สองธีมโค้งใช้พื้น ทางขึ้น ทางลง และช่องผ่านของเด็กชุดเดียวกับบ้านลมเดิม
   สร้างผิวจากวงหน้าตัดในพิกัดบ้านลม แล้วรวมลงแบตช์ใกล้และไกลที่มีอยู่ */
function roundedHouse(far){
 const P=far?coarsePos:bpWallPos,C=far?coarseCol:bpWallCol;
 const slices=far?8:14,around=far?5:8;
 const q=(a,b,c,d,col)=>quad(bx,by,bz,cs,sn,a,b,c,d,col,P,C);
 const world=v=>xform(bx,by,bz,cs,sn,...v);
 const face=(a,b,c,col)=>tri(...world(a),...world(b),...world(c),col,P,C);
 // ผิวทรงรีแบบมีเหลี่ยม มีขั้วร่วม ไม่ซ้อนทรงกระบอกเป็นเสา
 function cushion(x,y,z,rx,ry,rz,col,n=far?6:10,layers=far?3:5){
  let ring=null;
  for(let j=1;j<layers;j++){
   const lat=Math.PI*(j/layers-.5),r=Math.cos(lat),row=[];
   for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n;
    row.push([x+rx*r*Math.cos(a),y+ry*Math.sin(lat),z+rz*r*Math.sin(a)]);
   }
   for(let i=0;i<n;i++){
    const k=(i+1)%n;
    if(ring)q(ring[i],row[i],row[k],ring[k],col);
    else face([x,y-ry,z],row[i],row[k],col);
    if(j===layers-1)face(row[i],[x,y+ry,z],row[k],col);
   }
   ring=row;
  }
 }
 // ท่อหน้าตัดรีไล่ความพองตามเส้นโค้ง ทั้งสองปลายฝังในเบาะมุม
 function tube(path,color,n=slices){
  let last=null,prevX=1,prevZ=0;
  for(let i=0;i<=n;i++){
   const t=i/n,[x,y,z,r]=path(t),a=path(Math.max(0,t-.002)),b=path(Math.min(1,t+.002));
   const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz);
   // แนวตั้งใช้แกนขวางเดิม แล้วหาแกนที่สองด้วยผลคูณเวกเตอร์ รัศมีจึงคงเดิมแม้ระยะฉายเป็นศูนย์
   const h=Math.hypot(dx,dz),vertical=h<=len*1e-8,row=[];
   let ux=vertical?prevX:dz/h,uz=vertical?prevZ:-dx/h;
   if(last&&ux*prevX+uz*prevZ<0){ux=-ux;uz=-uz}
   prevX=ux;prevZ=uz;
   const vx=len?dy*uz/len:uz,vy=len?(dz*ux-dx*uz)/len:0,vz=len?-dy*ux/len:-ux;
   for(let j=0;j<around;j++){
    const ang=j*2*Math.PI/around,u=r*Math.cos(ang),v=r*Math.sin(ang);
    row.push([x+ux*u+vx*v,y+vy*v,z+uz*u+vz*v]);
   }
   if(last)for(let j=0;j<around;j++){
    const k=(j+1)%around;
    q(last[j],last[k],row[k],row[j],color(t,j));
   }
   last=row;
  }
 }
 const r=hS-cr,rear=-r;
 for(const sign of [-1,1]){
  const edge=sign*r;
  tube(t=>[(2*t-1)*r,.153+.054*Math.sin(t*Math.PI*3)**2,edge,.119+.012*Math.cos(t*4*Math.PI)],
   (t,j)=>j===2?pal.seam:sign>0?pal.w0:pal.w1,far?5:10);
  cushion(r,.2,edge,.134,.193,.135,pal.w2);
  cushion(rear,.31,edge,.133,.306,.132,pal.tower);
  cushion(hS-.105,.126,sign*.436,.099,.121,.279,pal.w1);
 }
 cushion(rear,.217,0,.128,.211,.727,pal.w0,far?8:12);
 // ช่องเข้ากลางเดิม เว้นส่วนกลางและเผื่อความสูงศีรษะ
 tube(t=>[r,.218+.576*Math.sin(t*Math.PI)+.044*Math.sin(3*t*Math.PI),
  r*(2*t-1),.091+.016*Math.sin(3*t*Math.PI)**2],
  (t,j)=>j<2?pal.seam:j===2?pal.cap:pal.w0);
 if(isMelon){
  // ซีกแตงโมหงายหน้าตัดมาทางทางเข้า เนื้อโค้งนูน เปลือกสองชั้นและเมล็ดฝังผิว
  const cy=.356;
  const slice=(angle,rad,x)=>[x,cy+.69*rad*Math.sin(angle),-.69*rad*Math.cos(angle)];
  const center=[rear+.113,cy,0],back=[rear-.102,cy,0];
  for(let i=0;i<slices;i++){
   const t=Math.PI*i/slices,u=Math.PI*(i+1)/slices;
   const a=slice(t,.81,rear+.081),b=slice(u,.81,rear+.081);
   const c=slice(t,.89,rear+.073),d=slice(u,.89,rear+.073);
   const g=slice(t,1,rear),h=slice(u,1,rear);
   const m=slice(t,.88,rear-.083),n=slice(u,.88,rear-.083);
   face(center,a,b,pal.w2);q(a,c,d,b,pal.seam);q(c,g,h,d,pal.w1);
   q(g,m,n,h,pal.w0);face(back,n,m,i%2?pal.w1:pal.w0);
  }
  for(const side of [0,Math.PI]){
   const a=slice(side,.81,rear+.081),b=slice(side,.89,rear+.073),c=slice(side,1,rear),d=slice(side,.88,rear-.083);
   const row=side?[center,a,b,c,d,back]:[back,d,c,b,a,center];
   for(let i=1;i<row.length-1;i++)face(row[0],row[i],row[i+1],pal.w0);
  }
  for(const j of [-2,-1,0,1,2]){
   const v=slice(Math.PI/2+j*.53,.615,rear+.091);
   cushion(...v,.014,.048,.027,0x41272b,6,3);
  }
  if(!far)for(const side of [-1,1])cushion(rear-.008,.979,side*.084,.075,.089,.161,side<0?pal.w1:pal.w0);
 }else if(isUfo){
  // จานบินทรงแบนซ้อนขอบวงรีและโดมมน มีใบหน้าเอเลี่ยนอยู่กลางโดม
  cushion(rear,.526,0,.129,.424,.636,pal.tower,far?8:14);
  cushion(rear,.84,0,.131,.166,.768,pal.w0,far?10:16);
  cushion(rear,.887,0,.137,.104,.746,pal.seam,far?10:16);
  cushion(rear,.969,0,.119,.282,.394,pal.slide,far?8:14);
  cushion(rear+.057,.998,0,.081,.203,.244,0x91e9ad,far?8:12);
  for(const sign of [-1,1])cushion(rear+.13,1.041,sign*.105,.021,.071,.053,0x21264f,far?5:8,4);
  if(!far){
   for(const k of [-2,-1,0,1,2]){
    const z=.247*k;
    cushion(rear+.127*Math.sqrt(1-(z/.747)**2),.842,z,.025,.044,.065,k%2?pal.cap:pal.w3,7,4);
   }
   cushion(rear+.133,.963,0,.014,.014,.051,0x236366,6,3);
  }
 }else{
  /* ตัวช่วยรูปทรงเหลี่ยมต่ำสำหรับแม่แบบเพิ่มเติม 8 ธีม ภายใต้ขอบเขตฐานเดิม [-hS,hS] และเว้นทางเข้า +X */
  function taper(x,y0,z,rx0,rz0,rx1,rz1,h,colFn,n=far?6:10,segs=far?2:4){
   let prev=null;
   for(let j=0;j<=segs;j++){
    const f=j/segs,y=y0+h*f,rx=rx0+(rx1-rx0)*f,rz=rz0+(rz1-rz0)*f,row=[];
    for(let i=0;i<n;i++){const a=2*Math.PI*i/n;row.push([x+rx*Math.cos(a),y,z+rz*Math.sin(a)])}
    if(prev)for(let i=0;i<n;i++){const k=(i+1)%n;q(prev[i],row[i],row[k],prev[k],colFn(j-1,i))}
    if(j===0&&rx0>.002&&rz0>.002)for(let i=0;i<n;i++){const k=(i+1)%n;face([x,y0,z],row[k],row[i],colFn(0,i))}
    if(j===segs&&rx1>.002&&rz1>.002)for(let i=0;i<n;i++){const k=(i+1)%n;face([x,y0+h,z],row[i],row[k],colFn(segs,i))}
    prev=row;
   }
  }
  if(bpTh==="phulae_pineapple"){
   /* สับปะรดภูแล: เปลือกสีทองเป็นปล้องเหลี่ยมสลับสี Vertex Color และจุกใบเขียวด้านหลังพื้นที่เล่น */
   const segs=far?3:6,n=far?8:12;
   let prev=null;
   for(let j=1;j<segs;j++){
    const f=j/segs,lat=Math.PI*(f-.5),rad=Math.cos(lat),row=[];
    for(let i=0;i<n;i++){const a=2*Math.PI*i/n;row.push([rear+.118*rad*Math.cos(a),.57+.35*Math.sin(lat),.54*rad*Math.sin(a)])}
    for(let i=0;i<n;i++){
     const k=(i+1)%n,col=(i+j)%3===0?pal.w2:(i+j)%2===0?pal.w1:pal.w0;
     if(prev)q(prev[i],row[i],row[k],prev[k],col);
     else face([rear,.22,0],row[i],row[k],col);
     if(j===segs-1)face(row[i],[rear,.92,0],row[k],col);
    }
    prev=row;
   }
   const fronds=far?[-.26,0,.26]:[-.32,-.16,0,.16,.32];
   for(let fi=0;fi<fronds.length;fi++){
    const fz=fronds[fi],h=fi===Math.floor(fronds.length/2)?.34:.27;
    taper(rear,.88,fz,.055,.085,.006,.012,h,(_,i)=>i%2?pal.cap:pal.tower,far?4:6,1);
   }
  }else if(bpTh==="blue_whale"){
   /* ปลาวาฬสีฟ้า: ลำตัวโค้งมน ท้องสีอ่อน ครีบข้าง 2 ข้าง หางหลัง และปากเปิดด้านหน้าในกรอบฐานเดิม */
   cushion(rear,.56,0,.122,.34,.58,pal.w0,far?8:12,far?3:4);
   cushion(rear+.05,.46,0,.072,.16,.44,pal.seam,far?6:10,3);
   /* ครีบข้าง 2 ข้างชิดผนังด้านนอกภายใน [-hS,hS] */
   for(const s of [-1,1])cushion(.06,.24,s*(r+.045),.15,.05,.08,pal.w2,far?5:8,3);
   /* หางหลัง 2 แฉกและน้ำพุบนหลัง */
   for(const s of [-1,1])taper(rear,.86,s*.16,.05,.12,.02,.20,.26,()=>pal.tower,far?4:6,1);
   if(!far){
    for(const s of [-1,1]){
     cushion(r-.03,.54,s*.42,.038,.052,.052,pal.seam,6,3);
     cushion(r-.005,.54,s*.42,.02,.03,.03,0x1e293b,5,3);
    }
    for(const s of [-1,1])cushion(rear+.02,1.15,s*.11,.035,.045,.065,pal.cap,5,3);
   }
  }else if(bpTh==="giant_pumpkin"){
   /* ฟักทองยักษ์: พูส้มด้านหลังและด้านข้างพร้อมขั้วเขียว ซุ้มหน้าเปิดระหว่างพู ไม่ปิดทับพื้นที่เล่น */
   const lobes=far?[-.44,0,.44]:[-.54,-.27,0,.27,.54];
   for(let li=0;li<lobes.length;li++){
    const lz=lobes[li],d=1-.28*Math.abs(lz/.54);
    cushion(rear,.54,lz,.118*d,.37*d,far?.23:.165,li%2?pal.w1:pal.w0,far?6:10,far?3:4);
   }
   if(!far)for(const s of [-1,1])for(const lx of [-.34,.04,.38])cushion(lx,.24,s*r,.15,.15,.115,pal.w2,7,3);
   taper(rear,.88,0,.07,.09,.04,.05,.28,(_,i)=>i%2?pal.cap:pal.tower,far?5:7,2);
   if(!far)cushion(rear+.03,.95,.14,.04,.03,.11,pal.cap,6,3);
  }else if(bpTh==="sleeping_cat"){
   /* แมวนอนอ้วน: ลำตัวหมอบโค้ง หูสามเหลี่ยม ตาหลับ หางม้วนในกรอบฐาน และทางเข้าอยู่ใต้ใบหน้าด้านหน้า */
   cushion(rear,.50,0,.122,.28,.62,pal.w0,far?8:12,far?3:4);
   /* หางม้วนด้านหลังขวาในกรอบ [-hS,hS] */
   tube(t=>[rear+.04+.18*Math.sin(t*Math.PI),.30+.16*t,r-.05-.22*t,.065-.012*t],(_,j)=>j%2?pal.w2:pal.w0,far?5:8);
   /* หัวแมวด้านบนซุ้มหน้า (เหนือความสูงศีรษะ y>=0.64) พร้อมหูสามเหลี่ยม ตาหลับ และจมูก */
   cushion(r,.84,0,.095,.15,.36,pal.w1,far?8:10,far?3:4);
   for(const s of [-1,1]){
    taper(r,.94,s*.24,.065,.095,.008,.012,.22,()=>pal.w2,far?4:6,1);
    if(!far){
     taper(r+.03,.95,s*.24,.03,.05,.005,.008,.14,()=>pal.cap,4,1);
     cushion(r+.08,.85,s*.14,.018,.018,.065,0x3b2f2f,5,3);
    }
   }
   cushion(r+.085,.79,0,.022,.024,.035,pal.cap,5,3);
  }else if(bpTh==="pirate_ship"){
   /* เรือโจรสลัดเป่าลม: ตัวเรือพองนุ่ม หัวเรือมนด้านหน้า เสากระโดงเตี้ยและใบเรือหลังโซนเล่น ไม่มีปลายแหลม */
   for(const s of [-1,1])cushion(0,.28,s*r,.54,.08,.11,pal.w2,far?6:8,3);
   cushion(rear,.50,0,.118,.26,.62,pal.tower,far?8:10,3);
   /* เสากระโดงเป่าลมมนและใบเรือโค้งด้านหลังพื้นที่เล่น */
   taper(rear,.52,0,.065,.065,.048,.048,.62,()=>pal.w0,far?5:8,2);
   cushion(rear+.045,.86,0,.062,.21,.44,pal.seam,far?6:10,far?3:4);
   if(!far){
    cushion(rear+.065,.86,0,.052,.075,.42,pal.w2,8,3);
    cushion(rear,1.16,.11,.03,.045,.13,pal.cap,6,3);
   }
  }else if(bpTh==="rainbow_donut"){
   /* โดนัทสายรุ้ง: ซุ้มครึ่งวงโดนัทเคลือบน้ำตาลด้านหลังและเกล็ดน้ำตาล Vertex Color เปิดทางเข้าหน้ากว้าง */
   const icCols=[pal.w0,pal.w1,pal.w2,pal.w3,pal.cap];
   tube(t=>[rear,.34+.68*Math.sin(t*Math.PI),.64*(2*t-1),.115],(t,j)=>j<3?pal.tower:icCols[Math.floor(t*icCols.length)%icCols.length],far?7:12);
   if(!far){
    for(let si=0;si<7;si++){
     const a=Math.PI*(.14+.72*si/6);
     cushion(rear+.095,.34+.68*Math.sin(a),.64*Math.cos(a),.022,.024,.048,icCols[si%icCols.length],5,3);
    }
   }
  }else if(bpTh==="candy_volcano"){
   /* ภูเขาไฟลูกกวาด: ทรงกรวยยอดตัดเหลี่ยมต่ำด้านหลัง แถบลาวาสีลูกกวาด และแนวขอบลาวาเชื่อมกับสไลเดอร์เดิม */
   taper(rear,.26,0,.122,.64,.095,.30,.84,(j,i)=>(i+j)%3===0?pal.w2:(i+j)%2===0?pal.w1:pal.w0,far?7:12,far?2:4);
   cushion(rear,1.12,0,.095,.075,.29,pal.cap,far?6:10,3);
   /* แถบลาวาประดับด้านหลังและริมนอกซ้ายของสไลเดอร์เดิม ไม่เพิ่มสไลเดอร์หรือระบบจำลองซ้อน */
   tube(t=>[rear+.095,.66+.42*(1-t),-.09+.06*Math.sin(t*Math.PI),.042],(t)=>t<.5?pal.w3:pal.w2,far?4:7);
   if(!far)tube(t=>[-.50+.62*t,.62-.48*t,-.635,.036],(t)=>t<.5?pal.cap:pal.w2,6);
  }else if(bpTh==="eight_arm_octopus"){
   /* ปลาหมึกแปดแขน: โดมหัวด้านหลังและแขนเป่าลม 8 แขนแยกชัดภายในกรอบฐาน เว้นทางเข้าและพื้นที่เล่นเปิด */
   cushion(rear,.68,0,.122,.42,.52,pal.w0,far?8:12,far?3:4);
   /* แขนทั้ง 8 แขน (ฝั่งซ้าย 4 และฝั่งขวา 4) ชิดแนวผนังและโค้งขึ้นมุมหน้า */
   const arms=[
    [-1,-.58,-.34,.22,.46],[1,-.58,-.34,.22,.46],
    [-1,-.24,.02,.20,.38],[1,-.24,.02,.20,.38],
    [-1,.14,.40,.20,.38],[1,.14,.40,.20,.38],
    [-1,.52,.66,.22,.72],[1,.52,.66,.22,.72]
   ];
   for(let ai=0;ai<arms.length;ai++){
    const [s,x0,x1,y0,y1]=arms[ai];
    tube(t=>[x0+(x1-x0)*t,y0+(y1-y0)*Math.sin(t*Math.PI*.85),s*(r-.02-.04*Math.sin(t*Math.PI)),.056-.012*t],
     (_,j)=>j===0?pal.seam:ai%2?pal.w1:pal.w2,far?2:5);
   }
   if(!far){
    for(const s of [-1,1]){
     cushion(rear+.105,.76,s*.20,.028,.062,.056,pal.seam,6,3);
     cushion(rear+.122,.76,s*.20,.016,.038,.032,0x1e1b4b,5,3);
    }
   }
  }
 }
}
if(isRounded){roundedHouse(false);roundedHouse(true)}
else{
for(const sign of [-1,1]){
 const z=sign*(hS-cr),x=cr-hS;
 pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,0,.14,z,.22,S-2*cr,.22,sign>0?pal.w1:pal.w2,0,Math.PI/2,coarsePos,coarseCol);
 pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,x,towerH/2,z,2*cr,towerH,2*cr,pal.tower,0,0,coarsePos,coarseCol);
 pushLocal(isSpace?unitIco:unitCone,bx,by,bz,cs,sn,yaw,x,towerH+(isSpace?.035:.17),z,.32,.35,.32,pal.cap,0,0,coarsePos,coarseCol);
}
/* ท่อผนังเป่าลมโค้งพอง 2 ชั้นพร้อมแถบรอยตะเข็บ */
for(const layer of[0,1]){
const ly=floorT*.55+layer*(wallH*.46),rTube=wallT*(layer===0?.62:.54);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,0,ly,-(hS-.5*wallT),rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w0,0,.5*Math.PI,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,0,ly,hS-.5*wallT,rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w1,0,.5*Math.PI,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,-(hS-.5*wallT),ly,0,rTube*2,S-2*cr,rTube*2,layer?pal.seam:pal.w2,.5*Math.PI,0,bpWallPos,bpWallCol);
for(const sz of[-.27*sc,.27*sc])pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,hS-.5*wallT,ly,sz,rTube*2,.22*sc,rTube*2,layer?pal.seam:pal.w3,.5*Math.PI,0,bpWallPos,bpWallCol);
}
/* มุมหน้ามนเตี้ยต่อกับผนังและซุ้มคลื่น ส่วนยอดตกแต่งยึดกับฐานหลัง */
for(const sign of[-1,1]){
 const z=sign*(hS-cr),x=-(hS-cr);
 pushLocal(unitIco,bx,by,bz,cs,sn,yaw,-x,.49*wallH,z,2.25*cr,1.2*wallH,2.25*cr,pal.tower,0,0,bpWallPos,bpWallCol);
 pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,x,.5*towerH,z,2.05*cr,towerH,2.05*cr,pal.tower,0,0,bpWallPos,bpWallCol);
 if(isSpace){
  pushLocal(unitIco,bx,by,bz,cs,sn,yaw,x,towerH+.018,z,.27,.25,.27,sign<0?pal.cap:pal.slide,0,0,bpWallPos,bpWallCol);
  pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,x,towerH+.018,z,.39,.028,.39,pal.seam,.26,sign*.22,bpWallPos,bpWallCol);
 }else{
  pushLocal(unitIco,bx,by,bz,cs,sn,yaw,x,towerH-.02,z,2.25*cr,cr,2.25*cr,pal.cap,0,0,bpWallPos,bpWallCol);
  pushLocal(unitCone,bx,by,bz,cs,sn,yaw,x,towerH+.097*sc,z,2.16*cr,.20*sc,2.16*cr,sign<0?pal.w0:pal.w2,0,0,bpWallPos,bpWallCol);
 }
}
/* กวาดหน้าตัดกลมต่อเนื่องตามแนวคลื่น ปลายจมในมุมทั้งสอง เว้นทางเข้าตรงกลาง */
const bands=isSpace?[pal.w2,pal.w0,pal.w1,pal.cap,pal.w1,pal.w0,pal.w2]:[pal.w0,0xf97316,pal.w1,pal.w3,pal.w2,0x7852db,0xf472b6];
let ring,farRing;
for(let i=0;i<=28;i++){
 const t=i/28,a=Math.PI*t,z=(2*t-1)*(hS-cr);
 const y=.21+.36*Math.sin(a)+.105*Math.sin(5*a);
 const slope=Math.PI*(.36*Math.cos(a)+.525*Math.cos(5*a))/(2*(hS-cr)),norm=Math.hypot(1,slope);
 const row=[];
 for(let j=0;j<8;j++){
  const b=j*Math.PI/4,h=.082*Math.sin(b)/norm;
  row.push([hS-cr+.082*Math.cos(b),y+h,z-h*slope])
 }
 if(ring)for(let j=0;j<8;j++){
  const n=(j+1)%8;
  quad(bx,by,bz,cs,sn,row[j],ring[j],ring[n],row[n],bands[(i-1)>>2],bpWallPos,bpWallCol);
 }
 if(i%2===0){
  if(farRing)for(let j=0;j<8;j+=2){
   const n=(j+2)%8;
   quad(bx,by,bz,cs,sn,row[j],farRing[j],farRing[n],row[n],bands[(i-1)>>2],coarsePos,coarseCol);
  }
  farRing=row;
 }
 ring=row;
}
}
/* สไลเดอร์กว้าง 85% ด้านซ้าย + ทางปีน 15% ด้านขวา (มองจากทางเข้า) พร้อมขอบข้างโค้งเป่าลม */
const slideW=.64*sc,slide85=.85*slideW,climb15=.15*slideW;
const deckH=.34*sc,backX=-(hS-.16*sc),frontX=.08*sc;
const slideZCenter=-rightSign*.5*climb15,climbZCenter=rightSign*.5*slide85;
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,backX-.05*sc,.5*deckH,0,.10*sc,deckH,slideW,pal.deck,0,0,bpWallPos,bpWallCol);
pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,backX,deckH,0,.07*sc,slideW,.07*sc,pal.seam,.5*Math.PI,0,bpWallPos,bpWallCol);
const slopeDx=frontX-backX,slopeDy=deckH-floorT,slopeLen=Math.hypot(slopeDx,slopeDy);
const slopeAng=Math.atan2(slopeDy,Math.abs(slopeDx));
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,.5*(backX+frontX),.5*(deckH+floorT),slideZCenter,slopeLen,.045*sc,slide85,pal.slide,0,-slopeAng,bpWallPos,bpWallCol);
pushLocal(unitBox,bx,by,bz,cs,sn,yaw,.5*(backX+frontX),.5*(deckH+floorT),slideZCenter,slopeLen,.045*sc,slide85,pal.slide,0,-slopeAng,coarsePos,coarseCol);
for(const bs of[-1,1])pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,.5*(backX+frontX),.5*(deckH+floorT)+.03*sc,slideZCenter+bs*(.5*slide85),.032*sc,slopeLen,.032*sc,pal.seam,0,.5*Math.PI-slopeAng,bpWallPos,bpWallCol);
/* เบาะปิดเต็มใต้ขั้น มีบ่ากลมเชื่อมกับลูกตั้งทุกขั้น ใช้ตำแหน่งเดียวกับเท้าเด็ก */
const climbSteps=[],risers=10,run=slopeDx/risers,rise=slopeDy/risers;
for(let k=0;k<risers;k++){
 const sx=frontX-(k+.5)*run,sy=floorT+(k+1)*rise;
 climbSteps.push({x:sx,y:sy,z:climbZCenter});
 const bottom=floorT-.024,h=sy-bottom-.012;
 pushLocal(unitBox,bx,by,bz,cs,sn,yaw,sx,bottom+h/2,climbZCenter,run+.001,h,climb15,pal.climb,0,0,bpWallPos,bpWallCol);
 pushLocal(unitCyl,bx,by,bz,cs,sn,yaw,sx,sy-.024,climbZCenter,run*1.09,climb15,.05,k%2?pal.climb:pal.seam,Math.PI/2,0,bpWallPos,bpWallCol);
}
const ballCols=isRounded?[pal.cap,pal.w1,pal.w2,pal.w3,pal.seam,pal.tower]:isSpace?[0x38bdf8,0x818cf8,0xfacc15,0x22d3ee,0xc084fc,0xf472b6]:[0xef4444,0x3b82f6,0xfacc15,0x22c55e,0xf97316,0xec4899];
for(let k=0;k<32;k++){
const lx=.06*sc+(.34*sc)*rngColor()+(rngColor()-.5)*(.10*sc);
const lz=(rngColor()-.5)*(S-.26*sc);
const col=pick(rngColor,ballCols);
pushLocal(unitIco,bx,by,bz,cs,sn,yaw,lx,floorT+.022+.02*rngColor(),lz,.065,.065,.065,col,0,0,bpBallNearP,bpBallNearC);
if(k<14)pushLocal(unitIco,bx,by,bz,cs,sn,yaw,lx,floorT+.028,lz,.082,.082,.082,col,0,0,bpBallMidP,bpBallMidC);
}
/* ตัวช่วยอ่านผิวพื้นดินและผิวถนนที่เรนเดอร์จริง (Read-only) เพื่อใช้ร่วมกันทั้งเสาสปอร์ตไลท์และแสงพื้นตลาด */
const recvWaterY=Number.isFinite(p.waterLevel)?p.waterLevel:1.07;
const buildRecvIndex=(minX,maxX,minZ,maxZ)=>{
const roadTris=[],landTris=[],cell=1.5,rGrid=new Map,lGrid=new Map;
const addG=(g,t)=>{const x0=Math.floor(t.minX/cell),x1=Math.floor(t.maxX/cell),z0=Math.floor(t.minZ/cell),z1=Math.floor(t.maxZ/cell);for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++){const k=gx+","+gz;let b=g.get(k);if(!b){b=[];g.set(k,b)}b.push(t)}};
if(p.scene){
const v0=new THREE.Vector3,v1=new THREE.Vector3,v2=new THREE.Vector3,e1=new THREE.Vector3,e2=new THREE.Vector3,nn=new THREE.Vector3,bb=new THREE.Box3;
const roadHex=new Set([0x777b80,0xa3a7aa,0x55585c]);
const isUnderRoot=o=>{let c=o;while(c){if(c===root||c.name==="registry-landmarks")return!0;c=c.parent}return!1};
p.scene.traverse(o=>{
if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry?.attributes?.position||isUnderRoot(o))return;
if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
if(bb.max.x<minX||bb.min.x>maxX||bb.max.z<minZ||bb.min.z>maxZ)return;
const spanX=bb.max.x-bb.min.x,spanZ=bb.max.z-bb.min.z;
const isLand=spanX>200&&spanZ>200&&bb.max.y>5;
const hex=o.material?.color?o.material.color.getHex():-1;
const isRoad=!isLand&&!o.material?.vertexColors&&roadHex.has(hex);
if(!isLand&&!isRoad)return;
const pos=o.geometry.attributes.position,idx=o.geometry.index,mw=o.matrixWorld;
const cnt=idx?idx.count:pos.count;
for(let i=0;i+2<cnt;i+=3){
const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2;
v0.fromBufferAttribute(pos,ia).applyMatrix4(mw);
v1.fromBufferAttribute(pos,ib).applyMatrix4(mw);
v2.fromBufferAttribute(pos,ic).applyMatrix4(mw);
const tMinX=Math.min(v0.x,v1.x,v2.x),tMaxX=Math.max(v0.x,v1.x,v2.x),tMinZ=Math.min(v0.z,v1.z,v2.z),tMaxZ=Math.max(v0.z,v1.z,v2.z);
if(tMaxX<minX||tMinX>maxX||tMaxZ<minZ||tMinZ>maxZ)continue;
if(Math.min(v0.y,v1.y,v2.y)<=recvWaterY+.04)continue;
e1.subVectors(v1,v0);e2.subVectors(v2,v0);nn.crossVectors(e1,e2);
const nl=nn.length();if(nl<1e-7)continue;
nn.divideScalar(nl);
if(isRoad){if(Math.abs(nn.y)<=.15)continue;if(nn.y<0){nn.negate();const sx=v1.x,sy=v1.y,sz=v1.z;v1.copy(v2);v2.set(sx,sy,sz)}}else if(nn.y<=.15)continue;
const tri={x0:v0.x,y0:v0.y,z0:v0.z,x1:v1.x,y1:v1.y,z1:v1.z,x2:v2.x,y2:v2.y,z2:v2.z,nx:nn.x,ny:nn.y,nz:nn.z,minX:tMinX,maxX:tMaxX,minZ:tMinZ,maxZ:tMaxZ,isRoad};
if(isRoad){roadTris.push(tri);addG(rGrid,tri)}else{landTris.push(tri);addG(lGrid,tri)}
}
});
}
const evalTri=(t,x,z)=>{
const d=(t.z1-t.z2)*(t.x0-t.x2)+(t.x2-t.x1)*(t.z0-t.z2);
if(Math.abs(d)<1e-9)return null;
const u=((t.z1-t.z2)*(x-t.x2)+(t.x2-t.x1)*(z-t.z2))/d;
const v=((t.z2-t.z0)*(x-t.x2)+(t.x0-t.x2)*(z-t.z2))/d;
const w=1-u-v;
if(u<-1e-4||v<-1e-4||w<-1e-4)return null;
const y=u*t.y0+v*t.y1+w*t.y2;
return Number.isFinite(y)?{y,nx:t.nx,ny:t.ny,nz:t.nz,isRoad:t.isRoad}:null;
};
const queryGrid=(g,x,z)=>{
const b=g.get(Math.floor(x/cell)+","+Math.floor(z/cell));
if(!b)return null;
let best=null;
for(const t of b){
if(x<t.minX-1e-4||x>t.maxX+1e-4||z<t.minZ-1e-4||z>t.maxZ+1e-4)continue;
const h=evalTri(t,x,z);
if(h&&(!best||h.y>best.y))best=h;
}
return best;
};
const sampleAtXZ=(x,z)=>{
const r=queryGrid(rGrid,x,z),l=queryGrid(lGrid,x,z);
if(r&&l)return r.y>=l.y-.02?r:l;
return r||l;
};
return{roadTris,landTris,sampleAtXZ,queryRoad:(x,z)=>queryGrid(rGrid,x,z)};
};
/* คำนวณขอบเขตพื้นที่รับแสงและตำแหน่งเสาสปอร์ตไลท์เพื่อสร้างดัชนีผิวรับแสงครั้งเดียว */
let gMinX=1e9,gMaxX=-1e9,gMinZ=1e9,gMaxZ=-1e9;
for(const f of marketFixtures){const rr=(f.r||.4)+1.2;gMinX=Math.min(gMinX,f.x-rr);gMaxX=Math.max(gMaxX,f.x+rr);gMinZ=Math.min(gMinZ,f.z-rr);gMaxZ=Math.max(gMaxZ,f.z+rr)}
if(ballPit){gMinX=Math.min(gMinX,bx-3);gMaxX=Math.max(gMaxX,bx+3);gMinZ=Math.min(gMinZ,bz-3);gMaxZ=Math.max(gMaxZ,bz+3)}
recvSurf=buildRecvIndex(gMinX,gMaxX,gMinZ,gMaxZ);

/* วางเสาสปอร์ตไลท์บ้านลมแบบหลบสิ่งกีดขวางใช้ร่วมกันทุกตลาด (ตำแหน่งเดิม -> กระจกอีกฝั่ง -> ขยับระยะจำกัด -> งดวางหากไม่ปลอดภัย) */
const roadPoint=sampleRoadS(ballPit.s);
const side0=-Math.sign((roadPoint.x-bx)*sn+(roadPoint.z-bz)*cs)||-1;
// ระยะอิงขนาดและแกนท้องถิ่นของบ้านลม ค่ากลางเลือกด้านและจุดเริ่มต้นได้แยกตามตลาด
const rule=_LM.ballPitSpot,loc=rule.positions[marketId]||rule;
const sign=loc.side===1||loc.side===-1?loc.side:side0;
const px0=Math.max(-hS,Math.min(hS,(loc.along??rule.along)*S));
const pz0=sign*(hS+Math.max(.16,Math.min(.62,loc.clearance??rule.clearance))*S);
const poleH=rule.height*S;
const spotTrunks=areaWalkGraph?.treeTrunks||(()=>{
const arr=[];
if(p.scene){
const m4=new THREE.Matrix4,vp=new THREE.Vector3,vq=new THREE.Quaternion,vs=new THREE.Vector3;
p.scene.traverse(o=>{
if(!o.isInstancedMesh||o.geometry?.type!=="CylinderGeometry"||!o.count)return;
for(let i=0;i<o.count;i++){o.getMatrixAt(i,m4);m4.decompose(vp,vq,vs);if(Math.abs(vp.x-bx)>3.5||Math.abs(vp.z-bz)>3.5)continue;const rr=Math.max(vs.x,vs.z);if(rr>=.04&&vs.y>=.25)arr.push({x:vp.x,z:vp.z,r:rr})}
});
}
return arr;
})();
const segPtDist=(px,pz,ax,az,bx2,bz2)=>{const dx=bx2-ax,dz=bz2-az,l2=dx*dx+dz*dz;if(l2<1e-8)return Math.hypot(px-ax,pz-az);const t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/l2));return Math.hypot(px-(ax+dx*t),pz-(az+dz*t))};
const spotStep=rule.step,maxShift=Math.max(.44,hS*.55);
const spotCands=[{px:px0,pz:pz0,mode:"original",disp:0,sidePri:0},{px:px0,pz:-pz0,mode:"mirror",disp:.01,sidePri:1}];
for(let k=1;k*spotStep<=maxShift+1e-4;k++){
const sh=k*spotStep;
for(const sgn of[1,-1]){
const cpx=px0+sgn*sh;
if(Math.abs(cpx)>hS+.12)continue;
spotCands.push({px:cpx,pz:pz0,mode:"shift_orig",disp:sh,sidePri:0});
spotCands.push({px:cpx,pz:-pz0,mode:"shift_mirror",disp:sh,sidePri:1});
}
}
// เปลี่ยนระยะห่างได้หากแนวเดิมถูกต้นไม้ ทางเดิน หรือร้านค้าบัง
for(const distance of rule.alternatives){
 const z=sign*(hS+distance*S);
 if(Math.abs(z-pz0)<1e-5)continue;
 for(const dx of [0,spotStep,-spotStep,2*spotStep,-2*spotStep])for(const side of [1,-1]){
  const px=px0+dx;if(Math.abs(px)>hS+.12)continue;
  spotCands.push({px,pz:side*z,mode:"relocate",disp:Math.hypot(dx,z-pz0),sidePri:side===1?0:1});
 }
}
const spotRejected=[];
let chosenSpot=null;
const evalSpotCand=c=>{
const wPt=xform(bx,by,bz,cs,sn,c.px,0,c.pz),wx=wPt[0],wz=wPt[2];
const surf=recvSurf.sampleAtXZ(wx,wz);
if(!surf||!Number.isFinite(surf.y))return{ok:!1,reason:"unsupported_ground"};
if(surf.y<=recvWaterY+.14)return{ok:!1,reason:"submerged"};
if(surf.ny<.55)return{ok:!1,reason:"steep_slope"};
if(surf.isRoad)return{ok:!1,reason:"on_road"};
const poleBox={x:wx,z:wz,rx:cs,rz:-sn,tx:sn,tz:cs,hw:.13,hl:.13};
for(const ob of occupied){if(!obbSeparated(poleBox,ob,.08))return{ok:!1,reason:"obstacle_overlap"}}
for(const tr of spotTrunks){if(Math.hypot(wx-tr.x,wz-tr.z)<tr.r+.38)return{ok:!1,reason:"tree_clearance"}}
if(areaWalkGraph?.nodes){
for(const n of areaWalkGraph.nodes){
if(Math.hypot(wx-n.x,wz-n.z)<.22)return{ok:!1,reason:"walk_node"};
for(const nb of n.adj){if(nb>n.id){const m=areaWalkGraph.nodes[nb];if(m&&segPtDist(wx,wz,n.x,n.z,m.x,m.z)<.22)return{ok:!1,reason:"walk_edge"}}}
}
}
/* ตรวจแนวลำแสงจากโคมไปยังกึ่งกลางบ้านลมไม่ให้พุ่งชนแผงร้านข้างเคียง */
let beamClear=!0;
for(let ti=1;ti<=4&&beamClear;ti++){
const t=ti*.15,lx=wx+(bx-wx)*t,lz=wz+(bz-wz)*t;
const bBox={x:lx,z:lz,rx:1,rz:0,tx:0,tz:1,hw:.05,hl:.05};
for(const st of finalStalls){if(st.box&&!obbSeparated(bBox,st.box,.02)){beamClear=!1;break}}
}
return{ok:!0,wx,wz,baseY:surf.y,beamClear};
};
/* ประเมินตามลำดับ: ตำแหน่งเดิม -> กระจกอีกฝั่ง -> ขยับระยะจำกัดที่เรียงตามระยะใกล้สุดและลำแสงโปร่ง */
for(let i=0;i<2;i++){
const r=evalSpotCand(spotCands[i]);
if(r.ok&&r.beamClear){chosenSpot={...spotCands[i],...r};break}
spotRejected.push({mode:spotCands[i].mode,reason:r.ok?"beam_blocked":r.reason});
}
if(!chosenSpot){
const shifts=[];
for(let i=2;i<spotCands.length;i++){
const r=evalSpotCand(spotCands[i]);
if(r.ok&&r.beamClear)shifts.push({...spotCands[i],...r});
else spotRejected.push({mode:spotCands[i].mode,reason:r.ok?"beam_blocked":r.reason});
}
shifts.sort((a,b)=>(a.disp-b.disp)||(a.sidePri-b.sidePri));
if(shifts.length)chosenSpot=shifts[0];
}
if(chosenSpot){
const lampYaw=yaw+Math.atan2(-chosenSpot.px,-chosenSpot.pz);
const source=new THREE.Vector3(chosenSpot.wx,chosenSpot.baseY+poleH,chosenSpot.wz);
const target=new THREE.Vector3(bx,by+rule.aimHeight*S,bz);
const tilt=Math.atan2(source.y-target.y,Math.hypot(chosenSpot.px,chosenSpot.pz));
const axis=target.clone().sub(source).normalize();
const lens=source.clone().addScaledVector(axis,.068);
for(const [P,C] of [[solidPos,solidCol],[coarsePos,coarseCol]]){
 pushGeo(unitCyl,chosenSpot.wx,chosenSpot.baseY+poleH/2,chosenSpot.wz,.027,poleH,.027,_LM.spotlight.poleColor,0,0,0,P,C);
 pushGeo(unitBox,source.x,source.y,source.z,.21,.13,.13,_LM.spotlight.housingColor,lampYaw,tilt,0,P,C);
}
pushGeo(unitBox,lens.x,lens.y,lens.z,.17,.095,.012,_LM.spotlight.lensColor,lampYaw,tilt,0,bulbPos,bulbCol);
spot={id:marketId+"_bp_spot",x:lens.x,y:lens.y,z:lens.z,r:_LM.spotlight.r,alpha:_LM.spotlight.alpha,tint:[..._LM.spotlight.tint],axis,target};
marketFixtures.push(spot);
spotlightAudit={status:"PLACED",mode:chosenSpot.mode,wx:+chosenSpot.wx.toFixed(3),baseY:+chosenSpot.baseY.toFixed(3),wz:+chosenSpot.wz.toFixed(3),disp:+chosenSpot.disp.toFixed(3),rejectedCount:spotRejected.length};
}else{
spot=null;
spotlightAudit={status:"BLOCKED_SPOTLIGHT_PLACEMENT",rejected:spotRejected.slice(0,12)};
}
bpData={bx,by,bz,yaw,cs,sn,bpFace,rightSign,hS,S,sc,floorT,wallH,deckH,backX,frontX,slideW,slide85,climb15,slideZCenter,climbZCenter,slopeAng,climbSteps,theme:ballPit.theme};
}
unitBox.dispose();unitCyl.dispose();unitCone.dispose();unitIco.dispose();

/* จับคู่ vendorAnchor ที่สร้างจากโครงสร้างร้านค้าจริงเข้ากับ finalStalls 1:1 (100% Fixed Vendors) */
for(let i=0;i<finalStalls.length;i++){
const st=finalStalls[i];
const vs=vendorSpots[i]||null;
if(vs){
st.vendorAnchor={x:vs.x,y:vs.y,z:vs.z,yaw:vs.yaw,seated:!!vs.seated,seatTopWorld:vs.seatTopWorld,stoolY:vs.seatTopWorld??vs.y,row:st.row,u:st.u,stallId:st.stallId};
}else{
return blocked("BLOCKED_SUPPORT");
}
}

unitBox.dispose();unitCyl.dispose();unitCone.dispose();unitIco.dispose();
if(missingSupport||vendorSpots.some(v=>!Number.isFinite(v.y)))return blocked("BLOCKED_SUPPORT");
const ownedGeos=[],ownedMats=[],ownedHoverables=[],ownedMeshes=new Set;
/* คำนวณน้ำหนักแสงเฉพาะจุดจากตำแหน่งหลอดจริงครั้งเดียว ใช้ค่าสูงสุดเพื่อกันไฟซ้อน */
const lampGain={value:0};
function reflected(sh){
 sh.uniforms.marketLamp=lampGain;
 sh.vertexShader="attribute vec3 aLamp; varying vec3 lampWeight;\n"+sh.vertexShader.replace("#include <color_vertex>","#include <color_vertex>\n lampWeight=aLamp;");
 sh.fragmentShader="uniform float marketLamp; varying vec3 lampWeight;\n"+sh.fragmentShader.replace("#include <opaque_fragment>","outgoingLight+=diffuseColor.rgb*marketLamp*lampWeight;\n#include <opaque_fragment>");
}
/* อบกรวยแสงขอบนุ่มลงใน aLamp เดิมครั้งเดียว จำกัดแสงไว้ที่บ้านลมทุก LOD */
function lampWeights(arr){
 const house=arr===bpWallPos||arr===bpBallNearP||arr===bpBallMidP;
 const result=new Uint8Array(arr.length);
 for(let i=0;i<arr.length;i+=3){
  let closest=0,tint=null,isSpot=false;
  for(const f of marketFixtures){
   const dy=arr[i+1]-f.y,dx=arr[i]-f.x,dz=arr[i+2]-f.z;
   if(f===spot){
    if(house||arr===coarsePos&&i>=coarseHouseStart){
     const dist=Math.hypot(dx,dy,dz),axis=f.axis;
     const cosine=(dx*axis.x+dy*axis.y+dz*axis.z)/Math.max(dist,.001);
     const cone=THREE.MathUtils.smoothstep(cosine,.25,.88);
     const fade=1-.12*THREE.MathUtils.smoothstep(dist,.75*bpData.S,2.1*bpData.S);
     const power=(.42+.38*cone)*fade;if(power>closest){closest=power;tint=f.tint;isSpot=true}
    }
    continue;
   }
   const r=f.r+.36,w=1-(dx*dx+dy*dy+dz*dz)/(r*r);
   if(w>closest){closest=w;tint=f.tint;isSpot=false}
  }
  if(tint)for(let k=0;k<3;k++)result[i+k]=Math.min(255,Math.round((isSpot?155*closest:151*closest*closest)*tint[k]));
 }
 // อบแสงตามแกนเฉพาะจุดยอดในร้านของโคมนี้ กันแสงรั่วไปยังร้านอื่นและฉากหลัง
 if(arr===solidPos||arr===coarsePos)for(const f of rackSpots){
  const far=arr===coarsePos,end=far?f.farEnd:f.end;
  for(let i=far?f.farStart:f.start;i<end;i+=3){
   const x=arr[i]-f.x,y=arr[i+1]-f.y,z=arr[i+2]-f.z;
   const dot=(x*f.axis.x+y*f.axis.y+z*f.axis.z)/Math.max(.001,Math.hypot(x,y,z));
   const power=_LM.rackSpot.power*THREE.MathUtils.smoothstep(dot,_LM.rackSpot.coneOuter,_LM.rackSpot.coneInner);
   for(let k=0;k<3;k++)result[i+k]=Math.max(result[i+k],Math.min(255,Math.round(power*f.tint[k])));
  }
 }
 return new THREE.BufferAttribute(result,3,true)
}
const makeBatch=(posArr,colArr,mat,renderOrder,name)=>{
if(!posArr.length)return null;
const g=new THREE.BufferGeometry;
g.setAttribute("position",new THREE.Float32BufferAttribute(posArr,3));
g.setAttribute("color",new THREE.Float32BufferAttribute(colArr,3));
if(mat.isMeshLambertMaterial)g.setAttribute("aLamp",lampWeights(posArr));
g.computeVertexNormals();
ownedGeos.push(g);
const m=new THREE.Mesh(g,mat);
m.renderOrder=renderOrder;
if(name)m.name=name;
ownedMeshes.add(m);
root.add(m);
return m;
};
const matMain=new THREE.MeshLambertMaterial({vertexColors:!0,flatShading:!0,emissiveIntensity:0,transparent:!0,opacity:0});
const matBulb=new THREE.MeshBasicMaterial({vertexColors:!0,transparent:!0,opacity:0,depthWrite:!1});
matMain.onBeforeCompile=reflected;
ownedMats.push(matMain,matBulb);
const reviewMeta=cfg.reviewMeta?{...cfg.reviewMeta,name:dtx(cfg.reviewMeta.name),geoId:p.item?.id||cfg.reviewMeta.geoId}:null;
const mainMesh=makeBatch(solidPos,solidCol,matMain,6,"market-main");
if(mainMesh&&reviewMeta&&!cfg.reviewArea){
mainMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(mainMesh);ownedHoverables.push(mainMesh);}
}
const cableMesh=makeBatch(cablePos,cableCol,matMain,6,"market-cables");
const coarseMesh=makeBatch(coarsePos,coarseCol,matMain,6,"market-coarse");
if(coarseMesh){
coarseMesh.visible=!1;
if(reviewMeta&&!cfg.reviewArea){
coarseMesh.userData={...reviewMeta};
if(Array.isArray(p.hoverables)){p.hoverables.push(coarseMesh);ownedHoverables.push(coarseMesh);}
}
}
const bulbMesh=makeBatch(bulbPos,bulbCol,matBulb,8,"market-bulbs");
let hallRoofMesh=null,hallRoofMat=null,hallSignMesh=null,hallSignMat=null,hallPeriodMeshes=null,activeHallPeriod="morning",hallRotorMesh=null,hallRotorSpecs=null,hallRotorDummy=null;
if(hallSpec&&hallPeriodBufs){
 /* แบตช์แผงร้าน 3 ช่วงเวลาใช้ matMain/matBulb เดิมร่วมกัน ไม่สร้างวัสดุใหม่และไม่จัดสรรซ้ำทุกเฟรม */
 hallPeriodMeshes={};
 for(const per of["morning","golden","night"]){
  const b=hallPeriodBufs[per];
  const pm=makeBatch(b.solidPos,b.solidCol,matMain,6,"market-main-"+per);
  const pc=makeBatch(b.cablePos,b.cableCol,matMain,6,"market-cables-"+per);
  const pf=makeBatch(b.coarsePos,b.coarseCol,matMain,6,"market-coarse-"+per);
  const pb=makeBatch(b.bulbPos,b.bulbCol,matBulb,8,"market-bulbs-"+per);
  const isInit=per==="morning";
  if(pm)pm.visible=isInit;if(pc)pc.visible=isInit;if(pf)pf.visible=!1;if(pb)pb.visible=!1;
  hallPeriodMeshes[per]={main:pm,cable:pc,coarse:pf,bulb:pb};
 }
 /* วัสดุเมทัลลิกจาก Token กลาง _LM.zincRoof สำหรับหลังคาและผนังเมทัลชีตทั้ง 2 ส่วน (ไม่ใช้กับผู้ฅน สินค้า พื้น หรือข้อความป้าย) */
 const hs=hallSpec,bY=hs.floorTopY;
 const fA0=hs.bldgCenterA-.5*hs.frontWidth,fA1=hs.bldgCenterA+.5*hs.frontWidth;
 const mA0=hs.bldgCenterA-.5*hs.mainWidth,mA1=hs.bldgCenterA+.5*hs.mainWidth;
 const pA0=hs.bldgCenterA-hs.portalHalfW,pA1=hs.bldgCenterA+hs.portalHalfW;
 const roofCover=(halfW,start,end,height)=>{
  const c=hs.toW(hs.bldgCenterA,(start+end)*.5);
  balloonCovers.push({x:c.x,z:c.z,rx:hs.etx,rz:hs.etz,tx:hs.esx,tz:hs.esz,
   hw:halfW,hl:(end-start)*.5,top:bY+height});
 };
 const rPos=[];
 const rPt=(a,y,s)=>{const w=hs.toW(a,s);return[w.x,bY+y,w.z];};
 const rTri=(a0,y0,s0,a1,y1,s1,a2,y2,s2)=>{
  const p0=rPt(a0,y0,s0),p1=rPt(a1,y1,s1),p2=rPt(a2,y2,s2);
  rPos.push(...p0,...p1,...p2,...p0,...p2,...p1);
 };
 const rQuad=(a0,y0,s0,a1,y1,s1,a2,y2,s2,a3,y3,s3)=>{
  const p0=rPt(a0,y0,s0),p1=rPt(a1,y1,s1),p2=rPt(a2,y2,s2),p3=rPt(a3,y3,s3);
  rPos.push(...p0,...p1,...p2,...p0,...p2,...p3,...p0,...p2,...p1,...p0,...p3,...p2);
 };
 /* 1. อาคารส่วนหน้า (1:1): ผนังข้างเมทัลชีต (เปิดหน้าโล่ง) + หลังคาเมทัลลิกเตี้ยลาดตื้นเชื่อมเข้าอาคารหลัก */
 rQuad(fA0,0,hs.sFrontStart,fA0,0,hs.sMainStart,fA0,hs.frontBackH,hs.sMainStart,fA0,hs.frontEaveH,hs.sFrontStart);
 rQuad(fA1,0,hs.sFrontStart,fA1,0,hs.sMainStart,fA1,hs.frontBackH,hs.sMainStart,fA1,hs.frontEaveH,hs.sFrontStart);
 const frontHalf=hs.frontWidth*.5+.06,leftA=hs.bldgCenterA-frontHalf,rightA=hs.bldgCenterA+frontHalf;
 rQuad(leftA,hs.frontEaveH,facade.front,rightA,hs.frontEaveH,facade.front,rightA,hs.frontBackH,facade.back,leftA,hs.frontBackH,facade.back);
 roofCover(frontHalf,facade.front,facade.back,hs.frontBackH);
 /* 2. อาคารหลัก (3:4): ผนังเมทัลชีตข้าง-หลัง-ปีกเชื่อม + แม่แบบช่องหน้าต่าง S5 (แถบผนัง 4 ส่วน + กรอบนอก 0.03u) + หลังคาจั่วสูง */
 const emitHallWindowedWall=(wallA,outSign)=>{
  const w=hs.sideWindows;
  if(!w){rQuad(wallA,0,hs.sMainStart,wallA,0,hs.sMainBack,wallA,hs.mainEaveH,hs.sMainBack,wallA,hs.mainEaveH,hs.sMainStart);return;}
  let cursor=hs.sMainStart;
  for(const o of w.openings){
   rQuad(wallA,0,cursor,wallA,0,o.s0,wallA,hs.mainEaveH,o.s0,wallA,hs.mainEaveH,cursor);
  rQuad(wallA,0,o.s0,wallA,0,o.s1,wallA,w.bottomU,o.s1,wallA,w.bottomU,o.s0);
  rQuad(wallA,w.topU,o.s0,wallA,w.topU,o.s1,wallA,hs.mainEaveH,o.s1,wallA,hs.mainEaveH,o.s0);
  const ft=w.frameThicknessU,fa=wallA+outSign*.014;
  rQuad(fa,w.bottomU-ft,o.s0-ft,fa,w.bottomU-ft,o.s1+ft,fa,w.bottomU,o.s1+ft,fa,w.bottomU,o.s0-ft);
  rQuad(fa,w.topU,o.s0-ft,fa,w.topU,o.s1+ft,fa,w.topU+ft,o.s1+ft,fa,w.topU+ft,o.s0-ft);
  rQuad(fa,w.bottomU,o.s0-ft,fa,w.bottomU,o.s0,fa,w.topU,o.s0,fa,w.topU,o.s0-ft);
  rQuad(fa,w.bottomU,o.s1,fa,w.bottomU,o.s1+ft,fa,w.topU,o.s1+ft,fa,w.topU,o.s1);
  rQuad(wallA,w.bottomU,o.s0,wallA,w.bottomU,o.s1,fa,w.bottomU,o.s1,fa,w.bottomU,o.s0);
  rQuad(wallA,w.topU,o.s0,wallA,w.topU,o.s1,fa,w.topU,o.s1,fa,w.topU,o.s0);
  rQuad(wallA,w.bottomU,o.s0,fa,w.bottomU,o.s0,fa,w.topU,o.s0,wallA,w.topU,o.s0);
  rQuad(wallA,w.bottomU,o.s1,fa,w.bottomU,o.s1,fa,w.topU,o.s1,wallA,w.topU,o.s1);
   cursor=o.s1;
  }
  rQuad(wallA,0,cursor,wallA,0,hs.sMainBack,wallA,hs.mainEaveH,hs.sMainBack,wallA,hs.mainEaveH,cursor);
 };
 emitHallWindowedWall(mA0,-1);
 emitHallWindowedWall(mA1,1);
 // ลอนเมทัลชีตแบบประหยัด ใช้สีวัสดุกลางร่วมกับเส้นร่องตื้น ไม่ทับช่องหน้าต่าง
 for(const [wallA,sign] of [[mA0,-1],[mA1,1],[fA0,-1],[fA1,1]]){
  const main=wallA===mA0||wallA===mA1,start=main?hs.sMainStart:hs.sFrontStart,end=main?hs.sMainBack:hs.sMainStart;
  for(let z=start+hs.pitch*.5;z<end;z+=hs.pitch){
   if(main&&hs.sideWindows?.openings.some(o=>z>=o.s0-.03&&z<=o.s1+.03))continue;
   const a=wallA+sign*.008,top=main?hs.mainEaveH:hs.frontEaveH;
   rQuad(a,0,z-.008,a,0,z+.008,a,top,z+.008,a,top,z-.008);
  }
 }
 if(cfg.building?.main?.rearVisualOpening){
  if(pA0>mA0+.02)rQuad(mA0,0,hs.sMainBack,pA0,0,hs.sMainBack,pA0,hs.mainEaveH,hs.sMainBack,mA0,hs.mainEaveH,hs.sMainBack);
  if(mA1>pA1+.02)rQuad(pA1,0,hs.sMainBack,mA1,0,hs.sMainBack,mA1,hs.mainEaveH,hs.sMainBack,pA1,hs.mainEaveH,hs.sMainBack);
  const rH=hs.rearOpenH||hs.frontWallH;
  rQuad(pA0,rH,hs.sMainBack,pA1,rH,hs.sMainBack,pA1,hs.mainEaveH,hs.sMainBack,pA0,hs.mainEaveH,hs.sMainBack);
 }else{
  rQuad(mA0,0,hs.sMainBack,mA1,0,hs.sMainBack,mA1,hs.mainEaveH,hs.sMainBack,mA0,hs.mainEaveH,hs.sMainBack);
 }
 /* ปีกผนังเชื่อมส่วนหน้า-หลัก (ซ้าย-ขวาประตูภายใน) + หน้าจั่วสามเหลี่ยมด้านหน้าและด้านหลังอาคารหลัก */
 if(pA0>mA0+.02)rQuad(mA0,0,hs.sMainStart,pA0,0,hs.sMainStart,pA0,hs.mainEaveH,hs.sMainStart,mA0,hs.mainEaveH,hs.sMainStart);
 if(mA1>pA1+.02)rQuad(pA1,0,hs.sMainStart,mA1,0,hs.sMainStart,mA1,hs.mainEaveH,hs.sMainStart,pA1,hs.mainEaveH,hs.sMainStart);
 rQuad(pA0,hs.frontWallH,hs.sMainStart,pA1,hs.frontWallH,hs.sMainStart,pA1,hs.mainEaveH,hs.sMainStart,pA0,hs.mainEaveH,hs.sMainStart);
 rTri(mA0,hs.mainEaveH,hs.sMainStart,mA1,hs.mainEaveH,hs.sMainStart,hs.bldgCenterA,hs.mainRidgeH,hs.sMainStart);
 rTri(mA0,hs.mainEaveH,hs.sMainBack,mA1,hs.mainEaveH,hs.sMainBack,hs.bldgCenterA,hs.mainRidgeH,hs.sMainBack);
 /* แผ่นหลังคาจั่วตามยาว 2 ข้าง (ซ้าย-ขวาของสันจั่วที่ทอดยาวตามแนวลึกเข้าด้านหลัง) */
 const tb=hs.roofTurbine;
 const roofHalf=hs.mainWidth*.5+.08,roofRise=hs.mainRidgeH-hs.mainEaveH+.02;
 const roofY=a=>hs.mainRidgeH-roofRise*Math.abs(a-hs.bldgCenterA)/roofHalf;
 const s0=hs.sMainStart-.06,s1=hs.sMainBack+.08;
 roofCover(roofHalf,s0,s1,hs.mainRidgeH);
 for(const side of[-1,1]){
  const left=side<0?mA0-.08:hs.bldgCenterA,right=side<0?hs.bldgCenterA:mA1+.08;
  const vents=(tb?.placements||[]).filter(v=>Math.sign(v.centerA-hs.bldgCenterA)===side);
  const hole=tb?tb.baseRadiusU*.65:0;
  const ac=[left,right,...vents.flatMap(v=>[v.centerA-hole,v.centerA+hole])].sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>1e-7);
  const sc=[s0,s1,...vents.flatMap(v=>[v.centerS-hole,v.centerS+hole])].sort((a,b)=>a-b);
  for(let i=1;i<ac.length;i++)for(let j=1;j<sc.length;j++){
   const a=ac[i-1],b=ac[i],c=sc[j-1],d=sc[j],midA=(a+b)*.5,midS=(c+d)*.5;
   if(vents.some(v=>Math.abs(midA-v.centerA)<hole&&Math.abs(midS-v.centerS)<hole))continue;
   rQuad(a,roofY(a),c,b,roofY(b),c,b,roofY(b),d,a,roofY(a),d);
  }
 }
 const rotorPos=[];
 if(tb){
  const nSeg=12,rB=tb.baseRadiusU,rD=tb.domeRadiusU,y0=tb.baseBottomY,y1=y0+tb.baseHeightU;
  for(const loc of tb.placements){
   for(let i=0;i<nSeg;i++){
    const a=i*Math.PI*2/nSeg,b=(i+1)*Math.PI*2/nSeg;
    const ax=loc.centerA+Math.cos(a)*rB,az=loc.centerS+Math.sin(a)*rB,bx=loc.centerA+Math.cos(b)*rB,bz=loc.centerS+Math.sin(b)*rB;
    rQuad(ax,y0,az,bx,y0,bz,bx,y1,bz,ax,y1,az);
   }
  }
  // ครีบโค้งบิดตามผิวโดม เว้นร่องระหว่างครีบ ใช้แกนและวัสดุร่วมเดิม
  const point=(r,a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  const ring=[[rB,0],[rD*.94,.22],[rD,.50],[rD*.90,.78],[rD*.60,.95]];
  const pitch=Math.PI*2/tb.vaneCount;
  const vane=(a,[r,h])=>point(r,a+pitch*.86*h,tb.domeHeightU*h);
  for(let k=0;k<tb.vaneCount;k++){
   const a=k*pitch,b=a+pitch*.92;
   for(let j=1;j<ring.length;j++){
    const l=ring[j-1],h=ring[j],p=vane(a,l),q=vane(a,h),r=vane(b,h),s=vane(b,l);
    rotorPos.push(...p,...q,...r,...p,...r,...s);
   }
   const rim=ring.at(-1);
   rotorPos.push(...vane(a,rim),0,tb.domeHeightU,0,...vane(a+pitch,rim));
  }
  hallRotorSpecs=tb.placements.map((loc,i)=>({p:rPt(loc.centerA,y1,loc.centerS),phase:i*Math.PI*2/tb.count}));
  for(let i=0;i<hallRotorSpecs.length;i++){
   const [x,y,z]=hallRotorSpecs[i].p;
   marketFixtures.push({id:marketId+"_vent_"+i,aperture:true,x,y:y-tb.baseHeightU*.25,z,r:tb.baseRadiusU,alpha:_LM.stallLamp.alpha*.45,tint:tones[i%tones.length][1]});
  }
 }
 const rGeo=new THREE.BufferGeometry;
 rGeo.setAttribute("position",new THREE.Float32BufferAttribute(rPos,3));
 rGeo.computeVertexNormals();
 const roofColors=new Float32Array(rPos.length);
 for(let i=0;i<rPos.length;i+=3){
  const y=(rPos[i+1]-bY)/Math.max(hs.mainRidgeH,.001),v=.84+.16*Math.max(0,Math.min(1,y));
  roofColors[i]=roofColors[i+1]=roofColors[i+2]=v;
 }
 rGeo.setAttribute("color",new THREE.BufferAttribute(roofColors,3));
 ownedGeos.push(rGeo);
 const zr=_LM.zincRoof;
 hallRoofMat=new THREE.MeshPhongMaterial({color:zr.color,specular:zr.specular,shininess:zr.shininess,flatShading:zr.flatShading,vertexColors:!0,transparent:!0,opacity:0});
 ownedMats.push(hallRoofMat);
 hallRoofMesh=new THREE.Mesh(rGeo,hallRoofMat);
 hallRoofMesh.name="market-hall-zinc-roof";
 ownedMeshes.add(hallRoofMesh);
 root.add(hallRoofMesh);
 if(hallRotorSpecs?.length){
  const geo=new THREE.BufferGeometry;
  geo.setAttribute("position",new THREE.Float32BufferAttribute(rotorPos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(new Float32Array(rotorPos.length).fill(1),3));
  geo.computeVertexNormals();ownedGeos.push(geo);
  hallRotorMesh=new THREE.InstancedMesh(geo,hallRoofMat,hallRotorSpecs.length);
  hallRotorMesh.name="market-hall-roof-turbines";hallRotorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  hallRotorDummy=new THREE.Object3D;
  for(let i=0;i<hallRotorSpecs.length;i++){const t=hallRotorSpecs[i];hallRotorDummy.position.set(...t.p);hallRotorDummy.rotation.y=t.phase;hallRotorDummy.updateMatrix();hallRotorMesh.setMatrixAt(i,hallRotorDummy.matrix);}
  hallRotorMesh.computeBoundingSphere();ownedMeshes.add(hallRotorMesh);root.add(hallRotorMesh);
 }
 /* ป้ายหน้าอาคาร: วัดขนาดข้อความทั้ง 2 บรรทัดด้วยฟอนต์กลางจริง (.map-title-main/.map-title-sub) วางด้านหน้าชายคาและคานโดยไม่ถูกตัดแหว่งและไม่ใช้ renderOrder hack */
 const scCfg=cfg.sign||{th:"ตลาดสดเชียงแสน",en:"Chiang Saen Fresh Market",fontMain:".map-title-main",fontSub:".map-title-sub"};
 let signTex=null;
 if(typeof document!=="undefined"&&typeof getComputedStyle==="function"){
  const cv=document.createElement("canvas");cv.width=1024;cv.height=232;
  const cx2=cv.getContext("2d");
  if(cx2){
   signTex=new THREE.CanvasTexture(cv);
   if(THREE.SRGBColorSpace)signTex.colorSpace=THREE.SRGBColorSpace;
   const elM=document.querySelector(scCfg.fontMain||".map-title-main")||document.body;
   const elS=document.querySelector(scCfg.fontSub||".map-title-sub")||document.body;
   const stM=getComputedStyle(elM),stS=getComputedStyle(elS);
   const drawSign=()=>{
    const szM=Math.max(12,parseFloat(stM.fontSize)||20),szS=Math.max(10,parseFloat(stS.fontSize)||14);
    const padX=64,maxW=cv.width-2*padX;
    let pxM=Math.round(4.0*szM),pxS=Math.round(3.0*szS);
    cx2.font=stM.fontWeight+" "+pxM+"px "+stM.fontFamily;
    const wM=cx2.measureText(scCfg.th).width;
    if(wM>maxW&&wM>0)pxM=Math.floor(pxM*maxW/wM);
    cx2.font=stS.fontWeight+" "+pxS+"px "+stS.fontFamily;
    const wS=cx2.measureText(scCfg.en).width;
    if(wS>maxW&&wS>0)pxS=Math.floor(pxS*maxW/wS);
    cx2.fillStyle=_LM.redSign.background;cx2.fillRect(0,0,cv.width,cv.height);
    cx2.textAlign="center";cx2.textBaseline="middle";cx2.fillStyle=_LM.redSign.foreground;
    cx2.font=stM.fontWeight+" "+pxM+"px "+stM.fontFamily;
    cx2.fillText(scCfg.th,cv.width*.5,cv.height*.38);
    cx2.font=stS.fontWeight+" "+pxS+"px "+stS.fontFamily;
    cx2.fillText(scCfg.en,cv.width*.5,cv.height*.68);
    signTex.needsUpdate=!0;
   };
   drawSign();
   document.fonts?.load(stM.fontWeight+" "+stM.fontSize+" "+stM.fontFamily,scCfg.th).then(drawSign).catch(()=>{});
   document.fonts?.ready?.then(drawSign).catch(()=>{});
  }
 }
 const signW3=facade.width,signH3=facade.height;
 // ใช้ผิวคนละด้านในเมชเดียว กลับ UV ด้านหลังให้ตัวหนังสืออ่านได้ตามปกติ
 const sGeo=new THREE.BufferGeometry(),w=signW3*.5,h=signH3*.5;
 const face=z=>[-w,h,z,w,h,z,-w,-h,z,w,-h,z];
 sGeo.setAttribute("position",new THREE.Float32BufferAttribute([...face(facade.halfT),...face(-facade.halfT)],3));
 sGeo.setAttribute("uv",new THREE.Float32BufferAttribute([0,1,1,1,0,0,1,0,1,1,0,1,1,0,0,0],2));
 sGeo.setIndex([0,2,1,2,3,1,4,5,6,6,5,7]);
 ownedGeos.push(sGeo);
 hallSignMat=new THREE.MeshBasicMaterial(signTex?{map:signTex,transparent:!0,opacity:0,depthTest:!0}:{color:_LM.redSign.background,transparent:!0,opacity:0,depthTest:!0});
 // ส่องเฉพาะผิวป้ายด้านหน้า ใช้ความสว่างกลางเดียวกับโคมตลาด
 if(signTex)hallSignMat.onBeforeCompile=sh=>{
  sh.uniforms.marketLamp=lampGain;
  sh.vertexShader="varying float signFront;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n signFront=step(0.,position.z);");
  sh.fragmentShader="uniform float marketLamp; varying float signFront;\n"+sh.fragmentShader.replace("#include <opaque_fragment>",`
   float u=fract(vMapUv.x*${facade.spots.toFixed(1)})-.5;
   float pool=(1.-smoothstep(.04,.49,abs(u)/(.56+vMapUv.y)))*(1.-smoothstep(.0,1.18,vMapUv.y));
   outgoingLight+=marketLamp*signFront*pool*(.46*outgoingLight+.055*vec3(${_LM.spotlight.tint.join(",")}));
   #include <opaque_fragment>`);
 };
 ownedMats.push(hallSignMat);
 hallSignMesh=new THREE.Mesh(sGeo,hallSignMat);
 hallSignMesh.name="market-hall-sign";
 /* วางป้ายพ้นแนวชายคาหน้า (sFrontStart - 0.14) ออกมาด้านหน้าชัดเจนที่ sFrontStart - 0.18 ไม่ซ้อนทับหลังคาหรือคาน */
 const signW=hs.toW(hs.bldgCenterA,facade.signS);
 hallSignMesh.position.set(signW.x,bY+facade.bottom+.5*signH3,signW.z);
 hallSignMesh.rotation.y=Math.atan2(-hs.esx,-hs.esz);
 ownedMeshes.add(hallSignMesh);
 root.add(hallSignMesh);
}

/* การยุบเด้งของพื้นและผนังบ้านลมบน GPU (7-10% ของความหนาพื้นเป่าลมตามจำนวนเด็กภายใน 0-8 ฅน) */
const bpKidVecs=Array.from({length:8},()=>new THREE.Vector4(0,0,0,0));
const bounceUniforms={
uTime:{value:0},
uFloorBase:{value:ballPit?ballPit.y:0},
uFloorThick:{value:bpData?bpData.floorT:.095},
uCap:{value:0},
uWallFlex:{value:BALL_PIT_MOTION.wallFlex},
uHouseCenter:{value:new THREE.Vector2(ballPit?.x||0,ballPit?.z||0)},uRebound:{value:0},
uKids:{value:bpKidVecs}
};
let bpWallMesh=null,bpBallNearMesh=null,bpBallMidMesh=null,matBp=null;
if(bpWallPos.length){
matBp=new THREE.MeshLambertMaterial({vertexColors:!0,flatShading:!0,emissiveIntensity:0,transparent:!0,opacity:0});
matBp.onBeforeCompile=sh=>{
applyBallPitMotion(sh,bounceUniforms);reflected(sh);
};
ownedMats.push(matBp);
bpWallMesh=makeBatch(bpWallPos,bpWallCol,matBp,6,"market-ballpit");
bpBallNearMesh=makeBatch(bpBallNearP,bpBallNearC,matMain,6,"market-balls-near");
bpBallMidMesh=makeBatch(bpBallMidP,bpBallMidC,matMain,6,"market-balls-mid");
if(bpBallMidMesh)bpBallMidMesh.visible=!1;
}

/* แสงอุ่นตกกระทบพื้น 2 ระดับ (Near/Mid รายร้าน และ Far รวมกลุ่ม) */
/* แสงจากหลอดจริงตกบนพื้นตามแนวโค้ง คำนวณครั้งเดียว รับค่าความสว่างส่วนกลาง
   ใช้ค่าสูงสุดต่อจุด ไม่ซ้อนสีเหลืองเมื่อร้านอยู่ติดกัน */
const glowMat=new THREE.ShaderMaterial({
 transparent:true,depthWrite:false,uniforms:{uGain:{value:0}},
 vertexShader:"attribute float aSpill;attribute vec3 aTone;varying vec3 shade; varying float spill; void main(){shade=aTone;spill=aSpill;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
 fragmentShader:"uniform float uGain;varying vec3 shade;varying float spill;void main(){float a=spill*uGain;if(a<.003)discard;gl_FragColor=vec4(shade,a);}"
});
ownedMats.push(glowMat);
/* ฉายแสงพื้นตลาดแนบผิวสามเหลี่ยมจริงของพื้นดินและถนน (ใช้ร่วมกันทุกตลาด ไม่พึ่งแถบถนนกว้างคงที่และไม่ตกค่า 2.5) */
if(!recvSurf){
const recvW=Number.isFinite(p.waterLevel)?p.waterLevel:1.07;
let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
for(const f of marketFixtures){const rr=(f.r||.4)+1.2;x0=Math.min(x0,f.x-rr);x1=Math.max(x1,f.x+rr);z0=Math.min(z0,f.z-rr);z1=Math.max(z1,f.z+rr)}
const roadTris=[],landTris=[],cell=1.5,rGrid=new Map,lGrid=new Map;
const addG=(g,t)=>{const a0=Math.floor(t.minX/cell),a1=Math.floor(t.maxX/cell),b0=Math.floor(t.minZ/cell),b1=Math.floor(t.maxZ/cell);for(let gx=a0;gx<=a1;gx++)for(let gz=b0;gz<=b1;gz++){const k=gx+","+gz;let b=g.get(k);if(!b){b=[];g.set(k,b)}b.push(t)}};
if(p.scene){
const v0=new THREE.Vector3,v1=new THREE.Vector3,v2=new THREE.Vector3,e1=new THREE.Vector3,e2=new THREE.Vector3,nn=new THREE.Vector3,bb=new THREE.Box3;
const roadHex=new Set([0x777b80,0xa3a7aa,0x55585c]);
const isUnderRoot=o=>{let c=o;while(c){if(c===root||c.name==="registry-landmarks")return!0;c=c.parent}return!1};
p.scene.traverse(o=>{
if(!o.isMesh||o.isInstancedMesh||!o.visible||!o.geometry?.attributes?.position||isUnderRoot(o))return;
if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
if(bb.max.x<x0||bb.min.x>x1||bb.max.z<z0||bb.min.z>z1)return;
const isLand=(bb.max.x-bb.min.x)>200&&(bb.max.z-bb.min.z)>200&&bb.max.y>5;
const hex=o.material?.color?o.material.color.getHex():-1;
const isRoad=!isLand&&!o.material?.vertexColors&&roadHex.has(hex);
if(!isLand&&!isRoad)return;
const pos=o.geometry.attributes.position,idx=o.geometry.index,mw=o.matrixWorld,cnt=idx?idx.count:pos.count;
for(let i=0;i+2<cnt;i+=3){
const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2;
v0.fromBufferAttribute(pos,ia).applyMatrix4(mw);v1.fromBufferAttribute(pos,ib).applyMatrix4(mw);v2.fromBufferAttribute(pos,ic).applyMatrix4(mw);
const tMinX=Math.min(v0.x,v1.x,v2.x),tMaxX=Math.max(v0.x,v1.x,v2.x),tMinZ=Math.min(v0.z,v1.z,v2.z),tMaxZ=Math.max(v0.z,v1.z,v2.z);
if(tMaxX<x0||tMinX>x1||tMaxZ<z0||tMinZ>z1||Math.min(v0.y,v1.y,v2.y)<=recvW+.04)continue;
e1.subVectors(v1,v0);e2.subVectors(v2,v0);nn.crossVectors(e1,e2);const nl=nn.length();if(nl<1e-7)continue;nn.divideScalar(nl);if(isRoad){if(Math.abs(nn.y)<=.15)continue;if(nn.y<0){nn.negate();const sx=v1.x,sy=v1.y,sz=v1.z;v1.copy(v2);v2.set(sx,sy,sz)}}else if(nn.y<=.15)continue;
const tri={x0:v0.x,y0:v0.y,z0:v0.z,x1:v1.x,y1:v1.y,z1:v1.z,x2:v2.x,y2:v2.y,z2:v2.z,nx:nn.x,ny:nn.y,nz:nn.z,minX:tMinX,maxX:tMaxX,minZ:tMinZ,maxZ:tMaxZ,isRoad};
if(isRoad){roadTris.push(tri);addG(rGrid,tri)}else{landTris.push(tri);addG(lGrid,tri)}
}
});
}
const evalTri=(t,x,z)=>{const d=(t.z1-t.z2)*(t.x0-t.x2)+(t.x2-t.x1)*(t.z0-t.z2);if(Math.abs(d)<1e-9)return null;const u=((t.z1-t.z2)*(x-t.x2)+(t.x2-t.x1)*(z-t.z2))/d,v=((t.z2-t.z0)*(x-t.x2)+(t.x0-t.x2)*(z-t.z2))/d,w=1-u-v;if(u<-1e-4||v<-1e-4||w<-1e-4)return null;const y=u*t.y0+v*t.y1+w*t.y2;return Number.isFinite(y)?{y,nx:t.nx,ny:t.ny,nz:t.nz,isRoad:t.isRoad}:null};
const qG=(g,x,z)=>{const b=g.get(Math.floor(x/cell)+","+Math.floor(z/cell));if(!b)return null;let best=null;for(const t of b){if(x<t.minX-1e-4||x>t.maxX+1e-4||z<t.minZ-1e-4||z>t.maxZ+1e-4)continue;const h=evalTri(t,x,z);if(h&&(!best||h.y>best.y))best=h}return best};
recvSurf={roadTris,landTris,sampleAtXZ:(x,z)=>{const r=qG(rGrid,x,z),l=qG(lGrid,x,z);return r&&l?(r.y>=l.y-.02?r:l):(r||l)},queryRoad:(x,z)=>qG(rGrid,x,z)};
}
const glowFixtures=marketFixtures.filter(f=>f!==spot&&!f.aperture);
const fixCell=1.5,fixBin=new Map,unsupportedGlowFixtures=[];
for(const f of glowFixtures){
const rr=f.r+_LM.glow.radiusPad,x0=Math.floor((f.x-rr)/fixCell),x1=Math.floor((f.x+rr)/fixCell),z0=Math.floor((f.z-rr)/fixCell),z1=Math.floor((f.z+rr)/fixCell);
for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++){const k=gx+","+gz;let b=fixBin.get(k);if(!b){b=[];fixBin.set(k,b)}b.push(f)}
if(!recvSurf.sampleAtXZ(f.x,f.z))unsupportedGlowFixtures.push({id:f.id,x:+f.x.toFixed(3),z:+f.z.toFixed(3)});
}
const glowStats={fixtures:glowFixtures.length,unsupported:unsupportedGlowFixtures,roadTris:recvSurf.roadTris.length,landTris:recvSurf.landTris.length,nearTris:0,farTris:0};
function buildGlowMesh(res,name){
const pos=[],weight=[],tints=[],idx=[];
const evalLight=(x,z)=>{
const b=fixBin.get(Math.floor(x/fixCell)+","+Math.floor(z/fixCell));
if(!b)return{w:0,t:tones[1][1]};
let best=0,tint=tones[1][1];
for(let i=0;i<b.length;i++){
const f=b[i],dx=x-f.x,dz=z-f.z,r=f.r+_LM.glow.radiusPad,d=1-(dx*dx+dz*dz)/(r*r);
if(d>best){best=d;tint=f.tint}
}
return{w:_LM.glow.falloffGain*best*best,t:tint};
};
const triHitsFixture=t=>{
const x0=Math.floor(t.minX/fixCell),x1=Math.floor(t.maxX/fixCell),z0=Math.floor(t.minZ/fixCell),z1=Math.floor(t.maxZ/fixCell);
for(let gx=x0;gx<=x1;gx++)for(let gz=z0;gz<=z1;gz++)if(fixBin.has(gx+","+gz))return!0;
return!1;
};
const allRecv=[...recvSurf.roadTris,...recvSurf.landTris];
for(let ti=0;ti<allRecv.length;ti++){
const t=allRecv[ti];
if(!triHitsFixture(t))continue;
const e01=Math.hypot(t.x1-t.x0,t.z1-t.z0),e12=Math.hypot(t.x2-t.x1,t.z2-t.z1),e20=Math.hypot(t.x0-t.x2,t.z0-t.z2);
const nSub=Math.max(1,Math.min(24,Math.ceil(Math.max(e01,e12,e20)/res)));
const rowOff=[],gridX=[],gridY=[],gridZ=[],gridW=[],gridT=[];
for(let i=0;i<=nSub;i++){
rowOff.push(gridX.length);
const u=i/nSub;
for(let j=0;j<=nSub-i;j++){
const v=j/nSub,w=1-u-v;
const px=u*t.x0+v*t.x1+w*t.x2,py=u*t.y0+v*t.y1+w*t.y2,pz=u*t.z0+v*t.z1+w*t.z2;
const ev=evalLight(px,pz);
gridX.push(px+t.nx*_LM.glow.offset);gridY.push(py+t.ny*_LM.glow.offset);gridZ.push(pz+t.nz*_LM.glow.offset);
gridW.push(ev.w);gridT.push(ev.t);
}
}
const emitTri=(a,b,c)=>{
if(gridW[a]<=_LM.glow.alphaDiscard&&gridW[b]<=_LM.glow.alphaDiscard&&gridW[c]<=_LM.glow.alphaDiscard)return;
if(!t.isRoad){
const cx=(gridX[a]+gridX[b]+gridX[c])/3,cy=(gridY[a]+gridY[b]+gridY[c])/3-_LM.glow.offset,cz=(gridZ[a]+gridZ[b]+gridZ[c])/3;
const rd=recvSurf.queryRoad(cx,cz);
if(rd&&rd.y>=cy-.02)return;
}
const base=weight.length;
for(const k of[a,b,c]){pos.push(gridX[k],gridY[k],gridZ[k]);weight.push(gridW[k]);tints.push(gridT[k][0],gridT[k][1],gridT[k][2])}
idx.push(base,base+1,base+2);
};
for(let i=0;i<nSub;i++){
const r0=rowOff[i],r1=rowOff[i+1],cols=nSub-i;
for(let j=0;j<cols;j++){
emitTri(r0+j,r1+j,r0+j+1);
if(j+1<cols)emitTri(r0+j+1,r1+j,r1+j+1);
}
}
}
if(res<.2)glowStats.nearTris=idx.length/3;else glowStats.farTris=idx.length/3;
const g=new THREE.BufferGeometry;
g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
g.setAttribute("aTone",new THREE.Float32BufferAttribute(tints,3));
g.setAttribute("aSpill",new THREE.Float32BufferAttribute(weight,1));
g.setIndex(idx);ownedGeos.push(g);
const m=new THREE.Mesh(g,glowMat);m.name=name;m.renderOrder=_LM.glow.renderOrder;ownedMeshes.add(m);root.add(m);
return m;
}
const glowNearMesh=buildGlowMesh(_LM.glow.nearRes,"market-glow-near"),glowFarMesh=buildGlowMesh(_LM.glow.farRes,"market-glow-far");
glowFarMesh.visible=false;
marketFixtures.push(...rackSpots);
// เก็บเฉพาะดวงไฟของชุดร้านที่เปิดอยู่ ป้องกันแสงลอยจากเต็นท์ที่เก็บไปแล้ว
if(hallPeriodMeshes)for(const [per,g] of Object.entries(hallPeriodMeshes)){
 g.fixtures=marketFixtures.filter(f=>!f.period||f.period===per);
}
const registerGlow=()=>p.lighting?.registerMarketGlow?.(marketId,hallPeriodMeshes?.[activeHallPeriod].fixtures||marketFixtures);
let unregMarketGlow=registerGlow();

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
vertexShader:"attribute float aSeed;uniform float uTime;varying float vAge;void main(){float age=fract(uTime*0.26+aSeed);vAge=age;vec3 p=position;p.y+=age*0.58;p.x+=sin(uTime*1.3+aSeed*6.28)*0.07*age;p.z+=cos(uTime*1.1+aSeed*6.28)*0.06*age;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((16.0+24.0*age)/max(1.0,-mv.z),2.0,16.0);}",
fragmentShader:"uniform float uAlpha;varying float vAge;void main(){float d=length(gl_PointCoord-0.5)*2.;float a=(1.-smoothstep(0.,1.,d))*sin(vAge*3.14159)*0.34*uAlpha;if(a<0.01)discard;gl_FragColor=vec4(0.92,0.92,0.95,a);}"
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
const headLastS=minObsS;
const tailLastS=maxObsS;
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

let minMerchantS=Infinity,maxMerchantS=-Infinity;
for(const st of finalStalls){if(st.s<minMerchantS)minMerchantS=st.s;if(st.s>maxMerchantS)maxMerchantS=st.s;}
const merchantSpanU=finalStalls.length>=2?(maxMerchantS-minMerchantS):0;
const merchantSpanM=metersPerUnit>0?+(merchantSpanU*metersPerUnit).toFixed(2):0;
const totalLenM=metersPerUnit>0?+(totalLen*metersPerUnit).toFixed(2):0;
if(minSpanM>0&&(finalStalls.length<minShops||merchantSpanM<minSpanM)){
return blocked(finalStalls.length<minShops?"BLOCKED_MIN_MERCHANT_STALLS":"BLOCKED_MIN_MERCHANT_SPAN");
}
/* พื้นที่เลือกตลาดหนึ่งชิ้นตลอดแนวถนนจริง สร้างเมื่อผังผ่านการรับรองเท่านั้น
   ไม่แสดงผล ไม่เปลี่ยนตาม LOD และคืนทรัพยากรร่วมกับตลาด */
if(cfg.reviewArea&&reviewMeta&&Array.isArray(p.hoverables)){
 const vertices=[],indices=[],steps=Math.max(1,Math.ceil(totalLen/.25));
 const boxes=occupied.filter(o=>o.tag!=="bp_entry");
 let top=-Infinity,bottom=Infinity;
 for(const arr of [solidPos,coarsePos,bpWallPos])for(let i=1;i<arr.length;i+=3){top=Math.max(top,arr[i]);bottom=Math.min(bottom,arr[i]);}
 if(hallSpec){const tb=hallSpec.roofTurbine;top=Math.max(top,hallSpec.floorTopY+Math.max(hallSpec.mainRidgeH,tb?tb.baseBottomY+tb.baseHeightU+tb.domeHeightU:0));}
 const height=Math.max(.3,top-bottom);
 for(let i=0;i<=steps;i++){
  const s=totalLen*i/steps,pt=sampleRoadS(s),tg=tangentRoadS(s);
  let lo=-edgeOff,hi=edgeOff;
  for(const b of boxes){
   const bs=b.s??b.u*totalLen,hl=b.hl,hw=b.hw;
   if(Math.abs(s-bs)>hl+totalLen/steps)continue;
   const offset=(b.x-pt.x)*tg.z-(b.z-pt.z)*tg.x;
   const extent=Math.abs(b.rx*tg.z-b.rz*tg.x)*hw+Math.abs(b.tx*tg.z-b.tz*tg.x)*hl;
   lo=Math.min(lo,offset-extent);hi=Math.max(hi,offset+extent);
  }
  for(const side of [lo,hi]){
   const x=pt.x+tg.z*side,z=pt.z-tg.x*side,y=groundY(x,z);
   const base=Number.isFinite(y)?y:pt.y;
   vertices.push(x,base-.02,z,x,base+height+.02,z);
  }
  if(i){const a=4*(i-1),b=4*i;
   for(const [j,k] of [[0,1],[1,3],[3,2],[2,0]])indices.push(a+j,b+j,b+k,a+j,b+k,a+k);
  }
 }
 const last=steps*4;indices.push(0,1,3,0,3,2,last,last+3,last+1,last,last+2,last+3);
 const geo=new THREE.BufferGeometry;
 geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeBoundingSphere();geo.computeBoundingBox();
 const mat=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
 const proxy=new THREE.Mesh(geo,mat);proxy.name="market-review-area";proxy.userData={...reviewMeta,marketReviewArea:true};
 root.add(proxy);ownedGeos.push(geo);ownedMats.push(mat);ownedHoverables.push(proxy);p.hoverables.push(proxy);
}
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
/* เฟดทยอยทีละกลุ่มอย่างนุ่มนวลสำหรับองค์ประกอบตลาดทั้งหมด */
const _stagger=(e,t,r)=>{if(e<=t)return 0;if(e>=r)return 1;const n=(e-t)/(r-t);return n*n*(3-2*n)};
function applyVisualState(openAlpha,centralGain,lodTier,simTime,mode){
if(hallPeriodMeshes&&mode!==activeHallPeriod&&(mode==="morning"||mode==="golden"||mode==="night")){
 unregMarketGlow?.();activeHallPeriod=mode;unregMarketGlow=registerGlow();
}
root.visible=openAlpha>.01;const mainA=cfg.staggerFade?_stagger(openAlpha,0,.74):openAlpha,bpA=cfg.staggerFade?_stagger(openAlpha,.12,.84):openAlpha,lightA=cfg.staggerFade?_stagger(openAlpha,.26,1):openAlpha,effLight=Math.max(0,Math.min(1,centralGain))*lightA;matMain.opacity=mainA,matMain.emissiveIntensity=0,matBp&&(matBp.opacity=bpA,matBp.emissiveIntensity=0),hallRoofMat&&(hallRoofMat.opacity=mainA,hallRoofMat.transparent=mainA<.999),hallSignMat&&(hallSignMat.opacity=mainA),lampGain.value=centralGain,matBulb.opacity=effLight,glowMat.uniforms.uGain.value=effLight,"function"==typeof p.lighting?.setMarketGlowGain&&p.lighting.setMarketGlowGain(marketId,lightA);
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
if(hallPeriodMeshes){
 const per=activeHallPeriod;
 for(const k of["morning","golden","night"]){
  const g=hallPeriodMeshes[k],on=k===per;
  if(g.main)g.main.visible=on&&lodTier<2;
  if(g.cable)g.cable.visible=on&&lodTier===0;
  if(g.coarse)g.coarse.visible=on&&lodTier>=2;
  if(g.bulb)g.bulb.visible=on&&effLight>.01;
 }
}
if(hallRoofMesh)hallRoofMesh.visible=openAlpha>.01;
if(hallRotorMesh){
 hallRotorMesh.visible=openAlpha>.01;
 if(hallRotorMesh.visible&&(lodTier<2||hallRotorMesh.userData.lastTier!==2)){
 for(let i=0;i<hallRotorSpecs.length;i++){
  const t=hallRotorSpecs[i];
  hallRotorDummy.position.set(...t.p);
  hallRotorDummy.rotation.y=t.phase+(lodTier<2?simTime*HALL_TURBINE_MOTION.angularSpeed:0);
  hallRotorDummy.updateMatrix();hallRotorMesh.setMatrixAt(i,hallRotorDummy.matrix);
 }
 hallRotorMesh.instanceMatrix.needsUpdate=true;
 }
 hallRotorMesh.userData.lastTier=lodTier;
}
if(hallSignMesh)hallSignMesh.visible=openAlpha>.01;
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
marketId,seed,slotBudget,normalTarget,totalUsableSlots,gap,gaps,capacityShortfall:Math.max(0,slotBudget-finalStalls.length),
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
rackSpotCount:rackSpots.length,fixtureCount:marketFixtures.length,spotlightAudit,glowStats,
publicStreetLamps:0,
overlapCount,
totalLen:+totalLen.toFixed(4),
totalLenM,
metersPerUnit:+metersPerUnit.toFixed(4),
merchantSpanU:+merchantSpanU.toFixed(4),
merchantSpanM,
bpEndAudit,
sixZoneAudit,
crossingClip,
zoneSegments:cfg.ballPitPlacementMode==="roadside_six_zone"?MARKET_ZONE_SEGMENTS:null,
reservedAccessSlots:ballPit?.reservedSlots||null,
ballPitZone:ballPit?.zone||null,
ballPitSide:ballPit?.side??null,
ballPitAccess:ballPit?.accessOpening||null,
headLastS:+headLastS.toFixed(4),
tailLastS:+tailLastS.toFixed(4),
hallDimensions:hallSpec?.dimensions||null,
periodStallBreakdown:hallSpec?.hallPeriodCounts||null,
roofMaterialType:hallRoofMat?"MeshPhongMaterial":null,
startXZ:[+sampleAt(0).x.toFixed(3),+sampleAt(0).z.toFixed(3)],
endXZ:[+sampleAt(1).x.toFixed(3),+sampleAt(1).z.toFixed(3)]
};

return{
status:"READY",
marketId,root,seed,rngBehav,rngGroup,
totalLen,rwScale,edgeOff,gap,
sampleAt,tangentAt,sampleRoadS,tangentRoadS,groundY,xform,
finalStalls,interiorStalls:hallSpec?hallSpec.interiorStalls:[],occupied,groundObstacles,gateways,gaps,areaWalkGraph,
ballPit,bpData,bpKidVecs,bounceUniforms,
marketFixtures,boundCenter,boundRadius,balloonCovers,get coverPeriod(){return activeHallPeriod},
 speechCover:Math.max(...finalStalls.map(s=>s.coverH||0),0),
 speechSign:hallSignMesh?{x:hallSignMesh.position.x,z:hallSignMesh.position.z,top:hallSignMesh.position.y+hallSignMesh.geometry.attributes.position.getY(0),halfW:hallSpec.frontWidth*.5}:null,
stats,
resolveCentralGain,
applyVisualState,
dispose
};
}
/* ใช้ลำดับเดียวต่อเซสชัน ไม่เปลี่ยนตามลำดับโหลดหรือระดับรายละเอียด */
export const BALL_PIT_THEMES=Object.freeze(["space_adventure","rainbow_castle","watermelon","alien_ufo","phulae_pineapple","blue_whale","giant_pumpkin","sleeping_cat","pirate_ship","rainbow_donut","candy_volcano","eight_arm_octopus"]);
const themeSlots=["chiang_saen_walking_street","thursday_klongthom","sunday_morning_market","sinsomboon_market"];
export function getSessionBallPitTheme(id,seed){
 const order=shuffle(makeRng(getSessionSeed(seed),0x51a7b3c9),BALL_PIT_THEMES);
 return order[Math.max(0,themeSlots.indexOf(id))];
}
