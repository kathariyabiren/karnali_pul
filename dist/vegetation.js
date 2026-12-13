import * as T from 'three';
import {addCloudShadows} from './landscape.js?v=aerial-and-steel';

const cellSize=120;
const detailDistance=200;
const up=new T.Vector3(0,1,0);

// One mipmapped spray shared by every close tree. The left margin is solid
// white for the trunk and the shaded interior of the canopy.
function foliageAtlas(){
  const canvas=document.createElement('canvas');
  canvas.width=256; canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,8,256);
  let seed=91;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function twig(x,y,dx,dy,count){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);
    ctx.lineWidth=1.8;ctx.strokeStyle='#a19b77';ctx.stroke();
    for(let j=1;j<=count;j++){
      const t=j/(count+1);
      for(const side of [-1,1]){
        const angle=Math.atan2(dy,dx)+side*(.52+rand()*.58);
        const length=9+rand()*9, width=length*.24;
        ctx.save();ctx.translate(x+t*dx,y+t*dy);ctx.rotate(angle);
        ctx.beginPath();ctx.moveTo(0,0);
        ctx.quadraticCurveTo(length*.45,-width*1.7,length,0);
        ctx.quadraticCurveTo(length*.52,width*1.5,0,0);
        ctx.fillStyle=['#e2e6c9','#c9cfaf','#f3f2d5','#b1bea3'][Math.floor(rand()*4)];
        ctx.fill();ctx.restore();
      }
    }
  }
  twig(131,248,4,-221,16);
  for(let i=0;i<8;i++){
    const t=i/8;
    for(const side of [-1,1]) twig(131+4*t,225-184*t+rand()*8,
      side*(85-55*t+rand()*12),-55+rand()*14,7-Math.floor(t*3));
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function makeTemplate(kind,detailed,roadsideStyle=-1,regional=false){
  const positions=[],normals=[],colors=[],uvs=[];
  let seed=173+kind*389+Math.max(0,roadsideStyle)*227;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const palette=[
    [0x23361e,0x4a6030,0x686a43],
    [0x253a23,0x506844,0x615343],
    [0x334526,0x617447,0x67553f],
    [0x33452b,0x647847,0x695541]
  ];
  const [shade,sunlit,bark]=palette[kind].map(hex=>new T.Color(hex));
  const riverTree=kind===3;
  const crown=riverTree&&roadsideStyle<0?new T.SphereGeometry(1,detailed?16:10,detailed?10:7)
    :new T.IcosahedronGeometry(1,detailed?1:0);
  if(detailed||(riverTree&&roadsideStyle<0)){
    const positions=crown.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const scale=1+.11*Math.sin(5*x+3*y)*Math.cos(4*z-2*y)+.045*Math.sin(10*z+4*x);
      positions.setXYZ(i,x*scale,y*scale,z*scale);
    }
  }
  const branch=new T.CylinderGeometry(.55,1,1,detailed?6:4,1);
  const spray=new T.PlaneGeometry(1,1);
  const sprayUV=spray.attributes.uv;
  const transform=new T.Matrix4(),normalMatrix=new T.Matrix3();
  const v=new T.Vector3(), n=new T.Vector3();
  const orientation=new T.Quaternion();
  const color=new T.Color();
  function append(geometry,center,scale,rotation,tint,canopy){
    transform.compose(center,rotation,scale);
    normalMatrix.getNormalMatrix(transform);
    const p=geometry.attributes.position, normal=geometry.attributes.normal;
    const index=geometry.index;
    for(let i=0;i<(index?.count??p.count);i++){
      const vertex=index?index.getX(i):i;
      v.fromBufferAttribute(p,vertex).applyMatrix4(transform);
      n.fromBufferAttribute(normal,vertex).applyNormalMatrix(normalMatrix);
      positions.push(v.x,v.y,v.z);
      if(geometry===spray) uvs.push(.05+.95*sprayUV.getX(vertex),sprayUV.getY(vertex));
      else uvs.push(.014,.5);
      normals.push(n.x,n.y,n.z);
      if(canopy){
        const mottling=detailed?.10*Math.sin(27*v.x+11*v.y)*Math.cos(19*v.z-13*v.y):0;
        const light=T.MathUtils.clamp(.24+n.y*.27+v.y*.42+mottling,0,1);
        color.copy(shade).lerp(tint,light);
      }else{
        color.copy(tint).multiplyScalar(.80+.20*Math.abs(n.x));
      }
      colors.push(color.r,color.g,color.b);
    }
  }
  function addBranch(start,end,radius){
    const direction=end.clone().sub(start);
    const length=direction.length();
    const rotation=new T.Quaternion().setFromUnitVectors(up,direction.normalize());
    append(branch,start.clone().lerp(end,.5),new T.Vector3(radius,length,radius),rotation,bark,false);
  }

  const shrub=kind===2, tall=kind===1, broad=kind===3;
  const spread=shrub?.38:tall?.24:broad?.37:.31;
  const fork=new T.Vector3(.012,shrub?.18:tall?.44:.32,-.014);
  const leader=new T.Vector3(tall?.028:-.044,.86,.025);
  if(!regional||detailed){
    addBranch(new T.Vector3(0,-.065,0),fork,shrub?.024:.037);
    if(detailed) addBranch(fork,leader,.024);
  }
  // Branches emerge at staggered heights and carry tapered fans of foliage.
  // Use the same scaffold at both distances so each tree retains its habit.
  const limbs=regional&&!detailed?3:shrub?6:8;
  for(let i=0;i<limbs;i++){
    const level=i/(limbs-1);
    const angle=i*2.39996+.36*Math.sin(i*7.3+kind);
    const profile=tall?1-.82*level:Math.sqrt(1-level*level)*(.76+.25*Math.sin(level*Math.PI));
    const reach=spread*profile*(.87+.13*Math.cos(i*5.3));
    const origin=fork.clone().lerp(leader,level*.84);
    const tip=new T.Vector3(origin.x+Math.cos(angle)*reach,
      (shrub?.36:tall?.58:.53)+level*(shrub?.36:.34)+.035*Math.sin(i*4),
      origin.z+Math.sin(angle)*reach);
    const bend=origin.clone().lerp(tip,.51);bend.y-=.04;
    if(detailed){
      addBranch(origin,bend,.019*(1-.48*level));
      addBranch(bend,tip,.011*(1-.45*level));
    }
    const width=spread*(.58-.14*level);
    const height=width*(tall?1.2:.82);
    orientation.setFromAxisAngle(up,angle);
    if(!detailed){
      append(crown,tip,new T.Vector3(width,height,width*.92),orientation,sunlit,true);
      continue;
    }
    if(roadsideStyle<0){
      append(crown,tip,new T.Vector3(width*.75,height*.75,width*.69),orientation,sunlit,true);
    }
    const fans=roadsideStyle>=0?64:16;
    for(let j=0;j<fans;j++){
      const az=j*2.39996+angle+random()*.36;
      const rise=(j+.5)/fans*1.85-.85;
      const radial=Math.sqrt(1-rise*rise)*(.60+.40*random());
      const point=new T.Vector3(tip.x+width*radial*Math.cos(az),tip.y+height*rise,
        tip.z+width*.92*radial*Math.sin(az));
      orientation.setFromEuler(new T.Euler(-.48-random()*.75,az,random()*.9-.45,'YXZ'));
      append(spray,point,new T.Vector3(width*1.40,height*1.68,1),orientation,sunlit,true);
    }
  }

  const tree=new T.BufferGeometry();
  tree.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  tree.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  tree.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  tree.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  crown.dispose();
  branch.dispose();
  spray.dispose();
  return tree;
}

export function addVegetation({scene,sampleGround,random,skyUniforms,plantings,regionalTrees}){
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
  addCloudShadows(surface,skyUniforms);
  const foliage=new T.MeshStandardMaterial({map:foliageAtlas(),alphaTest:.34,vertexColors:true,
    roughness:.93,side:T.DoubleSide});
  addCloudShadows(foliage,skyUniforms);
  // The near and far variants share crown colours and placement.
  const templates=Array.from({length:4},(_,kind)=>[makeTemplate(kind,false),makeTemplate(kind,true)]);
  const regionalTemplates=[makeTemplate(0,false,-1,true),templates[0][1]];
  const roadsideTemplates=[0,1,2].map(style=>makeTemplate(style===1?1:3,true,style));
  const roadsideTrees=[];
  const hiddenMatrix=new T.Matrix4().makeScale(.00001,.00001,.00001).setPosition(0,-10000,0);
  const tiles=new Map();
  function addPlant(kind,plant,regional=false){
    const {x,y,z,height}=plant;
    const span=regional?420:cellSize;
    const tileX=Math.floor(x/span), tileZ=Math.floor(z/span);
    const key=(regional?'regional:':'')+tileX+','+tileZ;
    if(!tiles.has(key)){
      tiles.set(key,{x:(tileX+.5)*span,z:(tileZ+.5)*span,
        plants:regional?[[]]:templates.map(()=>[]),meshes:[],heightSum:0,count:0,near:false,regional});
    }
    const tile=tiles.get(key);
    tile.heightSum+=y+height*.5;
    tile.count++;
    tile.plants[kind].push(plant);
  }
  for(let i=0;i<66000;i++){
    const x=(random()-.5)*3100, z=(random()-.5)*3350;
    const ground=sampleGround(x,z);
    if(!ground) continue;
    const grove=.60+.23*Math.sin(x*.041+Math.sin(z*.028)*1.8)
      +.16*Math.cos(z*.062-x*.024);
    if(random()>grove+ground.cover*.36) continue;
    const kind=ground.shrub||random()<.24?2:random()<.47?1:0;
    const height=kind===2?1.15+random()*2.3:4.0+random()*6.5;
    const plant={x,y:ground.y,z,height,
      angle:random()*Math.PI*2,width:.72+random()*.55,brightness:.76+random()*.33,
      roadside:kind!==2&&ground.roadside};
    if(plantings.some(tree=>(tree.x-x)**2+(tree.z-z)**2<16)) continue;
    addPlant(kind,plant);
  }
  for(const {kind,...plant} of plantings) addPlant(kind,plant);
  for(const plant of regionalTrees) addPlant(0,plant,true);

  const dummy=new T.Object3D();
  const tint=new T.Color();
  for(const tile of tiles.values()){
    tile.plants.forEach((plants,kind)=>{
      if(plants.length===0) return;
      const levels=tile.regional?regionalTemplates:templates[kind];
      const meshes=levels.map((template,index)=>{
        const mesh=new T.InstancedMesh(template,index===0?surface:foliage,plants.length);
        for(let i=0;i<plants.length;i++){
          const plant=plants[i];
          dummy.position.set(plant.x,plant.y,plant.z);
          dummy.rotation.y=plant.angle;
          dummy.scale.set(plant.height*plant.width,plant.height,plant.height*plant.width);
          dummy.updateMatrix();
          mesh.setMatrixAt(i,dummy.matrix);
          mesh.setColorAt(i,tint.setScalar(plant.brightness));
        }
        mesh.computeBoundingSphere();
        mesh.receiveShadow=true;
        mesh.castShadow=kind===3;
        if(tile.regional) mesh.name='Downstream canopy tile';
        mesh.visible=index===0;
        scene.add(mesh);
        return mesh;
      });
      tile.meshes.push(meshes);
      plants.forEach((plant,index)=>{
        if(!plant.roadside) return;
        const matrix=new T.Matrix4();
        meshes[0].getMatrixAt(index,matrix);
        roadsideTrees.push({plant,index,matrix,meshes,detail:null,near:false});
      });
    });
    tile.y=tile.heightSum/tile.count;
    tile.plants=null;
  }
  return cameraPosition=>{
    const {x,y,z}=cameraPosition;
    for(const tree of roadsideTrees){
      const {plant,index,matrix,meshes}=tree;
      const threshold=tree.near?46:39;
      const near=(x-plant.x)**2+(y-plant.y-plant.height*.5)**2+(z-plant.z)**2<threshold**2;
      if(near===tree.near) continue;
      tree.near=near;
      for(const mesh of meshes){
        mesh.setMatrixAt(index,near?hiddenMatrix:matrix);
        mesh.instanceMatrix.needsUpdate=true;
      }
      if(near){
        if(!tree.detail){
          const style=Math.abs(Math.round(plant.x*17+plant.z*9))%roadsideTemplates.length;
          const detail=new T.Mesh(roadsideTemplates[style],foliage);
          detail.name='Detailed roadside tree';
          detail.matrix.copy(matrix);
          detail.matrixAutoUpdate=false;
          detail.castShadow=detail.receiveShadow=true;
          tree.detail=detail;
        }
        scene.add(tree.detail);
      }else scene.remove(tree.detail);
    }
    for(const tile of tiles.values()){
      const threshold=(tile.regional?280:detailDistance)+(tile.near?55:0);
      const nearby=(x-tile.x)**2+(z-tile.z)**2+(y-tile.y)**2<threshold*threshold;
      if(nearby===tile.near) continue;
      tile.near=nearby;
      for(const [far,near] of tile.meshes){
        far.visible=!nearby;
        near.visible=nearby;
      }
    }
  };
}
