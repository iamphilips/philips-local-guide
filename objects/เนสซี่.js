/* เนสซี่ 3D Low-Poly ในทะเลสาบเชียงแสน — LOD 3 ระดับ + GPU Shader + InstancedMesh คลื่น + Path LUT + Frame Interpolation & Temporal Smoothing */
let nessie=null,sharedBodyMat=null,sharedWakeGeo=null,sharedWakeMat=null,sharedImpGeo=null,sharedImpMat=null,sharedLod0=null,sharedLod1=null,sharedFarMat=null;
const LUT_STEPS=128;
function appendTube(pos,idx,pts,sides){
  const base=pos.length/3;
  for(let i=0;i<pts.length;i++){
    const p=pts[i],prev=pts[Math.max(0,i-1)],next=pts[Math.min(pts.length-1,i+1)];
    let ty=next[1]-prev[1],tz=next[2]-prev[2],tl=Math.hypot(ty,tz)||1;ty/=tl;tz/=tl;
    const ny=-tz,nz=ty;
    for(let s=0;s<sides;s++){
      const a=s/sides*Math.PI*2;
      pos.push(p[0]+Math.cos(a)*p[3],p[1]+Math.sin(a)*p[4]*ny,p[2]+Math.sin(a)*p[4]*nz);
    }
    if(i>0){
      const b0=base+(i-1)*sides,b1=base+i*sides;
      for(let s=0;s<sides;s++){const sn=(s+1)%sides;idx.push(b0+s,b1+s,b1+sn,b0+s,b1+sn,b0+sn)}
    }
  }
  const tip=pts[pts.length-1],ti=pos.length/3;
  pos.push(tip[0],tip[1]-.02,tip[2]+.09);
  const last=base+(pts.length-1)*sides;
  for(let s=0;s<sides;s++)idx.push(last+s,ti,last+(s+1)%sides);
}
function appendHump(pos,idx,cz,cy,rx,ry,rz,seg){
  /* ปั้นหลังนูน Low-Poly รวมเข้า Geometry เดียวกัน ไม่เพิ่ม Draw Call */
  const base=pos.length/3;
  for(let i=0;i<=seg;i++){
    const v=i/seg,ang=v*Math.PI,s=Math.sin(ang),z=cz-Math.cos(ang)*rz;
    for(let j=0;j<4;j++){
      const ha=j/3*Math.PI;
      pos.push(Math.cos(ha)*rx*s,cy+Math.sin(ha)*ry*s,z);
    }
    if(i>0){
      const r0=base+(i-1)*4,r1=base+i*4;
      for(let j=0;j<3;j++)idx.push(r0+j,r1+j,r1+j+1,r0+j,r1+j+1,r0+j+1);
    }
  }
}
function buildMergedBody(THREE,high){
  const pos=[],idx=[];
  const neck=high
    ?[[0,-.15,.44,.21,.25],[0,.12,.48,.17,.19],[0,.42,.47,.13,.15],[0,.74,.52,.10,.12],[0,1.02,.64,.09,.095],[0,1.10,.78,.09,.085],[0,1.05,.90,.06,.06]]
    :[[0,-.15,.44,.21,.25],[0,.38,.47,.13,.15],[0,.98,.64,.095,.10],[0,1.06,.88,.065,.065]];
  appendTube(pos,idx,neck,high?5:4);
  appendHump(pos,idx,-.28,-.06,.24,.24,.56,high?3:2);
  if(high)appendHump(pos,idx,-.96,-.08,.16,.16,.34,2);
  const g=new THREE.BufferGeometry;
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
function getSharedAssets(__csShared){
  const THREE=__csShared.THREE,uTime=__csShared.stillWaterTime||{value:0};
  if(!sharedBodyMat){
    /* GPU Shader ขยับจังหวะว่ายและพยักคอแทน CPU 100% */
    sharedBodyMat=new THREE.MeshLambertMaterial({color:"#202e2b",flatShading:!0});
    sharedBodyMat.onBeforeCompile=sh=>{
      sh.uniforms.uNessieTime=uTime;
      sh.vertexShader=sh.vertexShader
        .replace("#include <common>","#include <common>\nuniform float uNessieTime;")
        .replace("#include <begin_vertex>","#include <begin_vertex>\nfloat nh=clamp(transformed.y,0.0,1.2);\nfloat nt=uNessieTime*2.4;\ntransformed.y+=0.032*sin(nt+transformed.z*1.7);\ntransformed.x+=0.038*nh*sin(nt*0.7+nh*1.4);\ntransformed.z+=0.028*nh*cos(nt*0.85);");
    };
    sharedBodyMat.customProgramCacheKey=()=>"nessie-body-gpu";
  }
  if(!sharedLod0)sharedLod0=buildMergedBody(THREE,!0);
  if(!sharedLod1)sharedLod1=buildMergedBody(THREE,!1);
  if(!sharedImpGeo){
    sharedImpGeo=new THREE.PlaneGeometry(1.75,2.75);
    sharedImpGeo.rotateX(-Math.PI/2);
    const c=document.createElement("canvas");c.width=c.height=96;
    const ctx=c.getContext("2d");
    const sh=ctx.createRadialGradient(48,46,4,48,46,34);
    sh.addColorStop(0,"rgba(10,18,16,0.52)");sh.addColorStop(.55,"rgba(12,22,20,0.22)");sh.addColorStop(1,"rgba(12,22,20,0)");
    ctx.fillStyle=sh;ctx.save();ctx.scale(.65,1.15);ctx.beginPath();ctx.arc(74,40,34,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.strokeStyle="rgba(226,243,237,0.34)";ctx.lineWidth=1.5;
    for(const[cy,rx,ry]of[[28,12,9],[28,18,13],[58,15,20],[58,22,26]]){ctx.beginPath();ctx.ellipse(48,cy,rx,ry,0,0,Math.PI*2);ctx.stroke()}
    sharedImpMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:!0,opacity:.8,depthWrite:!1});
  }
  if(!sharedFarMat){
    /* Impostor ระยะไกล (2 สามเหลี่ยม) ใช้แทนโมเดล 3D เมื่อกล้องอยู่ไกล */
    const c=document.createElement("canvas");c.width=c.height=64;
    const ctx=c.getContext("2d");
    ctx.fillStyle="#202e2b";ctx.beginPath();
    ctx.moveTo(10,54);ctx.quadraticCurveTo(22,38,34,48);ctx.quadraticCurveTo(40,42,40,18);
    ctx.quadraticCurveTo(41,10,52,14);ctx.quadraticCurveTo(48,20,46,22);ctx.quadraticCurveTo(46,44,50,54);
    ctx.closePath();ctx.fill();
    sharedFarMat=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:!0,opacity:.92,depthWrite:!1});
  }
  if(!sharedWakeGeo){
    /* คลื่นฟองรูปตัว V ด้วย InstancedMesh + GPU Shader (1 Geometry 1 Draw Call ไม่อัปโหลด Vertex จาก CPU) */
    sharedWakeGeo=new THREE.BufferGeometry;
    sharedWakeGeo.setAttribute("position",new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,0,0,-1],3));
    sharedWakeGeo.setAttribute("color",new THREE.Float32BufferAttribute([.82,.82,.82,.56,.56,.56,.18,.18,.18],3));
    sharedWakeMat=new THREE.MeshBasicMaterial({color:14873837,vertexColors:!0,transparent:!0,opacity:.26,depthWrite:!1,side:THREE.DoubleSide});
    sharedWakeMat.onBeforeCompile=sh=>{
      sh.uniforms.uNessieTime=uTime;
      sh.vertexShader=sh.vertexShader
        .replace("#include <common>","#include <common>\nuniform float uNessieTime;")
        .replace("#include <begin_vertex>","#include <begin_vertex>\nfloat wt=uNessieTime*2.5;\n#ifdef USE_INSTANCING\nvec3 ip=instanceMatrix[3].xyz;\ntransformed.x+=0.024*sin(wt+ip.z*5.0);\ntransformed.z+=0.018*cos(wt*0.8+ip.x*8.0);\n#endif");
    };
    sharedWakeMat.customProgramCacheKey=()=>"nessie-wake-gpu";
  }
}
function buildWakeInstanced(THREE,l,w){
  const specs=[];
  const add=(x,z,X,Z,wd)=>{
    const dx=X-x,dz=Z-z,ang=Math.atan2(dx,dz);
    for(let j=0;j<3;j++){
      const t=j/3,T=(j+.68)/3,sx=x+dx*t,sz=z+dz*t,len=Math.hypot(dx*(T-t),dz*(T-t));
      specs.push([sx,sz,ang,wd*(1.2-.35*t),len]);
    }
  };
  for(const s of[-1,1]){add(0,l*.46,s*w*.85,l*.12,.06);add(s*w*.85,l*.12,s*w*.75,-l*.42,.048);add(s*w*.28,-l*.45,s*w*1.6,-l*1.25,.08);add(s*w*.18,-l*.68,s*w*.92,-l*1.52,.045)}
  const inst=new THREE.InstancedMesh(sharedWakeGeo,sharedWakeMat,specs.length);
  const dummy=new THREE.Object3D;
  specs.forEach(([x,z,ang,sw,sl],i)=>{dummy.position.set(x,0,z);dummy.rotation.set(0,ang+Math.PI,0);dummy.scale.set(sw,1,sl);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix)});
  inst.instanceMatrix.needsUpdate=!0;
  inst.position.y=.022;inst.renderOrder=6;
  return inst;
}
function sampleLUT(lut,t,out){
  const f=((t%1)+1)%1*LUT_STEPS,i0=f|0,i1=(i0+1)%LUT_STEPS,frac=f-i0;
  out.x=lut[3*i0]+(lut[3*i1]-lut[3*i0])*frac;
  out.z=lut[3*i0+1]+(lut[3*i1+1]-lut[3*i0+1])*frac;
  let dy=lut[3*i1+2]-lut[3*i0+2];
  if(dy>Math.PI)dy-=Math.PI*2;else if(dy<-Math.PI)dy+=Math.PI*2;
  out.yaw=lut[3*i0+2]+dy*frac;
}
function lerpAngle(a,b,k){
  let d=b-a;
  if(d>Math.PI)d-=Math.PI*2;else if(d<-Math.PI)d+=Math.PI*2;
  return a+d*k;
}
function buildPathLUT(__csShared){
  const pools=__csShared.northPools;if(!pools||!pools.length)return null;
  /* สร้าง LUT เส้นทางว่ายน้ำกลางทะเลสาบเชียงแสนครั้งเดียวตอนเริ่ม เพื่อลดการคำนวณ Curve ต่อเฟรม */
  let best=pools[0],bestArea=0;
  for(const d of pools){const area=(d.maxX-d.minX)*(d.maxZ-d.minZ);if(area>bestArea){bestArea=area;best=d}}
  let cx=0,cz=0;for(const v of best.a){cx+=v.x;cz+=v.z}cx/=best.a.length;cz/=best.a.length;
  const pts=[],N=10;
  for(let i=0;i<N;i++){
    const a=i/N*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);
    let r=0;
    for(let s=.4;s<=12;s+=.4){if(__csShared.pondAt(cx+dx*s,cz+dz*s)===best)r=s;else break}
    const safe=Math.max(1.2,r*.56*(i%2?.92:1.05));
    pts.push(new __csShared.THREE.Vector3(cx+dx*safe,best.waterY,cz+dz*safe));
  }
  const curve=new __csShared.THREE.CatmullRomCurve3(pts,!0,"centripetal",.5);
  const lut=new Float32Array(LUT_STEPS*3),p=new __csShared.THREE.Vector3,tg=new __csShared.THREE.Vector3;
  for(let i=0;i<LUT_STEPS;i++){
    const u=i/LUT_STEPS;curve.getPointAt(u,p);curve.getTangentAt(u,tg);
    lut[3*i]=p.x;lut[3*i+1]=p.z;lut[3*i+2]=Math.atan2(tg.x,tg.z);
  }
  return{lut,waterY:best.waterY};
}
function initNessie(__csShared){
  const THREE=__csShared.THREE,route=buildPathLUT(__csShared);if(!route)return;
  getSharedAssets(__csShared);
  const root=new THREE.Group;
  const lod0=new THREE.Mesh(sharedLod0,sharedBodyMat);
  const lod1=new THREE.Mesh(sharedLod1,sharedBodyMat);lod1.visible=!1;
  const farSp=new THREE.Sprite(sharedFarMat);farSp.scale.set(2.2,1.65,1);farSp.position.set(0,.58,0);farSp.visible=!1;
  const imp=new THREE.Mesh(sharedImpGeo,sharedImpMat);imp.position.set(0,.018,-.18);imp.renderOrder=5;
  const wake=buildWakeInstanced(THREE,2.0,.42);
  /* ตรวจระยะกล้องและคัดกรองนอกกล้องผ่าน onBeforeRender โดยไม่ต้องแก้ไฟล์หลัก */
  const track=(_r,_s,cam)=>{
    if(!nessie)return;
    nessie.seenAt=performance.now();
    const dx=cam.position.x-root.position.x,dy=cam.position.y-root.position.y,dz=cam.position.z-root.position.z;
    nessie.camD2=dx*dx+dy*dy+dz*dz;
  };
  lod0.onBeforeRender=lod1.onBeforeRender=farSp.onBeforeRender=imp.onBeforeRender=track;
  root.add(lod0,lod1,farSp,imp,wake);
  __csShared.scene.add(root);
  const prev={x:0,z:0,yaw:0},curr={x:0,z:0,yaw:0};
  sampleLUT(route.lut,0,prev);sampleLUT(route.lut,.001,curr);
  root.position.set(prev.x,route.waterY,prev.z);root.rotation.y=prev.yaw;
  nessie={root,lod0,lod1,farSp,imp,wake,route,t:0,simAcc:0,seenAt:performance.now(),camD2:900,lod:-1,prev,curr,rx:prev.x,rz:prev.z,ryaw:prev.yaw};
}
export function updateNessie(__csShared,dt){
  if(!nessie){initNessie(__csShared);if(!nessie)return}
  const n=nessie,step=Math.min(.1,Math.max(.001,dt||.04)),now=performance.now();
  /* คัดกรองนอกกล้อง: หากหลุดเฟรมเกิน 180ms หยุดอัปเดต CPU ทันที */
  if(now-n.seenAt>180)return;
  const d2=n.camD2,lvl=__csShared.loadLevel||0;
  /* สลับ LOD 3 ระดับทันทีตามระยะกล้อง (ใกล้ 3D ละเอียด / กลาง 3D ลีน / ไกล Impostor 2 สามเหลี่ยม) */
  const nextLod=d2>3364?2:d2>784?1:0;
  if(nextLod!==n.lod){
    n.lod=nextLod;
    n.lod0.visible=0===nextLod;
    n.lod1.visible=1===nextLod;
    n.farSp.visible=2===nextLod;
    n.wake.visible=nextLod<2;
    n.imp.visible=nextLod<2;
  }
  /* จำกัดจังหวะคำนวณตำแหน่งตามระยะกล้องและ Adaptive Frame Rate (ไม่เกิน 20 Hz ใกล้ / 10 Hz กลาง / 5 Hz ไกล) */
  const simInterval=2===nextLod?.2:1===nextLod?.1:lvl>=2?.08:lvl===1?.066:.05;
  n.simAcc+=step;
  if(n.simAcc>=simInterval){
    const adv=n.simAcc;n.simAcc%=simInterval;
    n.prev.x=n.curr.x;n.prev.z=n.curr.z;n.prev.yaw=n.curr.yaw;
    n.t=(n.t+adv*.0085)%1;
    sampleLUT(n.route.lut,n.t,n.curr);
  }
  /* Frame Interpolation แทรกค่าระหว่างเฟรม + Temporal Smoothing อิง Delta Time ให้ไหลลื่นแม้เฟรมเรตต่ำ */
  const alpha=Math.min(1,n.simAcc/simInterval);
  const ix=n.prev.x+(n.curr.x-n.prev.x)*alpha;
  const iz=n.prev.z+(n.curr.z-n.prev.z)*alpha;
  const iyaw=lerpAngle(n.prev.yaw,n.curr.yaw,alpha);
  const smooth=1-Math.exp(-8.5*step);
  n.rx+=(ix-n.rx)*smooth;
  n.rz+=(iz-n.rz)*smooth;
  n.ryaw=lerpAngle(n.ryaw,iyaw,smooth);
  n.root.position.set(n.rx,n.route.waterY,n.rz);
  n.root.rotation.y=n.ryaw;
}
