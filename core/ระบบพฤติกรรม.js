import{CORE_POLICY,lodTier,stepHumanTime}from"./เขตควบคุมพื้นที่.js";
import{holdBalloon,balloonHand}from"./ระบบลูกโป่ง.js";
import{getAppearance,stepPropOpacity}from"./ระบบเครื่องแต่งกาย.js";
import{talk as e,talkGroup as tg,turn as t,leave as a,isConversing as ic}from"./ระบบภาษา.js";
/*! ระบบพฤติกรรมผู้ฅนส่วนกลาง — อัตราตัดสินใจตาม CORE_POLICY, นิสัย 3 ระดับ (1/2/3), การหมุนตัวนุ่มนวล และงบฝูงชนส่วนกลาง */
export const rates=CORE_POLICY.rates.human;export const childActivityRates=CORE_POLICY.rates.childActivity;
export function agent(e,t,trait){const tr=trait===1||trait===2||trait===3?trait:(Math.abs(0|e)%3)+1;return{id:e,group:t,trait:tr,active:!1,gen:0,tier:0,phase:.61803398875*e%1,remaining:0,ticks:0,partner:null,conv:null,talkUntil:0,busy:!1,item:0,arm:0,aim:0,action:"idle",deadline:0,stall:0,retries:0,slot:null,client:null}}
/* คิวหน้าร้านใช้ queue / next / slot / client ของผู้ฅนเดิม
   next ของร้านชี้หัวแถว, next ของผู้รอชี้ฅนถัดไป แยกลำดับตามร้านและรุ่นของผู้ฅน */
function unlinkMarketWaiter(v){
 const s=v.queue;
 if(!s)return;
 let prev=s;
 while(prev.next&&prev.next!==v)prev=prev.next;
 if(prev.next===v)prev.next=v.next;
 v.next=v.queue=null;
 v.action="idle";
}
export function leaveMarketLine(v){
 if(v.role==="vendor"){
  while(v.next)unlinkMarketWaiter(v.next);
  if(v.client)leaveMarketLine(v.client);
  return;
 }
 unlinkMarketWaiter(v);
 const s=v.slot;
 if(s?.client===v){
  s.client=null;s.visitStart=s.visitDuration=0;s.action="idle";
  if(s.partner===v)a(s);
 }
 v.slot=null;v.action="idle";
}
function n(v){
 if(v.market){leaveMarketLine(v);return}
 if(v.queue?.next===v)v.queue.next=null;
 if(v.next?.queue===v)v.next.queue=null;
 v.queue=v.next=null;
}
export function lineUp(v,s,now,capacity=1){
 if(!v.active||!s?.active||v.group!==s.group||v===s||v.item||v.busy||s.busy||v.partner||v.conv||v.queue||v.slot)return false;
 if(!v.market||!s.market){
  if(s.next||!s.client)return false;
  v.queue=s;s.next=v;v.until=now+3;v.action="queue";return true;
 }
 if(v.role!=="visitor"||s.role!=="vendor")return false;
 let tail=s,count=s.client?1:0;
 while(tail.next){tail=tail.next;count++}
 if(count>=capacity)return false;
 tail.next=v;v.next=null;v.queue=s;v.queueGen=s.gen;v.action="queue";
 return true;
}
export function marketQueueIndex(v){
 const s=v.queue;
 if(!s||!s.active||s.gen!==v.queueGen)return -1;
 let i=s.client?1:0;
 for(let p=s.next;p;p=p.next,i++)if(p===v)return i;
 return -1;
}
/* เมื่อถึงจุดบริการจริงเท่านั้น ให้หัวคิวผูกกับผู้ขายและใช้เวลาร่วมกัน */
export function beginMarketVisit(v,now,duration){
 const s=v.queue;
 if(!v.market||!v.active||!s?.market||!s.active||v.queueGen!==s.gen||s.client||s.next!==v||
    v.busy||s.busy||v.partner||s.partner||!Number.isFinite(now+duration)||duration<=0)return false;
 if(!e(v,s,now,"market",duration))return false;
 unlinkMarketWaiter(v);
 v.slot=s;s.client=v;s.visitStart=now;s.visitDuration=duration;
 return true;
}
export function share(t,a,n){return!(1!==t.item||t.deadline<=n||!a||a.item||a.queue||t.busy||a.busy||(t.item=0,e(t,a,n,"food_sharing",1.2)?(a.item=1,a.deadline=n+3,t.deadline=0,t.aim=0,t.pauseUntil=n+5,0):(t.item=1,1)))}
export function cancel(e){n(e),a(e),e.slot?.client===e&&(e.slot.client=null),e.client?.slot===e&&(e.client.slot=null),e.slot=e.client=null,e.item=0,e.busy=!1,e.aim=0,e.deadline=0,e.action="idle"}
/* แผนชีวิตผูกกับ generation เดียว ไม่เริ่มเวลาใหม่เมื่อเปลี่ยน LOD */
export const world={seconds:0,mode:null,epoch:0};
export function beginHumanFrame(dt,mode){
 world.seconds+=Math.max(0,Math.min(CORE_POLICY.humanTime.maxElapsed,dt||0));world.mode=world.worldMode=mode;world.epoch++;
}
const steps={visitor:["enter","browse","turn","return","exit"],vendor:["stay","offer","serve","rest"],child:["enter","play","climb","sit","slide","exit"],camp:["arrive","sit","talk","leave"],pilot:["launch","fly","land"],boat:["wait","board","sit","disembark","leave"]};
function life(e){
 const role=e.role in steps?e.role:e.owner?"camp":e.group?.g?.userData?.pilot?"pilot":"boat";
 return {born:world.seconds,gen:e.gen,trait:e.trait,role,steps:steps[role],route:role==="boat"||role==="pilot"?e.group:null,cursor:0};
}
export function activate(e,t,trait,prepared){
 if(e.active===t)return;
 cancel(e);e.onRelease?.(e);e.onRelease=null;e.heading=undefined;e.gen++;
 e.marketSample=0;e.remaining=e.phase;e.tier=e.item=e.arm=e.stall=e.retries=e.ticks=e.pauseUntil=e.sit=0;
 if(trait===1||trait===2||trait===3)e.trait=trait;
 e.plan=t?Object.assign(life(e),prepared):null;e.planBuildCount=t?1:0;e.enteredSimTime=world.seconds;
 e.speechUntil=0;e._spkKey=undefined;e._spkIdx=0;
 e.look=t?getAppearance(e,e.plan.role==="pilot"):null;
 if(t){if(e.plan.role==="child")e.look.prop=-1;holdBalloon(e,e.look)}
 e.active=t
}
export function trade(t,a,n){if(t.market||a?.market)return false;return!(t.item||t.slot||t.queue||t.conv||a?.conv||!a||a.client||a.next||!e(t,a,n,"trade",2)||(t.slot=a,a.client=t,t.deadline=n+1.2,0))}
export function events(e,t){
 if(e.market){
  // การแวะชมใช้คนละเงื่อนไขกับกิจกรรมท่าเรือ ไม่มีการส่งต่อสิ่งของให้ลูกค้า
  if(e.queue&&(!e.queue.active||e.queue.gen!==e.queueGen||e.busy))leaveMarketLine(e);
  const s=e.slot;
  if(s&&(!s.active||s.client!==e||e.peerGen!==s.gen||s.peerGen!==e.gen||
    s.busy||e.busy||t>=s.visitStart+s.visitDuration))leaveMarketLine(e);
  if((e.partner||e.conv)&&(!ic(e)||t>=e.talkUntil))a(e);
  return;
 }
 if(e.queue){const a=e.queue;!a.active||e.busy||t>=e.until?n(e):a.client||(n(e),trade(e,a,t))}if(e.slot){const n=e.slot;if(e.peerGen!==n.gen||!n.active||n.client!==e||n.partner!==e||n.busy||e.busy)return void cancel(e);e.action=t<e.deadline-.6?"select":"pay",n.action=t<e.deadline-.6?"offer":"receive",t>=e.deadline&&(n.client=null,e.slot=null,e.item=1,a(e),e.deadline=t+2.6,e.action="eat")}e.item&&e.deadline&&t>=e.deadline&&(e.item=0,e.deadline=0,e.action="idle",e.aim=0),(e.partner||e.conv)&&(!ic(e)||t>=e.talkUntil)&&a(e)}
/*! สะสมเศษรอบจากเวลาจำลอง ไม่ผูกกับจำนวนเฟรม และตรวจเหตุการณ์สำคัญทันทีแม้หลุดจอ */
export function think(e,a,n,i,l,inView=!0){
 if(!e.active)return;
 if(a>CORE_POLICY.humanTime.maxStep)return stepHumanTime(a,(dt,left)=>think(e,dt,n,i-left,l,inView));
 const _t=n===2?2:n===1?1:0;
 if(e.plan?.role==="camp")e.plan.cursor=e.partner||e.conv?2:1;
 if(e.plan?.role==="pilot")e.plan.cursor=e.group?.exit?2:1;
 if(e.plan?.role==="boat"){
 const phase=e.group?.phase;
 e.plan.seat=e.seat;e.plan.trip=e.trip;e.plan.task=e.role;
 e.plan.cursor=phase==="board"?1:phase==="unload"?3:phase==="ashore"?4:phase==="sail"||e.sit>.5?2:0;
 }
 if(e.look){
 stepPropOpacity(e.look,e,e.sit||0,e.marketSample||e.item,world.seconds*1000,world);
 if(e.balloon&&e.pos){
  const ps=e.ps||e.owner?.ps||.42,yaw=e.heading||0;
  balloonHand(e,e.pos.x-.124*ps*Math.cos(yaw),e.pos.y+.24*ps,e.pos.z+.124*ps*Math.sin(yaw),ps,e.look.opacity*(e.alpha??1))
 }
}
const _hz=inView?(rates[_t]||0):CORE_POLICY.rates.offscreen;if(events(e,i),e.tier=_t,e.inView=!!inView,_hz>0){e.remaining+=Math.max(0,a)*_hz;if(e.remaining>=1-1e-9){const c=Math.min(5,Math.floor(e.remaining+1e-9));e.remaining-=c;for(let o=c-1;o>=0;o--){e.ticks++;l&&l(e,i);const r=t(e,i);e.market&&(e.slot||e.client)?e.action=r>0?"talk":r<0?"listen":"idle":e.queue||e.slot||e.client||(e.action=e.busy?"work":r>0?"talk":r<0?"listen":e.item?2===e.item?"drink":"eat":"idle"),e.aim=_t>=2||e.busy?0:r>0?.65:r<0?.12:e.item?.98:0}}}else if(!inView){e.partner||e.conv||e.item||(e.aim=0)}inView&&_t<2&&(e.arm+=(e.aim-e.arm)*(1-Math.exp(-7*a)))
 // ยึดเวลาเดียวกับ think รวมช่วงชดเชยและช่วงนอกกล้อง
 if(e.action==="talk"&&e.partner&&i<e.talkUntil){
  if(e.speechUntil!==e.talkUntil||e.speechPeer!==e.partner.id){
   e.speechStart=i;e.speechUntil=e.talkUntil;e.speechPeer=e.partner.id;
  }
  e.speechNow=i;
 }else e.speechUntil=0;
}
export function level(e,t){return lodTier(e,t)}
/*! หมุนตัวเข้าหามุมเป้าหมายด้วยมุมสั้นที่สุด จำกัดอัตราเร็วเชิงมุมไม่เกิน 2π/3 rad/s (ไม่วาร์ป 180° และไม่สไลด์ข้าง) */
export function smoothTurn(e,targetHeading,dt,maxRate=2*Math.PI/3){const c=Number.isFinite(e.heading)?e.heading:targetHeading,s=Math.atan2(Math.sin(targetHeading-c),Math.cos(targetHeading-c)),u=Math.max(0,maxRate)*Math.max(0,dt||0);return e.heading=c+Math.max(-u,Math.min(u,s))}
/*! กลับตัวในที่แคบ หันตามช่วงพักของเส้นทางแทนการคูณมุมกับก้าวเท้า */
export function turnOnPath(e,t,a,n,i){a<.12&&(a+=1);const l=a<.59?(a-.35)/.24:1-(a-.84)/.24,o=Math.max(0,Math.min(1,l)),r=t-Math.PI*n*(1-o*o*(3-2*o));return smoothTurn(e,r,i,2*Math.PI/3)}
/*! ตัวช่วยสถานะผู้โดยสารเรือส่วนกลาง (อ่าน/ตรวจสอบเท่านั้น คงตัวเชื่อมไฟล์เรือเดิม 100%) */
export const boatPassengerState={WAIT:"wait",WALK:"walk",BOARD:"board",SIT:"sit",TALK:"talk",DISEMBARK:"disembark",canBoard:(ag,dockReady,seatFree)=>!!(ag?.active&&!ag.busy&&dockReady&&seatFree),onDisembark:(ag)=>{if(ag){a(ag);ag.sit=0}}};
/*! ตัวคุมงบฝูงชนส่วนกลางสำหรับตลาดและกิจกรรมเมืองในอนาคต: อัปเดตโหลดครั้งเดียวต่อรอบจำลอง ทยอยลดทีละขั้นพร้อม Cooldown 2 นาที และจำกัดอัตราเปลี่ยนผ่านไม่เกิน 5%/วิ */
const i=[1,.72,.48,.3],l={idx:0,scale:1,lag:0,cool:0,rec:0,last:0,load:0},o=new Map;
export function crowdScale(e=0,t=0,a){const n=Number.isFinite(a)?a:"undefined"!=typeof performance?performance.now():Date.now();if(l.last&&n-l.last<12)return l.scale;const o=l.last?n-l.last:0;if(l.last=n,l.load=t,o>2e3)return l.scale;const r=Math.min(.25,Math.max(0,e||0));return t>=1?(l.rec=0,l.lag+=r*(t>=2?1.6:1),l.lag>=4?(l.lag=0,l.idx<i.length-1&&(l.idx++,l.scale=i[l.idx]),l.cool=120):l.cool>0&&(l.cool=Math.max(l.cool,120))):(l.lag=Math.max(0,l.lag-.5*r),l.cool>0?l.cool=Math.max(0,l.cool-r):l.idx>0&&(l.rec+=r,l.rec>=30&&(l.rec=0,l.idx--,l.scale=i[l.idx]))),l.scale}
/* สัญญางบฝูงชนส่วนกลางแบบลงทะเบียนซ้ำได้ (Idempotent) ไม่สร้างอ็อบเจกต์ใหม่ทุกเฟรม และไม่บังคับตัดผู้ฅนที่กำลังทำกิจกรรม */
export const crowdBudget={register(e,t={}){let a=o.get(e);return a?(null!=t.base&&(a.base=Math.max(0,0|t.base)),null!=t.min&&(a.min=Math.max(0,0|t.min))):(a={id:e,base:Math.max(0,0|t.base),min:Math.max(0,0|t.min),credit:0,lastMs:0,state:{scale:1,eligible:0,protected:0,optional:0,target:0,budget:0,cooldown:0,level:0}},o.set(e,a)),a.state},unregister:e=>o.delete(e),update(e,t=0,a=0,n=0,i=0,r=0,c){const s=Number.isFinite(c)?c:"undefined"!=typeof performance?performance.now():Date.now(),u=crowdScale(t,a,s);let d=o.get(e);d||(this.register(e,{base:n,min:r}),d=o.get(e));const m=d.lastMs?s-d.lastMs:0;d.lastMs=s;const h=m>2e3?0:Math.min(.25,Math.max(0,t||0)),x=Math.max(0,0|n),M=Math.max(0,0|i),p=Math.max(0,x-M),g=Math.max(0,0|r),f=Math.min(x,Math.max(g,M+Math.floor(p*u))),b=.05*Math.max(1,x),v=Math.max(1,Math.ceil(b));d.credit=Math.min(v,d.credit+b*h);const y=d.state;return y.scale=u,y.eligible=x,y.protected=M,y.optional=p,y.target=f,y.budget=Math.floor(d.credit),y.cooldown=l.cool,y.level=l.load,y},consume(e,t=1){const a=o.get(e);if(!a||t<=0)return 0;const n=Math.min(Math.floor(a.credit),t);return a.credit=Math.max(0,a.credit-n),a.state.budget=Math.floor(a.credit),n},state:()=>({scale:l.scale,idx:l.idx,cooldown:l.cool,load:l.load,consumers:o.size}),reset(){l.idx=0,l.scale=1,l.lag=0,l.cool=0,l.rec=0,l.last=0,l.load=0,o.clear()}};
export{tg as talkGroup};
