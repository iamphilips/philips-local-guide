import{LIGHTING_LANDMARKS as _LL}from"../core/ระบบแสง.js";
export default function buildChangNguMonument(cx,baseY,cz,R,{THREE,clearGroup,monumentGroup,monumentGlowPts,matMonument,matMonumentOrb,monumentLight,hoverables,dtx,ROUNDABOUT_COORD}){
  clearGroup(monumentGroup);monumentGlowPts.length=0;
  const pos=[],col=[],orbPos=[],cTmp=new THREE.Color(),m4=new THREE.Matrix4(),qTmp=new THREE.Quaternion(),vTmp=new THREE.Vector3(),sTmp=new THREE.Vector3(),eTmp=new THREE.Euler();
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
  const rotY=(x,z,a)=>[x*Math.cos(a)+z*Math.sin(a),-x*Math.sin(a)+z*Math.cos(a)];
  const C_WHITE=0xefece4,C_TRIM=0xd8d4ca,C_IVORY=0xf5edda,C_STONE=0x979e9f,C_DARK=0x6d7578,C_CURB=0xb4b9bc,C_POOL=0x233b3d,C_JET=0xdceae6;

  /* 1. ขอบสระกลมคอนกรีตแบบทึบรอบฐาน + ผิวน้ำสีเข้ม */
  const curbPts=[[.91,-.14],[.89,.075],[.79,.075],[.79,.03]].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(curbPts,16),C_CURB);
  pushGeo(new THREE.CircleGeometry(.81*R,16),C_POOL,0,.042*R,0,-Math.PI/2);

  /* 2. ฐานกำแพงเมืองทรงสี่เหลี่ยมมีใบเสมา + น้ำพุจิ๋ว 4 ด้าน */
  pushGeo(new THREE.BoxGeometry(1.04*R,.16*R,1.04*R),C_STONE,0,.05*R,0);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
    const wx=sa*.50*R,wz=ca*.50*R;
    pushGeo(new THREE.BoxGeometry(.74*R,.07*R,.07*R),C_STONE,wx,.16*R,wz,0,a,0);
    for(const t of[-.22,-.075,.075,.22]){
      const mx=wx+ca*t*R,mz=wz-sa*t*R;
      pushGeo(new THREE.BoxGeometry(.085*R,.06*R,.075*R),C_CURB,mx,.22*R,mz,0,a,0);
    }
    for(const o of[-.14,0,.14]){
      const jx=sa*.67*R+ca*o*R,jz=ca*.67*R-sa*o*R,jh=(o===0?.19:.13)*R;
      pushGeo(new THREE.ConeGeometry(.024*R,jh,4),C_JET,jx,.042*R+jh*.5,jz);
    }
  }

  /* 3. เสาโคมดอกบัวตูมโปร่ง 4 มุม (Low-Poly) */
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+Math.PI/4,px=Math.sin(a)*.70*R,pz=Math.cos(a)*.70*R;
    pushGeo(new THREE.BoxGeometry(.29*R,.24*R,.29*R),C_DARK,px,.07*R,pz,0,a,0);
    pushGeo(new THREE.BoxGeometry(.31*R,.045*R,.31*R),C_STONE,px,.20*R,pz,0,a,0);
    pushGeo(new THREE.BoxGeometry(.23*R,.06*R,.23*R),C_TRIM,px,.25*R,pz,0,a,0);
    pushGeo(new THREE.BoxGeometry(.16*R,.19*R,.16*R),C_WHITE,px,.36*R,pz,0,a,0);
    pushGeo(new THREE.BoxGeometry(.24*R,.055*R,.24*R),C_TRIM,px,.48*R,pz,0,a,0);
    for(let p=0;p<6;p++){
      const pa=p*Math.PI/3+a,pc=Math.cos(pa),ps=Math.sin(pa);
      pushTube([
        [px+ps*.045*R,.50*R,pz+pc*.045*R],
        [px+ps*.155*R,.64*R,pz+pc*.155*R],
        [px+ps*.115*R,.79*R,pz+pc*.115*R],
        [px+ps*.012*R,.91*R,pz+pc*.012*R]
      ],f=>(.016+.018*Math.sin(f*Math.PI))*R,3,p%2?C_WHITE:C_TRIM,3,false);
    }
    pushGeo(new THREE.ConeGeometry(.032*R,.09*R,4),C_WHITE,px,.94*R,pz);
    orbPos.push([px,.66*R,pz,.048*R]);
    monumentGlowPts.push({x:cx+px,y:baseY+.66*R,z:cz+pz,r:_LL.changNguLight.glowRadiusOuter*R});
  }

  /* 4. ฐานกลมรับขดงู + ลำตัวงูขด 3 ชั้น + ปลายหาง (Low-Poly) */
  pushGeo(new THREE.CylinderGeometry(.44*R,.48*R,.28*R,8),C_DARK,0,.10*R,0);
  pushGeo(new THREE.CylinderGeometry(.46*R,.46*R,.04*R,8),C_STONE,0,.23*R,0);
  for(const[mr,tr,yy,hx]of[[.33,.105,.30,C_WHITE],[.29,.095,.42,C_TRIM],[.25,.085,.53,C_WHITE]]){
    pushGeo(new THREE.TorusGeometry(mr*R,tr*R,4,10),hx,0,yy*R,0,Math.PI/2,0,0,1,1,.72);
  }
  pushTube([[-.16*R,.29*R,.39*R],[0,.28*R,.43*R],[.16*R,.27*R,.40*R],[.25*R,.26*R,.34*R]],f=>(.055-.035*f)*R,4,C_WHITE,4,true);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+Math.PI/4;
    pushGeo(new THREE.OctahedronGeometry(.052*R,0),C_TRIM,Math.sin(a)*.41*R,.27*R,Math.cos(a)*.41*R);
  }

  /* 5. ลำตัวกระเปาะ 4 พู + คอระฆัง + แถบรัดเอว */
  /* 5. ลำตัวกระเปาะ 4 พู + คอระฆัง (ต่อขึ้นรับหัวช้างกันลอย) + แถบรัดเอว */
  const bellyPts=[[.25,.53],[.33,.70],[.36,.86],[.35,1.00],[.27,1.15],[.22,1.28],[.21,1.42],[.22,1.58]].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(bellyPts,12),C_WHITE);
  pushGeo(new THREE.CylinderGeometry(.22*R,.22*R,.34*R,10),C_WHITE,0,1.47*R,0);
  pushGeo(new THREE.TorusGeometry(.225*R,.032*R,4,10),C_TRIM,0,1.39*R,0,Math.PI/2,0,0,1,1,.68);
  pushGeo(new THREE.TorusGeometry(.355*R,.028*R,5,12),C_TRIM,0,.90*R,0,Math.PI/2,0,0,1,1,.68);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
    pushGeo(new THREE.IcosahedronGeometry(.14*R,0),k%2?C_TRIM:C_WHITE,sa*.24*R,.84*R,ca*.24*R,0,a,0,.9,1.25,.82);
    pushGeo(new THREE.BoxGeometry(.09*R,.07*R,.06*R),C_TRIM,sa*.37*R,.90*R,ca*.37*R,0,a,0);
  }

  /* 6. หัวช้าง 4 ทิศ (งวงยกโค้งรูปตัว S + งาสีงาช้าง + ใบหู แบบ Low-Poly) */
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
    const toW=(lx,ly,lz)=>{const[rx,rz]=rotY(lx,lz,a);return[rx*R,ly*R,rz*R];};
    pushGeo(new THREE.IcosahedronGeometry(.13*R,0),C_WHITE,sa*.23*R,1.56*R,ca*.23*R,0,a,0,.95,1.08,.96);
    pushGeo(new THREE.OctahedronGeometry(.095*R,0),C_WHITE,sa*.21*R,1.66*R,ca*.21*R,0,a,0,1.05,.8,.85);
    for(const side of[-1,1]){
      const[ex,ey,ez]=toW(side*.16,1.55,.15);
      pushGeo(new THREE.BoxGeometry(.13*R,.23*R,.035*R),C_TRIM,ex,ey,ez,0,a+side*.32,side*-.12);
    }
    pushTube([
      toW(0,1.50,.29),toW(0,1.44,.39),toW(0,1.44,.48),
      toW(0,1.54,.54),toW(0,1.68,.54),toW(0,1.80,.49),toW(0,1.84,.55)
    ],f=>(.068-.044*f)*R,4,C_WHITE,6,true);
    for(const side of[-1,1]){
      pushTube([
        toW(side*.066,1.46,.28),toW(side*.088,1.43,.40),toW(side*.095,1.46,.52)
      ],f=>(.020-.015*f)*R,3,C_IVORY,2,true);
    }
    const a2=a+Math.PI/4;
    pushTube([
      [Math.sin(a2)*.18*R,1.66*R,Math.cos(a2)*.18*R],
      [Math.sin(a2)*.23*R,1.76*R,Math.cos(a2)*.23*R],
      [Math.sin(a2)*.19*R,1.84*R,Math.cos(a2)*.19*R]
    ],f=>(.026-.018*f)*R,3,C_TRIM,2,true);
  }

  /* 7. ฐานและยอดดอกบัวตูมสีขาว */
  pushGeo(new THREE.CylinderGeometry(.105*R,.13*R,.22*R,8),C_TRIM,0,1.74*R,0);
  pushGeo(new THREE.CylinderGeometry(.12*R,.095*R,.05*R,8),C_WHITE,0,1.85*R,0);
  const spirePts=[[.06,1.86],[.112,1.94],[.106,2.03],[.068,2.14],[.025,2.23],[.002,2.29]].map(([rr,yy])=>new THREE.Vector2(rr*R,yy*R));
  pushGeo(new THREE.LatheGeometry(spirePts,10),C_WHITE);
  monumentGlowPts.push({x:cx,y:baseY+2.04*R,z:cz,r:_LL.changNguLight.glowRadiusSpire*R});

  /* รวมเมชหลักเป็น 1 Draw Call */
  const gMain=new THREE.BufferGeometry();
  gMain.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  gMain.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  gMain.computeVertexNormals();
  const mMain=new THREE.Mesh(gMain,matMonument);
  mMain.position.set(cx,baseY,cz);mMain.renderOrder=7;
  mMain.userData={
    name:dtx('อนุสาวรีย์ช้างงู (วงเวียนนครเชียงแสน)'),
    typeKey:'typeMonument',
    placeId:'20.269250-100.076900-fa58',
    lat:ROUNDABOUT_COORD[1],
    lng:ROUNDABOUT_COORD[0],
    mapsUrl:`https://www.google.com/maps/search/?api=1&query=${ROUNDABOUT_COORD[1]},${ROUNDABOUT_COORD[0]}`
  };
  monumentGroup.add(mMain);hoverables.push(mMain);

  /* รวมดวงไฟในโคม 4 มุมเป็น 1 Draw Call (Low-Poly) */
  const oP=[],oBase=new THREE.OctahedronGeometry(1,0).toNonIndexed(),oArr=oBase.attributes.position.array;
  for(const[ox,oy,oz,or]of orbPos)for(let i=0;i<oArr.length;i+=3)oP.push(ox+oArr[i]*or,oy+oArr[i+1]*or,oz+oArr[i+2]*or);
  oBase.dispose();
  const gOrb=new THREE.BufferGeometry();gOrb.setAttribute('position',new THREE.Float32BufferAttribute(oP,3));
  const mOrb=new THREE.Mesh(gOrb,matMonumentOrb);mOrb.position.set(cx,baseY,cz);mOrb.renderOrder=8;
  monumentGroup.add(mOrb);
  monumentLight.position.set(cx,baseY+3.4*R,cz+1.4*R);
}
