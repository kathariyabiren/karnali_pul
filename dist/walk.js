import {flightFilter} from './antialias.js';
import {buildTransmission} from './transmission.js?v=satin-steel';
import {detailField,finish,headlamp,tailLamp} from './surface-detail.js';
import * as T from 'three';
import {addGroundTiles} from './ground-tiles.js';
import {canalTerrainOffsets,canalTerrainRows,canalTerrainSpacing,canalTerrainStart} from './map/canal-elevation.js';
import {createDrive} from './drive.js?v=cockpit';
import {createGreetings} from './greetings.js?v=namaste';
import {createSceneAudio} from './scene-audio.js?v=first-person-drive';
import {createTouchDial} from './touch-dial.js?v=move-and-look';
import {monitorQuality} from './mobile-quality.js?v=frame-budget';
import {addCloudShadows,addTerrainDetail,cloudShadowSource,createSkyMaterial} from './landscape.js?v=graded-wing';
import {addVegetation} from './vegetation.js?v=canopy-lod';
import {createBoat,raftLength,raftWidth} from './boat.js?v=valley-detail';
import {createBoat as createMotorboat} from './motorboat.js?v=valley-detail';
import {addPavementDetail,buildApproaches,setPavementUV} from './approaches.js?v=stair-landing';
import {createBazarActivity} from './bazar-activity.js?v=garments';
import {buildChisapani} from './town.js?v=canal-verge';
import {addTelecomTower,inMastYard} from './telecom.js';
import {createIrrigationIntake} from './irrigation.js?v=canal-verge';

const $ = selector => document.querySelector(selector);
const scene = new T.Scene();
const bridge = new T.Group();
scene.add(bridge);
const camera = new T.PerspectiveCamera(61, 1, 0.1, 12000);
let renderer;
try{
  renderer=new T.WebGLRenderer({antialias:true});
}catch(error){
  throw new Error('The browser could not start WebGL 2. Check that hardware acceleration is enabled.',{cause:error});
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
$('#world').append(renderer.domElement);
const canvas = renderer.domElement;
scene.fog = new T.FogExp2(0xa9bcc9, .00037);

const sunDirection = new T.Vector3();
const sun = new T.DirectionalLight(0xffdfb4, 2.55);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.near=1;
sun.shadow.camera.far=530;
sun.shadow.normalBias=.06;
scene.add(sun.target);
const ambient = new T.HemisphereLight();
scene.add(sun,ambient);

const sky = new T.Mesh(new T.SphereGeometry(10500,40,24),createSkyMaterial(sunDirection));
scene.add(sky);

// Capture the actual sky once per lighting preset for indirect light and
// glossy reflections on paint, metalwork, windscreens and wet surfaces.
const skyProbeScene=new T.Scene();
skyProbeScene.add(new T.Mesh(sky.geometry,sky.material));
const skyTarget=new T.WebGLCubeRenderTarget(64);
const skyProbe=new T.CubeCamera(1,12000,skyTarget);
scene.environment=skyTarget.texture;

const latitude=28.64042, longitude=81.28458;
const axisEast=.750/Math.hypot(.750,.661), axisSouth=.661/Math.hypot(.750,.661);
// Representative equinox day in local solar time. Convert east/north/up
// into the same bridge coordinates used to register the DEM and imagery.
function daylightDirection(hour){
  const angle=(hour-12)*Math.PI/12;
  const east=-Math.sin(angle);
  const south=Math.sin(latitude*Math.PI/180)*Math.cos(angle);
  const up=Math.cos(latitude*Math.PI/180)*Math.cos(angle);
  return [east*axisEast+south*axisSouth,up,-east*axisSouth+south*axisEast];
}
const lighting={
  sunrise:{
    direction:daylightDirection(6.5), sun:[0xffb981,2.0], ambient:[0xa7bcf0,0x8a6859,.94],
    fog:[0xb7a9ad,.00047], horizonTint:[.59,.38,.33], zenithTint:[.063,.17,.36],
    glowTint:[.56,.22,.07], diskTint:[1,.72,.40], cloudTint:[1.03,.72,.72],
    cloudLight:[1,.72,.57], haloFalloff:10, waterLight:.72, glint:[.92,.55,.30]
  },
  afternoon:{
    direction:daylightDirection(14.75), sun:[0xffe7c7,2.80], ambient:[0xd1e4f8,0x92836b,1.73],
    exposure:1.10,
    fog:[0xa9bfce,.00048], horizonTint:[.57,.70,.81], zenithTint:[.075,.248,.53],
    glowTint:[.24,.13,.055], diskTint:[.98,.79,.54], cloudTint:[1,1,1],
    cloudLight:[.94,.93,.88], haloFalloff:14, waterLight:1.08, glint:[.87,.68,.43]
  },
  sunset:{
    direction:daylightDirection(17.5), sun:[0xff9a67,1.78], ambient:[0x9bace4,0x87635f,.79],
    fog:[0xa18c9e,.00046], horizonTint:[.55,.245,.18], zenithTint:[.049,.079,.225],
    glowTint:[.72,.22,.048], diskTint:[1,.56,.27], cloudTint:[.88,.51,.59],
    cloudLight:[1,.59,.41], haloFalloff:8, waterLight:.59, glint:[.94,.43,.20]
  },
  night:{
    direction:[.36,.53,-.77], sun:[0xa7bfff,.46], ambient:[0x748cbc,0x515b76,.57],
    fog:[0x25354b,.00037], horizonTint:[.024,.041,.082], zenithTint:[.004,.010,.032],
    glowTint:[.04,.073,.15], diskTint:[.73,.82,1], cloudTint:[.065,.088,.15],
    cloudLight:[.047,.067,.113], haloFalloff:23, waterLight:.19, glint:[.13,.20,.34]
  }
};
const waterLight={value:1};
const waterGlint={value:new T.Vector3()};
const waterHaze={value:new T.Color()};

function applyLighting(time){
  const preset=lighting[time];
  renderer.toneMappingExposure=preset.exposure??1;
  sunDirection.fromArray(preset.direction).normalize();
  sun.color.setHex(preset.sun[0]);
  sun.intensity=preset.sun[1];
  ambient.color.setHex(preset.ambient[0]);
  ambient.groundColor.setHex(preset.ambient[1]);
  ambient.intensity=preset.ambient[2];
  scene.fog.color.setHex(preset.fog[0]);
  scene.fog.density=preset.fog[1];
  const uniforms=sky.material.uniforms;
  for(const name of ['horizonTint','zenithTint','glowTint','diskTint','cloudTint','cloudLight']){
    uniforms[name].value.setRGB(...preset[name]);
  }
  uniforms.haloFalloff.value=preset.haloFalloff;
  uniforms.night.value=time==='night'?1:0;
  headlamp.emissiveIntensity=uniforms.night.value?2.4:.04;
  tailLamp.emissiveIntensity=uniforms.night.value?1.15:.025;
  skyProbe.update(renderer,skyProbeScene);
  scene.environmentIntensity=.15;
  waterLight.value=preset.waterLight;
  waterGlint.value.fromArray(preset.glint);
  if(time==='afternoon') waterHaze.value.setRGB(.40,.51,.59);
  else waterHaze.value.copy(scene.fog.color);
}

const timeSelect=$('#time-of-day');
applyLighting(timeSelect.value);
timeSelect.addEventListener('change',()=>applyLighting(timeSelect.value));

let seed=4145;
function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
const clamp = T.MathUtils.clamp;
const xStart=-325, xEnd=175, deck=23;
const deckWidth=11.30, trussOffset=5, pedestrianRail=4.65, trafficRail=3.65;
// Stage 4 profile shows a 300 m vertical curve connecting ±1.5% grades.
function grade(x){
  const curveX=clamp(x,-150,150);
  return deck-.00005*curveX*curveX-.015*Math.abs(x-curveX);
}
const deckSurface=(x,z)=>grade(x)-.015*Math.abs(z);
const material = (color, extra) => new T.MeshStandardMaterial({color,...extra});
const cube = new T.BoxGeometry();
const concrete = finish(material(0x9e9a86),'concrete');
const steel = finish(material(0xb7c99e,{metalness:.19,roughness:.67}),'paint');
const rail = finish(material(0xb4b1aa,{metalness:.43,roughness:.46}),'metal');
const stay = material(0x526878,{metalness:.25});
const joint = material(0x504d45);
const towerSeam = material(0x6b8477);
const towerSplice = finish(material(0xaabf97,{metalness:.19,roughness:.67}),'paint');
const towerFastener = material(0x97af88,{metalness:.23,roughness:.62});
const marker = material(0xe59361);
const markerShape = new T.SphereGeometry(1,10,7);
const lamp = material(0x676d64);
const batches = new Map();
const dummy = new T.Object3D();
function piece(geometry, surface, x,y,z,w,h,d, rotation){
  dummy.position.set(x,y,z);
  dummy.scale.set(w,h,d);
  dummy.quaternion.copy(rotation ?? identity);
  dummy.updateMatrix();
  if(!batches.has(surface)) batches.set(surface,new Map());
  const shapes=batches.get(surface);
  if(!shapes.has(geometry)) shapes.set(geometry,[]);
  shapes.get(geometry).push(dummy.matrix.clone());
}
const identity = new T.Quaternion();
function box(surface,x,y,z,w,h,d){
  piece(cube,surface,x,y,z,w,h,d);
}
const cylinder = new T.CylinderGeometry(1,1,1,8);
const up = new T.Vector3(0,1,0);
function beam(surface,a,b,width,round=false){
  const delta=new T.Vector3(...b).sub(new T.Vector3(...a));
  const center=new T.Vector3(...a).addScaledVector(delta,.5);
  const length=delta.length();
  const q=new T.Quaternion().setFromUnitVectors(up,delta.normalize());
  piece(round?cylinder:cube,surface,...center,width,length,width,q);
}
// Kawasaki as-built drawings, part 2 pp. 19–20 and part 3 pp. 12–13.
const anchorPaint=finish(material(0x91aa92,{metalness:.32,roughness:.58}),'paint');
const anchorPin=material(0x758e7d,{metalness:.48,roughness:.54});
const cableCover=material(0x282a2a,{metalness:.16,roughness:.7});
const pinHead=new T.CylinderGeometry(1,1,1,12);
const hexNut=new T.CylinderGeometry(1,1,1,6);
const gussetShape=new T.Shape();
gussetShape.moveTo(-1,-.40);
gussetShape.lineTo(-1,-.29);
gussetShape.lineTo(-.12,.226);
gussetShape.quadraticCurveTo(.13,.29,.238,.09);
gussetShape.quadraticCurveTo(.275,-.03,.185,-.19);
gussetShape.lineTo(.065,-.40);
gussetShape.closePath();
const gussetPlate=new T.ExtrudeGeometry(gussetShape,{depth:1,bevelEnabled:false});
gussetPlate.translate(0,0,-.5);
const collarShape=new T.Shape();
collarShape.absarc(.22,0,.17,-Math.PI/2,Math.PI/2,false);
collarShape.lineTo(-.22,.17);
collarShape.absarc(-.22,0,.17,Math.PI/2,Math.PI*1.5,false);
collarShape.closePath();
const collarPlate=new T.ExtrudeGeometry(collarShape,{depth:.06,bevelEnabled:false,curveSegments:8});
collarPlate.rotateZ(Math.PI/2);
collarPlate.rotateX(Math.PI/2);
const bardiyaGussetShape=new T.Shape();
bardiyaGussetShape.moveTo(-.46,-.62);
bardiyaGussetShape.lineTo(-.31,.02);
bardiyaGussetShape.bezierCurveTo(-.27,.39,.28,.39,.32,.02);
bardiyaGussetShape.lineTo(.44,-.62);
bardiyaGussetShape.closePath();
const bardiyaGusset=new T.ExtrudeGeometry(bardiyaGussetShape,{depth:1,bevelEnabled:false});
bardiyaGusset.translate(0,0,-.5);
const reverseGusset=new T.Quaternion().setFromAxisAngle(up,Math.PI);
const pinRotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);

// Part 2 p. 9, Cable Stress Sheet and Geometry. A is the nominal truss
// station from Appendix I, B is the deck pin, and D is the top cable socket.
// B and D are rounded to the precision readable in the scan.
const cableTowerStation=333;
const cableElevationDatum=75.45;
const staySchedule=[
  // A offset, B station, B elevation, D station, D elevation
  [-290,45.4,95.8,330.9,216.3],
  [-270,65.4,96.1,330.9,215.1],
  [-250,85.0,96.3,330.9,214.6],
  [-230,104.8,96.6,330.9,213.9],
  [-210,124.6,96.9,330.9,211.9],
  [-190,144.5,97.2,330.9,210.7],
  [-170,164.3,97.5,330.9,209.6],
  [-150,184.2,97.8,330.9,208.4],
  [-130,204.0,98.1,330.8,207.1],
  [-110,223.9,98.3,330.8,205.8],
  [-90,243.7,98.5,330.7,204.3],
  [-70,263.5,98.7,330.7,202.5],
  [-50,283.6,98.8,330.8,200.8],
  [-30,303.2,98.8,330.9,198.6],
  [-10,323.1,98.9,331.0,195.6],
  [10,342.8,98.9,335.0,195.6],
  [30,362.8,98.8,335.1,198.4],
  [50,382.6,98.7,335.2,200.7],
  [70,402.4,98.5,335.3,202.6],
  [90,422.3,98.4,335.3,204.2],
  [110,442.1,98.3,335.3,205.7],
  [130,462.0,98.0,335.2,207.1],
  [150,481.8,97.8,335.2,208.4],
  [160,491.6,97.8,335.2,209.6],
  [161.67,493.2,97.8,335.8,210.5],
  [163.33,494.9,97.8,335.9,211.6],
  [165,496.6,97.7,335.9,212.5],
  [166.67,498.4,97.7,335.9,213.6],
  [168.33,500.0,97.6,336.0,214.6],
  [170,501.6,97.6,336.8,215.7]
];

function addDeckAnchorage(x,pin,towerPoint,diameter){
  const hand=-Math.sign(x);
  const crowded=x>=160;
  const {x:pinX,z:edge}=pin;
  const deckY=deckSurface(pinX,edge);
  const axis=towerPoint.clone().sub(pin).normalize();
  // Keep the socket on the stay axis, with its U-bolt legs stacked in
  // the vertical plane through the stay as seen from the walkway.
  const vertical=up.clone().addScaledVector(axis,-axis.y).normalize();
  const normal=axis.clone().cross(vertical);
  const frame=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,axis,vertical));
  const at=(along,offset=0)=>pin.clone().addScaledVector(axis,along).addScaledVector(vertical,offset);

  addTowerSocket(pin,towerPoint,axis,diameter);
  const baseLength=crowded?.91:Math.max(1.03,Math.abs(pinX-x)+.38);
  const plate=crowded?bardiyaGusset:gussetPlate;
  const plateHeight=(pin.y-deckY-.08)/(crowded?.62:.40);
  piece(plate,anchorPaint,...pin,baseLength,plateHeight,.105,hand<0?reverseGusset:identity);
  const shoeX=crowded?pinX:pinX-hand*baseLength*.37;
  box(anchorPin,shoeX,deckY+.066,edge,baseLength*(crowded?1:1.30),.07,.36);
  piece(pinHead,anchorPin,...pin,.152,.58,.152,pinRotation);
  for(const side of [-1,1]){
    piece(hexNut,anchorPaint,pin.x,pin.y,pin.z+side*.306,.103,.055,.103,pinRotation);
  }
  for(let i=0;i<5;i++){
    const boltX=shoeX+baseLength*(i-2)*.17;
    for(const side of [-1,1]){
      piece(hexNut,anchorPin,boltX,deckY+.112,edge+side*.127,.033,.028,.033);
    }
  }

  const halfWidth=.22;
  // The two protected U-bolt legs wrap around the transverse pin below the socket.
  for(let i=0;i<10;i++){
    const t0=Math.PI*i/10,t1=Math.PI*(i+1)/10;
    const a=at(-.20*Math.sin(t0),halfWidth*Math.cos(t0));
    const b=at(-.20*Math.sin(t1),halfWidth*Math.cos(t1));
    beam(anchorPaint,[...a],[...b],.069,true);
  }
  const socketEnd=crowded?1.04:1.22;
  for(const side of [-1,1]){
    beam(anchorPaint,[...at(.03,side*halfWidth)],[...at(socketEnd,side*halfWidth)],.091,true);
    piece(hexNut,anchorPin,...at(socketEnd+.08,side*halfWidth),.115,.145,.115,frame);
  }
  for(const distance of [.23,socketEnd]){
    piece(collarPlate,anchorPaint,...at(distance),1,1,1,frame);
  }
  beam(anchorPin,[...at(.18)],[...at(socketEnd+.11)],.16,true);
  const coverRadius=Math.max(.094,diameter*.71);
  const coverEnd=Math.max(socketEnd+.38,1.95/axis.y);
  beam(cableCover,[...at(socketEnd+.08)],[...at(coverEnd)],coverRadius,true);
  for(const distance of [socketEnd+.14,coverEnd-.055]){
    beam(anchorPin,[...at(distance-.025)],[...at(distance+.025)],coverRadius+.012,true);
  }
}

// Typical nominal sections from the truss elevation and cross section.
const trussSection={
  upper:[.47,.46,.027,.022],lower:[.36,.44,.025,.019],
  diagonal:[.35,.25,.017,.012],vertical:[.23,.24,.016,.011],
  floor:[.70,.28,.026,.015],crossTie:[.22,.24,.016,.012],
  bottomBrace:[.23,.20,.015,.011],deep:[.39,.44,.026,.022]
};
const acrossDeck=new T.Vector3(0,0,1);
const alongDeckAxis=new T.Vector3(1,0,0);
const reflectedBeams=[];
function sectionBeam(surface,a,b,[depth,width,flange,web]){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const axis=end.clone().sub(start);
  const length=axis.length();
  axis.divideScalar(length);
  const transverse=Math.abs(axis.z)>.8?alongDeckAxis:acrossDeck;
  const across=transverse.clone().addScaledVector(axis,-transverse.dot(axis)).normalize();
  const normal=axis.clone().cross(across);
  // For horizontal cross beams, the web depth is vertical.
  const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,axis,across));
  const center=start.lerp(end,.5);
  // The reflected web and both flanges occupy less than a pixel at
  // typical flight distances. Keep their combined silhouette in one box.
  reflectedBeams.push(new T.Matrix4().compose(center,rotation,new T.Vector3(depth,length,width)));
  piece(cube,surface,...center,depth-2*flange,length,web,rotation);
  for(const side of [-1,1]){
    const flangeCenter=center.clone().addScaledVector(normal,side*(depth-flange)/2);
    piece(cube,surface,...flangeCenter,flange,length,width,rotation);
  }
}

function roadTexture(){
  const image=document.createElement('canvas');
  image.width=512;
  image.height=256;
  const ctx=image.getContext('2d');
  const pixels=ctx.createImageData(image.width,image.height);
  for(let y=0;y<image.height;y++){
    for(let x=0;x<image.width;x++){
      const i=(y*image.width+x)*4;
      const grit=(random()-.5)*24+(random()<.037?random()*35:0);
      const gray=115+grit;
      pixels.data.set([gray,gray*.98,gray*.945,255],i);
    }
  }
  ctx.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(image);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;

  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return texture;
}
// Kawasaki as-built typical section and truss elevation (parts 3 and 4).
function deckStrip(start,end,left,right,surface,offset=0,downward=false){
  const geometry=new T.PlaneGeometry(1,1,Math.ceil((end-start)/2.5),1);
  const positions=geometry.attributes.position, uv=geometry.attributes.uv;
  for(let index=0;index<positions.count;index++){
    const x=T.MathUtils.lerp(start,end,uv.getX(index));
    const z=T.MathUtils.lerp(left,right,downward?uv.getY(index):1-uv.getY(index));
    positions.setXYZ(index,x,deckSurface(x,z)+offset,z);
    if(surface.map) setPavementUV(uv,index,x,z);
  }
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,surface);
  mesh.receiveShadow=true;
  bridge.add(mesh);
}
const roadway=material(0xffffff,{map:roadTexture(),roughness:1});
addPavementDetail(roadway);
const configurePavement=roadway.onBeforeCompile;
roadway.customProgramCacheKey=()=>'bridge-lane-markings';
// Nepal Department of Roads Traffic Signs Manual, F5 (rural) and F9.
// Paint is shaded as part of the crowned pavement and receives bridge shadows.
roadway.onBeforeCompile=shader=>{
  configurePavement.call(roadway,shader);
  shader.uniforms.lampsOn=sky.material.uniforms.night;
  shader.fragmentShader='uniform float lampsOn;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float endDistance=min(abs(roadPosition.x+318.),abs(roadPosition.x-166.));
    vec2 lampOffset=vec2(endDistance,abs(roadPosition.y)-4.18);
    totalEmissiveRadiance+=vec3(.145,.110,.066)*lampsOn*exp(-dot(lampOffset,lampOffset)/42.);
  `);
  shader.vertexShader=`
    varying vec2 roadPosition;
    ${shader.vertexShader}
  `.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    roadPosition=transformed.xz;
  `);
  shader.fragmentShader=`
    varying vec2 roadPosition;
    float paintStripe(float lateral,float lineWidth,float dash,float period,float station){
      vec2 pixel=max(fwidth(roadPosition),vec2(.001));
      float crosswise=abs(lateral)-lineWidth*.5;
      float along=abs(mod(station-dash*.5+period*.5,period)-period*.5)-dash*.5;
      float coverage=1.-smoothstep(-pixel.y*.5,pixel.y*.5,crosswise);
      coverage*=1.-smoothstep(-pixel.x*.5,pixel.x*.5,along);
      return coverage;
    }
    ${shader.fragmentShader}
  `.replace('#include <map_fragment>',`
    #include <map_fragment>
    float station=roadPosition.x-(${xStart.toFixed(1)});
    float center=paintStripe(roadPosition.y,.10,2.,9.,station);
    float edge=paintStripe(abs(roadPosition.y)-${(trafficRail-.18).toFixed(2)},.10,2.,4.,station);
    if(station>=0.&&station<=${(xEnd-xStart).toFixed(1)}){
      float wear=.93+diffuseColor.r*.24;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.77,.69)*wear,center);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.58,.046)*wear,edge);
    }
  `);
};
const slabEdge=deckWidth/2;
deckStrip(xStart,xEnd,-trafficRail,0,roadway);
deckStrip(xStart,xEnd,0,trafficRail,roadway);
deckStrip(xStart,xEnd,-slabEdge,-trafficRail,concrete);
deckStrip(xStart,xEnd,trafficRail,slabEdge,concrete);
deckStrip(xStart,xEnd,-slabEdge,0,concrete,-.225,true);
deckStrip(xStart,xEnd,0,slabEdge,concrete,-.225,true);
for(const x of [xStart,xEnd-1]){
  for(const side of [-1,1]){
    const edge=side*slabEdge;
    const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-side*.015);
    piece(cube,joint,x,deckSurface(x,edge/2)+.002,edge/2,.13,.013,slabEdge,q);
  }
}
const topChord=-.48, bottomChord=topChord-3;
function alongDeck(surface,x,next,z,offset,width,round=false){
  beam(surface,[x,deckSurface(x,z)+offset,z],[next,deckSurface(next,z)+offset,z],width,round);
}
// Photo-based spacing. Resolve the heads in the steel finish instead of
// rendering thousands of tiny, overlapping meshes at grazing angles.
function rivetedSteel(kind){
  const paint=finish(material(kind==='splice'?0xafc298:0xb7c99e,{metalness:.19,roughness:.67}),'paint');
  const coat=paint.onBeforeCompile;
  paint.customProgramCacheKey=()=>'tower-rivets-'+kind;
  paint.onBeforeCompile=shader=>{
    coat(shader);
    const leg=kind==='leg',beam=kind==='beam';
    const frame=leg?'panelFrame':beam
      ?'vec3(position.z*length(instanceMatrix[2].xyz),position.y*length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)*.5)'
      :'vec3(position.x*length(instanceMatrix[0].xyz),position.z*length(instanceMatrix[2].xyz),length(instanceMatrix[0].xyz)*.5)';
    shader.vertexShader=(leg?'attribute vec3 panelFrame;\n':'')+'varying vec3 panel;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panel='+frame+';');
    shader.fragmentShader='varying vec3 panel;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float u=panel.x, v=panel.y;
      float edge=panel.z-abs(u);
      vec2 pixel=max(fwidth(panel.xy),vec2(.0001));
      float pitch=.088;
      ${leg?`
      // Four staggered centre lines and two lines at each outside edge.
      float joint=min(abs(u)-.176,edge-.176);
      float strip=1.-smoothstep(-pixel.x,pixel.x,joint);
      float seam=1.-smoothstep(.002,.006+pixel.x,abs(joint));
      diffuseColor.rgb*=1.-.055*strip-.22*seam*min(1.,.014/pixel.x);
      float column=abs(u)<.3?u:edge;
      vec2 grid=vec2(column,v)/pitch;
      grid.y+=.5*mod(floor(grid.x),2.);
      float mask=strip;
      // Short oxidation trails below occasional fasteners.
      float drop=mod(4.5-v,20.);
      float stain=exp(-abs(u-.135)*36.-drop*1.35);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.02,.70,.46),stain);
      `:beam?`
      float joint=abs(u)-(panel.z-.21);
      bool ends=abs(joint)<.155;
      vec2 grid=vec2(ends?joint:u,v)/pitch;
      float mask=ends?1.:1.-smoothstep(.085,.085+pixel.y,abs(v));
      diffuseColor.rgb*=1.-.07*mask;
      `:`
      // Six closely spaced courses across the projecting splice plates.
      vec2 grid=vec2(u/pitch,v/.09);
      float mask=1.-smoothstep(.255,.27,abs(v));
      `}
      vec2 footprint=pixel/pitch;
      float span=max(footprint.x,footprint.y);
      vec2 local=fract(grid)-.5;
      float aa=clamp(.48*span,.018,.45);
      float stud=1.-smoothstep(.255-aa,.265+aa,length(local));
      float relief=clamp(local.y*2.8-local.x*1.4-.35,-.74,.52);
      float resolved=1.-smoothstep(.34,1.05,span);
      diffuseColor.rgb*=1.+mask*mix(-.062,stud*relief,resolved);
    `);
  };
  return paint;
}
const legPaint=rivetedSteel('leg'),bandPaint=rivetedSteel('splice'),beamPaint=rivetedSteel('beam');

function taperedBox(stations,side,surface=steel,closeBase=true){
  const points=[], indices=[];
  for(const [height,center,length,width] of stations){
    const z=side*center;
    points.push(-length/2,deck+height,z-width/2, length/2,deck+height,z-width/2,
                 length/2,deck+height,z+width/2,-length/2,deck+height,z+width/2);
  }
  for(let layer=0;layer<stations.length-1;layer++){
    for(let edge=0;edge<4;edge++){
      const a=layer*4+edge,b=layer*4+(edge+1)%4;
      indices.push(a,a+4,b,b,a+4,b+4);
    }
  }
  const cap=(stations.length-1)*4;
  if(closeBase) indices.push(0,1,2,0,2,3);
  indices.push(cap,cap+2,cap+1,cap,cap+3,cap+2);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  const faces=geometry.toNonIndexed();
  geometry.dispose();
  faces.computeVertexNormals();
  if(surface===legPaint){
    // Work in metres on each face. Interpolate the half-width separately
    // so the outside rows follow the changing taper without stretching.
    const frame=[];
    for(let i=0;i<indices.length;i++){
      const vertex=indices[i];
      const [height,center,length,width]=stations[Math.floor(vertex/4)];
      const end=Math.abs(faces.attributes.normal.getX(i))>.5;
      const offset=end?points[vertex*3+2]-side*center:points[vertex*3];
      frame.push(offset,height,(end?width:length)/2);
    }
    faces.setAttribute('panelFrame',new T.Float32BufferAttribute(frame,3));
  }
  const mesh=new T.Mesh(faces,surface);
  mesh.castShadow=mesh.receiveShadow=true;
  bridge.add(mesh);
}
// Transverse view, part 5 page 15. The upper anchorage legs are
// nearly vertical above the upper portal beam.
function towerOffset(height){
  return height<91?7.42-.0244*height:5.1996-.01275*(height-91);
}
// Splice locations and bolt spacing are visual estimates. The inspection
// photos document tower panel joints and splice plates under the crossbeams.
// The 2020 site inspection noted coating wear around the underside splices.
function undersideSpliceMaterial(){
  const sheet=document.createElement('canvas');
  sheet.width=512;
  sheet.height=96;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#aabf97';
  ctx.fillRect(0,0,sheet.width,sheet.height);
  // Keep wear concentrated along the plate edges and out of the scenery RNG.
  let state=2063;
  const sample=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<440;i++){
    const x=sample()*sheet.width;
    const inset=sample()**3*11;
    const y=sample()<.5?inset:sheet.height-inset;
    ctx.fillStyle=i%3?'rgba(112,86,63,.38)':'rgba(112,119,91,.45)';
    ctx.fillRect(x,y,1+sample()**2*15,1+sample()*3);
  }
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  return material(0xffffff,{map,roughness:.82,metalness:.12});
}
const undersideSplice=undersideSpliceMaterial();
function addTowerSplice(center,horizontal,normal,width,finish=bandPaint){
  const across=new T.Vector3().crossVectors(horizontal,normal);
  const rotation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(horizontal,normal,across));
  const plate=center.clone().addScaledVector(normal,.010);
  piece(cube,finish,plate.x,plate.y,plate.z,width,.030,finish===bandPaint?.54:.61,rotation);
  if(finish===bandPaint) return;
  const columns=Math.max(2,Math.round(width/.24));
  for(const row of [-.22,-.09,.09,.22]){
    for(let column=0;column<columns;column++){
      const offset=(column/(columns-1)-.5)*(width-.20);
      const head=center.clone().addScaledVector(normal,.047)
        .addScaledVector(horizontal,offset).addScaledVector(across,row);
      piece(hexNut,towerFastener,head.x,head.y,head.z,.043,.045,.043,rotation);
    }
  }
}

function detailTowerLeg(stations,side){
  for(let height=10;height<=80;height+=10){
    const upper=stations.findIndex(station=>station[0]>height);
    const [low,high]=stations.slice(upper-1,upper+1);
    const span=high[0]-low[0],t=(height-low[0])/span;
    const [center,length,width]=low.slice(1).map((value,i)=>T.MathUtils.lerp(value,high[i+1],t));
    for(const face of [-1,1]){
      const xSlope=face*(high[2]-low[2])/(2*span);
      addTowerSplice(new T.Vector3(face*length/2,deck+height,side*center),new T.Vector3(0,0,1),
        new T.Vector3(face,-face*xSlope,0).normalize(),width-.16);
      if(face===-side&&height===40) continue; // Lower crossbeam intersection.
      const zSlope=(side*(high[1]-low[1])+face*(high[3]-low[3])/2)/span;
      addTowerSplice(new T.Vector3(0,deck+height,side*center+face*width/2),new T.Vector3(1,0,0),
        new T.Vector3(0,-face*zSlope,face).normalize(),length-.16);
    }
  }
}
// The aerial views show a slot on each end face, centered on the
// stay plane. Keep the measured outside taper and the scheduled pin axes.
const socketDepth=1.94;
const socketWeb=material(0x34413e,{metalness:.26,roughness:.79});
function addTowerSocket(pin,top,axis,diameter){
  // Measure inwards from either end face along the actual cable axis.
  // The roof narrows above 116 m. Shorten the steep inner sockets so
  // their collars remain above the upper crossbeam.
  const run=Math.abs(axis.x);
  const seat=top.clone().addScaledVector(axis,(Math.abs(top.x)-socketDepth)/run);
  const face=3.2-.3*T.MathUtils.smoothstep(seat.y-deck,116,120);
  const length=Math.min((face-.14-socketDepth)/run,1.78);
  const at=d=>seat.clone().addScaledVector(axis,-d);
  const rotation=new T.Quaternion().setFromUnitVectors(up,axis);
  piece(pinHead,anchorPin,...at((length-.12)/2),.145,length+.12,.145,rotation);
  piece(hexNut,towerSplice,...at(length),.197,.11,.197,rotation);
  piece(pinHead,cableCover,...at(length+.095),.102,.12,.102,rotation);
  beam(stay,[...seat],[...pin],diameter*.5,true);
}
function towerHead(stations,side){
  const slot=.39;
  for(const sign of [-1,1]){
    const cheeks=stations.map(([h,z,length,width])=>{
      const edge=z+sign*width/2,lip=trussOffset+sign*slot;
      return [h,(edge+lip)/2,length,Math.abs(edge-lip)];
    });
    taperedBox(cheeks,side,steel,false);
    // Shadowed steel returns are visible from oblique views, where the
    // outer cheek otherwise conceals the entire back of the channel.
    const lining=stations.map(([h,,length])=>[h,trussOffset+sign*(slot-.01),length-.06,.026]);
    taperedBox(lining,side,socketWeb,false);
    const [h,z,length,width]=cheeks.find(([height])=>height===106);
    const outer=side*sign;
    addTowerSplice(new T.Vector3(0,deck+h,side*z+outer*width/2),alongDeckAxis,
      new T.Vector3(0,sign*.01275,outer).normalize(),length-.12);
    for(const end of [-1,1]){
      addTowerSplice(new T.Vector3(end*length/2,deck+h,side*z),acrossDeck,
        new T.Vector3(end,0,0),width-.08);
    }
  }
  const top=stations.at(-1)[0];
  const web=stations.map(([h,,length])=>[h,trussOffset,Math.min(2*socketDepth,length-.02),2*slot+.015]);
  taperedBox(web,side,socketWeb,false);
  for(const sign of [-1,1]){
    const z=side*(trussOffset+sign*slot);
    for(const end of [-1,1]){
      for(let i=1;i<stations.length;i++){
        const edge=([h,,length])=>[end*(length/2-.025),deck+h,z];
        beam(towerSeam,edge(stations[i-1]),edge(stations[i]),.064);
      }
    }
  }

  // Roof plan from the overhead view. Local positive u faces away from the road.
  const y=deck+top+.15,center=side*stations.at(-1)[1];
  const at=(x,h,u)=>[x,y+h,center+side*u];
  const channel=trussOffset-Math.abs(center);
  const inner=channel-slot,outer=channel+slot;
  const cap=new T.Shape();
  const roofEnd=3.1;
  cap.moveTo(-roofEnd,-1.86);
  for(const end of [1,-1]){
    const near=end>0?inner:outer,far=end>0?outer:inner;
    cap.lineTo(end*roofEnd,-end*1.86);
    cap.lineTo(end*roofEnd,near);
    cap.lineTo(end*socketDepth,near);
    cap.lineTo(end*socketDepth,far);
    cap.lineTo(end*roofEnd,far);
    cap.lineTo(end*roofEnd,end*1.86);
  }
  const roof=new T.ExtrudeGeometry(cap,{depth:.16,bevelEnabled:false});
  roof.rotateX(Math.PI/2);
  if(side<0) roof.rotateY(Math.PI);
  piece(roof,steel,0,y,center,1,1,1);
  box(towerSeam,...at(.68,.022,1.1),.91,.048,.81);
  box(towerSplice,...at(.68,.059,1.1),.85,.04,.75);
  for(const sign of [-1,1]){
    const u=sign*1.76,lip=channel+sign*(slot+.04);
    box(towerSplice,...at(0,.04,lip),6.18,.085,.08);
    for(const x of [-3,-1.5,0,1.5,3]){
      beam(steel,at(x,0,u),at(x,1.05,u),.052);
    }
    for(const h of [.49,1.04]){
      beam(steel,at(-3,h,u),at(3,h,u),.052);
      beam(steel,at(sign*3,h,1.76),at(sign*3,h,outer+.04),.052);
    }
    beam(steel,at(sign*3,0,outer+.04),at(sign*3,1.05,outer+.04),.052);

    // Photo estimate: short open runners project past the roof at each
    // upright. The diagonal feet remain on the slab beside the cable slot.
    const tip=sign*(roofEnd+.35),heel=sign*.68;
    beam(steel,at(tip,-.08,-1.73),at(tip,-.08,-.25),.16);
    for(const offset of [-1.62,-.36]){
      beam(steel,at(sign*roofEnd,-.08,offset),at(tip-sign*.08,-.08,offset),.16);
      const crown=at(tip,2.78,offset);
      for(const x of [heel,tip]){
        box(towerSplice,...at(x,.046,offset),.34,.1,.27);
        beam(steel,at(x,.075,offset),crown,x===tip?.125:.115);
      }
      const tieX=T.MathUtils.lerp(heel,tip,(1.14-.075)/(2.78-.075));
      beam(steel,at(tip,1.14,offset),at(tieX,1.14,offset),.071);
    }
    box(steel,...at(tip,2.8,-.99),.23,.14,1.52);
    for(const h of [.54,1.14]){
      beam(steel,at(tip,h,-1.62),at(tip,h,-.36),.074);
    }
  }
}
// River photographs show flared plates at alternating Warren nodes.
// Stamp the fastener rows into the finish so distant heads fade below a pixel.
const nodeShape=new T.Shape([[-1.03,-.2],[1.03,-.2],[1.03,.43],[.73,.57],
  [-.73,.57],[-1.03,.43]].map(([x,y])=>new T.Vector2(x,y)));
const nodePlate=new T.ExtrudeGeometry(nodeShape,{depth:.14,bevelEnabled:false});
const nodePaint=material(0xb7c99e,{metalness:.19,roughness:.67});
nodePaint.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 plateXY;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nplateXY=position.xy;');
  shader.fragmentShader='varying vec2 plateXY;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 grid=plateXY/0.115;
    vec2 d=fract(grid+0.5)-0.5;
    float pixel=max(length(fwidth(grid)),0.01);
    float head=1.-smoothstep(.15-pixel*.5,.19+pixel*.5,length(d));
    diffuseColor.rgb*=1.+head*(d.y*3.-.32)*(1.-smoothstep(.26,.9,pixel));
  `);
};
const flipPlate=new T.Quaternion().setFromAxisAngle(acrossDeck,Math.PI);
const serviceLine=material(0xc29a48);
const railWeb=material(0x747675,{metalness:.31,roughness:.62});
const postCap=new T.CylinderGeometry(.094,.094,.115,12,1,false,-Math.PI/2,Math.PI);
postCap.rotateX(-Math.PI/2);
postCap.rotateY(Math.PI/2);
function railFoot(x,y,z){
  box(rail,x,y+.015,z,.21,.03,.25);
  for(const dx of [-.078,.078]) for(const dz of [-.099,.099]){
    piece(hexNut,railWeb,x+dx,y+.04,z+dz,.014,.021,.014);
  }
}
for(const side of [-1,1]){
  const edge=side*trussOffset;
  const walkRail=side*pedestrianRail, roadRail=side*trafficRail;
  for(let x=xStart;x<xEnd;x+=5){
    const next=x+5;
    for(const h of [.37,.80,1.23]) alongDeck(rail,x,next,walkRail,h,h===1.23?.046:.03,true);
    alongDeck(rail,x,next,roadRail,.38,.065,true);
    alongDeck(concrete,x,next,side*slabEdge,-.11,.225);
    sectionBeam(steel,[x,grade(x)+bottomChord,edge],[next,grade(next)+bottomChord,edge],trussSection.lower);
    // The final upper chord turns down into the intermediate chord at PP99.
    if(x<170) sectionBeam(steel,[x,grade(x)+topChord,edge],[next,grade(next)+topChord,edge],trussSection.upper);
    const lowAtStart=(x-xStart)%10===0;
    const y0=lowAtStart?bottomChord:topChord, y1=lowAtStart?topChord:bottomChord;
    sectionBeam(steel,[x,grade(x)+y0,edge],[next,grade(next)+y1,edge],trussSection.diagonal);
    sectionBeam(steel,[x,grade(x)+bottomChord,edge],[x,grade(x)+topChord,edge],trussSection.vertical);
    box(steel,x,grade(x)+topChord,edge,.60,.51,.49);
    box(steel,x,grade(x)+bottomChord,edge,.60,.41,.47);
    if(x>xStart&&x<170){
      piece(nodePlate,nodePaint,x,grade(x)+y0,edge+side*.21-.07,1,1,1,lowAtStart?identity:flipPlate);
      if(!lowAtStart&&staySchedule.some(([station])=>station===x)){
        for(const dx of [-.9,-.45,0,.45,.9]){
          box(steel,x+dx,grade(x+dx)-.58,edge+side*.33,.055,.62,.32);
        }
      }
    }
    const wire=(u,dip)=>[u,grade(u)-2.28-dip,edge+side*.4];
    beam(serviceLine,wire(x,0),wire(x+2.5,.075),.028,true);
    beam(serviceLine,wire(x+2.5,.075),wire(next,0),.028,true);
    beam(steel,[x,grade(x)-2.28,edge],wire(x,0),.045);
  }
  for(let x=xStart;x<=xEnd;x+=2.5){
    const y=deckSurface(x,walkRail),innerY=deckSurface(x,roadRail);
    railFoot(x,y,walkRail);
    railFoot(x,innerY,roadRail);
    box(railWeb,x,y+.63,walkRail,.033,1.22,.16);
    for(const dz of [-.084,.084]) box(rail,x,y+.63,walkRail+dz,.115,1.22,.02);
    piece(postCap,rail,x,y+1.24,walkRail,1,1,1);
    for(const h of [.37,.80,1.23]) box(rail,x,y+h,walkRail,.102,.138,.154);
    box(railWeb,x,innerY+.19,roadRail,.09,.34,.112);
  }

  // Transverse and longitudinal tower views, part 5 page 15. The scanned
  // linework supplies the leg and crossbeam proportions.
  const stations=[
    [-5,towerOffset(-5),4.4,4.1], [0,towerOffset(0),4.75,4.30], [18,towerOffset(18),4.0,3.98],
    [43,towerOffset(43),3.75,3.63], [86,towerOffset(86),3.55,3.36],
    [92,towerOffset(92),6.40,3.32], [106,towerOffset(106),6.40,3.32], [116,towerOffset(116),6.40,3.32],
    [120,towerOffset(120),5.80,3.21]
  ];
  const headStart=stations.findIndex(([h])=>h===86);
  taperedBox(stations.slice(0,headStart+1),side,legPaint);
  detailTowerLeg(stations,side);
  towerHead(stations.slice(headStart),side);
  let previousStay;

  for(const [index,[x,pinStation,pinElevation,towerStation,towerElevation]] of staySchedule.entries()){
    const pin=new T.Vector3(pinStation-cableTowerStation,pinElevation-cableElevationDatum,edge);
    const top=new T.Vector3(towerStation-cableTowerStation,towerElevation-cableElevationDatum,edge);
    const diameter=.083+(x<0?14-index:index-15)*.0036+(x>=160?.023:0);
    addDeckAnchorage(x,pin,top,diameter);
    // The long outer pair carries a string of warning spheres. Fine
    // cross ties link corresponding points on the fan.
    if(x<0){
      const ties=[.38,.62,.84].map(t=>top.clone().lerp(pin,t));
      if(previousStay&&x<=-50){
        ties.forEach((p,i)=>beam(stay,previousStay[i].toArray(),p.toArray(),.012,true));
      }
      previousStay=ties;
    }
    const marks=x===-290?[.105,.215,.325,.435,.545]:x===170?[.105]:[];
    for(const fraction of marks){
      const bead=top.clone().lerp(pin,fraction);
      piece(markerShape,marker,...bead,.457,.457,.457);
    }
  }
  for(const x of [-318,166]){
    const y=grade(x);
    beam(lamp,[x,y,side*5.3],[x,y+6,side*5.3],.075,true);
    beam(lamp,[x,y+6,side*5.3],[x,y+6.42,side*4.30],.055,true);
    box(lamp,x,y+6.40,side*4.18,.28,.12,.47);
    box(headlamp,x,y+6.32,side*4.18,.24,.045,.42);
  }
}
// Part 3 page 11 shows the two longitudinal stringers between the trusses.
for(const z of [-1.65,1.65]){
  for(let x=xStart;x<xEnd;x+=5){
    const next=x+5;
    const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),
      Math.atan2(grade(next)-grade(x),next-x));
    piece(cube,towerSeam,x+2.5,deckSurface(x+2.5,z)-.47,z,5,.49,.21,rotation);
  }
}
for(let x=xStart;x<=xEnd;x+=5){
  const y=grade(x);
  sectionBeam(steel,[x,y-.61,-trussOffset],[x,y-.61,trussOffset],trussSection.floor);
  // Part 3 p.11: the two knee braces terminate on a shared central
  // gusset, with a short horizontal tie just above the bottom chord.
  box(steel,x,y+bottomChord+.26,0,.022,.49,1.60);
  box(steel,x,y+bottomChord+.49,0,.21,.055,1.44);
  sectionBeam(steel,[x,y+bottomChord,-trussOffset],[x,y+bottomChord,trussOffset],trussSection.crossTie);
  for(const side of [-1,1]){
    sectionBeam(steel,[x,y-.99,side*4.22],[x,y+bottomChord+.24,side*.70],trussSection.bottomBrace);
    box(steel,x,y+bottomChord+.16,side*.73,.27,.36,.66);
    box(steel,x,y-.99,side*4.22,.28,.33,.49);
    if(x<xEnd){
      beam(steel,[x,y+bottomChord,side*trussOffset],
        [x+2.5,grade(x+2.5)+bottomChord,0],.14);
      beam(steel,[x+2.5,grade(x+2.5)+bottomChord,0],
        [x+5,grade(x+5)+bottomChord,side*trussOffset],.14);
    }
  }
}
// Part 3 pages 16 and 20 and part 2 page 1. The east anchor
// truss gains a second, 3.6 m tier from PP95 through PP99.
const deepChord=bottomChord-3.6;
for(const side of [-1,1]){
  const z=side*trussOffset;
  // Part 3 p.20: two subpanels on either side of the PP97 low node.
  // Their lower ends sit on the existing sloping main diagonals.
  for(const direction of [-1,1]){
    const at=(fraction,h)=>{
      const x=165+direction*5*fraction;
      return [x,grade(x)+h,z];
    };
    const inside=at(1/3,bottomChord+1);
    const outside=at(2/3,bottomChord+2);
    sectionBeam(steel,inside,at(1/3,topChord),trussSection.vertical);
    sectionBeam(steel,outside,at(2/3,topChord),trussSection.vertical);
    sectionBeam(steel,inside,at(.12,topChord),trussSection.vertical);
    sectionBeam(steel,outside,at(1/3,topChord),trussSection.vertical);
    for(const point of [inside,outside]) box(steel,...point,.43,.35,.27);
  }
  sectionBeam(steel,[150,grade(150)+bottomChord,z],[155,grade(155)+deepChord,z],trussSection.deep);
  for(let x=155;x<=175;x+=5){
    const base=[x,grade(x)+deepChord,z];
    const mid=[x,grade(x)+bottomChord,z];
    sectionBeam(steel,base,mid,trussSection.diagonal);
    if(x===175) continue;
    const next=x+5, highAtStart=(x-155)%10===0;
    sectionBeam(steel,base,[next,grade(next)+deepChord,z],trussSection.deep);
    sectionBeam(steel,highAtStart?mid:base,
      [next,grade(next)+(highAtStart?deepChord:bottomChord),z],trussSection.diagonal);
  }
}
for(let x=155;x<=175;x+=5){
  box(steel,x,grade(x)+deepChord,0,.30,.31,2*trussOffset);
}
for(const [top,bottom,length] of [[91.5,87.0,3.55],[45.7,39.7,3.78]]){
  const height=(top+bottom)/2;
  // End the beam at the inner faces. Extending to the leg axes exposed
  // overlapping steel at the 40 m joint, where the depths nearly coincide.
  const innerFoot=towerOffset(bottom)-(top>80?1.677:1.838);
  const innerCrown=towerOffset(top)-(top>80?1.662:1.807);
  const span=2*(innerFoot+.012);
  const girder=new T.BoxGeometry();
  const corners=girder.attributes.position;
  for(let i=0;i<corners.count;i++){
    if(corners.getY(i)>0) corners.setZ(i,Math.sign(corners.getZ(i))*(innerCrown+.012)/span);
  }
  girder.computeVertexNormals();
  piece(girder,beamPaint,0,deck+height,0,length,top-bottom,span);
  // The maintenance rail spans the clear opening above each crossbeam.
  const clear=innerCrown+.04;
  for(const sign of [-1,1]){
    const x=sign*(length/2-.16);
    for(const lift of [.51,1.02]) beam(rail,[x,deck+top+lift,-clear],[x,deck+top+lift,clear],.032,true);
    for(let i=0;i<=6;i++) box(rail,x,deck+top+.51,clear*(i/3-1),.055,1.02,.055);
  }
  for(const side of [-1,1]){
    addTowerSplice(new T.Vector3(0,deck+bottom,side*(towerOffset(height)-2.25)),
      new T.Vector3(1,0,0),new T.Vector3(0,-1,0),length-.18,undersideSplice);
  }
}
const upperTie=-.62, lowerTie=-3.29;
box(steel,0,deck+upperTie,0,3.55,.46,towerOffset(upperTie)*2);
box(steel,0,deck+lowerTie,0,3.55,.46,towerOffset(lowerTie)*2);
for(const side of [-1,1]){
  beam(steel,[0,deck+upperTie,side*towerOffset(upperTie)],[0,deck+lowerTie,0],.27);
}
// The two rounded noses share one continuous pier under the deck.
const pierPaint=finish(material(0x696461),'concrete');
const concreteFinish=pierPaint.onBeforeCompile;
pierPaint.customProgramCacheKey=()=> 'weathered-pier';
pierPaint.onBeforeCompile=shader=>{
  concreteFinish(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float runoff=texture2D(finishField,finishPoint.xz*.14+finishPoint.y*vec2(.0009,.0014)).r-.5;
    float scour=1.-smoothstep(5.,8.,finishPoint.y+runoff*1.5);
    diffuseColor.rgb*=1.+runoff*.65+scour*.64;
  `);
};
function buildTowerPier(){
  const y=deck-4,axis=towerOffset(-4);
  function roundedSlab(radius,top,depth,surface){
    const outline=new T.Shape();
    outline.moveTo(radius,-axis);
    outline.lineTo(radius,axis);
    outline.absarc(0,axis,radius,0,Math.PI,false);
    outline.lineTo(-radius,-axis);
    outline.absarc(0,-axis,radius,Math.PI,2*Math.PI,false);
    const solid=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:24});
    solid.rotateX(Math.PI/2);
    piece(solid,surface,0,top,0,1,1,1);
  }
  roundedSlab(5.4,0,4,concrete);
  roundedSlab(4.2,y,y,pierPaint);
  roundedSlab(4.23,y+.14,.14,concrete);
  for(const side of [-1,1]){
    const z=side*axis;
    box(towerSplice,0,y+.24,z,5.3,.2,4.46);
    for(const end of [-1,1]){
      box(steel,end*2.41,y+1.27,z,.46,.09,4.14);
      for(let i=-9;i<=9;i++){
        box(steel,end*2.41,y+.78,z+i*.217,.45,.94,.062);
      }
    }
    // Two rails follow the curved coping and return to the deck trusses.
    const path=[[4,side*5.58]];
    for(let i=0;i<=32;i++){
      const angle=Math.PI*i/32;
      path.push([4*Math.cos(angle),side*(axis+4*Math.sin(angle))]);
    }
    path.push([-4,side*5.58]);
    path.forEach(([x,u],i)=>{
      if(i===0||i===path.length-1||(i-1)%4===0){
        box(rail,x,y+.17,u,.18,.07,.18);
        beam(rail,[x,y+.17,u],[x,y+1.23,u],.039,true);
      }
      if(!i) return;
      const [px,pu]=path[i-1];
      for(const h of [.67,1.21]) beam(rail,[px,y+h,pu],[x,y+h,u],.032,true);
    });
  }
}
buildTowerPier();
for(const x of [xStart,xEnd]){
  const y=grade(x);
  box(concrete,x+Math.sign(x)*3.55,(y-3)/2,0,7.5,y-3,13);
}

const smallHardware=[];
for(const [surface,shapes] of batches){
  for(const [shape,matrices] of shapes){
    // Avoid sending every bolt along the entire span to the GPU. Keep the
    // original geometry and full coverage in the engineering drawing viewer.
    const range=shape===hexNut&&(surface===railWeb?46:surface===towerFastener?140:0);
    const chunks=new Map();
    for(const matrix of matrices){
      const key=range?Math.floor(matrix.elements[12]/32):0;
      if(!chunks.has(key)) chunks.set(key,[]);
      chunks.get(key).push(matrix);
    }
    for(const chunk of chunks.values()){
      const mesh=new T.InstancedMesh(shape,surface,chunk.length);
      chunk.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
      mesh.castShadow=surface===steel||surface===beamPaint||surface===stay||surface===rail||surface===concrete||surface===pierPaint;
      mesh.receiveShadow=mesh.castShadow;
      bridge.add(mesh);
      if(range){
        mesh.computeBoundingSphere();
        smallHardware.push({mesh,range});
      }
    }
  }
}
batches.clear();

const comparison=new URLSearchParams(location.search).get('drawing');
if(comparison){
  const {showDrawingView}=await import('./drawing-view.js');
  showDrawingView({scene,bridge,renderer,view:comparison,deck,deckSurface,grade,deckWidth,bottomChord});
}else{
  await runWalkthrough();
}

async function runWalkthrough(){
  camera.layers.enable(1);
  // Layer 1 contains fine detail for the main view. Layer 2 is only for
  // the river camera. The drawing viewer retains the original batches.
  // Keep the actual handrail tubes visible in long shots. Their brackets,
  // anchor hardware and service lines are smaller than a pixel by then.
  const deckDetails=new Set([railWeb,anchorPaint,serviceLine,nodePaint]);
  camera.layers.enable(3);
  for(const mesh of bridge.children){
    const {material,geometry}=mesh;
    if(deckDetails.has(material)||(material===rail&&geometry!==cylinder)||
       (material===anchorPin&&geometry!==pinHead)){
      mesh.layers.set(3);
    }else if(material===rail||material===anchorPin||material===cableCover||
       material===towerFastener||material===marker||(material===steel&&geometry===cube)){
      mesh.layers.set(1);
    }
  }
  const reflectedTruss=new T.InstancedMesh(cube,new T.MeshLambertMaterial({color:steel.color}),reflectedBeams.length);
  reflectedBeams.forEach((matrix,i)=>reflectedTruss.setMatrixAt(i,matrix));
  reflectedBeams.length=0;
  reflectedTruss.layers.set(2);
  bridge.add(reflectedTruss);
  bridge.updateMatrixWorld(true);
  bridge.traverse(object=>{object.matrixAutoUpdate=false;});
  // Feather the edge of the moving sun map for all shadow receivers.
  // Only the directional light uses getShadow in this scene.
  T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment.replace(
    'return mix( 1.0, shadow, shadowIntensity );',`
    vec2 edgeDistance=min(shadowCoord.xy,1.-shadowCoord.xy);
    float coverage=smoothstep(0.,.11,min(edgeDistance.x,edgeDistance.y));
    return mix(1.,shadow,shadowIntensity*coverage);`);
  // Give each stay a soft one-pixel edge in the current viewport. A
  // discrete MSAA coverage mask caused distant cables to turn into dots,
  // especially in the smaller, single-sample reflection buffer.
  const cableViewport=new T.Vector4();
  const cablePixels={value:0};
  stay.roughness=.78;
  stay.transparent=true;
  stay.depthWrite=false;
  const stayMesh=bridge.children.find(mesh=>mesh.material===stay);
  stayMesh.castShadow=false;
  stayMesh.onBeforeRender=(renderer,_,camera)=>{
    cablePixels.value=renderer.getCurrentViewport(cableViewport).w*camera.projectionMatrix.elements[5];
  };
  stay.onBeforeCompile=shader=>{
    shader.uniforms.cablePixels=cablePixels;
    const declarations='uniform float cablePixels; varying vec2 vCable;\n';
    shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mat4 cableView=modelViewMatrix*instanceMatrix;
      vec3 center=(cableView*vec4(0.,position.y,0.,1.)).xyz;
      vec3 axis=normalize(cableView[1].xyz);
      vec3 across=cross(axis,center);
      across/=max(.00001,length(across));
      float radius=length(cableView[0].xyz);
      float fringe=max(0.,-center.z)*2.5/cablePixels;
      transformed.xz*=1.+fringe/radius;
      // Signed distance from the projected centreline and true radius in metres.
      vCable=vec2(dot(mat3(cableView)*vec3(transformed.x,0.,transformed.z),across),radius);`);
    shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float px=.5*cablePixels*gl_FragCoord.w;
      float d=abs(vCable.x)*px;
      float r=vCable.y*px;
      float coverage=1.-smoothstep(max(0.,r-.8),r+1.,d);
      diffuseColor.a*=coverage*smoothstep(0.,.025,r)*min(1.,1.7*r);
      #include <opaque_fragment>`);
  };
  // The DEM and satellite mosaic share a Web Mercator grid. Use ground
  // metres at Chisapani and rotate the grid into the deck's local axes.
  const gridWidth=1024, gridHeight=1280, sampleStep=4;
  const columns=gridWidth/sampleStep, rows=gridHeight/sampleStep;
  const radians=latitude*Math.PI/180;
  const tileCount=2**14;
  const pixelMeters=2*Math.PI*6378137*Math.cos(radians)/(tileCount*256);
  const originU=((longitude+180)/360*tileCount-11890)*256;
  const originV=((1-Math.asinh(Math.tan(radians))/Math.PI)/2*tileCount-6828)*256;
  // Match the existing stage at the bridge and intake, then ease onto
  // the lower-gradient gravel reach downstream.
  const downstreamGradeStart=220, gradeTransition=350;
  const nearGrade=.0027, gradeReduction=.0012;
  const waterLevel=z=>{
    const d=Math.max(0,z-downstreamGradeStart);
    return 2-nearGrade*z+gradeReduction*d*d/(d+gradeTransition);
  };
  const waterGrade=z=>{
    const ratio=gradeTransition/(Math.max(0,z-downstreamGradeStart)+gradeTransition);
    return nearGrade-gradeReduction*(1-ratio*ratio);
  };
  const asset=name=>new URL('./terrain/'+name,import.meta.url);
  const textureLoader=new T.TextureLoader();
  const [heightBytes,roadHeightBytes,satellite,waterMask,mapData,roadNetwork]=await Promise.all([
    fetch(asset('chisapani-elevation.f32')).then(response=>{
      if(!response.ok) throw new Error('Unable to read Chisapani elevation');
      return response.arrayBuffer();
    }),
    fetch(asset('road-elevation.f32')).then(response=>{
      if(!response.ok) throw new Error('Unable to read the road elevation grid');
      return response.arrayBuffer();
    }),
    textureLoader.loadAsync(asset('chisapani-sentinel.jpg').href),
    textureLoader.loadAsync(asset('chisapani-water.png?v=floodplain-top-view').href),
    fetch(new URL('./map/chisapani.json?v=school-perimeter',import.meta.url)).then(response=>{
      if(!response.ok) throw new Error('Unable to read the Chisapani road and building map');
      return response.json();
    }),
    fetch(new URL('./map/road-network.json?v=stair-landing',import.meta.url)).then(response=>{
      if(!response.ok) throw new Error('Unable to read the full road map');
      return response.json();
    })
  ]);
  if(heightBytes.byteLength!==columns*rows*4||roadHeightBytes.byteLength!==heightBytes.byteLength){
    throw new Error('Invalid Chisapani elevation grid');
  }
  const heightGrid=new DataView(heightBytes),roadHeightGrid=new DataView(roadHeightBytes);
  satellite.colorSpace=T.SRGBColorSpace;
  satellite.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const raster=document.createElement('canvas');
  raster.width=gridWidth;
  raster.height=gridHeight;
  const ctx=raster.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(waterMask.image,0,0);
  // Estimated low-water outline from the aerial reference, in deck-local
  // metres [downstream, west edge, east edge]. Blend back to mapped braids.
  const bankSections=[
    // Smoothed samples of both banks through the bazar and gorge.
    [-1050,-580,-393],[-930,-507,-327],[-820,-468,-263],[-740,-442,-236],
    [-640,-385,-181],[-555,-349,-156],[-464,-323,-115],[-367,-305,-91],
    [-277,-295,-100],[-186,-294,-120],[-104,-286,-112],[-35,-297,-98],
    [45,-291,-83],[118,-294,-63],[165,-295,-68],
    [204,-326,-65],[255,-307,-57],
    // The covered canal crossing curves along dry ground at x = -338.
    [332,-296,-51],[420,-319,-44],[500,-320,-40],
    [560,-296,-36],[642,-241,-40],[710,-231,-38],[840,-244,-22],
    [960,-257,3],[1090,-283,23],[1230,-319,46]
  ];
  function bankProfile(x,z){
    if(z<=bankSections[0][0]||z>=1230||x< -660||x>165) return null;
    const {smoothstep,lerp}=T.MathUtils;
    let i=1;
    while(z>bankSections[i][0]) i++;
    const a=bankSections[i-1],b=bankSections[i],t=(z-a[0])/(b[0]-a[0]);
    // Hermite tangents keep the shoreline continuous through the bends.
    const before=bankSections[Math.max(0,i-2)],after=bankSections[Math.min(i+1,bankSections.length-1)];
    function edge(k){
      const start=(b[k]-before[k])/(b[0]-before[0]);
      const end=(after[k]-a[k])/(after[0]-a[0]);
      return lerp(a[k],b[k],t*t*(3-2*t))+(b[0]-a[0])*t*(1-t)*((1-t)*start-t*end);
    }
    const west=edge(1)+smoothstep(z,165,250)*(3.2*Math.sin(z*.053)+1.8*Math.cos(z*.097));
    const east=edge(2)+smoothstep(z,150,255)*(4*Math.cos(z*.041)-2.3*Math.sin(z*.073));
    const distance=Math.min(x-west,east-x);
    if(z<0){
      // Fit a narrow sloping strip to the river, leaving the higher
      // bazar lots and the bridge abutments on their original terrain.
      const reach=smoothstep(z,-1050,-820)*(1-smoothstep(z,-61,0));
      return {west,east,distance,blend:reach*smoothstep(distance,-38,-14)};
    }
    // Begin the west beach at the end of the gates. Keep the opposite
    // shoal shallow near the water, without grading the tower foundation.
    const nearPier=1-smoothstep(x,east+16,east+55);
    const entry=lerp(smoothstep(z,156,185),smoothstep(z,-35,38)*nearPier,smoothstep(x,-210,-149));
    const wallClearance=lerp(smoothstep(x,-321,-296),1,smoothstep(z,169,225));
    const reach=wallClearance*lerp(entry,1,smoothstep(z,180,255))*(1-smoothstep(z,1010,1230));
    const setback=12*Math.exp(-(((z-346)/72)**2));
    const across=smoothstep(x,-336-z*.15+setback,-313-z*.15+setback)*(1-smoothstep(x,east+74,east+138));
    return {west,east,distance,blend:reach*across};
  }
  // Bake into the shared mask once so water, reflections and navigation agree.
  const pixels=ctx.getImageData(0,0,gridWidth,gridHeight);
  const maskPixels=pixels.data;
  const radius=Math.ceil(1340/pixelMeters);
  for(let v=Math.max(0,Math.floor(originV)-radius);v<Math.min(gridHeight,originV+radius);v++){
    for(let u=Math.max(0,Math.floor(originU)-radius);u<Math.min(gridWidth,originU+radius);u++){
      const east=(u+.5-originU)*pixelMeters,south=(v+.5-originV)*pixelMeters;
      const profile=bankProfile(east*axisEast+south*axisSouth,south*axisEast-east*axisSouth);
      if(!profile||!profile.blend) continue;
      const {distance,blend}=profile,index=4*(v*gridWidth+u);
      const wet=T.MathUtils.smoothstep(distance,-21,10);
      const depth=T.MathUtils.smoothstep(distance,-3,54);
      maskPixels[index]=T.MathUtils.lerp(maskPixels[index],255*wet,blend);
      maskPixels[index+1]=T.MathUtils.lerp(maskPixels[index+1],255*(.5+.5*depth),blend);
      maskPixels[index+2]=T.MathUtils.lerp(maskPixels[index+2],255*(1-wet),blend);
    }
  }
  waterMask.image=document.createElement('canvas');
  waterMask.image.width=gridWidth;
  waterMask.image.height=gridHeight;
  waterMask.image.getContext('2d').putImageData(pixels,0,0);
  waterMask.needsUpdate=true;
  ctx.drawImage(satellite.image,0,0);
  const landPixels=ctx.getImageData(0,0,gridWidth,gridHeight).data;
  function pixelIndex(u,v){
    return 4*(Math.round(clamp(v,0,gridHeight-1))*gridWidth+Math.round(clamp(u,0,gridWidth-1)));
  }
  function elevation(u,v,grid=heightGrid){
    const column=clamp(u/sampleStep,0,columns-1);
    const row=clamp(v/sampleStep,0,rows-1);
    const i=Math.min(Math.floor(column),columns-2);
    const j=Math.min(Math.floor(row),rows-2);
    const sample=(col,r)=>grid.getFloat32((r*columns+col)*4,true);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(sample(i,j),sample(i+1,j),column-i),
      T.MathUtils.lerp(sample(i,j+1),sample(i+1,j+1),column-i),row-j)-196;
  }
  function canalGround(x,z,original){
    const row=(z-canalTerrainStart)/canalTerrainSpacing;
    if(row<=0||row>=canalTerrainRows.length-1) return original;
    const index=Math.floor(row), t=row-index;
    const a=canalTerrainRows[index], b=canalTerrainRows[index+1];
    const offset=x-T.MathUtils.lerp(a[0],b[0],t);
    const edge=canalTerrainOffsets.at(-1);
    if(Math.abs(offset)>=edge) return original;
    const column=(offset-canalTerrainOffsets[0])/(canalTerrainOffsets[1]-canalTerrainOffsets[0]);
    const i=1+Math.floor(column), f=column-Math.floor(column);
    const measured=T.MathUtils.lerp(T.MathUtils.lerp(a[i],a[i+1],f),
      T.MathUtils.lerp(b[i],b[i+1],f),t)-196;
    const across=1-T.MathUtils.smoothstep(Math.abs(offset),48,edge);
    const along=T.MathUtils.smoothstep(z,250,314)*(1-T.MathUtils.smoothstep(z,2960,3030));
    return T.MathUtils.lerp(original,measured,across*along);
  }
  function ground(u,v,x,z){
    const dem=elevation(u,v);
    const index=pixelIndex(u,v);
    const wet=maskPixels[index]/255;
    const y=wet<.20?T.MathUtils.lerp(dem,canalGround(x,z,dem),
      1-T.MathUtils.smoothstep(wet,.03,.20)):dem;
    const riverY=waterLevel(z);
    const downstream=T.MathUtils.smoothstep(z,250,610);
    const depth=T.MathUtils.lerp(1.8,.35+2.45*T.MathUtils.smoothstep(maskPixels[index+1]/255,.54,1),downstream);
    const gravel=downstream*maskPixels[index+2]/255;
    let bank=T.MathUtils.lerp(y,clamp(y,riverY+.45,riverY+4.2),gravel);
    if(downstream>0&&wet<.7&&bank>riverY+.3){
      // Pull steep DEM cells down to the water along the immediate bank.
      // The extra samples let narrow braids reach the continuous terrain.
      const step=1.35;
      const nearbyWet=Math.max(maskPixels[pixelIndex(u-step,v)],maskPixels[pixelIndex(u+step,v)],
        maskPixels[pixelIndex(u,v-step)],maskPixels[pixelIndex(u,v+step)])/255;
      const shore=downstream*T.MathUtils.smoothstep(nearbyWet,.25,.90);
      bank=T.MathUtils.lerp(bank,riverY+.25,shore);
    }
    // Some DEM samples on the mapped dry bar lie below the river.
    // Ease them up to a low shingle shelf, retaining the channel mask.
    const fan=1-T.MathUtils.smoothstep(Math.hypot((x+69)/139,z/284),.72,1);
    if(fan>0&&wet<1){
      const shelf=riverY+1.42+.24*Math.sin(z*.12+x*.09)+.16*Math.cos(z*.24-x*.13);
      bank=T.MathUtils.lerp(bank,Math.max(bank,shelf),fan);
    }
    let channel=T.MathUtils.lerp(bank,Math.min(bank,riverY-depth),wet);
    const profile=bankProfile(x,z);
    if(profile?.blend){
      const d=profile.distance;
      const ridges=.23*Math.sin(x*.12+z*.026)+.13*Math.cos(x*.24-z*.055);
      const run=z<0?16:35;
      const shelf=2.45*Math.tanh(-d/run)+ridges*T.MathUtils.smoothstep(-d,0,48);
      channel=T.MathUtils.lerp(channel,riverY+shelf,profile.blend);
    }
    // Keep the tower on a low gravel bar. Taper the cut into the natural
    // bed beyond the pier while preserving the water mask at its edges.
    const barDistance=Math.hypot((x-24)/89,(z-10)/105);
    const barBlend=1-T.MathUtils.smoothstep(barDistance,.67,1.23);
    const barTop=riverY+3.2+.55*Math.max(0,1-barDistance);
    const riverbed=T.MathUtils.lerp(channel,Math.min(channel,barTop),barBlend);
    // A coarse DEM can put individual triangles above the road surface.
    // Reserve clearance across a full grid cell on either side of the deck.
    const corridorX=T.MathUtils.smoothstep(x,xStart-86,xStart-62)*
      (1-T.MathUtils.smoothstep(x,xEnd+62,xEnd+86));
    const corridorZ=1-T.MathUtils.smoothstep(Math.abs(z),42,68);
    const cleared=T.MathUtils.lerp(riverbed,Math.min(riverbed,grade(x)-.55),corridorX*corridorZ);
    if(x>xStart+22&&x<xEnd-22) return cleared;
    const atApproach=Math.max(Math.exp(-(((x-xStart)/32)**2)),Math.exp(-(((x-xEnd)/32)**2)));
    const roadBlend=atApproach*Math.exp(-((z/13)**4));
    return T.MathUtils.lerp(cleared,grade(x)-.35,roadBlend);
  }
  const worldToU=(x,z)=>originU+(x*axisEast-z*axisSouth)/pixelMeters;
  const worldToV=(x,z)=>originV+(x*axisSouth+z*axisEast)/pixelMeters;
  const baseGround=(x,z)=>ground(worldToU(x,z),worldToV(x,z),x,z);
  const geo=new T.PlaneGeometry(1,1,columns-1,rows-1);
  const vertices=geo.attributes.position, uv=geo.attributes.uv;
  for(let row=0;row<rows;row++){
    for(let col=0;col<columns;col++){
      const u=col*sampleStep+.5, v=row*sampleStep+.5;
      const east=(u-originU)*pixelMeters, south=(v-originV)*pixelMeters;
      const x=east*axisEast+south*axisSouth, z=-east*axisSouth+south*axisEast;
      const index=row*columns+col;
      vertices.setXYZ(index,x,ground(u,v,x,z),z);
      uv.setXY(index,u/gridWidth,1-v/gridHeight);
    }
  }
  function terrainTriangle(x,z){
    const u=worldToU(x,z),v=worldToV(x,z);
    const col=(u-.5)/sampleStep,row=(v-.5)/sampleStep;
    if(col<0||row<0||col>=columns-1||row>=rows-1) return null;
    const i=Math.floor(col),j=Math.floor(row),fx=col-i,fy=row-j;
    const topLeft=j*columns+i;
    const a=topLeft,b=topLeft+columns,d=topLeft+1,c=b+1;
    return fx+fy<1
      ? {indices:[a,d,b],weights:[1-fx-fy,fx,fy],cell:[a,b,c,d],u,v}
      : {indices:[c,b,d],weights:[fx+fy-1,1-fx,1-fy],cell:[a,b,c,d],u,v};
  }
  function sampleTerrainMesh(x,z){
    const triangle=terrainTriangle(x,z);
    if(!triangle) return null;
    const {indices,weights,cell:[a,b,c,d],u,v}=triangle;
    const heights=indices.map(index=>vertices.getY(index));
    const y=heights.reduce((sum,height,i)=>sum+height*weights[i],0);
    const ya=vertices.getY(a),yb=vertices.getY(b),yc=vertices.getY(c),yd=vertices.getY(d);
    const rise=Math.max(Math.abs(yd-ya),Math.abs(yb-ya),Math.abs(yc-yb),Math.abs(yc-yd));
    return {y,rise,index:pixelIndex(u,v)};
  }
  const meshHeight=(x,z)=>sampleTerrainMesh(x,z)?.y??baseGround(x,z);
  function roadTerrain(x,z,base=meshHeight(x,z)){
    const u=worldToU(x,z),v=worldToV(x,z);
    const blend=T.MathUtils.smoothstep(Math.min(Math.abs(x-xStart),Math.abs(x-xEnd))+Math.abs(z),105,315);
    if(blend===0||maskPixels[pixelIndex(u,v)]>100) return base;
    const measured=T.MathUtils.lerp(base,elevation(u-.5,v-.5,roadHeightGrid),blend);
    // The riverside loop crosses a low DEM cell just past the culvert.
    // Keep both pavement and supporting ground above the water there.
    const bend=1-T.MathUtils.smoothstep(Math.hypot((x+346)/31,(z-333)/48),.75,1.35);
    return T.MathUtils.lerp(measured,Math.max(measured,waterLevel(z)+1.65),bend);
  }
  const highways=await buildApproaches({data:mapData,network:roadNetwork,scene,start:xStart,end:xEnd,grade,deckSurface,
    halfRoadWidth:trafficRail,sampleHeight:roadTerrain,waterHeight:(_x,z)=>waterLevel(z)+1.25,roadTexture:roadway.map});
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    const road=highways.nearest(x,z);
    const y=highways.junctionGrade(x,z,vertices.getY(i));
    if(maskPixels[pixelIndex(worldToU(x,z),worldToV(x,z))]>100){
      vertices.setY(i,y);
      continue;
    }
    // Fade the broad road elevation correction before it reaches the
    // beach. Keep the actual road and its shoulders fitted below.
    const shore=bankProfile(x,z);
    const beach=shore?shore.blend*T.MathUtils.smoothstep(shore.distance,-43,-9):0;
    const corridor=(1-beach)*(1-T.MathUtils.smoothstep(highways.terrainDistance(x,z),28,112));
    let fitted=T.MathUtils.lerp(y,roadTerrain(x,z,y),corridor);
    if(road?.bazarConnector){
      vertices.setY(i,fitted);
      continue;
    }
    if(road?.frontage>0){
      const setback=Math.max(0,road.distance-road.width);
      const bank=road.y-.22-setback*.18;
      const fill=road.frontage*(1-T.MathUtils.smoothstep(setback,13,27));
      fitted=T.MathUtils.lerp(fitted,Math.max(fitted,bank),fill);
    }
    if(!road||road.bridge||road.distance>=34){
      vertices.setY(i,fitted);
      continue;
    }
    const shoulder=road.localReference?13:21;
    const cut=1-T.MathUtils.smoothstep(road.distance,road.width+2,road.width+shoulder);
    vertices.setY(i,T.MathUtils.lerp(fitted,road.y-.22,cut));
  }
  // The pavement can pass through a DEM cell without going near its
  // vertices. Clear the surface using the actual triangle interpolation.
  function clearRoadSurface(x,z,surfaceY){
    const triangle=terrainTriangle(x,z);
    if(!triangle) return;
    const {indices,weights}=triangle;
    const y=indices.reduce((sum,index,i)=>sum+vertices.getY(index)*weights[i],0);
    const cut=y-surfaceY+.10;
    if(cut<=0) return;
    const scale=cut/weights.reduce((sum,weight)=>sum+weight*weight,0);
    indices.forEach((index,i)=>vertices.setY(index,vertices.getY(index)-scale*weights[i]));
  }
  highways.clearRoadTerrain(clearRoadSurface);
  highways.clearJunctionTerrain(clearRoadSurface);
  geo.computeVertexNormals();
  const terrain=new T.Mesh(geo,material(0xffffff,{map:satellite,roughness:1}));
  const contactCanvas=document.createElement('canvas');
  contactCanvas.width=contactCanvas.height=1024;
  const contactMap=new T.CanvasTexture(contactCanvas);
  addTerrainDetail(terrain.material,waterMask,contactMap);
  addCloudShadows(terrain.material,sky.material.uniforms);
  terrain.name='Valley terrain';
  addGroundTiles(scene,terrain,1280);
  const irrigation=createIrrigationIntake({scene,terrain:terrain.material,groundHeight:meshHeight,
    riverLevel:waterLevel,clock:sky.material.uniforms.time,
    terrainUV:(x,z)=>[worldToU(x,z)/gridWidth,1-worldToV(x,z)/gridHeight],
    stairAccessHeight(x,z){
      const road=highways.nearest(x,z);
      if(road?.area==='Irrigation staircase access'&&road.distance<=road.width+.02){
        return road.y-.015*Math.min(road.distance,road.width);
      }
    }
  });
  highways.addRoadsideGround({heightAt:meshHeight,surface:terrain.material,
    setTerrainUV:(buffer,index,x,z)=>buffer.setXY(index,worldToU(x,z)/gridWidth,1-worldToV(x,z)/gridHeight)
  });

  function* terrainTrianglesOver(outline){
    const gridU=outline.map(point=>(worldToU(point.x,point.z)-.5)/sampleStep);
    const gridV=outline.map(point=>(worldToV(point.x,point.z)-.5)/sampleStep);
    const left=Math.max(0,Math.floor(Math.min(...gridU)));
    const right=Math.min(columns-2,Math.floor(Math.max(...gridU)));
    const top=Math.max(0,Math.floor(Math.min(...gridV)));
    const bottom=Math.min(rows-2,Math.floor(Math.max(...gridV)));
    const point=index=>({x:vertices.getX(index),z:vertices.getZ(index)});
    for(let row=top;row<=bottom;row++){
      for(let col=left;col<=right;col++){
        const a=row*columns+col,b=a+columns,c=b+1,d=a+1;
        yield [point(a),point(d),point(b)];
        yield [point(c),point(b),point(d)];
      }
    }
  }
  highways.addTerrainConnectors({heightAt:meshHeight,trianglesOver:terrainTrianglesOver,
    terrainSurface:terrain.material,
    setTerrainUV:(buffer,index,x,z)=>buffer.setXY(index,worldToU(x,z)/gridWidth,1-worldToV(x,z)/gridHeight)});

  const streetGround=(x,z)=>highways.fillHeight(x,z,meshHeight(x,z));
  function projectSite(lat,lon){
    const metres=tileCount*256*pixelMeters/(2*Math.PI);
    const east=(lon-longitude)*Math.PI/180*metres;
    const south=(Math.asinh(Math.tan(radians))-Math.asinh(Math.tan(lat*Math.PI/180)))*metres;
    return {x:east*axisEast+south*axisSouth,z:-east*axisSouth+south*axisEast};
  }
  const transmission=buildTransmission(scene,projectSite,streetGround);
  addTelecomTower(scene,streetGround);
  const town=await buildChisapani({scene,contactMap,night:sky.material.uniforms.night,footprints:mapData.buildings,
    heightAt:streetGround,inIrrigation:irrigation.contains,
    roadNear:highways.nearest,fitFootprint:lot=>highways.fitBuildingFootprint(lot,transmission.footprints),random});
  const townContains=(x,z)=>inMastYard(x,z)||town.contains(x,z);
  function sampleVegetationGround(x,z){
    if(irrigation.contains(x,z)||(Math.abs(z)<15&&x>xStart-55&&x<xEnd+55)) return null;
    const road=highways.nearest(x,z);
    if((road&&road.distance<road.width+2.3)||townContains(x,z)) return null;
    const sample=sampleTerrainMesh(x,z);
    if(!sample) return null;
    const {y,rise,index}=sample;
    const red=landPixels[index],green=landPixels[index+1],blue=landPixels[index+2];
    if(green<red+3||green<blue+8||green>135||maskPixels[index]>32) return null;
    if(y<waterLevel(z)+5||rise>56) return null;
    return {y,cover:T.MathUtils.clamp((green-red-3)/15,0,1),shrub:rise>28||green-red<7||y<waterLevel(z)+13};
  }
  // Photo-guided groves: dense on the upstream bank, open at the
  // market junction, and scattered along back streets toward the hillside.
  const bazarTreeLocations=[
    [-341,-17,11.8],[-349,-24,9.4],[-331,-27,8.1],[-343,14,7.2],[-352,22,10.6],
    [-362,28,8.1],[-323,31,7.4],[-320,53,8.8],
    [-329,-44,10.7],[-338,-48,9.0],[-327,-56,8.8],
    [-321,-69,9.5],[-334,-72,10.8],[-319,-81,7.5],[-328,-92,8.9],
    [-317,-106,9.7],[-335,-113,9.4],[-326,-126,8.1],[-326,-162,9.2],
    [-341,-171,10.4],[-329,-187,8.6],[-347,-193,8.3],[-333,-207,10.4],
    [-365,-38,7.6],[-357,-65,9.1],[-346,-82,7.3],[-379,4,8.4],
    [-377,234,8.8],[-360,255,10.1],[-371,279,7.8],
    [-407,31,6.8],[-384,70,8.5],[-404,110,7.8],[-421,181,8.6],
    [-451,-22,7.7],[-479,-55,7.4],[-493,-19,6.7],[-509,22,7.7],
    [-521,51,8.9],[-455,55,8.6],[-460,100,7.5],[-520,116,9.7],
    [-481,170,8.7],[-530,165,9.2],[-488,-86,7.1],[-409,-49,6.6]
  ];
  for(const [cx,cz] of [[-350,-141],[-366,-194],[-377,-242],[-410,-188],[-443,-125],
    [-484,-100],[-536,-55],[-585,25],[-564,145]]){
    for(const [dx,dz,height] of [[0,0,9.1],[-8,5,7.5],[7,7,8.6],[-3,-9,7.3]]){
      bazarTreeLocations.push([cx+dx,cz+dz,height]);
    }
  }
  const plantings=[],vergeCells=new Map();
  // All exclusion radii are <= 6 m. Check only cells touched by the search.
  function nearVerge(x,z,radiusSquared){
    for(let i=Math.floor((x-6)/32);i<=Math.floor((x+6)/32);i++){
      for(let j=Math.floor((z-6)/32);j<=Math.floor((z+6)/32);j++){
        const trees=vergeCells.get(i+','+j);
        if(trees?.some(tree=>(tree.x-x)**2+(tree.z-z)**2<radiusSquared)) return true;
      }
    }
    return false;
  }
  const seededVergeRandom=seed=>()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const vergeRandom=seededVergeRandom(6301);
  const highwayTreeLocations=[
    ...highways.highwayVergeSites(vergeRandom),
    ...highways.highwayVergeSites(seededVergeRandom(5479),.48)
  ];
  function plantVerge(sites,west=false){
    for(const [x,z,height] of sites){
      const ground=sampleTerrainMesh(x,z);
      const road=highways.nearest(x,z);
      if(!ground||ground.y<waterLevel(z)+2||ground.rise>26||maskPixels[ground.index]>=128||
        irrigation.contains(x,z)||(road&&road.distance<road.width+5)||
        nearVerge(x,z,30)) continue;
      const clearance=height*(west?.38:.28);
      if([[0,0],[clearance,0],[-clearance,0],[0,clearance],[0,-clearance]]
        .some(([dx,dz])=>townContains(x+dx,z+dz))) continue;
      const index=plantings.length;
      plantings.push({x,y:west?highways.fillHeight(x,z,ground.y):ground.y,z,height,kind:3,angle:index*2.4,
        width:.88+(index%4)*.12,brightness:.92+(index%4)*.055});
      const key=Math.floor(x/32)+','+Math.floor(z/32);
      if(!vergeCells.has(key)) vergeCells.set(key,[]);
      vergeCells.get(key).push(plantings[index]);
    }
  }
  plantVerge([...bazarTreeLocations,...highwayTreeLocations]);
  plantVerge(highways.westVergeSites(seededVergeRandom(3847)),true);
  // Tree groups visible between the telecom compound and the water,
  // with a clear apron in front of the classroom verandas.
  plantVerge([
    [-328,-251,8],[-322,-258,9],[-333,-241,7],[-338,-273,9],
    [-350,-248,7],[-357,-253,8],[-325,-276,10],[-335,-232,8],
    [-334,-191,9],[-342,-178,8],[-353,-167,9],[-361,-174,7],
    [-535,-149,8.8],[-528,-152,10],[-520,-154,9.3],[-514,-156,8.7],
    [-507,-157,10.4],[-499,-159,9.2],[-493,-160,8.5],[-508,-168,5],
    [-541,-192,6],[-524,-193,5.3],[-552,-173,8],[-494,-209,8],
    [-490,-204,7.5],[-492,-197,8.8],[-487,-211,7.1],[-496,-221,8.7],
    [-554,-186,6],[-531,-156,7.3],[-502,-164,6.8],
    [-338,-118,8],[-333,-125,9],[-338,-135,7]
  ],true);
  // Small pockets on either side of the west abutment, clear of the sign.
  plantVerge([
    [-329,-13,9.6],[-335,-20,7.2],[-358,-16,7.5],
    [-330,15,8.8],[-338,12,7.6],[-352,10,7.8],[-374,18,8.3],[-383,12,6.9]
  ],true);
  highways.lightStreets(streetGround,(x,z)=>townContains(x,z)||nearVerge(x,z,5)||
    irrigation.contains(x,z),sky.material.uniforms.night);
  // Gravel bars and exposed river edges. Use the rendered terrain to seat
  // each stone, and a separate seed so scenery changes do not move the town.
  const touchDevice=matchMedia('(pointer:coarse)').matches;
  const phone=touchDevice&&matchMedia('(hover: none)').matches&&
    (navigator.userAgentData?.mobile||Math.min(screen.width,screen.height)<=600);
  function addRiverStones(){
    const randomStone=seededVergeRandom(8543);
    const stoneShape=new T.IcosahedronGeometry(1,1);
    const pos=stoneShape.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const bulge=1+.13*Math.sin(x*4+y*2)*Math.cos(z*5);
      pos.setXYZ(i,x*bulge,y*bulge,z*bulge);
    }
    // Retain a little fracture detail but soften the triangular faces of
    // water-worn stones without adding any more vertices.
    const smooth=stoneShape.attributes.normal.clone();
    stoneShape.computeVertexNormals();
    const normals=stoneShape.attributes.normal;
    const faceNormal=new T.Vector3(),rounded=new T.Vector3();
    for(let i=0;i<pos.count;i++){
      faceNormal.fromBufferAttribute(normals,i).lerp(rounded.fromBufferAttribute(smooth,i),.78).normalize();
      normals.setXYZ(i,...faceNormal);
    }
    // Dark mineral bases help the stones read as embedded even in shade.
    const distantShape=new T.IcosahedronGeometry(1,0);
    for(const shape of [stoneShape,distantShape]){
      const points=shape.attributes.position;
      const shades=[];
      for(let i=0;i<points.count;i++){
        const shade=.42+.58*T.MathUtils.smoothstep(points.getY(i),-.15,.82);
        shades.push(shade,shade,shade);
      }
      shape.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    }
    const surface=finish(material(0xffffff,{roughness:.94,vertexColors:true}),'concrete');
    const stones=new Map();
    const transform=new T.Object3D(),tint=new T.Color();
    const palette=[0x716e67,0x969891,0xa99e8f,0x676d72,0xbeb6a8,0x545356,0x897e74];
    const paleStones=[0xd4caba,0xa4a2a1,0xeee7d9,0xb4aba5,0xc6b39e,0x88888a,0xe1dcd1];
    function place(x,z,size,angle){
      const ground=sampleTerrainMesh(x,z);
      if(!ground) return;
      const above=ground.y-waterLevel(z);
      if(above<-.32*size||above>5.4||ground.rise>13||
        (above>1.5&&landPixels[ground.index+1]>landPixels[ground.index]+6)) return;
      if(Math.abs(x)<4.2+size&&Math.abs(z)<9.5+size) return;
      if(x< -280&&z>12&&z<169) return; // Intake gates, stairs and landing.
      if(irrigation.contains(x,z)||irrigation.inForebay(x,z)||townContains(x,z)) return;
      const road=highways.nearest(x,z);
      if(road&&road.distance<road.width+2) return;
      const key=Math.floor(x/80)+','+Math.floor(z/80);
      if(!stones.has(key)) stones.set(key,[]);
      transform.position.set(x,ground.y-.09*size,z);
      transform.scale.set(size,size*(.37+randomStone()*.4),size*(.56+randomStone()*.43));
      transform.rotation.set((randomStone()-.5)*.6,angle,(randomStone()-.5)*.55);
      transform.updateMatrix();
      const onBar=Math.hypot((x-26)/145,z/206)<1;
      const colors=onBar?paleStones:palette;
      tint.setHex(colors[Math.floor(randomStone()*colors.length)]);
      tint.multiplyScalar((.47+.53*T.MathUtils.smoothstep(above,0,1.25))*(.8+.35*randomStone()));
      stones.get(key).push({matrix:transform.matrix.clone(),color:tint.getHex(),size});
    }
    // Long, broken lenses of sediment, with finer gravel around the edges.
    function deposit(cx,cz,width,length,angle,coarse,count){
      const sin=Math.sin(angle),cos=Math.cos(angle);
      for(let j=0;j<count;j++){
        const u=randomStone()+randomStone()-1,v=randomStone()+randomStone()-1;
        const size=.045+coarse*(1-.55*Math.hypot(u,v))*randomStone()**2.6;
        place(cx+u*width*cos+v*length*sin,cz+v*length*cos-u*width*sin,
          size,angle+Math.PI/2+(randomStone()-.5)*1.8);
      }
    }
    // Trace both sides of the main channel on the actual terrain triangles.
    // Start in open water to avoid treating the canal as a riverbank.
    const previousEdge=new Map(),upstreamEdges=[],damEdges=[];
    for(let z=-820;z<1050;z+=.8+randomStone()*2.4){
      const mid=-170+Math.min(0,z+370)*.42;
      const water=waterLevel(z);
      for(const side of [-1,1]){
        let x=mid;
        while(Math.abs(x-mid)<450&&meshHeight(x,z)<water) x+=side*4;
        if(Math.abs(x-mid)>=450) continue;
        for(const step of [2,1,.5,.25]){
          if(meshHeight(x-side*step,z)>=water) x-=side*step;
        }
        const last=previousEdge.get(side);
        previousEdge.set(side,{x,z});
        if(z< -8&&last&&Math.abs(last.x-x)<10){
          upstreamEdges.push({x,z,side,angle:-Math.atan((x-last.x)/(z-last.z))});
        }
        if(z<375&&z>(side<0?169:12)) damEdges.push({x,z,side});
        const nearBridge=Math.abs(z)<320;
        const rocky=side<0&&z<14&&z> -420;
        const reach=rocky?6:12;
        const strength=.55+.25*Math.sin(z*.064+side)+.2*Math.sin(z*.17);
        // Interpolate between neighbouring waterline samples on bends.
        // Skip jumps across side channels so no rocks bridge the open water.
        if(last&&Math.abs(last.x-x)<10){
          const length=Math.hypot(x-last.x,z-last.z);
          const density=(rocky?11:nearBridge?6:2)*strength;
          for(let j=0;j<length*density;j++){
            const t=randomStone();
            const offset=randomStone()**2*(rocky?3:2)-.1;
            place(x+(last.x-x)*t+side*offset,z+(last.z-z)*t,
              .065+(rocky?.69:.46)*randomStone()**2,randomStone()*Math.PI);
          }
        }
        const count=(nearBridge?52:19)*strength;
        deposit(x+side*reach*randomStone()**2,z,reach,11,.22*Math.sin(z*.05),
          (rocky?1.25:.86)*(.55+strength*.65),count);
      }
    }
    // Broader dry gravel beds on the eastern bar and scour protection at the pier.
    for(let i=0;i<230;i++){
      const x=randomStone()*162-84,z=randomStone()*300-150;
      deposit(x,z,3+randomStone()*8,9+randomStone()*18,.24,.26+randomStone()*.47,48);
    }
    for(let i=0;i<80;i++){
      const angle=i*2.4;
      deposit(Math.sin(angle)*8,Math.cos(angle)*14,6,7,angle,1.16,23);
    }
    // Coarse stones in broken strips along the eastern waterline and
    // smaller patches behind the pier. Keep the base layer in the texture.
    const patchCount=phone?64:132;
    for(let i=0;i<patchCount;i++){
      const z=randomStone()*330-165;
      let x=-142;
      while(x<100&&meshHeight(x,z)<waterLevel(z)) x+=2;
      if(x>=100) continue;
      const inset=i%3===0?randomStone()*85:randomStone()**2*10;
      deposit(x+inset,z,2+randomStone()*5,6+randomStone()*13,.18*Math.sin(z*.06),
        .21+randomStone()*.46,39);
    }
    // Scattered cobble trains on the eastern apron and small wash lines
    // on the western spit. Keep the sand higher up the beach mostly clear.
    for(let i=0;i<(phone?82:165);i++){
      const z=265+randomStone()*745;
      const west=i%4===0;
      const edges=bankProfile(-170,z);
      const x=west?edges.west-randomStone()**2*14:edges.east+randomStone()**2*66;
      deposit(x,z,2+randomStone()*5,9+randomStone()*22,.14*Math.cos(z*.025),west?.28:.6,32);
    }
    // Reuse the sampled shore so small pebble patches sit above the wet
    // edge even at bends. Append them last to preserve downstream placement.
    for(const {x,z,side,angle} of upstreamEdges){
      if(randomStone()>(phone?.14:.32)) continue;
      const inset=1+randomStone()**2*(side<0?8:17);
      deposit(x+side*inset,z,2+randomStone()*4,5+randomStone()*9,
        angle,.21+.27*randomStone(),26);
    }
    // Small groups on the low benches beyond the gate wall and across
    // the channel. Group centres follow the final terrain waterline.
    for(const {x,z,side} of damEdges){
      if(randomStone()>(phone?.32:.62)) continue;
      const inset=randomStone()**2*(side<0?13:24);
      deposit(x+side*inset,z,3+randomStone()*4,6+randomStone()*10,
        side*.18,.24+.31*randomStone(),34);
    }
    const bars=[];
    for(const cluster of stones.values()){
      cluster.sort((a,b)=>b.size-a.size);
      const bar=new T.InstancedMesh(stoneShape,surface,cluster.length);
      const sizes=new Float32Array(cluster.length);
      cluster.forEach(({matrix,color,size},i)=>{
        bar.setMatrixAt(i,matrix);
        bar.setColorAt(i,tint.setHex(color));
        sizes[i]=size;
      });
      // Small gravel is already present in the reflected bank texture.
      bar.layers.set(1);
      bar.receiveShadow=true;
      bar.castShadow=true;
      bar.computeBoundingSphere();
      bars.push({bar,sizes});
      scene.add(bar);
    }
    // Draw the largest stones first. Drop subpixel gravel progressively
    // without rebuilding buffers or popping a whole bank in and out.
    const lastPosition=new T.Vector3(Infinity,Infinity,Infinity);
    return position=>{
      if(position.distanceToSquared(lastPosition)<.25) return;
      lastPosition.copy(position);
      for(const {bar,sizes} of bars){
        const distance=bar.boundingSphere.distanceToPoint(position);
        const cutoff=bar.geometry===stoneShape?105:85;
        bar.geometry=distance<cutoff?stoneShape:distantShape;
        bar.castShadow=distance<55;
        const minSize=Math.max(0,distance)*(phone?.0026:.0016);
        let lo=0,hi=sizes.length;
        while(lo<hi){
          const mid=(lo+hi)>>1;
          if(sizes[mid]>=minSize) lo=mid+1;
          else hi=mid;
        }
        bar.count=lo;
        bar.visible=lo>0;
      }
    };
  }
  const updateStones=addRiverStones();
  const regionalTrees=[];
  const groveCells=new Map();
  const treeSpacing=14;
  function groveHasTree(x,z){
    const col=Math.floor(x/treeSpacing),row=Math.floor(z/treeSpacing);
    for(let i=col-1;i<=col+1;i++){
      for(let j=row-1;j<=row+1;j++){
        const nearby=groveCells.get(i+','+j);
        if(nearby?.some(tree=>(tree.x-x)**2+(tree.z-z)**2<treeSpacing**2)) return true;
      }
    }
    return false;
  }
  // Scatter one jittered candidate per image cell, then let the actual
  // vegetation colours and terrain drive which candidates survive.
  function scatterRegionalTrees(spacing,floodplainOnly){
    for(let row=Math.floor(originV)+20;row<gridHeight-spacing;row+=spacing){
      for(let col=spacing;col<gridWidth-spacing;col+=spacing){
        const u=col+vergeRandom()*spacing,v=row+vergeRandom()*spacing;
        const east=(u-originU)*pixelMeters,south=(v-originV)*pixelMeters;
        const x=east*axisEast+south*axisSouth,z=-east*axisSouth+south*axisEast;
        if(z<190) continue;
        if(!floodplainOnly&&Math.abs(x)<1550&&z<1675&&sampleVegetationGround(x,z)) continue;
        const ground=sampleTerrainMesh(x,z);
        if(!ground||ground.y<waterLevel(z)+1.7||ground.rise>39||irrigation.contains(x,z)) continue;
        const {index}=ground;
        if(maskPixels[index]>22||maskPixels[index+2]>90||townContains(x,z)) continue;
        const road=highways.nearest(x,z);
        if((road&&road.distance<road.width+5)||nearVerge(x,z,36)) continue;
        const red=landPixels[index],green=landPixels[index+1],blue=landPixels[index+2];
        const greenness=T.MathUtils.smoothstep(green-red,3,17)*T.MathUtils.smoothstep(green-blue,7,24);
        const woodland=greenness*(1-T.MathUtils.smoothstep(green,100,145));
        const floodplain=1-T.MathUtils.smoothstep(ground.y-waterLevel(z),8,42);
        if(floodplainOnly){
          if(floodplain<.58||ground.rise>11||groveHasTree(x,z)) continue;
        }
        const density=floodplainOnly?floodplain*.88:T.MathUtils.lerp(.92,.55,floodplain);
        if(vergeRandom()>woodland*density) continue;
        const height=T.MathUtils.lerp(6,12,vergeRandom())*(1-.23*floodplain);
        const tree={x,y:ground.y-.12,z,height,angle:vergeRandom()*Math.PI*2,
          width:.86+vergeRandom()*.63,brightness:.81+vergeRandom()*.27,priority:vergeRandom()};
        regionalTrees.push(tree);
        const key=Math.floor(x/treeSpacing)+','+Math.floor(z/treeSpacing);
        if(!groveCells.has(key)) groveCells.set(key,[]);
        groveCells.get(key).push(tree);
      }
    }
  }
  scatterRegionalTrees(9,false);
  scatterRegionalTrees(4,true);
  groveCells.clear();
  regionalTrees.sort((a,b)=>a.priority-b.priority);
  regionalTrees.length=Math.min(regionalTrees.length,3200);
  const updateVegetation=addVegetation({scene,atFooting:transmission.atFooting,sampleGround:sampleVegetationGround,random,plantings,regionalTrees,nearVerge,
    skyUniforms:sky.material.uniforms});
  vergeCells.clear();

  // Use the same wet pixels as the shader to determine where a reflection
  // can contribute. The intake is modelled separately and has its own bounds.
  const waterBounds=[new T.Box3(new T.Vector3(-402,-4,76),new T.Vector3(-282,4,223))];
  const waterTile=32;
  for(let row=0;row<gridHeight;row+=waterTile){
    for(let col=0;col<gridWidth;col+=waterTile){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let v=row;v<Math.min(row+waterTile,gridHeight);v++){
        for(let u=col;u<Math.min(col+waterTile,gridWidth);u++){
          if(maskPixels[(v*gridWidth+u)*4]<78) continue;
          left=Math.min(left,u);right=Math.max(right,u);
          top=Math.min(top,v);bottom=Math.max(bottom,v);
        }
      }
      if(!Number.isFinite(left)) continue;
      const bounds=new T.Box3();
      for(const u of [left-2,right+2]){
        for(const v of [top-2,bottom+2]){
          const east=(u-originU)*pixelMeters,south=(v-originV)*pixelMeters;
          const x=east*axisEast+south*axisSouth,z=-east*axisSouth+south*axisEast;
          const y=waterLevel(z);
          bounds.expandByPoint(new T.Vector3(x,y-2,z));
          bounds.expandByPoint(new T.Vector3(x,y+2,z));
        }
      }
      waterBounds.push(bounds);
    }
  }
  const reflectionFrustum=new T.Frustum(),reflectionViewProjection=new T.Matrix4();
  const fogDensity={value:scene.fog.density};
  const fogColor={value:scene.fog.color.clone().convertLinearToSRGB()};
  const riverReflection={value:0};
  const hdrReflection=renderer.extensions.has('EXT_color_buffer_float');
  const gl=renderer.getContext();
  const supportedSamples=phone?[]:gl.getInternalformatParameter(
    gl.RENDERBUFFER,hdrReflection?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
  const reflectionTarget=new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    samples:supportedSamples.find(n=>n<=4)||0,
    type:hdrReflection?T.HalfFloatType:T.UnsignedByteType
  });
  const reflectionCamera=new T.PerspectiveCamera();
  reflectionCamera.layers.enable(2);
  const reflectionMatrix=new T.Matrix4();
  const waterNormal=new T.Vector3();
  const waterPlanePoint=new T.Vector3();
  const riverPlane=new T.Plane();
  const reflectionClip=new T.Plane();
  const reflectedOrigin=new T.Vector3(), reflectedForward=new T.Vector3(), reflectedUp=new T.Vector3();
  const boatWakes=Array.from({length:6},()=>new T.Vector4());
  const boatWakeStrengths=new Float32Array(boatWakes.length);
  // Store the two bank positions and their smoothed tangents every 8 m.
  // One lookup interpolates the bend across the channel without per-frame CPU work.
  const riverSections=new Uint8Array(276*4);
  for(let i=0;i<276;i++){
    const z=-1000+i*8;
    const bank=bankProfile(-170,z);
    const before=bankProfile(-170,z-28),after=bankProfile(-170,z+28);
    const tangent=edge=>Math.round(127.5*(1+clamp((after[edge]-before[edge])/56,-1,1)));
    riverSections.set([Math.round((bank.west+600)*.5),Math.round((bank.east+400)*.5),
      tangent('west'),tangent('east')],i*4);
  }
  const bends=new T.DataTexture(riverSections,276,1);
  bends.magFilter=bends.minFilter=T.LinearFilter;
  bends.needsUpdate=true;
  const river=new T.Mesh(new T.PlaneGeometry(9600,12000,1,120),new T.ShaderMaterial({
    uniforms:{
      time:{value:0},cloudTime:sky.material.uniforms.time,sun:{value:sunDirection},channelMask:{value:waterMask},
      bends:{value:bends},surfaceField:{value:detailField},
      origin:{value:new T.Vector2(originU,originV)},invPixelMeters:{value:1/pixelMeters},
      axis:{value:new T.Vector2(axisEast,axisSouth)},
      reflectionMap:{value:reflectionTarget.texture},reflectionMatrix:{value:reflectionMatrix},riverReflection,
      atmosphereColor:fogColor,atmosphereDensity:fogDensity,
      wake:{value:new T.Vector4()},wakeStrength:{value:0},boatWakes:{value:boatWakes},boatWakeStrengths:{value:boatWakeStrengths},boatWakeCount:{value:0},waterLight,waterGlint,waterHaze
    },
    vertexShader:`varying vec3 point;varying vec4 reflected;varying float riverFogDepth;uniform mat4 reflectionMatrix;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        float downstream=max(0.,point.z-${downstreamGradeStart}.);
        point.y=2.-point.z*${nearGrade}+${gradeReduction}*downstream*downstream
          /(downstream+${gradeTransition}.);
        reflected=reflectionMatrix*vec4(point,1.);
        vec4 eyePoint=viewMatrix*vec4(point,1.);
        riverFogDepth=-eyePoint.z;
        gl_Position=projectionMatrix*eyePoint;
      }`,
    fragmentShader:`varying vec3 point;varying vec4 reflected;varying float riverFogDepth;
      uniform float time,riverReflection,atmosphereDensity;uniform vec3 sun,atmosphereColor;
      uniform sampler2D bends,surfaceField;
      uniform sampler2D channelMask;uniform sampler2D reflectionMap;
      uniform vec2 origin;uniform float invPixelMeters;uniform vec2 axis;
      uniform vec4 wake;uniform float wakeStrength;
      uniform vec4 boatWakes[${boatWakes.length}];
      uniform float boatWakeStrengths[${boatWakes.length}];uniform int boatWakeCount;
      uniform float cloudTime,waterLight;
      uniform vec3 waterGlint,waterHaze;
      ${cloudShadowSource}
      ${irrigation.footprintShader}
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      // Two independent scales of moving texture. Crossfade before a patch
      // stretches too far in a bend, hiding the reset in the other phase.
      vec3 waterField(vec2 q,vec2 scale){
        return texture2D(surfaceField,q*scale).rgb;
      }
      vec3 advect(vec2 a,vec2 b,float blend,vec2 scale){
        // Keep the wave energy steady halfway through each crossfade.
        vec3 field=mix(waterField(a,scale),waterField(b,scale),blend);
        return clamp(.5+(field-.5)*inversesqrt(1.-2.*blend*(1.-blend)),0.,1.);
      }
      vec3 sampleReflection(vec2 uv,float blur){
        // Filter at the reflection footprint, independent of local wave
        // distortion. Derivatives of the ripples can jump between mip levels.
        // The mip chain already averages the footprint. Use one trilinear
        // lookup instead of a five-tap cross on every visible water pixel.
        float lod=log2(max(1.,1.68*blur*float(textureSize(reflectionMap,0).y)));
        return textureLod(reflectionMap,uv,lod).rgb;
      }
      void main(){
        vec2 p=point.xz;
        vec2 tilePosition=origin+vec2(axis.x*p.x-axis.y*p.y,axis.y*p.x+axis.x*p.y)*invPixelMeters;
        vec2 uv=tilePosition/vec2(1024.,1280.);
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) discard;
        vec2 channel=texture2D(channelMask,vec2(uv.x,1.-uv.y)).rg;
        bool intake=inIntake(p)||inForebay(p)||inWingWater(p);
        // Give the water a small overlap beneath the downstream bank mesh
        // so the reprojection cannot expose a bright seam at the shoreline.
        float shoreCutoff=mix(.54,.36,smoothstep(250.,610.,p.y));
        // Let the water tuck under the gravel shelf between DEM samples.
        bool gravelShelf=length((p-vec2(-69.,0.))/vec2(139.,284.))<.79;
        // Let the sloping terrain clip the water around the bridge and
        // intake. A hard cutoff here exposes the raster's stair steps.
        float upperOffset=p.x+170.-min(0.,p.y+370.)*.42;
        bool bankOverlap=p.y<445.&&p.y> -1080.&&abs(upperOffset)<195.&&channel.r>.025;
        if(channel.r<shoreCutoff&&!intake&&!gravelShelf&&!bankOverlap) discard;
        if(intake) channel.g=max(channel.g,.69);

        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float reach=smoothstep(280.,650.,p.y);
        float eastBraid=smoothstep(110.,370.,p.x)*smoothstep(1300.,1900.,p.y);
        float shallow=1.-smoothstep(.49,.98,channel.g);
        vec4 section=texture2D(bends,vec2(((p.y+1000.)/8.+.5)/276.,.5));
        vec2 banks=section.rg*510.-vec2(600.,400.);
        float crossStream=clamp((p.x-banks.x)/(banks.y-banks.x),0.,1.);
        float turn=mix(section.b,section.a,crossStream)*2.-1.;
        float floodplain=smoothstep(1000.,1390.,p.y);
        float widthFactor=mix(clamp(212./(banks.y-banks.x),.78,1.17),1.,floodplain);
        // The side intake draws water across the river-facing gates, then
        // the approach basin bends it toward the covered main-canal inlet.
        float bend=smoothstep(97.,188.,p.y);
        vec2 inletDirection=normalize(mix(vec2(-1.,.23),vec2(-.16,1.),bend));
        float gateChurn=0.;
        if(intake){
          // Local coordinates at the two mapped gate lines. Current spreads
          // into the pond, then contracts again through the regulator.
          vec2 inlet=p-vec2(-302.82,78.44);
          vec2 sluice=p-vec2(-395.89,170.24);
          vec2 axis=normalize(vec2(40.5,12.86));
          float along=dot(sluice,axis);
          float outfall=dot(sluice,vec2(-axis.y,axis.x));
          float entry=dot(inlet,normalize(vec2(-84.74,14.82)));
          float width=dot(inlet,normalize(vec2(14.82,84.74)));
          float jets=smoothstep(.04,.35,abs(fract(along*8./42.49+.5)-.5));
          gateChurn=(1.-smoothstep(1.,14.,abs(outfall-3.)))*jets*
            step(0.,along)*step(along,42.49);
          gateChurn+=.7*(1.-smoothstep(2.,13.,abs(entry-2.)))*
            step(0.,width)*step(width,86.)*smoothstep(.05,.35,abs(fract(width*14./86.+.5)-.5));
          gateChurn=min(1.,gateChurn);
        }
        // Follow the turn onto the floodplain and the eastward braid.
        float westTurn=smoothstep(850.,1950.,p.y);
        float braidTurn=mix(mix(.40,-.51,westTurn),.58,eastBraid);
        vec2 direction=normalize(vec2(mix(turn,braidTurn,floodplain),1.));
        float draw=intake?smoothstep(0.,18.,-p.x-289.):0.;
        direction=normalize(mix(direction,inletDirection,draw));
        vec2 across=vec2(direction.y,-direction.x);
        float speed=mix(mix(1.52,.39,shallow)*widthFactor*(1.-.22*eastBraid),.43,draw);
        float swirl=noise(p*.077+vec2(.068,-.093)*time)-.5;
        vec2 velocity=direction*(speed+.78*gateChurn)+across*swirl*(.26+.52*shallow);
        // Only uniform translation accumulates with time. Local shear stays
        // bounded even after long sessions or when the game resumes.
        vec2 phase=fract(vec2(time/8.)+vec2(0.,.5));
        float blend=smoothstep(0.,.5,abs(phase.x-.5));
        vec2 drift=vec2(0.,.94);
        vec2 base=p-drift*time;
        vec2 a=base-(velocity-drift)*((phase.x-.5)*8.);
        vec2 b=base-(velocity-drift)*((phase.y-.5)*8.)+vec2(71.37,39.25);
        vec3 broad=advect(a,b,blend,vec2(.0041,.0025));
        float current=broad.r;
        vec2 curl=(broad.rg-.5)*2.6;
        vec3 ripples=advect(a+curl,b+curl,blend,vec2(.029,.063));
        float sediment=ripples.r;
        float energy=(.59+.62*smoothstep(.32,.68,broad.g))*(1.-.46*draw+.65*gateChurn);
        vec2 slope=(broad.rg-.5)*.116;
        if(footprint<2.2){
          vec2 chop=(ripples.rg-.5)*vec2(.19,.31);
          if(footprint<.42){
            vec2 warp=curl*.46+(ripples.rg-.5)*.32;
            vec2 fine=advect(a.yx+warp,b.yx+warp,blend,vec2(.26,.135)).rg-.5;
            chop+=vec2(fine.x-fine.y,fine.x+fine.y)*.142*(1.-smoothstep(.045,.42,footprint));
          }
          slope+=chop*(1.-smoothstep(.32,2.2,footprint));
        }
        slope*=energy;
        vec3 view=normalize(cameraPosition-point);
        float trailGlint=0.;
        for(int i=0;i<=${boatWakes.length};i++){
          if(i>boatWakeCount) break;
          vec4 trail=wake;
          float intensity=wakeStrength;
          if(i>0){
            trail=boatWakes[i-1];
            intensity=boatWakeStrengths[i-1];
          }
          if(intensity<.01) continue;
          vec2 offset=p-trail.xy;
          if(dot(offset,offset)>425.) continue;
          float along=dot(offset,trail.zw);
          if(along<0.||along>16.) continue;
          vec2 side=vec2(-trail.w,trail.z);
          float acrossTrail=dot(offset,side);
          if(abs(acrossTrail)>2.6) continue;

          // Break up the disturbance with the river's surface flow.
          float wakeDrift=sediment-.5;
          float center=wakeDrift*(.29+along*.033);
          float lateral=acrossTrail-center;
          float width=.63+along*.064;
          float spread=exp(-lateral*lateral/(width*width));
          float fade=smoothstep(0.,.58,along)*(1.-smoothstep(3.8,16.,along));
          float breakup=ripples.g;
          float patches=mix(.42,1.,smoothstep(.20,.73,breakup));
          float wave=along*2.5+lateral*lateral*1.3+wakeDrift*2.3-time*1.1;
          float detail=1.-smoothstep(.18,.66,footprint);
          float strength=spread*fade*patches*intensity;
          slope+=strength*detail*(trail.zw*sin(wave)*.043+side*(breakup-.5)*.036);
          trailGlint=max(trailGlint,strength*(.58+.42*cos(wave)*detail));
        }
        float gradientRatio=${gradeTransition}./(max(0.,p.y-${downstreamGradeStart}.)+${gradeTransition}.);
        float grade=${nearGrade}-${gradeReduction}*(1.-gradientRatio*gradientRatio);
        vec3 n=normalize(vec3(-slope.x,1.,grade-slope.y));
        float viewNormal=clamp(dot(view,n),0.,1.);
        // Unresolved ripples scatter reflections at grazing angles.
        float roughWater=smoothstep(.035,.28,footprint);
        float fresnel=.026+.90*pow(1.-viewNormal,4.5)*(1.-.32*roughWater);
        vec3 deep=mix(vec3(.015,.092,.105),vec3(.038,.173,.179),current);
        vec3 gravelTint=mix(vec3(.212,.225,.147),vec3(.246,.241,.183),reach);
        vec3 color=mix(deep,gravelTint,shallow*.70);
        color+=vec3(.052,.067,.042)*(sediment-.5)*.55;
        float brokenSurface=smoothstep(.035,.17,abs(slope.x+slope.y*.6));
        color+=vec3(.022,.036,.042)*brokenSurface*(1.-smoothstep(.1,.85,view.y));

        float shade=cloudShade(point,sun,cloudTime);
        color*=(1.-.25*shade)*waterLight;
        vec2 projected=reflected.xy/reflected.w*.5+.5;
        float distortion=mix(.043,.20,smoothstep(0.,.46,view.y));
        vec2 reflectionUV=projected+vec2(-slope.x,slope.y)*distortion;
        vec2 border=min(projected,1.-projected);
        float reflectionWeight=riverReflection*smoothstep(0.,.07,min(border.x,border.y))*step(0.,reflected.w);
        // Filter unresolved ripples before they can shake a reflected span.
        float blur=.002+.0027*(1.-viewNormal)+.004*roughWater;
        reflectionUV=mix(reflectionUV,projected,.64*roughWater);
        vec3 reflection=sampleReflection(clamp(reflectionUV,vec2(.008),vec2(.992)),blur);
        reflection=mix(waterHaze*vec3(.775,.843,.831),reflection,reflectionWeight);
        color=mix(color,reflection*.91,fresnel*(.88-shallow*.28));

        float sunDot=max(dot(reflect(-sun,n),view),0.);
        color+=(pow(sunDot,132.)*.49+pow(sunDot,31.)*.092)*waterGlint*(1.-.7*shade);
        // Broken foam gathers on shoals, with occasional filaments in faster runs.
        vec3 flecks=advect(a+curl,b+curl,blend,vec2(.046,.013));
        float bubbles=smoothstep(.38,.77,flecks.b);
        float foamFade=1.-smoothstep(.08,.44,footprint);
        float bankFoam=shallow*smoothstep(.56,.79,flecks.r)*smoothstep(.41,.66,broad.g);
        bankFoam+=smoothstep(.61,.79,flecks.g)*smoothstep(.46,.66,sediment)*.58;
        bankFoam*=mix(.38,1.7*bubbles,foamFade);
        if(intake){
          float froth=ripples.g;
          color=mix(color,vec3(.61,.74,.69)*waterLight,gateChurn*
            (.075+.42*smoothstep(.39,.89,froth)*(.65+bubbles*foamFade)));
        }
        color+=vec3(.24,.31,.30)*waterLight*trailGlint*bubbles*foamFade;
        color=mix(color,vec3(.57,.60,.52)*waterLight,bankFoam*.21);
        color+=vec3(.077,.105,.093)*waterLight*trailGlint*(1.-.28*shade);

        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float haze=1.-exp(-pow(atmosphereDensity*riverFogDepth,2.));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,atmosphereColor,haze);
      }`
  }));
  river.rotation.x=-Math.PI/2;
  scene.add(river);

  const previousReflectionPosition=new T.Vector3(Infinity,Infinity,Infinity);
  const previousReflectionRotation=new T.Quaternion();
  let previousReflectionTime=-Infinity;
  let reflectionInterval=0,reflectionQuality=1;
  let lastShadow=-Infinity;
  timeSelect.addEventListener('change',()=>{
    previousReflectionTime=lastShadow=-Infinity;
    fogDensity.value=scene.fog.density;
    fogColor.value.copy(scene.fog.color).convertLinearToSRGB();
  });
  function renderReflection(){
    camera.updateMatrixWorld();
    reflectionViewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    reflectionFrustum.setFromProjectionMatrix(reflectionViewProjection);
    if(!waterBounds.some(bounds=>reflectionFrustum.intersectsBox(bounds))){
      riverReflection.value=0;
      previousReflectionTime=-Infinity;
      return;
    }
    const cloudTime=sky.material.uniforms.time.value;
    const age=cloudTime-previousReflectionTime;
    // The stored projection still maps world positions into the old image.
    // Refresh immediately for large turns or jumps, otherwise amortize it.
    const travel=previousReflectionPosition.distanceToSquared(camera.position);
    const alignment=Math.abs(previousReflectionRotation.dot(camera.quaternion));
    const interval=Math.max(reflectionInterval,mode==='boat'?.045:.064);
    if(age<.28&&travel<.0001&&alignment>.99999999) return;
    // Reuse the world-projected image through small flight movements.
    if(age<interval&&travel<(mode==='fly'?64:16)&&alignment>.997) return;
    previousReflectionTime=cloudTime;
    previousReflectionPosition.copy(camera.position);
    previousReflectionRotation.copy(camera.quaternion);
    const z=camera.position.z;
    waterNormal.set(0,1,waterGrade(z)).normalize();
    riverPlane.setFromNormalAndCoplanarPoint(waterNormal,waterPlanePoint.set(0,waterLevel(z),z));
    reflectionClip.copy(riverPlane);
    reflectionClip.constant-=.12;
    const distance=riverPlane.distanceToPoint(camera.position);
    reflectedOrigin.copy(camera.position).addScaledVector(waterNormal,-2*distance);
    camera.getWorldDirection(reflectedForward).reflect(waterNormal);
    reflectedUp.set(0,1,0).applyQuaternion(camera.quaternion).reflect(waterNormal);
    reflectionCamera.position.copy(reflectedOrigin);
    reflectionCamera.up.copy(reflectedUp);
    reflectionCamera.lookAt(reflectedForward.add(reflectedOrigin));
    reflectionCamera.projectionMatrix.copy(camera.projectionMatrix);
    reflectionCamera.updateMatrixWorld();
    reflectionMatrix.multiplyMatrices(reflectionCamera.projectionMatrix,reflectionCamera.matrixWorldInverse);
    // Keep the sky centred on the mirrored viewer and clip submerged geometry.
    sky.position.copy(reflectedOrigin);
    sky.updateMatrixWorld();
    river.visible=false;
    renderer.clippingPlanes=[reflectionClip];
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(reflectionTarget);
    renderer.render(scene,reflectionCamera);
    riverReflection.value=1;
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate=true;
    renderer.clippingPlanes=[];
    river.visible=true;
  }

  const boats={
    raft:{model:createBoat(),forward:5,boost:7.2,bow:raftLength/2+.12,stern:raftLength/2+.12,
      side:raftWidth/2+.12,eyeHeight:.96,eyeBack:.38},
    motorboat:{model:createMotorboat(),forward:8.5,boost:13,bow:3.1,stern:2.8,
      side:1.2,eyeHeight:1.24,eyeBack:0}
  };
  for(const {model} of Object.values(boats)){
    model.visible=false;
    scene.add(model);
  }
  let craft=boats.raft;
  const launch={x:-180,z:64,heading:0};
  const boatPosition=new T.Vector2();
  let boatHeading=launch.heading, boatSpeed=0, boatRoll=0;
  function canNavigate(x,z){
    if(irrigation.contains(x,z)) return false;
    const u=originU+(x*axisEast-z*axisSouth)/pixelMeters;
    const v=originV+(x*axisSouth+z*axisEast)/pixelMeters;
    if(u<1||v<1||u>=gridWidth-1||v>=gridHeight-1) return false;
    return maskPixels[pixelIndex(u,v)]>=200&&meshHeight(x,z)<waterLevel(z)-.08;
  }
  function hullClearsBank(x,z,heading,vessel=craft){
    const fx=-Math.sin(heading),fz=-Math.cos(heading);
    const {bow,stern,side}=vessel;
    return canNavigate(x,z)&&canNavigate(x+fx*bow,z+fz*bow)
      &&canNavigate(x-fx*stern,z-fz*stern)
      &&canNavigate(x+fz*side,z-fx*side)&&canNavigate(x-fz*side,z+fx*side);
  }
  const boatTrips=[
    {raft:true,x:-203,z:52,width:26,length:102,speed:2.2,phases:[.78]},
    {raft:false,x:-146,z:-20,width:25,length:109,speed:4.1,phases:[.64]},
    {raft:true,x:-256,z:-37,width:14,length:31,speed:1.9,phases:[.83,.15]},
    {raft:true,x:-200,z:85,width:20,length:45,speed:2.1,phases:[.10,.59]}
  ].flatMap(({raft,x,z,width,length,speed,phases})=>{
    const vessel=boats[raft?'raft':'motorboat'];
    const hull=raft?createBoat:createMotorboat;
    // Check each loop against the same shore and obstacles used by the player.
    for(const scale of [1,.8,.6]){
      const path=new T.EllipseCurve(x,z,width*scale,length*scale,0,2*Math.PI);
      const clear=path.getSpacedPoints(240).every(({x,y},index)=>{
        const tangent=path.getTangentAt(index/240);
        return hullClearsBank(x,y,Math.atan2(-tangent.x,-tangent.y),vessel);
      });
      if(clear){
        const seats=raft?[{x:.30,y:.31,z:-.49,side:1},{x:-.30,y:.31,z:.50,side:-1}]:
          [{x:-.38,y:.30,z:-1.05},{x:.39,y:.30,z:.61},{x:.23,y:.30,z:1.92}];
        const trip={raft,path,length:path.getLength(),speed,waterLevel,createHull:hull,seats};
        return phases.map(phase=>({...trip,phase}));
      }
    }
    return [];
  });
  function meadowGround(x,z){
    const ground=sampleTerrainMesh(x,z);
    const road=highways.nearest(x,z);
    if(!ground||ground.y<waterLevel(z)+2||ground.rise>8||irrigation.contains(x,z)||
      !road||road.distance<road.width+6||road.distance>57||
      [[0,0],[-2,0],[2,0],[0,-2],[0,2]].some(([a,b])=>townContains(x+a,z+b))) return null;
    return ground;
  }
  const meadowCows=[];
  for(const [station,lateral] of [[-307,31],[-355,-49],[603,27],[685,-34],[757,36],[800,-43]]){
    const meadow=highways.trafficRoute.pose(station,lateral);
    if(!meadow) continue;
    let herdSize=0;
    for(const [dx,dz] of [[0,0],[6,4],[-7,5],[8,-7],[-5,-7],[0,10],[13,0],[-12,-3]]){
      const x=meadow.x+dx,z=meadow.z+dz;
      const ground=meadowGround(x,z);
      if(!ground) continue;
      const index=meadowCows.length;
      const yaw=index*2.4;
      meadowCows.push({x,y:ground.y,z,yaw});
      if(++herdSize>=4) break;
    }
  }
  const greetings=createGreetings($('#greeting'));
  const audio=createSceneAudio();
  const vehicleSounds=[];
  const activity=createBazarActivity({scene,roadPose:highways.roadPose,trafficRoute:highways.trafficRoute,
    bridgeLength:xEnd-xStart,boatTrips,boatWakes,boatWakeStrengths,meadowCows,meadowGround,heightAt:meshHeight,townContains,
    stalls:[]});

  function sail(dt,throttle,steering,boost){
    const desiredSpeed=throttle*(throttle<0?3.6:boost?craft.boost:craft.forward);
    boatSpeed=T.MathUtils.damp(boatSpeed,desiredSpeed,throttle===0?2.2:1.8,dt);
    const heading=boatHeading-steering*dt*(.56+Math.min(Math.abs(boatSpeed)*.10,.67));
    const x=boatPosition.x-Math.sin(heading)*boatSpeed*dt;
    const z=boatPosition.y-Math.cos(heading)*boatSpeed*dt;
    const clear=hullClearsBank(x,z,heading);
    if(clear){
      boatHeading=heading;
      boatPosition.set(x,z);
    }else{
      boatSpeed=0;
      if(hullClearsBank(boatPosition.x,boatPosition.y,heading)) boatHeading=heading;
    }
    const chop=elapsed*1.65+boatPosition.x*.075+boatPosition.y*.12;
    const ripple=motion.matches?0:Math.sin(chop)*.038+Math.sin(chop*.59)*.021;
    const forwardSpeed=Math.max(0,boatSpeed);
    boatRoll=T.MathUtils.damp(boatRoll,steering*forwardSpeed*.007,3.5,dt);
    const trim=motion.matches?0:forwardSpeed*.0018+Math.sin(chop*.91)*.012;
    const boat=craft.model;
    boat.position.set(boatPosition.x,waterLevel(boatPosition.y)+ripple,boatPosition.y);
    boat.rotation.set(trim,boatHeading,
      motion.matches?0:boatRoll+Math.sin(chop*.72)*.014,'YXZ');
    camera.position.copy(boat.position);
    camera.position.y+=craft.eyeHeight;
    camera.position.x+=Math.sin(boatHeading)*craft.eyeBack;
    camera.position.z+=Math.cos(boatHeading)*craft.eyeBack;
    camera.rotation.set(pitch,boatHeading+yaw,0);
    const backX=Math.sin(boatHeading),backZ=Math.cos(boatHeading);
    const stern=craft.stern-.12;
    river.material.uniforms.wake.value.set(
      boatPosition.x+backX*stern,boatPosition.y+backZ*stern,backX,backZ);
    const wakeScale=craft===boats.motorboat?1.65:1;
    river.material.uniforms.wakeStrength.value=wakeScale*T.MathUtils.smoothstep(forwardSpeed,.10,3.4);
    const under=Math.abs(boatPosition.y)<7&&boatPosition.x>xStart&&boatPosition.x<xEnd;
    const status=under?'Under Karnali Bridge':boatPosition.y<0?'Upstream of the bridge':'Downstream of the bridge';
    showValue($('#boat-route'),clear?status:'Shallow water · turn or reverse');
    showValue($('#boat-speed'),Math.round(Math.abs(boatSpeed)*3.6)+' km/h');
  }

  const stops=[
    {x:-321,z:0,yaw:-Math.PI/2,pitch:.03},
    {x:-151,z:-4.35,yaw:.66,pitch:-.30},
    {x:-21,z:0,yaw:-Math.PI/2,pitch:.65},
    {x:171,z:0,yaw:Math.PI/2,pitch:.07},
    highways.townStop,highways.eastStop,
    {x:-194,z:4.35,yaw:Math.PI-.08,pitch:-.37},
    highways.westHighwayStop,highways.eastHighwayStop
  ];
  const keys=new Set();
  const movementKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
  const directionDial=createTouchDial($('#direction-dial'));
  const mobileOptions=$('#mobile-options');
  const more=$('#mobile-more'),settings=$('#mobile-settings');
  function showSettings(open){
    settings.hidden=!open;
    more.setAttribute('aria-expanded',String(open));
  }
  if(touchDevice){
    settings.append($('#scene-density').closest('label'),$('#sound'),$('#overview'));
    more.hidden=false;
    more.addEventListener('click',()=>showSettings(settings.hidden));
    document.addEventListener('pointerdown',event=>{
      if(!settings.contains(event.target)&&!more.contains(event.target)) showSettings(false);
      if(!event.target.closest('#mobile-options,#route,#flight')) showMobileOptions(false);
    });
  }
  function showMobileOptions(open){
    if(open) showSettings(false);
    document.body.classList.toggle('mobile-options-open',open);
    mobileOptions.setAttribute('aria-expanded',String(open));
  }
  mobileOptions.addEventListener('click',()=>showMobileOptions(mobileOptions.getAttribute('aria-expanded')!=='true'));
  document.querySelectorAll('#route button,#flight button').forEach(button=>
    button.addEventListener('click',()=>showMobileOptions(false)));

  const intro=$('#intro'), route=$('#route'), controlText=$('#controls');
  const flightPanel=$('#flight'), toggleFlight=$('#toggle-flight');
  const walkControls=controlText.innerHTML;
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const viewer=new T.Vector3();
  const flightPosition=new T.Vector3();
  const walkView={yaw:0,pitch:0};
  let mode='intro', drag=null, yaw=0, pitch=0, elapsed=0;
  let density=$('#intro-density').value;
  camera.rotation.order='YXZ';
  const supportsCar=road=>road.kind!=='path'&&road.area!=='Irrigation staircase access';
  function drivingRoad(x,z,margin=0){
    if(x>=xStart&&x<=xEnd&&Math.abs(z)<=trafficRail+margin){
      return {x,z:0,width:trafficRail,y:deckSurface(x,z),yaw:-Math.PI/2};
    }
    const road=highways.nearest(x,z,supportsCar);
    const apron=highways.junctionHeight(x,z);
    if(!road||(apron===null&&road.distance>road.width+margin)) return null;
    return {...road,y:apron??road.surfaceY??(road.y-.015*Math.min(road.distance,road.width))};
  }
  const drive=createDrive({scene,roadAt:drivingRoad,buildingAt:townContains});
  const driveSpeed=$('#drive-speed');
  let drivingSpeed=0;
  const eyeHeight=1.72;
  function withinMap(position,x,z){
    const east=(clamp(worldToU(x,z),1,gridWidth-sampleStep-1)-originU)*pixelMeters;
    const south=(clamp(worldToV(x,z),1,gridHeight-sampleStep-1)-originV)*pixelMeters;
    position.x=east*axisEast+south*axisSouth;
    position.z=-east*axisSouth+south*axisEast;
  }
  const walkLimit=pedestrianRail-.23;
  function onDeck(x,z,eyeY){
    return x>=xStart&&x<=xEnd&&Math.abs(z)<=walkLimit+1e-6&&eyeY>=deckSurface(x,z)-.4;
  }
  function walkingHeight(x,z,eyeY=Infinity){
    if(onDeck(x,z,eyeY)) return deckSurface(x,z);
    const apron=town.entryHeight(x,z)??irrigation.stairHeight(x,z)??irrigation.wingHeight(x,z)??highways.junctionHeight(x,z);
    if(apron!==null) return apron;
    if(irrigation.inForebay(x,z)) return waterLevel(z)-1.34;
    const road=highways.nearest(x,z);
    if(road&&road.distance<=road.width) return road.surfaceY??(road.y-.015*road.distance);
    const ground=highways.fillHeight(x,z,meshHeight(x,z));
    const waterPixel=maskPixels[pixelIndex(worldToU(x,z),worldToV(x,z))]/255;
    const wet=waterPixel>=T.MathUtils.lerp(.54,.36,T.MathUtils.smoothstep(z,250,610));
    // Wade on the bed in the shallows, keeping eye level above deep water.
    return wet?Math.max(ground,waterLevel(z)-1.34):ground;
  }
  function moveWalker(x,z){
    // Slide along the rail without constraining walks beneath the span
    // or a landing from flight. Both ends remain open.
    const onSpan=mode==='walk'&&onDeck(viewer.x,viewer.z,viewer.y);
    withinMap(viewer,x,z);
    if(onSpan&&viewer.x>=xStart&&viewer.x<=xEnd){
      viewer.z=clamp(viewer.z,-walkLimit,walkLimit);
    }
    viewer.y=walkingHeight(viewer.x,viewer.z,viewer.y)+eyeHeight;
  }
  function jump(index){
    const stop=stops[index];
    viewer.set(stop.x,walkingHeight(stop.x,stop.z)+eyeHeight,stop.z);
    walkView.yaw=stop.yaw;
    walkView.pitch=stop.pitch;
    if(mode==='walk'){
      yaw=stop.yaw;
      pitch=stop.pitch;
    }
    keys.clear();
  }
  function setMode(next){
    greetings.reset();
    previousReflectionTime=lastShadow=-Infinity;
    if(mode==='intro'&&next!=='intro') activity.startSession(density,elapsed);
    if(mode==='walk'){
      walkView.yaw=yaw;
      walkView.pitch=pitch;
    }
    if(mode==='drive'){
      viewer.set(drive.position.x,drive.position.y+1.72,drive.position.z);
      walkView.yaw=drive.heading;
      walkView.pitch=0;
    }
    if(next==='drive'){
      drive.enter(viewer.x,viewer.z,mode==='walk'?yaw:walkView.yaw);
      yaw=pitch=0;
      drivingSpeed=0;
    }
    if(next==='fly'){
      if(mode==='walk'||mode==='drive'){
        flightPosition.set(viewer.x,viewer.y-eyeHeight+42,viewer.z);
        pitch=-.32;
      }else{
        flightPosition.set(-128,deck+128,192);
        camera.position.copy(flightPosition);
        camera.lookAt(-75,deck,0);
        yaw=camera.rotation.y;
        pitch=camera.rotation.x;
      }
    }
    if(next==='boat'){
      boatPosition.set(launch.x,launch.z);
      boatHeading=launch.heading;
      boatSpeed=boatRoll=0;
      yaw=0;
      pitch=.13;
    }
    if(next==='walk'&&mode==='fly'){
      viewer.y=flightPosition.y;
      moveWalker(flightPosition.x,flightPosition.z);
      pitch=clamp(pitch,-.55,.55);
    }else if(next==='walk'){
      yaw=walkView.yaw;
      pitch=walkView.pitch;
    }
    mode=next;
    const active=next!=='intro', flying=next==='fly', boating=next==='boat', driving=next==='drive';
    if(active) audio.unlock();
    craft.model.visible=boating;
    drive.cabin.visible=driving;
    if(!boating) river.material.uniforms.wakeStrength.value=0;
    $('#boat-panel').hidden=!boating;
    $('#drive-panel').hidden=!driving;
    $('#touch-brake').hidden=!driving;
    $('#drive-car').textContent=driving?'Exit car':'Drive car';
    $('#board-boat').hidden=boating;
    $('#direction-dial-label').textContent=boating||driving?'Steer / Speed':'Move';
    $('#direction-dial').ariaLabel=boating||driving?'Drag to steer, accelerate, or reverse':'Drag to move. Push farther to go faster.';
    mobileOptions.hidden=!touchDevice||!(next==='walk'||flying);
    mobileOptions.setAttribute('aria-controls',flying?'flight':'route');
    showMobileOptions(false);
    showSettings(false);
    document.body.classList.toggle('walking',active);
    intro.hidden=active;
    route.hidden=next!=='walk';
    flightPanel.hidden=!flying;
    $('#mode-actions').hidden=controlText.hidden=!active;
    $('#reticle').hidden=!active||driving;
    $('#touch').hidden=!active||!touchDevice;
    $('#touch-flight').hidden=!flying||!touchDevice;
    toggleFlight.textContent=boating?'Back to walk':flying?'Land here':'Fly';
    toggleFlight.title=boating?'Return to your last walking position':flying?'Walk at this location (F)':'Enter flight mode (F)';
    if(driving){
      controlText.innerHTML=touchDevice
        ? 'Drag the dial to steer and set speed · Drag the scene to look'
        : '<kbd>W / S</kbd> Drive / reverse <span class="divider">/</span> <kbd>A / D</kbd> Steer <span class="divider">/</span> <kbd>Space</kbd> Brake <span class="divider">/</span> Drag to look';
    }else if(boating){
      controlText.innerHTML=touchDevice
        ? 'Drag the dial to steer and set speed · Drag the scene to look'
        : '<kbd>W / S</kbd> Forward / reverse <span class="divider">/</span> <kbd>A / D</kbd> Steer <span class="divider">/</span> Drag to look <span class="divider">/</span> <kbd>Shift</kbd> Boost';
    }else if(touchDevice){
      controlText.textContent='Drag the dial to move · Drag the scene to look';
    }else{
      controlText.innerHTML=flying
        ? '<kbd>W A S D</kbd> Move <span class="divider">/</span> Drag to look <span class="divider">/</span> <kbd>E / Q</kbd> Ascend / descend <span class="divider">/</span> <kbd>Shift</kbd> Boost'
        : walkControls;
    }
    keys.clear();
    directionDial.reset();
    drag=null;
    if(active) canvas.focus({preventScroll:true});
    else $('#start').focus({preventScroll:true});
  }
  function topView(){
    const halfWidth=290;
    const height=halfWidth/(Math.tan(T.MathUtils.degToRad(camera.fov)/2)*camera.aspect);
    flightPosition.set(-75,deck+clamp(height,330,1450),0);
    yaw=0;
    pitch=-Math.PI/2;
    keys.clear();
    canvas.focus({preventScroll:true});
  }
  jump(0);
  $('#start').addEventListener('click',()=>{jump(0);setMode('walk');});
  $('#start-flight').addEventListener('click',()=>{jump(0);setMode('fly');});
  $('#boat-choice').addEventListener('change',event=>{
    craft.model.visible=false;
    craft=boats[event.target.value];
    boatSpeed=boatRoll=0;
    if(!hullClearsBank(boatPosition.x,boatPosition.y,boatHeading)){
      boatPosition.set(launch.x,launch.z);
      boatHeading=launch.heading;
    }
    craft.model.visible=true;
    keys.clear();
    canvas.focus({preventScroll:true});
  });
  const voices=$('#pedestrian-voices');
  const voicePreference='karnali.pedestrianGreetings';
  try{voices.checked=localStorage.getItem(voicePreference)!=='off';}catch{/* Storage unavailable. */}
  voices.addEventListener('change',()=>{
    greetings.reset();
    try{localStorage.setItem(voicePreference,voices.checked?'on':'off');}catch{/* Session only. */}
    canvas.focus({preventScroll:true});
  });
  const soundButton=$('#sound');
  let muted=false;
  soundButton.addEventListener('click',()=>{
    muted=!muted;
    if(!muted) audio.unlock();
    audio.setMuted(muted);
    if(muted) greetings.stop();
    soundButton.setAttribute('aria-pressed',String(!muted));
    soundButton.textContent=muted?'Sound off':'Sound on';
    canvas.focus({preventScroll:true});
  });
  const densitySelects=document.querySelectorAll('[data-density]');
  for(const select of densitySelects){
    select.value=density;
    select.addEventListener('change',()=>{
      density=select.value;
      for(const control of densitySelects) control.value=density;
      activity.setDensity(density);
      greetings.reset();
    });
  }
  $('#start-drive').addEventListener('click',()=>{jump(0);setMode('drive');});
  $('#drive-car').addEventListener('click',()=>setMode(mode==='drive'?'walk':'drive'));
  $('#start-boat').addEventListener('click',()=>{jump(0);setMode('boat');});
  $('#board-boat').addEventListener('click',()=>setMode('boat'));
  $('#overview').addEventListener('click',()=>setMode('intro'));
  $('#top-view').addEventListener('click',topView);
  function showIntake(){
    if(mode!=='fly') setMode('fly');
    flightPosition.set(-191,83,103);
    camera.position.copy(flightPosition);
    camera.lookAt(-336,7,127);
    yaw=camera.rotation.y;
    pitch=camera.rotation.x;
    keys.clear();
    canvas.focus({preventScroll:true});
  }
  $('#main-canal').addEventListener('click',()=>{
    flightPosition.set(-308,111,347);
    camera.position.copy(flightPosition);
    camera.lookAt(-421,6,492);
    yaw=camera.rotation.y;
    pitch=camera.rotation.x;
    keys.clear();
    canvas.focus({preventScroll:true});
  });
  $('#downstream-aerial').addEventListener('click',()=>{
    flightPosition.set(-410,620,310);
    camera.position.copy(flightPosition);
    camera.lookAt(-220,-1,1570);
    yaw=camera.rotation.y;
    pitch=camera.rotation.x;
    keys.clear();
    canvas.focus({preventScroll:true});
  });
  $('#transmission-view').addEventListener('click',()=>{
    const {west,east}=transmission;
    flightPosition.copy(west).add(new T.Vector3(-29,39,-49));
    camera.position.copy(flightPosition);
    camera.lookAt(west.clone().lerp(east,.018).addScaledVector(up,21));
    yaw=camera.rotation.y;
    pitch=camera.rotation.x;
    keys.clear();
    canvas.focus({preventScroll:true});
  });
  $('#bazar-aerial').addEventListener('click',()=>{
    flightPosition.set(-167,158,225);
    camera.position.copy(flightPosition);
    camera.lookAt(-428,21,54);
    yaw=camera.rotation.y;
    pitch=camera.rotation.x;
    keys.clear();
    canvas.focus({preventScroll:true});
  });
  document.querySelectorAll('[data-intake-view]').forEach(button=>button.addEventListener('click',showIntake));
  toggleFlight.addEventListener('click',()=>setMode(mode==='walk'||mode==='drive'?'fly':'walk'));
  document.querySelectorAll('[data-stop]').forEach(button=>{
    button.addEventListener('click',()=>{jump(Number(button.dataset.stop));canvas.focus();});
  });
  canvas.tabIndex=-1;
  canvas.addEventListener('pointerdown',event=>{
    if(mode==='intro'||event.button!==0||drag) return;
    if(touchDevice&&mobileOptions.getAttribute('aria-expanded')==='true') showMobileOptions(false);
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId) return;
    yaw-=(event.clientX-drag.x)*.0042;
    if(mode==='drive') yaw=clamp(yaw,-1.65,1.65);
    const pitchLimit=mode==='fly'?Math.PI/2:mode==='drive'?.85:1.48;
    pitch=clamp(pitch-(event.clientY-drag.y)*.0042,-pitchLimit,pitchLimit);
    drag.x=event.clientX;
    drag.y=event.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  // Android can open a long-press menu even when text selection is disabled.
  if(touchDevice){
    document.addEventListener('contextmenu',event=>{
      if(event.target.closest('button,#touch')) event.preventDefault();
    });
  }
  document.querySelectorAll('[data-key]').forEach(button=>{
    const key=button.dataset.key;
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.add(key);
    });
    button.addEventListener('lostpointercapture',()=>keys.delete(key));
  });
  window.addEventListener('keydown',event=>{
    if(mode==='intro'||event.target instanceof HTMLSelectElement||event.ctrlKey||event.metaKey||event.altKey) return;
    if(event.code==='Escape'){
      if(document.fullscreenElement||document.webkitFullscreenElement) return;
      if(!settings.hidden){showSettings(false);return;}
      if(mobileOptions.getAttribute('aria-expanded')==='true'){showMobileOptions(false);return;}
      setMode('intro');
      return;
    }
    if(event.code==='KeyF'||(mode==='fly'&&event.code==='KeyT')){
      event.preventDefault();
      if(!event.repeat){
        if(event.code==='KeyF') setMode(mode==='fly'?'walk':'fly');
        else topView();
      }
      return;
    }
    if(movementKeys.includes(event.code)||(mode==='drive'&&event.code==='Space')||(mode==='fly'&&['KeyE','KeyQ'].includes(event.code))){
      event.preventDefault();
      keys.add(event.code);
    }
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  function releaseControls(){
    keys.clear();
    drag=null;
    directionDial.reset();
  }
  window.addEventListener('blur',releaseControls);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) releaseControls();
  });
  if(touchDevice) matchMedia('(orientation: landscape)').addEventListener('change',releaseControls);
  const viewSize=new T.Vector2();
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.fov=innerWidth<620?72:61;
    camera.updateProjectionMatrix();
    renderer.getSize(viewSize);
    if(viewSize.x!==innerWidth||viewSize.y!==innerHeight) renderer.setSize(innerWidth,innerHeight);
    const reflectionScale=Math.min(.45,640/Math.max(innerWidth,innerHeight))*reflectionQuality;
    previousReflectionTime=-Infinity;
    reflectionTarget.setSize(
      Math.max(1,Math.round(innerWidth*reflectionScale)),
      Math.max(1,Math.round(innerHeight*reflectionScale))
    );
  }
  const quality=monitorQuality(phone,settings=>{
    const ratio=Math.min(devicePixelRatio,settings.pixelRatio);
    if(renderer.getPixelRatio()!==ratio) renderer.setPixelRatio(ratio);
    if(sun.shadow.mapSize.x!==settings.shadowSize){
      sun.shadow.mapSize.set(settings.shadowSize,settings.shadowSize);
      sun.shadow.map?.dispose();
      sun.shadow.map=null;
      lastShadow=-Infinity;
    }
    // Under sustained load let the mip filter handle reflections on its own.
    const samples=settings.reflectionScale===1?(supportedSamples.find(n=>n<=4)||0):0;
    if(reflectionTarget.samples!==samples){
      reflectionTarget.dispose();
      reflectionTarget.samples=samples;
    }
    reflectionQuality=settings.reflectionScale;
    reflectionInterval=settings.reflectionInterval;
    resize();
  });
  const resetQualitySample=()=>quality.reset(performance.now());
  document.addEventListener('visibilitychange',resetQualitySample);
  window.addEventListener('resize',resetQualitySample);
  resetQualitySample();
  window.addEventListener('resize',resize);
  if(touchDevice){
    const screenChanged=()=>{
      releaseControls();
      showSettings(false);
      showMobileOptions(false);
      requestAnimationFrame(resize);
    };
    document.addEventListener('fullscreenchange',screenChanged);
    document.addEventListener('webkitfullscreenchange',screenChanged);
  }
  resize();

  const held=(...options)=>Number(options.some(key=>keys.has(key)));
  const skyStart=performance.now();
  let last=skyStart, stride=0;
  let shadowWidth=0;
  const shadowCenter=new T.Vector3();
  const shadowRight=new T.Vector3(),shadowUp=new T.Vector3();
  function showValue(element,value){
    if(element.textContent!==value) element.textContent=value;
  }
  const filterFlight=flightFilter(renderer);
  function render(now){
    const oldX=viewer.x,oldZ=viewer.z;
    const frameTime=now-last;
    if(!document.hidden) quality.sample(now,frameTime);
    const dt=Math.min(.05,frameTime/1000);
    last=now;
    if(!motion.matches) elapsed+=dt;
    // Cloud drift is world motion and should stay visible when camera
    // motion effects are reduced or the renderer drops frames.
    const skyTime=(now-skyStart)/1000;
    sky.material.uniforms.time.value=skyTime;
    river.material.uniforms.time.value=elapsed;
    if(mode==='boat'){
      const throttle=directionDial.active?-directionDial.y:held('KeyW','ArrowUp')-held('KeyS','ArrowDown');
      const steering=directionDial.active?directionDial.x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft');
      sail(dt,throttle,steering,directionDial.active||held('ShiftLeft','ShiftRight'));
    }else if(mode==='drive'){
      const throttle=directionDial.active?-directionDial.y:held('KeyW','ArrowUp')-held('KeyS','ArrowDown');
      const steering=directionDial.active?directionDial.x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft');
      drivingSpeed=drive.update(dt,throttle,steering,held('Space'),camera,yaw,pitch,sky.material.uniforms.night.value,motion.matches);
      showValue(driveSpeed,Math.round(drivingSpeed)+' km/h');
    }else if(mode!=='intro'){
      const forward=directionDial.active?-directionDial.y:held('KeyW','ArrowUp')-held('KeyS','ArrowDown');
      const lateral=directionDial.active?directionDial.x:held('KeyD')-held('KeyA');
      const boost=held('ShiftLeft','ShiftRight');
      yaw+=(held('ArrowLeft')-held('ArrowRight'))*dt*1.55;
      const dx=-Math.sin(yaw)*forward+Math.cos(yaw)*lateral;
      const dz=-Math.cos(yaw)*forward-Math.sin(yaw)*lateral;
      if(mode==='fly'){
        const vertical=(held('KeyE')-held('KeyQ'))*(directionDial.active&&!boost?42/145:1);
        const speed=directionDial.active||boost?145:42;
        const step=dt*speed/Math.max(1,Math.hypot(dx,dz,vertical));
        const nextX=flightPosition.x+dx*step,nextZ=flightPosition.z+dz*step;
        withinMap(flightPosition,nextX,nextZ);
        const {x,z}=flightPosition;
        const bridgeFloor=x>xStart-36&&x<xEnd+36&&Math.abs(z)<7
          ? deckSurface(x,z) : -Infinity;
        const floor=Math.max(bridgeFloor,meshHeight(x,z),waterLevel(z))+4;
        flightPosition.y=clamp(flightPosition.y+vertical*step,floor,1500);
        camera.position.copy(flightPosition);
        const altitude=Math.round(flightPosition.y-deck);
        showValue($('#altitude'),Math.abs(altitude)+(altitude<0?' m below deck':' m above deck'));
      }else{
        const speed=directionDial.active||boost?10:3.8;
        const step=dt*speed/Math.max(1,Math.hypot(dx,dz));
        if(dx||dz) moveWalker(viewer.x+dx*step,viewer.z+dz*step);
        camera.position.copy(viewer);

        if((forward||lateral)&&!motion.matches){
          stride+=dt*speed*Math.min(1,Math.hypot(dx,dz))*3;
          camera.position.y+=Math.sin(stride)*.031;
        }
        const meters=clamp(Math.round(viewer.x-xStart),0,500);
        const approach=!onDeck(viewer.x,viewer.z,viewer.y);
        const road=approach?highways.nearest(viewer.x,viewer.z):null;
        showValue($('#distance'),approach?(road&&road.distance<=road.width?road.area:'Off road'):(meters+' / 500 m'));
        $('#position').style.left=(meters/5)+'%';
      }
      camera.rotation.set(pitch,yaw,0);
    }else{
      const narrow=camera.aspect<.8;
      const drift=Math.sin(elapsed*.12)*9;
      camera.position.set(narrow?-284:-235,138,narrow?302:275+drift);
      camera.lookAt(narrow?-68:-106,32,0);
      camera.translateX(narrow?0:-48);
    }
    // Keep useful depth-buffer precision across the full terrain in flight.
    // At foot or boat level a close plane still allows near-interior views.
    // The boat eye sits above the tubes. Reserve depth precision for the
    // far bank while leaving the closer driving cockpit in view.
    let near=mode==='walk'?.35:mode==='boat'?.45:mode==='intro'?1.15:.22;
    if(mode==='fly'){
      const altitude=camera.position.y-meshHeight(camera.position.x,camera.position.z);
      near=T.MathUtils.lerp(1.15,7,T.MathUtils.smoothstep(altitude,18,160));
      // At roof height the ground can be over 140 m below the camera,
      // even when the nearest handrail is within arm's reach.
      const {x,y,z}=camera.position;
      const headDistance=Math.hypot(Math.max(0,Math.abs(x)-3.3),
        Math.max(0,deck+86-y,y-deck-123),Math.max(0,Math.abs(Math.abs(z)-trussOffset)-2));
      // The fan projects well beyond the tower. Keep nearby stays in
      // front of the clipping plane while circling either anchorage.
      const fanDistance=Math.hypot(Math.max(0,Math.abs(x)-32),
        Math.max(0,deck+73-y,y-deck-120),Math.max(0,Math.abs(z)-13));
      near=Math.min(near,.25+headDistance*.49,.45+fanDistance*.42);
    }
    if(near!==camera.near){
      camera.near=near;
      camera.updateProjectionMatrix();
    }
    // Resizing the shadow frustum in flight shifts every sample at once.
    // Keep its texel grid fixed, fading ground shadows at high altitude.
    const width=mode==='drive'?78:mode==='walk'?52:mode==='boat'?115:mode==='fly'?195:310;
    sun.shadow.intensity=mode==='fly'?1-T.MathUtils.smoothstep(
      camera.position.y-meshHeight(camera.position.x,camera.position.z),155,395):1;
    if(width!==shadowWidth){
      Object.assign(sun.shadow.camera,{left:-width,right:width,top:width,bottom:-width});
      sun.shadow.camera.updateProjectionMatrix();
      shadowWidth=width;
    }
    if(mode!=='intro'){
      shadowCenter.copy(camera.position);
      if(mode==='fly') shadowCenter.y=Math.max(meshHeight(camera.position.x,camera.position.z),waterLevel(camera.position.z));
      if(mode==='boat') shadowCenter.y=waterLevel(camera.position.z);
      shadowRight.crossVectors(up,sunDirection).normalize();
      shadowUp.crossVectors(sunDirection,shadowRight).normalize();
      const texel=2*width/sun.shadow.mapSize.x;
      for(const axis of [shadowRight,shadowUp]){
        const position=shadowCenter.dot(axis);
        shadowCenter.addScaledVector(axis,Math.round(position/texel)*texel-position);
      }
    }else{
      shadowCenter.set(-75,deck,0);
    }
    // Keep the light transform paired with its cached depth map. Force a
    // refresh on jumps, lighting changes and when descending back into range.
    const moved=shadowCenter.distanceToSquared(sun.target.position);
    const updateShadow=!sun.shadow.map||sun.shadow.intensity>0&&(
      moved>16||skyTime-lastShadow>=(phone?.064:.032));
    if(updateShadow){
      sun.target.position.copy(shadowCenter);
      sun.position.copy(shadowCenter).addScaledVector(sunDirection,260);
      lastShadow=skyTime;
    }
    // Hysteresis prevents rapid detail switching while orbiting the bridge.
    const eye=camera.position;
    const deckDistance=Math.hypot(eye.x-clamp(eye.x,xStart,xEnd),eye.y-deck,eye.z);
    const detailLimit=clamp(renderer.domElement.height*.42,235,620);
    if(deckDistance>detailLimit) camera.layers.disable(3);
    else if(deckDistance<detailLimit*.86) camera.layers.enable(3);
    for(const {mesh,range} of smallHardware){
      mesh.visible=mesh.boundingSphere.distanceToPoint(camera.position)<range;
    }
    vehicleSounds.length=0;
    const encounter=mode==='walk'&&voices.checked&&!muted&&density!=='none'
      ?greetings.frame(now,viewer,eyeHeight,oldX,oldZ):null;
    river.material.uniforms.boatWakeCount.value=activity.update(elapsed,camera,vehicleSounds,mode==='drive'?drive.rear:null,encounter);
    audio.update(mode,boatSpeed,craft===boats.motorboat,vehicleSounds,camera,drivingSpeed/3.6);
    updateVegetation(camera.position);
    updateStones(camera.position);
    // Both cameras see the same pose. Only the sky moves between passes.
    scene.updateMatrixWorld();
    activity.refreshParts();
    // Three r170 increments its upload cache key between scene projection
    // and shadow rendering. The last shadow pass can therefore share a key
    // with the next projection and skip fresh instance matrices for hair,
    // eyes and limbs. Give the new pose its own key before any camera draws.
    if(T.REVISION==='170') renderer.info.render.frame++;
    renderReflection();
    sky.position.copy(camera.position);
    sky.updateMatrixWorld();
    if(mode==='drive') drive.renderMirrors(renderer,skyTime,phone);
    renderer.shadowMap.autoUpdate=updateShadow;
    renderer.render(scene,camera);
    renderer.shadowMap.autoUpdate=true;
    if((mode==='fly'||mode==='boat')&&!phone) filterFlight();
  }
  // The root never moves. Avoid forcing its static descendants to recompute
  // world transforms. Moving groups keep Three's normal update behaviour.
  scene.matrixAutoUpdate=false;
  scene.matrixWorldAutoUpdate=false;
  render(last);
  renderer.setAnimationLoop(render);
  $('#start').disabled=false;
  $('#start').textContent='Start walking';
  $('#start-flight').hidden=false;
  $('#start-boat').hidden=false;
  $('#start-drive').hidden=false;
}
