/* ระบบแอนิเมชันผู้ฅนส่วนกลาง — ท่าทางผู้ฅนและแรงตอบสนองของบ้านลม (ใช้ผลลัพธ์แบบ Pool ประจำตัวผู้ฅน ไม่สร้าง Object ใหม่ทุกเฟรม) */
export const HUMAN_STRIDE=.85;
export function createHumanPose(){
 return{gesture:0,phase:0,lean:0,shift:0,stride:0,sit:0,handR:0,handL:0,selling:!1};
}

import{CORE_POLICY,catchUpInterval}from"./เขตควบคุมพื้นที่.js";

/* รหัสที่อนุมัติเท่านั้น ผู้ขายและลูกค้าอ่านช่วงเดียวกันจากเวลาเริ่มของร้าน
   ตัวเลขเวลาเป็นวินาทีจำลอง ห้ามสะสมจำนวนเฟรมหรือตั้งเวลาแยก */
export const MARKET_GESTURES=Object.freeze({
 standing:Object.freeze([1,2,3,4,5,6,7,8,9,19]),
 seated:Object.freeze([21,22,23,24,25,26,27,28,39,40]),
 visitor:Object.freeze([41,42,43,44,46,47,51,52,59,60])
});
export const MARKET_TIMING=Object.freeze({visit:4.2,depart:.95,fade:2.4});
const beatEnds=[.12,.255,.425,.56,.705,.86,1];
const showStart=beatEnds[2]+.075,showEnd=beatEnds[5];
function visitFraction(shop,now){
 return shop.visitDuration>0?catchUpInterval(shop.visitStart,now,shop.visitDuration)/shop.visitDuration:1;
}
/* ใช้ช่องของในมือเดิมเฉพาะผู้ขาย สินค้าตัวอย่างอยู่กับผู้ขายตลอด */
export function marketSample(shop,now){
 if(!shop.client)return 0;
 const u=visitFraction(shop,now);
 return u>=showStart&&u<showEnd?1:0;
}
function gesture(ow,ag,now,o){
 const seller=ow.kind==="vendor",shop=seller?ag:ag.slot;
 o.phase=0;
 if(shop?.client&&shop.client.slot===shop&&shop.active&&shop.client.active&&
    shop.peerGen===shop.client.gen&&shop.client.peerGen===shop.gen){
  const u=visitFraction(shop,now);
  if(u<1){
   let i=0;
   while(i<beatEnds.length-1&&u>=beatEnds[i])i++;
   const lo=i?beatEnds[i-1]:0;
   o.phase=(u-lo)/(beatEnds[i]-lo);
   const low=shop.seated;
   if(!seller){
    if(i===0)return 43;
    if(i===6)return 59;
    if(i===3||i===4)return low?52:51;
    return 44;
   }
   const base=low?20:0;
   if(i===2){
    const variant=(shop.id+shop.client.id+shop.client.gen)%(low?3:2);
    return variant===2?40:base+4+variant;
   }
   return base+(i===0?2:i===1?3:i===6?1:i+3);
  }
 }
 if(!seller){
  if(ow.approaching)return 42;
  if(ag.queue)return ow.speed>.01?47:46;
  if(now<ow.departUntil)return 60;
  return ow.passing?41:0;
 }
 if(ag.next)return ow.seated?22:2;
 const idle=(now+ow.shiftT)%12;
 if(idle<7)return ow.seated?21:1;
 o.phase=(idle-7)/5;
 if(ow.seated)return 39;
 return (Math.floor((now+ow.shiftT)/12)+ag.id)%2?9:19;
}

export function evalMarketHumanPose(ow,ag,tier,out,dt=.016,now=0){
 const o=out||createHumanPose(),isVendor=ow.kind==="vendor",isChild=ow.kind==="child";
 const stepDt=Math.max(0,Math.min(CORE_POLICY.humanTime.maxStep,dt||0));
 const sit=isVendor?+!!ow.seated:isChild&&(ow.state==="slide"||ow.state==="sit")?1:(ow.sit||0);
 const climbing=isChild&&ow.state==="climb";
 let stride=0;
 if(!isVendor){
  const moving=climbing||(isChild?!!ow._moving:ow.speed>.01);
  const prev=Number.isFinite(ow._strideBlend)?ow._strideBlend:0;
  // พ้นช่วงนอกจอแล้วใช้สถานะการเดินปัจจุบัน ไม่ลากก้าวเก่ากลับมา
  const stopped=now-(ow.lastPoseTime??now)>.3?0:prev*Math.exp(-10*stepDt);
  ow.lastPoseTime=now;
  ow._strideBlend=sit>=.5?0:moving?1:stopped<.001?0:stopped;
  stride=Math.sin(ow.gait||0)*HUMAN_STRIDE*ow._strideBlend;
 }
 o.shift=o.lean=o.phase=0;o.stride=stride;o.sit=sit;
 o.handR=climbing?.52+.4*Math.sin(ow.gait||0):ag.arm||0;
 o.handL=climbing?.52-.4*Math.sin(ow.gait||0):0;
 o.selling=false;o.gesture=0;
 if(isChild)return o;
 const id=o.gesture=gesture(ow,ag,now,o);
 if(!id)return o;
 const u=o.phase,k=tier===0?1:.42;
 const pulse=Math.sin(Math.PI*u),sweep=Math.sin(2*Math.PI*u);
 const slow=Math.sin(now*1.37+ag.phase*6.28);
 o.handR=o.handL=0;
 o.selling=isVendor&&!!ag.client;
 switch(id){
 case 1:case 21:o.shift=.029*slow;break;
 case 2:case 22:o.shift=ow.lookTurn||0;o.lean=id===22?-.115:0;break;
 case 3:case 23:o.handR=1.42*pulse;o.shift=.105*sweep;break;
 case 4:case 24:o.handL=.79*pulse;o.shift=-.18*pulse;break;
 case 5:case 25:o.handR=.69*pulse;o.lean=(id===25?.28:.14)*pulse;o.shift=.12*pulse;break;
 case 6:case 26:o.lean=(id===26?.41:.27)*pulse;o.handR=.68*u;o.handL=.19*pulse;break;
 case 7:case 27:o.handR=.68+.54*u;o.handL=.38*pulse;break;
 case 8:case 28:o.handR=1.22*(1-u*u);o.lean=(id===28?.31:.19)*pulse;break;
 case 9:o.shift=.115*sweep;o.handR=.68*pulse;o.handL=.52*pulse*pulse;o.lean=.14*pulse;break;
 case 19:o.lean=.21*pulse;o.handR=(.56+.13*sweep)*pulse;o.shift=.19*Math.sin(4*Math.PI*u)*pulse;break;
 case 39:o.shift=.16*sweep*pulse;o.lean=-.07*pulse;break;
 case 40:o.handL=(.36+.18*sweep)*pulse;o.shift=.07*sweep;break;
 case 41:case 42:o.shift=ow.lookTurn||0;break;
 case 43:case 44:case 47:case 60:break; // การหยุด การหันและก้าวตามเส้นทางจริงอยู่ในระบบเดิน
 case 46:o.shift=.047*slow;break;
 case 51:case 52:{
  const f=visitFraction(ag.slot,now);
  const bend=Math.sin(Math.PI*Math.max(0,Math.min(1,(f-beatEnds[2])/(beatEnds[4]-beatEnds[2]))));
  o.lean=(id===52?.25:.18)*bend;
  if(id===52)o.sit=.88*bend;
  break;
 }
 case 59:o.handR=1.45*pulse;o.shift=-.12*sweep;break;
 }
 o.handR*=k;o.handL*=k;o.shift*=k;o.lean*=k;
 return o;
}

/* ชุดค่าการยุบและคืนตัวของบ้านลม ใช้ร่วมกันทั้งผิว GPU และระดับเท้าเด็ก */
export const BALL_PIT_MOTION=Object.freeze({
 falloff:14,softLimit:.07,maxLimit:.10,extra:.015,damping:.45,
 wallFlex:.032,rebound:8.6,travel:3.8,rest:.68
});
export function bpDeformCap(count){
 const m=BALL_PIT_MOTION;
 return count>0?Math.min(m.maxLimit,m.softLimit+m.extra*Math.max(0,count-3)):0;
}
export function applyBallPitMotion(sh,uniforms){
 Object.assign(sh.uniforms,uniforms);
 const m=BALL_PIT_MOTION;
 const header="uniform float uTime;uniform float uFloorBase;uniform float uFloorThick;uniform float uCap;uniform float uWallFlex;uniform vec4 uKids[8];uniform vec2 uHouseCenter;uniform float uRebound;\n";
 const body=`#include <begin_vertex>
 float relY=position.y-uFloorBase;
 float anchorMask=smoothstep(0.008,0.025,relY);
 float floorMask=anchorMask*(1.0-smoothstep(uFloorThick*1.05,uFloorThick*1.65,relY));
 float wallMask=smoothstep(uFloorThick*1.1,uFloorThick*2.6,relY);
 float impSum=0.0;
 for(int i=0;i<8;i++){
  if(uKids[i].w>0.5){
   vec2 dd=position.xz-uKids[i].xy;
   impSum+=uKids[i].z*exp(-dot(dd,dd)*${m.falloff.toFixed(1)});
  }
 }
 float clampedImp=min(impSum,uCap);
 transformed.y-=clampedImp*uFloorThick*floorMask;
 // ใช้แรงกระทบจริง คลื่นมากสุดที่ส่วนพองด้านบน ฐานและจุดสัมผัสสไลเดอร์ยังยึดกับพื้น
 vec2 delta=position.xz-uHouseCenter;
 float crest=smoothstep(.56,.92,relY);
 float ripple=sin(uTime*${m.rebound}+dot(delta,vec2(${m.travel},-${m.travel})));
 float spring=uWallFlex*wallMask*(.65*clampedImp+.78*uRebound*crest)*ripple;
 transformed.y+=spring;
 transformed.xz-=delta*spring*.54;`;
 sh.vertexShader=header+sh.vertexShader.replace("#include <begin_vertex>",body);
}

export function evalCampPose(role,phase,isSit,arm,out){
 const o=out||createHumanPose();
 o.shift=0;o.stride=2===role?.42*Math.sin(5*phase):0;o.sit=+!!isSit;o.handR=arm||0;o.handL=0;o.selling=!1;
 return o;
}

export function evalBoatPassengerPose(stride,sit,busy,arm,out){
 const o=out||createHumanPose();
 o.shift=0;o.stride=stride||0;o.sit=sit||0;o.handR=busy?0:arm||0;o.handL=0;o.selling=!1;
 return o;
}

export function evalPilotPose(isPara,out){
 const o=out||createHumanPose();
 const c=isPara?.79:1.03;
 o.shift=0;o.stride=0;o.sit=1;o.handR=c;o.handL=c;o.selling=!1;
 return o;
}

export function humanSpeechBob(nowSec,phase){
 return .08*Math.sin(3.2*nowSec+6.283*(phase||0));
}

/* color.r > .99 && position.y > .4 เป็นแท็กสีจุดยอดสีขาว (0xffffff) ประจำผ้าใบร่มจาก core/ระบบเครื่องแต่งกาย.js ไม่ใช่สีวัสดุจริง (สีจริงใช้ instanceColor) */
export function humanUmbrellaFoldShader(sh,basePatch){
 basePatch&&basePatch(sh);
 sh.vertexShader="attribute float aFold;\n"+sh.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 if(color.r>.99&&position.y>.4){
   float f=smoothstep(0.,1.,aFold);
   transformed.xz*=1.-.94*f;
   transformed.y-=.145*f*step(.10,length(position.xz));
 }`);
}

/* การหมุนแบบ analytic ตามนาฬิกาตลาดกลาง ไม่มี timer หรือรอบอัปเดตเพิ่ม */
export const HALL_TURBINE_MOTION=Object.freeze({angularSpeed:Math.PI*2/36});
