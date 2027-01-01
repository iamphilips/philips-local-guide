import{buildStreetMarket}from"../core/ระบบการเดินตลาด.js";
/* ตลาดสินสมบูรณ์: ผังแนว I นอน 2 แถวฝั่งใต้ถนนพหลโยธิน อาคาร Low-poly ชั้นเดียวหลังคาเมทัลลิกและป้ายส่วนกลาง */
export const MARKET_CONFIG={
 id:"sinsomboon_market",rootName:"sinsomboon-market",poolName:"ผู้ฅนตลาดสินสมบูรณ์",
 name:"ตลาดสินสมบูรณ์",active:!0,implement:!0,schedule:"daily",layoutMode:"roadside_hall",
 roadName:"ถนนพหลโยธิน",roadSegment:["ถนนสาย 2","ริมโขง 1129"],roadSide:"south",
 pin:{lat:20.2739989,lng:100.0865476},
 rows:2,stallRange:[10,20],visitorPoolMax:20,initialActiveVisitors:[10,12],
 sourcePriority:{road:80,building:20},
 periods:["morning","golden","night"],
 ballPitMax:0,ballPitProb:0,playgroundMax:0,
 staggerFade:!0,reviewArea:!0,
 sign:{th:"ตลาดสดเชียงแสน",en:"Chiang Saen Fresh Market",fontMain:".map-title-main",fontSub:".map-title-sub",border:!1},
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
