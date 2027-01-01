/*! ระบบเครื่องแต่งกาย หมวก และสิ่งของติดตัวผู้ฅนส่วนกลาง — กำหนดครั้งเดียวต่อรอบการเกิด สุ่ม 50/50 หุบร่มกลางคืน และสลับของมือเดียวด้วย Opacity Fade แท้ 0.4 วิ */
export const SOLID_SHIRTS=[16777215,2697513,10857393,15259576,8663875,14961740,15567158,16043842,11783747,4688728,2325624,5425119,3438796,3161717,9726150,14912168];
export const GRADIENT_SHIRTS=[[1332900,5626351],[15498040,16178264],[5319821,15109579],[1139534,10802259],[10167867,15698288],[2306116,11123657],[16117473,12295280],[1670285,8444349]];
export const PANTS_COLORS=[1583942,3429755,7903672,2434341,7830915,12034427,6778690,14735817];
export const PROP_CATALOG=["balloon","flower_bouquet","shopping_bag","fruit_vegetable_basket","umbrella","drink_cup","food_box","ice_cream_cone","popcorn_bag","camera"];
export const PROP_PALETTE=[15684432,16750592,16635957,6732650,4367861,11225020,15499436];
export const FADE_DURATION=.4;
const t=new Set(["balloon","umbrella","shopping_bag"]),o=new WeakMap;
/* สุ่มแบบกำหนดผลคงที่จากรหัสผู้ฅนและรอบการเกิด ไม่สุ่มใหม่ระหว่างเฟรมหรือตอนเปลี่ยน LOD */
function e(t){let o=2654435769^t;return o=Math.imul(o^o>>>16,2246822507),o=Math.imul(o^o>>>13,3266489909),((o^o>>>16)>>>0)/4294967296}
/* กำหนดสีเสื้อ กางเกง หมวก และสิ่งของติดตัว 1 ชิ้น (50/50 เฉพาะผู้ฅนที่มีสิทธิ์ และงดของถือสำหรับนักบินทางอากาศ) */
export function getAppearance(n,r=!1){if(!n)return null;let a=o.get(n);const s=1315423911*(0|n.id)+2654435761*(1+(0|n.gen));if(a&&a.gen===n.gen&&a.aerial===r)return a;const i=e(s+1),c=e(s+2),l=e(s+3),p=e(s+4),u=e(s+5),b=e(s+6),f=i>=.75;let x,_;if(f){const t=GRADIENT_SHIRTS[Math.floor(c*GRADIENT_SHIRTS.length)%GRADIENT_SHIRTS.length];x=t[0],_=t[1]}else x=SOLID_SHIRTS[Math.floor(c*SOLID_SHIRTS.length)%SOLID_SHIRTS.length],_=x;const g=PANTS_COLORS[Math.floor(l*PANTS_COLORS.length)%PANTS_COLORS.length],h=p<.7?0:p<.9?1:2;let P=-1,A=16777215;if(!r&&u>=.5){P=Math.floor(b*PROP_CATALOG.length)%PROP_CATALOG.length;const o=PROP_CATALOG[P];A=t.has(o)?PROP_PALETTE[Math.floor(e(s+7)*PROP_PALETTE.length)%PROP_PALETTE.length]:16777215}return a={gen:n.gen,aerial:r,isGrad:f,shirtA:x,shirtB:_,pants:g,hat:h,prop:P,propColor:A,fold:0,spent:false,opacity:P>=0?1:0,actAlpha:0,actItem:0,lastMs:0},o.set(n,a),a}
/* ตรวจความเข้ากันได้ของสิ่งของติดตัว: กลางคืนซ่อนร่มเดินถนนส่วนตัวโดยคงสิทธิ์การเป็นเจ้าของเดิม (ไม่กระทบร่มแม่ค้าแบบตั้งพื้น) */
export function isPropCompatible(t,o,e,ctx=null){if(!t)return!1;const pName=ctx?.propName||(ctx?.prop>=0?PROP_CATALOG[ctx.prop]:"");if("umbrella"===pName&&"night"===ctx?.worldMode)return!1;if(e>0||t.item>0||t.slot||t.client||t.queue||t.busy||o>.5)return!1;const n=t.action;return"eat"!==n&&"drink"!==n&&"pay"!==n&&"select"!==n&&"offer"!==n&&"receive"!==n&&"work"!==n&&"queue"!==n}
/* อัปเดตค่า Opacity แบบต่อเนื่อง (0.4 วิ) ให้ถือของได้ทีละ 1 ชิ้นเท่านั้น: เฟดของเก่าจน 0 ก่อนแสดงของใหม่ และกลับทิศได้นุ่มนวลไม่กระพริบ */
export function stepPropOpacity(t,ag,sit,item,now,ctx){
 const umbrella=PROP_CATALOG[t.prop]==="umbrella",night=ctx?.worldMode==="night";
 const wants=!t.spent&&t.prop>=0&&!(umbrella&&night)&&isPropCompatible(ag,sit,item);
 if(!t.started){
  t.started=true;t.lastMs=now;t.fold=umbrella&&night?1:0;
  t.opacity=wants?1:0;t.actItem=item;t.actAlpha=item?1:0;return t.opacity;
 }
 let budget=Math.max(0,now-t.lastMs)/(1000*FADE_DURATION);t.lastMs=now;
 // เคลื่อนทีละขั้น แม้เฟรมห่างกัน ใช้ส่วนเวลาที่เหลือกับขั้นถัดไป
 if(t.actItem!==item){
  const d=Math.min(t.actAlpha,budget);t.actAlpha-=d;budget-=d;
  if(t.actAlpha>0)return 0;
  t.actItem=item;
 }
 if(!wants){
  if(umbrella&&night&&t.opacity>0){
   const d=Math.min(1-t.fold,budget);t.fold+=d;budget-=d;
  }
  const d=Math.min(t.opacity,budget);t.opacity-=d;budget-=d;
  if(umbrella&&night&&t.opacity===0)t.fold=1;
  if(item&&t.opacity===0)t.actAlpha=Math.min(1,t.actAlpha+budget);
 }else if(t.actAlpha===0){
  const d=Math.min(1-t.opacity,budget);t.opacity+=d;budget-=d;
  if(umbrella)t.fold=Math.max(0,t.fold-budget);
 }
 return t.opacity;
}
/* ตัวช่วยสร้างรูปทรง Low-Poly สีต่อจุดยอดแบบไม่ใช้เท็กซ์เจอร์ ให้อยู่ในงบสามเหลี่ยมที่กำหนด */
function n(t){const o=[],e=[],n=new t.Color;function r(t,r,a,s,i){n.setHex(t);for(const t of[r,a,s,r,s,i])o.push(...t),e.push(n.r,n.g,n.b)}return{face:r,box:function(t,o,e,n,a,s,i){const c=[];for(let t=0;t<8;t++)c.push([o+(1&t?.5:-.5)*a,e+(2&t?.5:-.5)*s,n+(4&t?.5:-.5)*i]);for(const[o,e,n,a]of[[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])r(t,c[o],c[e],c[n],c[a])},geo:function(){const n=new t.BufferGeometry;return n.setAttribute("position",new t.Float32BufferAttribute(o,3)),n.setAttribute("color",new t.Float32BufferAttribute(e,3)),n.computeVertexNormals(),n}}}
/* สร้าง Geometry หมวก Low-Poly ส่วนกลาง (แก๊ป และ บักเก็ต — ห้ามสร้างหมวกกันน็อก) */
const r=new WeakMap;export function getHatGeometries(t){let o=r.get(t);if(o)return o;const e=n(t);e.box(16777215,0,.665,.01,.165,.06,.165),e.box(16777215,0,.64,.11,.15,.018,.075);const a=n(t);return a.box(16777215,0,.665,.01,.16,.065,.16),a.box(16777215,0,.636,.01,.23,.016,.23),o=[null,e.geo(),a.geo()],r.set(t,o),o}
/* สร้าง Geometry สิ่งของติดตัว 10 รายการส่วนกลาง (งบสามเหลี่ยมต่ำ รูปทรงอ่านชัดในระยะแผนที่) */
function canopy(g){
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,b=a+Math.PI/4,tip=[0,.525,0];
  const p=[.19*Math.sin(a),.426,.19*Math.cos(a)],q=[.19*Math.sin(b),.426,.19*Math.cos(b)];
  g.face(0xffffff,tip,p,q,tip);g.face(0xffffff,tip,q,p,tip);
 }
}
const a=new WeakMap;export function getPropGeometries(t){let o=a.get(t);if(o)return o;const e=PROP_CATALOG.map(o=>{const e=n(t);if(o==="balloon")return null;return "flower_bouquet"===o?(e.box(14205861,0,.04,0,.07,.12,.07),e.box(5025616,0,.11,0,.095,.05,.095),e.box(15753874,-.03,.15,.01,.05,.05,.05),e.box(16766287,.03,.16,-.01,.05,.05,.05)):"shopping_bag"===o?(e.box(16777215,0,-.06,0,.14,.16,.07),e.box(14737632,0,.04,0,.09,.04,.02)):"fruit_vegetable_basket"===o?(e.box(12093254,0,-.05,0,.16,.11,.12),e.box(15022389,-.03,.02,.01,.055,.05,.055),e.box(6732650,.03,.02,-.01,.06,.05,.055),e.box(16754470,0,.03,.02,.05,.045,.05)):"umbrella"===o?(e.box(6111287,0,.25,0,.018,.55,.018),canopy(e)):"drink_cup"===o?(e.box(8703179,0,.03,0,.075,.12,.075),e.box(16740419,.015,.13,0,.012,.07,.012)):"food_box"===o?e.box(15378792,0,.02,0,.12,.07,.1):"ice_cream_cone"===o?(e.box(13933396,0,0,0,.055,.11,.055),e.box(16301008,0,.08,0,.085,.075,.085)):"popcorn_bag"===o?(e.box(15022389,0,.02,0,.09,.12,.065),e.box(16774557,0,.1,0,.095,.055,.07)):"camera"===o&&(e.box(2829616,0,0,0,.11,.075,.055),e.box(9479342,0,0,.035,.048,.048,.03),e.box(4545124,.035,.045,0,.03,.018,.03)),e.geo()});return a.set(t,e),e}
/* ตำแหน่งยึดสิ่งของแต่ละชนิด (กล้องคล้องคอไม่ชนท่าทาง ส่วนของถือยึดมือซ้าย/ขวาอย่างเป็นระเบียบ) */
// จุดปลายแขนซ้ายในพิกัดเดียวกับ vertex shader มือจับของจะไม่แกว่งตามก้าว
export const HAND_GRIP=Object.freeze({x:-.124,y:.23,z:.025,seat:.092,up:.187,forward:.209,hold:.54,low:.23});
export function gripLift(prop){
 const key=PROP_CATALOG[prop];
 if(!key||key==="camera")return 0;
 return key==="shopping_bag"||key==="fruit_vegetable_basket"?HAND_GRIP.low:HAND_GRIP.hold;
}
export function getPropOffset(prop,sit,lift=gripLift(prop),out=[]){
 const g=HAND_GRIP;
 if(PROP_CATALOG[prop]==="camera"){out[0]=0;out[1]=.41-g.seat*sit;out[2]=.105}
 else{out[0]=g.x;out[1]=g.y+g.up*lift-g.seat*sit;out[2]=g.z+g.forward*lift}
 return out;
}
