import * as T from 'three';

// Riverbank position estimated from the two aerial views. The form follows
// Nepal Telecom's 35 m four-legged ground-based tower specification.
const siteX=-342,siteZ=-260;
export function inMastYard(x,z){
  return Math.abs(x-siteX)<7.7&&Math.abs(z-siteZ)<6.6;
}

export function addTelecomTower(scene,heightAt){
  const group=new T.Group();
  group.name='Chisapani riverside telecom mast';
  const base=heightAt(siteX,siteZ)+.87;
  group.position.set(siteX,base,siteZ);
  scene.add(group);
  const ground=(x,z)=>heightAt(siteX+x,siteZ+z)-base;
  const rust=0xad4939,ivory=0xe1dfd2,galvanized=0x898f90,dark=0x414a4a;
  const box=new T.BoxGeometry(),pipe=new T.CylinderGeometry(1,1,1,12);
  const dish=new T.SphereGeometry(1,16,10);
  const batches=new Map(),part=new T.Object3D(),up=new T.Vector3(0,1,0);
  function put(shape,paint,position,scale,rotation){
    part.position.set(...position);
    part.scale.set(...scale);
    if(rotation) part.quaternion.copy(rotation);
    else part.quaternion.identity();
    part.updateMatrix();
    if(!batches.has(shape)) batches.set(shape,[]);
    batches.get(shape).push([part.matrix.clone(),paint]);
  }
  const solid=(paint,p,size)=>put(box,paint,p,size);
  function bar(a,b,w,color,shape=box){
    const start=new T.Vector3(...a),axis=new T.Vector3(...b).sub(start);
    const length=axis.length();
    put(shape,color,start.addScaledVector(axis,.5),[w,length,w],new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
  }
  const legs=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const radius=h=>2.38-1.74*Math.min(1,h/28);
  const joint=(i,h)=>[legs[i%4][0]*radius(h),h,legs[i%4][1]*radius(h)];
  for(let i=0;i<4;i++){
    const [x,,z]=joint(i,0),low=ground(x,z)-.6;
    solid(0xaaa394,[x,low/2,z],[1.05,-low,1.05]);
    solid(dark,[x,.05,z],[.56,.11,.56]);
    for(let j=0;j<14;j++){
      const h=j*2.5,color=Math.floor(j/2)%2?ivory:rust;
      const a=joint(i,h),b=joint(i+1,h),c=joint(i,h+2.5),d=joint(i+1,h+2.5);
      bar(a,c,.135-h*.0018,color);
      bar(c,d,.077,color);
      bar(a,d,.059,color);
      bar(b,c,.059,color);
    }
  }
  // Internal ladder, feeder bundle and service decks with guardrails.
  for(const x of [-.23,.23]) bar([x,0,.29],[x,35,.29],.046,galvanized);
  for(let h=.3;h<35;h+=.34) bar([-.23,h,.29],[.23,h,.29],.028,galvanized);
  for(const x of [-.28,-.17,-.06]) bar([x,0,-.37],[x,34,-.37],.065,dark);
  for(const h of [22.5,30,35]){
    const r=radius(h)+.56;
    solid(galvanized,[0,h,0],[2*r,.11,2*r]);
    for(let i=0;i<4;i++){
      const at=(j,y)=>[legs[j%4][0]*r,h+y,legs[j%4][1]*r];
      bar(at(i,0),at(i,.96),.046,ivory);
      for(const y of [.48,.96]) bar(at(i,y),at(i+1,y),.04,ivory);
      bar(joint(i,h-1),at(i,0),.078,galvanized);
    }
  }
  for(let i=0;i<3;i++){
    const angle=i*2*Math.PI/3+.31,rotation=new T.Quaternion().setFromAxisAngle(up,angle);
    const at=(x,y,z)=>[x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle)];
    for(const h of [31.7,33.6]){
      bar(at(0,h,.32),at(0,h,1.38),.092,galvanized);
      bar(at(-.7,h,1.38),at(.7,h,1.38),.079,galvanized);
    }
    for(const x of [-.54,0,.54]){
      put(box,0xe8e9df,at(x,32.65,1.54),[.32,2.42,.22],rotation);
      bar(at(x,31.46,1.48),at(x,31,.36),.032,dark);
    }
    const y=24.2+i*1.88;
    bar(at(0,y,.42),at(0,y,1.38),.13,galvanized);
    put(dish,galvanized,at(0,y,1.38),[.62,.62,.21],rotation);
    put(dish,0xe8e5dc,at(0,y,1.5),[.59,.59,.14],rotation);
  }
  bar([0,35,0],[0,37,0],.045,galvanized,pipe);
  put(pipe,0xbc3322,[0,36.25,0],[.13,.26,.13]);
  // The fence follows the slope. Gate posts leave an opening to the street.
  const fence=(x,z,u,v)=>{
    const a=ground(x,z),b=ground(u,v);
    bar([x,a-.12,z],[x,a+2.05,z],.079,galvanized);
    for(const h of [.16,1.65,1.98]) bar([x,a+h,z],[u,b+h,v],.035,dark);
    for(let j=0;j<7;j++){
      const t=j/7;
      bar([x+(u-x)*t,a+(b-a)*t,z+(v-z)*t],[x+(u-x)*t,a+(b-a)*t+1.65,z+(v-z)*t],.018,galvanized);
    }
  };
  for(const s of [-1,1]){
    for(let x=-7;x<7;x+=2) fence(x,s*6,x+2,s*6);
    for(let z=-6;z<6;z+=2) if(s>0||z!==0) fence(s*7,z,s*7,z+2);
  }
  for(const [x,z] of [[7,6],[-7,0]]){
    const y=ground(x,z);
    bar([x,y-.12,z],[x,y+2.05,z],.079,galvanized);
  }
  const floor=ground(-5,0)+.4;
  solid(0xb7b8a7,[-5,floor+1,0],[2.65,3.2,4.4]);
  solid(0x568496,[-5,floor+2.69,0],[3,.18,4.8]);
  solid(dark,[-5,floor+1.08,2.23],[1.1,2.16,.07]);
  for(let j=0;j<6;j++) solid(0x556565,[-5,floor+1.65+j*.08,2.29],[.8,.038,.064]);
  const material=new T.MeshStandardMaterial({roughness:.65,metalness:.19});
  for(const [shape,items] of batches){
    const mesh=new T.InstancedMesh(shape,material,items.length);
    items.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new T.Color(color));
    });
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
}
