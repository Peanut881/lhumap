import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// 建築名稱取自先前蒐集的公開資料；座標、高度及室內格局均為示意值。
const fallbackData = [
 ['A','機械工程系二館'],['B','機械工程系一館'],['C','電子工程系'],
 ['D','創新育成中心'],['E','電漿研究中心'],['F','工程學院與資訊相關系所'],
 ['G','人文暨設計學院'],['H','半導體工程系'],['K','管理學院'],
 ['L','資訊圖書處'],['N','法民紀念館'],['P','多媒體相關系所'],
 ['S','教學大樓 S'],['T','教學大樓 T'],['U','學生活動中心']
];
let DATA = fallbackData;
let apiConnected = false;
try {
 const response = await fetch('/api/buildings', {cache:'no-store'});
 if (!response.ok) throw new Error(`HTTP ${response.status}`);
 const rows = await response.json();
 if (!Array.isArray(rows) || rows.length===0) throw new Error('資料庫沒有建築資料');
 DATA = rows.filter(b=>!b.isDormitory).map(b=>[b.code,b.name]);
 apiConnected = true;
} catch(error) {
 console.warn('資料庫 API 無法使用，改用離線示範資料：',error.message);
}

// 內建示範空間（未連線 SQL Server 時使用）
const verifiedSpaces = {
  L: {
    1:['L101 大廳服務台','L102 數位學習區'],
    3:['入口／流通櫃台','期刊區'],
    5:['討論室','視聽區'],
    6:['中文書庫','討論室'],
    7:['中文書庫','研究小間'],
    8:['西文書庫','辦公空間']
  },
  U: {
    1:['U101 學生活動大廳','社團辦公室'],
    3:['U315 通識教育中心（需核對現況）'],
    5:['頂樓運動場入口']
  },
  C: {
    1:['C1104 實驗室（樓層編碼待確認）','電子系辦公室'],
    2:['數位邏輯實驗室']
  },
  K: {
    1:['管理學院大廳','系學會辦公室'],
    2:['K201 階梯教室','K202 電腦教室']
  },
  S: {
    1:['S101 普通教室','S102 普通教室'],
    2:['S201 教室（通往 T 棟空橋）']
  },
  T: {
    1:['T101 普通教室','T102 研討室'],
    2:['T201 教室（通往 S 棟空橋）']
  }
};
const sourceLinks = {
  L:'https://il.lhu.edu.tw/p/412-1014-1400.php?Lang=zh-tw',
  U:'https://lcs.lhu.edu.tw/p/412-1024-907.php',
  C:'https://el.lhu.edu.tw/p/412-1016-811.php?Lang=zh-tw'
};

const view=document.querySelector('#view'), list=document.querySelector('#buildings'),details=document.querySelector('#details');
const search=document.querySelector('#search'), indoor=document.querySelector('#indoor'),floorSelect=document.querySelector('#floor');
const floorRoomsDiv=document.querySelector('#floorRooms');
const aerialModeBtn=document.querySelector('#aerialModeBtn'), groundModeBtn=document.querySelector('#groundModeBtn');
const crosshair=document.querySelector('#crosshair'), entrancePrompt=document.querySelector('#entrancePrompt');
const entranceText=document.querySelector('#entranceText'), entranceEnterBtn=document.querySelector('#entranceEnterBtn');
const hintEl=document.querySelector('#hint'), modeEl=document.querySelector('#mode');

const scene=new THREE.Scene();scene.background=new THREE.Color(0xbcd8ed);scene.fog=new THREE.Fog(0xbcd8ed,175,420);
const camera=new THREE.PerspectiveCamera(55,1,.1,800);camera.position.set(125,145,160);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;view.appendChild(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI/2.08;controls.minDistance=12;controls.maxDistance=340;controls.target.set(0,0,0);

scene.add(new THREE.HemisphereLight(0xffffff,0x617b69,2));
const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(65,110,45);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-140;sun.shadow.camera.right=140;sun.shadow.camera.top=140;sun.shadow.camera.bottom=-140;scene.add(sun);

const mat=(color)=>new THREE.MeshStandardMaterial({color,roughness:.82});
const grass=mat(0x78ae79),road=mat(0x758894),walk=mat(0xd6c5a5),windowMat=new THREE.MeshStandardMaterial({color:0x65a8ca,metalness:.28,roughness:.28}),roof=mat(0x53677a);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(266.2,266.2),grass);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);

function box(parent,w,h,d,x,y,z,material){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;
  parent.add(m);return m;
}

const plaza=mat(0xb9b9aa);
function strip(x1,z1,x2,z2,width,material,y=.18){
 const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
 const m=box(scene,width,.14,len,(x1+x2)/2,y,(z1+z2)/2,material);
 m.rotation.y=Math.atan2(dx,dz);return m;
}

// 校園道路與廣場
strip(-110,10,48,10,5,road);
strip(-108,52,49,52,6,road);
strip(65,-33,65,111,6,road);
strip(-25,52,-25,107,3.5,walk);
strip(13,52,13,105,3.5,walk);
strip(18,111,44,90,7,road);
strip(44,90,65,65,7,road);
box(scene,19,.16,14,18,.27,109,plaza);

// 校門柱
const gateStone=mat(0xc2c5bd),gateDark=mat(0x4e666e);
box(scene,3,11,4,5,5.5,120,gateStone);
box(scene,3,11,4,31,5.5,120,gateStone);
box(scene,29,1.2,2,18,11.5,120,gateDark);
for(let i=0;i<6;i++)box(scene,10,.17,1.5,14+i*.8,.4,103+i*1.6,walk);

const trackMat=mat(0xa95757),fieldMat=mat(0x75a56e),laneMat=mat(0xf5ede0);

function label(text, bg='#15344dcc'){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=96;
  const c=canvas.getContext('2d');c.fillStyle=bg;c.fillRect(0,10,256,68);
  c.fillStyle='#fff';c.font='bold 42px sans-serif';c.textAlign='center';c.fillText(text,128,60);
  const texture=new THREE.CanvasTexture(canvas);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));
  sprite.scale.set(10,3.75,1);return sprite;
}

const campus=new THREE.Group();scene.add(campus);
const buildings=new Map();
const pickables=[];
const entrancePickables=[];
const buildingColliders=[]; // {minX, maxX, minZ, maxZ}
const buildingEntrances=[]; // {code, name, x, z, dorm, marker}

const buildingStyles={
 A:{w:22,d:16,h:31,tone:0x9faab0},B:{w:19,d:17,h:25,tone:0xb3b9ba},C:{w:23,d:17,h:28,tone:0xa5aeb5},
 D:{w:25,d:19,h:49,tone:0xc5c7c3,feature:'tower'},E:{w:19,d:16,h:20,tone:0xbac5c5},F:{w:23,d:18,h:28,tone:0x9ca9af},
 G:{w:24,d:19,h:25,tone:0x9c9c9d},H:{w:19,d:17,h:25,tone:0xb0b5b9},K:{w:24,d:17,h:22,tone:0xaab5b8},
 L:{w:27,d:20,h:19,tone:0xd4d9da,feature:'glass'},N:{w:21,d:17,h:18,tone:0xb9a5a2},P:{w:21,d:17,h:23,tone:0xb4b0ac},
 S:{w:23,d:19,h:21,tone:0xb3a6a0},T:{w:22,d:18,h:24,tone:0xb1b9bc},U:{w:58,d:30,h:23,tone:0xd0d6d3}
};

const campusPositions={
 U:[-49,-83],
 A:[-92,-17],B:[-62,-17],C:[-32,-17],D:[7,-17],E:[43,-17],H:[96,-15],
 S:[-88,31],T:[-47,31],G:[96,34],
 F:[-94,82],K:[-52,82],L:[-10,82],N:[14,82],P:[96,86]
};

const trim=mat(0xe6e9e7),darkGlass=mat(0x31526b),concrete=mat(0x8c9fa6);
const doorMat=new THREE.MeshStandardMaterial({color:0x1e3f5a,metalness:.4,roughness:.2});
const portalRingMat=new THREE.MeshBasicMaterial({color:0x4ce8f5,side:THREE.DoubleSide,transparent:true,opacity:0.85});

DATA.forEach(([code,name])=>{
 const [x,z]=campusPositions[code]||[0,0];
 const cfg=buildingStyles[code]||{w:20,d:18,h:19,tone:0xcbd2d3};
 const {w,d,h}=cfg;
 const group=new THREE.Group();group.position.set(x,0,z);campus.add(group);
 const body=box(group,w,h,d,0,h/2,0,mat(cfg.tone));body.userData.code=code;pickables.push(body);
 buildingColliders.push({minX:x-w/2-0.6,maxX:x+w/2+0.6,minZ:z-d/2-0.6,maxZ:z+d/2+0.6});

 box(group,w+1.5,.7,d+1.5,0,h+.35,0,roof);
 if(cfg.feature==='tower'){
  const tower=new THREE.Mesh(new THREE.CylinderGeometry(4.1,4.1,h+5,20),mat(0xb9c0be));
  tower.position.set(w/2+2,(h+5)/2,-d/2+4);tower.castShadow=true;group.add(tower);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(4.5,4.5,.9,20),roof);cap.position.set(w/2+2,h+5,-d/2+4);group.add(cap);
  box(group,w*.8,.55,2.8,0,6,d/2+2,gateStone);
 }
 if(cfg.feature==='glass'){
  box(group,w*.94,h*.58,.3,0,h*.68,d/2+.22,new THREE.MeshStandardMaterial({color:0x7ca9b9,metalness:.5,roughness:.18}));
  for(let gx=-w/2+2;gx<w/2;gx+=2.2)box(group,.16,h*.58,.5,gx,h*.68,d/2+.5,trim);
 }
 box(group,w+1,.35,d+1,0,1.5,0,trim);
 for(let yy=4;yy<h-1;yy+=4){
  box(group,w+.16,.14,d+.16,0,yy+1,0,trim);
  for(let xx=-w/2+2.7;xx<w/2-1;xx+=3.8){
   box(group,2.1,2.3,.13,xx,yy,d/2+.13,windowMat);
   box(group,2.1,2.3,.13,xx,yy,-d/2-.13,windowMat);
  }
  for(let zz=-d/2+2.5;zz<d/2-1;zz+=3.8){
   box(group,.13,2.3,2.1,w/2+.13,yy,zz,windowMat);
   box(group,.13,2.3,2.1,-w/2-.13,yy,zz,windowMat);
  }
 }

 // 建築正門入口互動區（大門 + 地面互動光圈 + 可點擊熱區）
 const door=box(group,5.2,4.2,.3,0,2.1,d/2+.26,doorMat);
 door.userData.entranceCode=code;
 entrancePickables.push(door);
 box(group,7.2,.32,3.6,0,4.35,d/2+1.8,roof);
 for(const px of [-3.1,3.1])box(group,.3,3.6,.3,px,2.4,d/2+3.1,concrete);

 const entWorldX=x, entWorldZ=z+d/2+3.2;
 const ring=new THREE.Mesh(new THREE.RingGeometry(1.1,1.65,32),portalRingMat);
 ring.rotation.x=-Math.PI/2;
 ring.position.set(entWorldX,0.32,entWorldZ);
 ring.userData.entranceCode=code;
 campus.add(ring);
 entrancePickables.push(ring);

 const entBadge=label(`🚪 ${code} 入口`, '#124a63dd');
 entBadge.scale.set(6.5,2.4,1);
 entBadge.position.set(entWorldX,2.5,entWorldZ);
 entBadge.userData.entranceCode=code;
 campus.add(entBadge);
 entrancePickables.push(entBadge);

 buildingEntrances.push({code,name,x:entWorldX,z:entWorldZ,dorm:false,ring,badge:entBadge});

 if(code==='U'){
  box(group,w-.8,.22,d-.8,0,h+.55,0,mat(0x667e73));
  const track=new THREE.Mesh(new THREE.RingGeometry(9.2,11.8,96),trackMat);
  track.rotation.x=-Math.PI/2;track.scale.set(2.05,1,1.05);track.position.set(0,h+.72,0);group.add(track);
  const field=new THREE.Mesh(new THREE.CircleGeometry(9.15,96),fieldMat);
  field.rotation.x=-Math.PI/2;field.scale.set(2.05,1,1.05);field.position.set(0,h+.73,0);group.add(field);
  for(const r of [10,10.8]){
   const lane=new THREE.Mesh(new THREE.RingGeometry(r,r+.07,96),laneMat);
   lane.rotation.x=-Math.PI/2;lane.scale.set(2.05,1,1.05);lane.position.set(0,h+.75,0);group.add(lane);
  }
  for(const edge of [-1,1])box(group,w,.9,.3,0,h+1,edge*d/2,concrete);
  for(const edge of [-1,1])box(group,.3,.9,d,edge*w/2,h+1,0,concrete);
 }else{
  box(group,Math.min(w*.38,8),2.2,Math.min(d*.34,6),-w*.16,h+1.8,-d*.13,concrete);
 }
 const sign=label(code);sign.position.set(0,h+6,0);group.add(sign);
 buildings.set(code,{code,name,group,body,h,x,z,w,d});
});

// 宿舍（僅外觀示意）
const dormFacade=mat(0xdfe4e1),dormSide=mat(0xcbd4d5),dormRoof=mat(0x647681);
const dormWindow=new THREE.MeshStandardMaterial({color:0x547f96,metalness:.24,roughness:.34});
const dormAccent=[mat(0xc35d57),mat(0xe2bb68),mat(0x6b94a6),mat(0xe8e7df)];
function makeDorm(code,name,x,z,w,d,h,accented){
 const g=new THREE.Group();g.position.set(x,0,z);campus.add(g);
 const main=box(g,w,h,d,0,h/2,0,dormFacade);main.userData.code=code;pickables.push(main);
 buildingColliders.push({minX:x-w/2-0.6,maxX:x+w/2+0.6,minZ:z-d/2-0.6,maxZ:z+d/2+0.6});
 box(g,w+.8,.65,d+.8,0,h+.33,0,dormRoof);
 for(let y=4;y<h-1;y+=4){
  box(g,w+.25,.25,d+.25,0,y+1.4,0,dormSide);
  for(let x0=-w/2+2;x0<w/2-1;x0+=3.35){
   box(g,1.65,2.2,.16,x0,y,d/2+.14,dormWindow);
   box(g,1.65,2.2,.16,x0,y,-d/2-.14,dormWindow);
   if(accented && Math.round((x0+w/2)/3.35)%4===1)
    box(g,.48,2.65,.24,x0+1.15,y,d/2+.25,dormAccent[Math.floor(y/4)%3]);
  }
  for(let z0=-d/2+2;z0<d/2-1;z0+=3.4){
   box(g,.16,2.2,1.65,w/2+.14,y,z0,dormWindow);
   box(g,.16,2.2,1.65,-w/2-.14,y,z0,dormWindow);
  }
 }
 box(g,4.8,3.7,.25,0,1.9,d/2+.18,mat(0x35576c));
 box(g,7,.35,2.3,0,4.2,d/2+1.2,dormRoof);
 const sign=label(code==='DORM_NEW'?'新宿舍':code);sign.scale.set(16,4.5,1);sign.position.set(0,h+5,0);g.add(sign);
 buildings.set(code,{code,name,group:g,body:main,h,x,z,w,d,dorm:true});
 buildingEntrances.push({code,name,x,z:z+d/2+3.2,dorm:true});
}
makeDorm('DORM_NEW','新宿舍（外觀示意）',-49,-118,53,15,26,true);
makeDorm('W','第一女生宿舍（外觀示意）',-72,82,16,17,19,false);

const joinWall=mat(0xc4ced1);
box(campus,1.8,15,16.8,-64,7.5,82,joinWall);
box(campus,1.8,14,16.8,3.5,7,82,joinWall);
DATA=[...DATA.filter(([code])=>code!=='Y'),['W','第一女生宿舍（外觀示意）'],['DORM_NEW','新宿舍（外觀示意）']];

// S/T 二樓空中連通道
{
 const sB=buildings.get('S'),tB=buildings.get('T');
 if(sB&&tB){
  const left=sB.x+buildingStyles.S.w/2;
  const right=tB.x-buildingStyles.T.w/2;
  const length=right-left;
  if(length>0){
   const bridgeGlass=new THREE.MeshStandardMaterial({color:0x80b4c8,metalness:.2,roughness:.35,transparent:true,opacity:.8});
   box(campus,length,3.3,4,(left+right)/2,8.1,31,bridgeGlass);
   box(campus,length+.8,.35,4.8,(left+right)/2,9.9,31,roof);
   box(campus,length+.8,.35,4.8,(left+right)/2,6.35,31,concrete);
  }
 }
}

// S/T 階梯廣場
{
 const plazaGroup=new THREE.Group();plazaGroup.name='S_T_階梯廣場';campus.add(plazaGroup);
 const stone=mat(0x747b80),stepEdge=mat(0xe2c54a),paving=mat(0xb5aaa5);
 const pinkTile=mat(0xc5a7a4),steel=mat(0x333e45),canopy=mat(0x66757d);
 const cx=-67.25;
 box(plazaGroup,17.5,.18,25,cx,.22,31,paving);
 for(let i=0;i<5;i++)box(plazaGroup,17.1,.025,1.7,cx,.33,17.5+i*5,pinkTile);
 const steps=9,stepDepth=1.35,stepRise=.32;
 for(let i=0;i<steps;i++){
  const z=43-i*stepDepth,top=(i+1)*stepRise;
  box(plazaGroup,14.2,top,stepDepth,cx,top/2+.32,z,stone);
  box(plazaGroup,14.2,.055,.11,cx,top+.34,z+stepDepth/2-.08,stepEdge);
 }
 box(plazaGroup,15,.24,4,cx,3.28,27.7,stone);
 for(const x of [-75.0,-59.5]){
  box(plazaGroup,.18,2.2,.18,x,4.35,27.6,steel);
  box(plazaGroup,.18,.14,9,x,5.42,32.2,steel);
 }
 for(const z of [29,36,43]){
  box(plazaGroup,.28,5.6,.28,-58.9,2.8,z,steel);
  box(plazaGroup,5.2,.22,.24,-61.4,5.7,z,steel);
 }
 box(plazaGroup,5.7,.16,16,-61.4,5.85,36,canopy);
 box(plazaGroup,.55,.045,10,-73.7,.38,35,stepEdge);
 const sign=label('S／T 階梯廣場');sign.scale.set(20,5,1);
 sign.position.set(cx,12.2,39);plazaGroup.add(sign);
}

// 樹木、路燈與景觀
const trunk=mat(0x7b6347),leaves=mat(0x458f58),foliage1=mat(0x367f52),foliage2=mat(0x66a86b),flower=mat(0xc96b7a),lamp=mat(0x435766);
for(let i=0;i<32;i++){
 let x=-105+(i%16)*14,z=i<16?-131:121;
 box(campus,.8,4,.8,x,2,z,trunk);
 const crown=new THREE.Mesh(new THREE.SphereGeometry(3,9,7),leaves);crown.position.set(x,6,z);campus.add(crown);
 const crown2=new THREE.Mesh(new THREE.SphereGeometry(2.2,10,8),i%2?foliage1:foliage2);crown2.position.set(x+1.4,8,z);crown2.castShadow=true;campus.add(crown2);
}
for(const x of [-89,89])for(const z of [-58,-30,30,58]){
 box(campus,.32,7,.32,x,3.5,z,lamp);
 const light=new THREE.Mesh(new THREE.SphereGeometry(.7,10,8),mat(0xffedc3));light.position.set(x,7.2,z);campus.add(light);
}
for(let x of [-73,-38,38,73]){
 box(campus,9,.35,3,x,.32,67,mat(0x617a5c));
 for(let j=-3;j<=3;j+=2){const f=new THREE.Mesh(new THREE.SphereGeometry(.9,8,6),flower);f.position.set(x+j,1,67);campus.add(f);}
}

// ==========================================
// 1. 第一人稱校園漫遊 (WASD) & 2. 街景視角切換
// ==========================================
let cameraMode = 'aerial'; // 'aerial' | 'ground'
let mode = 'campus'; // 'campus' | 'indoor'
const keys = { KeyW:false, KeyA:false, KeyS:false, KeyD:false, ArrowUp:false, ArrowDown:false, ArrowLeft:false, ArrowRight:false };
const walker = {
  pos: new THREE.Vector3(18, 2.2, 108), // 校門口廣場起點
  yaw: 0, // 朝向北側 (-Z)
  pitch: 0,
  speed: 24,
  eyeHeight: 2.2
};
let isDraggingLook = false;
let lastPointer = { x: 0, y: 0 };
let nearbyEntrance = null;

function setCameraMode(nextMode) {
  if (mode === 'indoor') showCampus(false);
  cameraMode = nextMode;
  aerialModeBtn.classList.toggle('active', cameraMode === 'aerial');
  groundModeBtn.classList.toggle('active', cameraMode === 'ground');

  if (cameraMode === 'ground') {
    controls.enabled = false;
    crosshair.hidden = false;
    // 若先前有選取某棟建築，可從該建築大門前方開始漫遊，否則從目前位置或校門口開始
    if (current && buildings.has(current)) {
      const b = buildings.get(current);
      walker.pos.set(b.x, walker.eyeHeight, b.z + b.d / 2 + 10);
      walker.yaw = 0;
      walker.pitch = 0;
    } else if (walker.pos.length() > 130) {
      walker.pos.set(18, walker.eyeHeight, 108);
      walker.yaw = 0;
      walker.pitch = 0;
    }
    updateWalkerCamera();
    modeEl.textContent = '🚶 地面第一人稱視角';
    hintEl.textContent = '地面漫遊：W/A/S/D 移動 · 按住滑鼠拖曳轉頭 · 走到大門前按 E 或點擊進入';
  } else {
    controls.enabled = true;
    crosshair.hidden = true;
    entrancePrompt.hidden = true;
    nearbyEntrance = null;
    controls.target.set(walker.pos.x, 0, walker.pos.z - 15);
    camera.position.set(walker.pos.x + 55, 85, walker.pos.z + 75);
    modeEl.textContent = '🛰️ 空拍 3D 視角';
    hintEl.textContent = '空拍模式：左鍵旋轉 · 滾輪縮放 · 右鍵平移 · 點擊建築或大門進入';
  }
}

aerialModeBtn.onclick = () => setCameraMode('aerial');
groundModeBtn.onclick = () => setCameraMode('ground');

function updateWalkerCamera() {
  camera.position.copy(walker.pos);
  const euler = new THREE.Euler(walker.pitch, walker.yaw, 0, 'YXZ');
  camera.quaternion.setFromEuler(euler);
}

function checkCollision(nx, nz) {
  // 校地邊界限制
  if (nx < -126 || nx > 126 || nz < -128 || nz > 126) return true;
  for (const c of buildingColliders) {
    if (nx > c.minX && nx < c.maxX && nz > c.minZ && nz < c.maxZ) {
      return true;
    }
  }
  return false;
}

function updateFirstPerson(dt) {
  if (cameraMode !== 'ground' || mode !== 'campus') return;

  let forward = 0, right = 0;
  if (keys.KeyW || keys.ArrowUp) forward += 1;
  if (keys.KeyS || keys.ArrowDown) forward -= 1;
  if (keys.KeyD || keys.ArrowRight) right += 1;
  if (keys.KeyA || keys.ArrowLeft) right -= 1;

  if (forward !== 0 || right !== 0) {
    const len = Math.hypot(forward, right);
    forward /= len;
    right /= len;

    const sin = Math.sin(walker.yaw);
    const cos = Math.cos(walker.yaw);
    // yaw=0 時朝向 -Z
    const dx = (-sin * forward + cos * right) * walker.speed * dt;
    const dz = (-cos * forward - sin * right) * walker.speed * dt;

    if (!checkCollision(walker.pos.x + dx, walker.pos.z)) walker.pos.x += dx;
    if (!checkCollision(walker.pos.x, walker.pos.z + dz)) walker.pos.z += dz;
  }

  // 階梯廣場高度微調（步行上階梯）
  if (walker.pos.x > -75 && walker.pos.x < -59.5 && walker.pos.z >= 27 && walker.pos.z <= 43) {
    const t = Math.max(0, Math.min(1, (43 - walker.pos.z) / 14));
    walker.pos.y = walker.eyeHeight + t * 2.9;
  } else {
    walker.pos.y = walker.eyeHeight;
  }

  updateWalkerCamera();

  // 3. 建築入口互動距離偵測
  let closest = null;
  let minDist = 8.5;
  for (const ent of buildingEntrances) {
    const dist = Math.hypot(walker.pos.x - ent.x, walker.pos.z - ent.z);
    if (dist < minDist) {
      minDist = dist;
      closest = ent;
    }
  }
  nearbyEntrance = closest;
  if (closest) {
    entrancePrompt.hidden = false;
    if (closest.dorm) {
      entranceText.textContent = `📍 ${closest.name}（宿舍僅供外觀參觀）`;
      entranceEnterBtn.textContent = '查看資訊';
    } else {
      entranceText.textContent = `🚪 ${closest.code} 棟｜${closest.name}`;
      entranceEnterBtn.textContent = '點擊進入大樓 (E)';
    }
  } else {
    entrancePrompt.hidden = true;
  }
}

window.addEventListener('keydown', e => {
  if (document.activeElement && ['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (e.code in keys) {
    keys[e.code] = true;
    // 若在空拍模式按下 WASD，自動切換至地面漫遊，提升操作直覺
    if (cameraMode === 'aerial' && mode === 'campus' && ['KeyW','KeyA','KeyS','KeyD'].includes(e.code)) {
      setCameraMode('ground');
    }
  }
  if (e.code === 'KeyE' && nearbyEntrance && mode === 'campus') {
    handleEntranceAction(nearbyEntrance.code);
  }
  if (e.code === 'Escape' && mode === 'indoor') {
    showCampus(false);
  }
});

window.addEventListener('keyup', e => {
  if (e.code in keys) keys[e.code] = false;
});

renderer.domElement.addEventListener('pointerdown', e => {
  if (cameraMode === 'ground' && mode === 'campus') {
    isDraggingLook = true;
    lastPointer = { x: e.clientX, y: e.clientY };
  }
});
window.addEventListener('pointermove', e => {
  if (!isDraggingLook || cameraMode !== 'ground') return;
  const dx = e.clientX - lastPointer.x;
  const dy = e.clientY - lastPointer.y;
  lastPointer = { x: e.clientX, y: e.clientY };
  walker.yaw -= dx * 0.004;
  walker.pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, walker.pitch - dy * 0.004));
  updateWalkerCamera();
});
window.addEventListener('pointerup', () => { isDraggingLook = false; });

function handleEntranceAction(code) {
  const b = buildings.get(code);
  if (!b) return;
  setActive(code);
  if (b.dorm) {
    selectBuilding(code);
    return;
  }
  enterIndoor(code);
}
entranceEnterBtn.onclick = () => {
  if (nearbyEntrance) handleEntranceAction(nearbyEntrance.code);
};

// ==========================================
// 建築選取 & 4. 室內樓層導覽
// ==========================================
const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
let current=null,indoorGroup=null;

function setActive(code){
  current=code;
  for(const b of list.querySelectorAll('button')) b.classList.toggle('active',b.dataset.code===code);
}

function selectBuilding(code){
  const b=buildings.get(code);if(!b)return;
  showCampus(false);
  setActive(code);
  if(b.dorm){
    details.innerHTML=`<h2>${b.name}</h2><p>宿舍外觀與周邊配置示意，僅供外觀參觀，不提供室內樓層導覽。</p>`;
    if(cameraMode==='aerial'){
      controls.target.set(b.x,b.h/2,b.z);
      camera.position.set(b.x+35,b.h+30,b.z+45);
    }
    return;
  }
  details.innerHTML=`<h2>${code} 棟</h2><p>${b.name}</p><p class="meta">可點擊下方按鈕進入室內樓層導覽，或切換地面視角走到大門前互動。</p><p>${sourceLinks[code]?`<a href="${sourceLinks[code]}" target="_blank" rel="noopener">查看公開室內資料來源</a>`:'支援透過後台逐步建立此棟樓層與教室。'}</p><div class="buttons"><button id="enterBtn">🚪 進入室內導覽</button><button id="walkToDoorBtn">🚶 傳送至大門前</button></div>`;
  document.querySelector('#enterBtn').onclick=()=>enterIndoor(code);
  document.querySelector('#walkToDoorBtn').onclick=()=>{
    walker.pos.set(b.x, walker.eyeHeight, b.z + b.d/2 + 6);
    walker.yaw = 0;
    walker.pitch = 0;
    setCameraMode('ground');
  };
  if(cameraMode==='aerial'){
    controls.target.set(b.x,b.h/2,b.z);
    camera.position.set(b.x+35,b.h+30,b.z+45);
  }
}

function showCampus(reset=true){
  mode='campus';
  campus.visible=true;
  if(indoorGroup){scene.remove(indoorGroup);indoorGroup=null;}
  indoor.hidden=true;
  if(reset){
    setActive(null);
    details.innerHTML='<h2>選擇建築</h2><p>點擊建築、大門光圈，或切換至地面漫遊模式走到大樓前互動。</p>';
  }
  setCameraMode(cameraMode);
}

async function enterIndoor(code){
  const b = buildings.get(code);
  if(!b) return;
  if(b.dorm){ selectBuilding(code); return; }

  mode='indoor';
  campus.visible=false;
  indoor.hidden=false;
  entrancePrompt.hidden=true;
  crosshair.hidden=true;
  controls.enabled=true;
  floorSelect.innerHTML='';

  let floorRows=[];
  try {
    const r=await fetch(`/api/buildings/${encodeURIComponent(code)}/floors`);
    if(r.ok) floorRows=await r.json();
  } catch(e){ console.warn('樓層 API 離線，改用內建樓層資料'); }

  // 若資料庫尚未建立樓層，提供內建示範樓層，方便逐步擴充與預覽
  if(!floorRows.length){
    const fallbackFloors = verifiedSpaces[code]
      ? Object.keys(verifiedSpaces[code]).map(n => ({ floorId: -Number(n), floorNumber: Number(n), floorLabel: `${n}F`, isVerified: false }))
      : [{ floorId: -1, floorNumber: 1, floorLabel: '1F（預設示意）', isVerified: false }];
    floorRows = fallbackFloors;
  }

  floorRows.forEach(f=>floorSelect.add(new Option(`${f.floorLabel}${f.isVerified?'（已核對）':'（待確認／示意）'}`,String(f.floorId))));
  floorSelect.onchange=()=>drawDbFloor(code,Number(floorSelect.value));
  await drawDbFloor(code,Number(floorSelect.value));
}

function drawFloor(code, f, roomItems){
  if(indoorGroup) scene.remove(indoorGroup);
  indoorGroup=new THREE.Group();
  scene.add(indoorGroup);
  const b=buildings.get(code);

  // 地板與外牆
  box(indoorGroup,56,.5,38,0,.25,0,mat(0xe9e1d3));
  box(indoorGroup,56,5.5,.5,0,3,-18.75,mat(0xd5cec0));
  box(indoorGroup,56,5.5,.5,0,3,18.75,mat(0xd5cec0));
  box(indoorGroup,.5,5.5,38,-27.75,3,0,mat(0xd5cec0));
  box(indoorGroup,.5,5.5,38,27.75,3,0,mat(0xd5cec0));

  // 中央走廊
  box(indoorGroup,54,.08,6,0,.55,0,mat(0xc3ccd1));

  // 隔間與教室配置
  const displayRooms = roomItems.length ? roomItems : [{roomCode:'', name:'走廊與公共空間', spaceType:'公共區', verificationStatus:'待確認'}];
  const cols = Math.max(3, Math.ceil(displayRooms.length / 2));
  const roomW = 50 / cols;

  displayRooms.forEach((r, idx) => {
    const isNorth = idx % 2 === 0;
    const col = Math.floor(idx / 2);
    const rx = -25 + roomW * (col + 0.5);
    const rz = isNorth ? -10.5 : 10.5;

    // 隔間牆
    if (col > 0) {
      box(indoorGroup,.4,4.8,14,-25 + roomW * col,2.9,rz,mat(0xdfd7c8));
    }
    // 走廊側隔牆與門洞
    box(indoorGroup,roomW - 2.4,4.8,.4,rx,2.9,isNorth ? -3.2 : 3.2,mat(0xdfd7c8));

    // 房間標牌
    const title = `${r.roomCode ? r.roomCode + ' ' : ''}${r.name}`;
    const s = label(title, '#1a4263ee');
    s.scale.set(11, 4.1, 1);
    s.position.set(rx, 6.2, rz);
    indoorGroup.add(s);
  });

  controls.target.set(0, 2, 0);
  camera.position.set(0, 46, 48);
  modeEl.textContent = `🏢 ${code} 棟 ${f}F｜室內樓層導覽`;
  hintEl.textContent = '室內導覽：左鍵旋轉 · 滾輪縮放 · 切換左側樓層選單 · 按 ESC 返回校園';
}

async function drawDbFloor(code, floorId){
  const b = buildings.get(code);
  const floorName = floorSelect.selectedOptions[0]?.textContent || '1F';
  const floorNum = Number(floorName.match(/-?\d+/)?.[0] || 1);
  let spaces = [];

  if (floorId > 0) {
    try {
      const response = await fetch(`/api/floors/${floorId}/spaces`);
      if (response.ok) spaces = await response.json();
    } catch(e) { console.warn(e); }
  } else if (verifiedSpaces[code] && verifiedSpaces[code][floorNum]) {
    spaces = verifiedSpaces[code][floorNum].map(txt => ({
      roomCode: '',
      name: txt,
      spaceType: '空間',
      verificationStatus: '內建示意'
    }));
  }

  drawFloor(code, floorNum, spaces);

  floorRoomsDiv.replaceChildren();
  if (!spaces.length) {
    const empty = document.createElement('p');
    empty.className = 'notice';
    empty.textContent = '此樓層尚未建立空間資料，可至「樓層空間管理」新增教室。';
    floorRoomsDiv.appendChild(empty);
  } else {
    for (const s of spaces) {
      const card = document.createElement('div');
      card.className = 'room-card';
      card.innerHTML = `<strong>${escapeHtml((s.roomCode ? s.roomCode + ' ' : '') + s.name)}</strong><small>${escapeHtml(s.spaceType || '空間')}｜${escapeHtml(s.verificationStatus || '待確認')}</small>`;
      floorRoomsDiv.appendChild(card);
    }
  }

  details.innerHTML = `<h2>${code} 棟｜${escapeHtml(floorName)}</h2><p>${b.name}</p><button id="backCampusBtn">← 返回校園戶外</button>`;
  document.querySelector('#backCampusBtn').onclick = () => showCampus(false);
}

function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

function renderList(query=''){
  list.innerHTML='';
  DATA.filter(([code,name])=>(code+' '+name).toLowerCase().includes(query.trim().toLowerCase())).forEach(([code,name])=>{
    const btn=document.createElement('button');
    btn.textContent=code;
    btn.title=name;
    btn.dataset.code=code;
    btn.onclick=()=>selectBuilding(code);
    list.appendChild(btn);
  });
  if(current)setActive(current);
}
renderList();

const apiStatus=document.createElement('p');
apiStatus.className='notice';
apiStatus.textContent=apiConnected?'資料庫狀態：已連線 SQL Server 即時 API':'資料庫狀態：離線模式（顯示內建示範資料）';
list.before(apiStatus);

search.addEventListener('input',()=>renderList(search.value));
search.addEventListener('keydown',e=>{if(e.key==='Enter'){const first=list.querySelector('button');if(first)selectBuilding(first.dataset.code);}});
document.querySelector('#campusBtn').onclick=()=>showCampus(true);
document.querySelector('#resetBtn').onclick=()=>{
  if(mode==='campus'){
    if(cameraMode==='ground'){
      walker.pos.set(18,walker.eyeHeight,108);
      walker.yaw=0;walker.pitch=0;
      updateWalkerCamera();
    } else {
      showCampus(true);
    }
  } else {
    drawDbFloor(current,Number(floorSelect.value));
  }
};

// 支援點擊建築本體或建築入口光圈／大門
let pointerDownPos = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', e => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener('click', e => {
  if(mode !== 'campus') return;
  // 避免拖曳視角放開時誤觸點擊
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;

  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  // 優先偵測入口互動物件（點擊大門或光圈直接進入大樓）
  const entHit = raycaster.intersectObjects(entrancePickables)[0];
  if (entHit && entHit.object.userData.entranceCode) {
    handleEntranceAction(entHit.object.userData.entranceCode);
    return;
  }

  const hit = raycaster.intersectObjects(pickables)[0];
  if (hit) selectBuilding(hit.object.userData.code);
});

function resize(){
  const w=view.clientWidth,h=view.clientHeight;
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}
new ResizeObserver(resize).observe(view);
resize();
document.querySelector('#loading').remove();

let lastTime = performance.now();
function animate(now){
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // 入口互動光圈呼吸動畫
  const pulse = 1 + Math.sin(now * 0.004) * 0.12;
  for (const ent of buildingEntrances) {
    if (ent.ring) ent.ring.scale.set(pulse, pulse, 1);
  }

  if (cameraMode === 'ground' && mode === 'campus') {
    updateFirstPerson(dt);
  } else {
    controls.update();
  }
  renderer.render(scene, camera);
}
animate(lastTime);

// 匯出建築清單 CSV
document.querySelector('#exportBtn').addEventListener('click',()=>{
 const rows=[['BuildingCode','BuildingName','ModelStatus','PositionStatus'],...DATA.map(([code,name])=>[code,name,'DEMO','UNVERIFIED'])];
 const csv='\uFEFF'+rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='LHU_buildings_V16_reference.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

// 搜尋教室／空間
const roomSearch=document.querySelector('#roomSearch'),roomResults=document.querySelector('#roomResults');
roomSearch.addEventListener('input',async()=>{
 const q=roomSearch.value.trim();roomResults.replaceChildren();if(!q)return;
 try{
   const r=await fetch('/api/spaces/search?q='+encodeURIComponent(q));
   if(!r.ok)return;
   for(const item of (await r.json()).slice(0,12)){
     const b=document.createElement('button');
     b.textContent=`${item.buildingCode} ${item.floorNumber}F｜${item.roomCode} ${item.name}`;
     b.style.cssText='display:block;width:100%;margin:5px 0;text-align:left';
     b.onclick=async()=>{
       setActive(item.buildingCode);
       await enterIndoor(item.buildingCode);
       floorSelect.value=String(item.floorId);
       await drawDbFloor(item.buildingCode,item.floorId);
     };
     roomResults.appendChild(b);
   }
 }catch(e){console.warn(e);}
});

// 示範導航路線
const startSel=document.getElementById('routeStart'),endSel=document.getElementById('routeEnd');
for(const [code,name] of DATA){startSel.add(new Option(`${code}｜${name}`,code));endSel.add(new Option(`${code}｜${name}`,code));}
endSel.selectedIndex=Math.max(0,DATA.length-1);
let routeVisual=null;
function removeRoute(){if(routeVisual){scene.remove(routeVisual);routeVisual.geometry.dispose();routeVisual.material.dispose();routeVisual=null;}}
function demoGraph(){
  const nodes=DATA.map(([code])=>({code,x:buildings.get(code).x,z:buildings.get(code).z}));
  const edges=new Map(nodes.map(n=>[n.code,[]]));
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
    const a=nodes[i],b=nodes[j],dx=Math.abs(a.x-b.x),dz=Math.abs(a.z-b.z);
    if((dx<.01&&dz<=49)||(dz<.01&&dx<=33)){const d=Math.hypot(dx,dz);edges.get(a.code).push([b.code,d]);edges.get(b.code).push([a.code,d]);}
  }
  return edges;
}
function shortestDemoPath(start,end){
  const graph=demoGraph(),dist=new Map([...graph.keys()].map(k=>[k,Infinity])),prev=new Map(),todo=new Set(graph.keys());
  dist.set(start,0);
  while(todo.size){
    let u=[...todo].reduce((a,b)=>dist.get(a)<=dist.get(b)?a:b);
    if(!Number.isFinite(dist.get(u)))break;
    todo.delete(u);if(u===end)break;
    for(const [v,w] of graph.get(u)){const alt=dist.get(u)+w;if(alt<dist.get(v)){dist.set(v,alt);prev.set(v,u);}}
  }
  if(!Number.isFinite(dist.get(end)))return null;
  const path=[];for(let u=end;u!==undefined;u=prev.get(u))path.unshift(u);
  return path;
}
document.getElementById('routeBtn').onclick=()=>{
  removeRoute();showCampus(false);
  const start=startSel.value,end=endSel.value,path=shortestDemoPath(start,end);
  const output=document.getElementById('routeResult');
  if(!path){output.textContent='示範路網中沒有可用路線';return;}
  const pts=path.map(code=>{const b=buildings.get(code);return new THREE.Vector3(b.x,1.3,b.z);});
  if(pts.length===1)pts.push(pts[0].clone().add(new THREE.Vector3(.01,0,.01)));
  const curve=new THREE.CatmullRomCurve3(pts);
  routeVisual=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(16,pts.length*16),.8,8,false),new THREE.MeshBasicMaterial({color:0xffb020}));
  scene.add(routeVisual);
  output.textContent='示範路線：'+path.join(' → ')+'（依示意座標計算，不可用於實際導航）';
};
document.getElementById('clearRoute').onclick=()=>{removeRoute();document.getElementById('routeResult').textContent='';};
