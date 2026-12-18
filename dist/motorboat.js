import {finish} from './surface-detail.js';
import * as T from 'three';

const shapeStations=[
  [0,-3.08,.68],[.41,-2.68,.55],[.72,-2.1,.44],[.93,-1.28,.37],
  [1.03,-.27,.35],[1.04,.81,.36],[.98,1.80,.41],[.81,2.63,.47]
];

function makeTimberTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  let seed=1937;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  ctx.fillStyle='#ae8659';
  ctx.fillRect(0,0,512,256);
  for(let i=0;i<1000;i++){
    const y=random()*256;
    const start=random()*580-70;
    const length=25+random()*255;
    const bend=random()*7-3.5;
    ctx.strokeStyle=random()>.48?'#4e321d':'#edd1a1';
    ctx.globalAlpha=.035+random()*.18;
    ctx.lineWidth=.4+random()*.85;
    ctx.beginPath();
    ctx.moveTo(start,y);
    ctx.bezierCurveTo(start+length*.26,y+bend,start+length*.71,y-bend,start+length,y);
    ctx.stroke();
  }
  for(const [x,y,radius] of [[101,68,22],[336,186,29]]){
    ctx.strokeStyle='#49301d';
    ctx.globalAlpha=.18;
    for(let ring=1;ring<=4;ring++){
      ctx.beginPath();
      ctx.ellipse(x,y,radius*ring*.32,ring*1.45,.06,0,Math.PI*2);
      ctx.stroke();
    }
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function createBoat(){
  const boat=new T.Group();
  const timber=makeTimberTexture();
  function material(color,options={}){
    return new T.MeshStandardMaterial({color,roughness:.88,...options});
  }
  const hull=finish(material(0x2d665b,{roughness:.76,side:T.DoubleSide}),'paint',true);
  const stripe=finish(material(0x23453f,{side:T.DoubleSide}),'paint',true);
  const inside=material(0xc79c66,{map:timber,side:T.DoubleSide});
  const floorWood=material(0x98856b,{map:timber});
  const trim=material(0x7c5839,{map:timber});
  const metal=material(0x4e5352,{metalness:.38,roughness:.48});
  const motor=finish(material(0x31383b,{metalness:.26,roughness:.55}),'metal',true);
  const rope=material(0xbda785);
  function addMesh(geometry,surface){
    const mesh=new T.Mesh(geometry,surface);
    mesh.receiveShadow=true;
    boat.add(mesh);
    return mesh;
  }
  function block(surface,x,y,z,w,h,d){
    const mesh=addMesh(new T.BoxGeometry(w,h,d),surface);
    mesh.position.set(x,y,z);
    return mesh;
  }
  function tube(points,radius,surface,closed=false){
    const curve=new T.CatmullRomCurve3(points,closed);
    return addMesh(new T.TubeGeometry(curve,Math.max(14,points.length*4),radius,6,closed),surface);
  }

  const starboard=new T.CatmullRomCurve3(shapeStations.map(([x,z,y])=>new T.Vector3(x,y,z)));
  const lip=starboard.getPoints(32);
  const rim=[...lip,...lip.slice(1).reverse().map(({x,y,z})=>new T.Vector3(-x,y,z))];
  tube(rim,.049,trim,true);
  function shell(profile,surface,inset=0){
    const vertices=[],uvs=[],indices=[];
    for(let i=0;i<=rim.length;i++){
      const p=rim[i%rim.length];
      for(let j=0;j<profile.length;j++){
        const [width,height,length,rise]=profile[j];
        vertices.push(p.x*width*(1-inset),height+(p.y-.35)*rise,p.z*length*(1-inset));
        uvs.push(i/rim.length,j/(profile.length-1));
        if(i===0||j===0) continue;
        const b=i*profile.length+j;
        const a=b-profile.length;
        indices.push(a-1,b-1,a,a,b-1,b);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    addMesh(geometry,surface);
  }
  shell([[1,.35,1,1],[.98,.14,.98,.69],[.86,-.23,.90,.50],[.61,-.46,.79,.31]],hull);
  shell([[.981,.152,.981,.69],[.971,.105,.970,.67]],stripe);
  const lining=[[1,.34,1,1],[.94,.13,.97,.69],[.78,-.25,.89,.47]];
  shell(lining,inside,.028);

  // Fit the floorboards to the bottom outline, with narrow seams between boards.
  const floorHeight=.105;
  const innerFloor=rim.map(p=>{
    const rise=p.y-.35;
    const top=lining[1],bottom=lining[2];
    const fraction=(top[1]+rise*top[3]-floorHeight)/
      (top[1]-bottom[1]+rise*(top[3]-bottom[3]));
    const width=T.MathUtils.lerp(top[0],bottom[0],fraction)*.977;
    const length=T.MathUtils.lerp(top[2],bottom[2],fraction)*.977;
    return new T.Vector2(p.x*width,-p.z*length);
  });
  const floorGeometry=new T.ShapeGeometry(new T.Shape(innerFloor));
  const floorUV=floorGeometry.attributes.uv;
  const floorPosition=floorGeometry.attributes.position;
  for(let i=0;i<floorUV.count;i++){
    floorUV.setXY(i,(floorPosition.getY(i)+3)/6,(floorPosition.getX(i)+.8)/1.6);
  }
  const deck=addMesh(floorGeometry,floorWood);
  deck.rotation.x=-Math.PI/2;
  deck.position.y=floorHeight;
  for(const x of [-.54,-.27,0,.27,.54]){
    const length=4.27-Math.abs(x)*1.3;
    block(trim,x,.109,.18,.008,.008,length);
  }
  for(const z of [-1.05,.61,1.92]){
    const halfWidth=.88-Math.max(0,Math.abs(z)-1.45)*.10;
    block(inside,0,.27,z,halfWidth*2,.085,.27);
    for(const side of [-1,1]){
      const x=side*(halfWidth-.08);
      block(trim,x,.14,z,.075,.22,.14);
      for(const dz of [-.086,.086]){
        const fastener=addMesh(new T.CylinderGeometry(.016,.016,.006,8),metal);
        fastener.position.set(x,.315,z+dz);
      }
    }
  }

  for(const z of [-1.65,-.43,.87,1.63]){
    const reach=z<-1.3?.76:.92;
    for(const side of [-1,1]){
      tube([
        new T.Vector3(side*reach*.75,.03,z),
        new T.Vector3(side*reach*.92,.16,z),
        new T.Vector3(side*reach,.34,z)
      ],.026,trim);
    }
  }
  block(metal,0,.49,-2.58,.29,.044,.085);
  const coil=[];
  for(let i=0;i<=60;i++){
    const angle=i*.31,radius=.046+angle*.007;
    coil.push(new T.Vector3(.13+Math.cos(angle)*radius,.121+i*.00025,-1.77+Math.sin(angle)*radius));
  }
  tube(coil,.012,rope);

  block(trim,0,.31,2.60,1.36,.43,.082);
  block(motor,0,.63,2.73,.40,.28,.36);
  block(metal,0,.26,2.79,.13,.59,.13);
  const tiller=block(motor,.18,.57,2.37,.066,.065,.63);
  tiller.rotation.y=-.31;
  return boat;
}
