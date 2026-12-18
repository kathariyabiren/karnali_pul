import * as T from 'three';

// Bake the street profiles once in plan view. Every road triangle and apron
// samples the same wear at a given point, even where several lanes meet.
export function streetWear(paths){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(3,0,0,3,850*3,570*3);
  ctx.fillStyle='black';
  ctx.fillRect(-850,-570,683,683);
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
  return {map,night:{value:0}};
}

// A single shared set of pole and lamp parts. The spans follow the street
// only where both endpoints and the intervening line clear the buildings.
export function addStreetLights({scene,paths,pose,nearest,ground,occupied,night,wear}){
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
  for(const [i,path] of paths.entries()){
    const {width,kind}=path[0];
    if(kind==='path'||path.at(-1).distance<45) continue;
    const interval=i===0?27:39;
    let last=null;
    for(let d=14+i%5*3;d<Math.min(path.at(-1).distance-6,600);d+=interval){
      const center=pose(d,0,i);
      if(center.x< -828||center.z< -510||center.z>80) continue;
      for(const side of [1,-1]){
        const {x,z}=pose(d,side*(width+1.05),i);
        const road=nearest(x,z);
        if(!road||road.bridge||road.distance<road.width+.86||
          posts.some(p=>Math.hypot(x-p.x,z-p.z)<17)) continue;
        if([[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]].some(([dx,dz])=>occupied(x+dx,z+dz))) continue;
        const y=ground(x,z);
        if(Math.abs(y-center.y)>1.15) continue;
        const base=new T.Vector3(x,y,z);
        const inward=new T.Vector3(center.x-x,0,center.z-z).normalize();
        const at=(h,reach=0)=>base.clone().addScaledVector(up,h).addScaledVector(inward,reach);
        beam(at(-.65),at(7.25),.17,0x99978b);
        beam(at(-.25),at(.65),.23,0x706d63);
        beam(at(6.96,-.52),at(6.96,.52),.085,0x494c49);
        const tips=[-.4,.4].map(offset=>{
          beam(at(6.98,offset),at(7.17,offset),.096,0x373638);
          return at(7.16,offset);
        });
        beam(at(5.42),at(5.99,1.18),.065,0x696f6c);
        beam(at(5.99,1.18),at(5.99,1.79),.22,0x515a5b);
        bulbs.push(at(5.875,1.49));
        if(last&&last.side===side&&last.base.distanceTo(base)<interval*1.4){
          for(const [k,end] of tips.entries()){
            const span=[];
            for(let j=0;j<=16;j++){
              const t=j/16,p=last.tips[k].clone().lerp(end,t);
              if(occupied(p.x,p.z)) break;
              p.y-=3.1*t*(1-t);
              span.push(p);
            }
            if(span.length===17) for(let j=1;j<span.length;j++) wires.push(span[j-1],span[j]);
          }
        }
        posts.push(base);
        last={side,tips,base};
        break;
      }
    }
  }
  // Store soft pools in the unused alpha channel. No per-lamp light
  // passes or extra geometry on top of the road.
  const ctx=wear.map.image.getContext('2d');
  ctx.globalCompositeOperation='destination-out';
  for(const {x,z} of bulbs){
    const pool=ctx.createRadialGradient(x,z,0,x,z,6);
    pool.addColorStop(0,'rgba(0,0,0,.88)');
    pool.addColorStop(.5,'rgba(0,0,0,.44)');
    pool.addColorStop(1,'transparent');
    ctx.fillStyle=pool;
    ctx.fillRect(x-6,z-6,12,12);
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
  bulbs.forEach((p,i)=>lights.setMatrixAt(i,new T.Matrix4().makeTranslation(p)));
  const cables=new T.LineSegments(new T.BufferGeometry().setFromPoints(wires),
    new T.LineBasicMaterial({color:0x323532,transparent:true,opacity:.51,depthWrite:false}));
  scene.add(poles,lights,cables);
}
