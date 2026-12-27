/* ภูเขาเป็นส่วนต่อเนื่องของพื้นดินเดิม ไม่สร้างฉากหรือแสงใหม่ */
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};export function distantRelief(x,z,outside){const r=Math.max(Math.abs(x),Math.abs(z));if(r<142||outside<=0)return 0;const f=smooth(145,235,r)*smooth(0,25,outside),ridge=.5+.5*Math.sin(.032*x+.019*z+1.7)*Math.cos(.028*z-.013*x);return f*(.65+2.1*ridge*ridge)}
/* ป่ารอบนอก: ตำแหน่งคงที่ตามพื้นที่ กลุ่มป่าโปร่งสลับแนวหนาแน่น ไม่สร้างโมเดลเต็มหรือสลับเมชขณะหมุนกล้อง */
export function addDistantForest(r,emit,occupied=()=>false){
 let seed=9157;const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296,limit=.5*r.OUTER_EXTENT-9,w=r.getWaterY(),scale=r.BASE_MAX_HEIGHT*r.state.heightScale;
 const anchors=[],stats={old:0,mid:0,far:0,horizon:0,west:0,east:0},farms=[...r.farmPlots,...r.extraPlots,...(r.lakeFarmPlots||[]),...(r.treeGroup.userData.remoteFarmPlots||[])],inFarm=(x,z)=>farms.some(([k,cx,cz,w,h,a])=>{const dx=x-cx,dz=z-cz,c=Math.cos(a),s=Math.sin(a);return Math.abs(dx*c+dz*s)<w*(k==="rubber"||k==="fruit"?1:1.65)*.5+1.2&&Math.abs(-dx*s+dz*c)<h*(k==="rubber"||k==="fruit"?1:.78)*.5+1.2});
 const dry=(x,z,pad)=>{const h=r.sampleRepairedTerrain(x,z)*scale,q=r.ditchInfo(x,z);if(h<w+.65||q&&q.d<.5*q.width+pad||r.isNearRoad(x,z,pad)||r.sandbarMask(x,z)||r.detailBlocked(x,z))return null;const y=r.surfaceGroundAt?.(x,z)??h;return y>w+.55?y:null};
 // ใช้ค่า seed และตำแหน่งฐานเดิมเพื่อวัดความหนาแน่นเทียบต้นไม้เดิมได้จริง
 for(let z=-limit;z<=limit;z+=7.8)for(let x=-limit;x<=limit;x+=7.8){const a=x+6*(rand()-.5),b=z+6*(rand()-.5),d=Math.max(Math.abs(a),Math.abs(b));if(d<144||d>limit||rand()>.78*smooth(144,174,d))continue;const h=r.sampleRepairedTerrain(a,b)*scale,q=r.ditchInfo(a,b);if(h<w+.65||q&&q.d<.5*q.width+2.8||r.isNearRoad(a,b,2)||r.sandbarMask(a,b))continue;const y=r.surfaceGroundAt?.(a,b)??h;if(y<w+.55)continue;const s=1.2+1.05*rand(),a2=6.28*rand(),c=[2707001,3234108,3760196][Math.floor(3*rand())];anchors.push([a,b,s,a2,c]);}
 stats.old=anchors.length;seed=73381;
 const cells=new Map,free=(x,z)=>{const X=Math.floor(x/2),Z=Math.floor(z/2);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const p of cells.get((X+i)+","+(Z+j))||[])if((p[0]-x)**2+(p[1]-z)**2<3.2)return false;return !occupied(x,z)},mark=(x,z)=>{const k=Math.floor(x/2)+","+Math.floor(z/2);if(!cells.has(k))cells.set(k,[]);cells.get(k).push([x,z])};
 const pal=[0x31563b,0x3e6946,0x496f42,0x5d7848,0x6c813e,0x54734c];
 const plant=(x,z,level,s,minD=118)=>{const d=Math.max(Math.abs(x),Math.abs(z));if(d<minD||d>limit||!free(x,z)||inFarm(x,z))return false;const y=dry(x,z,2.1);if(y===null)return false;const r0=rand(),width=s*(.95+.55*r0),height=s*(1.35+.65*rand());emit(x,y,z,width,height,rand()*Math.PI,pal[Math.floor(rand()*pal.length)],level);mark(x,z);stats[level]++;stats[x<0?"west":"east"]++;return true};
 // เพิ่มกลุ่มต้นไม้ตามแนวลาดเขา และเก็บช่องเปิดระหว่างป่า/เกษตร
 for(const [x,z,s] of anchors){const d=Math.max(Math.abs(x),Math.abs(z)),level=d>194?"horizon":"far",density=.5+.5*Math.sin(x*.071+z*.039)*Math.cos(z*.083-x*.052),n=3+Math.floor(density*3);let count=0;for(let j=0;j<24&&count<n;j++){const a=rand()*Math.PI*2,rr=j===0?0:5.2*Math.sqrt(rand()),xx=x+Math.cos(a)*rr,zz=z+Math.sin(a)*rr;if(plant(xx,zz,level,s*(.76+.25*rand())))count++}}
 // แนวเชื่อมป่ากลางกับภูเขา: ใช้เรือนยอดสามมิติอย่างง่าย ไม่ใช้เงาภาพใกล้กล้อง
 for(let z=-144;z<=144;z+=5.8)for(let x=-144;x<=144;x+=5.8){const xx=x+4*(rand()-.5),zz=z+4*(rand()-.5),d=Math.max(Math.abs(xx),Math.abs(zz));if(d<118||d>=144||rand()>.38*(.55+.45*Math.sin(xx*.1+zz*.07)**2))continue;plant(xx,zz,"mid",.72+.45*rand())}
 // เสริมเฉพาะ LOD ระยะกลาง: หลังทะเลสาบไปเชิงเขาและแนวเชื่อมทั้งสองฝั่ง ใช้เมชต้นไม้เดิม
 seed=96241;const fill=(x0,x1,z0,z1,want,minD)=>{let n=0;for(let j=0;j<want*55&&n<want;j++){const x=x0+(x1-x0)*rand(),z=z0+(z1-z0)*rand(),d=Math.max(Math.abs(x),Math.abs(z));if(d>172||rand()>.68+.24*Math.sin(x*.13+z*.07)*Math.cos(z*.14))continue;if(plant(x,z,"mid",.74+.45*rand(),minD))n++}return n};
 const lake=fill(-172,-105,24,102,160,100),west=fill(-170,-105,-117,24,125,100),east=fill(105,170,-117,117,125,100),north=fill(-105,105,-170,-118,55,118),south=fill(-105,105,118,170,55,118);stats.midAdded=lake+west+east+north+south;stats.lakeMidAdded=lake;
 return stats;
}
