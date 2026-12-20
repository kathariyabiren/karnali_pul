import * as T from 'three';
import {garment,shirtBody,lowerLeg,textile,hands} from './garments.js';
import {finish,headlamp,tailLamp} from './surface-detail.js';
import {roundedPanel as roundedBox,vehicleShell} from './model-geometry.js?v=traffic-glazing';

const cube=new T.BoxGeometry();
const sphere=new T.SphereGeometry(1,10,7);
const distantFace=new T.SphereGeometry(1,7,5);
const tire=new T.CylinderGeometry(.5,.5,1,12);
tire.rotateZ(Math.PI/2);
const bicycleTire=new T.TorusGeometry(.325,.019,6,32);
bicycleTire.rotateY(Math.PI/2);
const bicycleRim=new T.TorusGeometry(.308,.008,5,32);
bicycleRim.rotateY(Math.PI/2);
const materials=new Map([[0xe7e3c8,headlamp],[0xb04031,tailLamp]]);
const roundForm=new T.SphereGeometry(1,16,12);
// Shared close-range mesh. Bring the chin forward as the jaw tapers.
const jawProfile=[[-1,.08],[-.89,.43],[-.65,.70],[-.31,.88],[.04,.98],[.44,.97],[.75,.79],[.94,.43],[1,0]];
const faceRings=Array.from({length:37},(_,i)=>{
  const y=i/18-1;
  const j=Math.max(1,jawProfile.findIndex(([height])=>height>=y));
  const [low,r0]=jawProfile[j-1],[high,r1]=jawProfile[j];
  return new T.Vector2(T.MathUtils.lerp(r0,r1,(y-low)/(high-low)),y);
});
const headShape=new T.LatheGeometry(faceRings,52);
const headVertices=headShape.attributes.position,faceTones=[];
for(let i=0;i<headVertices.count;i++){
  const x=headVertices.getX(i),y=headVertices.getY(i),z=headVertices.getZ(i);
  const feature=(cx,cy,w,h)=>Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2));
  const front=T.MathUtils.smoothstep(z,.35,.84);
  const socket=feature(.38,.19,.22,.12),lips=feature(0,-.32,.23,.048);
  const nose=feature(0,.03,.13,.30)*.14+feature(0,-.08,.18,.105)*.20;
  const relief=nose+.085*feature(.49,-.04,.27,.16)+.07*feature(.38,.32,.26,.09)-socket*.115+lips*.04;
  headVertices.setZ(i,z+.28*Math.max(0,-y)+front*relief);
  const mouth=feature(0,-.333,.215,.026);
  const nostril=feature(.091,-.144,.054,.039);
  const tone=1-front*(socket*.28+.35*nostril+.64*mouth+.10*feature(.01,-.19,.16,.05));
  faceTones.push(tone,tone-front*lips*.19,tone-front*lips*.15);
}
headShape.setAttribute('color',new T.Float32BufferAttribute(faceTones,3));
// These untextured surfaces need a continuous ring. Recomputing normals
// on separate longitude endpoints gave the forehead two lighting values.
function closeRings(shape,seamStart,rowSize=Infinity){
  const index=shape.index;
  for(let i=0;i<index.count;i++){
    const vertex=index.getX(i);
    if(vertex%rowSize>=seamStart) index.setX(i,vertex-seamStart);
  }
  shape.computeVertexNormals();
}
closeRings(headShape,52*faceRings.length);
// Pigment follows the lips, nose and jaw, so expressions stay attached
// to the sculpted head even when the walker turns to look around.
const stubbleHead=headShape.clone();
const stubble=stubbleHead.attributes.color;
for(let i=0;i<headVertices.count;i++){
  const x=Math.abs(headVertices.getX(i)),y=headVertices.getY(i),z=headVertices.getZ(i);
  const beard=T.MathUtils.smoothstep(-y+.56*x,.53,.73);
  const moustache=Math.exp(-(((y+.225)/.058)**2+(x/.274)**4));
  const pigment=1-.56*Math.max(beard,moustache)*T.MathUtils.smoothstep(z,-.55,.4);
  stubble.setXYZ(i,stubble.getX(i)*pigment,stubble.getY(i)*pigment,stubble.getZ(i)*pigment);
}
const faceMaterials=new Map();
// Trim a cap to the hairline, with more coverage at the temples and nape.
const hairSegments=28;
const hairCap=new T.SphereGeometry(1,hairSegments,10,0,Math.PI*2,0,Math.PI/2);
const capVertices=hairCap.attributes.position;
for(let i=0;i<capVertices.count;i++){
  const x=capVertices.getX(i),z=capVertices.getZ(i),theta=Math.atan2(x,z);
  const arc=Math.acos(T.MathUtils.clamp(capVertices.getY(i),0,1));
  // Roll the final ring inside the skull to close the open hairline.
  const pitch=Math.min(arc*10/9,Math.PI/2)*(1.10-.44*Math.cos(theta)+.034*Math.sin(3*theta));
  const radius=arc>1.5?.75:1;
  capVertices.setXYZ(i,radius*Math.sin(theta)*Math.sin(pitch),radius*Math.cos(pitch),radius*Math.cos(theta)*Math.sin(pitch));
}
closeRings(hairCap,hairSegments,hairSegments+1);
// Flatten the sole and taper the heel while retaining a rounded toe.
const shoeShape=roundForm.clone();
const shoeVertices=shoeShape.attributes.position;
for(let i=0;i<shoeVertices.count;i++){
  const y=shoeVertices.getY(i),z=shoeVertices.getZ(i);
  shoeVertices.setXYZ(i,shoeVertices.getX(i)*(.90+.12*z),
    Math.max(-1,y*1.52-.25-.59*z),z);
}
shoeShape.computeVertexNormals();
const cuff=new T.CylinderGeometry(.51,.48,1,12);
const forearmShape=new T.LatheGeometry([
  [.31,-.5],[.32,-.39],[.39,-.12],[.49,.17],[.46,.39],[.29,.5],[0,.52]
].map(([r,y])=>new T.Vector2(r,y)),12);
const sleeve=garment([
  [.33,-.50],[.41,-.46],[.41,-.39],[.44,-.34],[.43,-.29],[.47,-.17],
  [.48,.05],[.5,.19],[.47,.32],[.41,.4],[.21,.48],[0,.5]
],12,(a,y)=>[1+.025*Math.sin(5*a+6*y),.009*Math.sin(3*a),1]);
const trouserShape=new T.LatheGeometry([
  [0,-.5],[.28,-.5],[.31,-.40],[.31,-.23],[.38,-.07],[.39,.05],[.46,.25],[.50,.42],[.33,.50],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),10);
const distantTorso=new T.LatheGeometry([
  [.34,-.5],[.44,-.38],[.49,.26],[.30,.50],[0,.50]
].map(([r,y])=>new T.Vector2(r,y)),7);
const distantSleeve=new T.CylinderGeometry(.46,.34,1,6);
const distantTrouser=new T.CylinderGeometry(.48,.31,1,7);
const frameTube=new T.CylinderGeometry(.5,.5,1,8);
// A tyre section revolved around the axle, with a flat tread and rolled
// shoulders. The two narrow grooves are cut into the tread itself.
const roadTire=new T.LatheGeometry([
  [.30,-.43],[.335,-.48],[.41,-.5],[.473,-.46],[.496,-.36],
  [.50,-.18],[.491,-.165],[.491,-.14],[.50,-.125],
  [.50,.125],[.491,.14],[.491,.165],[.50,.18],
  [.496,.36],[.473,.46],[.41,.5],[.335,.48],[.30,.43],[.30,-.43]
].map(([r,y])=>new T.Vector2(r,y)),36).rotateZ(Math.PI/2);
const motorTire=new T.TorusGeometry(.40,.10,10,36).rotateY(Math.PI/2);
const rimLip=new T.TorusGeometry(.48,.02,6,36).rotateY(Math.PI/2);
const wheelDisc=new T.CylinderGeometry(.5,.5,1,36).rotateZ(Math.PI/2);
const wheelArch=new T.CylinderGeometry(.5,.5,1,24,1,false,0,Math.PI).rotateZ(Math.PI/2);

function roadWheel(vehicle,side,z,width,radius,heavy,detailed){
  const wheel=new T.Group();
  const tread=heavy?.265:.202;
  const outside=width/2+(heavy?.057:.048);
  const diameter=2*radius;
  wheel.position.set(side*(outside-tread/2),radius,z);
  vehicle.add(wheel);
  // The liner belongs to the body. All the hardware stays within the sidewall.
  if(detailed){
    piece(vehicle,0x141718,side*(width/2+.004),radius,z,.046,diameter*1.13,diameter*1.13,wheelArch);
  }
  piece(wheel,0x242629,0,0,0,tread,diameter,diameter,detailed?roadTire:tire);
  const rim=diameter*.63;
  if(!detailed){
    piece(wheel,0x999e9e,side*(tread/2+.003),0,0,.01,rim,rim,tire);
    return wheel;
  }
  if(heavy&&z<0) piece(wheel,0x242629,-side*(tread+.018),0,0,tread,diameter,diameter,roadTire);
  const face=side*(tread/2-.012);
  piece(wheel,0x373b3f,0,0,0,tread-.046,rim,rim,wheelDisc);
  piece(wheel,0xc3c6c6,face,0,0,.30,rim,rim,rimLip);
  const count=heavy?8:5;
  if(heavy) piece(wheel,0x939899,face-side*.008,0,0,.012,rim*.94,rim*.94,wheelDisc);
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count;
    const y=Math.cos(angle),z=Math.sin(angle);
    if(heavy){
      piece(wheel,0x25292c,face,y*rim*.36,z*rim*.36,.005,rim*.129,rim*.129,tire);
    }else{
      const spoke=piece(wheel,0xb6bcbf,face,y*rim*.274,z*rim*.274,.017,rim*.43,.045,roundedBox);
      spoke.rotation.x=angle+.12;
    }
    piece(wheel,0xd5d5c9,face+side*.015,y*rim*.116,z*rim*.116,.014,.019,.019,tire);
  }
  piece(wheel,0x777e82,face,0,0,.026,rim*.32,rim*.32,wheelDisc);
  piece(wheel,0x42484a,face+side*.015,0,0,.011,rim*.146,rim*.146,tire);
  return wheel;
}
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

function piece(parent,color,x,y,z,w,h,d,geometry=cube,pattern=null){
  const cloth=parent.name==='Detailed person'&&[shirtBody,skirt,skirtHem,waistSash,dauraSkirt].includes(geometry);
  const key=pattern?pattern+':'+color:cloth?'fabric:'+color:color;
  let material=materials.get(key);
  if(!material){
    material=new T.MeshStandardMaterial({color,roughness:.76});
    if(pattern) material.map=textile(pattern);
    if(cloth||pattern) finish(material,'cloth',true);
    materials.set(key,material);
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
  return garment(rows,48,(angle,y)=>{
    const pleats=(.054*Math.cos(angle*12)+.022*Math.sin(angle*7))*(1-y);
    return [1+pleats,.004*Math.sin(angle*5)*(1-y),.84];
  });
}
const dauraSkirt=skirtProfile([[.186,.67],[.182,.72],[.159,.88],[.147,.99]]);
const dauraHem=skirtProfile([[.188,.675],[.185,.696]]);
const skirt=skirtProfile([[.252,.105],[.257,.15],[.247,.31],[.216,.58],[.17,.80],[.144,.96]]);
const skirtHem=skirtProfile([[.255,.112],[.260,.151],[.258,.179]]);
const waistSash=skirtProfile([[.160,.887],[.154,.936],[.150,.966]]);

const distantSuruwal=new T.CylinderGeometry(.5,.31,1,10);
const suruwalLeg=garment([
  [.32,-.5],[.37,-.46],[.36,-.42],[.43,-.38],[.37,-.34],[.42,-.22],
  [.39,-.07],[.44,.03],[.42,.1],[.49,.26],[.52,.44],[.45,.5]
],12,(a,y)=>[1+.05*Math.sin(4*a+3*y),.012*Math.cos(a*3),1]);
const dauraColors=[
  [0xd8c9b6,0xb7b0a0,0x958376],
  [0xb3bdc1,0xddd8c6,0x788e96],
  [0xc3b3a0,0xada79d,0x83776b]
];

function sariDrape(from,to){
  const rows=[
    [.114,.923,.129,.094],[.032,1.079,.143,.119],[-.069,1.236,.141,.132],
    [-.126,1.386,.110,.129],[-.125,1.417,-.039,.132],[-.127,1.355,-.119,.133],
    [-.143,1.140,-.134,.125],[-.162,.855,-.124,.145]
  ];
  const positions=[],faces=[];
  const steps=from<0&&to>0?10:2;
  rows.forEach(([x,y,z,width],i)=>{
    for(let j=0;j<=steps;j++){
      const u=T.MathUtils.lerp(from,to,j/steps);
      const fold=.009*Math.cos(16*u+i*.32)+.005*Math.sin(30*u);
      positions.push(x+width*u,y+(i===3||i===4?fold:0),z+(i<4?fold:-fold));
      if(!i||!j) continue;
      const k=i*(steps+1)+j,l=k-steps-1;
      faces.push(l-1,l,k-1,l,k,k-1);
    }
  });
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
    clothMaterials.set(color,finish(new T.MeshStandardMaterial({color,roughness:.9,side:T.DoubleSide}),'cloth',true));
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

function makePerson(index,{woman=false,helmet=false,detailed=false,topi=false,outfit=null,carryBag=false,mounted=false,cycling=false}={}){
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
  const hair=[0x241f1c,0x352922,0x292523,0x493b31][index%4];
  const shoulder=woman?.158:.17;
  const clothing=detailed?roundedBox:cube;
  const face=detailed?roundForm:distantFace;
  person.name=detailed?'Detailed person':'Simple person';
  person.userData.outfit=outfit;
  const pattern=daura?'daura':tunic?'tunic':outfit?'brocade':['plain','check','stripe'][style];
  piece(person,shirt,0,tunic?1.105:outfit?1.183:1.17,0,woman?.351:.38,tunic?.61:outfit?.454:.48,.246,
    detailed?shirtBody:distantTorso,detailed?pattern:null);
  if(daura){
    piece(person,shirt,0,0,0,1,1,1,dauraSkirt);
    piece(person,shirt,0,1.398,0,.103,.055,.100,clothing);
    if(!detailed){
      piece(person,border,.095,1.14,.117,.016,.47,.025,roundedBox).rotation.z=.32;
      for(const [x,y] of [[.137,1.21],[.168,1.001]]){
        piece(person,border,x,y,.122,.064,.014,.021,roundedBox);
      }
    }
    piece(person,border,0,0,0,1,1,1,dauraHem);
  }else if(outfit){
    piece(person,wrap,0,0,0,1,1,1,skirt,detailed?'brocade':null);
    piece(person,border,0,0,0,1,1,1,skirtHem);
    if(sari){
      addSariCloth(person,sariCloth,wrap);
      for(const edge of sariEdging) addSariCloth(person,edge,border);
    }else{
      piece(person,border,0,0,0,1,1,1,waistSash);
      piece(person,0x593537,.013,1.197,.108,.026,.35,.025,roundedBox).rotation.z=-.48;
      piece(person,0x593537,.081,1.132,.121,.078,.024,.022,roundedBox);
    }
  }else if(!tunic||!detailed){
    piece(person,tunic?shirt:pants,0,.89,0,.342,.235,.233,distantTorso);
    if(detailed) piece(person,0x443431,0,.915,0,.328,.026,.229,cuff);
  }
  if(tunic&&style===0){
    const scarf=scarves[Math.floor(index/5)%scarves.length];
    piece(person,scarf,-.105,1.165,.115,.092,.46,.028,clothing).rotation.z=-.12;
    piece(person,scarf,-.099,1.365,0,.093,.062,.241,clothing);
  }
  const headStart=person.children.length;
  const sculpt=!woman&&index%3===1?stubbleHead:headShape;
  const headMesh=piece(person,skin,0,1.52,.02,.103,.133,.103,detailed?sculpt:face);
  if(detailed){
    if(!faceMaterials.has(skin)) faceMaterials.set(skin,new T.MeshStandardMaterial({color:skin,vertexColors:true,roughness:.85}));
    headMesh.material=faceMaterials.get(skin);
  }
  if(detailed&&!helmet) piece(person,hair,0,1.525,.017,.115,.139,.119,hairCap);
  else if(helmet){
    piece(person,cycling?0x839598:0x34414a,0,1.574,.01,.117,.109,.125,hairCap);
    if(detailed&&cycling){
      for(const side of [-1,1]){
        piece(person,0x384043,side*.049,1.661,.007,.011,.009,.056,roundForm);
        frameBar(person,0x393938,[side*.094,1.563,.021],[side*.062,1.446,.035],.011);
      }
    }else if(!cycling){
      for(const side of [-1,1]) piece(person,0x34414a,side*.094,1.528,.012,.024,.065,.077,face);
      piece(person,0x34414a,0,1.481,.097,.10,.031,.054,face);
    }
  }else piece(person,hair,0,1.59,-.006,.108,.086,.108,face);
  if(topi&&!woman&&!helmet){
    const hat=new T.Mesh(topiGeometry,topiMaterial);
    hat.name='Dhaka topi';
    hat.position.set(0,1.664,.013);
    hat.castShadow=true;
    person.add(hat);
  }
  if(woman&&!helmet){
    piece(person,hair,0,1.51,-.045,.098,.112,.078,detailed?sphere:distantFace);
    if(style===0){
      piece(person,hair,0,1.545,-.124,.064,.064,.061,detailed?sphere:distantFace);
    }else if(style===1){
      piece(person,hair,.022,1.365,-.109,.035,.161,.032,detailed?sphere:distantFace).rotation.z=.16;
    }
  }
  if(detailed){

    for(const side of [-1,1]){
      piece(person,skin,side*.097,1.514,.017,.016,.033,.021,roundForm);
      if(woman&&!helmet&&index%3!==0) piece(person,0xc39a56,side*.103,1.485,.027,.006,.010,.006,sphere);
      piece(person,0xb8a694,side*.038,1.546,.106,.015,.004,.005,roundForm);
      piece(person,0x352820,side*.038,1.546,.111,.005,.004,.003,roundForm);
    }
    if(!helmet){
      piece(person,0x794538,0,1.475,.117,.022,.003,.004,sphere);
      for(const side of [-1,1]){
        piece(person,hair,side*.039,1.558,.111,.021,.0035,.003,roundForm).rotation.z=-side*.10;
      }
    }
    if(helmet&&!cycling){
      piece(person,0x232f35,0,1.566,.086,.090,.018,.042,roundForm);
    }
  }
  const head=new T.Group();
  head.position.set(0,1.427,.006);
  for(const mesh of person.children.slice(headStart)){
    mesh.position.sub(head.position);
    head.add(mesh);
  }
  head.scale.set(.85+.028*style,.924,.964);
  person.add(head);
  piece(person,skin,0,1.394,.006,.052,.084,.052,face);
  if(detailed&&!daura&&!outfit){
    for(const side of [-1,1]){
      const collar=piece(person,shirt,side*.043,1.349,.088,.052,.095,.026,roundedBox);
      collar.rotation.z=-side*.56;
      collar.rotation.x=-.43;
    }
  }
  if(!mounted&&!helmet){
    const build=.92+.035*((index*7)%6);
    person.scale.set(build,.95+.023*((index*5)%6),build);
  }
  const limbs=[];
  for(const side of [-1,1]){
    const arm=new T.Group();
    arm.position.set(side*shoulder,1.35,0);
    const carrying=carryBag&&side===(index%2?1:-1);
    if(!mounted) arm.rotation.z=side*(carrying?.205:outfit?.15:.094);
    person.add(arm);
    let elbow=null;
    if(detailed||mounted){
      const longSleeve=detailed&&(daura||(!outfit&&style===1));
      const weave=detailed&&!outfit&&(style===1||style===2)?pattern+'-sleeve':null;
      piece(arm,shirt,0,-.104,0,.121,.314,.129,sleeve,weave);
      if(detailed&&!longSleeve) piece(arm,shirt,0,-.196,0,.104,.031,.111,cuff);
      elbow=new T.Group();
      elbow.position.y=-.24;
      elbow.rotation.x=-.12;
      arm.add(elbow);
      piece(elbow,longSleeve?shirt:skin,0,-.101,0,longSleeve?.108:.085,.254,longSleeve?.116:.091,forearmShape,longSleeve?weave:null);
      if(longSleeve) piece(elbow,shirt,0,-.198,0,.084,.046,.089,cuff);
      if(detailed){
        const grip=mounted||carrying;
        const hand=piece(elbow,skin,0,-.217,0,1,1,1,hands[(grip?2:0)+(side>0?1:0)]);
        hand.name=grip?'Gripping hand':'Relaxed hand';
        if(mounted){
          hand.position.y=-.18;
          hand.rotation.y=side*Math.PI/2;
        }else hand.rotation.x=carrying?0:-.09;
      }else piece(elbow,skin,0,-.244,.006,.031,.061,.026,face);
    }else{
      if(outfit&&!daura){
        piece(arm,shirt,0,-.074,0,.10,.18,.102,clothing);
        piece(arm,skin,0,-.226,.004,.036,.124,.037,face);
      }else piece(arm,shirt,0,-.128,0,.104,.272,.109,distantSleeve);
      if(!outfit||daura) piece(arm,skin,0,-.345,.015,.075,.22,.079,distantSleeve);
      piece(arm,skin,0,outfit&&!daura?-.33:-.471,.018,.032,.054,.029,face);
    }
    const leg=new T.Group();
    leg.position.set(side*.087,.84,0);
    person.add(leg);
    let knee=null;
    if(daura) piece(leg,wrap,0,-.37,0,.151,.74,.165,detailed?suruwalLeg:distantSuruwal);
    else if(outfit) piece(leg,skin,0,-.681,0,.086,.20,.098,clothing);
    else if(detailed||mounted){
      knee=new T.Group();
      knee.position.y=-.38;
      leg.add(knee);
      piece(leg,pants,0,-.19,0,.173,.45,.186,trouserShape);
      piece(knee,pants,0,-.17,0,.151,.408,.161,detailed?lowerLeg:trouserShape);
    }else piece(leg,pants,0,-.37,0,.139,.74,.15,distantTrouser);
    piece(knee??leg,0x302d2a,0,knee?-.40:-.78,.044,detailed?.067:.142,detailed?.060:.11,detailed?.139:.24,detailed?shoeShape:clothing);
    const bag=carrying?shoppingBag(index,arm,side):null;
    if(bag&&elbow){
      elbow.add(bag);
      bag.position.set(-side*.021,-.31,0);
      bag.rotation.z=-arm.rotation.z;
      bag.children[1].position.z=-.015;
      bag.children[2].position.z=.015;
    }
    limbs.push({arm,elbow,leg,knee,side,bag});
  }
  return {model:person,limbs,head};
}

const cattleCoats=[
  [0x987758,0x614736,0xc5ae8e],
  [0xbdb0a0,0x584735,0xd1c1a7],
  [0x826049,0x52382e,0xb59679],
  [0xaaa59b,0x625b56,0xd0c2ad]
];
// Cross sections run from rump to brisket and poll to nose. Rings let the
// shoulder, belly and jaw taper independently along the animal's length.
function cattleForm(rows){
  const pos=[],indices=[],sides=20;
  for(const [z,width,low,high] of rows){
    for(let i=0;i<sides;i++){
      const angle=i*2*Math.PI/sides;
      pos.push(width*Math.cos(angle),(low+high)/2+(high-low)*Math.sin(angle)/2,z);
    }
  }
  for(let row=1;row<rows.length;row++) for(let i=0;i<sides;i++){
    const a=(row-1)*sides+i,b=(row-1)*sides+(i+1)%sides;
    indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
  const end=(rows.length-1)*sides;
  for(let i=1;i<sides-1;i++) indices.push(0,i+1,i,end,end+i,end+i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
const upperCowLeg=new T.LatheGeometry([[.036,-.45],[.049,-.37],[.062,-.24],[.103,-.12],[.132,.04],[.130,.13],[.09,.21],[0,.24]].map(([r,y])=>new T.Vector2(r,y)),12);
const cowBody=cattleForm([[-.82,.05,-.03,.15],[-.76,.21,-.16,.27],[-.59,.32,-.27,.36],
  [-.38,.35,-.32,.33],[-.10,.36,-.37,.30],[.18,.34,-.36,.33],[.40,.30,-.32,.43],
  [.51,.26,-.29,.46],[.64,.19,-.24,.33],[.72,.11,-.10,.22]]);
const cowTorso=cattleCoats.map(([coat,dark,buff],index)=>{
  const geometry=cowBody.clone(),pos=geometry.attributes.position,colors=[];
  const base=new T.Color(coat),shade=new T.Color(dark),light=new T.Color(buff),color=new T.Color();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const patch=Math.sin(z*8+index*2+1.5*Math.sin(y*9+x*5))+.4*Math.cos(x*12-y*6);
    color.copy(base).lerp(shade,T.MathUtils.smoothstep(patch,.22,.77)*(index===1?.85:.25))
      .lerp(light,T.MathUtils.smoothstep(-y,.05,.37)*.65);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));return geometry;
});
const hideMaterial=finish(new T.MeshStandardMaterial({vertexColors:true,roughness:.93}),'hide',true);
const taperedLeg=new T.CylinderGeometry(.5,.29,1,9);
const cowNeck=cattleForm([[-.10,.155,-.16,.17],[.08,.20,-.22,.22],[.28,.142,-.19,.19],
  [.46,.106,-.10,.15],[.51,.085,-.055,.10]]);
const cowFace=cattleForm([[.36,.08,-.06,.16],[.46,.152,-.115,.21],[.56,.158,-.14,.19],
  [.66,.129,-.17,.12],[.78,.105,-.21,.015],[.85,.097,-.20,-.04]]);
const horn=new T.LatheGeometry([[.036,0],[.032,.045],[.023,.10],[.013,.15],[0,.186]]
  .map(([r,y])=>new T.Vector2(r,y)),10);
const hornVertices=horn.attributes.position;
for(let i=0;i<hornVertices.count;i++){
  const t=hornVertices.getY(i)/.186;
  hornVertices.setZ(i,hornVertices.getZ(i)-.072*t*t);
}
horn.computeVertexNormals();

function makeCow(index){
  const model=new T.Group();
  model.name='Grazing cow';
  addContact(model,1.09,2.25);
  const colorIndex=index%cattleCoats.length;
  const [coat,dark,buff]=cattleCoats[colorIndex];
  const torso=new T.Mesh(cowTorso[colorIndex],hideMaterial);
  torso.position.set(0,1.01,-.05);
  torso.castShadow=torso.receiveShadow=true;
  model.add(torso);

  const tail=new T.Group();
  tail.position.set(0,1.21,-.82);
  model.add(tail);
  piece(tail,dark,0,-.274,-.045,.046,.56,.050,taperedLeg).rotation.x=.15;
  piece(tail,dark,0,-.565,-.085,.038,.112,.045,roundForm);

  const legs=[];
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      const rear=end<0;
      const leg=new T.Group();
      leg.position.set(side*.215,.88,rear?-.56:.46);
      model.add(leg);
      piece(leg,coat,0,0,0,rear?1:.78,1,rear?1.27:.95,upperCowLeg).rotation.x=rear?.16:0;
      const knee=new T.Group();
      knee.position.set(0,-.405,rear?-.074:.01);
      leg.add(knee);
      piece(knee,buff,0,-.177,rear?.026:.007,.096,.372,.091,taperedLeg).rotation.x=rear?-.15:0;
      piece(knee,0x42372f,0,-.404,rear?.068:.035,.054,.056,.076,roundForm);
      legs.push({leg,knee,phase:(side>0?Math.PI:0)+(rear?0:Math.PI*.54)});
    }
  }

  const head=new T.Group();
  head.position.set(0,1.12,.48);
  model.add(head);
  piece(head,coat,0,0,0,1,1,1,cowNeck);
  piece(head,coat,0,0,0,1,1,1,cowFace);
  piece(head,0x655951,0,-.128,.84,.108,.085,.071,roundForm);
  for(const side of [-1,1]){
    piece(head,0x322f2b,side*.065,-.108,.891,.018,.010,.010,roundForm);
    piece(head,coat,side*.194,.095,.482,.137,.042,.068,roundForm).rotation.z=-side*.25;
    piece(head,buff,side*.218,.094,.513,.086,.018,.044,roundForm).rotation.z=-side*.25;
    if(index%4!==2) piece(head,0xc5b396,side*.106,.15,.467,1,1,1,horn).rotation.z=-side*.47;
    piece(head,0x302922,side*.141,.061,.608,.019,.018,.023,roundForm);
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
  const shaft=piece(rider.model,0x87725b,0,0,0,.033,1,.033,frameTube);
  shaft.name='Paddle shaft';
  const blade=piece(rider.model,0xbd7932,0,0,0,.143,1,.029,roundedBox);
  blade.name='Paddle blade';
  const handle=piece(rider.model,0x44362a,0,0,0,.105,.035,.036,roundedBox);
  const arms=rider.limbs.map(({arm,side})=>{
    const [shirt,skin]=arm.children;
    const upper=new T.Mesh(sleeve,shirt.material);
    const forearm=new T.Mesh(forearmShape,skin.material);
    const hand=new T.Mesh(hands[side>0?3:2],skin.material);
    upper.scale.set(.105,1,.103);
    forearm.scale.set(.086,1,.087);
    hand.castShadow=hand.receiveShadow=true;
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
      segment(upper,elbow,shoulder);
      // The palm runs along -Y and the fingers wrap around the local Z axis.
      // Anchor that axis to the shaft and run the forearm to the wrist.
      hand.quaternion.copy(shaft.quaternion);
      if(side===outside) hand.rotateX(-Math.PI/2);
      else hand.rotateY(side*Math.PI/2);
      hand.position.set(side*.022,.083,0).applyQuaternion(hand.quaternion).add(grip);
      segment(forearm,hand.position,elbow);
    }
  };
}

function makeBoatRider(index,raft,seat){
  const rider=makePerson(index,{woman:index%2===0});
  rider.model.scale.setScalar(1);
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

const spokeMetal=new T.LineBasicMaterial({color:0x979c9a});
function spokes(count,radius){
  const coords=[];
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count, root=angle+(i%2?-.59:.59);
    coords.push((i%2?1:-1)*.027,.034*Math.cos(root),.034*Math.sin(root),
      0,radius*Math.cos(angle),radius*Math.sin(angle));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  return geo;
}
const lacedWheel=spokes(28,.307),simpleSpokes=spokes(10,.307);
function frameBar(parent,color,a,b,diameter){
  const direction=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const bar=piece(parent,color,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,
    diameter,direction.length(),diameter,frameTube);
  bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
  return bar;
}
// Solve in the rider's sagittal plane. A positive knee bend brings the
// heel back; elbows bend the other way to reach forward to the grips.
function bendLimb(root,joint,y,z,upper,lower,bend){
  const cosine=T.MathUtils.clamp((y*y+z*z-upper*upper-lower*lower)/(2*upper*lower),-1,1);
  joint.rotation.x=bend*Math.acos(cosine);
  root.rotation.x=Math.atan2(-z,-y)-Math.atan2(lower*Math.sin(joint.rotation.x),upper+lower*cosine);
}
function seatedRider(model,index,detailed,bicycle){
  const rider=makePerson(index,{woman:bicycle&&index%2===0,helmet:true,detailed,mounted:true,cycling:bicycle});
  const hipY=bicycle?.91:.82,hipZ=bicycle?-.22:-.24;
  rider.model.position.set(0,hipY-.84,hipZ);
  model.add(rider.model);
  const torsoPivot=new T.Group();
  torsoPivot.position.y=.84;
  const legs=rider.limbs.map(limb=>limb.leg);
  for(const part of [...rider.model.children]){
    if(legs.includes(part)) continue;
    torsoPivot.add(part);part.position.y-=.84;
  }
  rider.model.add(torsoPivot);
  torsoPivot.rotation.x=bicycle?.48:.29;
  const barY=bicycle?1.065:1.085,barZ=bicycle?.331:.322;
  for(const {arm,elbow,side} of rider.limbs){
    const grip=new T.Vector3(side*.21,barY,barZ);
    model.localToWorld(grip);torsoPivot.worldToLocal(grip);grip.sub(arm.position);
    arm.rotation.z=Math.atan2(grip.x,Math.hypot(grip.y,grip.z));
    bendLimb(arm,elbow,grip.y,grip.z,.24,.244,-1);
  }
  return phase=>{
    for(const {leg,knee,side} of rider.limbs){
      const angle=phase+(side<0?Math.PI:0);
      leg.position.x=side*(bicycle?.105:.163);
      const footY=bicycle?.37+.16*Math.cos(angle):.34;
      const footZ=bicycle?-.07+.16*Math.sin(angle):.06;
      bendLimb(leg,knee,footY+.06-hipY,footZ-.044-hipZ,.38,.40,1);
      const shoe=knee.children[knee.children.length-1];
      shoe.rotation.x=-leg.rotation.x-knee.rotation.x;
    }
  };
}

function makeBicycle(color,index,detailed=false){
  const model=new T.Group(),wheels=[];
  model.name=detailed?'Detailed bicycle':'Bicycle';
  for(const z of [-.53,.53]){
    const wheel=new T.Group();
    wheel.position.set(0,.344,z);
    for(const [geometry,tint] of [[bicycleTire,0x302e2b],[bicycleRim,0xbebbb2]]){
      piece(wheel,tint,0,0,0,1,1,1,geometry);
    }
    piece(wheel,0x747d81,0,0,0,z<0?.14:.109,.038,.038,tire);
    if(detailed){
      for(const side of [-1,1]) piece(wheel,0xa6aeae,side*.027,0,0,.006,.072,.072,tire);
    }
    wheel.add(new T.LineSegments(detailed?lacedWheel:simpleSpokes,spokeMetal));
    model.add(wheel);wheels.push(wheel);
  }
  const crank=[0,.37,-.07],seat=[0,.82,-.22],head=[0,.84,.34];
  for(const [a,b] of [[seat,crank],[crank,[0,.72,.39]],[seat,head],[head,[0,.72,.39]]])
    frameBar(model,color,a,b,.037);
  for(const side of [-1,1]){
    const rear=[side*.065,.344,-.53];
    frameBar(model,color,seat,rear,.021);frameBar(model,color,crank,rear,.025);
    frameBar(model,color,[side*.047,.344,.53],[side*.044,.77,.37],.027);
  }
  frameBar(model,0xb6b6ac,seat,[0,.902,-.24],.029);
  frameBar(model,0xabaeaa,head,[0,1.065,.331],.030);
  frameBar(model,0x474744,[-.23,1.065,.331],[.23,1.065,.331],.027);
  piece(model,0x322f2c,0,.895,-.235,.083,.030,.134,roundForm);
  const axle=new T.Group();axle.position.set(...crank);model.add(axle);
  for(const side of [-1,1]){
    frameBar(axle,0x777974,[side*.09,0,0],[side*.09,side*.16,0],.019);
    piece(axle,0x393b39,side*.104,side*.16,0,.080,.026,.061,roundedBox);
  }
  if(detailed){
    piece(model,0x787976,.079,.37,-.07,.012,.171,.171,tire);
    for(const offset of [-1,1]) frameBar(model,0x504f48,[.078,.344+offset*.045,-.53],
      [.078,.37+offset*.08,-.07],.009);
  }
  const pose=seatedRider(model,index,detailed,true);
  const pedal=angle=>{axle.rotation.x=angle;pose(angle);};
  pedal(0);
  return {model,wheels,pedal};
}

const motorGuard=new T.TorusGeometry(.328,.039,8,22,Math.PI).rotateY(Math.PI/2);
const shells={
  motorTank:vehicleShell([[-.17,.08,.61,.75],[-.09,.142,.54,.83],[.13,.169,.53,.905],[.27,.133,.61,.88],[.35,.071,.70,.82]]),
  motorTail:vehicleShell([[-.64,.076,.69,.77],[-.46,.132,.64,.81],[-.23,.127,.61,.78],[-.12,.10,.65,.76]]),
  car:vehicleShell([[-1.85,.69,.42,.70],[-1.67,.81,.34,.88],[-1.04,.84,.33,.99],
    [.54,.84,.32,.96],[1.37,.81,.37,.84],[1.85,.68,.44,.68]]),
  carRoof:vehicleShell([[-1.06,.68,.87,.91],[-.57,.68,.91,1.40],[-.35,.66,.91,1.46],
    [-.09,.658,.91,1.45],[.015,.656,.91,1.447],[.46,.65,.91,1.43],[.83,.69,.87,1.03],[.97,.70,.87,.90]],{pillar:3,frontScreen:5}),
  bus:vehicleShell([[-3.67,1.02,.56,2.37],[-3.39,1.13,.49,2.92],
    [3.22,1.13,.49,2.92],[3.65,1.02,.62,2.72]]),
  truckCab:vehicleShell([[.83,1.02,1.10,2.12],[1.02,1.05,1.04,2.66],
    [2.36,1.05,1.01,2.66],[2.68,.98,1.02,2.48]]),
};
const windowMaterial=new T.MeshStandardMaterial({color:0x273940,roughness:.18,metalness:.35,side:T.DoubleSide});
const shellPaint=new Map();
function addCarShell(vehicle,geometry,color,glazed=false){
  if(!shellPaint.has(color)) shellPaint.set(color,finish(new T.MeshStandardMaterial({color,roughness:.32,metalness:.23}),'paint',true));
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
    const wheels=[];
    for(const z of [-.64,.65]){
      const wheel=new T.Group();wheel.position.set(0,.30,z);
      piece(wheel,0x222428,0,0,0,z<0?.625:.51,.60,.60,motorTire);
      piece(wheel,0xabb1b2,0,0,0,.95,.466,.466,rimLip);
      piece(wheel,0x63696b,0,0,0,.212,.093,.093,tire);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4;
        const spoke=piece(wheel,0x575d60,0,.133*Math.cos(a),.133*Math.sin(a),.031,.195,.025,body);
        spoke.rotation.x=a+.15;
      }
      if(detailed){
        piece(wheel,0x949b9e,.047,0,0,.009,.224,.224,wheelDisc);
        piece(wheel,0x363c3e,.053,0,0,.012,.118,.118,tire);
        piece(vehicle,0x873e29,.061,.356,z-.073,.036,.069,.046,roundedBox);
      }
      wheels.push(wheel);vehicle.add(wheel);
    }
    vehicle.userData.wheels=wheels;vehicle.userData.wheelRadius=.30;
    for(const side of [-1,1]){
      const x=side*.10;
      frameBar(vehicle,trim,[x,.30,.65],[x,.92,.39],.044);
      frameBar(vehicle,0x383936,[x,.30,-.64],[x,.37,-.01],.046);
      frameBar(vehicle,trim,[x,.32,-.55],[x,.69,-.32],.044);
      frameBar(vehicle,0x393b38,[x,.78,.33],[x,.30,.18],.041);
      frameBar(vehicle,0x393b38,[x,.30,.18],[x,.42,-.23],.041);
    }
    addCarShell(vehicle,shells.motorTank,color);
    addCarShell(vehicle,shells.motorTail,color);
    piece(vehicle,0x302e2b,0,.794,-.31,.127,.047,.30,roundForm);
    piece(vehicle,0x515651,0,.46,.035,.223,.22,.237,roundedBox);
    frameBar(vehicle,trim,[-.22,1.085,.322],[.22,1.085,.322],.032);
    frameBar(vehicle,trim,[0,.90,.39],[0,1.085,.322],.041);
    piece(vehicle,0x3c403f,0,.916,.455,.112,.112,.087,roundForm);
    piece(vehicle,0xe7e3c8,0,.917,.517,.092,.091,.036,roundForm);
    piece(vehicle,0xb04031,0,.75,-.63,.125,.065,.045,roundedBox);
    if(detailed){
      piece(vehicle,color,0,.30,.65,.96,1,1,motorGuard);
      piece(vehicle,0x454844,0,.30,-.64,.96,1,1,motorGuard);
      for(let i=0;i<4;i++) piece(vehicle,0x93958c,0,.53+i*.024,.10,.197,.014,.167,roundedBox);
      frameBar(vehicle,trim,[.123,.43,.14],[.15,.257,-.11],.037);
      frameBar(vehicle,0x70746d,[.15,.257,-.11],[.153,.405,-.68],.085);
      for(const side of [-1,1]){
        frameBar(vehicle,trim,[side*.19,1.085,.322],[side*.255,1.224,.36],.013);
        piece(vehicle,0x505a58,side*.255,1.232,.36,.054,.035,.019,roundForm);
        frameBar(vehicle,0x4a4944,[side*.09,.34,.06],[side*.17,.34,.06],.032);
      }
    }
    seatedRider(vehicle,1,detailed,false)(0);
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
      wheels.push(roadWheel(vehicle,side,z,width,radius,bus||truck,detailed));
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
  const screenY=detailed&&(bus||truck)?(bus?2.08:2.04):top-(bus?.57:truck?.51:.34);
  const screenHeight=bus?.91:truck?.69:.42;
  if(!detailed||bus||truck){
    const end= detailed?(bus?3.65:2.68):cabZ+cabLength/2;
    const windshield=piece(vehicle,glass,0,screenY,end+.02,width*.77,screenHeight,.035,body);
    if(detailed){
      windshield.material=windowMaterial;
      for(const side of [-1,1]){
        frameBar(vehicle,0x333938,[side*.22,screenY-screenHeight*.39,end+.050],
          [side*.60,screenY-screenHeight*.19,end+.050],.018);
      }
    }
    if(!detailed||bus) piece(vehicle,glass,0,screenY,cabZ-cabLength/2-.013,width*.77,screenHeight,.027,body);
  }
  const panes=bus?6:truck?1:2;
  const compact=detailed&&!bus&&!truck;
  const lampY=compact?.623:deck+.32;
  const bumperY=compact?.478:deck+.13;
  for(const side of [-1,1]){
    for(let i=0;i<panes&&(!detailed||bus||truck);i++){
      const z=cabZ+cabLength*((i+.5)/panes-.5);
      const pane=piece(vehicle,glass,side*(detailed?(bus?1.135:1.055):width*.46+.013),screenY,z,.027,screenHeight,cabLength/panes-.11,body);
      if(detailed){
        pane.material=windowMaterial;
        piece(vehicle,0x23282a,side*(bus?1.153:1.072),screenY+.18,z,.015,.028,cabLength/panes-.11);
      }
    }
    piece(vehicle,0xe7e3c8,side*width*.33,lampY,length/2+.014,.24,compact?.098:.16,.048,body);
    if(detailed) piece(vehicle,0xd5832f,side*width*.41,lampY,length/2+.01,.046,.081,.058,roundedBox);
    piece(vehicle,0xb04031,side*width*.34,compact?.625:deck+.28,-length/2-.014,.22,compact?.103:.14,.051,body);
    if(bus) piece(vehicle,0xe1ca8b,side*(width/2+.012),deck+.47,0,.023,.11,length-.11);
  }
  if(detailed){
    const bumper=0x424b4e;
    for(const end of [-1,1]){
      piece(vehicle,0x851e2b,0,bumperY,end*(length/2+.057),.322,.104,.019,roundedBox);
      piece(vehicle,0xf4e9cd,0,bumperY,end*(length/2+.068),.205,.015,.007);
    }
    piece(vehicle,bumper,0,bumperY,length/2-.015,width*(compact?.83:.89),compact?.13:.17,.12,roundedBox);
    piece(vehicle,bumper,0,bumperY,-length/2+.015,width*(compact?.83:.89),compact?.13:.17,.12,roundedBox);
    piece(vehicle,0x20272a,0,lampY,length/2-.01,width*.43,compact?.113:.19,.074,roundedBox);
    for(const i of [-1,0,1]) piece(vehicle,0x919a9a,0,lampY+i*.032,length/2+.032,width*.38,.009,.016);
    for(const side of [-1,1]){
      const mirrorZ=cabZ+cabLength*.37;
      piece(vehicle,bumper,side*width*.48,screenY-.15,mirrorZ,compact?.32:.31,.038,.058,roundedBox);
      piece(vehicle,0x505a5e,side*(width*.54+.04),screenY-.095,mirrorZ,compact?.145:.096,compact?.094:.19,.086,roundedBox);
      if(!bus) piece(vehicle,trim,side*(compact?.821:1.05),compact?.817:1.53,
        cabZ+cabLength*.16,.035,.032,.149,roundedBox);
    }
  }
  if(truck){
    piece(vehicle,0x777d67,0,deck+.83,-1.01,width*.92,.36,3.72);
    for(const side of [-1,1]) piece(vehicle,0x666d58,side*width*.44,deck+1.1,-1.01,.075,.55,3.72);
  }
  if(detailed&&truck){
    piece(vehicle,0x676c5c,0,deck+1.10,-2.84,width*.90,.55,.07,roundedBox);
    for(const side of [-1,1]){
      piece(vehicle,0x455056,side*1.079,1.01,1.94,.023,.083,1.78);
      piece(vehicle,0x353e40,side*1.063,.647,1.065,.193,.075,.564,roundedBox);
    }
    for(const side of [-1,1]) for(let i=0;i<5;i++){
      piece(vehicle,0x464e42,side*width*.47,deck+1.12,-2.73+i*.84,.043,.56,.052);
    }
  }else if(detailed&&bus){
    for(const side of [-1,1]){
      piece(vehicle,0x364849,side*1.133,1.516,0,.019,.065,6.62);
      piece(vehicle,0x465552,side*1.13,.68,0,.035,.085,3.32);
    }
    piece(vehicle,0x303936,-1.148,1.58,1.29,.03,1.84,.69,roundedBox);
    piece(vehicle,glass,-1.172,1.86,1.29,.016,.84,.56,roundedBox);
    piece(vehicle,0xc2b998,-1.155,.62,1.29,.024,.052,.64);
  }else if(detailed){
    for(const side of [-1,1]){
      frameBar(vehicle,0x555852,[side*.839,.45,-.12],[side*.839,.924,-.07],.012);
      piece(vehicle,0x4d5150,side*.82,.395,-.02,.045,.065,1.56,roundedBox);
    }
  }
  return vehicle;
}

// Small, feathered occlusion under nearby feet, wheels and chassis.
const contactPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const contactCanvas=document.createElement('canvas');
contactCanvas.width=contactCanvas.height=64;
const contactContext=contactCanvas.getContext('2d');
const falloff=contactContext.createRadialGradient(32,32,0,32,32,32);
falloff.addColorStop(0,'rgba(22,17,14,.47)');
falloff.addColorStop(.58,'rgba(22,17,14,.25)');
falloff.addColorStop(1,'rgba(22,17,14,0)');
contactContext.fillStyle=falloff;
contactContext.fillRect(0,0,64,64);
const contactShade=new T.MeshBasicMaterial({map:new T.CanvasTexture(contactCanvas),
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
function addContact(model,width,length){
  const shadow=new T.Mesh(contactPlane,contactShade);
  shadow.scale.set(width,1,length);
  shadow.position.y=.031;
  model.add(shadow);
}
// Keep the animation hierarchy, but submit repeated opaque parts together.
// Only these shared shapes with the plain piece() finish are interchangeable.
function batchActivity(scene,group){
  const shapes=new Set([...hands,cuff,forearmShape,lowerLeg,cube,sphere,distantFace,tire,roundForm,roundedBox,distantTorso,distantSleeve,
    skirt,skirtHem,waistSash,dauraSkirt,dauraHem,hairCap,sleeve,trouserShape,shoeShape,
    distantTrouser,frameTube,suruwalLeg,distantSuruwal,bicycleRim,bicycleTire,roadTire,motorTire,rimLip,wheelDisc,wheelArch,taperedLeg]);
  const paint=new T.MeshStandardMaterial({roughness:.76});
  const batches=new Map(),parts=new WeakMap();
  // Hierarchies animate continuously, but only a model swap, arrival or
  // departure changes which pieces and colours belong in the buffers.
  let changed=true;
  const invalidate=()=>{changed=true;};
  group.addEventListener('childadded',invalidate);
  group.addEventListener('childremoved',invalidate);
  function collect(model){
    const list=[];
    model.traverse(part=>{
      const m=part.material;
      if(!shapes.has(part.geometry)||!part.castShadow||!part.receiveShadow||
        part.children.length||!m.isMeshStandardMaterial||m.roughness!==.76||
        m.map||m.onBeforeCompile!==paint.onBeforeCompile||!part.visible) return;
      let batch=batches.get(part.geometry);
      if(!batch){
        batch={items:[]};
        batches.set(part.geometry,batch);
      }
      part.visible=false;
      list.push({part,batch});
    });
    parts.set(model,list);
    return list;
  }
  // Run once after world matrices are up to date, before either camera renders.
  return ()=>{
    if(changed){
      for(const batch of batches.values()) batch.items.length=0;
      for(const model of group.children){
        for(const {part,batch} of parts.get(model)??collect(model)) batch.items.push(part);
      }
    }
    for(const [shape,batch] of batches){
      const {items}=batch;
      let mesh=batch.mesh;
      if(!mesh||mesh.instanceMatrix.count<items.length){
        if(mesh){scene.remove(mesh);mesh.dispose();}
        const capacity=T.MathUtils.ceilPowerOfTwo(Math.max(16,items.length));
        mesh=batch.mesh=new T.InstancedMesh(shape,paint,capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.setColorAt(0,paint.color);
        mesh.instanceColor.setUsage(T.DynamicDrawUsage);
        mesh.castShadow=mesh.receiveShadow=true;
        mesh.name='Moving actor parts';
        scene.add(mesh);
      }
      mesh.count=items.length;
      mesh.visible=mesh.count>0;
      if(!mesh.visible) continue;
      for(let i=0;i<items.length;i++){
        mesh.setMatrixAt(i,items[i].matrixWorld);
        if(changed) mesh.setColorAt(i,items[i].material.color);
      }
      if(changed) mesh.instanceColor.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
    changed=false;
  };
}

function selectModel(actor,detailed,group,build){
  if(!actor.variant||actor.detailed!==detailed){
    if(actor.variant) group.remove(actor.variant.model);
    const slot=detailed?'close':'simple';
    if(!actor[slot]){
      actor[slot]=build(detailed);
      if(detailed){
        const model=actor[slot].model;
        const wheelbase=model.userData.wheels;
        if(wheelbase?.length===4){
          const span=wheelbase[1].position.z-wheelbase[0].position.z;
          addContact(model,Math.abs(wheelbase[0].position.x)*2.7,span*1.97);
        }else if(wheelbase||actor[slot].pedal) addContact(model,.85,2.16);
        else addContact(model,.81,.95);
      }
    }
    actor.variant=actor[slot];
    actor.detailed=detailed;
  }
  if(actor.variant.model.parent!==group) group.add(actor.variant.model);
  return actor.variant;
}

function createHerd(sites,ground){
  const herd=sites.map((home,index)=>({home,index,pose:{...home},cow:null}));
  function reset(){
    for(const animal of herd){
      Object.assign(animal.pose,animal.home);
      animal.state='graze';
      animal.start=-2;
      animal.until=animal.index%3===0?0:2+Math.random()*9;
      animal.stride=0;
      animal.pace=0;
      animal.graze=1;
    }
  }
  function choosePatch(animal){
    const {home,pose}=animal;
    for(let attempt=0;attempt<12;attempt++){
      const angle=Math.random()*Math.PI*2;
      const distance=2.6+Math.random()*5.6;
      const dx=Math.sin(angle)*distance,dz=Math.cos(angle)*distance;
      const x=pose.x+dx,z=pose.z+dz;
      if(Math.hypot(x-home.x,z-home.z)>15) continue;
      // Reserve space for neighbours and check the whole leg at metre intervals.
      if(herd.some(other=>{
        if(other===animal) return false;
        const end=other.state==='walk'||other.state==='turn'?other.target:other.pose;
        return [other.pose,end].some(p=>{
          const t=T.MathUtils.clamp(((p.x-pose.x)*dx+(p.z-pose.z)*dz)/(distance*distance),0,1);
          return (pose.x+t*dx-p.x)**2+(pose.z+t*dz-p.z)**2<2.2**2;
        });
      })) continue;
      const steps=Math.ceil(distance/.85);
      let sample;
      for(let i=1;i<=steps;i++){
        sample=ground(pose.x+dx*i/steps,pose.z+dz*i/steps);
        if(!sample) break;
      }
      if(sample) return {x,z,y:sample.y,angle:Math.atan2(dx,dz),distance};
    }
    return null;
  }
  function update(animal,time){
    const {pose}=animal;
    if(time>=animal.until){
      if(animal.state==='walk'){
        Object.assign(pose,{x:animal.target.x,y:animal.target.y,z:animal.target.z});
        animal.stride+=animal.target.distance*4.7;
        animal.state='graze';
        animal.until=time+6+Math.random()*12;
      }else if(animal.state==='turn'){
        pose.yaw=animal.target.angle;
        animal.state='walk';
        animal.from={...pose};
        animal.until=time+animal.target.distance/(.65+Math.random()*.36);
      }else{
        animal.target=choosePatch(animal);
        if(animal.target){
          const delta=animal.target.angle-pose.yaw;
          animal.turn=Math.atan2(Math.sin(delta),Math.cos(delta));
          animal.fromYaw=pose.yaw;
          animal.state='turn';
          animal.until=time+1.1+Math.abs(animal.turn)*.68;
        }else animal.until=time+2+Math.random()*3;
      }
      animal.start=time;
    }
    const t=T.MathUtils.clamp((time-animal.start)/(animal.until-animal.start),0,1);
    const blend=t*t*(3-2*t);
    animal.pace=0;
    animal.step=animal.stride;
    animal.graze=0;
    if(animal.state==='walk'){
      const {from,target}=animal;
      pose.x=T.MathUtils.lerp(from.x,target.x,blend);
      pose.z=T.MathUtils.lerp(from.z,target.z,blend);
      pose.y=T.MathUtils.lerp(from.y,target.y,blend);
      animal.pace=4*t*(1-t);
      animal.step+=target.distance*blend*4.7;
    }else if(animal.state==='turn'){
      pose.yaw=animal.fromYaw+animal.turn*blend;
      animal.pace=.34*Math.abs(animal.turn)/Math.PI*Math.sin(Math.PI*t);
      animal.step+=blend*2*Math.PI;
    }else{
      animal.graze=T.MathUtils.smoothstep(time-animal.start,0,1.25)*
        T.MathUtils.smoothstep(animal.until-time,0,1.35);
    }
  }
  reset();
  return {herd,reset,update};
}

export function createBazarActivity({scene,roadPose,trafficRoute,bridgeLength,boatTrips,boatWakes=[],boatWakeStrengths=[],meadowCows,meadowGround,heightAt,stalls,townContains}){
  const group=new T.Group();
  group.name='Chisapani Bazar activity';
  scene.add(group);
  const refreshParts=batchActivity(scene,group);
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
  const cattle=createHerd(meadowCows,meadowGround);
  const boatActors=boatTrips.map((trip,index)=>({...trip,index,model:null,riders:[]}));
  const extraBoats=new Map();
  const boatPoint=new T.Vector2();
  const boatTangent=new T.Vector2();
  const boatPose={x:0,y:0,z:0};
  const wakeCandidates=[];
  const vehicleColors=[0x38756a,0x9b3730,0xb8b8ad,0x7e884e,0x4a6c8a,0xc0a373,0x806051];
  const frustum=new T.Frustum(),mirrorFrustum=new T.Frustum();
  let mirrorsActive=false;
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
      (frustum.intersectsSphere(activationArea)||(mirrorsActive&&
        camera.position.distanceToSquared(activationArea.center)<130**2&&mirrorFrustum.intersectsSphere(activationArea)));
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
  // Sit both axles on the local road grade, including the bridge approaches.
  function fitAxles(model,wheels,station,direction,lateral,path,street){
    const back=wheels[0].position.z,front=wheels[1].position.z;
    const a=path(station+direction*back,lateral,street);
    const b=path(station+direction*front,lateral,street);
    const grade=a&&b?(b.y-a.y)/(front-back):0;
    model.rotation.order='YXZ';
    model.rotation.x=-Math.atan(grade);
    if(a&&b) model.position.y=a.y-grade*back;
  }
  const routeLength=trafficRoute.end-trafficRoute.start;
  populate('sparse');
  return {
    startSession(density,seconds){
      sessionSeed=Math.floor(Math.random()*2**32);
      sessionStart=seconds;
      cattle.reset();
      populate(density);
    },
    setDensity:populate,
    refreshParts,
    update(seconds,camera,vehicleSounds,rear,encounter){
      mirrorsActive=!!rear;
      if(rear){
        rear.updateMatrixWorld();
        mirrorFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(rear.projectionMatrix,rear.matrixWorldInverse));
      }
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
          fitAxles(model,model.userData.wheels,station,direction,-direction*1.78,trafficRoute.pose);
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
        const {model,wheels,pedal}=selectModel(cycle,detailed,group,close=>motorcycle
          ?{model:makeVehicle('motorcycle',color,close)}:makeBicycle(color,index,close));
        applyPose(model,pose,direction);
        const rolling=wheels??model.userData.wheels;
        fitAxles(model,rolling,station,direction,-direction*(motorcycle?.79:.43),roadPose,street);
        for(const wheel of rolling) wheel.rotation.x=travel/(model.userData.wheelRadius??.344);
        if(pedal) pedal(travel*1.45);
      }
      for(const animal of cattle.herd){
        cattle.update(animal,seconds);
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
        const {pose,pace,step,graze}=animal;
        pose.y=heightAt(pose.x,pose.z);
        applyPose(model,pose,1);
        for(const {leg,knee,phase} of legs){
          leg.rotation.x=Math.sin(step+phase)*.24*pace;
          knee.rotation.x=Math.max(0,Math.cos(step+phase))*.29*pace;
        }
        const rhythm=seconds*(2.8+.12*(animal.index%5))+animal.index;
        head.position.y=1.12-.23*graze;
        head.rotation.x=.10+1.15*graze+.035*(graze*Math.sin(rhythm)+pace*Math.sin(step));
        head.rotation.y=(.10+.11*graze)*Math.sin(seconds*.67+animal.index);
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
        if(encounter?.(walker)) walker.greetedAt=seconds;
        applyPose(person.model,walker.pose,walker.direction);
        const phase=seconds*(6.1+walker.pace*.87)+walker.index*1.3;
        const swing=Math.sin(phase);
        person.model.rotation.z=.021*swing;
        person.model.rotation.y+=.047*swing;
        person.head.rotation.y=.19*Math.sin(seconds*.83+walker.index)-.047*swing;
        person.head.rotation.x=.043+.021*Math.cos(phase*2);
        const greetingAge=seconds-walker.greetedAt;
        if(greetingAge>0&&greetingAge<1.5){
          const bearing=Math.atan2(camera.position.x-walker.pose.x,camera.position.z-walker.pose.z);
          const turn=Math.sin(bearing-person.model.rotation.y);
          person.head.rotation.y+=.78*turn*Math.sin(Math.PI*greetingAge/1.5);
          person.head.rotation.x+=.23*Math.sin(Math.PI*Math.min(1,greetingAge/.65));
        }
        for(const limb of person.limbs){
          limb.leg.rotation.x=limb.side*swing*(walker.outfit?.19:.35);
          if(limb.knee) limb.knee.rotation.x=.56*Math.max(0,limb.side*Math.cos(phase));
          limb.arm.rotation.x=-limb.side*swing*(limb.bag?.12:.28);
          if(limb.elbow) limb.elbow.rotation.x=-.17+.09*limb.side*swing;
          if(limb.bag) limb.bag.rotation.x=-limb.arm.rotation.x*.82-(limb.elbow?.rotation.x??0);
        }
      }
      for(const vendor of vendors){
        const person=showPerson(vendor,inView(vendor.pose,camera),camera);
        if(!person) continue;
        applyPose(person.model,vendor.pose,1);
        const gesture=Math.sin(seconds*1.9+(vendor.index-2)*1.7)*.11;
        person.head.rotation.y=gesture*2.1;
        person.head.rotation.x=.13-gesture;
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
