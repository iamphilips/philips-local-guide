/* แลนด์มาร์ค วัดจอมแจ้ง — เจดีย์อิฐแดงโบราณล้านนา + วิหารชมวิวเชียงแสน (แม่แบบ Low-Poly เดียวกับวัดพระธาตุจอมกิตติ) */
export const CHOM_CHAENG_COORD=[100.074980,20.286390];

export default function buildChomChaeng(cx,baseY,cz,R,{THREE,clearGroup,group,monumentGlowPts,matMonument,matMonumentOrb,light,hoverables,dtx,getElevationAtXZ,coord}){
  const C=coord||CHOM_CHAENG_COORD;
  const rotY=Math.PI*0.36;/* จัดแนวขนานเนินดอยเดียวกับวัดพระธาตุจอมกิตติ หันวิหารชมวิวไปทางเมืองเชียงแสน */
  const cosR=Math.cos(rotY),sinR=Math.sin(rotY);
  if(clearGroup&&group)clearGroup(group);

  const pos=[],col=[],orbPos=[],cTmp=new THREE.Color(),m4=new THREE.Matrix4(),qTmp=new THREE.Quaternion(),vTmp=new THREE.Vector3(),sTmp=new THREE.Vector3(),eTmp=new THREE.Euler();
  const toW=(lx,lz)=>({x:cx+lx*cosR+lz*sinR,z:cz-lx*sinR+lz*cosR});
  const addGlow=(lx,ly,lz,r)=>{const w=toW(lx,lz);if(monumentGlowPts)monumentGlowPts.push({x:w.x,y:baseY+ly,z:w.z,r});};
  const pushTri=(ax,ay,az,bx,by,bz,dx,dy,dz,r,g,b)=>{pos.push(ax,ay,az,bx,by,bz,dx,dy,dz);col.push(r,g,b,r,g,b,r,g,b);};
  const pushGeo=(geo,hex,tx=0,ty=0,tz=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
    const ng=geo.index?geo.toNonIndexed():geo;
    eTmp.set(rx,ry,rz);qTmp.setFromEuler(eTmp);vTmp.set(tx,ty,tz);sTmp.set(sx,sy,sz);
    m4.compose(vTmp,qTmp,sTmp);ng.applyMatrix4(m4);
    const pa=ng.attributes.position.array;cTmp.setHex(hex);
    for(let i=0;i<pa.length;i+=3){pos.push(pa[i],pa[i+1],pa[i+2]);col.push(cTmp.r,cTmp.g,cTmp.b);}
    geo.dispose();if(ng!==geo)ng.dispose();
  };
  const pushTube=(pts,rFn,radialSegs,hex,steps=Math.max(pts.length*2-2,6),capEnds=true)=>{
    const curve=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
    const cs=curve.getPoints(steps),rings=[],t=new THREE.Vector3(),n=new THREE.Vector3(),b=new THREE.Vector3(),ref=new THREE.Vector3(),prevN=new THREE.Vector3();
    cTmp.setHex(hex);const cr=cTmp.r,cg=cTmp.g,cb=cTmp.b;
    for(let i=0;i<=steps;i++){
      if(i===0)t.subVectors(cs[1],cs[0]);
      else if(i===steps)t.subVectors(cs[steps],cs[steps-1]);
      else t.subVectors(cs[i+1],cs[i-1]);
      if(t.lengthSq()<1e-10)t.set(0,1,0);t.normalize();
      if(i===0){ref.set(Math.abs(t.y)<.9?0:1,Math.abs(t.y)<.9?1:0,0);n.crossVectors(ref,t).normalize();}
      else{n.copy(prevN).addScaledVector(t,-prevN.dot(t));if(n.lengthSq()<1e-8){ref.set(Math.abs(t.y)<.9?0:1,Math.abs(t.y)<.9?1:0,0);n.crossVectors(ref,t);}n.normalize();}
      prevN.copy(n);b.crossVectors(t,n).normalize();
      const f=i/steps,rad=Math.max(.002,rFn(f)),ring=[];
      for(let j=0;j<radialSegs;j++){const a=j*6.2831853/radialSegs,ca=Math.cos(a)*rad,sa=Math.sin(a)*rad;ring.push([cs[i].x+n.x*ca+b.x*sa,cs[i].y+n.y*ca+b.y*sa,cs[i].z+n.z*ca+b.z*sa]);}
      rings.push(ring);
    }
    for(let i=0;i<steps;i++){
      const rA=rings[i],rB=rings[i+1];
      for(let j=0;j<radialSegs;j++){
        const jn=(j+1)%radialSegs,a=rA[j],c0=rA[jn],d=rB[jn],e=rB[j];
        pushTri(a[0],a[1],a[2],c0[0],c0[1],c0[2],d[0],d[1],d[2],cr,cg,cb);
        pushTri(a[0],a[1],a[2],d[0],d[1],d[2],e[0],e[1],e[2],cr,cg,cb);
      }
    }
    if(capEnds){
      const p0=cs[0],r0=rings[0];for(let j=0;j<radialSegs;j++){const a=r0[j],c0=r0[(j+1)%radialSegs];pushTri(p0.x,p0.y,p0.z,c0[0],c0[1],c0[2],a[0],a[1],a[2],cr,cg,cb);}
      const p1=cs[steps],r1=rings[steps];for(let j=0;j<radialSegs;j++){const a=r1[j],c0=r1[(j+1)%radialSegs];pushTri(p1.x,p1.y,p1.z,a[0],a[1],a[2],c0[0],c0[1],c0[2],cr,cg,cb);}
    }
  };

  /* ชุดสีอิฐโบราณล้านนา (โทนอบอุ่นตัดกับพระธาตุทองจอมกิตติ) */
  const C_BRICK=0xb35c3c,C_BRICK_D=0x884229,C_BRICK_L=0xc97352,C_EARTH=0x6f6c5c,C_STONE=0x8d8b82,C_DARK=0x5d5f59;
  const C_STUCCO=0xc6bca6,C_ROOF=0xb84628,C_WOOD=0x5b3320,C_WALL=0xeee9df,C_GOLD=0xe5b222,C_GOLD_L=0xf6d550;

  /* 1. ฐานเนินลาดฝังดิน + ลานอิฐโบราณ + ขอบกำแพงแก้วเตี้ย + บันไดเชื่อมทางรถ */
  pushGeo(new THREE.CylinderGeometry(1.32*R,1.68*R,0.72*R,4),C_EARTH,0,-0.34*R,0,0,Math.PI/4,0,1.18,1,0.92);
  pushGeo(new THREE.BoxGeometry(2.16*R,0.09*R,1.62*R),C_BRICK_D,0,0.04*R,0);
  pushGeo(new THREE.BoxGeometry(2.02*R,0.04*R,1.48*R),C_BRICK,0,0.09*R,0);
  pushGeo(new THREE.BoxGeometry(2.20*R,0.10*R,0.07*R),C_STONE,0,0.12*R,-0.78*R);
  pushGeo(new THREE.BoxGeometry(0.07*R,0.10*R,1.64*R),C_STONE,1.06*R,0.12*R,0);
  pushGeo(new THREE.BoxGeometry(2.20*R,0.10*R,0.07*R),C_STONE,0,0.12*R,0.78*R);
  /* ทางเดินอิฐเชื่อมลานจอดรถฝั่งตะวันตก (-X) */
  for(let i=0;i<3;i++)pushGeo(new THREE.BoxGeometry(0.24*R,0.07*R,0.52*R),i%2?C_BRICK:C_STONE,-1.18*R-i*0.18*R,0.04*R-i*0.03*R,0.04*R);

  /* 2. เจดีย์วัดจอมแจ้ง — เจดีย์อิฐแดงโบราณทรงปราสาทล้านนา (สูง ~2.12*R) */
  const px=-0.38*R,pz=-0.06*R;
  pushGeo(new THREE.BoxGeometry(0.96*R,0.13*R,0.96*R),C_DARK,px,0.16*R,pz);
  pushGeo(new THREE.BoxGeometry(0.80*R,0.12*R,0.80*R),C_BRICK_D,px,0.28*R,pz);
  pushGeo(new THREE.BoxGeometry(0.66*R,0.10*R,0.66*R),C_BRICK,px,0.39*R,pz);
  /* เรือนธาตุอิฐเก่า + ซุ้มจระนำ 4 ทิศ */
  pushGeo(new THREE.BoxGeometry(0.52*R,0.48*R,0.52*R),C_BRICK,px,0.68*R,pz);
  pushGeo(new THREE.BoxGeometry(0.58*R,0.07*R,0.58*R),C_BRICK_L,px,0.94*R,pz);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
    pushGeo(new THREE.BoxGeometry(0.18*R,0.30*R,0.06*R),C_BRICK_D,px+sa*0.27*R,0.66*R,pz+ca*0.27*R,0,a);
    pushGeo(new THREE.ConeGeometry(0.045*R,0.18*R,5),C_STUCCO,px+sa*0.28*R,0.64*R,pz+ca*0.28*R);
  }
  /* องค์ระฆังและยอดเจดีย์อิฐ 8 เหลี่ยม + ฉัตรทอง */
  const chediPts=[
    [.32,.97],[.28,1.10],[.23,1.16],[.21,1.28],[.17,1.36],
    [.15,1.52],[.10,1.66],[.06,1.86],[.025,2.00]
  ].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(chediPts,8),C_BRICK_L,px,0,pz,0,Math.PI/8);
  pushGeo(new THREE.CylinderGeometry(0.012*R,0.016*R,0.15*R,5),C_GOLD,px,2.06*R,pz);
  pushGeo(new THREE.ConeGeometry(0.048*R,0.07*R,6),C_GOLD_L,px,2.12*R,pz);
  addGlow(px,1.72*R,pz,0.56*R);

  /* โคมไฟหินโบราณ 4 มุมรอบเจดีย์ (ซ่อนลูกไฟใต้หมวกโคม ไม่ลอย) */
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+Math.PI/4,lx=px+Math.sin(a)*0.56*R,lz=pz+Math.cos(a)*0.56*R;
    pushGeo(new THREE.BoxGeometry(0.11*R,0.10*R,0.11*R),C_DARK,lx,0.15*R,lz,0,a);
    pushGeo(new THREE.CylinderGeometry(0.02*R,0.026*R,0.34*R,5),C_STONE,lx,0.36*R,lz);
    pushGeo(new THREE.ConeGeometry(0.085*R,0.075*R,4),C_WOOD,lx,0.58*R,lz,0,a);
    orbPos.push([lx,0.52*R,lz,0.032*R]);
    addGlow(lx,0.52*R,lz,0.42*R);
  }

  /* 3. วิหารเปิดโล่งชมวิวเชียงแสน (ฝั่งขวา +X หลังคาจั่วล้านนาซ้อน 2 ชั้น) */
  const vx=0.52*R,vz=0.02*R;
  pushGeo(new THREE.BoxGeometry(0.84*R,0.10*R,0.72*R),C_STONE,vx,0.14*R,vz);
  pushGeo(new THREE.BoxGeometry(0.24*R,0.10*R,0.28*R),C_BRICK_D,vx-0.20*R,0.24*R,vz);
  pushGeo(new THREE.ConeGeometry(0.075*R,0.24*R,6),C_GOLD,vx-0.20*R,0.39*R,vz);/* พระพุทธรูปประธานองค์ทอง */
  for(const sx of[-0.34,0.0,0.34])for(const sz of[-0.26,0.26])pushGeo(new THREE.CylinderGeometry(0.022*R,0.026*R,0.36*R,6),C_WALL,vx+sx*R,0.36*R,vz+sz*R);
  const addRoof=(rx,ry,rz,len,wid,h,hex)=>{
    const hw=wid*0.5,hl=len*0.5,sl=Math.atan2(h,hw),sw=Math.hypot(hw,h)+0.05*R,ghw=hw*0.86,ghl=hl-0.04*R;
    pushGeo(new THREE.BoxGeometry(len,0.042*R,sw),hex,rx,ry+h*0.5,rz-hw*0.5,-sl);
    pushGeo(new THREE.BoxGeometry(len,0.042*R,sw),hex,rx,ry+h*0.5,rz+hw*0.5,sl);
    cTmp.setHex(C_WALL);
    pushTri(rx+ghl,ry,rz+ghw,rx+ghl,ry,rz-ghw,rx+ghl,ry+h,rz,cTmp.r,cTmp.g,cTmp.b);
    pushTri(rx-ghl,ry,rz-ghw,rx-ghl,ry,rz+ghw,rx-ghl,ry+h,rz,cTmp.r,cTmp.g,cTmp.b);
    for(const s of[-1,1]){
      const gx=rx+s*hl;
      pushGeo(new THREE.BoxGeometry(0.036*R,0.036*R,sw),C_WOOD,gx,ry+h*0.5+0.01*R,rz-hw*0.5,-sl);
      pushGeo(new THREE.BoxGeometry(0.036*R,0.036*R,sw),C_WOOD,gx,ry+h*0.5+0.01*R,rz+hw*0.5,sl);
      pushTube([[gx,ry+h-0.01*R,rz],[gx+s*0.03*R,ry+h+0.07*R,rz],[gx+s*0.01*R,ry+h+0.15*R,rz]],f=>(0.022-0.014*f)*R,4,C_WOOD,3,true);
    }
    pushGeo(new THREE.BoxGeometry(len+0.04*R,0.042*R,0.042*R),C_WOOD,rx,ry+h+0.01*R,rz);
  };
  addRoof(vx-0.06*R,0.50*R,vz,0.72*R,0.82*R,0.42*R,C_ROOF);
  addRoof(vx+0.30*R,0.46*R,vz,0.34*R,0.72*R,0.34*R,C_ROOF);
  /* โคมไฟใต้ชายคาวิหารชมวิว */
  pushGeo(new THREE.ConeGeometry(0.055*R,0.04*R,4),C_WOOD,vx+0.34*R,0.49*R,vz,0,Math.PI/4);
  orbPos.push([vx+0.34*R,0.45*R,vz,0.028*R]);
  addGlow(vx+0.34*R,0.45*R,vz,0.46*R);

  /* รวมเมชหลักเป็น 1 Draw Call */
  const gMain=new THREE.BufferGeometry();
  gMain.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  gMain.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  gMain.computeVertexNormals();
  const mMain=new THREE.Mesh(gMain,matMonument);
  mMain.position.set(cx,baseY,cz);mMain.rotation.y=rotY;mMain.renderOrder=7;
  mMain.userData={
    name:dtx('วัดจอมแจ้ง'),
    typeKey:'typeMonument',
    placeId:'20.286390-100.074980-cj01',
    lat:C[1],
    lng:C[0],
    mapsUrl:`https://www.google.com/maps/search/?api=1&query=${C[1]},${C[0]}`
  };
  if(group)group.add(mMain);
  if(hoverables)hoverables.push(mMain);

  /* รวมดวงไฟในโคมทั้งหมด 5 ดวงเป็น 1 Draw Call */
  if(orbPos.length&&matMonumentOrb){
    const oP=[],oBase=new THREE.OctahedronGeometry(1,0).toNonIndexed(),oArr=oBase.attributes.position.array;
    for(const[ox,oy,oz,or]of orbPos)for(let i=0;i<oArr.length;i+=3)oP.push(ox+oArr[i]*or,oy+oArr[i+1]*or,oz+oArr[i+2]*or);
    oBase.dispose();
    const gOrb=new THREE.BufferGeometry();gOrb.setAttribute('position',new THREE.Float32BufferAttribute(oP,3));
    const mOrb=new THREE.Mesh(gOrb,matMonumentOrb);
    mOrb.position.set(cx,baseY,cz);mOrb.rotation.y=rotY;mOrb.renderOrder=8;
    if(group)group.add(mOrb);
  }
  if(light&&light.position)light.position.set(cx,baseY+2.8*R,cz+0.6*R);
}
