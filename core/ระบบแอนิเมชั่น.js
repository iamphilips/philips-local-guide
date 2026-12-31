/* ระบบแอนิเมชันผู้ฅนส่วนกลาง — เฉพาะท่าทางผู้ฅนเท่านั้น (ใช้ผลลัพธ์แบบ Pool ประจำตัวผู้ฅน ไม่สร้าง Object ใหม่ทุกเฟรม) */
export function createHumanPose(){
 return{shift:0,stride:0,sit:0,handR:0,handL:0,selling:!1};
}

export function evalMarketHumanPose(ow,ag,tier,out,dt=.016){
 const o=out||createHumanPose();
 const stepDt=Math.max(0,Math.min(.25,dt||0));
 const blendK=1-Math.exp(-7*stepDt);
 const isVendor=ow.kind==="vendor",isChild=ow.kind==="child";
 /* เกลี่ยท่าแม่ค้าระหว่าง Tier 0 และ Tier 1 อย่างนุ่มนวล โดยรักษา phase (shiftT) เดิมไว้ */
 const sellTarget=isVendor&&tier===0?1:0;
 if(isVendor){
  const cur=Number.isFinite(ow._sellBlend)?ow._sellBlend:sellTarget;
  ow._sellBlend=cur+(sellTarget-cur)*blendK;
  if(Math.abs(ow._sellBlend-sellTarget)<1e-4)ow._sellBlend=sellTarget;
 }else ow._sellBlend=0;
 const sb=ow._sellBlend;
 const selling=isVendor&&sb>.001;
 let reach=0,offer=0,shift=0;
 if(selling){
  const t=ow.shiftT*(.82+.11*ag.trait),beat=Math.max(0,Math.sin(t*1.47));
  const effort=ag.client?.85:ag.partner?.62:.42;
  reach=effort*beat*beat*sb;
  offer=effort*.78*Math.max(0,Math.sin(t*1.47-1.54))*sb;
  shift=Math.sin(t*1.04)*(.045+.11*beat)*sb;
 }
 /* แยกสถานะเด็กหยุดเดิน / นั่งสไลเดอร์ / ปีนบันได ออกจากความเร็วเพียงอย่างเดียว และไม่รีเซ็ต gait ตอนเปลี่ยน LOD */
 const sit=isVendor?(ow.seated?1:0):(isChild&&(ow.state==="slide"||ow.state==="sit")?1:(ow.sit||0));
 const climbing=isChild&&ow.state==="climb";
 let stride=0;
 if(isVendor){
  stride=shift*(ow.seated?.38:.92);
 }else if(sit>=.5){
  ow._strideBlend=0;
  stride=0;
 }else{
  const moving=climbing||(isChild?!!ow._moving:(ow.speed>.01));
  const curS=Number.isFinite(ow._strideBlend)?ow._strideBlend:(moving?1:0);
  const nextS=moving?1:curS*Math.exp(-10*stepDt);
  ow._strideBlend=nextS<1e-3?0:nextS;
  stride=ow._strideBlend>0?Math.sin(ow.gait||0)*.85*ow._strideBlend:0;
 }
 const handR=climbing?.52+.4*Math.sin(ow.gait||0):Math.max(ag.arm||0,reach);
 const handL=climbing?.52-.4*Math.sin(ow.gait||0):selling?(.075*sb+offer):0;
 o.shift=shift;o.stride=stride;o.sit=sit;o.handR=handR;o.handL=handL;o.selling=selling;
 return o;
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
