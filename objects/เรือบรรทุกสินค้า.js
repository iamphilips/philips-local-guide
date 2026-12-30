/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน — ใช้สถานะและตัวแปรร่วมจากแผนที่เดิม */
export function*open(t){
/* การเดินเรือบรรทุกและหลีกเลี่ยงการชน */
function e(){if(t.cargoLanes=[],t.cargoBoot=!0,!t.cargoPath)return;const e=t.cargoPath.getLength(),o=t.cargoStart*e+20;for(const n of[1,-1]){const r=[];for(let a=-t.runLength;a<=t.runLength;a+=2){const g=(o+a)/e,i=t.cargoPath.getPointAt(g),c=t.cargoPath.getPointAt(g+.008).sub(t.cargoPath.getPointAt(g-.008)).normalize();r.push(i.addScaledVector(new t.THREE.Vector3(-c.z,0,c.x),1.32*n))}const a=new t.THREE.CatmullRomCurve3(r);a.arcLengthDivisions=700,t.cargoLanes.push(a)}}Object.defineProperties(t,{at:{get:()=>a},sailing:{get:()=>n},buildLanes:{get:()=>e,set:t=>{e=t}},updateCargo:{get:()=>r,set:t=>{r=t}}}),yield;const o=(e,o,n)=>{e.dir=n,e.s=o,e.age=0,e.path=t.cargoLanes[n>0?0:1],e.g.visible=!0,t.varyCargo(e.g,n)},n=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp((e.s+t.speed*o*e.dir+t.runLength)/(2*t.runLength),0,1));function r(e,n,r){if(!t.cargoLanes.length)return;const a=2===t.loadLevel?3:r?5:6;if(n&&t.cargoBoot&&!t.draining.length){t.cargoBoot=!1;for(let e=0;e<a;e++)o(t.cargoFleet[e],[16,-22,-100,94,132,-138][e],e%2?-1:1)}for(const o of t.cargoFleet){if(!o.g.visible)continue;o.s+=t.speed*o.dir*e,o.age+=e;const n=t.runLength-o.s*o.dir;t.placeBoat(o.g,o.path,t.THREE.MathUtils.clamp((o.s+t.runLength)/(2*t.runLength),0,1),o.dir),o.renderAlpha=Math.min(o.age/3,n/(5*t.speed)),n<=0?(o.g.visible=!1,o.dir=-o.dir):t.boatMoving=!0}if(n||t.cargoFleet.some(t=>t.g.visible)||(t.cargoBoot=!0),!n||t.draining.length||t.cargoBoot)return;const g=t.cargoFleet.filter(t=>t.g.visible);if(g.length>=a)return;const i=t.cargoFleet.find(t=>!t.g.visible);for(const e of[i.dir||1,-(i.dir||1)])if(g.every(o=>o.dir!==e||t.runLength+o.s*e>94)){o(i,-e*t.runLength,e),t.placeBoat(i.g,i.path,e>0?0:1,e),i.renderAlpha=0,t.fadeObject(i.g,0);break}}const a=(e,o)=>e.path.getPointAt(t.THREE.MathUtils.clamp(o/e.duration,0,1))}
/* ระบบสร้างโมเดลเรือบรรทุกสินค้า 3 ตระกูล 5 แบบ สินค้าผ้าใบ สปอร์ตไลท์ผิวน้ำ และไฟยอดเสาสีแดง — แยกออกจากบล็อกเดินเรืออย่างสมบูรณ์ */
import{parts as cargoParts}from"../core/ระบบผู้คน.js";
const CARGO_PRESETS=[
{id:"traditional",family:"A",searchlights:3,crane:!1,balcony:!1,canopy:!1,lifebuoys:0,dish:!1,deck:[-.44,1.22],cargoW:.5,cargoX:0,roofY:.76,radar:[0,.76,-1.06],mast:[0,.21,-1.64],beacon:[.19,1.06,-1.36],lampsZ:-.55,lampsX:[-.21,0,.21]},
{id:"crane",family:"A",searchlights:4,crane:!0,balcony:!1,canopy:!1,lifebuoys:0,dish:!0,deck:[-.48,1.22],cargoW:.4,cargoX:-.04,roofY:.76,radar:[0,.76,-1.1],mast:[0,.21,-1.64],beacon:[.19,1.06,-1.38],lampsZ:-.61,lampsX:[-.24,-.08,.08,.24]},
{id:"residential",family:"B",searchlights:3,crane:!1,balcony:!0,canopy:!1,lifebuoys:2,dish:!1,deck:[-.3,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.88],mast:[0,.21,-1.66],beacon:[.18,1.08,-1.14],lampsZ:-.37,lampsX:[-.21,0,.21]},
{id:"covered_residential",family:"B",searchlights:4,crane:!1,balcony:!0,canopy:!0,lifebuoys:3,dish:!0,deck:[-.28,1.22],cargoW:.5,cargoX:0,roofY:.78,radar:[0,.78,-.84],mast:[0,.21,-1.67],beacon:[.18,1.08,-1.1],lampsZ:-.35,lampsX:[-.24,-.08,.08,.24]},
{id:"long_classic",family:"C",searchlights:3,crane:!1,balcony:!0,canopy:!0,lifebuoys:1,dish:!1,deck:[-.18,1.22],cargoW:.5,cargoX:0,roofY:.67,radar:[0,.67,-.58],mast:[-.18,.21,-1.67],beacon:[.17,.96,-.78],lampsZ:-.25,lampsX:[-.19,0,.19]}
];
/* ชุดสีกลมกลืนจากโทนเรือแม่น้ำโขงเดิม ไม่สุ่มแยกทีละหน้า */
const CARGO_THEMES=[
{hull:7496792,trim:9986362,deck:9270867,cabin:15196105,roof:15262153,glass:3690844,rail:12306371,canopy:4683148,tarps:[4414284,4683148,6651509]},
{hull:5721417,trim:8152399,deck:8812390,cabin:14867918,roof:14276048,glass:3557204,rail:11775658,canopy:6647929,tarps:[4683148,6647929,9140570]},
{hull:6835018,trim:9202745,deck:9270867,cabin:15262153,roof:14013636,glass:3690844,rail:12306371,canopy:3574632,tarps:[6651509,4414284,6647929]},
{hull:6248276,trim:8812390,deck:8419697,cabin:14933460,roof:14605012,glass:3425099,rail:11907245,canopy:4427436,tarps:[9140570,4683148,4414284]}
];
/* ตัวสุ่มแบบมีเมล็ดแยกเฉพาะงานตกแต่ง ไม่แตะ Math.random ของระบบเดินเรือ */
function cargoRng(seed){let s=(seed>>>0)||1;return()=>(s=(s+1831565813)>>>0,s=Math.imul(s^s>>>15,1|s),s^=s+Math.imul(s^s>>>7,61|s),((s^s>>>14)>>>0)/4294967296)}
const cargoCache=new WeakMap;
function getCargoAssets(o){
let c=cargoCache.get(o);if(c)return c;
const T=o.THREE,mat=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0}),tarpBase=new T.MeshLambertMaterial({vertexColors:!0,flatShading:!0});
/* เรขาคณิตก้อนสินค้าผ้าใบ Low-Poly ทรงจั่วลาดพร้อมแนวเชือกรัด ใช้ซ้ำแบบ Object Pool */
const tb=cargoParts(T);
{const hw=.5,h0=0,h1=.15,h2=.22,z0=-.5,z1=.5,zi=-.44,zj=.44,x1=.36;
tb.face(15132390,[-hw,h0,z0],[-hw,h1,zi],[hw,h1,zi],[hw,h0,z0]);
tb.face(14474460,[hw,h0,z1],[-hw,h0,z1],[-hw,h1,zj],[hw,h1,zj]);
tb.face(15790320,[-hw,h0,z0],[-hw,h0,z1],[-hw,h1,zj],[-hw,h1,zi]);
tb.face(14737632,[hw,h0,z1],[hw,h0,z0],[hw,h1,zi],[hw,h1,zj]);
tb.face(16777215,[-hw,h1,zi],[-hw,h1,zj],[-x1,h2,zj],[-x1,h2,zi]);
tb.face(16119285,[x1,h2,zi],[x1,h2,zj],[hw,h1,zj],[hw,h1,zi]);
tb.face(16777215,[-x1,h2,zi],[-x1,h2,zj],[x1,h2,zj],[x1,h2,zi]);
tb.face(15461355,[-hw,h1,zi],[-x1,h2,zi],[x1,h2,zi],[hw,h1,zi]);
tb.face(15132390,[hw,h1,zj],[x1,h2,zj],[-x1,h2,zj],[-hw,h1,zj]);
for(const rz of[-.26,0,.26])tb.box(10724259,0,h2+.006,rz,.74,.012,.018)}
const tarpGeo=tb.geometry();
/* สร้างเรขาคณิตลำเรือและเก๋งเรือทั้งระยะใกล้ (tier 0–1) และระยะไกลที่คงโครงร่าง (tier >= 2) */
function buildHull(b,th,far){
const hw=.34,kw=.28,zs=-1.71,zm=1.14,zt=2.09,yb=-.176,yd=.17,yg=.218,ybw=.275;
/* ก้นเรือและกราบเฉียงพร้อมหัวเรือแหลมยกเชิด ไม่เป็นกล่องสี่เหลี่ยม */
b.face(th.hull,[-kw,yb,zs],[kw,yb,zs],[kw,yb,zm],[-kw,yb,zm]);
b.face(th.hull,[-kw,yb,zm],[kw,yb,zm],[0,yb+.04,zt],[0,yb+.04,zt]);
for(const s of[-1,1]){
b.face(th.hull,[s*kw,yb,zs],[s*hw,yd,zs],[s*hw,yd,zm],[s*kw,yb,zm]);
b.face(th.hull,[s*kw,yb,zm],[s*hw,yd,zm],[0,ybw-.04,zt],[0,yb+.04,zt]);
b.face(th.trim,[s*hw,yd,zs],[s*hw,yg,zs],[s*hw,yg,zm],[s*hw,yd,zm]);
b.face(th.trim,[s*hw,yd,zm],[s*hw,yg,zm],[0,ybw,zt],[0,ybw-.04,zt]);
b.face(th.deck,[s*hw,yg,zs],[s*(hw-.035),yg,zs],[s*(hw-.035),yg,zm],[s*hw,yg,zm]);
b.face(th.deck,[s*hw,yg,zm],[s*(hw-.035),yg,zm],[0,ybw,zt-.06],[0,ybw,zt])
}
b.face(th.hull,[-kw,yb,zs],[-hw,yd,zs],[hw,yd,zs],[kw,yb,zs]);
b.face(th.trim,[-hw,yd,zs],[-hw,yg,zs],[hw,yg,zs],[hw,yd,zs]);
/* พื้นดาดฟ้าบรรทุกและดาดฟ้าหัวเรือ */
b.face(th.deck,[-hw+.02,yd,zs],[hw-.02,yd,zs],[hw-.02,yd,zm],[-hw+.02,yd,zm]);
b.face(th.deck,[-hw+.02,yd,zm],[hw-.02,yd,zm],[0,ybw-.045,zt-.04],[0,ybw-.045,zt-.04]);
if(!far){
b.box(th.trim,0,yd+.055,1.56,.12,.06,.16);
for(const s of[-1,1])b.box(th.glass,s*.16,yd+.045,1.38,.035,.055,.035)
}
}
function addBuoy(b,x,y,z,axisZ){
const R=.046,t=.016;
for(let k=0;k<8;k++){
const a=k*Math.PI/4,c=Math.cos(a)*R,s=Math.sin(a)*R,col=k%2?15946790:16772306;
axisZ?b.box(col,x+c,y+s,z,t,t,.018):b.box(col,x,y+s,z+c,.018,t,t)
}
}
function addLamps(b,pr,th,far){
for(const lx of pr.lampsX){
b.box(th.glass,lx,pr.roofY+.022,pr.lampsZ,.036,.028,.042);
b.box(16774366,lx,pr.roofY+.022,pr.lampsZ+.023,.028,.022,.008);
if(!far)b.box(th.rail,lx,pr.roofY+.008,pr.lampsZ-.005,.014,.016,.016)
}
}
function addMastAndDish(b,pr,th,far){
const[bx,by,bz]=pr.beacon,mh=by-pr.roofY;
b.box(th.rail,bx,pr.roofY+mh*.5,bz,.016,mh,.016);
if(!far)b.box(th.rail,bx,pr.roofY+mh*.72,bz,.075,.01,.01);
if(pr.dish){
const dx=-.19,dz=pr.radar[2]-.24;
b.box(th.rail,dx,pr.roofY+.035,dz,.02,.07,.02);
if(!far){
b.box(15658734,dx,pr.roofY+.085,dz+.015,.11,.085,.026,.35);
b.box(th.glass,dx,pr.roofY+.088,dz+.034,.016,.016,.02)
}else b.box(15658734,dx,pr.roofY+.08,dz,.09,.07,.024)
}
}
function buildPreset(pi,ti,far){
const pr=CARGO_PRESETS[pi],th=CARGO_THEMES[ti],b=cargoParts(T);
buildHull(b,th,far);
if("A"===pr.family){
const z0="crane"===pr.id?-1.56:-1.54,z1="crane"===pr.id?-.78:-.74,zr="crane"===pr.id?-.6:-.54;
b.box(th.cabin,0,.305,(z0+z1)/2,.56,.27,z1-z0);
b.box(th.cabin,0,.58,(z0+.1+z1+.06)/2,.58,.28,z1-z0-.04);
b.box(th.roof,0,.74,(z0+.02+zr)/2,.65,.04,zr-z0-.02);
/* กระจกหน้าบานกว้างพร้อมเสาแบ่งน้อยชิ้น */
b.box(th.glass,0,.59,z1+.062,.48,.11,.02);
if(!far){
for(const mx of[-.14,.14])b.box(th.cabin,mx,.59,z1+.068,.018,.115,.018);
for(const s of[-1,1])b.box(th.glass,s*.292,.59,(z0+.16+z1)/2,.014,.105,.38)
}
if(pr.crane){
/* เครนบรรทุกแบบคงที่กลางลำ ชิดกราบขวา พ้นเขตสินค้าและขอบเขตเดินเรือ */
const cx=.26,cz=.24;
b.box(th.trim,cx,.21,cz,.1,.08,.12);
b.box(13479982,cx,.5,cz,.055,.54,.055);
b.box(13479982,cx-.11,.78,cz+.22,.038,.038,.52);
if(!far){
b.box(th.glass,cx-.18,.69,cz+.42,.01,.18,.01);
b.box(th.trim,cx-.18,.59,cz+.42,.028,.032,.028)
}
}
}else if("B"===pr.family){
const z0=pr.canopy?-1.32:-1.36,z1=pr.canopy?-.56:-.58,zb=pr.canopy?-1.66:-1.62,zr=pr.canopy?-.34:-.36;
b.box(th.cabin,0,.305,(z0+z1)/2,.58,.27,z1-z0);
b.box(th.cabin,0,.59,(z0+.1+z1+.1)/2,.56,.3,z1-z0);
b.box(th.roof,0,.76,(z0+.04+zr)/2,.64,.04,zr-z0-.04);
b.box(th.glass,0,.6,z1+.102,.46,.11,.02);
/* ระเบียงท้ายชั้นสองพร้อมเสาค้ำจริงและบันไดเชื่อมชั้นล่าง */
b.box(th.deck,0,.435,(zb+z0)/2,.58,.03,z0-zb);
for(const sx of[-.26,0,.26])b.box(th.rail,sx,.305,zb+.03,.024,.27,.024);
if(!far){
for(const mx of[-.14,.14])b.box(th.cabin,mx,.6,z1+.108,.018,.115,.018);
for(const s of[-1,1])b.box(th.glass,s*.282,.6,(z0+.18+z1+.04)/2,.014,.1,.4),b.box(th.rail,s*.285,.5,(zb+z0)/2,.016,.02,z0-zb);
b.box(th.rail,0,.5,zb+.015,.58,.02,.016);
/* บันไดนอกเชื่อมดาดฟ้าท้ายขึ้นระเบียงชั้นสอง */
for(let st=0;st<5;st++)b.box(th.trim,.22,.21+.052*st,zb+.07+.058*st,.08,.018,.048);
for(const s of[-1,1])b.box(th.rail,.22+s*.042,.32,zb+.19,.014,.022,.34)
}
if(pr.canopy){
const yc=.69;
b.box(th.canopy,0,yc,(zb-.02+z0+.06)/2,.62,.028,z0-zb+.08);
b.box(th.canopy,0,yc+.02,(zb+z0+.04)/2,.34,.022,z0-zb+.04);
for(const sx of[-.27,.27])b.box(th.rail,sx,.56,zb+.025,.02,.25,.02)
}
if(!far&&pr.lifebuoys>=2){
addBuoy(b,-.16,.5,zb-.005,!0);
addBuoy(b,.14,.5,zb-.005,!0);
pr.lifebuoys>=3&&addBuoy(b,-.298,.5,(zb+z0)/2,!1)
}
}else{
/* ตระกูล C: ห้องพักท้ายเรือแนวยาวทรงเตี้ย เก๋งบังคับยื่นด้านหน้า และกันสาดท้าย */
b.box(th.cabin,0,.29,-.95,.58,.24,1.06);
b.box(th.cabin,0,.525,-.6,.52,.23,.52);
b.box(th.roof,0,.655,-.58,.6,.032,.68);
b.box(th.glass,0,.53,-.338,.44,.1,.02);
/* กันสาดท้ายเรือและลานท้ายเปิด */
b.box(th.canopy,0,.5,-1.29,.58,.026,.74);
for(const sx of[-.26,.26])for(const sz of[-1.63,-1.28])b.box(th.rail,sx,.34,sz,.02,.32,.02);
if(!far){
for(const mx of[-.13,.13])b.box(th.cabin,mx,.53,-.332,.016,.105,.016);
for(const s of[-1,1])b.box(th.glass,s*.292,.31,-.96,.014,.08,.76),b.box(th.glass,s*.262,.53,-.6,.014,.095,.34);
b.box(th.rail,0,.27,-1.675,.56,.02,.018);
addBuoy(b,.16,.27,-1.69,!0)
}
}
addLamps(b,pr,th,far);
addMastAndDish(b,pr,th,far);
return b.geometry()
}
const nearGeos=[],farGeos=[];
for(let p=0;p<CARGO_PRESETS.length;p++){
nearGeos[p]=[],farGeos[p]=[];
for(let t=0;t<CARGO_THEMES.length;t++)nearGeos[p][t]=buildPreset(p,t,!1),farGeos[p][t]=buildPreset(p,t,!0)
}
/* ชุด InstancedMesh + GPU Shader สำหรับแสงสปอร์ตไลท์ฉายผิวน้ำ (ตัดขอบด้วย Z-buffer ไม่ล้นขึ้นบก) และไฟยอดเสาสีแดง */
const maxV=6,beamGeo=new T.PlaneGeometry(1,1,1,1);
beamGeo.rotateX(-Math.PI/2);
beamGeo.translate(0,0,.5);
const beamAttr=new T.InstancedBufferAttribute(new Float32Array(maxV*2),2);
beamGeo.setAttribute("aBeam",beamAttr);
beamAttr.setUsage(T.DynamicDrawUsage);
const beamMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,side:T.DoubleSide,
uniforms:{uTime:o.harbourTime,uGain:{value:0},uColor:{value:new T.Color(1,.93,.8)}},
vertexShader:"attribute vec2 aBeam;varying vec2 vUv;varying vec2 vBeam;void main(){vUv=uv;vBeam=aBeam;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
fragmentShader:"uniform float uTime;uniform float uGain;uniform vec3 uColor;varying vec2 vUv;varying vec2 vBeam;void main(){float z=1.-vUv.y;float x=(vUv.x-.5)*2.;float cone=mix(.24,.96,z);float lat=1.-smoothstep(cone*.35,cone,abs(x));float fwd=smoothstep(0.,.14,z)*(1.-smoothstep(.38,1.,z));float ripples=.9+.1*sin(z*18.-uTime*2.1+x*5.);float alpha=lat*lat*fwd*ripples*vBeam.x*uGain*.34;if(alpha<.003)discard;gl_FragColor=vec4(uColor,alpha);}"
});
const beamMesh=new T.InstancedMesh(beamGeo,beamMat,maxV);
beamMesh.name="แสงสปอร์ตไลท์ผิวน้ำเรือสินค้า",beamMesh.count=0,beamMesh.visible=!1,beamMesh.frustumCulled=!1,beamMesh.renderOrder=5,beamMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beamMesh);
const beaconGeo=new T.PlaneGeometry(1,1),beaconAttr=new T.InstancedBufferAttribute(new Float32Array(maxV*2),2);
beaconGeo.setAttribute("aBeacon",beaconAttr);
beaconAttr.setUsage(T.DynamicDrawUsage);
const beaconMat=new T.ShaderMaterial({
transparent:!0,depthTest:!0,depthWrite:!1,
uniforms:{uTime:o.harbourTime,uGain:{value:0}},
vertexShader:"attribute vec2 aBeacon;varying vec2 vUv;varying vec2 vB;void main(){vUv=uv;vB=aBeacon;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}",
fragmentShader:"uniform float uTime;uniform float uGain;varying vec2 vUv;varying vec2 vB;void main(){float d=length(vUv-.5)*2.;if(d>1.)discard;float cyc=mod(uTime+vB.y,4.);float pulse=cyc<1.5?smoothstep(0.,1.5,cyc):cyc<2.?1.:cyc<3.5?1.-smoothstep(2.,3.5,cyc):0.;float core=1.-smoothstep(.0,.32,d);float halo=pow(1.-d,2.4)*.52;float a=(core+halo)*pulse*vB.x*uGain;if(a<.004)discard;vec3 col=mix(vec3(.92,.1,.08),vec3(1.,.48,.34),core);gl_FragColor=vec4(col,min(1.,a));}"
});
const beaconMesh=new T.InstancedMesh(beaconGeo,beaconMat,maxV);
beaconMesh.name="ไฟยอดเสาสีแดงเรือสินค้า",beaconMesh.count=0,beaconMesh.visible=!1,beaconMesh.frustumCulled=!1,beaconMesh.renderOrder=8,beaconMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
o.boats.add(beaconMesh);
const tmpObj=new T.Object3D,tmpVec=new T.Vector3;
let frameStamp=-1;
function resetIfStale(){
const now=o.harbourTime?.value??0;
if(frameStamp!==now){beamMesh.count=0,beamMesh.visible=!1,beaconMesh.count=0,beaconMesh.visible=!1}
}
beamMesh.onBeforeRender=resetIfStale;
beaconMesh.onBeforeRender=resetIfStale;
function syncCargo(entry,distSq,alpha,ctx){
const g=entry.g,ud=g.userData;
/* สลับ LOD เรือบรรทุกสินค้าแบบ Hysteresis โดยคงโครงร่าง 3 ตระกูลและไม่สุ่มดีไซน์ใหม่ */
const far=distSq>(ud.cargoFar?1764:2500);
if(ud.cargoFar!==far){ud.cargoFar=far,ud.bodyMesh.geometry=(far?farGeos:nearGeos)[ud.presetIdx][ud.themeIdx]}
const now=ctx.harbourTime?.value??0;
if(frameStamp!==now){frameStamp=now,beamMesh.count=0,beaconMesh.count=0,beamMesh.visible=!1,beaconMesh.visible=!1}
const gain=ctx.lighting?.effectGain?ctx.lighting.effectGain():0;
beamMat.uniforms.uGain.value=gain;
beaconMat.uniforms.uGain.value=gain;
if(gain<=.002||alpha<=.004)return;
/* แสงสปอร์ตไลท์เฉียงไปด้านหน้าบนผิวน้ำจริง พ้นหัวเรือ ตัดขอบด้วย Z-buffer */
if(beamMesh.count<maxV){
const bi=beamMesh.count++,pr=CARGO_PRESETS[ud.presetIdx],yaw=g.rotation.y,sY=Math.sin(yaw),cY=Math.cos(yaw),bowFwd=2.12*g.scale.z;
tmpObj.position.set(g.position.x+sY*bowFwd,ctx.getWaterY()+.015,g.position.z+cY*bowFwd);
tmpObj.rotation.set(0,yaw,0);
tmpObj.scale.set((pr.searchlights>=4?3.2:2.75),1,(pr.searchlights>=4?8.8:7.8));
tmpObj.updateMatrix();
beamMesh.setMatrixAt(bi,tmpObj.matrix);
beamAttr.setXY(bi,alpha*(pr.searchlights>=4?1.08:.95),pr.searchlights);
beamMesh.visible=!0,beamMesh.instanceMatrix.needsUpdate=beamAttr.needsUpdate=!0,beamMesh.boundingSphere=null
}
/* ไฟยอดเสาสีแดง 1 ดวงต่อลำ ทำงานทั้งระยะใกล้และไกลตามระบบแสงกลาง */
if(beaconMesh.count<maxV){
const ri=beaconMesh.count++,ba=ud.beaconAnchor;
tmpVec.set(ba[0],ba[1],ba[2]).multiply(g.scale).applyQuaternion(g.quaternion).add(g.position);
tmpObj.position.copy(tmpVec);
tmpObj.rotation.set(0,0,0);
tmpObj.scale.setScalar(far?.48:.38);
tmpObj.updateMatrix();
beaconMesh.setMatrixAt(ri,tmpObj.matrix);
beaconAttr.setXY(ri,alpha,ud.beaconPhase||0);
beaconMesh.visible=!0,beaconMesh.instanceMatrix.needsUpdate=beaconAttr.needsUpdate=!0,beaconMesh.boundingSphere=null
}
}
c={mat,tarpBase,tarpGeo,nearGeos,farGeos,syncCargo};
cargoCache.set(o,c);
return c
}
export function createCargoVessel(o,index,wakeCache,parentGroup){
const T=o.THREE,assets=getCargoAssets(o),r=new T.Group;
/* สร้างเรขาคณิตคลื่นท้ายเรือเดิมไว้ใน wakeCache[1] ให้เหมือนต้นฉบับทุกประการ */
if(!wakeCache[1]){
const L=3.8,W=.68,t=[],e=[],a=(o,a,r,n,s)=>{const i=r-o,l=n-a,c=Math.hypot(i,l),f=-l/c*s,h=i/c*s;for(let r=0;r<4;r++){const n=r/4,s=(r+.62)/4,c=.65+.35*Math.sin(2.4*r+o),u=.045*Math.sin(3.7*r+a),g=o+i*n+u,d=a+l*n,m=o+i*s-u,p=a+l*s;t.push(g+f*c,0,d+h*c,g-f*c,0,d-h*c,m,0,p);const M=.8*(1-n);e.push(M,M,M,.65*M,.65*M,.65*M,.18,.18,.18)}};
for(const s of[-1,1])a(0,.55*L,s*W*.85,.2*L,.035),a(s*W*.85,.2*L,s*W*.75,.38*-L,.026),a(s*W*.28,.48*-L,s*W*1.65,1.15*-L,.045),a(s*W*.18,.68*-L,s*W*.95,1.42*-L,.025);
const g=new T.BufferGeometry;g.setAttribute("position",new T.Float32BufferAttribute(t,3)),g.setAttribute("color",new T.Float32BufferAttribute(e,3)),wakeCache[1]=g
}
const bodyMesh=new T.Mesh(assets.nearGeos[index%CARGO_PRESETS.length][index%CARGO_THEMES.length],assets.mat.clone());
r.add(bodyMesh);
/* Pool ก้อนสินค้าผ้าใบ 3 ก้อนต่อลำ ไม่สร้างเมชหรือวัสดุใหม่ระหว่างวิ่ง */
const loads=[];
for(let i=0;i<3;i++){
const m=new T.Mesh(assets.tarpGeo,assets.tarpBase.clone());
m.visible=!1,r.add(m),loads.push(m)
}
const pr0=CARGO_PRESETS[index%CARGO_PRESETS.length];
r.userData={
cargoIndex:index,tripCount:0,presetIdx:index%CARGO_PRESETS.length,themeIdx:index%CARGO_THEMES.length,
cargoFar:!1,bodyMesh,loads,beaconPhase:(index*.73)%4,
radarAnchor:pr0.radar,mastAnchor:pr0.mast,beaconAnchor:pr0.beacon,
syncCargo:assets.syncCargo,_geos:assets,
wake:{geometry:wakeCache[1],material:{opacity:0}}
};
r.renderOrder=1,r.scale.set(1.85,1.65,2.15),r.visible=!1,parentGroup.add(r);
return r
}
export function applyCargoTrip(g,dir){
const ud=g.userData;if(!ud||!ud.bodyMesh)return;
ud.tripCount=(ud.tripCount||0)+1;
const rng=cargoRng((ud.cargoIndex+1)*7919+ud.tripCount*104729+(dir>0?17:53));
/* สุ่มดีไซน์ 5 แบบ (สัดส่วนเท่ากัน 20%) และชุดสีกลมกลืนครั้งเดียวตอนเริ่มเที่ยวเท่านั้น */
const pi=Math.floor(rng()*CARGO_PRESETS.length),ti=Math.floor(rng()*CARGO_THEMES.length),pr=CARGO_PRESETS[pi],th=CARGO_THEMES[ti];
ud.presetIdx=pi,ud.themeIdx=ti,ud.presetId=pr.id,ud.beaconPhase=rng()*4;
ud.radarAnchor=pr.radar,ud.mastAnchor=pr.mast,ud.beaconAnchor=pr.beacon;
/* อัปเดตเรขาคณิตตัวเรือตามระดับ LOD ปัจจุบันโดยไม่สุ่มซ้ำขณะซูม */
const cacheList=ud._geos;
if(cacheList)ud.bodyMesh.geometry=(ud.cargoFar?cacheList.farGeos:cacheList.nearGeos)[pi][ti];
/* คำนวณสัดส่วนสินค้าตามทิศทางการเดินเรือจริง: ขาออกไทย (dir=+1) 50–100%, ขากลับลาว/จีน (dir=-1) 0–20% */
const rawFrac=1===dir?.5+.5*rng():rng()<.22?0:.2*rng();
const frac=rawFrac<.015?0:rawFrac;
const[zMin,zMax]=pr.deck,deckLen=zMax-zMin,loads=ud.loads;
if(frac<=0){for(const m of loads)m.visible=!1;return}
const occupied=deckLen*frac,minSeg=.24,gap=.075,feasible=[];
for(let k=1;k<=3;k++)if(occupied>=k*minSeg&&deckLen-occupied>=(k-1)*gap)feasible.push(k);
const count=feasible.length?feasible[Math.floor(rng()*feasible.length)]:1;
/* แบ่งความยาวสินค้าเป็น 1–3 ก้อนต่อเนื่องพร้อมช่องว่างจริงภายในพื้นที่ดาดฟ้า */
const segs=[];let rem=occupied-count*minSeg;
for(let i=0;i<count;i++){
const share=i===count-1?rem:rem*(.25+.5*rng());
segs.push(minSeg+share),rem-=share
}
const slack=Math.max(0,deckLen-occupied-(count-1)*gap);
let zCur=zMin+slack*(.2+.6*rng());
const tarpColor=th.tarps[Math.floor(rng()*th.tarps.length)];
for(let i=0;i<loads.length;i++){
const m=loads[i];
if(i>=count){m.visible=!1;continue}
const len=segs[i],hScale=.82+.32*rng()+(frac>.85?.12:0);
m.visible=!0;
m.scale.set(pr.cargoW,hScale,len);
m.position.set(pr.cargoX,.17,zCur+len*.5);
m.material.color.setHex(tarpColor);
zCur+=len+gap
}
}