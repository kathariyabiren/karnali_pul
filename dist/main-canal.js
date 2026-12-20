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

export function buildMainCanal({group,verge,terrainUV,level,groundHeight,concrete,wetConcrete,clock}){
  const recess=new T.MeshStandardMaterial({color:0x283632,roughness:1,side:T.DoubleSide});
  const panelJoints=`
      // Fade panel joints once they become smaller than a pixel.
      vec2 spacing=vec2(5.,4.);
      vec2 interval=abs(fract(canalDistance/spacing+.5)-.5)*spacing;
      vec2 aa=max(vec2(.005),fwidth(canalDistance)*.5);
      vec2 seam=(1.-smoothstep(.021-aa,.021+aa,interval))*(1.-smoothstep(vec2(.05),vec2(.4),aa));
  `;
  const joints=concrete.clone();
  joints.customProgramCacheKey=()=>'canal-lining';
  joints.onBeforeCompile=shader=>{
    concrete.onBeforeCompile(shader);
    shader.vertexShader='varying vec2 canalDistance;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\ncanalDistance=uv;');
    shader.fragmentShader='varying vec2 canalDistance;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      ${panelJoints}
      diffuseColor.rgb*=1.-.52*max(seam.x,seam.y);
    `);
  };
  // Use the same georeferenced ground, relief and cloud shading as the
  // adjacent valley. The strip replaces the outer slab, with no overlay.
  const configureGround=verge.onBeforeCompile;
  verge.customProgramCacheKey=()=>'canal-verge';
  verge.onBeforeCompile=shader=>{
    configureGround.call(verge,shader);
    shader.uniforms.panelColor={value:concrete.color};
    shader.vertexShader='attribute vec2 bankUV; varying vec2 bankPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nbankPoint=bankUV;');
    shader.fragmentShader='varying vec2 bankPoint; uniform vec3 panelColor;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 canalDistance=bankPoint;
      ${panelJoints}
      vec3 panel=panelColor*(1.-.52*max(seam.x,seam.y));
      vec3 panelGrain=texture2D(landField,(land+detailPosition.y*vec2(.53,.89))/5.).rgb-.5;
      panel*=1.+dot(panelGrain,vec3(1.,.67,.34))*.46;
      // Fine dirt at the panel edges gives way to irregular dry grass.
      float edge=abs(bankPoint.y)-17.7+2.8*(valueNoise(land*.24)-.5)
        +1.3*(valueNoise(land*1.1)-.5)+panelGrain.r*.85;
      vec3 soil=mix(diffuseColor.rgb,vec3(.205,.153,.092),.66)*(1.+panelGrain.g*.52);
      vec3 margin=mix(soil,diffuseColor.rgb,smoothstep(.05,3.85,edge));
      float coverEdge=smoothstep(-1.75,.65,edge);
      diffuseColor.rgb=mix(panel,margin,coverEdge);
      surfaceHeight*=coverEdge;
    `);
  };
  const water=new T.MeshStandardMaterial({color:0x397d79,roughness:.38,side:T.DoubleSide});
  water.onBeforeCompile=shader=>{
    shader.uniforms.canalTime=clock;
    shader.vertexShader='varying vec2 vCanalUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvCanalUV=uv;');
    shader.fragmentShader=`varying vec2 vCanalUV;
      uniform float canalTime;
      float hashRipple(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float waveNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hashRipple(i),hashRipple(i+vec2(1,0)),f.x),
          mix(hashRipple(i+vec2(0,1)),hashRipple(i+1.),f.x),f.y);
      }
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>',`#include <color_fragment>
        float edgeDistance=${waterHalfWidth.toFixed(3)}-abs(vCanalUV.y);
        float bank=1.-smoothstep(0.,1.6,edgeDistance);
        vec2 p=vCanalUV;
        p.x-=canalTime*1.85;
        float undulation=waveNoise(p*vec2(.34,.57));
        float wake=waveNoise(p*vec2(.65,2.9)+undulation*1.65);
        float ripple=waveNoise(p*vec2(3.6,5.3)+vec2(canalTime*.44,wake));
        float footprint=max(fwidth(p.x),fwidth(p.y));
        float coarse=1.-smoothstep(.28,1.8,footprint);
        float fine=1.-smoothstep(.055,.28,footprint);
        float fresnel=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.237,.212),bank*.68);
        diffuseColor.rgb*=.96+(undulation-.5)*.19+(wake-.5)*.14*coarse;
        diffuseColor.rgb+=vec3(.065,.095,.125)*fresnel;
        diffuseColor.rgb+=vec3(.18,.21,.19)*smoothstep(.68,.94,wake)*bank*fine*ripple;
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 slope=vec2(undulation-.5,wake-.5)*.13*coarse+vec2(ripple-.5,.5-ripple)*.14*fine;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      `);
  };
  const flowY=row=>level-row.chainage*grade;

  // Merge lining and portal panels per reach. The renderer can still
  // cull distant reaches without a draw call for every jamb and cap.
  const batches=new Map();
  function addMesh(rows,profiles,material){
    if(!batches.has(material)) batches.set(material,{positions:[],uv:[],indices:[]});
    const {positions,uv,indices}=batches.get(material);
    const base=positions.length/3;
    for(const row of rows){
      for(const [width,height] of profiles){
        const point=offset(row,width);
        const y=height(row,point.x,point.y);
        positions.push(point.x,y,point.y);
        uv.push(row.chainage,width);
      }
    }
    const count=profiles.length;
    for(let row=0;row<rows.length-1;row++){
      for(let i=0;i<count-1;i++){
        const a=base+row*count+i,b=a+count;
        if(material===verge) indices.push(a,a+1,b,a+1,b+1,b);
        else indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  function flushReach(){
    for(const [material,{positions,uv,indices}] of batches){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      if(material===verge){
        geometry.setAttribute('bankUV',new T.Float32BufferAttribute(uv,2));
        const mapUV=[];
        for(let i=0;i<positions.length;i+=3) mapUV.push(...terrainUV(positions[i],positions[i+2]));
        geometry.setAttribute('uv',new T.Float32BufferAttribute(mapUV,2));
      }else geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const object=new T.Mesh(geometry,material);
      object.receiveShadow=true;
      if(material===water) object.name='Flowing main canal';
      group.add(object);
    }
    batches.clear();
  }
  const crest=row=>flowY(row)+freeboard;
  const bed=row=>flowY(row)-waterDepth;
  // Roll into the sampled ground with zero added slope at either end.
  const shoulderAt=w=>(row,x,z)=>T.MathUtils.lerp(crest(row),groundHeight(x,z)-.02,
    T.MathUtils.smoothstep(w,10.5,edgeWidth));
  const realGround=(row,x,z)=>groundHeight(x,z)-.02;
  const edgeWidth=corridorHalfWidth-.85;
  const bankFoot=(row,x,z)=>Math.min(realGround(row,x,z)-.45,bed(row));
  function portal(row,coverDirection){
    // Square off the sloped channel into a recessed rectangular barrel.
    // Continue the water and sidewalls behind the lip, even if the terrain
    // immediately beyond the cut is lower than the concrete crest.
    const tangent=new T.Vector2(row.normal.y,-row.normal.x);
    const shift=distance=>({...row,center:row.center.clone().addScaledVector(tangent,distance*coverDirection),
      chainage:row.chainage+distance*coverDirection});
    const back=shift(2.8),lip=shift(-.9);
    const half=6.4;
    const roof=crest(row)+.48, lintel=flowY(row)+.95;
    const constant=h=>()=>h;
    function wall(left,right,bottom,top,material){
      addMesh([row,back],[[left,constant(bottom)],[right,constant(top)]],material);
    }
    // End panels are split at the water opening and both shoulder breakpoints.
    function face(a,b,lowA,lowB,highA,highB,material,station=row){
      // Two height profiles at identical chainage form a vertical wall.
      addMesh([station,{...station}],[[a,r=>r===station?lowA:highA],[b,r=>r===station?lowB:highB]],material);
    }
    const ground=w=>{const p=offset(row,w);return groundHeight(p.x,p.y)};
    const top=w=>Math.max(roof,ground(w)+.12);
    const cap=[-24.4,-21,-17.5,-14,-10.5,-crestHalfWidth,-half,0,half,crestHalfWidth,10.5,14,17.5,21,24.4];
    if(coverDirection<0) cap.reverse();
    addMesh([row,back],cap.map(w=>[w,(r,x,z)=>r===row?top(w):Math.max(roof-.25,groundHeight(x,z)-.04)]),verge);
    const cross=[-half,0,half];
    for(let i=1;i<cross.length;i++){
      const a=cross[i-1],b=cross[i];
      face(a,b,lintel,lintel,top(a),top(b),concrete);
    }
    for(const sign of [-1,1]){
      const inner=half*sign,edge=crestHalfWidth*sign;
      face(inner,edge,bed(row),bed(row),top(inner),top(edge),concrete);
      const widths=[edge,10.5*sign,14*sign,17.5*sign,21*sign,(corridorHalfWidth+.4)*sign];
      for(let i=1;i<widths.length;i++){
        const a=widths[i-1],b=widths[i];
        face(a,b,Math.min(bed(row),ground(a)-1),Math.min(bed(row),ground(b)-1),
          top(a),top(b),concrete);
      }
      wall(inner,inner,bed(row),lintel,wetConcrete);
      // Projecting jambs at the entrance.
      const outer=sign*(half+.58);
      addMesh([lip,row],[[inner,bed],[inner,constant(roof)],[outer,constant(roof)],[outer,bed]],concrete);
      face(inner,outer,bed(row),bed(row),roof,roof,concrete,lip);
    }
    addMesh([lip,row],[[-half,constant(roof)],[half,constant(roof)]],concrete);
    face(-half,half,lintel,lintel,roof,roof,concrete,lip);
    addMesh([lip,back],[[-half,constant(lintel)],[half,constant(lintel)]],wetConcrete);
    face(-half,half,bed(row),bed(row),lintel,lintel,recess,back);
    addMesh([row,back],[[-half,flowY],[half,flowY]],water);
  }
  for(const [index,reach] of openReaches.entries()){
    const rows=sampledRows(reach.stations);
    // Three-metre design depth and freeboard inform the modeled sections.
    // The lateral dimensions and vertical datum are visual estimates.
    const stain=row=>flowY(row)+.34;
    const stainWidth=waterHalfWidth+.34*(crestHalfWidth-bedHalfWidth)/liningHeight;
    addMesh(rows,[[-stainWidth,stain],[-bedHalfWidth,bed],
      [bedHalfWidth,bed],[stainWidth,stain]],wetConcrete);
    for(const side of [-1,1]){
      const edge=side*crestHalfWidth;
      const cap=row=>crest(row)+.15;
      addMesh(rows,[[side*stainWidth,stain],[edge,crest],[edge,cap],
        [edge+side*.42,cap],[edge+side*.42,crest]],joints);
    }
    for(const side of [-1,1]){
      const profile=[crestHalfWidth+.42,10.5,12,14,16,17.5,19,20.5,22,edgeWidth,corridorHalfWidth+.4]
        .map(w=>[side*w,shoulderAt(w)]);
      addMesh(rows,side<0?profile.reverse():profile,verge);
    }
    // Carry the bank below the terrain cut so low and oblique views
    // cannot see through the seam between separate meshes.
    for(const side of [-1,1]){
      const edge=side*edgeWidth;
      addMesh(rows,[[edge,bankFoot],[edge,realGround]],joints);
    }
    addMesh(rows,[[-waterHalfWidth,flowY],[waterHalfWidth,flowY]],water);
    portal(rows[0],-1);
    if(index<openReaches.length-1) portal(rows.at(-1),1);
    flushReach();
  }
}
