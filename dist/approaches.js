import * as T from 'three';
import {streetWear,addStreetLights} from './bazar-streets.js?v=last-house';
import {addGroundTiles} from './ground-tiles.js';
import {noiseSource} from './landscape.js?v=stable-flight';

const cell=48;
const clamp=T.MathUtils.clamp;

const bazarLabel='चिसापानी बजार';
const bridgeLabel='कर्णाली पुल';
const devanagari='700 88px "Noto Sans Devanagari"';

export function setPavementUV(uv,index,x,z){
  uv.setXY(index,x/12,z/6);
}

export function addPavementDetail(surface,gravel=false,marketShoulder=false,lanes=null){
  surface.customProgramCacheKey=()=>lanes?'bazar-wear':marketShoulder?'market-shoulder':gravel?'gravel-road':'asphalt-road';
  surface.onBeforeCompile=shader=>{
    if(lanes){
      shader.uniforms.laneScale={value:lanes.scale};
      shader.uniforms.laneMap={value:lanes.map};
      shader.uniforms.streetNight=lanes.night;
    }
    shader.vertexShader=`varying vec2 pavementPosition;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        pavementPosition=(modelMatrix*vec4(transformed,1.)).xz;`);
    shader.fragmentShader=`
      ${lanes?'uniform sampler2D laneMap; uniform vec2 laneScale; uniform float streetNight;':''}
      varying vec2 pavementPosition;
      ${noiseSource}
      ${shader.fragmentShader}
    `.replace('#include <map_fragment>',`
      ${marketShoulder?'':'#include <map_fragment>'}
      vec2 asphalt=pavementPosition;
      float coarse=valueNoise(asphalt*.37);
      float irregular=valueNoise(rotateNoise(asphalt)*1.48+coarse*3.);
      float detail=1.-smoothstep(.18,.85,max(length(dFdx(asphalt)),length(dFdy(asphalt))));
      float wear=valueNoise(rotateNoise(asphalt)*.083+coarse*.07);
      float asphaltGrain=.91+coarse*.19+(irregular-.5)*.16*detail+(wear-.5)*.15;
      ${gravel?`
      float footprint=max(length(dFdx(asphalt)),length(dFdy(asphalt)));
      float stones=valueNoise(rotateNoise(asphalt)*17.);
      float flecks=smoothstep(.53,.85,stones)*(1.-smoothstep(.032,.11,footprint));
      float ruts=valueNoise(rotateNoise(asphalt)*vec2(2.6,.53));
      diffuseColor.rgb*=.76+coarse*.30+(irregular-.5)*.17*detail+(ruts-.5)*.07+flecks*.17;
      ${marketShoulder?`
      // Fade the gravel into the same world-aligned asphalt at the merge.
      float junctionDistance=length((asphalt-vec2(-418.,-81.))*vec2(1.,.78));
      float merge=1.-smoothstep(6.,15.,junctionDistance+(coarse-.5)*2.);
      vec3 pavementColor=texture2D(map,vMapUv).rgb*asphaltGrain;
      diffuseColor.rgb=mix(diffuseColor.rgb,pavementColor,merge);
      `:''}
      `:`diffuseColor.rgb*=asphaltGrain;`}
      ${lanes?`
      vec2 plan=(asphalt+vec2(850.,570.))*laneScale;
      vec2 border=min(plan,1.-plan);
      vec4 lane=texture2D(laneMap,plan);
      float insideTown=smoothstep(0.,.016,min(border.x,border.y));
      vec3 profile=lane.rgb*insideTown;
      float pool=(1.-lane.a)*streetNight*insideTown;
      if(profile.r>.01){
        float grit=(valueNoise(rotateNoise(asphalt)*15.+coarse*3.)-.5)
          *(1.-smoothstep(.025,.085,max(length(dFdx(asphalt)),length(dFdy(asphalt)))));
        float brokenEdge=profile.r+(irregular-.5)*.42+grit*.24;
        float dust=(1.-smoothstep(.34,1.,brokenEdge))*smoothstep(.02,.31,profile.r);
        float dirt=profile.b*(.66+.18*wear);
        float wheel=profile.g*(.48+.52*irregular);
        vec3 earth=vec3(.242,.177,.116)*(.64+.57*coarse+.23*irregular+grit*.36*detail);
        earth*=.65+diffuseColor.g*2.;
        diffuseColor.rgb=mix(diffuseColor.rgb,earth,max(dirt,dust*.87));
        diffuseColor.rgb*=1.-wheel*(.20+.16*dirt);
      }`:''}`);
    if(lanes) shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.69,.34)*pool;');
  };
}

function makePath(points,{sampleHeight,joinHeight,width,area,kind,bridges=[],waterHeight,linear=false,marketFrontage=false,marketLink=false,bazarConnector=false}){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
  const raw=[],nodes=[];
  let distance=0;
  function push(point,node){
    if(raw.length) distance+=point.distanceTo(raw.at(-1).point);
    raw.push({point,node,distance});
  }
  // Keep OSM vertices at junctions and at both ends of every mapped span.
  for(let leg=0;leg<points.length-1;leg++){
    const a=points[leg],b=points[leg+1];
    const count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3.6));
    const structure=bridges.some(([first,last])=>leg>=first&&leg<last);
    nodes.push(raw.length);
    for(let step=0;step<count;step++){
      const fraction=step/count;
      const point=step===0||structure||linear
        ?new T.Vector3(T.MathUtils.lerp(a[0],b[0],fraction),0,T.MathUtils.lerp(a[1],b[1],fraction))
        :curve.getPoint((leg+fraction)/(points.length-1));
      push(point,step===0?a.join(','):null);
    }
  }
  const last=points.at(-1);
  nodes.push(raw.length);
  push(new T.Vector3(last[0],0,last[1]),last.join(','));

  const terrain=raw.map(({point})=>sampleHeight(point.x,point.z));
  const radius=linear||bazarConnector?10:kind==='highway'?30:kind==='local'?21:14;
  const maxGrade=linear||bazarConnector?.23:kind==='highway'?.095:kind==='local'?.16:kind==='track'?.24:.38;
  const heights=raw.map((row,index)=>{
    let total=terrain[index],weight=1;
    for(const direction of [-1,1]){
      for(let i=index+direction;raw[i];i+=direction){
        const separation=Math.abs(raw[i].distance-row.distance);
        if(separation>=radius) break;
        const influence=(1-separation/radius)**2;
        total+=terrain[i]*influence;
        weight+=influence;
      }
    }
    const fitted=total/weight+.12;
    return joinHeight===undefined?fitted:
      T.MathUtils.lerp(joinHeight,fitted,T.MathUtils.smoothstep(row.distance,0,75));
  });
  const spanStarts=new Set(),spans=new Set();
  for(const [first,last] of bridges){
    const a=nodes[first],b=nodes[last];
    const length=raw[b].distance-raw[a].distance;
    const bankA=heights[Math.max(0,a-3)],bankB=heights[Math.min(raw.length-1,b+3)];
    const levelA=Math.max(bankA,waterHeight(raw[a].point.x,raw[a].point.z));
    const levelB=Math.max(bankB,waterHeight(raw[b].point.x,raw[b].point.z));
    for(let i=a;i<=b;i++){
      heights[i]=T.MathUtils.lerp(levelA,levelB,(raw[i].distance-raw[a].distance)/length);
      spans.add(i);
    }
    spanStarts.add(a);
  }
  // Limit noisy DEM-derived slopes on each side of a bridge or approach
  // anchor. Leave mapped bridge decks straight between their abutments.
  for(const direction of [-1,1]){
    for(let i=direction>0?1:raw.length-2;i>=0&&i<raw.length;i+=direction){
      if(spans.has(i)||(i===0&&joinHeight!==undefined)) continue;
      const other=i-direction;
      const delta=Math.abs(raw[i].distance-raw[other].distance)*maxGrade;
      heights[i]=clamp(heights[i],heights[other]-delta,heights[other]+delta);
    }
  }
  return raw.map(({point:p,node,distance},index)=>{
    const tangent=raw[Math.min(index+1,raw.length-1)].point.clone().sub(raw[Math.max(0,index-1)].point).normalize();
    const frontage=marketFrontage?T.MathUtils.smoothstep(distance,10,33)*
      (1-T.MathUtils.smoothstep(distance,150,205)):0;
    return {x:p.x,z:p.z,y:heights[index]-.58*frontage,distance,nx:-tangent.z,nz:tangent.x,width,area,kind,node,
      localReference:linear,bazarConnector,marketLink,marketFrontage,
      frontage:marketLink?1-T.MathUtils.smoothstep(raw.at(-1).distance-distance,24,54):
        bazarConnector?1:frontage,
      bridge:spans.has(index),spanStart:spanStarts.has(index)};
  });
}

function addRibbon(paths,surface,scene,inner,outer,lift=0,clipTriangles){
  const vertices=[],indices=[];
  for(const path of paths){
    const offset=vertices.length;
    for(const p of path){
      for(const side of [inner,outer]){
        const x=p.x+p.nx*side,z=p.z+p.nz*side;
        vertices.push(x,p.y-(p.crown??.015)*Math.min(Math.abs(side),p.width)+lift,z);
      }
      if(vertices.length>offset+6){
        const i=vertices.length/3-4;
        indices.push(i,i+1,i+2,i+1,i+3,i+2);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  const visible=clipTriangles?clipTriangles(vertices,indices):indices;
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const uv=new T.Float32BufferAttribute(new Float32Array(vertices.length*2/3),2);
  for(let index=0;index<vertices.length/3;index++){
    setPavementUV(uv,index,vertices[index*3],vertices[index*3+2]);
  }
  geometry.setAttribute('uv',uv);
  geometry.setIndex(visible);
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,surface);
  mesh.receiveShadow=true;
  scene.add(mesh);
}

function cross(a,b,c){
  return (b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
}

function convexOutline(points){
  const sorted=points.sort((a,b)=>a.x-b.x||a.z-b.z);
  const chain=ordered=>{
    const edge=[];
    for(const point of ordered){
      while(edge.length>1&&cross(edge.at(-2),edge.at(-1),point)<=0) edge.pop();
      edge.push(point);
    }
    return edge.slice(0,-1);
  };
  return chain(sorted).concat(chain(sorted.slice().reverse()));
}

function clipEdge(points,a,b,inside){
  const result=[];
  let previous=points.at(-1);
  if(!previous) return result;
  let previousSide=cross(a,b,previous)*inside;
  for(const point of points){
    const side=cross(a,b,point)*inside;
    if((side>=0)!==(previousSide>=0)){
      const fraction=previousSide/(previousSide-side);
      const intersection={x:T.MathUtils.lerp(previous.x,point.x,fraction),
        z:T.MathUtils.lerp(previous.z,point.z,fraction)};
      if(point.y!==undefined) intersection.y=T.MathUtils.lerp(previous.y,point.y,fraction);
      result.push(intersection);
    }
    if(side>=0) result.push(point);
    previous=point;
    previousSide=side;
  }
  return result;
}

function polygonArea(points){
  return Math.abs(points.reduce((sum,a,i)=>{
    const b=points[(i+1)%points.length];
    return sum+a.x*b.z-a.z*b.x;
  },0))*.5;
}

export async function buildApproaches({data,network,scene,start,end,grade,deckSurface,sampleHeight,waterHeight,roadTexture,halfRoadWidth}){
  const westPoints=[[start,0],[start-15,0],...network.west.slice(1)];
  const eastPoints=[[end,0],[end+16,0],...network.east.slice(1).map(([x,z],i)=>
    [x,z*T.MathUtils.smoothstep(i,0,4)])];
  const highway={sampleHeight,waterHeight,width:halfRoadWidth,kind:'highway'};
  const west=makePath(westPoints,{...highway,joinHeight:grade(start),area:'Chisapani Bazar',
    bridges:network.westBridges.map(([a,b])=>[a+1,b+1])});
  const east=makePath(eastPoints,{...highway,joinHeight:grade(end),area:'Mahendra Highway',
    bridges:network.eastBridges.map(([a,b])=>[a+1,b+1])});
  for(const row of west) if(row.distance>420) row.area='Mahendra Highway';
  // Match the bridge cross-section exactly at each abutment.
  west[0].nx=east[0].nx=0;
  west[0].nz=-1;
  east[0].nz=1;
  const local=road=>{
    const {points,kind,bridges}=road;
    return makePath(points,{sampleHeight,waterHeight,bridges,
      linear:road.layoutSource==='reference',marketFrontage:road.osmWay==='334458879',
      marketLink:road.name==='Market diagonal connection',
      bazarConnector:['877744477','877744478','492975074'].includes(String(road.osmWay)),
      kind:kind==='track'||kind==='path'?kind:'local',
      width:road.halfWidth??(kind==='path'?1.05:kind==='track'?1.55:2.15),
      area:road.name??(road.osmWay?'Local road':'Chisapani Bazar')});
  };
  const sideStreets=data.streets.map(road=>local({...road,name:road.name??'Chisapani Bazar'}));
  const extendedRoads=network.roads.map(local);
  // Ease out the crossfall before meeting the flat concrete landing.
  const access=extendedRoads.find(path=>path[0].area==='Irrigation staircase access');
  if(access){
    const endDistance=access.at(-1).distance;
    for(const row of access) row.crown=.015*T.MathUtils.smoothstep(endDistance-row.distance,0,6);
  }
  const paths=[west,east,...sideStreets,...extendedRoads];
  // A separate, coarser index fits the surrounding terrain without
  // enlarging the search used for walking and traffic poses.
  const terrainCell=112;
  const corridors=new Map();
  for(const points of [westPoints,eastPoints,...data.streets.map(road=>road.points),
    ...network.roads.map(road=>road.points)]){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1];
      const [bx,bz]=points[i];
      const dx=bx-x,dz=bz-z,lengthSq=dx*dx+dz*dz;
      if(!lengthSq) continue;
      const segment={x,z,dx,dz,lengthSq};
      for(let u=Math.floor((Math.min(x,bx)-terrainCell)/terrainCell);
        u<=Math.floor((Math.max(x,bx)+terrainCell)/terrainCell);u++){
        for(let v=Math.floor((Math.min(z,bz)-terrainCell)/terrainCell);
          v<=Math.floor((Math.max(z,bz)+terrainCell)/terrainCell);v++){
          const key=u+','+v;
          if(!corridors.has(key)) corridors.set(key,[]);
          corridors.get(key).push(segment);
        }
      }
    }
  }
  function terrainDistance(x,z){
    const segments=corridors.get(Math.floor(x/terrainCell)+','+Math.floor(z/terrainCell));
    let distanceSq=terrainCell**2;
    if(segments) for(const {x:ax,z:az,dx,dz,lengthSq} of segments){
      const t=clamp(((x-ax)*dx+(z-az)*dz)/lengthSq,0,1);
      distanceSq=Math.min(distanceSq,(x-ax-t*dx)**2+(z-az-t*dz)**2);
    }
    return Math.sqrt(distanceSq);
  }
  const mappedNodes=new Map();
  paths.forEach((path,pathIndex)=>{
    for(let i=0;i<path.length;i++){
      const point=path[i];
      if(point.node===null) continue;
      if(!mappedNodes.has(point.node)) mappedNodes.set(point.node,[]);
      mappedNodes.get(point.node).push({pathIndex,i,point});
    }
  });
  const junctions=[];
  const joins=paths.map(()=>[]);
  // The connector is shorter than the two aprons it joins. Use the
  // upstream road as the common grade for both aprons and their approaches.
  const marketBend=sideStreets.find(path=>path[0].area==='Market bend junction');
  const marketNodes=new Set(marketBend?[marketBend[0].node,marketBend.at(-1).node]:[]);
  const marketGrade=marketBend&&[...marketNodes].flatMap(node=>mappedNodes.get(node))
    .find(({point})=>point.marketFrontage)?.point.y;
  const marketBlend=(x,z)=>marketGrade===undefined?0:
    1-T.MathUtils.smoothstep(Math.hypot(x-marketBend[0].x,z-marketBend[0].z+4),18,30);
  for(const shared of mappedNodes.values()){
    if(new Set(shared.map(entry=>entry.pathIndex)).size<2) continue;
    const onHighway=shared[0].pathIndex<2;
    const first=shared[0].point;
    const marketMerge=shared.some(({point})=>point.marketLink&&point.frontage>0)&&first.marketFrontage;
    const upstreamMerge=first.marketFrontage&&shared.some(({point})=>point.bazarConnector);
    const marketApron=marketNodes.has(first.node)&&marketGrade!==undefined;
    const y=marketApron?marketGrade:
      onHighway||marketMerge||upstreamMerge?first.y:shared.reduce((total,entry)=>total+entry.point.y,0)/shared.length;
    // Match the ribbon edges where two mapped ways continue as one road.
    if(!onHighway&&shared.length===2&&shared[0].point.width===shared[1].point.width){
      const ends=shared.map(({pathIndex,i})=>{
        const path=paths[pathIndex];
        if(i===0) return {next:path[1],direction:1};
        if(i===path.length-1) return {next:path[i-1],direction:-1};
        return null;
      });
      if(ends.every(Boolean)){
        const tangentX=ends[0].next.x-ends[1].next.x;
        const tangentZ=ends[0].next.z-ends[1].next.z;
        const length=Math.hypot(tangentX,tangentZ);
        if(length>0) shared.forEach(({point},i)=>{
          const direction=i===0?ends[i].direction:-ends[i].direction;
          point.nx=-tangentZ/length*direction;
          point.nz=tangentX/length*direction;
        });
      }
    }
    let apron=null;
    // A narrow access lane can meet the highway directly. A paved flare
    // would make its entrance look much wider than the lane itself.
    const needsApron=shared.some(({pathIndex,point})=>pathIndex>=2&&point.width>=2);
    const connector=shared.some(({point})=>point.bazarConnector);
    const inBazar=shared.some(({pathIndex})=>pathIndex>=2&&pathIndex<2+sideStreets.length);
    const compact=!onHighway&&(inBazar||shared.some(({point})=>point.localReference||point.bazarConnector));
    const terrainApron=connector&&shared.every(({point})=>point.bazarConnector);
    const arms=shared.reduce((count,{pathIndex,i})=>count+Number(i>0)+Number(i<paths[pathIndex].length-1),0);
    const unequalWidths=shared.some(({point})=>point.width!==first.width);
    if((onHighway&&needsApron)||(compact&&(arms>=3||connector||unequalWidths))){
      const corners=[];
      for(const {pathIndex,i} of shared){
        const path=paths[pathIndex],origin=path[i];
        for(const direction of [-1,1]){
          let end=i+direction;
          if(end<0||end>=path.length) continue;
          const reach=compact?2.5:pathIndex<2?8:7;
          while(path[end+direction]&&Math.abs(path[end].distance-origin.distance)<reach) end+=direction;
          const row=path[end];
          for(const side of [-1,1]){
            corners.push({x:row.x+row.nx*row.width*side,z:row.z+row.nz*row.width*side});
          }
        }
      }
      apron=convexOutline(corners);
    }
    junctions.push({x:first.x,z:first.z,y,onHighway,apron,compact,connector,terrainApron,inBazar,marketApron});
    // Flatten through the apron ends, then give the narrower street room
    // to climb back to its own grade without a steep lip at the highway.
    for(const entry of shared) joins[entry.pathIndex].push({index:entry.i,y,onHighway,compact,marketMerge});
  }
  paths.forEach((path,pathIndex)=>{
    for(const point of path){
      let strongest=0, target=point.y;
      for(const join of joins[pathIndex]){
        const distance=Math.abs(path[join.index].distance-point.distance);
        const highway=join.onHighway;
        const marketRamp=join.marketMerge&&point.marketLink;
        const strength=1-T.MathUtils.smoothstep(distance,highway?11:marketRamp?15:join.compact?4:2.6,
          highway?(pathIndex<2?24:34):marketRamp?41:11);
        if(strength>strongest){
          strongest=strength;
          target=join.y-(join.onHighway&&pathIndex>=2?.007:0);
        }
      }
      point.y=T.MathUtils.lerp(point.y,target,strongest);
      if(marketGrade!==undefined&&(point.marketFrontage||point.marketLink||path===marketBend)){
        // Both streets run close together beyond the corner itself. Keep
        // their overlapping pavement at one grade, then blend uphill.
        const weight=marketBlend(point.x,point.z);
        point.y=T.MathUtils.lerp(point.y,marketGrade,weight);
        point.crown=.015*(1-weight);
      }
    }
  });

  const index=new Map();
  for(const path of paths){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      const minX=Math.floor((Math.min(a.x,b.x)-38)/cell), maxX=Math.floor((Math.max(a.x,b.x)+38)/cell);
      const minZ=Math.floor((Math.min(a.z,b.z)-38)/cell), maxZ=Math.floor((Math.max(a.z,b.z)+38)/cell);
      const dx=b.x-a.x,dz=b.z-a.z;
      const lengthSq=dx*dx+dz*dz;
      if(lengthSq<.0001) continue;
      const segment={a,b,dx,dz,lengthSq};
      for(let x=minX;x<=maxX;x++){
        for(let z=minZ;z<=maxZ;z++){
          const key=x+','+z;
          if(!index.has(key)) index.set(key,[]);
          index.get(key).push(segment);
        }
      }
    }
  }

  // Reconcile building footprints with the sampled road ribbons, including
  // junctions. The original footprint still identifies its mapped business.
  function fitBuildingFootprint(footprint,towerBases=[]){
    let points=footprint.map(([x,z])=>({x,z}));
    if(points.length<3) return footprint;
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    const segments=new Set();
    for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++){
      for(let z=Math.floor(minZ/cell);z<=Math.floor(maxZ/cell);z++){
        for(const segment of index.get(x+','+z)??[]) segments.add(segment);
      }
    }
    const obstacles=[];
    const reachesPlot=polygon=>polygon.length>=3&&
      polygon.some(p=>p.x>=minX)&&polygon.some(p=>p.x<=maxX)&&
      polygon.some(p=>p.z>=minZ)&&polygon.some(p=>p.z<=maxZ);
    for(const base of towerBases){
      if(reachesPlot(base)) obstacles.push(convexOutline([...base]));
    }
    for(const {a,b} of segments){
      const edges=point=>[-1,1].map(side=>{
        const offset=(point.width+.45)*side;
        return {x:point.x+point.nx*offset,z:point.z+point.nz*offset};
      });
      const outline=convexOutline([...edges(a),...edges(b)]);
      if(reachesPlot(outline)) obstacles.push(outline);
    }
    for(const {apron} of junctions){
      if(apron&&reachesPlot(apron)) obstacles.push(apron);
    }
    const originalArea=polygonArea(points);
    let changed=false;
    for(const outline of obstacles){
      if(outline.length<3) continue;
      const overlap=outline.reduce((polygon,a,i)=>clipEdge(polygon,a,outline[(i+1)%outline.length],1),points);
      if(polygonArea(overlap)<.005) continue;
      let best=[],area=0;
      for(let i=0;i<outline.length;i++){
        const candidate=clipEdge(points,outline[i],outline[(i+1)%outline.length],-1);
        const remaining=polygonArea(candidate);
        if(remaining>area){best=candidate;area=remaining;}
      }
      if(area<Math.min(originalArea,Math.max(4,originalArea*.30))) return [];
      points=best;
      changed=true;
    }
    return changed?points.map(({x,z})=>[x,z]):footprint;
  }

  let connectorSurface=null;
  function nearest(x,z,accept){
    const entries=index.get(Math.floor(x/cell)+','+Math.floor(z/cell));
    if(!entries) return null;
    let bestSq=Infinity, closest=null, onPavement=false;
    for(const entry of entries){
      const {a,dx,dz,lengthSq}=entry;
      if(accept&&!accept(a)) continue;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/lengthSq,0,1);
      const px=a.x+dx*t,pz=a.z+dz*t;
      const distanceSq=(x-px)**2+(z-pz)**2;
      const coversPoint=distanceSq<=a.width*a.width;
      if((coversPoint&&!onPavement)||(coversPoint===onPavement&&distanceSq<bestSq)){
        onPavement=coversPoint;
        bestSq=distanceSq;
        closest={entry,t,x:px,z:pz};
      }
    }
    if(!closest) return null;
    const {entry,t}=closest;
    const {a,b}=entry;
    return {x:closest.x,z:closest.z,distance:Math.sqrt(bestSq),
      y:T.MathUtils.lerp(a.y,b.y,t),yaw:Math.atan2(-entry.dx,-entry.dz),width:a.width,area:a.area,bazarConnector:a.bazarConnector,localReference:a.localReference||a.bazarConnector,
      surfaceY:a.bazarConnector&&connectorSurface?connectorSurface(x,z):
        a.crown!==undefined?T.MathUtils.lerp(a.y,b.y,t)-
          T.MathUtils.lerp(a.crown,b.crown,t)*Math.min(Math.sqrt(bestSq),a.width):null,
      frontage:T.MathUtils.lerp(a.frontage,b.frontage,t),bridge:a.bridge&&b.bridge};
  }

  const paved=new T.MeshStandardMaterial({map:roadTexture,roughness:1,side:T.DoubleSide});
  const wear=streetWear(sideStreets);
  addPavementDetail(paved,false,false,wear);
  paved.polygonOffset=true;
  paved.polygonOffsetFactor=-1;
  paved.polygonOffsetUnits=-1;
  // Give each junction one asphalt surface. Fixed aprons have priority,
  // followed by highway and street ribbons, then terrain-fitted pavement.
  const junctionCoverage=new Map();
  const bazarJunctions=junctions.filter(j=>j.inBazar);
  function nearBazarJunction(x,z){
    return bazarJunctions.some(j=>Math.abs(x-j.x)<16&&Math.abs(z-j.z)<16);
  }
  function* pavementCells(points,size){
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    for(let x=Math.floor(Math.min(...xs)/size);x<=Math.floor(Math.max(...xs)/size);x++){
      for(let z=Math.floor(Math.min(...zs)/size);z<=Math.floor(Math.max(...zs)/size);z++){
        yield x+','+z;
      }
    }
  }
  function claimJunctionPavement(polygon){
    const footprint=convexOutline([...polygon]);
    if(footprint.length<3||polygonArea(footprint)<1e-6) return [];
    const cells=[...pavementCells(footprint,12)];
    const nearby=new Set(cells.flatMap(key=>junctionCoverage.get(key)??[]));
    let pieces=[polygon];
    for(const outline of nearby){
      pieces=pieces.flatMap(piece=>subtractOutline(piece,outline));
      if(!pieces.length) break;
    }
    for(const key of cells){
      if(!junctionCoverage.has(key)) junctionCoverage.set(key,[]);
      junctionCoverage.get(key).push(footprint);
    }
    return pieces;
  }
  function clipJunctionTriangles(vertices,indices){
    const visible=[];
    for(let i=0;i<indices.length;i+=3){
      const corners=[indices[i],indices[i+1],indices[i+2]];
      if(!corners.some(index=>nearBazarJunction(vertices[index*3],vertices[index*3+2]))){
        visible.push(...corners);
        continue;
      }
      const triangle=corners.map(index=>({x:vertices[index*3],y:vertices[index*3+1],z:vertices[index*3+2]}));
      const pieces=claimJunctionPavement(triangle);
      if(pieces.length===1&&pieces[0]===triangle){
        visible.push(...corners);
        continue;
      }
      for(const piece of pieces){
        const start=vertices.length/3;
        for(const {x,y,z} of piece) vertices.push(x,y,z);
        for(let j=1;j<piece.length-1;j++) visible.push(start,start+j,start+j+1);
      }
    }
    return visible;
  }
  for(const junction of junctions){
    if(!junction.apron||junction.terrainApron) continue;
    const pieces=junction.inBazar?claimJunctionPavement(junction.apron):[junction.apron];
    for(const piece of pieces){
      const outline=piece.map(({x,z})=>new T.Vector2(x,-z));
      const geometry=new T.ShapeGeometry(new T.Shape(outline));
      const position=geometry.attributes.position, uv=geometry.attributes.uv;
      for(let i=0;i<position.count;i++) setPavementUV(uv,i,position.getX(i),-position.getY(i));
      const apron=new T.Mesh(geometry,paved);
      apron.rotation.x=-Math.PI/2;
      apron.position.y=junction.y+(junction.marketApron?0:.018);
      apron.receiveShadow=true;
      scene.add(apron);
    }
  }
  const shoulder=new T.MeshStandardMaterial({color:0x84765b,map:roadTexture,roughness:1,side:T.DoubleSide});
  addPavementDetail(shoulder,true,true);
  const marking=new T.MeshStandardMaterial({color:0xc7c5b2,roughness:1,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const edgePaint=new T.MeshStandardMaterial({color:0xd6a737,roughness:1,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  function dashes(path,period){
    const result=[];
    let segment=1;
    function sample(station){
      while(path[segment].distance<station) segment++;
      const a=path[segment-1],b=path[segment];
      const fraction=(station-a.distance)/(b.distance-a.distance);
      return {...a,
        x:T.MathUtils.lerp(a.x,b.x,fraction), z:T.MathUtils.lerp(a.z,b.z,fraction),
        y:T.MathUtils.lerp(a.y,b.y,fraction), distance:station
      };
    }
    for(let station=0;station+2<=path.at(-1).distance;station+=period){
      result.push([sample(station),sample(station+2)]);
    }
    return result;
  }
  const dirt=new T.MeshStandardMaterial({color:0x887960,roughness:1,side:T.DoubleSide});
  addPavementDetail(dirt,true);
  const guard=new T.MeshStandardMaterial({color:0x8d9090,roughness:.76,side:T.DoubleSide});
  const roadBatches=new Map(),bridgeFaces=[];
  function ribbon(paths,surface,inner,outer,lift=0){
    const key=[surface.id,inner,outer,lift].join(',');
    if(!roadBatches.has(key)) roadBatches.set(key,{paths:[],surface,inner,outer,lift});
    for(const path of paths) roadBatches.get(key).paths.push(path);
  }
  for(const [pathIndex,path] of paths.entries()){
    const width=path[0].width,main=pathIndex<2;
    const road=network.roads[pathIndex-2-sideStreets.length];
    const surface=road&&(road.kind==='path'||road.kind==='track')&&
      !['paved','asphalt','concrete'].includes(road.surface)?dirt:paved;
    const sideStreet=data.streets[pathIndex-2];
    const shoulderWidth=(road??sideStreet)?.halfWidth===undefined?.58:.22;
    if(path[0].bazarConnector) continue;
    ribbon([path],shoulder,-width-shoulderWidth,width+shoulderWidth,-.026);
    ribbon([path],surface,-width,0);
    ribbon([path],surface,0,width);
    const spans=[];
    let span=null;
    for(const point of path){
      if(point.spanStart){span=[];spans.push(span);}
      if(point.bridge&&span) span.push(point);
      else span=null;
    }
    if(spans.length){
      ribbon(spans.map(span=>span.map(point=>({...point,y:point.y-.38}))),guard,-width,width);
      for(const span of spans){
        for(let i=1;i<span.length;i++){
          for(const side of [-1,1]){
            const edge=width*side;
            const corner=(p,offset)=>[p.x+p.nx*edge,p.y-.015*width+offset,p.z+p.nz*edge];
            const a=span[i-1],b=span[i];
            bridgeFaces.push(...corner(a,-.38),...corner(b,-.38),...corner(a,.45),
              ...corner(a,.45),...corner(b,-.38),...corner(b,.45));
          }
        }
      }
    }
    if(main){
      const center=dashes(path,9).filter(([p])=>!junctions.some(j=>
        j.apron&&Math.hypot(p.x-j.x,p.z-j.z)<10.5
      ));
      ribbon(center,marking,-.05,.05,.009);
      const edges=dashes(path,4).filter(([p])=>!junctions.some(j=>
        j.onHighway&&Math.hypot(p.x-j.x,p.z-j.z)<10
      ));
      ribbon(edges,edgePaint,-width+.13,-width+.23,.008);
      ribbon(edges,edgePaint,width-.23,width-.13,.008);
    }
  }

  for(const {paths,surface,inner,outer,lift} of roadBatches.values()){
    addRibbon(paths,surface,scene,inner,outer,lift,surface===paved?clipJunctionTriangles:undefined);
  }
  if(bridgeFaces.length){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(bridgeFaces,3));
    geometry.computeVertexNormals();
    scene.add(new T.Mesh(geometry,guard));
  }
  await document.fonts.load(devanagari,bazarLabel+' '+bridgeLabel);
  function signMaterial(nepali,english){
    const board=document.createElement('canvas');
    board.width=768;
    board.height=256;
    const ctx=board.getContext('2d');
    ctx.fillStyle='#e4e9d7';
    ctx.fillRect(0,0,768,256);
    ctx.fillStyle='#184d3f';
    ctx.fillRect(10,10,748,236);
    ctx.textAlign='center';
    ctx.fillStyle='#f2f4ec';
    ctx.font=devanagari;
    ctx.fillText(nepali,384,112,690);
    ctx.font='700 67px system-ui, sans-serif';
    ctx.fillText(english,384,204,690);
    return boardFinish(board);
  }
  function westBridgeBoard(){
    const board=document.createElement('canvas');
    board.width=1536;
    board.height=1024;
    const ctx=board.getContext('2d');
    ctx.fillStyle='#693b32';
    ctx.fillRect(0,0,1536,1024);
    ctx.fillStyle='#dedbd5';
    ctx.fillRect(34,32,1468,960);
    // Paint the fixings on the panel to avoid overlapping surfaces.
    function fixing(x,y){
      for(const [dy,color] of [[3,'#756962'],[0,'#c0bcb4'],[-2,'#eeeae4']]){
        ctx.fillStyle=color;
        ctx.beginPath();
        ctx.arc(x,y+dy,dy===-2?4:7,0,Math.PI*2);
        ctx.fill();
      }
    }
    for(const y of [91,512,936]) for(let i=0;i<=15;i++) fixing(60+i*94.4,y);
    for(const x of [60,1476]) for(const y of [196,301,406,618,723,828]) fixing(x,y);
    ctx.fillStyle='#1d1b22';
    ctx.textAlign='center';
    const line=(text,y,size,width,font='"Noto Sans Devanagari"')=>{
      ctx.font='700 '+size+'px '+font;
      ctx.save();
      ctx.translate(768,y);
      ctx.scale(width/ctx.measureText(text).width,1);
      ctx.fillText(text,0,0);
      ctx.restore();
    };
    line(bridgeLabel,245,184,1080);
    line('लम्बाई : ५०० मि.',365,107,820);
    line('किसिम केबुल स्टेड ब्रिज',476,105,1140);
    line('KARNALI BRIDGE',690,172,1260,'Arial, sans-serif');
    line('Length : 500 m.',792,106,850,'Arial, sans-serif');
    line('Type : Cable Stayed Bridge',906,105,1280,'Arial, sans-serif');
    return boardFinish(board);
  }
  function boardFinish(board){
    const lettering=new T.CanvasTexture(board);
    lettering.colorSpace=T.SRGBColorSpace;
    lettering.anisotropy=8;
    return new T.MeshStandardMaterial({map:lettering,roughness:.93});
  }
  const postMaterial=new T.MeshStandardMaterial({color:0x888b79,roughness:.9});
  const boardBody=new T.BoxGeometry(3.2,1.07,.11);
  function addBoard(path,distance,faceMaterial,label,height=1.07){
    const point=path.find(p=>p.distance>=distance);
    const sign=new T.Group();
    sign.name=label;
    // Texture the front and back of the solid panel directly.
    const panel=new T.Mesh(boardBody,[
      postMaterial,postMaterial,postMaterial,postMaterial,faceMaterial,faceMaterial
    ]);
    panel.scale.y=height/1.07;
    panel.position.y=2.35;
    sign.add(panel);
    const x=point.x+point.nx*5.7,z=point.z+point.nz*5.7;
    const base=Math.min(-.85,sampleHeight(x,z)-point.y-.2);
    const top=2.31;
    const postGeometry=new T.BoxGeometry(.09,top-base,.09);
    for(const side of [-1,1]){
      const post=new T.Mesh(postGeometry,postMaterial);
      post.position.set(side*1.13,(top+base)/2,0);
      sign.add(post);
    }
    sign.position.set(x,point.y,z);
    sign.rotation.y=Math.atan2(point.nz,-point.nx);
    scene.add(sign);
  }
  addBoard(west,105,signMaterial(bazarLabel,'Chisapani Bazar'),'Chisapani Bazar sign');
  const bridgeSign=signMaterial(bridgeLabel,'Karnali Bridge');
  addBoard(west,12,westBridgeBoard(),'West bridge sign',3.2/1.5);
  addBoard(east,12,bridgeSign,'East bridge sign');

  // Use the actual pavement outlines to keep banks from covering streets
  // as they converge. Bucket the outlines so distant terrain is skipped.
  const pavement=new Map();
  const bucketSize=24;
  let minPavedX=Infinity,maxPavedX=-Infinity,minPavedZ=Infinity,maxPavedZ=-Infinity;
  function register(outline){
    if(outline.length<3) return;
    for(const {x,z} of outline){
      minPavedX=Math.min(minPavedX,x);
      maxPavedX=Math.max(maxPavedX,x);
      minPavedZ=Math.min(minPavedZ,z);
      maxPavedZ=Math.max(maxPavedZ,z);
    }
    for(const key of pavementCells(outline,bucketSize)){
      if(!pavement.has(key)) pavement.set(key,[]);
      pavement.get(key).push(outline);
    }
  }
  for(const path of sideStreets){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      if(a.bridge&&b.bridge) continue;
      const edge=(p,side)=>({x:p.x+p.nx*p.width*side,z:p.z+p.nz*p.width*side});
      register(convexOutline([edge(a,1),edge(a,-1),edge(b,1),edge(b,-1)]));
    }
  }
  for(const {apron,inBazar} of junctions) if(apron&&inBazar) register(apron);

  function subtractOutline(points,outline){
    if(polygonArea(outline.reduce((poly,a,i)=>clipEdge(poly,a,outline[(i+1)%outline.length],1),points))<1e-6) return [points];
    const pieces=[];
    for(let i=0;i<outline.length&&points.length>=3;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      const outside=clipEdge(points,a,b,-1);
      if(polygonArea(outside)>1e-6) pieces.push(outside);
      points=clipEdge(points,a,b,1);
    }
    return pieces;
  }
  function outsidePavement(polygon){
    const overlaps=new Set();
    for(const key of pavementCells(polygon,bucketSize)){
      for(const outline of pavement.get(key)??[]) overlaps.add(outline);
    }
    let pieces=[polygon];
    for(const outline of overlaps) pieces=pieces.flatMap(poly=>subtractOutline(poly,outline));
    return pieces;
  }

  // Index the visible fill triangles once. A walker leaving the pavement
  // follows the shoulder right down to its seam with the elevation mesh.
  const fillCells=new Map();
  function indexWalkSurface(geometry){
    const pos=geometry.attributes.position,idx=geometry.index;
    for(let i=0;i<(idx?.count??pos.count);i+=3){
      const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
      const ax=pos.getX(a),az=pos.getZ(a),ay=pos.getY(a);
      const bx=pos.getX(b)-ax,bz=pos.getZ(b)-az,cx=pos.getX(c)-ax,cz=pos.getZ(c)-az;
      const det=bx*cz-bz*cx;
      if(Math.abs(det)<1e-8) continue;
      const triangle={ax,az,ay,bx,bz,cx,cz,by:pos.getY(b)-ay,cy:pos.getY(c)-ay,det};
      const x0=Math.floor((ax+Math.min(0,bx,cx))/16),x1=Math.floor((ax+Math.max(0,bx,cx))/16);
      const z0=Math.floor((az+Math.min(0,bz,cz))/16),z1=Math.floor((az+Math.max(0,bz,cz))/16);
      for(let x=x0;x<=x1;x++) for(let z=z0;z<=z1;z++){
        const key=x+','+z;
        if(!fillCells.has(key)) fillCells.set(key,[]);
        fillCells.get(key).push(triangle);
      }
    }
  }
  function fillHeight(x,z,ground){
    const triangles=fillCells.get(Math.floor(x/16)+','+Math.floor(z/16));
    if(!triangles) return ground;
    for(const t of triangles){
      const dx=x-t.ax,dz=z-t.az;
      const u=(dx*t.cz-dz*t.cx)/t.det,v=(t.bx*dz-t.bz*dx)/t.det;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001) ground=Math.max(ground,t.ay+u*t.by+v*t.cy);
    }
    return ground;
  }
  function addRoadsideGround({heightAt,surface,setTerrainUV}){
    const positions=[],indices=[];
    for(const path of paths){
      if(path[0].bazarConnector) continue;
      for(const side of [-1,1]){
        const first=positions.length/3;
        for(let index=0;index<path.length;index++){
          const p=path[index];
          const atAbutment=(path===west||path===east)
            ? T.MathUtils.smoothstep(p.distance,0,13) : 1;
          const edge=(p.localReference||p.frontage>0)?p.width-.09:p.width;
          const roadY=p.y-(p.crown??.015)*edge;
          const edgeX=p.x+p.nx*edge*side, edgeZ=p.z+p.nz*edge*side;
          const rise=Math.max(0,roadY-heightAt(edgeX,edgeZ));
          const normalReach=p.localReference?3.6+Math.min(rise*3.1,13):2.4+Math.min(rise*2.8,11);
          const reach=T.MathUtils.lerp(normalReach,Math.max(normalReach,15),p.frontage)*atAbutment;
          for(const fraction of [0,.10,.22,.38,.58,.78,1]){
            const offset=(edge+reach*fraction)*side;
            const x=p.x+p.nx*offset,z=p.z+p.nz*offset;
            const terrainY=heightAt(x,z);
            // Blend outward to the actual rendered triangles. Keep junction
            // pavement above any bank introduced by a neighbouring road.
            const blend=p.localReference?T.MathUtils.smoothstep(fraction,0,1):fraction;
            let y=T.MathUtils.lerp(roadY-.012,terrainY-(p.localReference?.055:.035),blend);
            if(p.frontage>0){
              const shoulderY=roadY-.07-Math.max(0,Math.abs(offset)-edge)*.16;
              const fill=p.frontage*(1-T.MathUtils.smoothstep(fraction,.55,1));
              y=T.MathUtils.lerp(y,Math.max(y,shoulderY),fill);
            }
            const apronY=junctionHeight(x,z);
            if(apronY!==null) y=Math.min(y,apronY-.07);
            const road=nearest(x,z);
            if(road&&road.distance<road.width){
              y=Math.min(y,(road.surfaceY??road.y-.015*road.distance)-.012);
            }
            if((p.marketLink||p.bazarConnector)&&p.frontage>0&&fraction<=.22&&apronY===null){
              const shoulder=roadY-.055-(Math.abs(offset)-edge)*.13;
              y=T.MathUtils.lerp(y,Math.max(y,shoulder),p.frontage);
            }
            positions.push(x,y,z);
          }
          if(index===0||(p.bridge&&path[index-1].bridge)) continue;
          const row=first+(index-1)*7;
          for(let col=0;col<6;col++){
            const a=row+col,b=a+1,c=a+7,d=b+7;
            if(side>0) indices.push(a,b,c,b,d,c);
            else indices.push(a,c,b,b,c,d);
          }
        }
      }
      if(path[0].localReference){
        // Seal the ends of the roadbed where a traced lane stops on a slope.
        for(const point of [path[0],path.at(-1)]){
          const base=positions.length/3;
          for(const side of [-1,1]){
            const offset=point.width*side;
            const x=point.x+point.nx*offset,z=point.z+point.nz*offset;
            const y=point.y-.015*point.width-.015;
            positions.push(x,y,z,x,Math.min(y-.10,heightAt(x,z)-.12),z);
          }
          indices.push(base,base+1,base+2,base+1,base+3,base+2);
        }
      }
    }
    for(const {x,z,y,apron,compact,terrainApron} of junctions){
      if(!compact||!apron||terrainApron) continue;
      const base=positions.length/3;
      for(const corner of apron){
        const dx=corner.x-x,dz=corner.z-z;
        const edge=Math.hypot(dx,dz);
        const rise=Math.max(0,y-heightAt(corner.x,corner.z));
        const reach=1.8+Math.min(4,rise*2.4);
        const outerX=corner.x+dx*reach/Math.max(edge,.2);
        const outerZ=corner.z+dz*reach/Math.max(edge,.2);
        const nearby=nearest(corner.x,corner.z);
        const top=nearby&&nearby.distance<nearby.width?Math.min(y,nearby.y-.045):y;
        positions.push(corner.x,top,corner.z,outerX,heightAt(outerX,outerZ)-.05,outerZ);
      }
      for(let i=0;i<apron.length;i++){
        const a=base+i*2,b=base+((i+1)%apron.length)*2;
        indices.push(a,a+1,b,a+1,b+1,b);
      }
    }
    const geometry=new T.BufferGeometry();
    const visible=[];
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const ax=positions[a*3],bx=positions[b*3],cx=positions[c*3];
      const az=positions[a*3+2],bz=positions[b*3+2],cz=positions[c*3+2];
      if(Math.max(ax,bx,cx)<minPavedX||Math.min(ax,bx,cx)>maxPavedX||
        Math.max(az,bz,cz)<minPavedZ||Math.min(az,bz,cz)>maxPavedZ){
        visible.push(a,b,c);
        continue;
      }
      const original=[a,b,c].map(index=>{
        const at=index*3;
        return {x:positions[at],y:positions[at+1],z:positions[at+2]};
      });
      const pieces=outsidePavement(original);
      if(pieces.length===1&&pieces[0]===original){
        visible.push(a,b,c);
        continue;
      }
      for(const poly of pieces){
        const start=positions.length/3;
        for(const {x,y,z} of poly) positions.push(x,y,z);
        for(let j=1;j<poly.length-1;j++) visible.push(start,start+j,start+j+1);
      }
    }
    const position=new T.Float32BufferAttribute(positions,3);
    const uv=new T.Float32BufferAttribute(new Float32Array(position.count*2),2);
    for(let i=0;i<position.count;i++) setTerrainUV(uv,i,position.getX(i),position.getZ(i));
    geometry.setAttribute('position',position);
    geometry.setAttribute('uv',uv);
    geometry.setIndex(visible);
    geometry.computeVertexNormals();
    const ground=new T.Mesh(geometry,surface);
    indexWalkSurface(geometry);
    ground.name='Road shoulders and embankments';
    addGroundTiles(scene,ground,360);
  }

  // Clip each paving strip to the actual elevation triangles. Subdividing
  // at the triangle edges prevents it from spanning slopes like a bridge.
  function addTerrainConnectors({heightAt,trianglesOver,terrainSurface,setTerrainUV}){
    const fixedJunctions=junctions.filter(j=>j.connector&&j.apron&&!j.terrainApron);
    function anchor(x,z,ground){
      let best=0,total=0,weight=0;
      for(const junction of fixedJunctions){
        const distance=Math.hypot(x-junction.x,z-junction.z);
        const reach=junction.onHighway?19:14;
        if(distance>reach) continue;
        const strength=1-T.MathUtils.smoothstep(distance,junction.onHighway?11:5,reach);
        if(strength===0) continue;
        if(junction.apron.every((a,i)=>cross(a,junction.apron[(i+1)%junction.apron.length],{x,z})>=-1e-5)){
          return junction.y-.025;
        }
        best=Math.max(best,strength);
        total+=(junction.y-.025)*strength**3;
        weight+=strength**3;
      }
      return weight?T.MathUtils.lerp(ground,total/weight,best):ground;
    }
    connectorSurface=(x,z)=>{
      const ground=heightAt(x,z);
      return Math.max(ground,anchor(x,z,ground))+.025;
    };
    const roadVertices=[],shoulderVertices=[],fillVertices=[];
    function stamp(outline,buffer,elevation){
      if(outline.length<3) return;
      const patches=buffer===roadVertices?
        (outline.some(p=>nearBazarJunction(p.x,p.z))?
          claimJunctionPavement(outline):[outline]):outsidePavement(outline);
      for(const patch of patches){
        for(const triangle of trianglesOver(patch)){
          const polygon=triangle.reduce((points,a,i)=>
            clipEdge(points,a,triangle[(i+1)%3],1),patch);
          for(let i=1;i<polygon.length-1;i++){
            for(const point of [polygon[0],polygon[i+1],polygon[i]]){
              buffer.push(point.x,elevation(point.x,point.z),point.z);
            }
          }
        }
      }
    }
    for(const {apron,terrainApron} of junctions){
      if(terrainApron&&apron) stamp(apron,roadVertices,connectorSurface);
    }
    for(const path of sideStreets){
      if(!path[0].bazarConnector) continue;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i];
        const width=a.width;
        const edge=(point,offset)=>({x:point.x+point.nx*offset,z:point.z+point.nz*offset});
        const strip=(left,right)=>convexOutline([edge(a,left),edge(a,right),edge(b,left),edge(b,right)]);
        stamp(strip(-width,width),roadVertices,connectorSurface);
        for(const sign of [-1,1]){
          // Carry junction ramps into the dirt verge so they have earth
          // beneath them where the built pavement joins the terrain.
          const extent=3.2;
          const dx=b.x-a.x,dz=b.z-a.z,lengthSq=dx*dx+dz*dz;
          if(lengthSq<.0001) continue;
          const nearRamp=fixedJunctions.some(j=>Math.hypot(j.x-a.x,j.z-a.z)<24);
          for(const [inner,outer] of [[0,.65],[.65,1.55],[1.55,extent]]){
            if(inner>0&&!nearRamp) continue;
            const buffer=inner===0?shoulderVertices:fillVertices;
            stamp(strip(sign*(width+inner),sign*(width+outer)),buffer,(x,z)=>{
              const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/lengthSq,0,1);
              const setback=Math.max(0,Math.hypot(x-a.x-dx*t,z-a.z-dz*t)-width);
              const native=heightAt(x,z);
              const blend=1-T.MathUtils.smoothstep(setback,.35,extent);
              return T.MathUtils.lerp(native,anchor(x,z,native),blend)+.008;
            });
          }
        }
      }
    }
    for(const [vertices,surface,name] of [[roadVertices,paved,'Terrain-fitted Bazar pavement'],
      [shoulderVertices,shoulder,'Terrain-fitted Bazar shoulders'],
      [fillVertices,terrainSurface,'Bazar junction earthwork']]){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      const uv=new T.Float32BufferAttribute(new Float32Array(vertices.length*2/3),2);
      const applyUV=surface===terrainSurface?setTerrainUV:setPavementUV;
      for(let i=0;i<vertices.length/3;i++) applyUV(uv,i,vertices[i*3],vertices[i*3+2]);
      geometry.setAttribute('uv',uv);
      geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,surface);
      indexWalkSurface(geometry);
      mesh.name=name;
      mesh.receiveShadow=true;
      scene.add(mesh);
    }
  }

  function roadPose(station,lateral,street=-1){
    return pathPose(street===-1?west:sideStreets[street],station,lateral);
  }

  function pathPose(path,station,lateral){
    if(!path||station<0||station>=path.at(-1).distance) return null;
    let lo=0,hi=path.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(path[mid].distance<=station) lo=mid;
      else hi=mid;
    }
    const a=path[lo],b=path[hi];
    const t=(station-a.distance)/(b.distance-a.distance);
    const nx=T.MathUtils.lerp(a.nx,b.nx,t),nz=T.MathUtils.lerp(a.nz,b.nz,t);
    const x=T.MathUtils.lerp(a.x,b.x,t)+nx*lateral;
    const z=T.MathUtils.lerp(a.z,b.z,t)+nz*lateral;
    const y=junctionHeight(x,z)??(a.bazarConnector&&connectorSurface?connectorSurface(x,z):
      T.MathUtils.lerp(a.y,b.y,t)-T.MathUtils.lerp(a.crown??.015,b.crown??.015,t)*Math.min(Math.abs(lateral),a.width));
    return {x,y,z,yaw:Math.atan2(nz,-nx)};
  }

  function* highwayVergeSites(random,spacing=1){
    for(const [path,first] of [[west,620],[east,260]]){
      let side=random()<.5?-1:1;
      for(let station=first+random()*85;station<path.at(-1).distance-35;station+=(85+random()*140)*spacing){
        const offset=path[0].width+7+random()*12;
        const {x,z}=pathPose(path,station,side*offset);
        yield [x,z,5+random()*5];
        if(random()<.72) side=-side;
      }
    }
  }

  // The regular highway planting already covers the open country beyond
  // town. Leave long gaps and switch sides through the market approach.
  function* westVergeSites(random){
    const limit=Math.min(620,west.at(-1).distance-18);
    for(let station=27;station<limit;station+=23+random()*34){
      const side=random()<.5?-1:1;
      if(side>0&&Math.abs(station-105)<11) continue;
      const offset=west[0].width+6+random()*4;
      const {x,z}=pathPose(west,station,side*offset);
      if(junctionHeight(x,z)===null) yield [x,z,5.6+random()*3.7];
    }
  }

  const bridgeLength=end-start;
  const trafficRoute={
    start:-Math.min(390,west.at(-1).distance-.01),
    end:bridgeLength+Math.min(390,east.at(-1).distance-.01),
    pose(station,lateral){
      // Stations increase eastbound and positive lateral is to the right.
      if(station<0){
        const pose=pathPose(west,-station,-lateral);
        return pose&&{...pose,yaw:pose.yaw+Math.PI};
      }
      if(station>bridgeLength) return pathPose(east,station-bridgeLength,lateral);
      const x=start+station;
      return {x,y:deckSurface(x,lateral),z:lateral,yaw:Math.PI/2};
    }
  };

  function spot(path,metres){
    const index=path.findIndex(p=>p.distance>=metres);
    const p=path[index],n=path[index+1];
    return {x:p.x,z:p.z,yaw:Math.atan2(p.x-n.x,p.z-n.z),pitch:.03};
  }
  function junctionGrade(x,z,terrainY){
    let y=terrainY;
    for(const junction of junctions){
      if(junction.connector&&!junction.onHighway) continue;
      const distanceSq=(x-junction.x)**2+(z-junction.z)**2;
      const outer=junction.compact?18:42;
      if(distanceSq>=outer**2) continue;
      const blend=1-T.MathUtils.smoothstep(Math.sqrt(distanceSq),junction.compact?5:23,outer);
      y=Math.min(y,T.MathUtils.lerp(terrainY,junction.y-.45,blend));
    }
    return y;
  }
  function junctionHeight(x,z){
    const point={x,z};
    for(const {x:cx,z:cz,y,apron,terrainApron,marketApron} of junctions){
      if(!apron||(x-cx)**2+(z-cz)**2>16**2) continue;
      if(apron.every((a,i)=>cross(a,apron[(i+1)%apron.length],point)>=-1e-5))
        return terrainApron&&connectorSurface?connectorSurface(x,z):y+(marketApron?0:.018);
    }
    return null;
  }
  function clearJunctionTerrain(lowerTerrain){
    for(const {x,z,apron,compact,terrainApron} of junctions){
      if(!apron||terrainApron) continue;
      const reach=compact?7:15;
      for(let dx=-reach;dx<=reach;dx++){
        for(let dz=-reach;dz<=reach;dz++){
          const px=x+dx,pz=z+dz;
          const height=junctionHeight(px,pz);
          if(height!==null) lowerTerrain(px,pz,height);
        }
      }
    }
    paths.forEach((path,pathIndex)=>{
      if(path[0].bazarConnector) return;
      const approaches=joins[pathIndex].filter(join=>join.onHighway);
      if(!approaches.length) return;
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i];
        if((a.bridge&&b.bridge)||!approaches.some(join=>Math.abs(path[join.index].distance-a.distance)<35)) continue;
        const steps=Math.max(1,Math.ceil(b.distance-a.distance));
        const across=Math.ceil(a.width*2);
        for(let j=0;j<=steps;j++){
          const t=j/steps;
          for(let k=0;k<=across;k++){
            const offset=T.MathUtils.lerp(-a.width,a.width,k/across);
            const x=T.MathUtils.lerp(a.x+a.nx*offset,b.x+b.nx*offset,t);
            const z=T.MathUtils.lerp(a.z+a.nz*offset,b.z+b.nz*offset,t);
            const y=T.MathUtils.lerp(a.y,b.y,t)-T.MathUtils.lerp(a.crown??.015,b.crown??.015,t)*Math.abs(offset);
            lowerTerrain(x,z,y);
          }
        }
      }
    });
  }
  function clearRoadTerrain(lowerTerrain){
    const bazarPaths=new Set(sideStreets);
    for(const path of paths){
      if(path[0].bazarConnector) continue;
      for(const [index,a] of path.entries()){
        const b=path[index+1];
        if(b&&bazarPaths.has(path)&&!(a.bridge&&b.bridge)){
          const steps=Math.max(1,Math.ceil((b.distance-a.distance)*2));
          const across=Math.ceil(a.width*4);
          for(let step=0;step<=steps;step++){
            const t=step/steps;
            for(let side=0;side<=across;side++){
              const offset=T.MathUtils.lerp(-a.width,a.width,side/across);
              lowerTerrain(T.MathUtils.lerp(a.x+a.nx*offset,b.x+b.nx*offset,t),
                T.MathUtils.lerp(a.z+a.nz*offset,b.z+b.nz*offset,t),
                T.MathUtils.lerp(a.y,b.y,t)-T.MathUtils.lerp(a.crown??.015,b.crown??.015,t)*Math.abs(offset));
            }
          }
        }
        if(a.bridge||!index||index===path.length-1) continue;
        for(const side of [-.96,0,.96]){
          const offset=a.width*side;
          const x=a.x+a.nx*offset,z=a.z+a.nz*offset;
          lowerTerrain(x,z,a.y-(a.crown??.015)*Math.abs(offset));
        }
      }
    }
  }
  function lightStreets(ground,occupied,night){
    // Beyond the market bend, westbound stations increase with local Z.
    // Include the homes set back from the highway along the last side lane.
    const lastHouseZ=Math.max(...data.buildings.map(lot=>Math.max(...lot.map(([,z])=>z))));
    const westEnd=west.find(p=>p.z>=lastHouseZ)?.distance??west.at(-1).distance;
    addStreetLights({scene,paths:sideStreets,west,westEnd,junctionHeight,pose:roadPose,nearest,ground,occupied,night,wear});
  }
  return {lightStreets,nearest,fillHeight,fitBuildingFootprint,terrainDistance,roadPose,highwayVergeSites,westVergeSites,trafficRoute,addRoadsideGround,addTerrainConnectors,junctionGrade,junctionHeight,clearRoadTerrain,clearJunctionTerrain,townStop:spot(west,89),eastStop:spot(east,228),
    westHighwayStop:spot(west,west.at(-1).distance-140),eastHighwayStop:spot(east,east.at(-1).distance-140)};
}
