import * as T from 'three';
import {addCloudShadows} from './landscape.js?v=aerial-and-steel';

const cellSize=120;
const detailDistance=200;
const up=new T.Vector3(0,1,0);

function makeTemplate(kind,detailed){
  const positions=[],normals=[],colors=[];
  let seed=173+kind*389;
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
  const crown=riverTree?new T.SphereGeometry(1,detailed?16:10,detailed?10:7)
    :new T.IcosahedronGeometry(1,detailed?1:0);
  if(riverTree){
    const positions=crown.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const scale=1+.11*Math.sin(5*x+3*y)*Math.cos(4*z-2*y)+.045*Math.sin(10*z+4*x);
      positions.setXYZ(i,x*scale,y*scale,z*scale);
    }
  }
  const branch=new T.CylinderGeometry(.55,1,1,detailed?6:4,1);
  const leaf=new T.BufferGeometry();
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-1, -1,0,0, 0,.16,0, -1,0,0, 0,0,1, 0,.16,0,
    0,0,1, 1,0,0, 0,.16,0, 1,0,0, 0,0,-1, 0,.16,0
  ],3));
  leaf.computeVertexNormals();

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
      normals.push(n.x,n.y,n.z);
      if(canopy){
        const light=T.MathUtils.clamp(.24+n.y*.27+v.y*.42,0,1);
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

  // Templates have a one-metre reference height and are scaled per plant.
  if(riverTree){
    // A single continuous crown keeps the silhouette readable from the bridge.
    const fork=new T.Vector3(.02,.34,-.014);
    addBranch(new T.Vector3(0,-.10,0),fork,.042);
    addBranch(fork,new T.Vector3(.06,.67,.02),.029);
    if(detailed) addBranch(fork,new T.Vector3(-.14,.57,.02),.02);
    append(crown,new T.Vector3(.026,.65,-.015),
      new T.Vector3(.38,.34,.33),orientation,sunlit,true);
  }else{
    const shrubby=kind===2;
    const tall=kind===1;
    const stemHeight=shrubby?.56:.76;
    const fork=new T.Vector3(.018,stemHeight*.58,-.017);
    const tip=new T.Vector3(.044,stemHeight,.012);
    if(detailed){
      addBranch(new T.Vector3(0,-.12,0),fork,shrubby?.024:.035);
      addBranch(fork,tip,shrubby?.016:.024);
    }
    const lobes=shrubby?6:9;
    const spread=shrubby?.48:tall?.25:.39;
    const canopyBase=shrubby?.34:tall?.64:.60;
    const lobesAt=[];
    for(let lobe=0;lobe<lobes;lobe++){
      const angle=lobe*2.39996+random()*.55;
      const reach=lobe===0?0:spread*(.32+random()*.45);
      const center=new T.Vector3(
        Math.cos(angle)*reach,
        canopyBase+(lobe===0?.19:random()*.19),
        Math.sin(angle)*reach
      );
      const width=(.14+random()*.10)*(tall?.84:1);
      const height=width*(tall?1.25:shrubby?.75:.92);
      orientation.setFromAxisAngle(up,angle);
      append(crown,center,new T.Vector3(width,height,width*(.80+random()*.23)),orientation,sunlit,true);
      lobesAt.push({center,width,height});
      if(detailed&&lobe>0&&lobe%2===0){
        const joint=fork.clone().lerp(center,.63);
        joint.y-=.06;
        addBranch(fork,joint,shrubby?.013:.019);
        addBranch(joint,center,.010);
      }
    }

    if(detailed){
      for(const {center,width,height} of lobesAt){
        for(let spray=0;spray<10;spray++){
          const angle=random()*Math.PI*2, y=random()*1.65-.55;
          const radius=Math.sqrt(1-y*y*.75);
          const point=new T.Vector3(center.x+Math.cos(angle)*width*radius,
            center.y+y*height,center.z+Math.sin(angle)*width*radius);
          orientation.setFromEuler(new T.Euler((random()-.5)*1.4,angle,(random()-.5)*1.3));
          const size=.032+random()*.040;
          append(leaf,point,new T.Vector3(size,1,size*.64),orientation,sunlit,true);
        }
      }
    }
  }

  const tree=new T.BufferGeometry();
  tree.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  tree.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  tree.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  crown.dispose();
  branch.dispose();
  leaf.dispose();
  return tree;
}

export function addVegetation({scene,sampleGround,random,skyUniforms,plantings}){
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
  addCloudShadows(surface,skyUniforms);
  // The near and far variants share crown colours and placement.
  const templates=Array.from({length:4},(_,kind)=>[makeTemplate(kind,false),makeTemplate(kind,true)]);
  const tiles=new Map();
  function addPlant(kind,plant){
    const {x,y,z,height}=plant;
    const tileX=Math.floor(x/cellSize), tileZ=Math.floor(z/cellSize);
    const key=tileX+','+tileZ;
    if(!tiles.has(key)){
      tiles.set(key,{x:(tileX+.5)*cellSize,z:(tileZ+.5)*cellSize,plants:templates.map(()=>[]),meshes:[],heightSum:0,count:0,near:false});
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
    if(plantings.some(tree=>(tree.x-x)**2+(tree.z-z)**2<16)) continue;
    addPlant(kind,plant);
  }
  for(const {kind,...plant} of plantings) addPlant(kind,plant);

  const dummy=new T.Object3D();
  const tint=new T.Color();
  for(const tile of tiles.values()){
    tile.plants.forEach((plants,kind)=>{
      if(plants.length===0) return;
      const meshes=templates[kind].map((template,index)=>{
        const mesh=new T.InstancedMesh(template,surface,plants.length);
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
        mesh.visible=index===0;
        scene.add(mesh);
        return mesh;
      });
      tile.meshes.push(meshes);
    });
    tile.y=tile.heightSum/tile.count;
    tile.plants=null;
  }
  return cameraPosition=>{
    const {x,y,z}=cameraPosition;
    for(const tile of tiles.values()){
      const threshold=detailDistance+(tile.near?40:0);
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
