import * as T from 'three';
import {roundedPanel as roundedBox,vehicleShell} from './model-geometry.js';

const cube=new T.BoxGeometry();
const sphere=new T.SphereGeometry(1,10,7);
const tire=new T.CylinderGeometry(.5,.5,1,12);
tire.rotateZ(Math.PI/2);
const bicycleTire=new T.TorusGeometry(.325,.019,6,20);
bicycleTire.rotateY(Math.PI/2);
const bicycleRim=new T.TorusGeometry(.308,.008,5,20);
bicycleRim.rotateY(Math.PI/2);
const materials=new Map();
const roundForm=new T.SphereGeometry(1,16,12);
const torso=new T.LatheGeometry([
  [.29,-.50],[.43,-.43],[.45,-.19],[.47,.04],[.49,.22],[.46,.35],[.32,.46],[.16,.50],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),12);
const sleeve=new T.LatheGeometry([
  [0,-.50],[.26,-.48],[.38,-.34],[.45,-.10],[.50,.21],[.42,.40],[.24,.48],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),10);
const trouserShape=new T.LatheGeometry([
  [0,-.5],[.28,-.5],[.31,-.40],[.31,-.23],[.38,-.07],[.39,.05],[.46,.25],[.50,.42],[.33,.50],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),10);
const distantTorso=new T.LatheGeometry([
  [.34,-.5],[.44,-.38],[.49,.26],[.30,.50],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),7);
const distantSleeve=new T.CylinderGeometry(.46,.34,1,6);
const distantTrouser=new T.CylinderGeometry(.48,.31,1,7);
const frameTube=new T.CylinderGeometry(.5,.5,1,8);
const roadTire=new T.TorusGeometry(.40,.10,8,26).rotateY(Math.PI/2);

// A brimless, tapered crown with a raised front and a shared woven pattern.
const topiGeometry=new T.CylinderGeometry(.082,.108,.12,16);
const topiPositions=topiGeometry.attributes.position;
for(let i=0;i<topiPositions.count;i++){
  const y=topiPositions.getY(i),z=topiPositions.getZ(i);
  topiPositions.setY(i,y>0?y+z*.30:y);
  topiPositions.setZ(i,z*1.07);
}
topiGeometry.computeVertexNormals();
const topiWidth=128,topiHeight=64;
const topiPixels=new Uint8Array(topiWidth*topiHeight*4);
const dhakaColors=[[69,39,46],[209,108,58],[231,191,142],[78,108,85],[145,50,53]];
for(let y=0;y<topiHeight;y++){
  for(let x=0;x<topiWidth;x++){
    const band=Math.floor(y/16);
    const diamond=Math.abs((x+band%2*8)%16-8)+Math.abs(y%16-8);
    const color=dhakaColors[diamond<3?2:diamond<5?(band%2?3:4):diamond<8?1:0];
    const yarn=(x+y)%2===0?1:.92;
    const offset=(y*topiWidth+x)*4;
    topiPixels.set([color[0]*yarn,color[1]*yarn,color[2]*yarn,255],offset);
  }
}
const topiMap=new T.DataTexture(topiPixels,topiWidth,topiHeight);
topiMap.colorSpace=T.SRGBColorSpace;
topiMap.magFilter=T.LinearFilter;
topiMap.minFilter=T.LinearMipmapLinearFilter;
topiMap.generateMipmaps=true;
topiMap.needsUpdate=true;
const topiMaterial=new T.MeshStandardMaterial({map:topiMap,roughness:.94});

function piece(parent,color,x,y,z,w,h,d,geometry=cube){
  let material=materials.get(color);
  if(!material){
    material=new T.MeshStandardMaterial({color,roughness:.76});
    materials.set(color,material);
  }
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

function skirtProfile(rows){
  const geometry=new T.LatheGeometry(rows.map(([radius,y])=>new T.Vector2(radius,y)),32);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const pleat=1+Math.cos(Math.atan2(x,z)*12)*.041*(1-y);
    positions.setXYZ(i,x*pleat,y,z*pleat*.84);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const skirt=skirtProfile([[.252,.105],[.257,.15],[.247,.31],[.216,.58],[.17,.80],[.144,.96]]);
const skirtHem=skirtProfile([[.255,.112],[.260,.151],[.258,.179]]);
const waistSash=skirtProfile([[.160,.887],[.154,.936],[.150,.966]]);

const suruwalLeg=new T.CylinderGeometry(.5,.31,1,10);
const dauraColors=[
  [0xd8c9b6,0xb7b0a0,0x958376],
  [0xb3bdc1,0xddd8c6,0x788e96],
  [0xc3b3a0,0xada79d,0x83776b]
];

function sariDrape(from,to){
  const rows=[
    [.114,.923,.115,.094],[.032,1.079,.130,.119],[-.069,1.236,.132,.132],
    [-.126,1.386,.085,.129],[-.125,1.417,-.039,.132],[-.127,1.355,-.119,.133],
    [-.143,1.140,-.134,.125],[-.162,.855,-.124,.145]
  ];
  const positions=[];
  for(const [x,y,z,width] of rows) positions.push(x+width*from,y,z,x+width*to,y,z);
  const faces=[];
  for(let i=0;i<rows.length*2-2;i+=2) faces.push(i,i+1,i+2,i+1,i+3,i+2);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}
const sariCloth=sariDrape(-.39,.39);
const sariEdging=[sariDrape(-.5,-.39),sariDrape(.39,.5)];
const clothMaterials=new Map();

function addSariCloth(person,geometry,color){
  if(!clothMaterials.has(color)){
    clothMaterials.set(color,new T.MeshStandardMaterial({color,roughness:.9,side:T.DoubleSide}));
  }
  const cloth=new T.Mesh(geometry,clothMaterials.get(color));
  cloth.castShadow=true;
  person.add(cloth);
}

const bagHandle=new T.TorusGeometry(1,.12,6,12);
const bagFilm=[0xe7dfce,0x91ad8b,0xd39784].map(color=>new T.MeshStandardMaterial({
  color,roughness:.52,opacity:.88,transparent:true,depthWrite:false
}));
function shoppingBag(index,arm,side){
  const bag=new T.Group();
  bag.name='Plastic shopping bag';
  bag.position.set(side*.043,-.333,.018);
  const film=bagFilm[index%bagFilm.length];
  const body=new T.Mesh(roundedBox,film);
  body.position.y=-.161;
  body.scale.set(.19,.222,.132);
  bag.add(body);
  for(const z of [-.035,.037]){
    const handle=new T.Mesh(bagHandle,film);
    handle.position.set(0,-.034,z);
    handle.scale.set(.048,.052,.011);
    bag.add(handle);
  }
  arm.add(bag);
  return bag;
}

function makePerson(index,{woman=false,helmet=false,detailed=false,topi=false,outfit=null,carryBag=false}={}){
  const person=new T.Group();
  const tops=[0x9b4b3b,0x536b85,0xcbb279,0x5b745e,0x9c6780,0xb3b5a9];
  const trousers=[0x414a51,0x48423c,0x344749,0x555059];
  const scarves=[0xd0a665,0xb5bb93,0xaa6363,0x8fbbb6];
  const skinTones=[0xb17d58,0x875639,0xc08861,0x9c6243];
  const sari=outfit==='sari';
  const daura=outfit==='daura suruwal';
  const palettes=sari
    ? [[0xa0393e,0xb64e57,0xddad63],[0x246c70,0x298887,0xe6b27f],[0x603b76,0x8a5191,0xe2aa75]]
    : [[0x9d3b45,0x363c68,0xbd8555],[0x356454,0x81383f,0xc99463],[0x935a47,0x534c76,0xd1a66c]];
  const [blouse,wrap,border]=(daura?dauraColors:palettes)[Math.floor(index/3)%palettes.length];
  const shirt=outfit?blouse:tops[(index+Math.floor(index/6))%tops.length];
  const pants=trousers[Math.floor(index/3)%trousers.length];
  const skin=skinTones[(index+Math.floor(index/4))%skinTones.length];
  const style=Math.floor(index/2)%3;
  const tunic=woman&&!outfit&&style!==2;
  const hair=0x2e261f;
  const shoulder=woman?.187:.204;
  const clothing=detailed?roundedBox:cube;
  const face=detailed?roundForm:sphere;
  person.name=detailed?'Detailed person':'Simple person';
  person.userData.outfit=outfit;
  piece(person,shirt,0,tunic?1.105:1.17,0,woman?.31:.34,tunic?.61:.48,.23,detailed?torso:distantTorso);
  if(daura){
    piece(person,shirt,0,.84,0,.34,.34,.24,clothing);
    piece(person,shirt,0,1.398,0,.103,.055,.100,clothing);
    piece(person,border,.095,1.14,.117,.016,.47,.025,roundedBox).rotation.z=.32;
    for(const [x,y] of [[.137,1.21],[.168,1.001]]){
      piece(person,border,x,y,.122,.064,.014,.021,roundedBox);
    }
    piece(person,border,0,.685,0,.338,.030,.242,clothing);
  }else if(outfit){
    piece(person,wrap,0,0,0,1,1,1,skirt);
    piece(person,border,0,0,0,1,1,1,skirtHem);
    if(sari){
      addSariCloth(person,sariCloth,wrap);
      for(const edge of sariEdging) addSariCloth(person,edge,border);
    }else{
      piece(person,border,0,0,0,1,1,1,waistSash);
      piece(person,0x593537,.013,1.197,.108,.026,.35,.025,roundedBox).rotation.z=-.48;
      piece(person,0x593537,.081,1.132,.121,.078,.024,.022,roundedBox);
    }
  }else piece(person,tunic?shirt:pants,0,.89,0,.30,.19,.22,clothing);
  if(tunic&&style===0){
    const scarf=scarves[Math.floor(index/5)%scarves.length];
    piece(person,scarf,-.105,1.165,.115,.092,.46,.028,clothing).rotation.z=-.12;
    piece(person,scarf,-.099,1.365,0,.093,.062,.241,clothing);
  }
  piece(person,skin,0,1.52,.02,.103,.133,.103,face);
  piece(person,helmet?0x333c43:hair,0,1.59,-.006,.108,.086,.108,face);
  if(topi&&!woman&&!helmet){
    const hat=new T.Mesh(topiGeometry,topiMaterial);
    hat.name='Dhaka topi';
    hat.position.set(0,1.684,.013);
    hat.castShadow=true;
    person.add(hat);
  }
  if(woman&&!helmet){
    piece(person,hair,0,1.51,-.045,.098,.112,.078,sphere);
    if(style===0){
      piece(person,hair,0,1.545,-.124,.064,.064,.061,sphere);
    }else if(style===1){
      piece(person,hair,.022,1.365,-.109,.035,.161,.032,sphere).rotation.z=.16;
    }
  }
  if(detailed){
    piece(person,skin,0,1.40,.006,.046,.086,.047,roundForm);
    piece(person,skin,0,1.514,.114,.021,.032,.027,roundForm);
    for(const side of [-1,1]){
      piece(person,skin,side*.097,1.514,.017,.023,.039,.025,roundForm);
      if(!helmet) piece(person,0x332923,side*.038,1.549,.111,.015,.008,.006,roundForm);
    }
    if(!helmet){
      piece(person,0x733e33,0,1.489,.114,.026,.008,.006,roundForm);
      piece(person,skin,0,1.467,.097,.057,.036,.039,roundForm);
    }
    if(helmet){
      piece(person,0x232f35,0,1.561,.087,.091,.025,.044,roundForm);
    }else if(!daura){
      const collar=piece(person,tunic?0xc1a780:0x454442,0,1.376,.099,.131,.048,.019,roundedBox);
      collar.rotation.x=-.2;
      if(!tunic&&!outfit) piece(person,shirt,0,1.21,.117,.016,.25,.008,roundedBox);
    }
  }
  const limbs=[];
  for(const side of [-1,1]){
    const arm=new T.Group();
    arm.position.set(side*shoulder,1.35,0);
    person.add(arm);
    if(outfit&&!daura){
      piece(arm,shirt,0,-.074,0,.10,.18,.102,detailed?sleeve:clothing);
      piece(arm,skin,0,-.226,.004,.036,.124,.037,face);
    }else if(detailed){
      piece(arm,shirt,0,-.116,0,.11,.249,.103,sleeve);
      piece(arm,skin,0,-.265,.006,.039,.094,.039,roundForm);
    }else piece(arm,shirt,0,-.15,0,.095,.32,.095,distantSleeve);
    piece(arm,skin,0,-.32,.007,.042,.05,.043,face);
    const leg=new T.Group();
    leg.position.set(side*.087,.84,0);
    person.add(leg);
    if(daura) piece(leg,wrap,0,-.37,0,.151,.74,.165,suruwalLeg);
    else if(outfit) piece(leg,skin,0,-.681,0,.086,.20,.098,clothing);
    else piece(leg,pants,0,-.37,0,.139,.74,.15,detailed?trouserShape:distantTrouser);
    piece(leg,0x302d2a,0,-.78,.052,.142,.11,.24,detailed?roundForm:clothing);
    const bag=carryBag&&side===(index%2?1:-1)?shoppingBag(index,arm,side):null;
    limbs.push({arm,leg,side,bag});
  }
  return {model:person,limbs};
}

const cattleCoats=[
  [0x987758,0x614736,0xc5ae8e],
  [0xbdb0a0,0x584735,0xd1c1a7],
  [0x826049,0x52382e,0xb59679],
  [0xaaa59b,0x625b56,0xd0c2ad]
];
const cowTorso=cattleCoats.map(([coat,dark,buff],index)=>{
  const geometry=new T.SphereGeometry(1,24,16);
  const skin=geometry.attributes.position;
  const colors=[];
  const base=new T.Color(coat),shade=new T.Color(dark),light=new T.Color(buff),color=new T.Color();
  for(let i=0;i<skin.count;i++){
    const x=skin.getX(i),y=skin.getY(i),z=skin.getZ(i);
    const shoulder=Math.exp(-((z-.53)**2)*8);
    skin.setXYZ(i,x*.348*(.92+.13*shoulder),y*.328+Math.max(y,0)*.168*shoulder,z*.79);
    const mottling=Math.sin(x*6.8+z*3.4+index*2.0)*Math.sin(z*7.3-y*5.2);
    const patch=T.MathUtils.smoothstep(mottling,.28,.69)*(index===1?.82:.31);
    color.copy(base).lerp(shade,patch).lerp(light,T.MathUtils.smoothstep(-y,.14,.94)*.65);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
});
const hideMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.93});
const taperedLeg=new T.CylinderGeometry(.5,.29,1,9);
const horn=new T.ConeGeometry(.5,1,10);

function makeCow(index){
  const model=new T.Group();
  model.name='Grazing cow';
  const colorIndex=index%cattleCoats.length;
  const [coat,dark,buff]=cattleCoats[colorIndex];
  const torso=new T.Mesh(cowTorso[colorIndex],hideMaterial);
  torso.position.set(0,1.01,-.05);
  torso.castShadow=torso.receiveShadow=true;
  model.add(torso);

  const tail=new T.Group();
  tail.position.set(0,1.15,-.755);
  model.add(tail);
  piece(tail,dark,0,-.17,-.06,.038,.38,.039,taperedLeg).rotation.x=.29;
  piece(tail,dark,0,-.36,-.07,.053,.115,.052,roundForm);

  const legs=[];
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      const rear=end<0;
      const leg=new T.Group();
      leg.position.set(side*.215,.88,rear?-.56:.46);
      model.add(leg);
      piece(leg,coat,0,-.025,0,rear?.153:.115,rear?.239:.215,.15,roundForm);
      piece(leg,coat,0,-.24,0,.133,.42,.138,taperedLeg);
      const knee=new T.Group();
      knee.position.set(0,-.405,rear?-.025:.01);
      leg.add(knee);
      piece(knee,buff,0,-.177,.007,.096,.372,.091,taperedLeg);
      piece(knee,0x42372f,0,-.404,.035,.108,.115,.143,roundedBox);
      legs.push({leg,knee,stride:side*end});
    }
  }

  const head=new T.Group();
  head.position.set(0,1.22,.485);
  model.add(head);
  piece(head,coat,0,-.015,.13,.230,.259,.340,roundForm).rotation.x=.20;
  piece(head,buff,0,-.155,.205,.160,.168,.238,roundForm);
  piece(head,coat,0,-.072,.371,.187,.195,.248,roundForm);
  piece(head,0x695a4c,0,-.134,.545,.168,.103,.124,roundForm);
  for(const side of [-1,1]){
    piece(head,0x352f2b,side*.075,-.116,.639,.029,.016,.016,roundForm);
    piece(head,coat,side*.207,.032,.264,.145,.057,.103,roundForm).rotation.z=side*.32;
    piece(head,buff,side*.229,.040,.297,.087,.025,.063,roundForm).rotation.z=side*.32;
    if(index%4!==2){
      piece(head,0xd1bd99,side*.136,.174,.235,.057,.17,.059,horn).rotation.z=-side*.38;
    }
    piece(head,0x2e2721,side*.144,-.002,.476,.027,.022,.023,roundForm);
  }
  return {model,head,tail,legs};
}

function makeRowingStroke(rider,seat){
  // The rider faces the bow, so their local sideways axis is reversed.
  const outside=-seat.side;
  const up=new T.Vector3(0,1,0);
  const direction=new T.Vector3();
  const axis=new T.Vector3();
  const bladeTip=new T.Vector3();
  const bladeRoot=new T.Vector3();
  const shaftFoot=new T.Vector3();
  const gripGuide=new T.Vector3();
  const outerGrip=new T.Vector3();
  const innerGrip=new T.Vector3();
  const elbow=new T.Vector3();
  const elbowPlane=new T.Vector3();
  const shaft=piece(rider.model,0x87725b,0,0,0,.033,1,.033,suruwalLeg);
  shaft.name='Paddle shaft';
  const blade=piece(rider.model,0xbd7932,0,0,0,.143,1,.029,roundedBox);
  blade.name='Paddle blade';
  const handle=piece(rider.model,0x44362a,0,0,0,.105,.035,.036,roundedBox);
  const arms=rider.limbs.map(({arm,side})=>{
    const [sleeve,skin]=arm.children;
    const upper=new T.Mesh(roundedBox,sleeve.material);
    const forearm=new T.Mesh(roundedBox,sleeve.material);
    const hand=new T.Mesh(sphere,skin.material);
    upper.scale.set(.105,1,.103);
    forearm.scale.set(.086,1,.087);
    hand.scale.set(.045,.048,.043);
    hand.name='Paddle grip hand';
    upper.castShadow=forearm.castShadow=true;
    rider.model.remove(arm);
    rider.model.add(upper,forearm,hand);
    return {side,shoulder:arm.position.clone(),upper,forearm,hand};
  });

  function segment(mesh,from,to){
    direction.subVectors(to,from);
    const length=direction.length();
    mesh.position.copy(from).lerp(to,.5);
    mesh.scale.y=length;
    mesh.quaternion.setFromUnitVectors(up,direction.divideScalar(length));
  }

  return phase=>{
    const pulling=phase<.58;
    const progress=pulling?phase/.58:(phase-.58)/.42;
    const sweep=Math.cos(progress*Math.PI)*(pulling?1:-1);
    const dip=pulling?Math.sin(progress*Math.PI):0;
    const waterHeight=.84-seat.y;
    bladeTip.set(outside*.84,waterHeight+.13-.31*dip,.08+sweep*.54);
    gripGuide.set(outside*.35,1.14+.065*(1-dip),.11+sweep*.16);
    axis.subVectors(gripGuide,bladeTip).normalize();
    outerGrip.copy(bladeTip).addScaledVector(axis,.79);
    innerGrip.copy(bladeTip).addScaledVector(axis,1.23);
    bladeRoot.copy(bladeTip).addScaledVector(axis,.282);
    shaftFoot.copy(bladeTip).addScaledVector(axis,.212);
    segment(shaft,shaftFoot,innerGrip);
    segment(blade,bladeTip,bladeRoot);
    blade.rotateY(outside*(.12+.86*(1-dip)));
    handle.position.copy(innerGrip);
    handle.quaternion.copy(shaft.quaternion);
    for(const {side,shoulder,upper,forearm,hand} of arms){
      const grip=side===outside?outerGrip:innerGrip;
      // Bend each elbow out and a little back while the hand stays on its grip.
      direction.subVectors(grip,shoulder).normalize();
      elbowPlane.set(side,-.53,-.65).addScaledVector(direction,-direction.dot(elbowPlane)).normalize();
      const reach=shoulder.distanceTo(grip);
      const bend=Math.sqrt(Math.max(.002,.25**2-(reach*.5)**2));
      elbow.copy(shoulder).lerp(grip,.5).addScaledVector(elbowPlane,bend);
      segment(upper,shoulder,elbow);
      segment(forearm,elbow,grip);
      hand.position.copy(grip);
      hand.quaternion.copy(shaft.quaternion);
    }
  };
}

function makeBoatRider(index,raft,seat){
  const rider=makePerson(index,{woman:index%2===0});
  rider.model.position.set(seat.x,seat.y-.84,seat.z);
  rider.model.rotation.y=Math.PI;
  const vest=index%2===0?0xe2a23d:0xd36337;
  for(const side of [-1,1]){
    piece(rider.model,vest,side*.077,1.19,.112,.14,.33,.075,roundedBox);
    piece(rider.model,0x383e38,side*.077,1.13,.154,.14,.033,.016);
  }
  piece(rider.model,vest,0,1.19,-.118,.286,.31,.066,roundedBox);
  for(const {arm,leg} of rider.limbs){
    leg.rotation.x=-1.12;
    leg.scale.y=.70;
    arm.rotation.x=raft?-1.12:-.67;
  }
  return {model:rider.model,row:raft?makeRowingStroke(rider,seat):null};
}

function makeBicycle(color,index,detailed=false){
  const model=new T.Group();
  model.name=detailed?'Detailed bicycle':'Bicycle';
  const wheels=[];
  for(const z of [-.53,.53]){
    const wheel=new T.Group();
    wheel.position.set(0,.344,z);
    for(const [geometry,tint] of [[bicycleTire,0x302e2b],[bicycleRim,0xbebbb2]]){
      piece(wheel,tint,0,0,0,1,1,1,geometry);
    }
    for(let angle=0;angle<Math.PI;angle+=Math.PI/3){
      piece(wheel,0xa7a69d,0,0,0,.009,.60,.008).rotation.x=angle;
    }
    if(detailed) piece(wheel,0x999d97,0,0,0,.105,.058,.058,tire);
    model.add(wheel);
    wheels.push(wheel);
  }
  function tube(ay,az,by,bz,tint=color){
    const dy=by-ay,dz=bz-az;
    piece(model,tint,0,(ay+by)/2,(az+bz)/2,.038,Math.hypot(dy,dz),.038,detailed?frameTube:cube)
      .rotation.x=Math.atan2(dz,dy);
  }
  tube(.34,-.53,.44,-.10);
  tube(.34,-.53,.86,-.22);
  tube(.44,-.10,.86,-.22);
  tube(.44,-.10,.80,.40);
  tube(.86,-.22,.80,.40);
  tube(.344,.53,.97,.36,0x858886);
  piece(model,0x2e2c29,0,.87,-.22,.15,.052,.26,detailed?roundedBox:cube);
  piece(model,0x383a39,0,.99,.38,.46,.025,.029);
  if(detailed){
    piece(model,0xb2b2a6,0,.44,-.10,.24,.034,.028);
    piece(model,0x7c2f2a,0,.79,-.42,.078,.057,.046,roundedBox);
  }
  const rider=makePerson(index,{woman:index%2===0,helmet:true,detailed});
  rider.model.scale.setScalar(.72);
  rider.model.position.set(0,.23,-.20);
  for(const {arm} of rider.limbs) arm.rotation.x=-1.20;
  model.add(rider.model);
  return {model,wheels,limbs:rider.limbs};
}

const shells={
  car:vehicleShell([[-1.85,.69,.42,.70],[-1.67,.81,.34,.88],[-1.04,.84,.33,.99],
    [.54,.84,.32,.96],[1.37,.81,.37,.84],[1.85,.68,.44,.68]]),
  carRoof:vehicleShell([[-1.06,.68,.87,.91],[-.57,.68,.91,1.40],[-.35,.66,.91,1.46],
    [.46,.65,.91,1.43],[.83,.69,.87,1.03],[.97,.70,.87,.90]],true),
  bus:vehicleShell([[-3.67,1.02,.56,2.37],[-3.39,1.13,.49,2.92],
    [3.22,1.13,.49,2.92],[3.65,1.02,.62,2.72]]),
  truckCab:vehicleShell([[.83,1.02,1.10,2.12],[1.02,1.05,1.04,2.66],
    [2.36,1.05,1.01,2.66],[2.68,.98,1.02,2.48]]),
};
const windowMaterial=new T.MeshStandardMaterial({color:0x344852,roughness:.28,metalness:.22,side:T.DoubleSide});
const shellPaint=new Map();
function addCarShell(vehicle,geometry,color,glazed=false){
  if(!shellPaint.has(color)) shellPaint.set(color,new T.MeshStandardMaterial({color,roughness:.42,metalness:.22}));
  const material=shellPaint.get(color);
  const shell=new T.Mesh(geometry,glazed?[material,windowMaterial]:material);
  shell.castShadow=shell.receiveShadow=true;
  vehicle.add(shell);
}

function makeVehicle(type,color,detailed=false){
  const vehicle=new T.Group();
  vehicle.name=detailed?'Detailed '+type:type;
  const body=detailed?roundedBox:cube;
  const glass=0x45565f, rubber=0x33332e, trim=0xbfc0ad;
  if(type==='motorcycle'){
    for(const z of [-.64,.65]) piece(vehicle,rubber,0,.29,z,.12,.58,.58,tire);
    piece(vehicle,color,0,.53,.09,.30,.33,.84,detailed?roundForm:body);
    piece(vehicle,rubber,0,.77,-.19,.21,.12,.57,detailed?roundForm:body);
    piece(vehicle,trim,0,.76,.55,.05,.68,.055).rotation.x=.24;
    piece(vehicle,rubber,0,1.02,.51,.53,.048,.058);
    piece(vehicle,0xe3d8a8,0,.83,.64,.16,.14,.075);
    if(detailed){
      for(const z of [-.64,.65]){
        piece(vehicle,trim,0,.29,z,.155,.37,.37,tire);
        piece(vehicle,rubber,0,.29,z,.176,.08,.08,tire);
      }
      piece(vehicle,0x626763,0,.38,-.02,.25,.22,.27,roundedBox);
      piece(vehicle,trim,.145,.31,-.32,.085,.08,.61,roundedBox);
      piece(vehicle,0xa54336,0,.70,-.57,.13,.08,.07,roundedBox);
      for(const side of [-1,1]){
        piece(vehicle,rubber,side*.24,1.12,.53,.07,.11,.042,roundedBox);
      }
    }
    const rider=makePerson(1,{helmet:true,detailed});
    rider.model.scale.setScalar(.72);
    rider.model.position.set(0,.17,-.15);
    for(const {arm,leg} of rider.limbs){
      arm.rotation.x=-1.18;
      leg.rotation.x=-.73;
    }
    vehicle.add(rider.model);
    return vehicle;
  }

  const bus=type==='bus', truck=type==='truck';
  const width=bus?2.26:truck?2.17:1.66;
  const length=bus?7.35:truck?6.1:3.7;
  const radius=bus||truck?.43:.30;
  const deck=radius*1.36;
  const wheels=[];
  for(const side of [-1,1]){
    for(const z of [-length*.30,length*.32]){
      const wheel=new T.Group();
      wheel.position.set(side*width*.48,radius,z);
      piece(wheel,rubber,0,0,0,detailed?.86:.24,radius*2,radius*2,detailed?roadTire:tire);
      piece(wheel,trim,side*width*.065,0,0,.05,radius*.87,radius*.87,tire);
      if(detailed){
        piece(wheel,0x575c58,side*width*.08,0,0,.053,radius*.40,radius*.40,tire);
        for(let i=0;i<5;i++){
          const angle=i*Math.PI*.4;
          const spoke=piece(wheel,trim,side*width*.092,Math.cos(angle)*radius*.20,
            Math.sin(angle)*radius*.20,.018,radius*.28,.027);
          spoke.rotation.x=angle;
        }
      }
      vehicle.add(wheel);
      wheels.push(wheel);
    }
  }
  vehicle.userData.wheels=wheels;
  vehicle.userData.wheelRadius=radius;
  if(detailed&&!truck) addCarShell(vehicle,bus?shells.bus:shells.car,color);
  else piece(vehicle,color,0,deck+.32,0,width,.67,length,body);
  const upperHeight=bus?1.83:truck?1.55:.58;
  const cabLength=bus?length-.14:truck?1.75:2.01;
  const cabZ=truck?length*.30:bus?0:-.08;
  const top=deck+.65+upperHeight;
  if(detailed&&!bus) addCarShell(vehicle,truck?shells.truckCab:shells.carRoof,color,!truck);
  else if(!detailed) piece(vehicle,color,0,deck+.65+upperHeight/2,cabZ,width*.92,upperHeight,cabLength,body);
  const screenY=top-(bus?.57:truck?.51:.34);
  const screenHeight=bus?.91:truck?.69:.42;
  if(!detailed||bus||truck){
    const end= detailed?(bus?3.65:2.68):cabZ+cabLength/2;
    piece(vehicle,glass,0,screenY,end+.02,width*.77,screenHeight,.035,body);
    if(!detailed||bus) piece(vehicle,glass,0,screenY,cabZ-cabLength/2-.013,width*.77,screenHeight,.027,body);
  }
  const panes=bus?6:truck?1:2;
  for(const side of [-1,1]){
    for(let i=0;i<panes&&(!detailed||bus||truck);i++){
      const z=cabZ+cabLength*((i+.5)/panes-.5);
      piece(vehicle,glass,side*(detailed?(bus?1.135:1.055):width*.46+.013),screenY,z,.027,screenHeight,cabLength/panes-.11,body);
    }
    piece(vehicle,0xe5dfb8,side*width*.34,deck+.32,length/2+.014,.24,.16,.04);
    piece(vehicle,0xa0392f,side*width*.36,deck+.28,-length/2-.014,.22,.14,.04);
    if(bus) piece(vehicle,0xe1ca8b,side*(width/2+.012),deck+.47,0,.023,.11,length-.11);
  }
  if(detailed){
    const bumper=0x626963;
    piece(vehicle,bumper,0,deck+.13,length/2-.015,width*.89,.17,.12,roundedBox);
    piece(vehicle,bumper,0,deck+.13,-length/2+.015,width*.89,.17,.12,roundedBox);
    piece(vehicle,0x2e3735,0,deck+.34,length/2-.01,width*.43,.19,.074,roundedBox);
    piece(vehicle,0xb2b6ae,0,deck+.35,length/2+.032,width*.38,.026,.016);
    piece(vehicle,0xe4d7ad,0,deck+.16,-length/2-.05,.26,.097,.013,roundedBox);
    for(const side of [-1,1]){
      const mirrorZ=cabZ+cabLength*.37;
      piece(vehicle,bumper,side*width*.49,screenY-.15,mirrorZ,.20,.038,.058,roundedBox);
      piece(vehicle,0x77878a,side*(width*.54+.04),screenY-.095,mirrorZ,.096,.129,.074,roundedBox);
      piece(vehicle,trim,side*(width*.46+.02),screenY-screenHeight*.64,
        cabZ+cabLength*.16,.022,.042,.162,roundedBox);
    }
  }
  if(truck){
    piece(vehicle,0x777d67,0,deck+.83,-1.01,width*.92,.36,3.72);
    for(const side of [-1,1]) piece(vehicle,0x666d58,side*width*.44,deck+1.1,-1.01,.075,.55,3.72);
  }
  return vehicle;
}

function selectModel(actor,detailed,group,build){
  if(!actor.variant||actor.detailed!==detailed){
    if(actor.variant) group.remove(actor.variant.model);
    const slot=detailed?'close':'simple';
    actor[slot]??=build(detailed);
    actor.variant=actor[slot];
    actor.detailed=detailed;
  }
  if(actor.variant.model.parent!==group) group.add(actor.variant.model);
  return actor.variant;
}

export function createBazarActivity({scene,roadPose,trafficRoute,bridgeLength,boatTrips,boatWakes=[],boatWakeStrengths=[],meadowCows,heightAt,stalls,townContains}){
  const group=new T.Group();
  group.name='Chisapani Bazar activity';
  scene.add(group);
  // Motorcycles use the wider streets. Bicycles can also use the narrower tracks.
  const streetRoutes=[
    {street:0,start:18,end:460,motorcycle:true,offset:.09},
    {street:0,start:18,end:460,motorcycle:true,offset:.62},
    {street:7,start:18,end:327,motorcycle:true},
    {street:0,start:24,end:391},
    {street:1,start:16,end:318},
    {street:5,start:12,end:240},
    {street:7,start:20,end:323},
    {street:8,start:12,end:251},
    {street:10,start:12,end:129}
  ];
  // Stations follow the mapped highway, residential lanes, and hillside tracks.
  const footRoutes=[
    {street:-1,start:46,end:420,lateral:4.15,count:14},
    {street:0,start:13,end:635,lateral:1.55,count:18},
    {street:1,start:18,end:344,lateral:.85,count:11},
    {street:2,start:8,end:96,lateral:.80,count:4},
    {street:3,start:10,end:105,lateral:.82,count:5},
    {street:4,start:12,end:103,lateral:.83,count:5},
    {street:5,start:10,end:248,lateral:.81,count:7},
    {street:6,start:9,end:104,lateral:.82,count:5},
    {street:7,start:19,end:330,lateral:1.42,count:12},
    {street:8,start:12,end:263,lateral:.86,count:9},
    {street:9,start:9,end:181,lateral:.56,count:6},
    {street:10,start:10,end:131,lateral:.83,count:5}
  ];
  // Spread pairs along the whole deck so the ends and viewing stops stay populated.
  const bridgeSections=Math.ceil(bridgeLength/72);
  const sectionLength=bridgeLength/bridgeSections;
  for(let section=0;section<bridgeSections;section++){
    footRoutes.push({street:null,start:6+section*sectionLength,
      end:Math.min(bridgeLength-6,(section+1)*sectionLength-2),lateral:4.15,count:4,
      section});
  }
  let vehicles=[],streetTraffic=[],walkers=[],vendors=[],boats=[];
  let sessionSeed=Math.floor(Math.random()*2**32),sessionStart=0;
  const livestock=meadowCows.map(({path,...pose},index)=>({pose,path,index,cow:null}));
  const cowPoint=new T.Vector2();
  const cowTangent=new T.Vector2();
  const grazingPose={x:0,y:0,z:0,yaw:0};
  const boatActors=boatTrips.map((trip,index)=>({...trip,index,model:null,riders:[]}));
  const extraBoats=new Map();
  const boatPoint=new T.Vector2();
  const boatTangent=new T.Vector2();
  const boatPose={x:0,y:0,z:0};
  const wakeCandidates=[];
  const vehicleColors=[0x38756a,0x9b3730,0xb8b8ad,0x7e884e,0x4a6c8a,0xc0a373,0x806051];
  const frustum=new T.Frustum();
  const viewProjection=new T.Matrix4();
  // Include a buffer beyond the viewport so actors can enter without spawning at its edge.
  const activationArea=new T.Sphere(new T.Vector3(),24);
  let nextWalkSample=-Infinity;

  function populate(density){
    group.clear();
    group.visible=density!=='none';
    vehicles=[];streetTraffic=[];walkers=[];vendors=[];boats=[];
    nextWalkSample=-Infinity;
    if(!group.visible) return;

    const crowded=density==='crowded';
    let seed=sessionSeed^0x6248c4a3;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    const integer=(min,max)=>min+Math.floor(random()*(max-min+1));
    const pick=items=>items[integer(0,items.length-1)];
    function shuffled(items){
      const result=[...items];
      for(let i=result.length-1;i>0;i--){
        const j=integer(0,i);
        [result[i],result[j]]=[result[j],result[i]];
      }
      return result;
    }
    function person(){
      const index=integer(0,239);
      const woman=random()<.49;
      const topi=!woman&&random()<.17;
      let outfit=null;
      if(woman&&random()<.22) outfit=random()<.55?'sari':'guniyu choli';
      if(!woman&&(topi?random()<.65:random()<.08)) outfit='daura suruwal';
      return {index,woman,topi,outfit};
    }

    for(const direction of [1,-1]){
      const count=integer(3,5);
      const start=random();
      for(let i=0;i<count;i++){
        const type=pick(['car','car','motorcycle','bus','truck']);
        vehicles.push({type,color:pick(vehicleColors),direction,offset:(start+(i+random()*.24)/count)%1});
      }
    }
    const motorcycles=shuffled(streetRoutes.filter(route=>route.motorcycle)).slice(0,integer(2,3));
    const bicycles=shuffled(streetRoutes.filter(route=>!route.motorcycle)).slice(0,integer(4,6));
    streetTraffic=[...motorcycles,...bicycles].map(route=>({...route,index:integer(0,119),
      color:pick(vehicleColors),offset:((route.offset??random())+(random()-.5)*.17+1)%1}));

    for(const route of footRoutes){
      const onBridge=route.street===null;
      const count=onBridge?integer(3,5):
        integer(Math.ceil(route.count*.72),Math.ceil(route.count*1.18));
      const firstSide=pick([-1,1]);
      for(let n=0;n<count;n++){
        const cycle=(n+.12+random()*.68)/count;
        walkers.push({route,...person(),carryBag:random()<.14,side:n%2?-firstSide:firstSide,
          offset:cycle*(route.end-route.start)*2,pace:.85+random()*.42,pose:null,direction:1});
      }
    }
    const orderedStalls=shuffled(stalls);
    const vendorCount=integer(9,14);
    vendors=orderedStalls.slice(0,vendorCount).map(pose=>({pose,...person()}));
    const south=shuffled(boatActors.filter(boat=>boat.path.aY>70));
    const rest=shuffled(boatActors.filter(boat=>boat.path.aY<=70));
    const selected=[...south.slice(0,1),...rest.slice(0,1)];
    const limit=integer(4,6);
    boats=[...selected,...shuffled([...south.slice(1),...rest.slice(1)])].slice(0,limit)
      .map(boat=>Object.assign(boat,{offsetPhase:(boat.phase+(random()-.5)*.12+1)%1}));

    if(!crowded) return;

    // Fill the gaps between the original departures before adding more actors.
    for(const direction of [1,-1]){
      const lane=vehicles.filter(vehicle=>vehicle.direction===direction).sort((a,b)=>a.offset-b.offset);
      lane.forEach((vehicle,index)=>{
        const next=index===lane.length-1?lane[0].offset+1:lane[index+1].offset;
        for(const fraction of [1/3,2/3]){
          vehicles.push({type:pick(['car','car','motorcycle','bus','truck']),color:pick(vehicleColors),
            direction,offset:(T.MathUtils.lerp(vehicle.offset,next,fraction))%1});
        }
      });
    }
    const streetLoops=new Map();
    for(const route of streetTraffic){
      const key=[route.street,route.start,route.end,Boolean(route.motorcycle)].join(',');
      if(!streetLoops.has(key)) streetLoops.set(key,[]);
      streetLoops.get(key).push(route);
    }
    streetTraffic=[...streetLoops.values()].flatMap(routes=>Array.from({length:routes.length*3},(_,index)=>({
      ...routes[0],index:integer(0,119),color:pick(vehicleColors),offset:(routes[0].offset+index/(routes.length*3))%1
    })));
    const footLoops=new Map();
    for(const walker of walkers){
      if(!footLoops.has(walker.route)) footLoops.set(walker.route,[]);
      footLoops.get(walker.route).push(walker);
    }
    walkers=[...footLoops.values()].flatMap(group=>{
      const {route,side}=group[0];
      const loop=(route.end-route.start)*2;
      const count=group.length*3;
      return Array.from({length:count},(_,index)=>({
        route,...person(),carryBag:random()<.14,side:index%2?-side:side,
        offset:loop*(index+.14+random()*.62)/count,pace:.85+random()*.42,pose:null,direction:1
      }));
    });
    for(const pose of orderedStalls.slice(vendorCount,vendorCount*3)) vendors.push({pose,...person()});
    const boatLoops=new Map();
    for(const boat of boats){
      if(!boatLoops.has(boat.path)) boatLoops.set(boat.path,[]);
      boatLoops.get(boat.path).push(boat);
    }
    boats=[...boatLoops.values()].flatMap(route=>{
      const {path,offsetPhase}=route[0];
      if(!extraBoats.has(path)) extraBoats.set(path,[]);
      const extras=extraBoats.get(path);
      const count=route.length*3;
      return Array.from({length:count},(_,index)=>{
        const extraIndex=index-route.length;
        const boat=extraIndex<0?route[index]:
          (extras[extraIndex]??={...route[0],index:boatActors.length+route[0].index*6+extraIndex,model:null,riders:[]});
        boat.offsetPhase=(offsetPhase+index/count)%1;
        return boat;
      });
    });
  }

  function inView(pose,camera,range=360){
    if(!pose) return false;
    activationArea.center.set(pose.x,pose.y+.85,pose.z);
    return camera.position.distanceToSquared(activationArea.center)<range**2 &&
      frustum.intersectsSphere(activationArea);
  }

  function closeEnough(actor,pose,camera,distance){
    const {x,y,z}=camera.position;
    const threshold=distance+(actor.detailed?4:0);
    return (x-pose.x)**2+(y-pose.y)**2+(z-pose.z)**2<threshold**2;
  }

  function showPerson(actor,visible,camera){
    if(!visible){
      if(actor.variant?.model.parent===group) group.remove(actor.variant.model);
      return null;
    }
    return selectModel(actor,closeEnough(actor,actor.pose,camera,19),group,
      detailed=>makePerson(actor.index,{woman:actor.woman,topi:actor.topi,outfit:actor.outfit,carryBag:actor.carryBag,detailed}));
  }

  const wrap=T.MathUtils.euclideanModulo;
  function sampleWalker(walker,seconds){
    const {route,side,pace,offset}=walker;
    const length=route.end-route.start;
    const phase=wrap(seconds*pace+offset,length*2);
    walker.direction=phase<length?1:-1;
    const station=route.start+(walker.direction>0?phase:length*2-phase);
    if(route.street===null){
      walker.pose=trafficRoute.pose(station,side*route.lateral);
      return;
    }
    let pose=roadPose(station,side*route.lateral,route.street);
    if(pose&&townContains(pose.x,pose.z)){
      pose=roadPose(station,0,route.street);
      if(pose&&townContains(pose.x,pose.z)) pose=null;
    }
    walker.pose=pose;
  }

  function applyPose(model,pose,direction){
    if(!pose) return false;
    model.position.set(pose.x,pose.y,pose.z);
    model.rotation.y=pose.yaw+(direction<0?Math.PI:0);
    return true;
  }
  const routeLength=trafficRoute.end-trafficRoute.start;
  populate('sparse');
  return {
    startSession(density,seconds){
      sessionSeed=Math.floor(Math.random()*2**32);
      sessionStart=seconds;
      populate(density);
    },
    setDensity:populate,
    update(seconds,camera,vehicleSounds){
      if(!group.visible) return 0;
      seconds-=sessionStart;
      wakeCandidates.length=0;
      camera.updateMatrixWorld();
      viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(viewProjection);
      for(const vehicle of vehicles){
        const {type,color,direction,offset}=vehicle;
        const phase=wrap(seconds*7.6+offset*routeLength,routeLength);
        const station=direction>0?trafficRoute.start+phase:trafficRoute.end-phase;
        const pose=trafficRoute.pose(station,-direction*1.78);
        if(pose&&vehicleSounds) vehicleSounds.push({pose,type,direction,speed:7.6});
        if(!inView(pose,camera,560)){
          if(vehicle.variant?.model.parent===group) group.remove(vehicle.variant.model);
          continue;
        }
        const detailed=closeEnough(vehicle,pose,camera,32);
        const {model}=selectModel(vehicle,detailed,group,close=>({model:makeVehicle(type,color,close)}));
        applyPose(model,pose,direction);
        if(model.userData.wheels){
          const wheelAngle=wrap(seconds*7.6/model.userData.wheelRadius,2*Math.PI);
          for(const wheel of model.userData.wheels) wheel.rotation.x=wheelAngle;
        }
      }
      for(const cycle of streetTraffic){
        const {street,start,end,motorcycle,offset,color,index}=cycle;
        const length=end-start;
        const travel=seconds*(motorcycle?5.1:3.2);
        const phase=wrap(travel+offset*length*2,length*2);
        const direction=phase<length?1:-1;
        const station=start+(direction>0?phase:length*2-phase);
        const pose=roadPose(station,-direction*(motorcycle?.79:.43),street);
        const blocked=!pose||townContains(pose.x,pose.z);
        if(!blocked&&motorcycle&&vehicleSounds) vehicleSounds.push({pose,type:'motorcycle',direction,speed:5.1});
        if(blocked||!inView(pose,camera)){
          if(cycle.variant?.model.parent===group) group.remove(cycle.variant.model);
          continue;
        }
        const detailed=closeEnough(cycle,pose,camera,24);
        const {model,wheels,limbs}=selectModel(cycle,detailed,group,close=>motorcycle
          ?{model:makeVehicle('motorcycle',color,close)}:makeBicycle(color,index,close));
        applyPose(model,pose,direction);
        if(!wheels) continue;
        for(const wheel of wheels) wheel.rotation.x=travel/.344;
        for(const {leg,side} of limbs) leg.rotation.x=-.81+side*.24*Math.sin(travel*1.45);
      }
      for(const animal of livestock){
        if(!inView(animal.pose,camera)){
          if(animal.cow?.model.parent===group) group.remove(animal.cow.model);
          continue;
        }
        animal.cow??=makeCow(animal.index);
        const {model,head,tail,legs}=animal.cow;
        if(model.parent!==group){
          group.add(model);
          model.scale.setScalar(.91+(animal.index%4)*.062);
        }
        const period=35+animal.index%4*3;
        const travelTime=period*.62;
        const elapsed=wrap(seconds+animal.index*7.1,period);
        const moving=Boolean(animal.path&&elapsed<travelTime);
        const pose=animal.path?grazingPose:animal.pose;
        if(animal.path){
          const phase=Math.min(1,elapsed/travelTime);
          animal.path.getPointAt(phase,cowPoint);
          animal.path.getTangentAt(phase,cowTangent);
          pose.x=cowPoint.x;
          pose.z=cowPoint.y;
          pose.y=heightAt(pose.x,pose.z);
          pose.yaw=Math.atan2(cowTangent.x,cowTangent.y);
        }
        applyPose(model,pose,1);
        const gait=moving?Math.sin(seconds*6.0+animal.index):0;
        for(const {leg,knee,stride} of legs){
          leg.rotation.x=gait*stride*.25;
          knee.rotation.x=Math.max(0,-gait*stride)*.27;
        }
        head.rotation.x=moving?.13+gait*.045:.53+.40*Math.sin(seconds*.46+animal.index*1.4);
        head.rotation.y=.105*Math.sin(seconds*.77+animal.index);
        tail.rotation.z=.19*Math.sin(seconds*1.27+animal.index);
      }
      for(const boat of boats){
        const phase=wrap(boat.offsetPhase+seconds*boat.speed/boat.length,1);
        boat.path.getPointAt(phase,boatPoint);
        boatPose.x=boatPoint.x;
        boatPose.z=boatPoint.y;
        boatPose.y=boat.waterLevel(boatPose.z);
        if(!inView(boatPose,camera)){
          if(boat.model?.parent===group) group.remove(boat.model);
          continue;
        }
        if(!boat.model){
          boat.model=boat.createHull();
          boat.model.name=boat.raft?'Raft ride':'Motorboat ride';
          boat.riders=boat.seats.map((seat,index)=>makeBoatRider(index+boat.index,boat.raft,seat));
          for(const rider of boat.riders) boat.model.add(rider.model);
        }
        if(boat.model.parent!==group) group.add(boat.model);
        boat.path.getTangentAt(phase,boatTangent);
        const stern=boat.raft?1.7:2.7;
        boat.wake??=new T.Vector4();
        boat.wake.set(boatPose.x-boatTangent.x*stern,boatPose.z-boatTangent.y*stern,
          -boatTangent.x,-boatTangent.y);
        boat.wakeDistance=(boatPose.x-camera.position.x)**2+(boatPose.z-camera.position.z)**2;
        wakeCandidates.push(boat);
        boat.model.position.set(boatPose.x,boatPose.y+Math.sin(seconds*2+boat.index)*.035,boatPose.z);
        boat.model.rotation.set(Math.sin(seconds*1.4+boat.index)*.018,
          Math.atan2(-boatTangent.x,-boatTangent.y),Math.sin(seconds*1.6+boat.index)*.025,'YXZ');
        for(const [index,{row}] of boat.riders.entries()){
          row?.(wrap(seconds*.61+index*.14+boat.index*.17,1));
        }
      }
      const sampleOffscreen=seconds>=nextWalkSample;
      if(sampleOffscreen) nextWalkSample=seconds+.25;
      for(const walker of walkers){
        const wasActive=walker.variant?.model.parent===group;
        const sampled=sampleOffscreen||wasActive;
        if(sampled) sampleWalker(walker,seconds);
        let visible=inView(walker.pose,camera);
        if(visible&&!sampled){
          sampleWalker(walker,seconds);
          visible=inView(walker.pose,camera);
        }
        const person=showPerson(walker,visible,camera);
        if(!person) continue;
        applyPose(person.model,walker.pose,walker.direction);
        const swing=Math.sin(seconds*7.4+walker.index*1.3);
        for(const limb of person.limbs){
          limb.leg.rotation.x=limb.side*swing*(walker.outfit?.19:.35);
          limb.arm.rotation.x=-limb.side*swing*(limb.bag?.12:.28);
          if(limb.bag) limb.bag.rotation.x=-limb.arm.rotation.x*.82;
        }
      }
      for(const vendor of vendors){
        const person=showPerson(vendor,inView(vendor.pose,camera),camera);
        if(!person) continue;
        applyPose(person.model,vendor.pose,1);
        const gesture=Math.sin(seconds*1.9+(vendor.index-2)*1.7)*.11;
        person.limbs[0].arm.rotation.x=-.42+gesture;
        person.limbs[1].arm.rotation.x=-.18-gesture;
      }
      wakeCandidates.sort((a,b)=>a.wakeDistance-b.wakeDistance);
      const wakeCount=Math.min(boatWakes.length,wakeCandidates.length);
      for(let i=0;i<wakeCount;i++){
        boatWakes[i].copy(wakeCandidates[i].wake);
        boatWakeStrengths[i]=wakeCandidates[i].raft?.80:1.32;
      }
      return wakeCount;
    }
  };
}
