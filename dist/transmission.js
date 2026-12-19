import {cableMesh} from './antialias.js';
import {finish} from './surface-detail.js';
import * as T from 'three';
import {towerSites} from './map/karnali-132kv.js';

// Mapped supports and circuit count. The tower family, heights and sag
// are visual estimates based on NEA references (see README).
const westBank=4115172950,eastBank=4115172940;
const up=new T.Vector3(0,1,0);
const steel=0xbfc1bd,brace=0xa8afad;

export function buildTransmission(scene,project,ground){
  const sites=towerSites.map(([id,lat,lon])=>{
    const {x,z}=project(lat,lon);
    return {id,base:new T.Vector3(x,ground(x,z),z),anchors:[]};
  });
  const frame=finish(new T.MeshStandardMaterial({roughness:.39,metalness:.45}),'metal');
  const concrete=new T.MeshStandardMaterial({color:0xa49e90,roughness:.91});
  const cube=new T.BoxGeometry(),part=new T.Object3D();
  // Revolve a dished glass skirt with a rolled lip around the pin.
  // The profile spans the original 235 mm diameter and 65 mm depth.
  const skirt=new T.LatheGeometry([
    [.032,0],[.049,.002],[.072,.019],[.105,.035],[.115,.036],
    [.1175,.041],[.1175,.053],[.113,.058],[.105,.057],[.102,.048],
    [.078,.040],[.073,.061],[.067,.065],[.062,.063],[.061,.036],
    [.047,.028],[.043,.054],[.032,.054],[.032,0]
  ].map(([r,h])=>new T.Vector2(r,h)),32);
  const glass=new T.MeshPhysicalMaterial({color:0x64b6b5,roughness:.18,ior:1.52,
    transparent:true,opacity:.78,depthWrite:false,envMapIntensity:.8});
  const distantSkirt=new T.CylinderGeometry(.084,.1175,.065,8).translate(0,.0325,0);
  const distantGlass=new T.MeshStandardMaterial({color:0x528a89,roughness:.32});
  const markers=new T.InstancedMesh(new T.SphereGeometry(.33,12,8),
    new T.MeshStandardMaterial({color:0xed682b}),2);
  const banks=sites.filter(s=>s.id===westBank||s.id===eastBank);
  const pinShape=new T.CylinderGeometry(.032,.032,1.56,12);
  const pinMetal=new T.MeshStandardMaterial({color:0x58605f,metalness:.46,roughness:.47});
  const bases=[],pieces=[],wires=[],footprints=[],pins=[];
  function bar(a,b,width,tint=steel){
    const axis=b.clone().sub(a);
    part.position.lerpVectors(a,b,.5);
    part.scale.set(width,axis.length(),width);
    part.quaternion.setFromUnitVectors(up,axis.normalize());
    part.updateMatrix();
    if(tint===null) bases.push(part.matrix.clone());
    else pieces.push([part.matrix.clone(),tint]);
  }
  function tower(site,previous,next){
    const {base,anchors}=site;
    const direction=(a,b)=>b.clone().sub(a).setY(0).normalize();
    const incoming=previous?direction(previous.base,base):direction(base,next.base);
    const outgoing=next?direction(base,next.base):incoming;
    const forward=incoming.clone().add(outgoing).normalize();
    const across=new T.Vector3(-forward.z,0,forward.x);
    const angle=incoming.dot(outgoing)<.97;
    const crossing=banks.includes(site);
    const height=crossing?36:32;
    const foot=crossing?3.6:angle?3.25:2.75;
    const point=(x,y,z=0)=>base.clone().addScaledVector(across,x)
      .addScaledVector(up,y).addScaledVector(forward,z);
    const ring=(h,r)=>[point(-r,h,-r),point(r,h,-r),point(r,h,r),point(-r,h,r)];
    footprints.push(ring(0,foot+.78));
    const bottom=ring(0,foot);
    for(const leg of bottom){
      leg.y=ground(leg.x,leg.z)+.55;
      bar(leg.clone().addScaledVector(up,-1.1),leg,.84,null);
    }
    const levels=[[4,foot*.78],[7.6,foot*.59],[11,1.34],[14,.99]];
    if(crossing) levels.push([18,.92]);
    for(const h of [17,19,21,22.875,24.75,26.625,28.5,30,32]){
      levels.push([height-32+h,h<21?.86:h<29?.76:h===30?.49:.12]);
    }
    const frames=new Map();
    let lower=bottom;
    for(const [h,r] of levels){
      const upper=ring(h,r);
      frames.set(h,upper);
      for(let j=0;j<4;j++){
        const k=(j+1)%4;
        bar(lower[j],upper[j],h<12?.17:.115);
        bar(upper[j],upper[k],.086);
        bar(lower[j],upper[k],.066,brace);
        bar(lower[k],upper[j],.066,brace);
      }
      lower=upper;
    }
    // Seat the shield wire on a crosspiece spanning the open top ring.
    bar(point(-.12,height),point(.12,height),.095);
    const discs=[];
    for(const side of [-1,1]){
      for(let tier=0;tier<3;tier++){
        const y=height-11+3.75*tier;
        const reach=side*([4.65,5.28,4.18][tier]+(angle?.38:0));
        const tip=point(reach,y);
        // Follow the actual corner post, including the taper above tier 3.
        const nextY=tier===2?height-2:y+1.875;
        for(const corner of side<0?[0,3]:[1,2]){
          const root=frames.get(y)[corner];
          const apex=root.clone().lerp(frames.get(nextY)[corner],1.22/(nextY-y));
          bar(root,tip,.102);
          bar(apex,tip,.094);
          bar(root.clone().lerp(tip,.36),apex.clone().lerp(tip,.65),.065,brace);
          bar(apex.clone().lerp(tip,.36),root.clone().lerp(tip,.65),.065,brace);
        }
        // Vertical strings on the straight runs, strain sets and a curved
        // jumper at direction changes and the long river crossing.
        const strain=angle||crossing;
        const string=dir=>{
          const end=tip.clone().addScaledVector(dir,1.56);
          part.position.lerpVectors(tip,end,.5);
          part.quaternion.setFromUnitVectors(up,dir);
          part.scale.setScalar(1);
          part.updateMatrix();
          pins.push(part.matrix.clone());
          for(let n=1;n<=10;n++){
            const p=tip.clone().lerp(end,n/11);
            part.position.copy(p).sub(base);
            part.updateMatrix();
            discs.push(part.matrix.clone());
          }
          return end;
        };
        const a=string(strain?incoming.clone().negate():up.clone().negate());
        const b=strain?string(outgoing):a;
        if(strain){
          let prior=a;
          for(let j=1;j<=10;j++){
            const t=j/10,p=a.clone().lerp(b,t);
            p.y-=5.6*t*(1-t);
            bar(prior,p,.046,brace);
            prior=p;
          }
        }
        anchors.push({a,b});
      }
    }
    // Share one draw per tower. Only nearby strings need the moulded rims.
    const strings=new T.LOD();
    strings.name='Glass insulators '+site.id;
    strings.position.copy(base);
    for(const [shape,material,distance] of [[skirt,glass,0],[distantSkirt,distantGlass,110]]){
      const mesh=new T.InstancedMesh(shape,material,discs.length);
      discs.forEach((matrix,j)=>mesh.setMatrixAt(j,matrix));
      strings.addLevel(mesh,distance,.1);
    }
    scene.add(strings);
    const peak=point(0,height);
    anchors.push({a:peak,b:peak});
  }
  function span(start,end){
    const length=start.base.distanceTo(end.base);
    const steps=Math.ceil(length/10);
    start.anchors.forEach(({b},i)=>{
      const a=end.anchors[i].a;
      const shield=i===6;
      const sag=length*length*(shield?.000046:.000056);
      const sample=t=>{
        const p=b.clone().lerp(a,t);
        p.y-=4*sag*t*(1-t);
        return p;
      };
      let last=b;
      for(let j=1;j<=steps;j++){
        const p=sample(j/steps);
        wires.push(last,p);
        last=p;
      }
      if(shield&&start.id===westBank&&end.id===eastBank){
        [.44,.56].forEach((t,k)=>markers.setMatrixAt(k,new T.Matrix4().makeTranslation(sample(t))));
      }
    });
  }
  // Small groups let the main and reflection cameras cull distant spans.
  sites.forEach((site,i)=>{
    tower(site,sites[i-1],sites[i+1]);
    if(i) span(sites[i-1],site);
    if((i+1)%4&&i<sites.length-1) return;
    const lattice=new T.InstancedMesh(cube,frame,pieces.length);
    pieces.forEach(([matrix,color],j)=>{
      lattice.setMatrixAt(j,matrix);
      lattice.setColorAt(j,new T.Color(color));
    });
    lattice.name='132 kV lattice towers';
    lattice.castShadow=lattice.receiveShadow=true;
    const cable=cableMesh(wires,0x323637);
    cable.name='Kohalpur–Bhurigaun–Lamki 132 kV';
    const rods=new T.InstancedMesh(pinShape,pinMetal,pins.length);
    pins.forEach((matrix,j)=>rods.setMatrixAt(j,matrix));
    scene.add(lattice,cable,rods);
    pins.length=0;
    pieces.length=wires.length=0;
  });
  const foundations=new T.InstancedMesh(cube,concrete,bases.length);
  bases.forEach((matrix,i)=>foundations.setMatrixAt(i,matrix));
  foundations.castShadow=foundations.receiveShadow=true;
  scene.add(markers,foundations);
  return {footprints,west:banks[0].base,east:banks[1].base,
    atFooting:(x,z)=>sites.some(({base})=>Math.abs(x-base.x)<6&&Math.abs(z-base.z)<6)};
}
