/* ระบบแสงส่วนกลาง: แสงช้างงูเป็นมาตรฐาน ไม่ใช้เงาไดนามิกหรือฟิลเตอร์ รองรับช่องแสงเฉพาะตลาดโดยไม่เปิดไฟเมืองรวม */
/* เปิดค่านี้เมื่อต้องการนำไฟส่องสว่างเดิมกลับมา */
/* ค่ามาตรฐานระบบแสง เงา และบรรยากาศส่วนกลาง (Single Source of Truth — ไม่สร้าง THREE object ตอน import) */
const F=Object.freeze;
export const LIGHTING_MASTER=F({
artificialLightingEnabled:!1,
defaults:F({glowTint:F([1,.73,.38]),pointLightColor:"#ffdfa6",pointLightInitIntensity:0,pointLightIntensity:6.5,pointLightDistance:16,pointLightDecay:1.6,movingRadius:.85,movingPriority:2,marketFixtureDefaultAlpha:.85})
});
export const LIGHTING_ATMOSPHERE=F({
morning:F({bg:"#c8e0f0",fog:"#c8e0f0",hemiSky:"#f1f7ff",hemiGround:"#70846c",hemiIntensity:.78,dirColor:"#ffffff",dirIntensity:1.15,dirPos:F([65,88,52]),waterTint:"#ffffff"}),
golden:F({bg:"#d8d5cc",fog:"#d8d5cc",hemiSky:"#f7e9d7",hemiGround:"#78816c",hemiIntensity:.68,dirColor:"#ffd9ae",dirIntensity:1.18,dirPos:F([-70,34,45]),waterTint:"#f5e5d4"}),
night:F({bg:"#142538",fog:"#142538",hemiSky:"#91a8c1",hemiGround:"#53665d",hemiIntensity:.38,dirColor:"#b8cce5",dirIntensity:.42,dirPos:F([-40,80,-35]),waterTint:"#91a8bc"}),
fog:F({near:140,far:340}),transitionMs:5e3,shadowMapEnabled:!1,
localLights:F({monumentIntensity:6.5,chomKittiIntensity:6.5,monumentEmissiveMax:.14})
});
export const LIGHTING_LANDMARKS=F({
monumentMat:F({emissiveIntensity:0}),monumentOrbColor:"#fff3d1",
changNguLight:F({color:"#ffdfa6",intensity:0,distance:16,decay:1.6,priority:6,glowRadiusOuter:.52,glowRadiusSpire:.42}),
chomKittiLight:F({color:"#ffdfa6",intensity:0,distance:18,decay:1.5}),
templeClonedEmissive:0
});
export const LIGHTING_MARKET=F({
glow:F({offset:.012,radiusPad:.68,falloffGain:.31,alphaDiscard:.003,nearRes:.135,farRes:.28,renderOrder:5}),
spotlight:F({r:.42,alpha:.75,tint:F([1,.96,.88]),lensColor:0xfff4df,poleColor:0x344052,housingColor:0x334155}),
// หน่วยตามขนาดบ้านลม side = 0 เลือกด้านอัตโนมัติ หรือใช้ -1 / 1 ระบุด้าน
// positions ใส่รหัสตลาดกับเฉพาะค่า side, along, clearance ที่ต้องการย้าย
ballPitSpot:F({side:0,along:.16,clearance:.30,height:.28,aimHeight:.34,step:.22,
 alternatives:F([.20,.40,.50]),positions:F({})}),
rackSpot:F({glowScale:.42,coneOuter:.56,coneInner:.94,power:148}),
stallLamp:F({r:.25,alpha:.62,emberColor:0xff4d1a}),
tones:F([F([0xffe6c2,F([1,.86,.69])]),F([0xfff4de,F([1,.94,.84])]),F([0xf3f7ff,F([.88,.94,1])])]),
zincRoof:F({color:0x8e99a4,specular:0x5c6b7a,shininess:22,flatShading:!0}),
redSign:F({background:"#b91c1c",foreground:"#fff5dc"})
});
export const LIGHTING_SHADOWS=F({
tree:F({
color:"#16291c",opacity:.22,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-1,
yOffset:.045,rockYOffset:.04,rockRadiusFactor:.8,
radiusByKind:F({rain_tree:1.95,mango_round:1.12,banyan_cluster:1.58,yang_na_tall:.95,mekong_palm:.85,bamboo_clump:.88,frangipani_forked:.95,golden_shower:1.08,queen_crape:.95})
})
});
export const LIGHTING_CLOUDS=F({
morning:F([.57,.58,16119016]),golden:F([.43,.88,16773316]),night:F([.69,.19,9346997])
});
export const LIGHTING_EFFECTS=F({
campfire:F({groundGlowSize:3.4,groundGlowYOffset:.08,groundGlowScaleFactor:1.15,groundGlowColor:F([1,.52,.16]),groundGlowGain:.51,flickerBase:.88,flickerAmp:.12,flickerFreq:7.5,polygonOffsetFactor:-4,polygonOffsetUnits:-4,personEmissiveIntensity:.18}),
ufo:F({smokeTint:7830131,haloTint:11851835,haloGain:.44,sparkOuterColor:F([.18,.68,1]),sparkCoreColor:F([.91,1,1]),sparkGlowGain:.32,nightThreshold:.001,cullDistance:120}),
nessie:F({bodyDay:"#2f594e",bodyNight:"#132629",emissiveDay:"#0c1c18",emissiveNight:"#020608",eyeColor:"#b7f0d2",eyeNightOpacity:.72,nightThreshold:.001}),
cargo:F({ledColorHex:"#f5f8ff",waterOffset:.036,spreadRad:.14,waterBeamGain:.345,airBeamGain:.135,lampHaloPow:2.5,lampHaloGain:.46,lampCoreMix:.7,lampScaleNear:.22,lampScaleFar:.26,beaconColorOuter:F([.92,.1,.08]),beaconColorCore:F([1,.48,.34]),beaconHaloPow:2.4,beaconHaloGain:.52,beaconScaleNear:.38,beaconScaleFar:.48,gainThreshold:.002,alphaThreshold:.004,lampRenderOrder:8,beaconRenderOrder:8,airRenderOrder:7}),
nightFx:F({fireworkSize:1.55,lanternW:4.6,lanternH:5.6,haloGain:.42,haloPow:2,coreGain:.75,fadeInSec:1.8,fadeOutSec:3.6})
});
const artificialLightingEnabled=LIGHTING_MASTER.artificialLightingEnabled;
const t=(t,e=0,n=1)=>Math.max(e,Math.min(n,t));export function createLighting(e){const n=e.THREE,a=e.scene,r=384,i=new Map,o=new Map,s=new Map,c=[],l=new Map,u=new n.PlaneGeometry(1,1),p=new n.InstancedBufferAttribute(new Float32Array(r),1),f=new n.InstancedBufferAttribute(new Float32Array(1152),3);u.setAttribute("aOpacity",p),u.setAttribute("aTint",f);
/* ตารางความฟุ้งร่วมขนาดเล็ก คงรูปร่างแสงเดิมของช้างงู */
const d=new Uint8Array(256),h=(e,n,a)=>{const r=t((a-e)/(n-e));return r*r*(3-2*r)};for(let t=0;t<64;t++){const e=t/63,n=(.32*(1-e)**2+.55*(1-h(.06,.23,e)))*(1-h(.65,1,e));d.set([255,255,255,Math.round(255*n)],4*t)}const g=new n.DataTexture(d,64,1,n.RGBAFormat);g.minFilter=g.magFilter=n.LinearFilter,g.generateMipmaps=!1,g.needsUpdate=!0;const y=new n.ShaderMaterial({transparent:!0,depthWrite:!1,uniforms:{fade:{value:0},lut:{value:g}},vertexShader:"attribute float aOpacity;attribute vec3 aTint;varying vec2 v;varying float a;varying vec3 tint;void main(){v=uv;a=aOpacity;tint=aTint;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",fragmentShader:"uniform float fade;uniform sampler2D lut;varying vec2 v;varying float a;varying vec3 tint;void main(){float d=length(v-.5)*2.;gl_FragColor=vec4(tint,texture2D(lut,vec2(clamp(d,0.,1.),.5)).a*a*fade);}"}),m=new n.InstancedMesh(u,y,r);m.name="แสงฟุ้งส่วนกลาง",m.count=0,m.visible=!1,m.frustumCulled=!1,m.instanceMatrix.setUsage(n.DynamicDrawUsage),p.setUsage(n.DynamicDrawUsage),f.setUsage(n.DynamicDrawUsage),a.add(m);
/* ช่องแสงฟุ้งเฉพาะตลาด ใช้ตารางความฟุ้งและเชดเดอร์เดียวกับส่วนกลาง รับค่า fade จากเวลาโลกจริงโดยไม่เปิดไฟเมืองรวมหรือเพิ่ม PointLight */
const mMax=128,mktMap=new Map,mktGeo=new n.PlaneGeometry(1,1),mktOp=new n.InstancedBufferAttribute(new Float32Array(mMax),1),mktTint=new n.InstancedBufferAttribute(new Float32Array(mMax*3),3);mktGeo.setAttribute("aOpacity",mktOp),mktGeo.setAttribute("aTint",mktTint);const mktMat=y.clone();mktMat.uniforms={fade:{value:0},lut:{value:g}};const mktMesh=new n.InstancedMesh(mktGeo,mktMat,mMax);mktMesh.name="แสงฟุ้งตลาดส่วนกลาง",mktMesh.count=0,mktMesh.visible=!1,mktMesh.frustumCulled=!1,mktMesh.renderOrder=7,mktMesh.instanceMatrix.setUsage(n.DynamicDrawUsage),mktOp.setUsage(n.DynamicDrawUsage),mktTint.setUsage(n.DynamicDrawUsage),a.add(mktMesh);let mktDirty=!1;
const v=new n.Object3D,w=new n.Frustum,x=new n.Matrix4,M=new n.Sphere,b=new n.Vector3,_D=LIGHTING_MASTER.defaults,D=_D.glowTint,F=()=>{const t="undefined"!=typeof window?window.innerWidth:1280;return t<=767?2:t<=1024?3:4};let U=0,S=0,A=0,L=[],V=[],P=F(),W=P,z=0,C=!1,T=r,B=!0;
/* รหัสคงที่ทำให้เพิ่ม/ลบแหล่งแสงได้โดยไม่สร้างไฟจริงเพิ่ม */
function j(t,e){const a=i.get(t),r={id:t,p:e.position?.isVector3?e.position.clone():new n.Vector3(e.x||0,e.y||0,e.z||0),r:e.r??1,priority:e.priority??1,tint:e.tint??D,real:!!e.real,glow:!1!==e.glow,intensity:e.intensity??_D.pointLightIntensity,distance:e.distance??_D.pointLightDistance,decay:e.decay??_D.pointLightDecay,physicalColor:e.physicalColor??_D.pointLightColor,alpha:a?.alpha??0,kind:e.kind??"static"};return i.set(t,r),s.has(t)&&s.set(t,r),S=1/0,r}
/* เอฟเฟกต์เฉพาะกิจยังใช้ shader เดิม แต่รับค่าความสว่างและภาระงานจากส่วนกลาง */
function k(e){return t(y.uniforms.fade.value)}
function syncMarketGlow(cam,gain){if(!mktMap.size){mktMesh.count=0,mktMesh.visible=!1;return}mktMat.uniforms.fade.value=gain;if(gain<=1e-4){mktMesh.visible=!1;return}if(!mktDirty)return;let cnt=0;for(const entry of mktMap.values()){const oa=t(entry.openAlpha);if(oa<=1e-4)continue;for(const fx of entry.fixtures){if(cnt>=mMax)break;v.position.set(fx.x,fx.y,fx.z),v.scale.setScalar(fx.r||LIGHTING_MARKET.spotlight.r),v.updateMatrix(),mktMesh.setMatrixAt(cnt,v.matrix),mktOp.setX(cnt,(fx.alpha??_D.marketFixtureDefaultAlpha)*oa);const tn=fx.tint||D;mktTint.setXYZ(cnt,tn[0],tn[1],tn[2]),cnt++}}mktMesh.count=cnt,mktMesh.visible=cnt>0,cnt>0&&(mktMesh.instanceMatrix.needsUpdate=mktOp.needsUpdate=mktTint.needsUpdate=!0),mktDirty=!1}
function E(t){for(;c.length<t;){const t=new n.PointLight(_D.pointLightColor,_D.pointLightInitIntensity,_D.pointLightDistance,_D.pointLightDecay);t.name="ไฟจริงส่วนกลาง",c.push({light:t,source:null,a:0})}for(let e=0;e<c.length;e++){const n=c[e];e<t?n.light.parent||a.add(n.light):n.light.parent&&(n.light.removeFromParent(),n.source=null,n.a=0)}}function I(t){for(let e=t;e;e=e.parent)if(!e.visible)return!1;return!0}function O(t,e){const n=Math.max(1,t.position.distanceTo(e.p));return M.center.copy(e.p),M.radius=e.real?e.distance:Math.max(e.r,.5),w.intersectsSphere(M)?(e.priority+(s.has(e.id)?.15:0))/(1+.025*n):-1}function R(n,a){if(!a?.isPerspectiveCamera)return;const u=performance.now(),d=U?t((u-U)/1e3,0,.25):.04;U=u,S+=d,A+=d;const h=t(y.uniforms.fade.value),g=h>1e-4;for(const[t,e]of l)t.value=k();syncMarketGlow(a,h);if(!artificialLightingEnabled){m.visible=!1;if(C){E(0),C=!1,s.clear(),m.count=0,L=[],V=[]}return}
/* ลดจำนวนไฟจริงระยะยาวเท่านั้น เพื่อไม่ให้ shader คอมไพล์ซ้ำทุกเฟรม */
const M=Math.max(1,F()-(e.loadLevel>=2?2:e.loadLevel>=1?1:0));if(W!==M?(W=M,z=0):z+=d,z>2&&P!==W&&(P=W,g&&E(P),S=1/0),T=e.loadLevel>=2?96:e.loadLevel>=1?160:2===F()?192:3===F()?256:r,!g)return void(C&&(E(0),C=!1,s.clear(),m.count=0,m.visible=!1,L=[],V=[],S=1/0));C||(C=!0,E(P),S=1/0,A=1/0)
/* ซิงก์ไฟเคลื่อนที่ 15 Hz และแทรกตำแหน่งในลูปเดิม */,A>=1/15&&(!function(){for(const t of o.values())t.on=I(t.group)&&t.anchor.visible,t.on?(t.anchor.updateWorldMatrix(!0,!1),b.setFromMatrixPosition(t.anchor.matrixWorld),t.ready?(t.from.copy(t.p),t.to.copy(b)):(t.from.copy(b),t.to.copy(b),t.p.copy(b),t.ready=!0)):t.ready=!1}(),A=0);for(const e of o.values())e.ready&&e.p.lerpVectors(e.from,e.to,t(15*A));S>=.2&&(!function(t){x.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),w.setFromProjectionMatrix(x);const e=[],n=[];for(const a of i.values()){const r=O(t,a);r<0||(a.glow&&e.push([a,r]),a.real&&n.push([a,r]))}for(const n of o.values())if(n.on){const a=O(t,n);a>=0&&e.push([n,a])}e.sort((t,e)=>e[1]-t[1]),n.sort((t,e)=>e[1]-t[1]),L=e.slice(0,T).map(t=>t[0]),V=n.slice(0,P).map(t=>t[0])}(a),S=0);const D=new Set(L.map(t=>t.id));for(const t of L)!s.has(t.id)&&s.size<r&&(t.alpha=0,s.set(t.id,t),B=!0);for(const[e,n]of s){const a=n.alpha;n.alpha=t(a+(!D.has(e)||n.group&&!n.on?-1:1)*d*3),n.alpha<=0&&!D.has(e)?(s.delete(e),B=!0):(n.alpha!==a||n.group)&&(B=!0)}if(B){let t=0;for(const e of s.values()){if(t>=r)break;v.position.copy(e.p),v.scale.setScalar(e.r),v.updateMatrix(),m.setMatrixAt(t,v.matrix),p.setX(t,e.alpha*(e.group?e.group.userData.alpha??1:1)),f.setXYZ(t,...e.tint),t++}m.count=t,m.instanceMatrix.needsUpdate=p.needsUpdate=f.needsUpdate=!0,B=!1}m.visible=m.count>0;
/* เก็บไฟเดิมเมื่อยังติดอันดับ เปลี่ยนตำแหน่งหลังเฟดดับแล้วเท่านั้น */
const j=new Set(V.map(t=>t.id)),R=new Set(c.filter(t=>t.light.parent&&t.source&&j.has(t.source.id)).map(t=>t.source.id));for(const e of c){if(!e.light.parent)continue;const n=e.source&&j.has(e.source.id);if(e.a=t(e.a+(n?1:-1)*d*4),n||0!==e.a||(e.source=V.find(t=>!R.has(t.id))||null,e.source&&(R.add(e.source.id),e.a=t(4*d))),e.source){const t=i.get(e.source.id)||e.source;e.light.position.copy(t.p),e.light.updateMatrixWorld(!0),e.light.color.set(t.physicalColor),e.light.distance=t.distance,e.light.decay=t.decay,e.light.intensity=t.intensity*h*e.a}else e.light.intensity=0}}
const G=a.onBeforeRender;return a.onBeforeRender=function(t,e,n,...a){G?.call(this,t,e,n,...a),R(0,n)},{enabled:artificialLightingEnabled,mat:y,batch:m,marketBatch:mktMesh,register:j,replaceStatic:function(t,e){for(const e of i.keys())e.startsWith(t+":")&&(i.delete(e),s.delete(e));B=!0,e.forEach((e,n)=>j(t+":"+n,e)),S=1/0},remove:function(t){i.delete(t),o.delete(t),S=1/0},registerMoving:function(t,e,a,r={}){const i={id:t,group:e,anchor:a,p:new n.Vector3,from:new n.Vector3,to:new n.Vector3,r:r.r??_D.movingRadius,tint:r.tint??D,priority:r.priority??_D.movingPriority,alpha:0,glow:!0,ready:!1,on:!1};return o.set(t,i),i},effectGain:k,marketGain:k,bindEffect:function(t,e){return l.set(e,t),e.value=k(),()=>l.delete(e)},registerMarketGlow:function(id,fixtures){if(!id)return()=>{};mktMap.set(id,{fixtures:Array.isArray(fixtures)?fixtures:[],openAlpha:0});mktDirty=!0;return()=>{mktMap.delete(id);mktDirty=!0;if(!mktMap.size){mktMesh.count=0;mktMesh.visible=!1}}},setMarketGlowGain:function(id,openAlpha){const en=mktMap.get(id);if(!en)return;const oa=t(openAlpha);if(Math.abs(en.openAlpha-oa)>1e-3){en.openAlpha=oa;mktDirty=!0}syncMarketGlow(null,k())},unregisterMarketGlow:function(id){mktMap.delete(id);mktDirty=!0;if(!mktMap.size){mktMesh.count=0;mktMesh.visible=!1}},stats:function(){return{logical:i.size+o.size,glow:m.count,marketGlow:mktMesh.count,real:c.filter(t=>t.light.parent).length,lit:c.filter(t=>t.light.parent&&t.light.intensity>0).length,limit:P,glowLimit:T,effects:l.size}}}}