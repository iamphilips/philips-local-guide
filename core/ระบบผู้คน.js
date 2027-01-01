import{humanSpeechBob,humanUmbrellaFoldShader}from"./ระบบแอนิเมชั่น.js";
import{world}from"./ระบบพฤติกรรม.js";
import{balloonHand,balloonAtPose}from"./ระบบลูกโป่ง.js";
export{talk,talkGroup,leave,turn,isConversing,SYMBOLS,symbols,note}from"./ระบบภาษา.js";
import{SYMBOLS as speechText,isConversing as ic}from"./ระบบภาษา.js";
export{rates,agent,lineUp,beginMarketVisit,marketQueueIndex,leaveMarketLine,share,cancel,activate,trade,events,think,level,turnOnPath,smoothTurn,boatPassengerState,crowdScale,crowdBudget}from"./ระบบพฤติกรรม.js";
import{level as t}from"./ระบบพฤติกรรม.js";
import{getAppearance as r,stepPropOpacity as n,getHatGeometries as o,getPropGeometries as a,getPropOffset as s,gripLift,PROP_CATALOG as i}from"./ระบบเครื่องแต่งกาย.js";
/*! ชิ้นส่วนสีต่อจุดยอด รวมเป็นเมชเดียวต่อชุด */
export function parts(e){const t=[],r=[],n=new e.Color;function o(e,o,a,s,i){n.setHex(e);for(const e of[o,a,s,o,s,i])t.push(...e),r.push(n.r,n.g,n.b)}return{face:o,box:function(e,t,r,n,a,s,i,l=0){const c=Math.sin(l),u=Math.cos(l),p=[];for(let e=0;e<8;e++){const o=(1&e?.5:-.5)*a,l=(2&e?.5:-.5)*s;p.push([t+o*u-l*c,r+o*c+l*u,n+(4&e?.5:-.5)*i])}for(const[t,r,n,a]of[[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])o(e,p[t],p[r],p[n],p[a])},geometry:function(){const n=new e.BufferGeometry;return n.setAttribute("position",new e.Float32BufferAttribute(t,3)),n.setAttribute("color",new e.Float32BufferAttribute(r,3)),n.computeVertexNormals(),n}}}
/*! แม่แบบผู้ฅน: ตำแหน่ง สี ท่านั่งและก้าวเดิม แยกสีเสื้อ ไล่เฉด และกางเกงอิสระผ่าน Shader โดยไม่ใช้เท็กซ์เจอร์ */
const l=new WeakMap,c={cam:null,px:NaN,py:NaN,pz:NaN,qx:NaN,qy:NaN,qz:NaN,qw:NaN,sx:NaN,sy:NaN,sz:NaN,mw:new Float64Array(16),proj:new Float64Array(16),frustum:null,mat:null};
/* เชดเดอร์ผู้ฅน: รองรับเสื้อสีล้วน เสื้อไล่เฉดไร้เท็กซ์เจอร์ และสีกางเกงอิสระ โดยคงสีผิว สีผม และสัดส่วนร่างกายเดิม */
function u(e){e.vertexShader="attribute vec3 aPose;attribute vec3 aHands;attribute vec4 aCloth;attribute vec3 aShirt2;varying float riderAlpha;\n"+e.vertexShader.replace("#include <color_vertex>","#include <color_vertex>\n if(position.y<.23&&color.b>color.r+.08){vColor.rgb=aCloth.rgb;}\n else if(color.r>=.99){float gy=clamp((position.y-.21)/.27,0.,1.);vColor.rgb=mix(vColor.rgb,aShirt2,gy*aCloth.w);}\n else{vColor.rgb=color.rgb;}\n riderAlpha=aPose.z;").replace("#include <begin_vertex>","#include <begin_vertex>\n float stride=sign(position.x)*aPose.x;\n if(position.y<.23&&abs(position.x)<.095&&position.z<.06){\n   transformed.z+=max(.0,.22-position.y)*(.54*stride+.72*aPose.y);\n   transformed.y+=aHands.z*max(0.,1.-position.y/.22)+.045*max(.0,stride)-position.y*.42*aPose.y;\n }else{\n   transformed.y-=.092*aPose.y;\n   if(abs(position.x)>.095||abs(abs(position.x)-.0915)<.0001){\n     bool grip=position.x<0.&&aHands.y<0.;\n     if(!grip)transformed.z-=stride*(.45-position.y)*.46;\n     float lift=max(.0,.45-position.y)*(position.x>0.?aHands.x:abs(aHands.y));\n     transformed.zy+=vec2(.95,.85)*lift;\n   }\n }"),e.fragmentShader="varying float riderAlpha;\n"+e.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=riderAlpha;\n#include <opaque_fragment>")}
/* เชดเดอร์สิ่งของติดตัว หมวก และของกิจกรรมในมือ: รองรับ Opacity Fade แท้ต่ออินสแตนซ์ ไม่ใช้การย่อขยาย */
function p(e){e.vertexShader="attribute float aPropAlpha;varying float propAlpha;\n"+e.vertexShader.replace("#include <color_vertex>","#include <color_vertex>\n if(color.r<.99)vColor.rgb=color.rgb;\n propAlpha=aPropAlpha;"),e.fragmentShader="varying float propAlpha;\n"+e.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=propAlpha;\n#include <opaque_fragment>")}
/*! พูลคงที่ต่อกิจกรรม ใช้รูปทรงและวัสดุร่วมกัน อัปโหลด GPU เฉพาะช่วงอินสแตนซ์ที่ใช้งานจริง */
// กรอบคำพูดทั้งสองทรงใช้ขนาดและจังหวะเดียวกัน วัดข้อความเมื่อสร้างเท็กซ์เจอร์ครั้งแรกเท่านั้น
const speech=Object.freeze({limit:10,life:1.25,enter:.16,exit:.26,height:.41,base:1.26,boat:1.82,rise:.68,font:"700 42px DejaVu Sans, Noto Sans Symbols2, Noto Sans Egyptian Hieroglyphs, Segoe UI Symbol, sans-serif"});
const speechMaps=new WeakMap();
function speechMap(T,index,hex){
 let cache=speechMaps.get(T);
 if(!cache)speechMaps.set(T,cache=[]);
 const key=index*2+hex;
 if(cache[key])return cache[key];
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d"),text=speechText[index];
 ctx.font=speech.font;ctx.textAlign="center";ctx.textBaseline="middle";
 const metrics=ctx.measureText(text),pad=hex?34:22;
 const half=Math.max(40,Math.ceil(Math.max(metrics.width/2,metrics.actualBoundingBoxLeft||0,metrics.actualBoundingBoxRight||0))+pad);
 canvas.width=half*2;canvas.height=94;
 const w=canvas.width;
 ctx.beginPath();ctx.moveTo(half-10,76);ctx.lineTo(half,90);ctx.lineTo(half+10,76);
 if(hex){
  ctx.lineTo(w-22,76);ctx.lineTo(w-4,40);ctx.lineTo(w-22,4);
  ctx.lineTo(22,4);ctx.lineTo(4,40);ctx.lineTo(22,76);
 }else{
  ctx.arcTo(w-4,76,w-4,4,23);ctx.arcTo(w-4,4,4,4,23);
  ctx.arcTo(4,4,4,76,23);ctx.arcTo(4,76,half,76,23);
 }
 ctx.closePath();ctx.fillStyle="#fff";ctx.fill();ctx.lineJoin="round";ctx.lineWidth=5;ctx.strokeStyle="#000";ctx.stroke();
 ctx.font=speech.font;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#000";
 ctx.globalCompositeOperation="destination-out";
 ctx.fillText(text,half,40+((metrics.actualBoundingBoxAscent||0)-(metrics.actualBoundingBoxDescent||0))/2);
 ctx.globalCompositeOperation="destination-over";ctx.fill();ctx.globalCompositeOperation="source-over";
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return cache[key]=map;
}
export function humans(f,m,d,y,g=0,x=0){const h="string"==typeof d&&(d.includes("นักบิน")||d.includes("ร่อน")||d.includes("บิน")),b=new f.MeshLambertMaterial({vertexColors:!0,flatShading:!0,transparent:!0,depthWrite:!0,emissive:g,emissiveIntensity:0});b.onBeforeCompile=u;const w=function(e){let t=l.get(e);if(t)return t;const{box:r,geometry:n}=parts(e);r(16777215,0,.345,0,.19,.27,.19),r(14393975,0,.555,.015,.14,.15,.14),r(3746599,0,.625,.015,.16,.08,.16);for(const e of[-1,1])r(2506323,.055*e,.11,0,.075,.22,.085),r(16777215,.124*e,.34,.025,.065,.22,.07);const o=parts(e);return o.box(2506323,0,.11,0,.165,.22,.08),o.box(16777215,0,.345,0,.226,.27,.19),o.box(14393975,0,.56,0,.155,.163,.15),t=[n(),o.geometry()],l.set(e,t),t}(f).map((e,t)=>{const r=new f.BufferGeometry;for(const t in e.attributes)r.setAttribute(t,e.attributes[t]);for(const[e,t]of[["aPose",3],["aHands",3],["aCloth",4],["aShirt2",3]])r.setAttribute(e,new f.InstancedBufferAttribute(new Float32Array(y*t),t).setUsage(f.DynamicDrawUsage));const n=new f.InstancedMesh(r,b,y);return n.name=d+(t?"ระยะไกล":""),n.renderOrder=x,n.count=0,n.visible=!1,n.frustumCulled=!1,n.instanceMatrix.setUsage(f.DynamicDrawUsage),n.setColorAt(0,new f.Color),n.instanceColor.setUsage(f.DynamicDrawUsage),m.add(n),n}),v=new f.Sphere,A=new f.Color,C=new f.Color,M=new f.Color;let S=null,N=null,P=null,U=null,z=null,H=null,q=0,D=0,ctxEnv={worldMode:"golden",isRaining:!1};const _=!h&&"รอบกองไฟ"!==d,k=[],W=[null,null,null],j=new Array(i.length).fill(null),F=new f.Matrix4,I=new f.Matrix4;function O(e){S=e,N=function(e,t){if(!t)return null;const r=t.position,n=t.quaternion,o=t.scale,a=t.matrixWorld.elements,s=t.projectionMatrix.elements;let i=!!t.matrixWorldNeedsUpdate;if(!i)for(let e=t.parent;e;e=e.parent)if(e.matrixWorldNeedsUpdate){i=!0;break}let l=!i&&t===c.cam&&r.x===c.px&&r.y===c.py&&r.z===c.pz&&n.x===c.qx&&n.y===c.qy&&n.z===c.qz&&n.w===c.qw&&o.x===c.sx&&o.y===c.sy&&o.z===c.sz;if(l)for(let e=0;e<16;e++)if(s[e]!==c.proj[e]||a[e]!==c.mw[e]){l=!1;break}if(!l||!c.frustum){t.updateMatrixWorld(),c.frustum||(c.frustum=new e.Frustum,c.mat=new e.Matrix4),c.frustum.setFromProjectionMatrix(c.mat.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse)),c.cam=t,c.px=r.x,c.py=r.y,c.pz=r.z,c.qx=n.x,c.qy=n.y,c.qz=n.z,c.qw=n.w,c.sx=o.x,c.sy=o.y,c.sz=o.z;for(let e=0;e<16;e++)c.mw[e]=t.matrixWorld.elements[e],c.proj[e]=s[e]}return c.frustum}(f,e)}function R(){U=null,D=0;for(const e of w)e.count=0;P&&(P.count=0);for(let e=1;e<W.length;e++)W[e]&&(W[e].count=0);for(let e=0;e<j.length;e++)j[e]&&(j[e].count=0)}
/* สร้าง InstancedMesh หมวกหรือสิ่งของติดตัวแบบ Lazy เมื่อมีอินสแตนซ์ใช้งานจริง พร้อมตั้ง DynamicDrawUsage ก่อนอัปโหลดครั้งแรก */
function G(e,t,r,n,o){let a=e[t];if(a)return a;const s=new f.BufferGeometry;for(const e in r.attributes)s.setAttribute(e,r.attributes[e]);return s.setAttribute("aPropAlpha",new f.InstancedBufferAttribute(new Float32Array(y),1).setUsage(f.DynamicDrawUsage)),a=new f.InstancedMesh(s,n,y),a.name=d+o,a.count=0,a.visible=!1,a.frustumCulled=!1,a.renderOrder=x,a.instanceMatrix.setUsage(f.DynamicDrawUsage),a.setColorAt(0,A.setHex(16777215)),a.instanceColor.setUsage(f.DynamicDrawUsage),m.add(a),e[t]=a}
/* อัปโหลดเฉพาะช่วงอินสแตนซ์ที่ใช้งานจริง [0, count * itemSize] ภายใต้ขอบเขต array.length และงดอัปโหลดเมื่อ count === 0 */
function folding(sh){humanUmbrellaFoldShader(sh,p)}
let canopyMat;const anchor=[];
const L=(e,t)=>{if(!e||t<=0)return;const r=Math.min(t*e.itemSize,e.array.length);r<=0||("function"==typeof e.clearUpdateRanges&&"function"==typeof e.addUpdateRange?(e.clearUpdateRanges(),e.addUpdateRange(0,r)):e.updateRange&&(e.updateRange.offset=0,e.updateRange.count=r),e.needsUpdate=!0)};
return{get fallbackSuppressions(){return q},setContext:function(c){if(c){if(c.worldMode)ctxEnv.worldMode=c.worldMode;if(null!=c.isRaining)ctxEnv.isRaining=!!c.isRaining}},viewOnly:O,reset:R,begin:function(e){O(e),R()},classify:function(e,r,n=.48){if(e.balloon&&Number.isFinite(r?.x)){
 const ps=e.ps||e.owner?.ps||.42;
 balloonAtPose(e,r,ps,e.look.opacity*(e.alpha??1));
}
if(!Number.isFinite(r.x+r.y+r.z))return U=e,e.inView=!1,2;const vis=!S||!N||N.intersectsSphere(v.set(r,n));const tr=S?t(e.tier,S.position.distanceToSquared(r)):0;return U=e,e.inView=vis,e.tier=tr,tr},put:function(t,i,l,c,u,b,v=0,S=0,N=0){const O=U;if(U=null,!Number.isFinite(i.elements[12]+i.elements[13]+i.elements[14])||(O&&!O.inView)||t>=2||b<=.001||!Number.isFinite(b+c+u+v+S))return;const R=w[0],L=R.count;if(L>=y)return;
/* ดึงชุดเครื่องแต่งกายคงที่ของผู้ฅนและอัปเดต Opacity Fade ของของส่วนตัว/ของกิจกรรมแบบมือเดียว (ไม่แสดงพร้อมกัน 2 ชิ้น) */
const X=O?r(O,h):null;const nowMs=world.mode?world.seconds*1000:performance.now();
let pAlpha=0,actAlpha=0,actItem=N;
if(X){A.setHex(X.shirtA),C.setHex(X.shirtB),M.setHex(X.pants);pAlpha=n(X,O,u,N,nowMs,world.mode?world:ctxEnv);actAlpha=X.actAlpha||0;actItem=N||X.actItem||0}else{(l?.isColor?A.copy(l):A.setHex(l)),C.copy(A),M.setHex(2506323);actAlpha=N>0?1:0}
const grip=X&&pAlpha>.001&&actAlpha<=.001?gripLift(X.prop):0;
if(O?.balloon){
 const a=i.elements,ps=Math.hypot(a[0],a[1],a[2]),[lx,ly,lz]=s(0,u,undefined,anchor);
 balloonHand(O,a[12]+lx*a[0]+ly*a[4]+lz*a[8],a[13]+lx*a[1]+ly*a[5]+lz*a[9],a[14]+lx*a[2]+ly*a[6]+lz*a[10],ps,pAlpha*b)
}
if(actItem&&actAlpha>.001&&0===t&&b>.05){if(!P){const gAct=new f.BoxGeometry(.085,.085,.085);const cArr=new Float32Array(gAct.attributes.position.count*3).fill(1);gAct.setAttribute("color",new f.Float32BufferAttribute(cArr,3));gAct.setAttribute("aPropAlpha",new f.InstancedBufferAttribute(new Float32Array(y),1).setUsage(f.DynamicDrawUsage));const mAct=new f.MeshLambertMaterial({vertexColors:!0,flatShading:!0,transparent:!0,depthWrite:!1,emissive:g,emissiveIntensity:0});mAct.onBeforeCompile=p;P=new f.InstancedMesh(gAct,mAct,y);P.name=d+"ของในมือ";P.count=0;P.frustumCulled=!1;P.renderOrder=x;m.add(P);P.instanceMatrix.setUsage(f.DynamicDrawUsage);P.setColorAt(0,A.setHex(15382104));P.instanceColor.setUsage(f.DynamicDrawUsage)}if(P.count<y){const e=P.count++;F.makeScale(1,2===actItem?1.55:.8,1),F.setPosition(.124,.23+.187*v-.092*u,.025+.209*v),P.setMatrixAt(e,I.multiplyMatrices(i,F)),P.setColorAt(e,A.setHex(2===actItem?8703451:15382104)),P.geometry.attributes.aPropAlpha.setX(e,actAlpha*b)}X&&A.setHex(X.shirtA)}
/* หมวก Low-Poly ส่วนกลาง (แก๊ป/บักเก็ต) และสิ่งของติดตัว 1 ชิ้นพร้อม Opacity Fade แท้ (ระยะใกล้-กลางเท่านั้น) */
if(X&&t<2&&b>.05){if(X.hat>0){H||(H=new f.MeshLambertMaterial({vertexColors:!0,flatShading:!0,transparent:!0,depthWrite:!0,emissive:g,emissiveIntensity:0}),H.onBeforeCompile=p);const e=G(W,X.hat,o(f)[X.hat],H,"หมวก"+X.hat);if(e.count<y){const t=e.count++;F.identity(),F.setPosition(0,-.092*u,0),e.setMatrixAt(t,I.multiplyMatrices(i,F)),e.setColorAt(t,C.setHex(X.shirtA)),e.geometry.attributes.aPropAlpha.setX(t,b)}X&&C.setHex(X.shirtB)}if(X.prop>0){const l=actAlpha>.001?0:pAlpha*b;if(actAlpha>.001&&pAlpha*b>.001)q++;if(l>.001){z||(z=new f.MeshLambertMaterial({vertexColors:!0,flatShading:!0,transparent:!0,depthWrite:!1,emissive:g,emissiveIntensity:0}),z.onBeforeCompile=p);const umbrella=X.prop===4;
if(umbrella&&!canopyMat){canopyMat=z.clone();canopyMat.onBeforeCompile=folding}
const e=G(j,X.prop,a(f)[X.prop],umbrella?canopyMat:z,"ของ"+X.prop);
if(umbrella){
 if(!e.geometry.attributes.aFold)e.geometry.setAttribute("aFold",new f.InstancedBufferAttribute(new Float32Array(y),1).setUsage(f.DynamicDrawUsage));
 e.geometry.attributes.aFold.setX(e.count,X.fold);
}if(e.count<y){const t=e.count++,r=s(X.prop,u,grip,anchor);F.identity(),F.setPosition(r[0],r[1],r[2]),e.setMatrixAt(t,I.multiplyMatrices(i,F)),e.setColorAt(t,C.setHex(X.propColor)),e.geometry.attributes.aPropAlpha.setX(t,l)}X&&C.setHex(X.shirtB)}}}
/* ฟองภาษาสัญลักษณ์ส่วนกลางจาก core/ระบบภาษา.js เฉพาะเมื่อมีการสนทนาจริง 2 ฅนขึ้นไปเท่านั้น (ห้ามพูดฅนเดียว) */
if(_&&O&&O.action==="talk"&&t===0&&b>.55&&D<speech.limit&&O.speechUntil===O.talkUntil&&O.speechNow<O.talkUntil&&ic(O)){
 const age=O.speechNow-O.speechStart,duration=Math.min(speech.life,O.speechUntil-O.speechStart);
 if(age>=0&&age<duration){
  const key=1e4*(0|(O.partner?.id||0))+(0|10*O.talkUntil);
  if(O._spkKey!==key){
   O._spkKey=key;O._spkIdx=(Math.imul(O.id+O.gen*101+key,2654435761)>>>0)%speechText.length;
  }
  const map=speechMap(f,O._spkIdx,(O.id+O.gen+key)&1);
  let sp=k[D++];
  if(!sp){
   sp=new f.Sprite(new f.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false}));
   sp.renderOrder=x+1;m.add(sp);k.push(sp);
  }
  const r=Math.hypot(i.elements[4],i.elements[5],i.elements[6])||1;
  const progress=age/duration,enter=Math.min(1,progress/speech.enter),exit=Math.min(1,(1-progress)/speech.exit);
  const scale=r*speech.height*(1-.48*(1-enter)**3+.09*Math.sin(enter*Math.PI))*(.7+.3*exit);
  const lift=(O.plan?.role==="boat"?speech.boat:speech.base)+speech.rise*progress+humanSpeechBob(O.speechNow,O.phase);
  // ใช้ความสูงเหนือหลังคาที่เตรียมไว้ครั้งเดียว รักษาอายุและจังหวะลอยจากนาฬิกาเดิม
  const head=i.elements[13],base=O.market?Math.max(head+speech.base*r,O.speechClearY||head):head+speech.base*r;
  sp.position.set(i.elements[12],base+(lift-speech.base)*r,i.elements[14]);
  sp.material.depthTest=!O.market;
  sp.renderOrder=O.market?Math.max(x+1,12):x+1;
  sp.scale.set(scale*map.image.width/map.image.height,scale,1);
  sp.material.map=map;sp.material.opacity=b*enter*exit;sp.visible=true;
 }
}
R.count++,R.setMatrixAt(L,i),R.setColorAt(L,A),R.geometry.attributes.aPose.setXYZ(L,c,u,b),R.geometry.attributes.aHands.setXYZ(L,v,grip?-grip:S,O?.footDelta||0),R.geometry.attributes.aCloth.setXYZW(L,M.r,M.g,M.b,X?.isGrad?1:0),R.geometry.attributes.aShirt2.setXYZ(L,C.r,C.g,C.b)},end:function(){for(let e=D;e<k.length;e++)k[e].visible=!1;P&&(P.visible=P.count>0)&&(L(P.instanceMatrix,P.count),L(P.instanceColor,P.count),L(P.geometry.attributes.aPropAlpha,P.count));for(let e=1;e<W.length;e++){const t=W[e];t&&(t.visible=t.count>0)&&(L(t.instanceMatrix,t.count),L(t.instanceColor,t.count),L(t.geometry.attributes.aPropAlpha,t.count))}for(let e=0;e<j.length;e++){const t=j[e];if(t?.geometry.attributes.aFold)L(t.geometry.attributes.aFold,t.count);t&&(t.visible=t.count>0)&&(L(t.instanceMatrix,t.count),L(t.instanceColor,t.count),L(t.geometry.attributes.aPropAlpha,t.count))}for(const e of w)(e.visible=e.count>0)&&(L(e.instanceMatrix,e.count),L(e.instanceColor,e.count),L(e.geometry.attributes.aPose,e.count),L(e.geometry.attributes.aHands,e.count),L(e.geometry.attributes.aCloth,e.count),L(e.geometry.attributes.aShirt2,e.count))},dispose:function(){for(const e of w){e.removeFromParent();e.dispose();e.geometry.dispose()}b.dispose();if(P){P.removeFromParent();P.dispose();P.geometry.dispose();P.material.dispose();P=null}for(let e=1;e<W.length;e++){if(W[e]){W[e].removeFromParent();W[e].dispose();W[e].geometry.dispose();W[e]=null}}H&&(H.dispose(),H=null);for(let e=0;e<j.length;e++){if(j[e]){j[e].removeFromParent();j[e].dispose();j[e].geometry.dispose();j[e]=null}}canopyMat?.dispose();z&&(z.dispose(),z=null);for(const sp of k){sp.removeFromParent();sp.material.dispose()}k.length=0},style:b,list:w}}

/* หาบแม่ค้า ใช้ aPose ตามลำดับ ก้าวเดิน สัดส่วนที่ยังหาบอยู่ และความทึบ
   ขยับทั้งชุดจากแกนลำตัวไปบนบ่า ขอบล่างไม้ .46-.0175+.041 = .4835 เหนือบ่า .48
   ให้ปลายไม้กระดกตามก้าวโดยจุดพาดคงที่ เมื่อวางบนเรือใช้ตำแหน่งเดิม */
export function hawkerLoadShader(t){t.vertexShader="attribute vec3 aPose;varying float cargoAlpha;\n"+t.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n   cargoAlpha=aPose.z;\n   transformed.x+=.09*aPose.y;\n   transformed.y+=.041*aPose.y+.016*aPose.x*clamp(position.z/.44,-1.,1.);"),t.fragmentShader="varying float cargoAlpha;\n"+t.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a*=cargoAlpha;\n#include <opaque_fragment>")}

/* ขอบเขตร่างกายส่วนกลางที่วัดจากเมชและเชดเดอร์ผู้ฅนจริง (ก่อนคูณ ps) ใช้ร่วมกันทั้ง Broad Phase และ Narrow Phase */
const _F=Object.freeze;
export const HUMAN_BODY_ENVELOPE=_F({
 standing:_F({hx:.1565,minZ:-.095,maxZ:.095,hz:.095,cz:0,maxR:.16761}),
 walking:_F({hx:.1565,minZ:-.14348,maxZ:.14602,hz:.14475,cz:.00127,maxR:.21404}),
 seated:_F({hx:.1565,minZ:-.095,maxZ:.2009,hz:.14795,cz:.05295,maxR:.22117}),
 handReach:_F({hx:.1565,minZ:-.095,maxZ:.26482,hz:.17991,cz:.08491,maxR:.30761}),
 marketMaxScale:.45,
 hardMargin:.004,
 softMargin:.015
});
/* คำนวณกรอบตัวละครตามสเกล ps และท่าทางจริง (ยืน เดิน นั่ง เปลี่ยนท่า) แบบไม่สร้างออบเจ็กต์ซ้ำ */
export function getHumanPoseEnvelope(ps=.42,stride=0,sit=0,out={},handR=0,handL=0,lean=0){
 const sc=Number.isFinite(ps)&&ps>0?ps:.42,s=Math.min(1,Math.abs(stride||0)),si=Math.max(0,Math.min(1,sit||0));
 const legBack=.0425+Math.max(0,.1188*s-.1584*si),legFwd=.0425+.1188*s+.1584*si;
 const lift=Math.max(0,handR,handL);
 const armBack=.01+.1012*s,armFwd=.06+.1012*s+.209*lift;
 const tilt=.665*Math.sin(lean);
 const base=HUMAN_BODY_ENVELOPE.standing;
 const minZ=Math.min(base.minZ,-legBack,-armBack)+Math.min(0,tilt),maxZ=Math.max(base.maxZ,legFwd,armFwd)+Math.max(0,tilt);
 const hx=base.hx*sc,hz=.5*(maxZ-minZ)*sc,cz=.5*(minZ+maxZ)*sc;
 const extZ=Math.max(Math.abs(minZ),Math.abs(maxZ))*sc;
 out.hx=hx;out.hz=hz;out.cz=cz;out.boundR=Math.hypot(hx,extZ);
 return out;
}
function _ptObbDistSq(px,pz,cx,cz,rx,rz,fx,fz,hx,hz){
 const dx=px-cx,dz=pz-cz,lx=dx*rx+dz*rz,lz=dx*fx+dz*fz;
 const ox=Math.max(0,Math.abs(lx)-hx),oz=Math.max(0,Math.abs(lz)-hz);
 return ox*ox+oz*oz;
}
/* ระยะมีเครื่องหมายระหว่างกรอบตัวละคร 2 มิติแบบหมุนตามทิศจริง (ค่าลบคือซ้อนทับ ค่าบวกคือช่องว่างสุทธิ) */
export function humanObbSignedDist(ax,az,ayaw,ahx,ahz,acz,bx,bz,byaw,bhx,bhz,bcz){
 const sa=Math.sin(ayaw),ca=Math.cos(ayaw),sb=Math.sin(byaw),cb=Math.cos(byaw);
 const acx=ax+sa*acz,aczW=az+ca*acz,bcx=bx+sb*bcz,bczW=bz+cb*bcz;
 const rax=ca,raz=-sa,fax=sa,faz=ca,rbx=cb,rbz=-sb,fbx=sb,fbz=cb;
 const dx=bcx-acx,dz=bczW-aczW;
 const r00=Math.abs(rax*rbx+raz*rbz),r01=Math.abs(rax*fbx+raz*fbz);
 const r10=Math.abs(fax*rbx+faz*rbz),r11=Math.abs(fax*fbx+faz*fbz);
 const g0=Math.abs(dx*rax+dz*raz)-(ahx+bhx*r00+bhz*r01);
 const g1=Math.abs(dx*fax+dz*faz)-(ahz+bhx*r10+bhz*r11);
 const g2=Math.abs(dx*rbx+dz*rbz)-(bhx+ahx*r00+ahz*r10);
 const g3=Math.abs(dx*fbx+dz*fbz)-(bhz+ahx*r01+ahz*r11);
 const sep=Math.max(g0,g1,g2,g3);
 if(sep<=0)return sep;
 let d2=Infinity;
 for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
  const pax=acx+rax*ahx*i+fax*ahz*j,paz=aczW+raz*ahx*i+faz*ahz*j;
  const da=_ptObbDistSq(pax,paz,bcx,bczW,rbx,rbz,fbx,fbz,bhx,bhz);
  if(da<d2)d2=da;
  const pbx=bcx+rbx*bhx*i+fbx*bhz*j,pbz=bczW+rbz*bhx*i+fbz*bhz*j;
  const db=_ptObbDistSq(pbx,pbz,acx,aczW,rax,raz,fax,faz,ahx,ahz);
  if(db<d2)d2=db;
 }
 return Math.sqrt(d2);
}
function _angDiff(a,b){let d=(a-b+Math.PI)%(2*Math.PI);if(d<0)d+=2*Math.PI;return d-Math.PI}
/* ตรวจการชนแบบต่อเนื่องตลอดช่วง [0,1] แบบสัมพัทธ์ 2 ระยะ (Broad Phase วงกลมกวาด + Narrow Phase กรอบหมุนตามท่าทาง) */
export function sweptHumanObbClear(a,b,margin=HUMAN_BODY_ENVELOPE.hardMargin,stats=null,out=null){
 if(stats)stats.broad=(stats.broad||0)+1;
 const rA=Math.max(a.r0,a.r1),rB=Math.max(b.r0,b.r1),sumR=rA+rB+margin;
 if(!Number.isFinite(sumR+a.yaw0+a.yaw1+b.yaw0+b.yaw1)||margin<0)return false;
 const dx0=a.x0-b.x0,dz0=a.z0-b.z0;
 const dvx=(a.x1-a.x0)-(b.x1-b.x0),dvz=(a.z1-a.z0)-(b.z1-b.z0);
 const vv=dvx*dvx+dvz*dvz;
 const tStar=vv>1e-12?Math.max(0,Math.min(1,-(dx0*dvx+dz0*dvz)/vv)):0;
 const cx=dx0+dvx*tStar,cz=dz0+dvz*tStar,minSq=cx*cx+cz*cz;
 if(minSq>=sumR*sumR){
  if(out){out.clear=!0;out.minSigned=Math.sqrt(minSq)-(rA+rB);out.t=tStar}
  return!0;
 }
 if(stats)stats.narrow=(stats.narrow||0)+1;
 const daYaw=_angDiff(a.yaw1,a.yaw0),dbYaw=_angDiff(b.yaw1,b.yaw0);
 const sweep=Math.hypot(dvx,dvz)+Math.abs(daYaw)*rA+Math.abs(dbYaw)*rB;
 // ขอบบนความเร็วสัมพัทธ์ของมุมกรอบ รวมการเปลี่ยนท่าในช่วงก้าว
 const change=v=>Math.hypot(v.hx1-v.hx0,v.hz1-v.hz0)+Math.abs(v.cz1-v.cz0);
 const bound=sweep+change(a)+change(b);
 if(!Number.isFinite(bound+margin+sumR))return false;
 let minSigned=Infinity,worstT=0;
 const evalAt=(t)=>{
  const ax=a.x0+(a.x1-a.x0)*t,az=a.z0+(a.z1-a.z0)*t,ay=a.yaw0+daYaw*t;
  const ahx=a.hx0+(a.hx1-a.hx0)*t,ahz=a.hz0+(a.hz1-a.hz0)*t,acz=a.cz0+(a.cz1-a.cz0)*t;
  const bx=b.x0+(b.x1-b.x0)*t,bz=b.z0+(b.z1-b.z0)*t,by=b.yaw0+dbYaw*t;
  const bhx=b.hx0+(b.hx1-b.hx0)*t,bhz=b.hz0+(b.hz1-b.hz0)*t,bcz=b.cz0+(b.cz1-b.cz0)*t;
  const sd=humanObbSignedDist(ax,az,ay,ahx,ahz,acz,bx,bz,by,bhx,bhz,bcz);
  if(sd<minSigned){minSigned=sd;worstT=t}
  return sd;
 };
 // แบ่งเฉพาะช่วงที่ยังพิสูจน์ระยะไม่ได้ ถ้ายังคลุมเครือให้รอ
 function clear(lo,hi,l,r,depth){
  if(!(l>=margin&&r>=margin))return false;
  if(l+r-2*margin>=bound*(hi-lo))return true;
  if(!depth)return false;
  const mid=(lo+hi)/2,d=evalAt(mid);
  return d>=margin&&clear(lo,mid,l,d,depth-1)&&clear(mid,hi,d,r,depth-1);
 }
 const closest=evalAt(tStar);
 const ok=closest>=margin&&clear(0,tStar,evalAt(0),closest,12)&&clear(tStar,1,closest,evalAt(1),12);
 if(out){out.clear=ok;out.minSigned=minSigned;out.t=worstT}
 return ok;
}

/* ช่วงการเคลื่อนของผู้ฅน ใช้กรอบเดียวกันกับตลาด รวมท่าที่กำลังเปลี่ยน */
export function humanSegment(seg,from,to){
 seg.x0=from.x;seg.z0=from.z;seg.yaw0=from.yaw;seg.hx0=from.hx;seg.hz0=from.hz;seg.cz0=from.cz;seg.r0=from.boundR;
 seg.x1=to.x;seg.z1=to.z;seg.yaw1=to.yaw;seg.hx1=to.hx;seg.hz1=to.hz;seg.cz1=to.cz;seg.r1=to.boundR;
 return seg;
}
/* กลุ่มที่มีเส้นทางกำกับ ใช้ตำแหน่งในกรอบอ้างอิงเดียวกัน
   จุดนั่งและลูกเรือมีสิทธิ์ก่อนผู้เดิน ไม่เปลี่ยนเวลาเดินเรือหรือเส้นทางยาน */
export function createHumanSpace(){
 const slots=new Map,order=[],a={},b={},candidate={};
 let epoch=0;
 function begin(){epoch++;order.length=0}
 function propose(ag,space,x,z,yaw,ps,pose,fixed=false,attached=false){
  let v=slots.get(ag);
  if(!v){v={from:{},to:{},goal:{}};slots.set(ag,v)}
  v.valid=v.epoch===epoch-1&&v.gen===ag.gen&&v.space===space;
  if(v.valid)Object.assign(v.from,v.to);
  v.id=ag.id;v.epoch=epoch;v.space=space;v.gen=ag.gen;v.fixed=attached||fixed&&(!v.valid||Math.hypot(x-v.from.x,z-v.from.z)<1e-6);v.done=false;
  const q=getHumanPoseEnvelope(ps,pose.stride,pose.sit,v.goal,pose.handR,pose.handL);
  q.x=x;q.z=z;q.yaw=yaw;q.ps=ps;
  v.pose=pose;order.push(v);return v;
 }
 function allowed(v,q,margin){
  humanSegment(a,v.valid&&!v.fixed?v.from:q,q);
  for(const u of order){
   if(u===v||u.space!==v.space||!u.done&&(v.fixed||!u.valid))continue;
   const end=u.done?u.to:u.from;
   humanSegment(b,u.valid&&!u.fixed?u.from:end,end);
   if(!sweptHumanObbClear(a,b,margin))return false;
  }
  return true;
 }
 function resolve(){
  order.sort((x,y)=>Number(y.fixed)-Number(x.fixed)||Number(y.valid)-Number(x.valid)||x.id-y.id);
  for(const v of order){
   const q=v.goal,p=v.pose;
   let chosen=q;
   if(!allowed(v,q,HUMAN_BODY_ENVELOPE.softMargin)&&!allowed(v,q,HUMAN_BODY_ENVELOPE.hardMargin)){
    // ลองเก็บแขนก่อน จากนั้นลดก้าวตามแนวเดิม ห้ามทะลุผู้ฅนขณะตามเวลา
    Object.assign(candidate,q);
    getHumanPoseEnvelope(q.ps,p.stride,p.sit,candidate);
    if(allowed(v,candidate,HUMAN_BODY_ENVELOPE.hardMargin)){
     p.handL=p.handR=0;chosen=candidate;
    }else if(!v.fixed){
     const c=Math.cos(q.yaw),s=Math.sin(q.yaw);
     chosen=null;
     for(const side of [.5,-.5,1,-1]){
      candidate.x=q.x+c*side*q.ps*.39;candidate.z=q.z-s*side*q.ps*.39;
      if(allowed(v,candidate,HUMAN_BODY_ENVELOPE.hardMargin)){chosen=candidate;break}
     }
     if(!chosen&&v.valid){
      for(const k of [.5,.25,0]){
       candidate.x=v.from.x+(q.x-v.from.x)*k;candidate.z=v.from.z+(q.z-v.from.z)*k;
       candidate.yaw=v.from.yaw+_angDiff(q.yaw,v.from.yaw)*k;
       getHumanPoseEnvelope(q.ps,p.stride*k,p.sit,candidate);
       if(allowed(v,candidate,HUMAN_BODY_ENVELOPE.hardMargin)){p.stride*=k;chosen=candidate;break}
      }
     }
     if(!chosen&&v.valid&&allowed(v,v.from,HUMAN_BODY_ENVELOPE.hardMargin)){chosen=v.from;p.sit=v.from.sit;p.stride=v.from.stride}
     if(!chosen){
      // จองจุดเข้าเมื่อว่างเท่านั้น
      v.epoch=-1;v.pending=true;continue;
     }
     p.handL=p.handR=0;
    }else{
     // ที่นั่งยึดกับยาน จองซ้ำไม่ได้
     v.epoch=-1;v.pending=true;continue;
    }
   }
   Object.assign(v.to,chosen);v.to.sit=p.sit;v.to.stride=p.stride;
   v.pending=false;v.done=true;
  }
 }
 return {begin,propose,resolve,clear(){slots.clear();order.length=0}};
}
