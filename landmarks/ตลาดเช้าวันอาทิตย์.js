import{buildStreetMarket}from"../core/ระบบการเดินตลาด.js";
/* เริ่มใต้แยกพหลโยธิน หยุดก่อนขอบแยกถนนทัพม่าน ใช้แนวเมชจริงและแบ่งโซนบ้านลมจากส่วนกลาง */
export const MARKET_CONFIG={
 id:"sunday_morning_market",rootName:"sunday-morning-market",poolName:"ผู้ฅนตลาดนัดวันอาทิตย์ เชียงแสน",
 active:true,implement:true,schedule:"sunday_morning",layoutMode:"inland_street",
 roadName:"ถนนสาย 2",crossStreet:"ถนนทัพม่าน",
 bounds:{startLat:20.27388,startLng:100.085122,endLat:20.26888,endLng:100.086097},
 trimHeadM:0,trimTailM:0,stopBeforeCross:true,minMerchantSpanM:395,reviewArea:true,rows:3,stallRange:[40,70],visitorPoolMax:30,
 ballPitMax:1,ballPitProb:1,ballPitPlacementMode:"roadside_six_zone",ballPitReserveSlots:2,
 reviewMeta:{
  name:"ตลาดนัดวันอาทิตย์ เชียงแสน",nameEn:"Chiang Saen Sunday Market",
  typeKey:"typeMonument",reviewEnabled:true,geoId:"20.273433-100.085143-sm01",
  placeId:"ChIJp-w0lZtF1jARTndit60gdnI",lat:20.2734326,lng:100.0851431,
  mapsUrl:"https://maps.app.goo.gl/jw9rZoG9CRoncwz77"
 }
};
export default function buildSundayMorningMarket(cx,cy,cz,scaleHint,p={}){
 return buildStreetMarket(MARKET_CONFIG,p);
}
