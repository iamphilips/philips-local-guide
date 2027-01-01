import{lodTier}from"./เขตควบคุมพื้นที่.js";
import{getPropOffset}from"./ระบบเครื่องแต่งกาย.js";
const stringAnchor=[];
export function balloonAtPose(ag,pos,scale,alpha){
 const [x,y,z]=getPropOffset(0,ag.sit||0,undefined,stringAnchor),yaw=ag.heading||0,c=Math.cos(yaw),s=Math.sin(yaw);
 balloonHand(ag,pos.x+(x*c+z*s)*scale,pos.y+y*scale,pos.z+(z*c-x*s)*scale,scale,alpha);
}
/* ลูกโป่งส่วนบุคคลใช้เวลาเดียวกับโลกและลูปเดิม หนึ่ง token ต่อชีวิต
   ชุดอินสแตนซ์และเศษแยกจากพูลผู้ฅนเพื่อให้กลับเข้ากล้องได้หลังเจ้าของออกไปแล้ว */
let active=null;
export function holdBalloon(ag,look){if(active&&look.prop===0)active.attach(ag,look)}
export function balloonHand(ag,x,y,z,scale,alpha){
 const p=ag.balloon;if(!active||!p||p.gen!==ag.gen)return;
 const dt=active.time()-p.at;
 if(p.valid&&dt>0){
  p.vx=Math.min(.28,Math.max(-.28,(x-p.x)/dt));
  p.vz=Math.min(.28,Math.max(-.28,(z-p.z)/dt));
 }
 p.at=active.time();p.x=x;p.y=y+.35*scale;p.z=z;p.scale=scale;p.alpha=alpha;p.valid=true;
}
function roll(seed){
 let h=Math.imul(seed^(seed>>>16),0x7feb352d);
 h=Math.imul(h^(h>>>15),0x846ca68b);return ((h^(h>>>16))>>>0)/4294967296;
}
const CHANCE=.6,MIN_HOLD=10,SPREAD=8,SHARDS=9,DECAY=1.2;
export function createBalloons(T,map,clock,camera,canvas,controls,sound){
 const scene=map.scene,ceiling=controls.maxDistance+map.BASE_MAX_HEIGHT*map.state.heightScale+2;
 // เผื่อทุกช่องผู้ถือ และลูกลอยจากการรับเข้าใหม่ตามงบตลอดเวลาไต่ถึงเพดาน
 const capacity=128+Math.ceil((ceiling/.72)*5),live=[],free=[],fx=[],spares=[];
 const stats={owners:0,eligible:0,released:0,popped:0,poppedBeforeTen:0,early:0,blocked:0,retired:0,overflow:0};
 for(let i=0;i<capacity;i++)free.push({tier:0});
 for(let i=0;i<capacity*SHARDS;i++)spares.push({});
 const tmp=new T.Matrix4,rot=new T.Quaternion,scale=new T.Vector3,pos=new T.Vector3,color=new T.Color;
 const axis=new T.Vector3(.8,.6,0),sphere=new T.Sphere,ray=new T.Raycaster,ndc=new T.Vector2;
 const bodyMaterial=new T.MeshLambertMaterial({flatShading:true,transparent:true,vertexColors:false});
 const time={value:0};
 bodyMaterial.onBeforeCompile=sh=>{
  sh.uniforms.balloonTime=time;
  sh.vertexShader='attribute vec2 aMotion;varying float opacityB;uniform float balloonTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   opacityB=aMotion.x;
   float t=balloonTime*2.3+aMotion.y;
   float tether=smoothstep(-.35,-.095,position.y);
   transformed.x+=.013*sin(t)*tether;
   transformed.z+=.008*cos(t*.73)*tether;
   transformed.xz*=1.+.012*cos(t*1.2)*tether;`);
  sh.fragmentShader='varying float opacityB;\n'+sh.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=opacityB;\n#include <opaque_fragment>');
 };
 // ปั้นหน้าตัดผิวพองมน ไล่จากเชือกผ่านคอคอดไปสู่ยอดโค้ง
 function shape(segments){
  const profile=[[.003,-.35],[.004,-.105],[.016,-.102],[.01,-.09],[.046,-.063],[.071,-.023],[.076,.018],[.061,.058],[.035,.081],[0,.09]];
  return new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),segments);
 }
 function batch(g,n,name){
  g.setAttribute("aMotion",new T.InstancedBufferAttribute(new Float32Array(2*n),2).setUsage(T.DynamicDrawUsage));
  const m=new T.InstancedMesh(g,bodyMaterial,n);
  m.setColorAt(0,color);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.instanceColor.setUsage(T.DynamicDrawUsage);
  m.count=0;m.visible=false;m.frustumCulled=false;m.name=name;m.renderOrder=9;scene.add(m);
  return {mesh:m,ids:new Array(n),tokens:new Uint32Array(n)}
 }
 const bodies=[batch(shape(10),capacity,"ลูกโป่ง"),batch(shape(6),capacity,"ลูกโป่งกลาง"),batch(shape(4),capacity,"ลูกโป่งไกล")];
 const bits=batch(new T.TetrahedronGeometry(1), capacity*SHARDS,"เศษลูกโป่ง"),all=[...bodies,bits];
 let serial=0,last=clock.seconds;
 function attach(ag,look){
  if(!free.length){stats.overflow++;return}
  const p=free.pop(),seed=Math.imul(ag.id,15485863)^Math.imul(ag.gen,32452843)^(ag.seed||0);
  const eligible=roll(seed+101)<CHANCE;
  Object.assign(p,{gen:ag.gen,id:++serial,owner:ag,look,color:look.propColor,phase:roll(seed+103)*6.283,
   due:eligible?ag.enteredSimTime+MIN_HOLD+SPREAD*roll(seed+102):Infinity,
   mode:"HELD",vx:0,vz:0,at:clock.seconds,tier:0,valid:false,alpha:0,check:0,scale:.42,reported:false});
  stats.owners++;if(eligible)stats.eligible++;
  ag.balloon=p;ag.onRelease=releaseOwner;live.push(p);
 }
 function releaseOwner(ag){
  const p=ag.balloon;if(!p)return;
  if(clock.seconds-ag.enteredSimTime<MIN_HOLD)stats.early++;
  p.mode="RETIRED";ag.balloon=null;
 }
 function detach(p){
  if(p.owner){p.owner.balloon=null;p.owner.onRelease=null;p.look.spent=true;p.look.opacity=0;p.look=null;p.owner=null}
 }
 const zones=[],trees=new Map,covers=new Map;
 // จัดกลุ่มกรอบพุ่มและลำต้นก่อนตัดวัตถุตามมุมมอง โดยไม่แตะเมทริกซ์ต้นฉบับ
 const cell=(x,z)=>Math.floor(x/2)+4096*Math.floor(z/2);
 let indexed=false;
 function indexTrees(){
  if(indexed||!map.treeGroup?.children.length)return;
  indexed=true;
  const box=new T.Box3(),base=new T.Box3(),matrix=new T.Matrix4();
  for(const mesh of map.treeGroup.children){
   if(!mesh.isInstancedMesh||!mesh.geometry.attributes.position||mesh.material?.depthWrite===false)continue;
   base.setFromBufferAttribute(mesh.geometry.attributes.position);
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);matrix.premultiply(mesh.matrixWorld);box.copy(base).applyMatrix4(matrix);
    if(box.max.y-box.min.y<.25||box.min.x>55||box.max.x< -55||box.min.z>55||box.max.z< -55)continue;
    const a=box.min,b=box.max;
    for(let ix=Math.floor((a.x-.2)/2);ix<=Math.floor((b.x+.2)/2);ix++)
     for(let iz=Math.floor((a.z-.2)/2);iz<=Math.floor((b.z+.2)/2);iz++){
      const id=ix+4096*iz;
      let row=trees.get(id);if(!row)trees.set(id,row=[]);
      row.push(a.x-.08,a.y-.08,a.z-.08,b.x+.08,b.y+.08,b.z+.08);
     }
   }
  }
 }
 // ใช้ดัชนีช่องเดิม เก็บเฉพาะแนวหลังคาในช่องนั้น ไม่ไล่ตรวจเมชทั้งฉาก
 function indexCover(m,o,keys){
  const rx=Math.abs(o.rx)*o.hw+Math.abs(o.tx)*o.hl+.2;
  const rz=Math.abs(o.rz)*o.hw+Math.abs(o.tz)*o.hl+.2;
  for(let ix=Math.floor((o.x-rx)/2);ix<=Math.floor((o.x+rx)/2);ix++)
   for(let iz=Math.floor((o.z-rz)/2);iz<=Math.floor((o.z+rz)/2);iz++){
    const key=ix+4096*iz;
    let list=covers.get(key);if(!list)covers.set(key,list=[]);
    list.push({m,o});keys.add(key);
   }
 }
 function covered(x,z,bottom,pad){
  const list=covers.get(cell(x,z));
  if(list)for(const {m,o} of list){
   if(bottom>o.top||m.root.visible===false||o.period&&o.period!==m.coverPeriod)continue;
   const dx=x-o.x,dz=z-o.z;
   if(Math.abs(dx*o.rx+dz*o.rz)<=o.hw+pad&&Math.abs(dx*o.tx+dz*o.tz)<=o.hl+pad)return true;
  }
  return false;
 }
 // ใช้รูปแปลงอาคารกลาง ตรวจเฉพาะช่องของผู้ถือและสร้างดัชนีใหม่เมื่อ Core เปลี่ยนชุดข้อมูล
 const buildings=new Map;
 let indexedAreas=null;
 function insideBuilding(x,z){
  if(!map.detailInside||!map.detailAreas)return false;
  if(indexedAreas!==map.detailAreas){
   indexedAreas=map.detailAreas;buildings.clear();
   for(const a of indexedAreas){
    if(!a.p?.building||a.p.building==="no")continue;
    for(let i=Math.floor(a.minX/2);i<=Math.floor(a.maxX/2);i++)
     for(let j=Math.floor(a.minZ/2);j<=Math.floor(a.maxZ/2);j++){
      const k=i+4096*j;
      let row=buildings.get(k);if(!row)buildings.set(k,row=[]);
      row.push(a);
     }
   }
  }
  const row=buildings.get(cell(x,z));
  if(row)for(const a of row)if(map.detailInside(a,x,z))return true;
  return false;
 }
 // ใช้เมชหลังคาพาหนะที่ผู้ถืออยู่จริง
 const local=new T.Vector3,inv=new T.Matrix4;
 function sheltered(p,ag){
  const foot=ag.pos,pad=.1*p.scale;
  if(covered(p.x,p.z,p.y-.35*p.scale,pad)||foot&&covered(foot.x,foot.z,foot.y,pad))return true;
  if(insideBuilding(p.x,p.z)||foot&&insideBuilding(foot.x,foot.z))return true;
  const roof=ag.group?.g?.userData?.roof;
  if(roof?.geometry){
   if(!roof.geometry.boundingBox)roof.geometry.computeBoundingBox();
   const box=roof.geometry.boundingBox;
   roof.updateWorldMatrix(true,false);
   local.set(p.x,p.y-.35*p.scale,p.z).applyMatrix4(inv.copy(roof.matrixWorld).invert());
   if(local.y<=box.max.y&&local.x>=box.min.x&&local.x<=box.max.x&&local.z>=box.min.z&&local.z<=box.max.z)return true;
  }
  return false;
 }
 function freeSky(p,dx,dy,dz){
  const length=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.095));
  for(let j=0;j<=length;j++){
   const f=j/length,x=p.x+f*dx,z=p.z+f*dz;
   if(covered(x,z,p.y-.35*p.scale,.1*p.scale)||insideBuilding(x,z))return false;
   const col=trees.get(cell(x,z));
   if(col)for(let k=0;k<col.length;k+=6){
    if(x>=col[k]&&x<=col[k+3]&&z>=col[k+2]&&z<=col[k+5]&&p.y+dy>=col[k+1]&&p.y-p.scale*.35<=col[k+4])return false;
   }
   for(const m of zones){
    if(m.root.visible===false||p.y>m.boundCenter.y+m.boundRadius)continue;
    for(const o of m.occupied){
     if(o.tag==="bp_entry")continue;
     const xx=x-o.x,zz=z-o.z;
     if(Math.abs(xx*o.rx+zz*o.rz)>o.hw+.06||Math.abs(xx*o.tx+zz*o.tz)>o.hl+.06)continue;
     const y=m.groundY(o.x,o.z);
     if(!Number.isFinite(y)||p.y-.35*p.scale<y+(o.tag==="ball_pit"?2.1:.72))return false;
    }
   }
  }
  return true;
 }
 function register(m){
  if(!m)return;
  indexTrees();zones.push(m);
  const keys=new Set;
  for(const o of m.balloonCovers||[])indexCover(m,o,keys);
  return ()=>{
   const i=zones.indexOf(m);if(i<0)return;
   zones.splice(i,1);
   for(const k of keys){
    const list=covers.get(k).filter(entry=>entry.m!==m);
    if(list.length)covers.set(k,list);else covers.delete(k);
   }
  }
 }
 // ตรวจระยะใกล้สุดของเส้นกวาดในกรอบเคลื่อนที่สัมพัทธ์
 function swept(x,y,z,dx,dy,dz,r){
  const u=Math.min(1,Math.max(0,-(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz||1)));
  return (x+dx*u)**2+(y+dy*u)**2+(z+dz*u)**2<r*r;
 }
 function clear(p,dx,dy,dz){
  if(!freeSky(p,dx,dy,dz))return false;
  for(const f of map.airFleet){
   if(!f.g.visible&&!f.active)continue;
   const a=f.g.position,b=f.to||a;
   const span=f.poseEnd-f.poseStart,mul=span>0&&f.from?Math.min(15,1.5/span):1;
   const start=f.from||a;
   if(swept(p.x-a.x,p.y-a.y,p.z-a.z,dx-(b.x-start.x)*mul,dy-(b.y-start.y)*mul,dz-(b.z-start.z)*mul,5.5))return false;
  }
  for(const h of map.bursts)if(h.mesh.visible){
   const a=h.mat.uniforms.origin.value;
   if(swept(p.x-a.x,p.y-a.y,p.z-a.z,dx,dy,dz,26))return false;
  }
  const l=map.lanterns;
  if(l?.mesh.visible){
   const {velocity:v,offset:o,seed:s}=l.mesh.geometry.attributes;
   for(let i=0;i<s.count;i++){
    if(Math.abs(p.x-o.getX(i))>8+Math.abs(v.getX(i))*58||Math.abs(p.z-o.getZ(i))>8+Math.abs(v.getZ(i))*58)continue;
    const t=(l.t+58*s.getX(i))%58;
    if(swept(p.x-o.getX(i)-t*v.getX(i),p.y-o.getY(i)-t*v.getY(i),p.z-o.getZ(i)-t*v.getZ(i),dx-v.getX(i),dy-v.getY(i),dz-v.getZ(i),6))return false;
   }
  }
  return true;
 }
 function push(b,p,alpha){
  const m=b.mesh,i=m.count++;b.ids[i]=p;b.tokens[i]=p.id;
  tmp.compose(pos,rot,scale);m.setMatrixAt(i,tmp);m.setColorAt(i,color.setHex(p.color));
  m.geometry.attributes.aMotion.setXY(i,alpha,p.phase);
 }
 function upload(a,count){a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true}
 function retire(i){
  const p=live[i];p.mode="RETIRED";p.owner=null;p.look=null;live[i]=live[live.length-1];live.pop();free.push(p);stats.retired++;
 }
 function update(frustum){
  const now=clock.seconds,dt=Math.max(0,Math.min(.5,now-last));last=now;time.value=now;
  for(const b of all)b.mesh.count=0;
  for(let i=live.length-1;i>=0;i--){
   const p=live[i];
   if(p.mode==="RETIRED"||p.mode==="POPPED"){retire(i);continue}
   if(p.owner){
    const ag=p.owner;
    if(!ag.active||ag.gen!==p.gen){retire(i);continue}
    if(ag.visible===false&&!ag.pos){p.valid=false;continue}
    if(!p.valid)continue;
    // เก็บลูกเดิมไว้กับเจ้าของ งดแสดงและปล่อยในอาคาร แม้ผ่านเวลานัดระหว่างพักแท็บ
    if(sheltered(p,ag))continue;
    if(now>=p.due&&now>=p.check){
     p.mode="READY";p.check=now+.25;
     if(!ag.busy&&!ag.item&&!ag.queue&&!ag.slot&&!ag.client&&!ag.sit&&p.alpha>.99&&clear(p,0,2,0)){
      detach(p);p.mode="FLYING";p.start=now;p.startY=p.y;p.vy=0;stats.released++;
     }else if(!p.reported){stats.blocked++;p.reported=true}
    }
   }
   if(p.mode==="FLYING"){
    // หลังคาอาจเปลี่ยนชุดระหว่างเปลี่ยนช่วงเวลา
    if(covered(p.x,p.z,p.y-.35*p.scale,.1*p.scale)){retire(i);continue}
    const t=now-p.start,blend=1-Math.exp(-2.2*dt);
    const vx=.08+.045*Math.cos(.72*t+p.phase),vz=.055*Math.sin(.6*t+p.phase)+.025;
    p.vx+=(vx-p.vx)*blend;p.vz+=(vz-p.vz)*blend;p.vy+=(.20-p.vy)*blend;
    if(!clear(p,p.vx*1.5,1.3,p.vz*1.5)){
     let ok=false;
     for(let j=0;j<9;j++){
      const a=p.phase+j*.785398,x=j===0?0:.22*Math.cos(a),z=j===0?0:.22*Math.sin(a);
      if(!clear(p,x,.85,z))continue;
      p.vx+=(x-p.vx)*blend;p.vz+=(z-p.vz)*blend;
      if(!clear(p,p.vx*Math.max(.17,dt),p.vy*dt,p.vz*Math.max(.17,dt))){p.vx=x;p.vz=z}
      ok=true;break;
     }
     if(!ok){p.vx=p.vz=p.vy=0}
    }
    if(t>0){p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*p.vz;}
    const fadeEnd=Math.min(ceiling,(p.startY||0)+12);
    if(p.y>fadeEnd-4)p.alpha=Math.max(0,(fadeEnd-p.y)/4);
    if(p.y>=fadeEnd||p.alpha<=.005){retire(i);continue}
   }
   if(p.alpha<.001)continue;
   pos.set(p.x,p.y,p.z);
   if(!frustum.intersectsSphere(sphere.set(pos,p.scale*.4)))continue;
   const d=pos.distanceToSquared(camera.position);
   p.tier=lodTier(p.tier,d);
   rot.identity();scale.setScalar(p.scale);push(bodies[p.tier],p,p.alpha);
  }
  for(let i=fx.length-1;i>=0;i--){
   const r=fx[i],a=now-r.start;
   if(a>=r.life){spares.push(r);fx[i]=fx[fx.length-1];fx.pop();continue}
   pos.set(r.x+r.dx*a+.05*a*a,r.y+r.dy*a-.56*a*a,r.z+r.dz*a);
   if(!frustum.intersectsSphere(sphere.set(pos,.05))||camera.position.distanceToSquared(pos)>2500)continue;
   rot.setFromAxisAngle(axis,r.phase+a*7);scale.set(.034,.02,.01);push(bits,r,(1-a/r.life)**1.4);
  }
  for(const b of all){
   const m=b.mesh;m.visible=m.count>0;
   if(m.visible){upload(m.instanceMatrix,m.count);upload(m.instanceColor,m.count);upload(m.geometry.attributes.aMotion,m.count)}
  }
 }
 // ใช้รูปทรงที่ส่งให้ GPU ล่าสุด รวมการไกว และข้ามส่วนเชือกกับปม
 const vertex=[new T.Vector3,new T.Vector3,new T.Vector3];
 function surfaceHit(p,g){
  const idx=g.index.array,attr=g.attributes.position,t=time.value*2.3+p.phase;
  const a=.013*Math.sin(t),b=.008*Math.cos(t*.73),k=1+.012*Math.cos(t*1.2);
  let dist=Infinity;
  for(let i=0;i<idx.length;i+=3){
   if(attr.getY(idx[i])<-.091||attr.getY(idx[i+1])<-.091||attr.getY(idx[i+2])<-.091)continue;
   for(let j=0;j<3;j++){
    const v=vertex[j].fromBufferAttribute(attr,idx[i+j]);
    v.set(p.x+(v.x+a)*k*p.scale,p.y+v.y*p.scale,p.z+(v.z+b)*k*p.scale)
   }
   if(ray.ray.intersectTriangle(vertex[0],vertex[1],vertex[2],false,scale))dist=Math.min(dist,scale.distanceTo(ray.ray.origin))
  }
  return dist;
 }
 function pick(x,y){
  const rect=canvas.getBoundingClientRect();
  if(x<rect.left||y<rect.top||x>=rect.left+rect.width||y>=rect.top+rect.height)return 0;
  ndc.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height);
  ray.setFromCamera(ndc,camera);
  let found=null,best=Infinity;
  for(const b of bodies)for(let i=0;i<b.mesh.count;i++){
   const p=b.ids[i];if(!p||b.tokens[i]!==p.id||p.mode==="POPPED"||p.mode==="RETIRED"||p.alpha<.1)continue;
   pos.set(p.x+.013*p.scale*Math.sin(time.value*2.3+p.phase),p.y,p.z+.008*p.scale*Math.cos(time.value*1.679+p.phase));
   const hitR=Math.max(.22,ray.ray.origin.distanceTo(pos)*.024);
   const hit=ray.ray.intersectSphere(sphere.set(pos,hitR),scale);
   if(hit){const dist=scale.distanceTo(ray.ray.origin);if(dist<best){best=dist;found=p}}
  }
  if(!found)return 0;
  ray.far=best-.001;
  let blocked=false;
  const hits=[];
  scene.traverseVisible(m=>{
   if(blocked||!m.isMesh||m===bits.mesh||bodies.some(b=>b.mesh===m)||m.material?.visible===false||m.material?.depthWrite===false||m.material?.opacity<.15||m.geometry?.isInstancedBufferGeometry||!m.geometry?.attributes.position)return;
   ray.intersectObject(m,false,hits);if(hits.length)blocked=true;
  });
  ray.far=Infinity;return blocked?0:found.id;
 }
 function pop(id){
  if(!id)return false;
  const p=live.find(p=>p.id===id);
  if(!p||p.mode==="POPPED"||p.mode==="RETIRED"||p.alpha<.1)return false;
  if(p.owner&&clock.seconds-p.owner.enteredSimTime<MIN_HOLD)stats.poppedBeforeTen++;
  detach(p);p.mode="POPPED";stats.popped++;
  let floor=map.getElevationAtXZ(p.x,p.z);
  for(const m of zones){const h=m.groundY(p.x,p.z);if(Number.isFinite(h))floor=Math.max(floor,h)}
  for(let j=0;j<SHARDS&&spares.length;j++){
   const a=p.phase+j*(6.283/SHARDS),dy=.22+.06*j;
   const life=Math.min(DECAY,(dy+Math.sqrt(dy*dy+2.24*Math.max(0,p.y-floor-.03)))/1.12);
   fx.push(Object.assign(spares.pop(),{x:p.x,y:p.y,z:p.z,dx:.24*Math.cos(a),dy,dz:.24*Math.sin(a),phase:a,color:p.color,start:clock.seconds,life}));
  }
  sound();return true;
 }
 function dispose(){
  for(const b of all){b.mesh.removeFromParent();b.mesh.geometry.dispose();b.mesh.dispose()}
  for(const p of live)if(p.owner?.balloon===p){p.owner.balloon=null;p.owner.onRelease=null}
  buildings.clear();indexedAreas=null;covers.clear();trees.clear();bodyMaterial.dispose();live.length=fx.length=zones.length=0;if(active===api)active=null;
 }
 const api={time:()=>clock.seconds,attach,update,register,pick,pop,dispose,stats,live,fx};active=api;return api;
}
export function registerBalloonZone(m){return active?.register(m)}
