import{buildMarketCore}from"../core/ระบบตลาด.js";
import{createMarketWalk}from"../core/ระบบการเดินตลาด.js";

/* ค่ากำหนดตลาดถนนคนเดินเชียงแสน (เปิดใช้งานเฉพาะแห่งนี้ ส่วนอีก 3 ตลาดเก็บค่ากำหนดไว้โดยยังไม่เปิดใช้งาน) */
export const MARKET_CONFIGS={
chiang_saen_walking_street:{
id:"chiang_saen_walking_street",
rootName:"chiang-saen-walking-street",
poolName:"ผู้ฅนถนนคนเดินเชียงแสน",
rows:3,stallRange:[50,100],junction:"หนองมูต",junctionPoint:{x:17.13912868,z:-10.7327175},
ballPitRequired:!0,
ballPitMax:1,
ballPitProb:1,
visitorPoolMax:38,
implement:!0,
schedule:"existing_golden_night",
/* ขยายตามแนวเดิมของ 1129 ผ่านแยกหนองมูต โดยคงหัวตลาดและปากทางโป๊ะ */
minMerchantSpanM:500,
adaptiveEndZone:!0,
bounds:{startLat:20.27485,startLng:100.08815,endLat:20.27975,endLng:100.08810},
reviewMeta:{
name:"ถนนคนเดินเชียงแสน",
nameEn:"Chiang Saen Walking Street",
typeKey:"typeMonument",
reviewEnabled:!0,
geoId:"20.273900-100.088150-ws01",
placeId:"ChIJcSISRHZF1jAR-QtAiy_ExiE",
lat:20.2762,
lng:100.08814,
mapsUrl:"https://maps.app.goo.gl/r4YL19figJn1qf5x6"
}
},
sunday_morning_market:{id:"sunday_morning_market",schedule:"sunday_morning",rows:3,ballPitMax:1,ballPitProb:.35,implement:!1},
thursday_klongthom:{id:"thursday_klongthom",schedule:"thursday_evening",rows:5,ballPitMax:1,ballPitProb:.45,implement:!1},
sinsomboon_market:{id:"sinsomboon_market",schedule:"daily",rows:2,ballPitMax:0,ballPitProb:0,implement:!1}
};

/* ตัวห่อตำแหน่งถนนคนเดินเชียงแสน: ส่งค่ากำหนดและขอบเขตให้ระบบตลาดและระบบการเดินตลาดส่วนกลาง (ไม่สร้างระบบผู้ฅนหรือแสงซ้ำ) */
export default function buildWalkingStreet(cx,cy,cz,scaleHint,p={}){
const parent=p.group||p.monumentGroup;
if(!p.THREE||!parent)return null;

/* ล้างอินสแตนซ์เดิมของตลาดนี้ก่อนสร้างใหม่ (ไม่แตะแลนด์มาร์กอื่น) */
const cfg=MARKET_CONFIGS.chiang_saen_walking_street;
const prev=parent.children.find(ch=>ch?.name===cfg.rootName);
if(prev){
try{prev.userData?.dispose?.();}catch{}
prev.removeFromParent();
}

/* ท่าเรือยังไม่พร้อมเมื่อโหลดโมดูลครั้งแรก รอรอบอัปเดตเดิมหลังระบบเรือสร้างท่า */
if(p.marketSurface&&!p.marketSurface()?.ports?.length){
 let instance=null;
 const local={...p,updaters:[]};
 return {update(dt,light,mode,cam){
  if(!instance&&p.marketSurface()?.ports?.length)instance=buildWalkingStreet(cx,cy,cz,scaleHint,local);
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