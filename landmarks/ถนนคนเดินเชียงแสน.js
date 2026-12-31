import{buildStreetMarket}from"../core/ระบบการเดินตลาด.js";
import{MARKET_CONFIG as sunday}from"./ตลาดเช้าวันอาทิตย์.js";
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
sunday_morning_market:sunday,
thursday_klongthom:{id:"thursday_klongthom",schedule:"thursday_evening",rows:5,ballPitMax:1,ballPitProb:.45,implement:!1},
sinsomboon_market:{id:"sinsomboon_market",schedule:"daily",rows:2,ballPitMax:0,ballPitProb:0,implement:!1}
};

export default function buildWalkingStreet(cx,cy,cz,scaleHint,p={}){
 return buildStreetMarket(MARKET_CONFIGS.chiang_saen_walking_street,p);
}
