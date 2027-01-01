import{buildStreetMarket}from"../core/ระบบการเดินตลาด.js";
/* เขตควบคุมพืชพรรณส่วนกลาง (ป้องกันต้นไม้ พุ่มไม้ หรือหินทะลุอาคาร แผงค้า และพื้นที่สำรองฝั่ง 1129 โดยไม่กระทบตลาดวันอาทิตย์) */
export const exclusionZones=[
 {id:"sinsomboon_front_stalls",lat:20.27354,lng:100.08656,radii:{vegetation:2.65}},
 {id:"sinsomboon_main_hall",lat:20.27252,lng:100.08661,radii:{vegetation:2.60}},
 {id:"sinsomboon_corridor_1129",lat:20.27382,lng:100.08750,radii:{vegetation:1.85}}
];
/* ตลาดสินสมบูรณ์: ผังแนว I นอน 2 แถวฝั่งใต้ถนนพหลโยธิน อาคารเชื่อม 2 ส่วน (หน้า 16:9 หลังคาเตี้ย + หลัก 3:4 จั่วตามยาว เปิดช่องมองเห็นด้านหลัง) แผงและแม่ค้าภายในจากแม่แบบกลาง พื้นที่สำรองฝั่ง 1129 และป้ายส่วนกลาง */
export const MARKET_CONFIG={
 id:"sinsomboon_market",rootName:"sinsomboon-market",poolName:"ผู้ฅนตลาดสินสมบูรณ์",
 name:"ตลาดสินสมบูรณ์",active:!0,implement:!0,schedule:"daily",layoutMode:"roadside_hall",
 roadName:"ถนนพหลโยธิน",roadSegment:["ถนนสาย 2","1129"],roadSide:"south",
 pin:{lat:20.2739989,lng:100.0865476},
 rows:2,stallRange:[10,20],visitorPoolMax:20,initialActiveVisitors:[10,12],
 aisleTargetU:.48,interiorVendors:!0,reserveEastCorridor:!0,
 walkLinks:{morning:"sunday_morning_market",evening:"chiang_saen_walking_street",viaStreet:"thursday_klongthom"},
 sourcePriority:{road:100,building:0},
 building:{
  front:{ratio:[16,9],openFront:!0,interiorStalls:!0},
  main:{ratio:[3,4],ridgeAxis:"inland",rearExit:!1,sideExit:!1,rearVisualOpening:!0,interiorStalls:!0}
 },
 periods:["morning","golden","night"],
 ballPitMax:0,ballPitProb:0,playgroundMax:0,
 staggerFade:!0,reviewArea:!0,
 sign:{th:"ตลาดสดเชียงแสน",en:"CHIANG SAEN FRESH MARKET",fontMain:".map-title-main",fontSub:".map-title-sub",border:!1},
 reviewMeta:{
  name:"ตลาดสินสมบูรณ์",nameEn:"Sin Sombun Market",
  typeKey:"typeMonument",reviewEnabled:!0,geoId:"20.273999-100.086548-ss01",
  placeId:"ChIJG1eyfSlF1jARPCPSqHplM9I",lat:20.2739989,lng:100.0865476,
  mapsUrl:"https://maps.app.goo.gl/hgCdpTvMqkF1dXmNA"
 }
};
export default function buildSinsomboonMarket(cx,cy,cz,scaleHint,p={}){
 return buildStreetMarket(MARKET_CONFIG,p);
}
