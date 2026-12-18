import {finish} from './surface-detail.js';
import * as T from 'three';
import {roundedPanel,vehicleShell} from './model-geometry.js';

export function createDrive({scene,roadAt,buildingAt}){
  const cabin=new T.Group();
  cabin.name='Player car cockpit';
  cabin.rotation.order='YXZ';
  cabin.visible=false;
  scene.add(cabin);
  const trim=finish(new T.MeshStandardMaterial({color:0x333d3a,roughness:.80}),'vinyl',true);
  const leather=finish(new T.MeshStandardMaterial({color:0x282b26,roughness:.92}),'vinyl',true);
  const paint=finish(new T.MeshStandardMaterial({color:0x526f69,metalness:.32,roughness:.45}),'paint',true);
  const rubber=new T.MeshStandardMaterial({color:0x171a19,roughness:.91});
  const alloy=new T.MeshStandardMaterial({color:0x878d83,metalness:.45,roughness:.42});
  const mirror=new T.MeshStandardMaterial({color:0x647b86,metalness:.37,roughness:.22});
  function panel(parent,material,x,y,z,width,height,length){
    const mesh=new T.Mesh(roundedPanel,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(width,height,length);
    parent.add(mesh);
    return mesh;
  }
  // Low, tapered bonnet, padded dashboard, and slender windscreen pillars.
  cabin.add(new T.Mesh(vehicleShell([[-1.88,.65,.61,.68],[-1.68,.77,.59,.74],
    [-1.18,.80,.59,.77],[-.87,.78,.58,.81]]),paint));
  panel(cabin,trim,0,.825,-.78,1.63,.235,.48);
  panel(cabin,leather,0,.784,-.61,1.59,.127,.13);
  panel(cabin,trim,0,1.53,-.41,1.65,.074,.19);
  panel(cabin,leather,0,1.515,.24,1.62,.048,1.24);
  for(const side of [-1,1]){
    const pillar=panel(cabin,trim,side*.785,1.20,-.595,.052,.70,.065);
    pillar.rotation.set(.62,0,side*.09);
    panel(cabin,trim,side*.81,.80,.25,.10,.20,1.57);
    panel(cabin,alloy,side*.778,.842,.21,.025,.032,.32);
    panel(cabin,paint,side*.922,.987,-.49,.242,.124,.129);
    panel(cabin,mirror,side*.922,.987,-.420,.212,.099,.015);
  }
  panel(cabin,trim,0,1.451,-.465,.228,.066,.055);
  panel(cabin,mirror,0,1.451,-.435,.205,.052,.011);
  for(const x of [-.58,-.18,.045,.64]){
    panel(cabin,rubber,x,.875,-.535,.127,.055,.026);
    for(let i=0;i<3;i++) panel(cabin,alloy,x,.856+i*.018,-.518,.10,.006,.008);
  }
  panel(cabin,rubber,-.07,.746,-.54,.20,.126,.045);
  panel(cabin,mirror,-.07,.763,-.511,.159,.066,.009);

  const gauges=new T.Group();
  gauges.position.set(.34,1.015,-.712);
  cabin.add(gauges);
  panel(gauges,rubber,0,0,-.027,.39,.193,.098);
  const dialFace=new T.MeshStandardMaterial({color:0x19211f,roughness:.82});
  const dialMarks=new T.LineBasicMaterial({color:0xb6c7bc});
  const needlePaint=new T.MeshStandardMaterial({color:0xeb714f,emissive:0x451405});
  const needles=[];
  for(const x of [-.092,.092]){
    const dial=new T.Group();
    dial.position.set(x,0,.030);
    gauges.add(dial);
    const face=new T.Mesh(new T.CircleGeometry(.077,32),dialFace);
    dial.add(face);
    const rim=new T.Mesh(new T.TorusGeometry(.077,.004,6,32),alloy);
    dial.add(rim);
    const ticks=[];
    for(let i=0;i<=12;i++){
      const angle=-Math.PI*.72+i*Math.PI*.12;
      for(const length of [i%3===0?.051:.058,.069]){
        ticks.push(-Math.sin(angle)*length,Math.cos(angle)*length,.005);
      }
    }
    const marks=new T.BufferGeometry();
    marks.setAttribute('position',new T.Float32BufferAttribute(ticks,3));
    dial.add(new T.LineSegments(marks,dialMarks));
    const needle=new T.Group();
    panel(needle,needlePaint,0,.026,.010,.008,.065,.006);
    dial.add(needle);
    needles.push(needle);
  }

  const wheel=new T.Group();
  wheel.position.set(.34,.948,-.523);
  wheel.rotation.x=-.32;
  cabin.add(wheel);
  wheel.add(new T.Mesh(new T.TorusGeometry(.145,.023,9,36),rubber));
  for(const angle of [-1.08,1.08,Math.PI]){
    const spoke=panel(wheel,trim,-Math.sin(angle)*.082,Math.cos(angle)*.082,0,.038,.131,.032);
    spoke.rotation.z=angle;
  }
  panel(wheel,leather,0,0,.018,.106,.082,.057);
  panel(wheel,alloy,0,0,.052,.029,.019,.009);
  const eye=new T.Vector3();
  const position=new T.Vector3();
  let heading=0,speed=0,steeringAngle=0;

  function fits(x,z,yaw){
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    for(const [distance,side] of [[0,0],[1.45,.66],[1.45,-.66],[-1.4,.66],[-1.4,-.66]]){
      const px=x+distance*fx-side*fz,pz=z+distance*fz+side*fx;
      if(!roadAt(px,pz,side===0?0:.24)||buildingAt(px,pz)) return false;
    }
    return true;
  }

  function enter(x,z,viewYaw){
    let road=roadAt(x,z,3);
    if(road){
      heading=road.yaw;
      if(Math.cos(heading-viewYaw)<0) heading+=Math.PI;
      const offset=Math.min(1.65,Math.max(0,road.width*.5-.35));
      x=road.x-offset*Math.cos(heading);
      z=road.z+offset*Math.sin(heading);
      if(!fits(x,z,heading)){
        x=road.x;
        z=road.z;
      }
    }
    if(!road||!fits(x,z,heading)){
      x=-311;
      z=-1.6;
      heading=-Math.PI/2;
    }
    position.set(x,0,z);
    speed=steeringAngle=0;
    cabin.visible=true;
  }

  function update(dt,throttle,steering,brake,camera,lookYaw,lookPitch){
    const surface=roadAt(position.x,position.z);
    const limit=surface?.width>=3.4?15:7.5;
    const target=brake?0:throttle*(throttle<0?3.6:limit);
    const acceleration=brake?15:throttle===0?2.7:target*speed<0?8:3.7;
    speed+=T.MathUtils.clamp(target-speed,-acceleration*dt,acceleration*dt);
    const maxSteer=T.MathUtils.lerp(.57,.26,T.MathUtils.smoothstep(Math.abs(speed),4,14));
    steeringAngle=T.MathUtils.damp(steeringAngle,steering*maxSteer,12,dt);
    const turn=heading-speed*Math.tan(steeringAngle)/2.24*dt;
    const x=position.x-Math.sin(turn)*speed*dt;
    const z=position.z-Math.cos(turn)*speed*dt;
    if(fits(x,z,turn)){
      position.x=x;
      position.z=z;
      heading=turn;
    }else speed=0;

    const {x:px,z:pz}=position;
    const y=roadAt(px,pz)?.y??cabin.position.y;
    const fx=-Math.sin(heading),fz=-Math.cos(heading);
    const front=roadAt(px+fx,pz+fz)?.y??y;
    const rear=roadAt(px-fx,pz-fz)?.y??y;
    position.y=y;
    cabin.position.copy(position);
    cabin.rotation.set(Math.atan2(front-rear,2),heading,0);
    wheel.rotation.z=-steeringAngle*3.4;
    const gaugeFraction=Math.min(Math.abs(speed)/15,1);
    needles[0].rotation.z=(.72-gaugeFraction*1.44)*Math.PI;
    needles[1].rotation.z=(.55-gaugeFraction*1.14)*Math.PI;
    eye.set(.34,1.20,.14).applyQuaternion(cabin.quaternion).add(position);
    camera.position.copy(eye);
    camera.rotation.set(cabin.rotation.x+lookPitch,heading+lookYaw,0);
    return Math.abs(speed)*3.6;
  }

  return {cabin,position,enter,update,get heading(){return heading;}};
}
