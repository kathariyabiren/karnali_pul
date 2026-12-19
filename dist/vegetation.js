import * as T from 'three';
import {addCloudShadows} from './landscape.js?v=stable-flight';

const cellSize=120;
const detailDistance=200;
const up=new T.Vector3(0,1,0);

// A shared cutout for the outer foliage. Draw once, with gaps between
// sprays of leaves and a white corner for the untextured wood.
function leafSpray(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  let seed=712;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<85;i++){
    const angle=i*2.4,r=97*Math.sqrt(random());
    const x=128+r*Math.cos(angle),y=128+r*Math.sin(angle);
    const tone=135+random()*85;
    for(let j=0;j<39;j++){
      const a=random()*Math.PI*2,d=random()*23;
      const value=Math.round(tone+random()*38);
      ctx.fillStyle='rgb('+value+','+value+','+value+')';
      ctx.beginPath();
      ctx.ellipse(x+d*Math.cos(a),y+d*Math.sin(a),3+random()*5,2+random()*2,a,0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.fillStyle='white';
  ctx.fillRect(0,0,6,6);
  // Keep clear pixels light so mipmaps don't create dark outlines.
  const pixels=ctx.getImageData(0,0,256,256).data;
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]===0) pixels[i]=pixels[i+1]=pixels[i+2]=205;
  }
  const map=new T.DataTexture(new Uint8Array(pixels.buffer),256,256);
  map.flipY=true;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  return map;
}

function makeTemplate(kind,detailed){
  const positions=[],normals=[],colors=[],uv=[];
  const palette=[
    [0x23361e,0x4a6030,0x686a43],
    [0x253a23,0x506844,0x615343],
    [0x334526,0x617447,0x67553f],
    [0x33452b,0x647847,0x695541]
  ];
  const [shade,sunlit,bark]=palette[kind].map(hex=>new T.Color(hex));
  const crown=detailed?new T.PlaneGeometry():new T.IcosahedronGeometry(1,0);
  const branch=new T.CylinderGeometry(.48,1,1,detailed?6:5,1,true);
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
      if(detailed){
        if(canopy){
          uv.push(.03+.94*geometry.attributes.uv.getX(vertex),.03+.94*geometry.attributes.uv.getY(vertex));
          n.set(v.x,v.y-.48,v.z).normalize();
        }else uv.push(.01,.99);
      }
      positions.push(v.x,v.y,v.z);
      normals.push(n.x,n.y,n.z);
      if(canopy){
        const light=T.MathUtils.clamp(.15+n.y*.17+v.y*.64,0,1);
        color.copy(shade).lerp(tint,light).multiplyScalar(detailed?1.65:1);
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

  // The same branch centres define both levels, including the open
  // underside and the taller, off-centre leader.
  const shrub=kind===2,tall=kind===1;
  const spread=[.32,.245,.39,.34][kind];
  const fork=new T.Vector3(.016,shrub?.12:tall?.44:.31,-.012);
  const leader=new T.Vector3(-.048,shrub?.68:.81,.024);
  addBranch(new T.Vector3(0,-.07,0),detailed?fork:leader,shrub?.022:.029);
  for(let i=0;i<5;i++){
    const angle=i*2.4+kind;
    const reach=spread*(.49+.17*Math.sin(i*4+kind));
    const tip=i===4?leader:new T.Vector3(Math.cos(angle)*reach,
      fork.y+(tall?.19:shrub?.26:.24)+i*.058,Math.sin(angle)*reach);
    if(detailed){
      addBranch(fork,tip,i===4?.018:.012);
      for(let j=0;j<5;j++){
        const a=angle+j*2.4;
        const center=tip.clone().add(new T.Vector3(.09*Math.cos(a),.035*Math.sin(j*4),.09*Math.sin(a)));
        orientation.setFromEuler(new T.Euler(j===4?-1.36:-.18-.22*j,a,.4*Math.sin(a),'YXZ'));
        append(crown,center,new T.Vector3(spread*1.32,.36+.06*Math.cos(a),1),orientation,sunlit,true);
      }
    }else{
      orientation.setFromAxisAngle(up,angle);
      append(crown,tip,new T.Vector3(spread*.76,.165,spread*.62),orientation,sunlit,true);
    }
  }

  const tree=new T.BufferGeometry();
  tree.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  tree.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  tree.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(detailed) tree.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  crown.dispose();
  branch.dispose();
  return tree;
}

export function addVegetation({scene,atFooting,sampleGround,random,skyUniforms,plantings,regionalTrees,nearVerge}){
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.93});
  const foliage=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,
    side:T.DoubleSide,map:leafSpray(),alphaTest:.28,alphaToCoverage:true});
  addCloudShadows(surface,skyUniforms);
  addCloudShadows(foliage,skyUniforms);
  const templates=Array.from({length:4},(_,kind)=>[makeTemplate(kind,false),makeTemplate(kind,true)]);
  const tiles=new Map();
  function addPlant(kind,plant,regional=false){
    const {x,y,z,height}=plant;
    if(atFooting(x,z)) return;
    const span=regional?420:cellSize;
    const tileX=Math.floor(x/span), tileZ=Math.floor(z/span);
    const key=(regional?'regional:':'')+tileX+','+tileZ;
    if(!tiles.has(key)){
      tiles.set(key,{x:(tileX+.5)*span,z:(tileZ+.5)*span,
        plants:regional?[[]]:templates.map(()=>[]),meshes:[],heightSum:0,count:0,regional});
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
      angle:random()*Math.PI*2,width:.72+random()*.55,brightness:.76+random()*.33};
    if(nearVerge(x,z,16)) continue;
    addPlant(kind,plant);
  }
  for(const {kind,...plant} of plantings) addPlant(kind,plant);
  for(const plant of regionalTrees) addPlant(0,plant,true);

  const dummy=new T.Object3D();
  const tint=new T.Color();
  for(const tile of tiles.values()){
    tile.plants.forEach((plants,kind)=>{
      if(plants.length===0) return;
      const levels=templates[kind];
      const meshes=levels.map((template,index)=>{
        const mesh=new T.InstancedMesh(template,index?foliage:surface,plants.length);
        for(let i=0;i<plants.length;i++){
          // Reverse one list so complementary instance counts draw each
          // tree once as detail advances gradually through a group.
          const plant=plants[index?i:plants.length-1-i];
          dummy.position.set(plant.x,plant.y,plant.z);
          dummy.rotation.y=plant.angle;
          dummy.scale.set(plant.height*plant.width,plant.height,plant.height*plant.width);
          dummy.updateMatrix();
          mesh.setMatrixAt(i,dummy.matrix);
          const warmth=.075*Math.sin(plant.x*.74+plant.z*.51);
          tint.setRGB(1+warmth,1,1-warmth).multiplyScalar(plant.brightness);
          mesh.setColorAt(i,tint);
        }
        mesh.computeBoundingSphere();
        mesh.receiveShadow=true;
        mesh.castShadow=kind===3||index===1;
        if(tile.regional) mesh.name='Downstream canopy tile';
        mesh.visible=index===0;
        scene.add(mesh);
        return mesh;
      });
      tile.meshes.push({levels:meshes,total:plants.length});
    });
    tile.y=tile.heightSum/tile.count;
    tile.phase=0;
    // Offset sparse groups so single-tree tiles do not all switch together.
    tile.shift=18*Math.sin(tile.x*.31+tile.z*.57);
    tile.plants=null;
  }
  return cameraPosition=>{
    const {x,y,z}=cameraPosition;
    for(const tile of tiles.values()){
      const distanceSq=(x-tile.x)**2+(z-tile.z)**2+(y-tile.y)**2;
      const middle=(tile.regional?305:detailDistance+25)+tile.shift;
      const band=tile.regional?135:70;
      if(tile.phase===0&&distanceSq>(middle+band)**2) continue;
      // A small dead band prevents oscillation when hovering at a boundary.
      const target=1-T.MathUtils.smoothstep(Math.sqrt(distanceSq),middle-band,middle+band);
      const phase=target===0||target===1?target:T.MathUtils.clamp(tile.phase,target-.035,target+.035);
      if(phase===tile.phase) continue;
      tile.phase=phase;
      for(const {levels:[far,near],total} of tile.meshes){
        near.count=Math.round(total*phase);
        far.count=total-near.count;
        near.visible=near.count>0;
        far.visible=far.count>0;
      }
    }
  };
}
