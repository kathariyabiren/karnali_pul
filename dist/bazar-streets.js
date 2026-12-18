import * as T from 'three';

// Bake the street profiles once in plan view. Every road triangle and apron
// samples the same wear at a given point, even where several lanes meet.
export function streetWear(paths){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  // Cover the full market bend and west approach in the same texture.
  const pixelsX=3,pixelsZ=1.65;
  const scale=new T.Vector2(pixelsX/canvas.width,pixelsZ/canvas.height);
  ctx.setTransform(pixelsX,0,0,pixelsZ,850*pixelsX,570*pixelsZ);
  ctx.fillStyle='black';
  ctx.fillRect(-850,-570,canvas.width/pixelsX,canvas.height/pixelsZ);
  ctx.lineJoin=ctx.lineCap='round';
  ctx.globalCompositeOperation='lighten';
  for(const path of paths){
    const {width,kind}=path[0];
    const gravel=kind==='track'||kind==='path';
    function stroke(offset,radius,color){
      ctx.strokeStyle=color;
      ctx.lineWidth=2*radius;
      ctx.beginPath();
      for(const p of path){
        const side=offset?offset+.075*Math.sin(p.distance*.23):0;
        ctx.lineTo(p.x+side*p.nx,p.z+side*p.nz);
      }
      ctx.stroke();
    }
    stroke(0,width+.35,gravel?'#400086':'#400000');
    if(gravel) stroke(0,width-.15,'#0000ff');
    stroke(0,width-.04,'#900000');
    stroke(0,width-.36,'#ff0000');
    for(const side of [-1,1]){
      const offset=side*Math.min(width*.48,.78);
      stroke(offset,.36,'#005800');
      stroke(offset,.17,'#00ff00');
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  return {map,scale,night:{value:0}};
}

// A single shared set of pole and lamp parts. The spans follow the street
// only where both endpoints and the intervening line clear the buildings.
export function addStreetLights({scene,paths,west,westEnd,pose,nearest,ground,occupied,night,wear,junctionHeight}){
  const posts=[],wires=[],pieces=[],bulbs=[];
  const up=new T.Vector3(0,1,0),dummy=new T.Object3D();
  function beam(a,b,width,color){
    const delta=b.clone().sub(a);
    dummy.position.lerpVectors(a,b,.5);
    dummy.scale.set(width,delta.length(),width);
    dummy.quaternion.setFromUnitVectors(up,delta.normalize());
    dummy.updateMatrix();
    pieces.push([dummy.matrix.clone(),color]);
  }
  // Use the same -1 route index as roadPose. End the run at the last settled block.
  for(const [i,path] of [[-1,west],...paths.entries()]){
    const highway=i===-1;
    const {width,kind}=path[0];
    if(kind==='path'||path.at(-1).distance<45) continue;
    const interval=highway?30:i===0?27:39;
    const start=highway?24:14+i%5*3;
    const end=Math.min(path.at(-1).distance-6,highway?westEnd:600);
    let last=null;
    const stations=[];
    for(let d=start;d<end;d+=interval) stations.push(d);
    if(highway){
      // Keep the final light beside the last house, even after a bridge span.
      if(end-stations.at(-1)<17) stations.pop();
      stations.push(end);
    }
    for(const station of stations){
      // Shift along the same verge before changing sides at a driveway.
      const preferred=highway?(last?.side??-1):1;
      site: for(const side of [preferred,-preferred]){
        for(const shift of highway?[0,-4,4,-8,8]:[0]){
          const d=station+shift;
          if(highway&&(d>end||Math.abs(d-12)<9||Math.abs(d-105)<9)) continue;
          const center=pose(d,0,i);
          if(!highway&&(center.x< -828||center.z< -510||center.z>80)) continue;
          const {x,z}=pose(d,side*(width+(highway?1.55:1.05)),i);
          if(highway&&junctionHeight(x,z)!==null) continue;
          const road=nearest(x,z);
          if(!road||road.bridge||road.distance<road.width+.86||
            posts.some(p=>Math.hypot(x-p.x,z-p.z)<17)) continue;
          if([[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]].some(([dx,dz])=>occupied(x+dx,z+dz))) continue;
          const y=ground(x,z);
          const drop=center.y-y;
          if(Math.abs(drop)>1.15) continue;
          const base=new T.Vector3(x,y,z);
          const inward=new T.Vector3(center.x-x,0,center.z-z).normalize();
          const at=(h,reach=0)=>base.clone().addScaledVector(up,h).addScaledVector(inward,reach);
          const rise=highway?1.75+drop:0;
          beam(at(-.65),at(7.25+rise),highway?.21:.17,0x99978b);
          beam(at(-.25),at(.65),.23,0x706d63);
          beam(at(6.96+rise,-.52),at(6.96+rise,.52),.085,0x494c49);
          const tips=[-.4,.4].map(offset=>{
            beam(at(6.98+rise,offset),at(7.17+rise,offset),.096,0x373638);
            return at(7.16+rise,offset);
          });
          const reach=highway?3.1:1.49;
          beam(at(5.42+rise),at(5.99+rise,reach-.31),highway?.09:.065,0x696f6c);
          beam(at(5.99+rise,reach-.31),at(5.99+rise,reach+.31),.22,0x515a5b);
          bulbs.push({point:at(5.875+rise,reach),radius:highway?10:6});
          // Carry the cables over short bridge spans, keeping posts on land.
          const length=last?.base.distanceTo(base);
          if(last&&last.side===side&&length<(highway?72:interval*1.4)){
            const segments=Math.max(16,Math.ceil(length/2));
            const sag=highway?length*.026:.775;
            for(const [k,end] of tips.entries()){
              const span=[];
              for(let j=0;j<=segments;j++){
                const t=j/segments,p=last.tips[k].clone().lerp(end,t);
                if(occupied(p.x,p.z)) break;
                p.y-=4*sag*t*(1-t);
                span.push(p);
              }
              if(span.length===segments+1) for(let j=1;j<span.length;j++) wires.push(span[j-1],span[j]);
            }
          }
          posts.push(base);
          last={side,tips,base};
          break site;
        }
      }
    }
  }
  // Store soft pools in the unused alpha channel. No per-lamp light
  // passes or extra geometry on top of the road.
  const ctx=wear.map.image.getContext('2d');
  ctx.globalCompositeOperation='destination-out';
  for(const {point:{x,z},radius} of bulbs){
    const pool=ctx.createRadialGradient(x,z,0,x,z,radius);
    pool.addColorStop(0,'rgba(0,0,0,.88)');
    pool.addColorStop(.5,'rgba(0,0,0,.44)');
    pool.addColorStop(1,'transparent');
    ctx.fillStyle=pool;
    ctx.fillRect(x-radius,z-radius,2*radius,2*radius);
  }
  wear.night=night;
  wear.map.needsUpdate=true;
  const poles=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.86}),pieces.length);
  pieces.forEach(([matrix,color],i)=>{
    poles.setMatrixAt(i,matrix);
    poles.setColorAt(i,new T.Color(color));
  });
  poles.castShadow=poles.receiveShadow=true;
  const lamp=new T.MeshStandardMaterial({color:0xd6d1bd,emissive:0xffce84});
  lamp.onBeforeCompile=shader=>{
    shader.uniforms.streetNight=night;
    shader.fragmentShader='uniform float streetNight;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>','totalEmissiveRadiance*=streetNight*3.;');
  };
  const lights=new T.InstancedMesh(new T.BoxGeometry(.23,.06,.23),lamp,bulbs.length);
  bulbs.forEach(({point},i)=>lights.setMatrixAt(i,new T.Matrix4().makeTranslation(point)));
  const cables=new T.LineSegments(new T.BufferGeometry().setFromPoints(wires),
    new T.LineBasicMaterial({color:0x323532,transparent:true,opacity:.51,depthWrite:false}));
  scene.add(poles,lights,cables);
}
