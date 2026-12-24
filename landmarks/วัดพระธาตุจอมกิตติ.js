/* แลนด์มาร์ค วัดพระธาตุจอมกิตติ — แม่แบบดีไซน์ Low-Poly และระบบไฟกลางคืนเดียวกับอนุสาวรีย์ช้างงู */
export const CHOM_KITTI_COORD=[100.074120,20.286150];

export default function buildChomKitti(cx,baseY,cz,R,{THREE,clearGroup,group,monumentGlowPts,matMonument,matMonumentOrb,light,hoverables,dtx,getElevationAtXZ,coord}){
  const C=coord||CHOM_KITTI_COORD;
  const rotY=Math.PI*0.36;/* หันบันไดลงเนินไปทางทิศตะวันออกเฉียงเหนือ รอเชื่อมวัดจอมแจ้ง */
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
      if(i===0){
        ref.set(Math.abs(t.y)<.9?0:1,Math.abs(t.y)<.9?1:0,0);
        n.crossVectors(ref,t).normalize();
      }else{
        n.copy(prevN).addScaledVector(t,-prevN.dot(t));
        if(n.lengthSq()<1e-8){ref.set(Math.abs(t.y)<.9?0:1,Math.abs(t.y)<.9?1:0,0);n.crossVectors(ref,t);}
        n.normalize();
      }
      prevN.copy(n);b.crossVectors(t,n).normalize();
      const f=i/steps,rad=Math.max(.002,rFn(f)),ring=[];
      for(let j=0;j<radialSegs;j++){
        const a=j*6.2831853/radialSegs,ca=Math.cos(a)*rad,sa=Math.sin(a)*rad;
        ring.push([cs[i].x+n.x*ca+b.x*sa,cs[i].y+n.y*ca+b.y*sa,cs[i].z+n.z*ca+b.z*sa]);
      }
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
      const p0=cs[0],r0=rings[0];
      for(let j=0;j<radialSegs;j++){const a=r0[j],c0=r0[(j+1)%radialSegs];pushTri(p0.x,p0.y,p0.z,c0[0],c0[1],c0[2],a[0],a[1],a[2],cr,cg,cb);}
      const p1=cs[steps],r1=rings[steps];
      for(let j=0;j<radialSegs;j++){const a=r1[j],c0=r1[(j+1)%radialSegs];pushTri(p1.x,p1.y,p1.z,a[0],a[1],a[2],c0[0],c0[1],c0[2],cr,cg,cb);}
    }
  };

  /* ชุดสีไดโอรามา Low-Poly อบอุ่น กลมกลืนกับแผนที่ */
  const C_BRICK=0xb86442,C_BRICK_D=0x8f4a2e,C_EARTH=0x6f6c5c,C_STONE=0x8d8b82,C_DARK=0x62645e;
  const C_STUCCO=0xc8bfa9,C_TRIM=0xa69d88,C_CLOTH=0xf08018,C_GOLD=0xebb924,C_GOLD_L=0xf8d954;
  const C_ROOF=0xc94d2b,C_ROOF_D=0xa53a1d,C_WOOD=0x5e3422,C_WALL=0xefece4,C_RED=0xc62836;
  const C_NAGA=0xdfd9c8,C_NAGA_S=0x4a7f5d,C_NAGA_G=0xdfb02e;

  /* 1. ฐานเนินลาดฝังลงดิน (ไม่ลอย ไม่เป็นกล่องทื่อ) + ลานอิฐดินเผากะทัดรัด */
  pushGeo(new THREE.CylinderGeometry(1.52*R,1.88*R,0.72*R,4),C_EARTH,0,-0.34*R,-0.12*R,0,Math.PI/4,0,1.25,1,0.95);
  pushGeo(new THREE.BoxGeometry(2.54*R,0.09*R,1.94*R),C_BRICK,0,0.04*R,-0.12*R);
  /* ขอบลานเตี้ย 3 ด้าน + พรมแดงหน้าโบสถ์ */
  pushGeo(new THREE.BoxGeometry(2.58*R,0.11*R,0.08*R),C_STONE,0,0.10*R,-1.06*R);
  pushGeo(new THREE.BoxGeometry(0.08*R,0.11*R,1.98*R),C_STONE,-1.25*R,0.10*R,-0.12*R);
  pushGeo(new THREE.BoxGeometry(0.08*R,0.11*R,1.98*R),C_STONE,1.25*R,0.10*R,-0.12*R);
  pushGeo(new THREE.BoxGeometry(1.10*R,0.02*R,0.22*R),C_RED,0.52*R,0.095*R,0.62*R);

  /* 2. องค์พระธาตุจอมกิตติ (สัดส่วนสูง ~2.38*R เท่าแม่แบบอนุสาวรีย์ช้างงู) */
  const px=-0.56*R,pz=-0.18*R;
  pushGeo(new THREE.BoxGeometry(1.06*R,0.14*R,1.06*R),C_DARK,px,0.14*R,pz);
  pushGeo(new THREE.BoxGeometry(0.86*R,0.11*R,0.86*R),C_STONE,px,0.26*R,pz);
  /* ผ้าห่มสีส้มทองพันรอบฐาน */
  const clothPts=[[.40,.30],[.43,.40],[.40,.50]].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(clothPts,8),C_CLOTH,px,0,pz,0,Math.PI/8);
  /* เรือนธาตุปูนเก่าทรงย่อมุม + ซุ้มจระนำ 4 ทิศ */
  pushGeo(new THREE.BoxGeometry(0.58*R,0.52*R,0.58*R),C_STUCCO,px,0.74*R,pz);
  pushGeo(new THREE.BoxGeometry(0.64*R,0.08*R,0.64*R),C_TRIM,px,1.02*R,pz);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
    pushGeo(new THREE.BoxGeometry(0.18*R,0.32*R,0.06*R),C_TRIM,px+sa*0.30*R,0.72*R,pz+ca*0.30*R,0,a);
    pushGeo(new THREE.ConeGeometry(0.045*R,0.20*R,5),C_GOLD,px+sa*0.31*R,0.70*R,pz+ca*0.31*R);
  }
  /* ยอดเจดีย์หุ้มทองจังโก 8 เหลี่ยม + ฉัตรทอง */
  const chediPts=[
    [.35,1.05],[.31,1.18],[.25,1.22],[.24,1.34],[.19,1.40],
    [.17,1.56],[.12,1.68],[.08,1.90],[.03,2.14],[.01,2.24]
  ].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(chediPts,8),C_GOLD,px,0,pz,0,Math.PI/8);
  pushGeo(new THREE.CylinderGeometry(0.012*R,0.016*R,0.18*R,5),C_GOLD,px,2.30*R,pz);
  pushGeo(new THREE.ConeGeometry(0.055*R,0.08*R,6),C_GOLD_L,px,2.36*R,pz);
  addGlow(px,1.88*R,pz,0.62*R);

  /* โคมดอกบัวตูมโปร่ง 4 มุมรอบฐานพระธาตุ (ลูกไฟซ่อนในกลีบโคมเหมือนช้างงูเป๊ะ ไม่ลอย) */
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+Math.PI/4,lx=px+Math.sin(a)*0.62*R,lz=pz+Math.cos(a)*0.62*R;
    pushGeo(new THREE.BoxGeometry(0.14*R,0.14*R,0.14*R),C_DARK,lx,0.14*R,lz,0,a);
    pushGeo(new THREE.CylinderGeometry(0.022*R,0.030*R,0.42*R,5),C_GOLD,lx,0.40*R,lz);
    for(let p=0;p<4;p++){
      const pa=p*Math.PI/2+a,pc=Math.cos(pa),ps=Math.sin(pa);
      pushTube([
        [lx+ps*0.02*R,0.60*R,lz+pc*0.02*R],
        [lx+ps*0.08*R,0.68*R,lz+pc*0.08*R],
        [lx+ps*0.01*R,0.79*R,lz+pc*0.01*R]
      ],f=>(0.011+0.008*Math.sin(f*Math.PI))*R,3,C_GOLD_L,3,false);
    }
    orbPos.push([lx,0.69*R,lz,0.036*R]);
    addGlow(lx,0.69*R,lz,0.46*R);
  }

 /* 3. โบสถ์ล้านนาขนานข้างพระธาตุ (หันหน้าจั่วออกฝั่งขวา +X หลังคาส้มแดงจั่วสูงลดหลั่น 2 ชั้นตามของจริง) */
  const vx=0.56*R,vz=-0.22*R;
  pushGeo(new THREE.BoxGeometry(1.12*R,0.10*R,0.78*R),C_STONE,vx,0.13*R,vz);
  /* ผนังสีขาว + หน้าต่างแนวยาวฝั่งลานวัด (+Z) + เสามุขหน้าฝั่งขวา (+X) */
  pushGeo(new THREE.BoxGeometry(0.86*R,0.36*R,0.62*R),C_WALL,vx-0.10*R,0.36*R,vz);
  for(const wx of[-0.36,-0.16,0.04,0.24]){
    pushGeo(new THREE.BoxGeometry(0.14*R,0.15*R,0.025*R),C_WOOD,vx+wx*R,0.38*R,vz+0.312*R);
    pushGeo(new THREE.BoxGeometry(0.11*R,0.12*R,0.03*R),C_DARK,vx+wx*R,0.38*R,vz+0.314*R);
  }
  pushGeo(new THREE.BoxGeometry(0.03*R,0.26*R,0.22*R),C_WOOD,vx+0.335*R,0.31*R,vz);
  pushGeo(new THREE.BoxGeometry(0.035*R,0.22*R,0.16*R),C_RED,vx+0.338*R,0.30*R,vz);
  for(const sz of[-0.24,0.24])pushGeo(new THREE.CylinderGeometry(0.024*R,0.028*R,0.36*R,6),C_WALL,vx+0.48*R,0.36*R,vz+sz*R);
  /* หลังคาจั่วล้านนาวางขนานแกน X (rx = -sl ด้านหลัง / +sl ด้านหน้า คว่ำเป็นทรง A ถูกต้อง + หน้าบันขาวกรอบไม้) */
  const addRoof=(rx,ry,rz,len,wid,h,hex)=>{
    const hw=wid*0.5,hl=len*0.5,sl=Math.atan2(h,hw),sw=Math.hypot(hw,h)+0.05*R,ghw=hw*0.88,ghl=hl-0.04*R;
    pushGeo(new THREE.BoxGeometry(len,0.045*R,sw),hex,rx,ry+h*0.5,rz-hw*0.5,-sl);
    pushGeo(new THREE.BoxGeometry(len,0.045*R,sw),hex,rx,ry+h*0.5,rz+hw*0.5,sl);
    /* หน้าบันสีขาว 2 ด้าน + คานไม้แนวนอน */
    cTmp.setHex(C_WALL);
    pushTri(rx+ghl,ry,rz+ghw,rx+ghl,ry,rz-ghw,rx+ghl,ry+h,rz,cTmp.r,cTmp.g,cTmp.b);
    pushTri(rx-ghl,ry,rz-ghw,rx-ghl,ry,rz+ghw,rx-ghl,ry+h,rz,cTmp.r,cTmp.g,cTmp.b);
    for(const s of[-1,1]){
      const gx=rx+s*hl;
      pushGeo(new THREE.BoxGeometry(0.04*R,0.04*R,sw),C_WOOD,gx,ry+h*0.5+0.01*R,rz-hw*0.5,-sl);
      pushGeo(new THREE.BoxGeometry(0.04*R,0.04*R,sw),C_WOOD,gx,ry+h*0.5+0.01*R,rz+hw*0.5,sl);
      pushGeo(new THREE.BoxGeometry(0.03*R,0.03*R,ghw*1.15),C_WOOD,rx+s*(ghl+0.01*R),ry+h*0.42,rz);
      pushTube([[gx,ry+h-0.01*R,rz],[gx+s*0.03*R,ry+h+0.08*R,rz],[gx+s*0.01*R,ry+h+0.17*R,rz]],f=>(0.024-0.016*f)*R,4,C_WOOD,3,true);
    }
    pushGeo(new THREE.BoxGeometry(len+0.04*R,0.045*R,0.045*R),C_WOOD,rx,ry+h+0.01*R,rz);
  };
  addRoof(vx-0.14*R,0.48*R,vz,0.78*R,0.90*R,0.52*R,C_ROOF);
  addRoof(vx+0.34*R,0.44*R,vz,0.44*R,0.80*R,0.44*R,C_ROOF);
  /* โคมไฟใต้ชายคามุขหน้าฝั่งขวา */
  pushGeo(new THREE.ConeGeometry(0.06*R,0.045*R,4),C_WOOD,vx+0.42*R,0.48*R,vz,0,Math.PI/4);
  orbPos.push([vx+0.42*R,0.44*R,vz,0.028*R]);
  addGlow(vx+0.42*R,0.44*R,vz,0.48*R);

  /* 4. บันไดอิฐแดงพญานาค 11 ขั้น (แนบเนินเขาจริง เว้นพื้นที่ด้านล่างรอวัดจอมแจ้ง) */
  const steps=11,stepD=0.22*R,stairW=0.58*R,startZ=0.84*R;
  const nagaL=[],nagaR=[];
  let prevY=0.04*R;
  for(let i=0;i<steps;i++){
    const sz=startZ+(i+0.5)*stepD;
    const wp=toW(0,sz);
    const terrY=typeof getElevationAtXZ==='function'?getElevationAtXZ(wp.x,wp.z)-baseY:-(i+1)*0.09*R;
    const sy=Math.min(prevY-0.04*R,Math.max(terrY+0.05*R,prevY-0.14*R));
    const sh=Math.max(0.18*R,prevY-sy+0.18*R);
    pushGeo(new THREE.BoxGeometry(stairW,sh,stepD*1.1),i%2?C_BRICK:C_BRICK_D,0,sy-sh*0.5+0.08*R,sz);
    [-1,1].forEach(side=>{
      const rx=side*(stairW*0.5+0.09*R);
      pushGeo(new THREE.BoxGeometry(0.16*R,sh+0.16*R,stepD*1.1),C_BRICK_D,rx,sy-sh*0.5+0.16*R,sz);
      const pt=[rx+Math.sin(i*0.65)*0.018*R,sy+0.25*R,sz];
      if(side<0)nagaL.push(pt);else nagaR.push(pt);
    });
    prevY=sy;
  }

  /* ลำตัวและเศียรพญานาคคู่ + เสาโคมหัวจั่ว 2 ต้นที่เชิงบันได (ลูกไฟซ่อนใต้หมวกโคม ไม่ลอย) */
  const footZ=startZ+steps*stepD+0.12*R;
  [[-1,nagaL],[1,nagaR]].forEach(([side,pts])=>{
    const nx=side*(stairW*0.5+0.09*R);
    pushTube(pts,f=>(0.036+0.012*f)*R,5,C_NAGA_S,steps,true);
    pushGeo(new THREE.BoxGeometry(0.20*R,0.28*R,0.24*R),C_BRICK_D,nx,prevY+0.06*R,footZ);
    pushTube([
      [nx,prevY+0.22*R,footZ-0.06*R],
      [nx,prevY+0.39*R,footZ+0.05*R],
      [nx,prevY+0.58*R,footZ+0.02*R],
      [nx,prevY+0.64*R,footZ+0.11*R]
    ],f=>(0.062-0.022*f)*R,5,C_NAGA_S,5,true);
    pushGeo(new THREE.ConeGeometry(0.13*R,0.26*R,5),C_NAGA,nx,prevY+0.58*R,footZ+0.04*R,-0.15);
    pushGeo(new THREE.ConeGeometry(0.06*R,0.20*R,4),C_NAGA_G,nx,prevY+0.74*R,footZ+0.02*R,-0.20);
    /* เสาโคมเตี้ยข้างพญานาค (มีหลังคาโคมครอบลูกไฟ ไม่ลอย) */
    const lx=nx+side*0.20*R;
    pushGeo(new THREE.CylinderGeometry(0.02*R,0.03*R,0.34*R,5),C_DARK,lx,prevY+0.14*R,footZ+0.06*R);
    pushGeo(new THREE.ConeGeometry(0.09*R,0.08*R,4),C_WOOD,lx,prevY+0.39*R,footZ+0.06*R,0,Math.PI/4);
    orbPos.push([lx,prevY+0.33*R,footZ+0.06*R,0.034*R]);
    addGlow(lx,prevY+0.33*R,footZ+0.06*R,0.44*R);
  });

  /* รวมเมชหลักเป็น 1 Draw Call */
  const gMain=new THREE.BufferGeometry();
  gMain.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  gMain.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  gMain.computeVertexNormals();
  const mMain=new THREE.Mesh(gMain,matMonument);
  mMain.position.set(cx,baseY,cz);mMain.rotation.y=rotY;mMain.renderOrder=7;
  mMain.userData={
    name:dtx('วัดพระธาตุจอมกิตติ'),
    typeKey:'typeMonument',
    placeId:'20.286150-100.074120-ck01',
    lat:C[1],
    lng:C[0],
    mapsUrl:`https://www.google.com/maps/search/?api=1&query=${C[1]},${C[0]}`
  };
  if(group)group.add(mMain);
  if(hoverables)hoverables.push(mMain);

  /* รวมดวงไฟในโคมทั้งหมด 6 ดวงเป็น 1 Draw Call (Low-Poly) */
  if(orbPos.length&&matMonumentOrb){
    const oP=[],oBase=new THREE.OctahedronGeometry(1,0).toNonIndexed(),oArr=oBase.attributes.position.array;
    for(const[ox,oy,oz,or]of orbPos)for(let i=0;i<oArr.length;i+=3)oP.push(ox+oArr[i]*or,oy+oArr[i+1]*or,oz+oArr[i+2]*or);
    oBase.dispose();
    const gOrb=new THREE.BufferGeometry();gOrb.setAttribute('position',new THREE.Float32BufferAttribute(oP,3));
    const mOrb=new THREE.Mesh(gOrb,matMonumentOrb);
    mOrb.position.set(cx,baseY,cz);mOrb.rotation.y=rotY;mOrb.renderOrder=8;
    if(group)group.add(mOrb);
  }
  if(light)light.position.set(cx,baseY+3.2*R,cz+0.8*R);
}
