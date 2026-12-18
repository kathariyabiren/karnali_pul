import {finish} from './surface-detail.js';
import * as T from 'three';

// Saturn RD365XL nominal dimensions in metres.
export const raftLength=3.6576;
export const raftWidth=1.6002;
const tubeRadius=.2159;
const centerRadius=raftWidth/2-tubeRadius;
const straight=raftLength/2-tubeRadius-centerRadius;
const halfCenter=straight+centerRadius;

function section(angle){
  const x=Math.cos(angle), z=Math.sin(angle);
  return {x,z,end:Math.sign(z)*straight};
}

export function createBoat(){
  const raft=new T.Group();
  const material=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.62,...options});
  const pvc=finish(material(0x286baf,{roughness:.46}),'vinyl',true);
  const trim=finish(material(0x4b86bc),'vinyl',true);
  const black=material(0x252925,{roughness:.81});
  const floor=finish(material(0x909590),'vinyl',true);
  const hardware=material(0x8d9590,{metalness:.65,roughness:.35});
  function addMesh(geometry,surface,x=0,y=0,z=0){
    const mesh=new T.Mesh(geometry,surface);
    mesh.position.set(x,y,z);
    mesh.receiveShadow=true;
    raft.add(mesh);
    return mesh;
  }

  // Straight tubes joined by rounded bow and stern, with raised ends.
  const rows=[];
  for(let quarter=0;quarter<2;quarter++){
    const from=quarter*Math.PI, end=quarter===0?straight:-straight;
    for(let i=0;i<=32;i++){
      const angle=from+i*Math.PI/32;
      rows.push({x:Math.cos(angle),z:Math.sin(angle),end});
    }
    const side=quarter===0?-1:1;
    for(let i=1;i<12;i++) rows.push({x:side,z:0,end:end*(1-2*i/12)});
  }
  const rocker=z=>.17*(Math.abs(z)/halfCenter)**3;
  const yCenter=.14;
  const radialSegments=24;
  const positions=[],indices=[];
  const tube=new T.BufferGeometry();
  for(let i=0;i<rows.length;i++){
    const {x,z,end}=rows[i];
    const centerZ=end+z*centerRadius;
    for(let j=0;j<radialSegments;j++){
      const angle=j*Math.PI*2/radialSegments;
      const outer=centerRadius+tubeRadius*Math.cos(angle);
      positions.push(x*outer,yCenter+rocker(centerZ)+tubeRadius*Math.sin(angle),end+z*outer);
      const row=i*radialSegments,next=((i+1)%rows.length)*radialSegments;
      const k=(j+1)%radialSegments;
      tube.addGroup(indices.length,6,j===0||j===radialSegments-1?1:0);
      indices.push(row+j,row+k,next+j,row+k,next+k,next+j);
    }
  }
  // Combine adjacent faces into two material groups for the continuous rub strake.
  const groups=tube.groups.slice();
  const sortedIndices=[];
  tube.clearGroups();
  for(const materialIndex of [0,1]){
    const start=sortedIndices.length;
    for(const group of groups){
      if(group.materialIndex===materialIndex) sortedIndices.push(...indices.slice(group.start,group.start+6));
    }
    tube.addGroup(start,sortedIndices.length-start,materialIndex);
  }
  tube.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  tube.setIndex(sortedIndices);
  tube.computeVertexNormals();
  addMesh(tube,[pvc,black]);

  const floorOutline=rows.map(({x,z,end})=>new T.Vector2(x*.401,-(end+z*.401)));
  const airDeck=new T.ExtrudeGeometry(new T.Shape(floorOutline),{depth:.14,bevelEnabled:false});
  airDeck.rotateX(-Math.PI/2);
  addMesh(airDeck,floor,0,-.077,0);
  for(const z of [-.49,.50]){
    const thwart=addMesh(new T.CapsuleGeometry(.127,.57,8,16),pvc,0,.225,z);
    thwart.rotation.z=Math.PI/2;
    for(const x of [-.38,.38]){
      addMesh(new T.BoxGeometry(.075,.031,.31),black,x,.337,z);
    }
  }

  function cord(points,radius,surface){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    addMesh(new T.TubeGeometry(curve,18,radius,8,false),surface);
  }
  for(const side of [-1,1]){
    for(const z of [-.85,-.42,0,.42,.85]){
      const x=side*.697;
      addMesh(new T.BoxGeometry(.077,.018,.109),trim,x,.329,z);
      const ring=addMesh(new T.TorusGeometry(.028,.006,6,14),hardware,x,.345,z);
      ring.rotation.x=-Math.PI/2;
    }
    const valve=addMesh(new T.CylinderGeometry(.034,.036,.012,16),black,side*.57,.366,.63);
    valve.rotation.z=side*.15;
  }
  for(const angle of [-Math.PI/2,Math.PI/2]){
    const {z,end}=section(angle);
    const handleZ=end+z*(centerRadius+.04);
    const height=yCenter+rocker(end+z*centerRadius)+tubeRadius;
    cord([[-.115,height,handleZ],[-.068,height+.055,handleZ],[.068,height+.055,handleZ],
      [.115,height,handleZ]],.016,black);
  }
  return raft;
}
