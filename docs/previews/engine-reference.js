const $=s=>document.querySelector(s);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3=THREE.Vector3,D2R=Math.PI/180,UP=new V3(0,1,0);
const R=new THREE.WebGLRenderer({canvas:$('#c'),antialias:false});
const DPR=Math.min(devicePixelRatio,2);R.setPixelRatio(DPR);R.outputEncoding=THREE.sRGBEncoding;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
const S=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(55,1,.05,1500);cam.position.set(0,14,44);
const ctl=new THREE.OrbitControls(cam,R.domElement);ctl.enableDamping=true;ctl.enablePan=false;ctl.minDistance=12;ctl.maxDistance=110;ctl.enabled=false;
const amb=new THREE.AmbientLight(0xbfd6d2,.6);S.add(amb);
const sunL=new THREE.DirectionalLight(0xfff1d8,.8);sunL.castShadow=true;sunL.shadow.mapSize.set(2048,2048);
Object.assign(sunL.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:60});sunL.shadow.bias=-.0006;sunL.shadow.normalBias=.03;S.add(sunL);S.add(sunL.target);
S.fog=new THREE.Fog(0x5ec4c0,1000,2000);
// ---------- time of day: night (default) and morning ----------
const TOD={
 night:{sky:0x1d2a45,space:0x070a14,amb:[0x5b6f9c,.58],sun:[0x9fb4ff,.34],win:0xffc66e,lamp:1,ink:[.04,.06,.11]},
 morning:{sky:0x5ec4c0,space:0x081018,amb:[0xc4d9d3,.62],sun:[0xfff0d6,.82],win:0x26323a,lamp:0,ink:[.12,.15,.17]}};
let tod='night';const ENVK={sky:new THREE.Color(),space:new THREE.Color(),amb:new THREE.Color(),sun:new THREE.Color(),ai:.6,si:.8,lamp:1,ink:new V3()};
const WINM=new THREE.MeshBasicMaterial({color:0xffc66e});const LAMPM=new THREE.MeshBasicMaterial({color:0xffe2a6});
const GLOWS=[],PLIGHTS=[];
function applyTod(snap){const t=TOD[tod],k=snap?1:.06;
 ENVK.sky.lerp(new THREE.Color(t.sky),k);ENVK.space.lerp(new THREE.Color(t.space),k);ENVK.amb.lerp(new THREE.Color(t.amb[0]),k);ENVK.sun.lerp(new THREE.Color(t.sun[0]),k);
 ENVK.ai=lerp(ENVK.ai,t.amb[1],k);ENVK.si=lerp(ENVK.si,t.sun[1],k);ENVK.lamp=lerp(ENVK.lamp,t.lamp,k);ENVK.ink.lerp(new V3(...t.ink),k);
 WINM.color.lerp(new THREE.Color(t.win),k);LAMPM.color.lerp(new THREE.Color(t.lamp?0xffe2a6:0xd9d4c4),k);
 GLOWS.forEach(g=>g.material.opacity=ENVK.lamp*.55);PLIGHTS.forEach(p=>p.intensity=ENVK.lamp*p.userData.i)}

// ---------- helpers ----------
const hash=(x,y,z)=>{const h=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return h-Math.floor(h)};
const sm=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function vn(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),fx=sm(x-X),fy=sm(y-Y),fz=sm(z-Z),v=(i,j,k)=>hash(X+i,Y+j,Z+k);
 return lerp(lerp(lerp(v(0,0,0),v(1,0,0),fx),lerp(v(0,1,0),v(1,1,0),fx),fy),lerp(lerp(v(0,0,1),v(1,0,1),fx),lerp(v(0,1,1),v(1,1,1),fx),fy),fz)}
const fbm=(x,y,z,o=3)=>{let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vn(x*f,y*f,z*f);f*=2;a*=.5}return s};
const latOf=v=>Math.asin(clamp(v.y,-1,1))/D2R,lonOf=v=>Math.atan2(-v.z,v.x)/D2R;
const unit=(lat,lon)=>{const la=lat*D2R,lo=lon*D2R;return new V3(Math.cos(la)*Math.cos(lo),Math.sin(la),-Math.cos(la)*Math.sin(lo))};
const angDeg=(a,b)=>a.angleTo(b)/D2R;const lonD=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
let SEED=1;const rnd=()=>{SEED=(SEED*16807)%2147483647;return (SEED-1)/2147483646};const pick=a=>a[(rnd()*a.length)|0];

// ---------- stars ----------
const STARS=(()=>{const g=new THREE.BufferGeometry(),n=2600,a=new Float32Array(n*3);
 for(let i=0;i<n;i++){const v=new V3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(300+Math.random()*300);a.set([v.x,v.y,v.z],i*3)}
 g.setAttribute('position',new THREE.BufferAttribute(a,3));const p=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.4,sizeAttenuation:false,transparent:true,fog:false}));S.add(p);return p})();

// ---------- cel materials & primitives ----------
const GRAD=(()=>{const d=new Uint8Array([95,95,95,255,255,255]);const t=new THREE.DataTexture(d,2,1,THREE.RGBFormat);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t})();
const MC={};const mat=c=>MC[c]||(MC[c]=new THREE.MeshToonMaterial({color:c,gradientMap:GRAD}));
const M=c=>typeof c==='object'?c:mat(c);
const mesh=(g,m,p)=>{const k=new THREE.Mesh(g,M(m));k.castShadow=k.receiveShadow=true;if(p)p.add(k);return k};
const G=p=>{const g=new THREE.Group();if(p)p.add(g);return g};
const B=(w,h,d,c,x=0,y=0,z=0,p)=>{const k=mesh(new THREE.BoxGeometry(w,h,d),c,p);k.position.set(x,y+h/2,z);return k};
const Cy=(rt,rb,h,c,x=0,y=0,z=0,p,s=10)=>{const k=mesh(new THREE.CylinderGeometry(rt,rb,h,s),c,p);k.position.set(x,y+h/2,z);return k};
const Co=(r,h,c,x=0,y=0,z=0,p,s=8)=>{const k=mesh(new THREE.ConeGeometry(r,h,s),c,p);k.position.set(x,y+h/2,z);return k};
const Sp=(r,c,x=0,y=0,z=0,p,d=2)=>{const k=mesh(new THREE.IcosahedronGeometry(r,d),c,p);k.position.set(x,y,z);return k};
const dyn=g=>{g.userData.dyn=true;return g};
const NOPASS=[];const nopass=o=>{NOPASS.push(o);return o};
// skinned meshes: drawn into the ink normal pass with their own skinned normal material (layer 2)
const SKN=[];const skinnedInk=o=>{o.userData.nm=new THREE.MeshNormalMaterial({skinning:true});o.layers.enable(2);SKN.push(o);NOPASS.push(o);return o};
function glow(p,r=.6,x=0,y=.02,z=0){const m=new THREE.Mesh(new THREE.CircleGeometry(r,20),new THREE.MeshBasicMaterial({color:0xffc977,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending}));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);p.add(m);GLOWS.push(m);nopass(m);return m}

// ---------- world text (supports Gujarati) ----------
function txt(lines,o={}){
 const w=o.pw||512,h=o.ph||256,cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');
 if(o.bg!==null){g.fillStyle=o.bg||'#e7e1cf';g.fillRect(0,0,w,h);g.strokeStyle=o.edge||'#2b3236';g.lineWidth=Math.max(4,h*.04);g.strokeRect(g.lineWidth/2,g.lineWidth/2,w-g.lineWidth,h-g.lineWidth)}
 if(o.draw)o.draw(g,w,h);
 const L=Array.isArray(lines)?lines:[lines];g.textAlign='center';g.textBaseline='middle';
 const big=o.size||Math.round(h*.42),small=Math.round(big*.5),gap=big*.18;const tot=big+(L.length-1)*(small+gap);let y=(o.ty||h/2)-tot/2+big/2;
 L.forEach((t,i)=>{if(!t)return;g.font=`${i?600:700} ${i?small:big}px "Noto Sans Gujarati","Space Grotesk",system-ui,sans-serif`;g.fillStyle=i?(o.sub||'#3b4a4f'):(o.fg||'#2b8a7e');g.fillText(t,w/2,y,w-30);y+=(i?small:big)/2+gap+small/2});
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t}
function sign(lines,w,h,o={},p){const g=G(p),inner=G(g);inner.position.y=(o.post||0)+h/2;
 const pw=o.pw||Math.round(Math.min(1024,320*w/h)),ph=Math.round(pw*h/w);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:txt(lines,Object.assign({},o,{pw,ph}))}));face.position.z=(o.depth||.05)/2+.004;inner.add(face);
 B(w+.04,h+.04,o.depth||.05,o.frame||0xcfc9b6,0,-(h+.04)/2,0,inner);
 if(o.post){B(.04,o.post,.04,0x4a5257,-w*.35,0,0,g);if(w>.5)B(.04,o.post,.04,0x4a5257,w*.35,0,0,g)}return g}

// ---------- tiny world ----------
function world(radius,colorFn,parent=S,detail=5){
 const g=G(parent),geo=new THREE.IcosahedronGeometry(radius,detail),pos=geo.attributes.position,col=new Float32Array(pos.count*3),v=new V3(),c=new THREE.Color();
 for(let f=0;f<pos.count;f+=3){v.set(0,0,0);for(let k=0;k<3;k++)v.add(new V3().fromBufferAttribute(pos,f+k));v.normalize();c.set(colorFn(v,latOf(v),lonOf(v)));for(let k=0;k<3;k++)col.set([c.r,c.g,c.b],(f+k)*3)}
 geo.setAttribute('color',new THREE.BufferAttribute(col,3));
 const m=new THREE.Mesh(geo,new THREE.MeshToonMaterial({vertexColors:true,gradientMap:GRAD}));m.receiveShadow=true;g.add(m);
 const W={g,r:radius,mesh:m,colorFn,cols:[]};
 W.surf=(lat,lon,h=0)=>unit(lat,lon).multiplyScalar(radius+h);
 W.orient=(o,n,faceV)=>{const f=(faceV||n.clone().add(new V3(0,-1,0).projectOnPlane(n).normalize())).clone().sub(n).projectOnPlane(n);
   if(f.lengthSq()<1e-8)f.set(1,0,0).projectOnPlane(n);f.normalize();o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n,f),n,f))};
 W.put=(o,lat,lon,opt={})=>{const n=unit(lat,lon);o.position.copy(n).multiplyScalar(radius+(opt.h||0)-.02);
   W.orient(o,n,opt.face?unit(opt.face[0],opt.face[1]):null);if(opt.yaw)o.rotateY(opt.yaw*D2R);g.add(o);return o};
 W.grass=(n=1500,test)=>{const geo2=new THREE.ConeGeometry(.03,.14,3);geo2.translate(0,.07,0);const im=new THREE.InstancedMesh(geo2,mat(0x5f9e55),n);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new V3();let k=0;
  for(let i=0;i<n*8&&k<n;i++){const u=new V3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();
   if(!(test?test(u,latOf(u),lonOf(u)):(()=>{const cc=new THREE.Color(colorFn(u,latOf(u),lonOf(u)));return cc.g>cc.r*1.12&&cc.g>cc.b*1.12})()))continue;
   q.setFromUnitVectors(UP,u);q.multiply(new THREE.Quaternion().setFromAxisAngle(UP,Math.random()*6));const sc=.7+Math.random()*.9;s.set(sc,sc,sc);m4.compose(u.clone().multiplyScalar(radius-.01),q,s);im.setMatrixAt(k++,m4)}
  im.count=k;g.add(im);return im};
 W.bake=()=>bakeW(W);
 return W}

function bakeW(W){const g=W.g,m=W.mesh;g.updateMatrixWorld(true);
  g.children.forEach(c=>{if(!c.isGroup||c.userData.dyn||c.userData.nocol)return;let dd=false;c.traverse(o=>{if(o.userData.dyn)dd=true});if(dd)return;const ci=new THREE.Matrix4().copy(c.matrixWorld).invert(),bx=new THREE.Box3();
   c.traverse(o=>{if(!o.isMesh||!o.geometry)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();bx.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(ci,o.matrixWorld)))});
   const sz=bx.getSize(new V3());if(sz.y>.7&&Math.max(sz.x,sz.z)>.6&&bx.min.y<.3){c.updateMatrix();W.cols.push({inv:c.matrix.clone().invert(),box:bx,p:c.position.clone()})}});
  const inv=new THREE.Matrix4().copy(g.matrixWorld).invert(),buckets=new Map(),kill=[];
  g.traverse(o=>{if(!o.isMesh||o===m||o.isInstancedMesh)return;let p=o;while(p&&p!==g){if(p.userData.dyn)return;p=p.parent}
   const mt=o.material;if(Array.isArray(mt)||!(mt.isMeshToonMaterial||mt===WINM||mt===LAMPM)||mt.vertexColors)return;
   const geo3=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();['uv','uv2'].forEach(a=>geo3.deleteAttribute(a));
   geo3.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(!buckets.has(mt))buckets.set(mt,[]);buckets.get(mt).push(geo3);kill.push(o)});
  kill.forEach(o=>o.parent.remove(o));
  buckets.forEach((arr,mt)=>{const mg=THREE.BufferGeometryUtils.mergeBufferGeometries(arr);if(!mg)return;const mm=new THREE.Mesh(mg,mt);mm.castShadow=mt.isMeshToonMaterial;mm.receiveShadow=true;g.add(mm)})}
// flat / arbitrary-shape worlds
function pathWorld(r,o={}){const W={g:G(o.parent||S),r,cols:[],mesh:null,noSky:!!o.noSky};
 W.at=(obj,x,y,z,yaw=0)=>{obj.position.set(x,y,z);obj.rotation.set(0,yaw*D2R,0);W.g.add(obj);return obj};
 W.atN=(obj,p,n,fwd)=>{n=n.clone().normalize();let f=(fwd||new V3(0,0,1)).clone().projectOnPlane(n);if(f.lengthSq()<1e-6)f=new V3(1,0,0).projectOnPlane(n);f.normalize();obj.position.copy(p);obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n,f),n,f));W.g.add(obj);return obj};
 W.bake=()=>bakeW(W);return W}

// ---------- anime-style characters ----------
const HAIRS=[0x1d1a22,0x3a2a22,0x5a3a2a,0x23262e,0x6a5a52];const SKINS=[0xc68a62,0xb57a54,0xd9a07a,0xa86c48,0xe0b08c];
const TOPS=[0xc4564a,0x4f9c95,0xdcaa3e,0x7a8fb8,0xe7e1cf,0x8a5a8a,0x5a8a5a,0xd98a6a];const BOTS=[0x2b3236,0x4a5a6a,0x6b5a4a,0x2f3a52,0x8a8a7a];
function person(o={}){const g=G(),skin=o.skin||pick(SKINS),top=o.top||pick(TOPS),bot=o.bot||pick(BOTS),hair=o.hair||pick(HAIRS),shoe=o.shoe||0xf2efe6;
 const legL=G(g),legR=G(g);legL.position.set(-.08,.42,0);legR.position.set(.08,.42,0);
 B(.1,.38,.11,bot,0,-.4,0,legL);B(.1,.38,.11,bot,0,-.4,0,legR);
 B(.13,.09,.2,shoe,0,-.42,.03,legL);B(.13,.09,.2,shoe,0,-.42,.03,legR);B(.13,.025,.2,o.sole||0xc4564a,0,-.42,.03,legL);B(.13,.025,.2,o.sole||0xc4564a,0,-.42,.03,legR);
 const body=G(g);body.position.y=.4;
 if(o.dress){Cy(.17,.26,.5,top,0,0,0,body,8)}else{Cy(.18,.21,.46,top,0,0,0,body,8);B(.38,.06,.22,top,0,.0,0,body)}
 if(o.stripe)B(.38,.04,.23,o.stripe,0,.34,0,body);if(o.collar)B(.22,.05,.2,o.collar,0,.43,.03,body);
 if(o.bag){B(.22,.26,.09,o.bag,0,.1,-.19,body);B(.04,.42,.03,o.bag,.1,.08,.0,body).rotation.z=.5}
 const armL=G(body),armR=G(body);armL.position.set(-.22,.42,0);armR.position.set(.22,.42,0);
 B(.09,.36,.1,top,0,-.36,0,armL);B(.09,.36,.1,top,0,-.36,0,armR);Sp(.05,skin,0,-.4,0,armL,1);Sp(.05,skin,0,-.4,0,armR,1);
 const head=G(body);head.position.y=.72;Sp(.24,skin,0,0,0,head,2);
 // anime eyes + hair
 [-.085,.085].forEach(x=>{const e=B(.05,.085,.02,0x1d1a22,x,-.03,.225,head);e.userData.eye=1});B(.06,.012,.02,0x8a4a3a,0,-.13,.22,head);
 const hs=o.hairStyle||pick(['bob','spiky','short','long']);const hm=hair;
 const cap=Sp(.26,hm,0,.06,-.03,head,2);cap.scale.set(1.02,.85,1);
 if(hs==='spiky'){for(let i=0;i<7;i++){const s=Co(.07,.22,hm,0,0,0,head,5);const a=i/7*Math.PI*2;s.position.set(Math.sin(a)*.17,.2+Math.cos(a)*.03,Math.cos(a)*.12-.04);s.rotation.set(Math.cos(a)*.9,0,-Math.sin(a)*.9)}}
 if(hs==='bob'||hs==='long'){B(.48,hs==='long'?.5:.3,.3,hm,0,hs==='long'?-.4:-.17,-.1,head)}
 for(let i=-2;i<=2;i++){const f=Co(.06,.16,hm,i*.07,.1,.2,head,4);f.rotation.x=Math.PI*.9;}
 if(o.capHat){Cy(.27,.27,.08,o.capHat,0,.17,0,head,12);B(.24,.03,.18,o.capHat,0,.18,.2,head);if(o.tassel)B(.02,.16,.02,o.tassel,.18,.05,.0,head)}
 if(o.item)armR.add(o.item);
 g.userData={legL,legR,armL,armR,body,head,t:Math.random()*9,wave:false,type:false,cup:false};g.scale.setScalar(o.s||.5);dyn(g);return g}
function animPerson(p,dt,moving,bounce=0){const u=p.userData;u.t+=dt*(moving?10:2.2);
 const a=moving?Math.sin(u.t)*.65:0;u.legL.rotation.x=a;u.legR.rotation.x=-a;u.armL.rotation.x=-a*.7;u.armR.rotation.x=u.wave?0:a*.7;
 u.armR.rotation.z=u.wave?2.7+Math.sin(u.t*3)*.3:0;u.body.position.y=.4+(moving?Math.abs(Math.sin(u.t))*.035:Math.sin(u.t*1.3)*.008)+bounce*Math.abs(Math.sin(u.t*.5))*.4;
 if(u.cup&&!moving)u.armR.rotation.x=-1.25+Math.max(0,Math.sin(u.t*.7))*.6;
if(u.body&&u.by!=null)u.body.position.y=u.by+(moving?Math.abs(Math.sin(u.t))*.035:0);
 if(u.type&&!moving){u.armL.rotation.x=-1.1+Math.sin(u.t*6)*.12;u.armR.rotation.x=-1.1+Math.cos(u.t*6)*.12}
 u.head.rotation.y=moving?0:Math.sin(u.t*.4)*.25}
const ll=(lat,lon,w=0,h=0,f=null)=>({v:unit(lat,lon),w,h,f});
const WALKERS=[];
function walker(W,p,speed=1.1,opt={}){
 const st={W,p,route:[],cur:unit(0,0),h:0,wait:0,speed,moving:false,seg:null,face:null,done:null,loop:opt.loop||null,bounce:opt.bounce||0};
 W.g.add(p);
 st.place=(pt,faceV)=>{st.cur=pt.v.clone();st.h=pt.h||0;st.route=[];st.seg=null;st.face=faceV||null;st.done=null;pose(st,faceV)};
 st.go=(pts,done)=>{st.route=pts.slice();st.seg=null;st.wait=0;st.done=done||null;st.face=null};
 st.update=dt=>{
  if(!st.route.length&&st.loop&&st.wait<=0)st.go(st.loop);
  if(st.wait>0){st.wait-=dt;st.moving=false}
  else if(st.route.length){const tg=st.route[0];if(!st.seg)st.seg={h0:st.h,tot:Math.max(1e-4,st.cur.angleTo(tg.v))};
   const step=st.speed*(st.slowK==null?1:st.slowK)*dt/W.r,left=st.cur.angleTo(tg.v);
   if(left<=step){st.cur.copy(tg.v);st.h=tg.h||0;st.wait=tg.w||0;st.face=tg.f||null;st.route.shift();st.seg=null;if(!st.route.length&&st.done){const d=st.done;st.done=null;d()}}
   else{const ax=new V3().crossVectors(st.cur,tg.v).normalize(),next=st.cur.clone().applyAxisAngle(ax,step);st.h=lerp(st.seg.h0,tg.h||0,clamp(1-(left-step)/st.seg.tot,0,1));pose(st,next,true);st.cur.copy(next);st.moving=true;return animPerson(p,dt,true,st.bounce)}}
  else st.moving=false;
  pose(st,st.face,true);animPerson(p,dt,false)};
 WALKERS.push(st);return st}
function pose(st,toward,smooth){const n=st.cur.clone().normalize();st.p.position.copy(n).multiplyScalar(st.W.r+st.h-.01);const q=new THREE.Quaternion();
 if(toward){const f=toward.clone().normalize().sub(n).projectOnPlane(n);if(f.lengthSq()<1e-12)return;f.normalize();q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n,f),n,f))}
 else{const f=new V3(0,0,1).applyQuaternion(st.p.quaternion).projectOnPlane(n);if(f.lengthSq()<1e-8)f.set(1,0,0).projectOnPlane(n);f.normalize();q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(n,f),n,f))}
 if(smooth)st.p.quaternion.slerp(q,.16);else st.p.quaternion.copy(q)}
// walker along explicit 3D points (for towers, islands, cubes, rings). points: {p:V3 local, n:V3 up, w, f:V3 local point to face}
const P=(x,y,z,o={})=>({p:new V3(x,y,z),n:o.n||new V3(0,1,0),w:o.w||0,f:o.f||null,ride:!!o.ride});
function walkerP(W,p,speed=1.1,opt={}){const st={W,p,route:[],cur:new V3(),n:new V3(0,1,0),wait:0,speed,moving:false,face:null,done:null,loop:opt.loop||null,dir:new V3(0,0,1)};W.g.add(p);
 const orient=(fwd,smooth)=>{const f=fwd.clone().projectOnPlane(st.n);if(f.lengthSq()<1e-8)return;f.normalize();const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(st.n,f),st.n.clone(),f));if(smooth)p.quaternion.slerp(q,.16);else p.quaternion.copy(q)};
 st.place=(pt,faceV)=>{st.cur.copy(pt.p);st.n.copy(pt.n).normalize();st.route=[];st.done=null;st.face=faceV||null;p.position.copy(st.cur);orient(faceV?faceV.clone().sub(st.cur):st.dir,false)};
 st.go=(pts,done)=>{st.route=pts.slice();st.wait=0;st.done=done||null;st.face=null};
 st.update=dt=>{if(!st.route.length&&st.loop&&st.wait<=0)st.go(st.loop);
  if(st.wait>0){st.wait-=dt;st.moving=false}
  else if(st.route.length){const tg=st.route[0],d=tg.p.clone().sub(st.cur),len=d.length(),step=st.speed*(st.slowK==null?1:st.slowK)*dt;
   if(len<=step){st.cur.copy(tg.p);st.n.copy(tg.n).normalize();st.wait=tg.w;st.face=tg.f;st.route.shift();if(!st.route.length&&st.done){const f=st.done;st.done=null;f()}}
   else{d.normalize();st.cur.addScaledVector(d,step);st.n.lerp(tg.n,clamp(step/len,0,1)).normalize();p.position.copy(st.cur);if(tg.ride){st.moving=true;return animPerson(p,dt,false)}st.dir.copy(d);orient(d,true);st.moving=true;return animPerson(p,dt,true)}}
  else st.moving=false;p.position.copy(st.cur);if(st.face)orient(st.face.clone().sub(st.cur),true);animPerson(p,dt,false)};
 WALKERS.push(st);return st}
function npcP(W,route,o={}){const p=person(Object.assign({s:o.s||.5},o.look||{}));const w=walkerP(W,p,o.speed||.7+rnd()*.4,{loop:route});w.place(route[0]);return w}
const PALB=[0xc9cdbf,0xb7bfb3,0xe7e1cf,0xd99a92,0xa9cdb8,0xdcaa3e,0x8fb0c4,0xc4564a,0xe3cfa5,0x9fc1a8,0xd8b4a0];
function building(o){const g=G(),w=o.w||1,d=o.d||.9,fl=o.floors||2,F=.6,col=o.col||pick(PALB),dk=new THREE.Color(col).multiplyScalar(.82).getHex(),lt=new THREE.Color(col).lerp(new THREE.Color(0xffffff),.3).getHex();
 B(w,F,d,col,0,0,0,g);
 if(o.shop){B(w*.8,F*.66,.03,0x8d969a,0,0,d/2,g);for(let i=1;i<5;i++)B(w*.8,.012,.035,0x6f777b,0,i*.08,d/2,g);const s=sign(o.shop,w*.92,.22,{size:o.big?62:80,fg:o.fg||'#2b8a7e',bg:'#e9e4d4',pw:Math.round(w*520)},g);s.position.set(0,F*.7,d/2+.03);
  if(rnd()<.6){const aw=B(w*.95,.03,.32,pick([0x4f9c95,0xc4564a,0xdcaa3e]),0,F*.66,d/2+.15,g);aw.rotation.x=.25}}
 else{B(.24,.44,.03,0x7d5a3c,0,0,d/2,g);B(.2,.22,.02,rnd()<.4?WINM:0x26323a,-w*.25,.22,d/2,g)}
 for(let f=1;f<fl;f++){B(w,F,d,col,0,f*F,0,g);B(w+.02,.04,d+.02,dk,0,f*F,0,g);const nw=w>1?3:2;for(let i=0;i<nw;i++){const x=(i-(nw-1)/2)*w/nw;B(.2,.26,.02,rnd()<.45?WINM:0x26323a,x,f*F+.18,d/2,g);B(.24,.03,.06,lt,x,f*F+.46,d/2+.02,g)}
  if(rnd()<.5){B(w*.9,.035,.2,0x7d5a3c,0,f*F,d/2+.1,g);B(w*.9,.12,.02,0x5a4030,0,f*F+.035,d/2+.2,g)}if(rnd()<.5)B(.2,.14,.12,0xe7e7e0,w/2-.14,f*F+.1,d/2+.06,g)}
 const top=fl*F;B(w+.04,.06,d+.04,lt,0,top,0,g);if(rnd()<.6)Cy(.09,.09,.2,0x2b2f33,w*.28,top+.06,-d*.2,g,10);
 if(rnd()<.4){const a=G(g);a.position.set(-w*.3,top+.06,-d*.1);Cy(.012,.012,.55,0x3d4549,0,0,0,a,4);for(let i=0;i<3;i++)B(.34-i*.08,.012,.012,0x3d4549,0,.32+i*.08,0,a)}
 if(o.plants)for(let i=0;i<o.plants;i++){const pl=plant(pick([0x4f9a55,0x6db36a,0x3f8a4a]),.8+rnd()*.5);pl.position.set((rnd()-.5)*w,0,d/2+.14);g.add(pl)}
 return g}
function tower2(col,h,o={}){const g=G(),w=o.w||.9,d=o.d||.9;B(w,h,d,col,0,0,0,g);for(let f=0;f<Math.floor(h/.42)-1;f++)B(w+.02,.13,d+.02,rnd()<.5?WINM:0x2f3d48,0,.28+f*.42,0,g);B(w+.06,.07,d+.06,0xdfe3e8,0,h,0,g);if(o.ant)Cy(.02,.02,.5,0x9aa0aa,0,h+.07,0,g,4);return g}
function floatRock(r,h,col=0x8a7f74,top=0x7fb069){const g=G();Cy(r,r*.92,.35,top,0,-.35,0,g,14);const c=Co(r*.92,h,col,0,-.35-h,0,g,9);c.rotation.x=Math.PI;c.position.y=-.35-h/2;return g}
// ---------- crowd avoidance: nobody walks through anybody ----------
function avoidPass(dt){const L=WALKERS,up=new V3(),fa=new V3();
 L.forEach(w=>{w.push=w.push||new V3();w.push.set(0,0,0);w.slowT=1;w.avoid=w.avoid||new V3();w.slowK=w.slowK==null?1:w.slowK});
 for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.W!==b.W)continue;
  const R=.4*((a.p.scale.x+b.p.scale.x)/2)/.5,d=a.p.position.clone().sub(b.p.position);up.set(0,1,0).applyQuaternion(a.p.quaternion);d.projectOnPlane(up);const dist=d.length();if(dist>R*1.8||dist<1e-5)continue;
  const n=d.clone().divideScalar(dist);
  // head-on? step to the right instead of stopping dead
  fa.set(0,0,1).applyQuaternion(a.p.quaternion).projectOnPlane(up).normalize();if(Math.abs(n.dot(fa))>.6){const right=new V3().crossVectors(up,fa).normalize();n.addScaledVector(right,.8).normalize()}
  const k=Math.max(0,(R-dist)/R)+(dist<R*1.8?.15*(1-dist/(R*1.8)):0);
  const wa=a.loop?1:(a.moving?.15:.5),wb=b.loop?1:(b.moving?.15:.5),s=wa+wb;
  a.push.addScaledVector(n,R*k*wa/s*2);b.push.addScaledVector(n,-R*k*wb/s*2);
  // whoever walks toward the other slows down
  const fb=new V3(0,0,1).applyQuaternion(b.p.quaternion);if(b.moving&&fb.dot(n)>.3&&dist<R*1.6)b.slowT=Math.min(b.slowT,b.loop?.35:.8);
  const fa2=new V3(0,0,1).applyQuaternion(a.p.quaternion);if(a.moving&&fa2.dot(n)<-.3&&dist<R*1.6)a.slowT=Math.min(a.slowT,a.loop?.35:.8)}
 L.forEach(w=>{const k=1-Math.exp(-dt*7);w.avoid.lerp(w.push,k);w.p.position.add(w.avoid);w.slowK=lerp(w.slowK,w.slowT,1-Math.exp(-dt*5))})}
function npc(W,route,o={}){const p=person(Object.assign({s:o.s||.5},o.look||{}));const w=walker(W,p,o.speed||.7+rnd()*.4,{loop:route});w.place(route[0]);return w}

// ---------- props ----------
function plant(c=0x4f9a55,s=1){const g=G();Cy(.09*s,.07*s,.12*s,0xb0705a,0,0,0,g,8);for(let i=0;i<5;i++){const l=Co(.05*s,.26*s,c,0,.1*s,0,g,4);l.scale.z=.35;l.rotation.set(Math.cos(i*1.3)*.5,i*1.3,Math.sin(i*1.3)*.5)}return g}
function tree(kind='neem',s=1){const g=G();
 if(kind==='palm'){for(let i=0;i<6;i++)Cy(.045,.055,.22,0x9c7448,i*.035,i*.2,0,g,6);for(let i=0;i<7;i++){const l=Co(.08,.75,0x4f9a55,0,0,0,g,4);l.scale.set(1,1,.22);l.position.set(.28*Math.cos(i)+.2,1.3,.28*Math.sin(i));l.rotation.set(Math.sin(i)*1.5,0,-Math.cos(i)*1.5)}}
 else if(kind==='pine'){Cy(.05,.07,.35,0x6b4a2f,0,0,0,g,6);Co(.42,.65,0x3f7d55,0,.25,0,g,7);Co(.32,.55,0x4c8f5a,0,.6,0,g,7);Co(.2,.4,0x5aa066,0,.92,0,g,7)}
 else if(kind==='blossom'){Cy(.05,.08,.5,0x6b4a3a,0,0,0,g,6);Sp(.38,0xf2b0c6,0,.75,0,g,1);Sp(.27,0xf7cadb,.2,.92,.07,g,1)}
 else{Cy(.06,.1,.6,0x6b4a2f,0,0,0,g,6);Sp(.42,0x4f8f4a,0,.9,0,g,1);Sp(.32,0x5f9e55,.27,1.02,.1,g,1);Sp(.3,0x6aa85e,-.22,1.08,-.1,g,1)}
 g.scale.setScalar(s);return g}
function smoke(p,x,y,z,col=0xffffff,size=1){const ms=[];const mtl=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.6,depthWrite:false});
 for(let i=0;i<6;i++){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(.06*size,0),mtl.clone());m.userData.k=i/6;p.add(m);ms.push(m);nopass(m)}
 return dt=>ms.forEach(m=>{m.userData.k=(m.userData.k+dt*.35)%1;const k=m.userData.k;m.position.set(x+Math.sin(k*8)*.04,y+k*.7*size,z);m.scale.setScalar(.6+k*1.6);m.material.opacity=(1-k)*.5})}
function wire(W,a,b,sag=.25,col=0x1d2226){const pts=[];for(let i=0;i<=12;i++){const t=i/12,p=a.clone().lerp(b,t);p.addScaledVector(p.clone().normalize(),-sag*4*t*(1-t));pts.push(p)}
 const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:col}));W.g.add(l);nopass(l);return l}
function clouds(W,n=7,h=4){const cs=[];for(let i=0;i<n;i++){const g=dyn(G());[[0,0,.55],[.5,.08,.42],[-.5,.06,.4],[.18,.3,.38]].forEach(([x,y,r])=>Sp(r,0xf4f1e8,x,y,0,g,1));g.userData.a=Math.random()*6;g.userData.lat=-50+Math.random()*100;g.userData.h=h+Math.random()*2;W.g.add(g);cs.push(g)}
 UPD.push(dt=>cs.forEach(g=>{g.userData.a+=dt*.02;const n=unit(g.userData.lat,g.userData.a/D2R);g.position.copy(n).multiplyScalar(W.r+g.userData.h);W.orient(g,n,null)}));return cs}
function lamp(W,lat,lon,face,pl=false){const g=G();Cy(.025,.035,1.35,0x3d4549,0,0,0,g,6);B(.32,.025,.025,0x3d4549,.12,1.33,0,g);const hd=B(.12,.05,.09,LAMPM,.26,1.27,0,g);glow(g,.55,.26,.02,0);
 W.put(g,lat,lon,{face});if(pl){const L=new THREE.PointLight(0xffc977,1,3.2,2);L.userData.i=1.2;L.position.set(.26,1.15,0);g.add(L);PLIGHTS.push(L)}return g}

// ---------- hand-drawn ink post-process ----------
let RT,RTN;const NMAT=new THREE.MeshNormalMaterial();
const POST=new THREE.ShaderMaterial({uniforms:{tC:{value:null},tN:{value:null},tD:{value:null},res:{value:new THREE.Vector2()},near:{value:.05},far:{value:1500},ink:{value:new V3()},tm:{value:0}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D tC,tN,tD;uniform vec2 res;uniform float near,far,tm;uniform vec3 ink;varying vec2 vUv;
 float L(float d){float z=d*2.-1.;return (2.*near*far)/(far+near-z*(far-near));}
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec2 px=1./res;vec2 cell=floor(vUv*res/5.);vec2 w=(vec2(h(cell),h(cell+3.7))-.5)*px*1.6;vec2 uv=vUv+w;
  float d0=L(texture2D(tD,uv).x);vec3 n0=texture2D(tN,uv).xyz;float t=1.3;
  vec2 a=vec2(px.x*t,0.),b=vec2(0.,px.y*t);
  float d1=L(texture2D(tD,uv+a).x),d2=L(texture2D(tD,uv-a).x),d3=L(texture2D(tD,uv+b).x),d4=L(texture2D(tD,uv-b).x);
  float de=(abs(d1-d0)+abs(d2-d0)+abs(d3-d0)+abs(d4-d0))/max(d0,.05);
  float ne=distance(texture2D(tN,uv+a).xyz,n0)+distance(texture2D(tN,uv-a).xyz,n0)+distance(texture2D(tN,uv+b).xyz,n0)+distance(texture2D(tN,uv-b).xyz,n0);
  float e=clamp(smoothstep(.035,.09,de)+smoothstep(.45,.8,ne)*step(d0,far*.5),0.,1.);
  e*=.75+.25*h(floor(vUv*res/3.));
  vec3 c=texture2D(tC,vUv).rgb;c=mix(c,ink,e*.95);
  float g=h(vUv*res*.73+fract(tm*.0))-.5;c+=g*.035;
  gl_FragColor=vec4(c,1.);}`,depthTest:false,depthWrite:false});
const QS=new THREE.Scene(),QC=new THREE.OrthographicCamera(-1,1,1,-1,0,1);QS.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),POST));
function makeRT(){const w=Math.floor(innerWidth*DPR),h=Math.floor(innerHeight*DPR);
 if(RT){RT.dispose();RTN.dispose()}RT=new THREE.WebGLRenderTarget(w,h);RT.texture.encoding=THREE.sRGBEncoding;RT.depthTexture=new THREE.DepthTexture(w,h);RT.depthTexture.type=THREE.UnsignedIntType;
 RTN=new THREE.WebGLRenderTarget(w,h);POST.uniforms.res.value.set(w,h)}
function render(){const bg=S.background,fog=S.fog;
 // normals pass (no fog, no sky, no lines/glows)
 S.background=null;S.fog=null;S.overrideMaterial=NMAT;NOPASS.forEach(o=>o.visible=false);STARS.visible=false;R.setClearColor(0x000000,1);
 R.setRenderTarget(RTN);R.render(S,cam);
 if(SKN.length){S.overrideMaterial=null;const ac=R.autoClear;R.autoClear=false;SKN.forEach(o=>{o.userData.m0=o.material;o.material=o.userData.nm;o.visible=true});cam.layers.set(2);R.render(S,cam);cam.layers.set(0);SKN.forEach(o=>{o.material=o.userData.m0;o.visible=false});R.autoClear=ac}
 S.overrideMaterial=null;NOPASS.forEach(o=>o.visible=true);STARS.visible=true;S.background=bg;S.fog=fog;
 R.setRenderTarget(RT);R.render(S,cam);R.setRenderTarget(null);
 Object.assign(POST.uniforms.tC,{value:RT.texture});POST.uniforms.tN.value=RTN.texture;POST.uniforms.tD.value=RT.depthTexture;POST.uniforms.near.value=cam.near;POST.uniforms.far.value=cam.far;POST.uniforms.ink.value.copy(ENVK.ink);
 R.render(QS,QC)}

// ---------- shell: phases, camera, taps, theme, time ----------
let MAIN=null,PH=[],pi=-1,CUR=null,tr=0;const UPD=[],LATE=[];
const camGoal=new V3(),tgtGoal=new V3(),upGoal=new V3(0,1,0),tgtNow=new V3();let yawOff=0,pitchOff=0;
function spaceGoal(ph){const W=ph.W||MAIN;W.g.updateMatrixWorld(true);const c=W.g.getWorldPosition(new V3());
 const dir=unit(ph.at?ph.at[0]-(ph.tilt==null?24:ph.tilt):10,ph.at?ph.at[1]:0).applyQuaternion(W.g.getWorldQuaternion(new THREE.Quaternion()));
 camGoal.copy(c).addScaledVector(dir,W.r*(ph.dist||3.2));tgtGoal.copy(c);upGoal.set(0,1,0)}
function chaseGoal(ph){const st=ph.who,c=ph.cam||{},p=st.p.getWorldPosition(new V3());
 const q=st.p.getWorldQuaternion(new THREE.Quaternion()),n=new V3(0,1,0).applyQuaternion(q).normalize();
 let f=new V3(0,0,1).applyQuaternion(q).projectOnPlane(n).normalize();f.applyAxisAngle(n,(c.yaw==null?0:c.yaw)*D2R+yawOff);const rt=new V3().crossVectors(f,n);
 const s=(st.scale||st.p.scale.x)/.5,back=(c.back||1.75)*s,up=(c.up||.72)*s+pitchOff*s,ahead=(c.ahead||1.8)*s,look=(c.lookUp||.85)*s,side=(c.side==null?.22:c.side)*s;
 camGoal.copy(p).addScaledVector(n,up).addScaledVector(f,-back).addScaledVector(rt,side);tgtGoal.copy(p).addScaledVector(n,look).addScaledVector(f,ahead);upGoal.copy(n);
 const W=st.W;if(!W.cols.length)return;const H=p.clone().addScaledVector(n,look),hl=W.g.worldToLocal(H.clone());
 const blockT=goal=>{const cl=W.g.worldToLocal(goal.clone()),dir=cl.clone().sub(hl),len=dir.length();let best=len;const r=new THREE.Ray(),o=new V3(),q2=new V3(),dd=new V3(),hit=new V3();
  for(const cc of W.cols){if(cc.p.distanceTo(hl)>len+3)continue;o.copy(hl).applyMatrix4(cc.inv);if(cc.box.containsPoint(o))continue;q2.copy(cl).applyMatrix4(cc.inv);if(cc.box.containsPoint(q2))best=Math.min(best,len*.5);
   dd.copy(q2).sub(o).normalize();r.set(o,dd);if(r.intersectBox(cc.box,hit)){const t=hit.distanceTo(o);if(t<best)best=t}}return [best,len]};
 const [b0,l0]=blockT(camGoal);if(b0>=l0)return;
 for(const k of [.8,1.6,2.6,3.8]){const g2=p.clone().addScaledVector(n,up+k*s).addScaledVector(f,-back*Math.max(.35,1-k*.18)).addScaledVector(rt,side);const [b,l]=blockT(g2);if(b>=l){camGoal.copy(g2);return}}
 const cl=W.g.worldToLocal(camGoal.clone()),dir=cl.sub(hl).normalize();camGoal.copy(W.g.localToWorld(hl.clone().addScaledVector(dir,Math.max(.8*s,b0-.2))))}
function go(i){if(i<0||i>=PH.length)return;pi=i;CUR=PH[i];tr=0;yawOff=0;pitchOff=0;
 if(!CUR.space&&!CUR.who)CUR.who=WALKERS[0];if(CUR.on)CUR.on();$('#note').textContent=CUR.note||'';ctl.enabled=false;
 document.querySelectorAll('#dots i').forEach((d,k)=>d.classList.toggle('on',k===i))}
function setTheme(t){document.documentElement.dataset.th=t;document.querySelectorAll('#theme button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t))}
function setTod(t){tod=t;document.querySelectorAll('#tod button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t))}
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2();let down=null,dragLast=null;
R.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];dragLast=[e.clientX,e.clientY]});
R.domElement.addEventListener('pointermove',e=>{if(!dragLast||!CUR||CUR.space)return;yawOff=clamp(yawOff-(e.clientX-dragLast[0])*.006,-1.6,1.6);pitchOff=clamp(pitchOff+(e.clientY-dragLast[1])*.008,-.3,2.4);dragLast=[e.clientX,e.clientY]});
R.domElement.addEventListener('pointerup',e=>{dragLast=null;if(!down)return;const moved=Math.hypot(e.clientX-down[0],e.clientY-down[1]);down=null;if(moved>7)return;
 ptr.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);ray.setFromCamera(ptr,cam);
 const hit=ray.intersectObjects(S.children,true).find(h=>{let o=h.object;while(o){if(o.userData.href)return true;o=o.parent}return false});
 if(hit){let o=hit.object;while(!o.userData.href)o=o.parent;const a=document.createElement('a');a.href=o.userData.href;a.target='_blank';a.rel='noopener';a.textContent=o.userData.label||o.userData.href;const t=$('#toast');t.innerHTML='';t.append('Open: ',a);t.classList.add('on');clearTimeout(t.k);t.k=setTimeout(()=>t.classList.remove('on'),4500);return}
 if(e.clientX>innerWidth/3)go(Math.min(pi+1,PH.length-1));else go(Math.max(pi-1,0))});
addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')go(Math.min(pi+1,PH.length-1));if(e.key==='ArrowLeft')go(Math.max(pi-1,0))});
function size(){R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.fov=innerWidth<innerHeight?64:52;cam.updateProjectionMatrix();makeRT()}
addEventListener('resize',size);size();
const clk=new THREE.Clock();let T=0;const tmpC=new V3();
function frame(){const dt=Math.min(clk.getDelta(),.05);T+=dt;applyTod();
 UPD.forEach(f=>f(dt,T));WALKERS.forEach(w=>w.update(dt));avoidPass(dt);LATE.forEach(f=>f(dt));
 if(CUR){if(CUR.space)spaceGoal(CUR);else chaseGoal(CUR);tr=Math.min(1,tr+dt/(RM?.01:(CUR.space?2.4:3.2)));
  if(CUR.space&&tr>=1){if(!ctl.enabled){ctl.target.copy(tgtGoal);cam.up.set(0,1,0);ctl.enabled=true}ctl.update()}
  else{const k=1-Math.exp(-dt*(tr<1?1.5+tr*4:4.5));cam.position.lerp(camGoal,k);tgtNow.lerp(tgtGoal,k);cam.up.lerp(upGoal,k).normalize();cam.lookAt(tgtNow)}}
 const W=(CUR&&(CUR.W||(CUR.who&&CUR.who.W)))||MAIN,ctr=W.g.getWorldPosition(tmpC),alt=cam.position.distanceTo(ctr)-W.r;
 const sk=clamp((W.r*1.1-alt)/(W.r*.8),0,1)*(W.noSky?0:1);
 if(!S.background)S.background=new THREE.Color();S.background.copy(ENVK.space).lerp(ENVK.sky,sk);S.fog.color.copy(S.background);S.fog.near=lerp(1000,W.r*.5,sk);S.fog.far=lerp(2000,W.r*2.4,sk);STARS.material.opacity=1-sk*(tod==='night'?.55:.97);
 const lp=cam.position.clone().sub(ctr).normalize(),side=new V3().crossVectors(lp,cam.up).normalize();
 sunL.target.position.copy(ctr).addScaledVector(lp,W.r);sunL.position.copy(sunL.target.position).addScaledVector(lp,12).addScaledVector(side,8).addScaledVector(cam.up,6);
 amb.color.copy(ENVK.amb);amb.intensity=ENVK.ai;sunL.color.copy(ENVK.sun);sunL.intensity=ENVK.si;POST.uniforms.tm.value=T;
 render();requestAnimationFrame(frame)}
function start(def){
 const f=document.fonts?Promise.all([document.fonts.load('700 64px "Space Grotesk"'),document.fonts.load('700 64px "Noto Sans Gujarati"','ચા')]):Promise.resolve();
 f.catch(()=>{}).then(()=>{const w=def();MAIN=w.MAIN;PH=w.phases;(w.bake||[MAIN]).forEach(W=>W.bake());applyTod(true);
  $('#dots').innerHTML=PH.map(()=>'<i></i>').join('');
  document.querySelectorAll('#theme button').forEach(b=>b.onclick=()=>setTheme(b.dataset.t));setTheme('white');
  document.querySelectorAll('#tod button').forEach(b=>b.onclick=()=>setTod(b.dataset.t));setTod('night');
  $('#wait').classList.add('gone');spaceGoal(Object.assign({},PH[0],{dist:6}));cam.position.copy(camGoal);tgtNow.copy(tgtGoal);go(0);frame()})}
