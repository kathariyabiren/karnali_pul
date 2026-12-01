import * as T from 'three';
import {noiseSource} from './landscape.js?v=aerial-and-steel';

const cell=48;
const clamp=T.MathUtils.clamp;
const bazarLabel='चिसापानी बजार';
const bridgeLabel='कर्णाली पुल';
const devanagari='700 88px "Noto Sans Devanagari"';

export function setPavementUV(uv,index,x,z){
  uv.setXY(index,x/12,z/6);
}

export function addPavementDetail(surface,gravel=false){
  surface.customProgramCacheKey=()=>gravel?'gravel-road':'asphalt-road';
  surface.onBeforeCompile=shader=>{
    shader.vertexShader=`varying vec2 pavementPosition;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        pavementPosition=(modelMatrix*vec4(transformed,1.)).xz;`);
    shader.fragmentShader=`
      varying vec2 pavementPosition;
      ${noiseSource}
      ${shader.fragmentShader}
    `.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 asphalt=pavementPosition;
      float coarse=valueNoise(asphalt*.37);
      float irregular=valueNoise(rotateNoise(asphalt)*1.48+coarse*3.);
      float detail=1.-smoothstep(.18,.85,max(length(dFdx(asphalt)),length(dFdy(asphalt))));
      ${gravel?`
      float footprint=max(length(dFdx(asphalt)),length(dFdy(asphalt)));
      float stones=valueNoise(rotateNoise(asphalt)*17.);
      float flecks=smoothstep(.53,.85,stones)*(1.-smoothstep(.032,.11,footprint));
      float ruts=valueNoise(rotateNoise(asphalt)*vec2(2.6,.53));
      diffuseColor.rgb*=.76+coarse*.30+(irregular-.5)*.17*detail+(ruts-.5)*.07+flecks*.17;
      `:`diffuseColor.rgb*=.91+coarse*.19+(irregular-.5)*.16*detail;`}`);
  };
}

function makePath(points,{sampleHeight,joinHeight,width,area,kind,bridges=[],waterHeight}){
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
      const point=step===0||structure
        ?new T.Vector3(T.MathUtils.lerp(a[0],b[0],fraction),0,T.MathUtils.lerp(a[1],b[1],fraction))
        :curve.getPoint((leg+fraction)/(points.length-1));
      push(point,step===0?a.join(','):null);
    }
  }
  const last=points.at(-1);
  nodes.push(raw.length);
  push(new T.Vector3(last[0],0,last[1]),last.join(','));

  const terrain=raw.map(({point})=>sampleHeight(point.x,point.z));
  const radius=kind==='highway'?30:kind==='local'?21:14;
  const maxGrade=kind==='highway'?.095:kind==='local'?.16:kind==='track'?.24:.38;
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
    return {x:p.x,z:p.z,y:heights[index],distance,nx:-tangent.z,nz:tangent.x,width,area,kind,node,
      bridge:spans.has(index),spanStart:spanStarts.has(index)};
  });
}

function addRibbon(paths,surface,scene,inner,outer,lift=0){
  const vertices=[],indices=[];
  for(const path of paths){
    const offset=vertices.length;
    for(const p of path){
      for(const side of [inner,outer]){
        const x=p.x+p.nx*side,z=p.z+p.nz*side;
        vertices.push(x,p.y-.015*Math.min(Math.abs(side),p.width)+lift,z);
      }
      if(vertices.length>offset+6){
        const i=vertices.length/3-4;
        indices.push(i,i+1,i+2,i+1,i+3,i+2);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const uv=new T.Float32BufferAttribute(new Float32Array(vertices.length*2/3),2);
  for(let index=0;index<vertices.length/3;index++){
    setPavementUV(uv,index,vertices[index*3],vertices[index*3+2]);
  }
  geometry.setAttribute('uv',uv);
  geometry.setIndex(indices);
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
      kind:kind==='track'||kind==='path'?kind:'local',
      width:road.halfWidth??(kind==='path'?1.05:kind==='track'?1.55:2.15),
      area:road.name??(road.osmWay?'Local road':'Chisapani Bazar')});
  };
  const sideStreets=data.streets.map(road=>local({...road,name:'Chisapani Bazar'}));
  const extendedRoads=network.roads.map(local);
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
  for(const shared of mappedNodes.values()){
    if(new Set(shared.map(entry=>entry.pathIndex)).size<2) continue;
    const onHighway=shared[0].pathIndex<2;
    const first=shared[0].point;
    const y=onHighway?first.y:shared.reduce((total,entry)=>total+entry.point.y,0)/shared.length;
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
    if(onHighway&&needsApron){
      const corners=[];
      for(const {pathIndex,i} of shared){
        const path=paths[pathIndex],origin=path[i];
        for(const direction of [-1,1]){
          let end=i+direction;
          if(end<0||end>=path.length) continue;
          const reach=pathIndex<2?8:7;
          while(path[end+direction]&&Math.abs(path[end].distance-origin.distance)<reach) end+=direction;
          const row=path[end];
          for(const side of [-1,1]){
            corners.push({x:row.x+row.nx*row.width*side,z:row.z+row.nz*row.width*side});
          }
        }
      }
      apron=convexOutline(corners);
    }
    junctions.push({x:first.x,z:first.z,y,onHighway,apron});
    // Flatten through the apron ends, then give the narrower street room
    // to climb back to its own grade without a steep lip at the highway.
    for(const entry of shared) joins[entry.pathIndex].push({index:entry.i,y,onHighway});
  }
  paths.forEach((path,pathIndex)=>{
    for(const point of path){
      let strongest=0, target=point.y;
      for(const join of joins[pathIndex]){
        const distance=Math.abs(path[join.index].distance-point.distance);
        const highway=join.onHighway;
        const strength=1-T.MathUtils.smoothstep(distance,highway?11:2.6,
          highway?(pathIndex<2?24:34):11);
        if(strength>strongest){
          strongest=strength;
          target=join.y-(join.onHighway&&pathIndex>=2?.007:0);
        }
      }
      point.y=T.MathUtils.lerp(point.y,target,strongest);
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
      y:T.MathUtils.lerp(a.y,b.y,t),yaw:Math.atan2(-entry.dx,-entry.dz),width:a.width,area:a.area,bridge:a.bridge&&b.bridge};
  }

  const paved=new T.MeshStandardMaterial({map:roadTexture,roughness:1,side:T.DoubleSide});
  addPavementDetail(paved);
  for(const junction of junctions){
    if(!junction.apron) continue;
    const outline=junction.apron.map(({x,z})=>new T.Vector2(x,-z));
    const geometry=new T.ShapeGeometry(new T.Shape(outline));
    const position=geometry.attributes.position, uv=geometry.attributes.uv;
    for(let i=0;i<position.count;i++) setPavementUV(uv,i,position.getX(i),-position.getY(i));
    const apron=new T.Mesh(geometry,paved);
    apron.rotation.x=-Math.PI/2;
    apron.position.y=junction.y+.018;
    apron.receiveShadow=true;
    scene.add(apron);
  }
  const shoulder=new T.MeshStandardMaterial({color:0x84765b,roughness:1,side:T.DoubleSide});
  addPavementDetail(shoulder,true);
  const marking=new T.MeshStandardMaterial({color:0xc7c5b2,roughness:1,side:T.DoubleSide});
  const edgePaint=new T.MeshStandardMaterial({color:0xd6a737,roughness:1,side:T.DoubleSide});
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
    const shoulderWidth=road?.halfWidth===undefined?.58:.22;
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
    addRibbon(paths,surface,scene,inner,outer,lift);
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
    const lettering=new T.CanvasTexture(board);
    lettering.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map:lettering,roughness:.93});
  }
  const postMaterial=new T.MeshStandardMaterial({color:0x888b79,roughness:.9});
  const boardFace=new T.PlaneGeometry(3.2,1.07);
  const boardBody=new T.BoxGeometry(3.2,1.07,.07);
  function addBoard(path,distance,faceMaterial){
    const point=path.find(p=>p.distance>=distance);
    const sign=new T.Group();
    for(const side of [-1,1]){
      const face=new T.Mesh(boardFace,faceMaterial);
      face.position.set(0,2.35,side*.038);
      face.rotation.y=side<0?Math.PI:0;
      sign.add(face);
    }
    const back=new T.Mesh(boardBody,postMaterial);
    back.position.y=2.35;
    sign.add(back);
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
  addBoard(west,105,signMaterial(bazarLabel,'Chisapani Bazar'));
  const bridgeSign=signMaterial(bridgeLabel,'Karanali Bridge');
  addBoard(west,12,bridgeSign);
  addBoard(east,12,bridgeSign);

  function addRoadsideGround({heightAt,surface,setTerrainUV}){
    const positions=[],indices=[];
    for(const path of paths){
      for(const side of [-1,1]){
        const first=positions.length/3;
        for(let index=0;index<path.length;index++){
          const p=path[index];
          const atAbutment=(path===west||path===east)
            ? T.MathUtils.smoothstep(p.distance,0,13) : 1;
          const edge=p.width;
          const roadY=p.y-.015*edge;
          const edgeX=p.x+p.nx*edge*side, edgeZ=p.z+p.nz*edge*side;
          const rise=Math.max(0,roadY-heightAt(edgeX,edgeZ));
          const reach=(2.4+Math.min(rise*2.8,11))*atAbutment;
          for(const fraction of [0,.10,.22,.38,.58,.78,1]){
            const offset=(edge+reach*fraction)*side;
            const x=p.x+p.nx*offset,z=p.z+p.nz*offset;
            const terrainY=heightAt(x,z);
            // Blend outward to the actual rendered triangles. Keep junction
            // pavement above any bank introduced by a neighbouring road.
            let y=T.MathUtils.lerp(roadY-.012,terrainY-.035,fraction);
            const apronY=junctionHeight(x,z);
            if(apronY!==null) y=Math.min(y,apronY-.07);
            const road=nearest(x,z);
            if(road&&road.distance<road.width){
              y=Math.min(y,road.y-.015*road.distance-.012);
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
    }
    const geometry=new T.BufferGeometry();
    const position=new T.Float32BufferAttribute(positions,3);
    const uv=new T.Float32BufferAttribute(new Float32Array(position.count*2),2);
    for(let i=0;i<position.count;i++) setTerrainUV(uv,i,position.getX(i),position.getZ(i));
    geometry.setAttribute('position',position);
    geometry.setAttribute('uv',uv);
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const ground=new T.Mesh(geometry,surface);
    ground.receiveShadow=true;
    scene.add(ground);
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
    const y=junctionHeight(x,z)??T.MathUtils.lerp(a.y,b.y,t)-.015*Math.min(Math.abs(lateral),a.width);
    return {x,y,z,yaw:Math.atan2(nz,-nx)};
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
      const distanceSq=(x-junction.x)**2+(z-junction.z)**2;
      if(distanceSq>=42**2) continue;
      const blend=1-T.MathUtils.smoothstep(Math.sqrt(distanceSq),23,42);
      y=Math.min(y,T.MathUtils.lerp(terrainY,junction.y-.45,blend));
    }
    return y;
  }
  function junctionHeight(x,z){
    const point={x,z};
    for(const {x:cx,z:cz,y,apron} of junctions){
      if(!apron||(x-cx)**2+(z-cz)**2>16**2) continue;
      if(apron.every((a,i)=>cross(a,apron[(i+1)%apron.length],point)>=-1e-5)) return y+.018;
    }
    return null;
  }
  function clearJunctionTerrain(lowerTerrain){
    for(const {x,z,apron} of junctions){
      if(!apron) continue;
      for(let dx=-15;dx<=15;dx++){
        for(let dz=-15;dz<=15;dz++){
          const px=x+dx,pz=z+dz;
          const height=junctionHeight(px,pz);
          if(height!==null) lowerTerrain(px,pz,height);
        }
      }
    }
    paths.forEach((path,pathIndex)=>{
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
            const y=T.MathUtils.lerp(a.y,b.y,t)-.015*Math.abs(offset);
            lowerTerrain(x,z,y);
          }
        }
      }
    });
  }
  function clearRoadTerrain(lowerTerrain){
    for(const path of paths){
      for(const [index,a] of path.entries()){
        if(a.bridge||!index||index===path.length-1) continue;
        for(const side of [-.96,0,.96]){
          const offset=a.width*side;
          const x=a.x+a.nx*offset,z=a.z+a.nz*offset;
          lowerTerrain(x,z,a.y-.015*Math.abs(offset));
        }
      }
    }
  }
  return {nearest,terrainDistance,roadPose,trafficRoute,addRoadsideGround,junctionGrade,junctionHeight,clearRoadTerrain,clearJunctionTerrain,townStop:spot(west,89),eastStop:spot(east,228),
    westHighwayStop:spot(west,west.at(-1).distance-140),eastHighwayStop:spot(east,east.at(-1).distance-140)};
}
