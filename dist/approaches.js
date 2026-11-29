import * as T from 'three';

const cell=48;
const clamp=T.MathUtils.clamp;
const bazarLabel='चिसापानी बजार';
const bridgeLabel='कर्णाली पुल';
const devanagari='700 88px "Noto Sans Devanagari"';

export function setPavementUV(uv,index,x,z){
  uv.setXY(index,x/12,z/6);
}

function makePath(points,{sampleHeight,joinHeight,width,area}){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
  const raw=curve.getSpacedPoints(Math.ceil(curve.getLength()/3.4));
  const heights=raw.map(p=>sampleHeight(p.x,p.z));
  let distance=0;
  return raw.map((p,index)=>{
    if(index>0) distance+=p.distanceTo(raw[index-1]);
    const start=Math.max(0,index-2), end=Math.min(raw.length,index+3);
    const terrain=heights.slice(start,end).reduce((total,y)=>total+y,0)/(end-start);
    const y=joinHeight===undefined?terrain+.08:
      T.MathUtils.lerp(joinHeight,terrain+.12,T.MathUtils.smoothstep(distance,0,75));
    const tangent=raw[Math.min(index+1,raw.length-1)].clone().sub(raw[Math.max(0,index-1)]).normalize();
    return {x:p.x,z:p.z,y,distance,nx:-tangent.z,nz:tangent.x,width,area};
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

export async function buildApproaches({data,scene,start,end,grade,sampleHeight,roadTexture,halfRoadWidth}){
  const westPoints=[[start,0],[start-15,0],...data.west.slice(1)];
  const eastPoints=[[end,0],[end+16,0],...data.east.slice(1).map(([x,z],i)=>
    [x,z*T.MathUtils.smoothstep(i,0,4)])];
  const west=makePath(westPoints,{sampleHeight,joinHeight:grade(start),width:halfRoadWidth,area:'Chisapani Bazar'});
  const east=makePath(eastPoints,{sampleHeight,joinHeight:grade(end),width:halfRoadWidth,area:'Bardiya approach'});
  // Match the bridge cross-section exactly at each abutment.
  west[0].nx=east[0].nx=0;
  west[0].nz=-1;
  east[0].nz=1;
  const sideStreets=data.streets.map(points=>makePath(points,{
    sampleHeight,width:2.15,area:'Chisapani Bazar'
  }));
  const paths=[west,east,...sideStreets];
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

  function nearest(x,z,highwayOnly=false){
    const entries=index.get(Math.floor(x/cell)+','+Math.floor(z/cell));
    if(!entries) return null;
    let bestSq=Infinity, closest=null;
    for(const entry of entries){
      const {a,dx,dz,lengthSq}=entry;
      if(highwayOnly&&a.width!==halfRoadWidth) continue;
      const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/lengthSq,0,1);
      const px=a.x+dx*t,pz=a.z+dz*t;
      const distanceSq=(x-px)**2+(z-pz)**2;
      if(distanceSq<bestSq){
        bestSq=distanceSq;
        closest={entry,t,x:px,z:pz};
      }
    }
    if(!closest) return null;
    const {entry,t}=closest;
    const {a,b}=entry;
    return {x:closest.x,z:closest.z,distance:Math.sqrt(bestSq),
      y:T.MathUtils.lerp(a.y,b.y,t),width:a.width,area:a.area};
  }

  for(const street of sideStreets){
    for(const point of street){
      const highway=nearest(point.x,point.z,true);
      if(!highway||highway.distance>=20) continue;
      const merge=1-T.MathUtils.smoothstep(highway.distance,halfRoadWidth+1,20);
      const gradeAtJunction=highway.y-.015*Math.min(highway.distance,halfRoadWidth);
      point.y=T.MathUtils.lerp(point.y,gradeAtJunction-.008,merge);
    }
  }

  const paved=new T.MeshStandardMaterial({map:roadTexture,roughness:1,side:T.DoubleSide});
  const shoulder=new T.MeshStandardMaterial({color:0x84765b,roughness:1,side:T.DoubleSide});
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
  for(const path of paths){
    const width=path[0].width,main=width>3;
    addRibbon([path],shoulder,scene,-width-.58,width+.58,-.026);
    addRibbon([path],paved,scene,-width,0);
    addRibbon([path],paved,scene,0,width);
    if(main){
      addRibbon(dashes(path,9),marking,scene,-.05,.05,.009);
      const edges=dashes(path,4);
      addRibbon(edges,edgePaint,scene,-width+.13,-width+.23,.008);
      addRibbon(edges,edgePaint,scene,width-.23,width-.13,.008);
    }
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
          for(const fraction of [0,.18,.46,.75,1]){
            const offset=(edge+reach*fraction)*side;
            const x=p.x+p.nx*offset,z=p.z+p.nz*offset;
            const terrainY=heightAt(x,z);
            // Blend outward to the actual rendered triangles. Keep junction
            // pavement above any bank introduced by a neighbouring road.
            let y=T.MathUtils.lerp(roadY-.012,terrainY-.035,fraction);
            const road=nearest(x,z);
            if(road&&road.distance<road.width){
              y=Math.min(y,road.y-.015*road.distance-.012);
            }
            positions.push(x,y,z);
          }
          if(index===0) continue;
          const row=first+(index-1)*5;
          for(let col=0;col<4;col++){
            const a=row+col,b=a+1,c=a+5,d=b+5;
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

  function spot(path,metres){
    const index=path.findIndex(p=>p.distance>=metres);
    const p=path[index],n=path[index+1];
    return {x:p.x,z:p.z,yaw:Math.atan2(p.x-n.x,p.z-n.z),pitch:.03};
  }
  return {nearest,addRoadsideGround,townStop:spot(west,89),eastStop:spot(east,228)};
}
