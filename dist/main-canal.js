import * as T from 'three';
import {mainCanal} from './map/irrigation-alignment.js';

const corridorHalfWidth=24;
const crestHalfWidth=9.2;
const bedHalfWidth=5.6;
const waterDepth=2.55;
const liningHeight=4;
const freeboard=liningHeight-waterDepth;
const waterHalfWidth=T.MathUtils.lerp(bedHalfWidth,crestHalfWidth,waterDepth/liningHeight);
const grade=.00045;

let chainage=0;
const reaches=mainCanal.map(({covered,points})=>{
  const centers=points.map(([x,z])=>new T.Vector2(x,z));
  const segments=centers.slice(1).map((center,i)=>center.clone().sub(centers[i]));
  const stations=centers.map((center,i)=>{
    if(i>0) chainage+=segments[i-1].length();
    const before=segments[Math.max(0,i-1)].clone().normalize();
    const after=segments[Math.min(i,segments.length-1)].clone().normalize();
    const direction=before.add(after).normalize();
    const normal=new T.Vector2(-direction.y,direction.x);
    return {center,normal,chainage};
  });
  const bank=side=>stations.map(row=>offset(row,corridorHalfWidth*side).toArray());
  return {covered,stations,outline:[...bank(-1),...bank(1).reverse()]};
});
const openReaches=reaches.filter(reach=>!reach.covered);

function offset(row,metres){
  return row.center.clone().addScaledVector(row.normal,metres);
}

function sampledRows(stations){
  const rows=[stations[0]];
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i];
    const steps=Math.ceil((b.chainage-a.chainage)/8);
    for(let j=1;j<=steps;j++){
      const t=j/steps;
      rows.push({center:a.center.clone().lerp(b.center,t),normal:a.normal.clone().lerp(b.normal,t),
        chainage:T.MathUtils.lerp(a.chainage,b.chainage,t)});
    }
  }
  return rows;
}

export const openCanalOutlines=openReaches.map(reach=>reach.outline);

export function buildMainCanal({group,level,groundHeight,concrete,wetConcrete,clock,terrainMap,terrainUV}){
  const bank=new T.MeshStandardMaterial({map:terrainMap,color:0xe9dfd0,roughness:1,side:T.DoubleSide});
  const recess=new T.MeshStandardMaterial({color:0x283632,roughness:1,side:T.DoubleSide});
  const water=new T.MeshStandardMaterial({color:0x407e79,roughness:.32,side:T.DoubleSide});
  water.onBeforeCompile=shader=>{
    shader.uniforms.canalTime=clock;
    shader.vertexShader='varying vec2 vCanalUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvCanalUV=uv;');
    shader.fragmentShader=`varying vec2 vCanalUV;
      uniform float canalTime;
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>',`#include <color_fragment>
        float downstream=vCanalUV.x-canalTime*1.85;
        float drift=sin(vCanalUV.y*.91+downstream*.17)*.49;
        float threads=sin(vCanalUV.y*2.7+drift+downstream*.40)
          *sin(downstream*.85+sin(vCanalUV.y*.78)*1.5);
        float glints=sin(downstream*1.7+vCanalUV.y*.76+drift)*threads;
        float fade=1.-smoothstep(.75,2.3,max(fwidth(downstream),fwidth(vCanalUV.y)));
        diffuseColor.rgb*=.96+.095*threads*fade+.078*glints*fade;
        float reflection=pow(1.-abs(normalize(vViewPosition).y),4.);
        diffuseColor.rgb+=vec3(.033,.054,.072)*reflection;
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3(threads,0.,glints)*.075*fade);
      `);
  };
  const flowY=row=>level-row.chainage*grade;

  function addMesh(rows,profiles,material,useMap=false){
    const positions=[],uv=[],indices=[];
    for(const row of rows){
      for(const [width,height] of profiles){
        const point=offset(row,width);
        const y=height(row,point.x,point.y);
        positions.push(point.x,y,point.y);
        uv.push(...(useMap?terrainUV(point.x,point.y):[row.chainage,width]));
      }
    }
    const count=profiles.length;
    for(let row=0;row<rows.length-1;row++){
      for(let i=0;i<count-1;i++){
        const a=row*count+i,b=a+count;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const object=new T.Mesh(geometry,material);
    object.receiveShadow=true;
    if(material===water) object.name='Flowing main canal';
    group.add(object);
  }
  const crest=row=>flowY(row)+freeboard;
  const bed=row=>flowY(row)-waterDepth;
  const shoulder=(row,x,z)=>T.MathUtils.lerp(crest(row),Math.max(crest(row)+.25,groundHeight(x,z)),.54);
  const realGround=(row,x,z)=>groundHeight(x,z)-.055;
  const bankFoot=(row,x,z)=>Math.min(realGround(row,x,z)-.45,bed(row));
  function portal(row,coverDirection){
    const above=row=>flowY(row)+1.32;
    const lintel=row=>flowY(row)+.57;
    const tunnelHalfWidth=6.4;
    const tangent=new T.Vector2(row.normal.y,-row.normal.x);
    const shifted={...row,center:row.center.clone().addScaledVector(tangent,.65*coverDirection)};
    const cap=[[-crestHalfWidth,above],[crestHalfWidth,above]];
    addMesh([row,shifted],cap,concrete);
    addMesh([row,shifted],[[-tunnelHalfWidth,lintel],[tunnelHalfWidth,lintel]],concrete);
    for(const side of [-1,1]){
      addMesh([row,shifted],[[side*tunnelHalfWidth,bed],[side*crestHalfWidth,above]],concrete);
      addMesh([row,shifted],[[side*crestHalfWidth,above],[side*17.5,shoulder],
        [side*(corridorHalfWidth+.40),realGround]],bank,true);
    }
    const positions=[],uv=[],indices=[];
    const samples=[-corridorHalfWidth,-18,-crestHalfWidth,-tunnelHalfWidth,0,
      tunnelHalfWidth,crestHalfWidth,18,corridorHalfWidth];
    for(const [i,width] of samples.entries()){
      const p=offset(row,width);
      const ground=groundHeight(p.x,p.y);
      const edge=width===0?lintel(row):
        Math.abs(width)<=crestHalfWidth?T.MathUtils.lerp(lintel(row),above(row),
          T.MathUtils.smoothstep(Math.abs(width),tunnelHalfWidth,crestHalfWidth)):
          Math.max(above(row),ground);
      positions.push(p.x,edge,p.y,p.x,Math.max(edge,ground+.02),p.y);
      uv.push(...terrainUV(p.x,p.y),...terrainUV(p.x,p.y));
      if(i>0){
        const a=(i-1)*2;
        indices.push(a,a+2,a+1,a+1,a+2,a+3);
      }
    }
    const headwall=new T.BufferGeometry();
    headwall.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    headwall.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    headwall.setIndex(indices);
    headwall.computeVertexNormals();
    const capWall=new T.Mesh(headwall,bank);
    capWall.receiveShadow=true;
    group.add(capWall);

    const opening=new T.BufferGeometry();
    const p=offset(shifted,-tunnelHalfWidth),q=offset(shifted,tunnelHalfWidth);
    opening.setAttribute('position',new T.Float32BufferAttribute([
      p.x,bed(row),p.y,q.x,bed(row),q.y,q.x,lintel(row),q.y,p.x,lintel(row),p.y
    ],3));
    opening.setIndex([0,1,2,0,2,3]);
    opening.computeVertexNormals();
    group.add(new T.Mesh(opening,recess));
  }

  for(const [index,reach] of openReaches.entries()){
    const rows=sampledRows(reach.stations);
    // Three-metre design depth and freeboard inform the modeled sections.
    // The lateral dimensions and vertical datum are visual estimates.
    addMesh(rows,[[-crestHalfWidth,crest],[-bedHalfWidth,bed],
      [bedHalfWidth,bed],[crestHalfWidth,crest]],wetConcrete);
    addMesh(rows,[[-corridorHalfWidth-.40,realGround],[-17.5,shoulder],
      [-10.5,crest],[-crestHalfWidth,crest]],bank,true);
    addMesh(rows,[[crestHalfWidth,crest],[10.5,crest],
      [17.5,shoulder],[corridorHalfWidth+.40,realGround]],bank,true);
    // Carry the bank below the terrain cut so low and oblique views
    // cannot see through the seam between separate meshes.
    for(const side of [-1,1]){
      const edge=side*(corridorHalfWidth-.85);
      addMesh(rows,[[edge,bankFoot],[edge,realGround]],bank,true);
    }
    addMesh(rows,[[-waterHalfWidth,flowY],[waterHalfWidth,flowY]],water);
    portal(rows[0],-1);
    if(index<openReaches.length-1) portal(rows.at(-1),1);
  }
}
