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
  function panel(parent,material,x,y,z,width,height,length){
    const mesh=new T.Mesh(roundedPanel,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(width,height,length);
    parent.add(mesh);
    return mesh;
  }
  // Padded instrument binnacle and mirror housings with rounded corners.
  function fascia(parent,material,x,y,z,w,h,d,r){
    const a=w/2,b=h/2;
    const path=new T.Shape().moveTo(-a+r,-b).lineTo(a-r,-b)
      .quadraticCurveTo(a,-b,a,-b+r).lineTo(a,b-r).quadraticCurveTo(a,b,a-r,b)
      .lineTo(-a+r,b).quadraticCurveTo(-a,b,-a,b-r).lineTo(-a,-b+r)
      .quadraticCurveTo(-a,-b,-a+r,-b);
    const geo=new T.ExtrudeGeometry(path,{depth:d,curveSegments:5,bevelSegments:2,bevelSize:.003,bevelThickness:.003});
    const mesh=new T.Mesh(geo,material);
    mesh.position.set(x,y,z-d);
    parent.add(mesh);
    return mesh;
  }
  const satin=new T.MeshStandardMaterial({color:0xbec4c0,metalness:.3,roughness:.38});
  const dash=finish(new T.MeshStandardMaterial({color:0x172128,roughness:.8}),'vinyl',true);
  cabin.add(new T.Mesh(vehicleShell([[-1.88,.65,.61,.68],[-1.68,.77,.59,.74],
    [-1.18,.80,.59,.77],[-.87,.78,.58,.81]]),paint));
  cabin.add(new T.Mesh(vehicleShell([[-1.06,.75,.46,.89],[-.83,.82,.43,.943],
    [-.63,.827,.42,.928],[-.535,.81,.42,.89],[-.508,.79,.46,.78]]),dash));
  panel(cabin,alloy,0,.857,-.524,1.57,.012,.012);
  panel(cabin,leather,0,.785,-.528,1.59,.127,.046);
  panel(cabin,trim,0,1.53,-.41,1.65,.074,.19);
  panel(cabin,leather,0,1.515,.24,1.62,.048,1.24);
  for(const side of [-1,1]){
    const pillar=panel(cabin,trim,side*.785,1.20,-.595,.052,.70,.065);
    pillar.rotation.set(.62,0,side*.09);
    panel(cabin,trim,side*.81,.80,.25,.10,.20,1.57);
    panel(cabin,dash,side*.82,.56,.25,.1,.45,1.57);
    panel(cabin,alloy,side*.778,.842,.21,.025,.032,.32);
  }
  for(const x of [-.64,-.173,.012,.686]){
    fascia(cabin,alloy,x,.816,-.493,.145,.064,.02,.016);
    fascia(cabin,rubber,x,.816,-.487,.136,.055,.01,.013);
    for(let i=-1;i<=1;i++) panel(cabin,trim,x,.816+i*.015,-.477,.124,.006,.012);
    panel(cabin,satin,x,.816,-.468,.033,.008,.009);
  }

  // One horizontally reversed panorama feeds all three mirrors. The outside
  // mirrors sample the edges and the centre mirror samples the lane behind.
  const rear=new T.PerspectiveCamera(32,4,.4,6500);
  const target=new T.WebGLRenderTarget(512,128);
  const glass=new T.MeshBasicMaterial({map:target.texture,color:0xd6ebef});
  function mirror(x,y,z,w,h,angle,center,span){
    const mount=new T.Group();
    mount.position.set(x,y,z);
    mount.rotation.y=angle;
    cabin.add(mount);
    fascia(mount,dash,0,0,0,w+.018,h+.018,.042,.023);
    const face=fascia(mount,glass,0,0,.006,w,h,.002,.018);
    const {position,uv}=face.geometry.attributes;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,center-position.getX(i)/w*span,.5+position.getY(i)/w*span*rear.aspect);
    }
  }
  panel(cabin,rubber,.015,1.467,-.537,.029,.118,.03);
  mirror(.015,1.419,-.514,.249,.067,.26,.5,.61);
  for(const side of [-1,1]){
    panel(cabin,dash,side*.876,.955,-.632,.17,.033,.06);
    mirror(side*.986,1.02,-.64,.189,.104,-side*.39,.5-side*.319,.34);
  }
  let lastMirror=-Infinity;
  function renderMirrors(renderer,time,phone){
    if(time-lastMirror<(phone?.125:.066)) return;
    lastMirror=time;
    const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
    cabin.visible=false;
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,rear);
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate=shadows;
    cabin.visible=true;
  }

  // Stationary backlit dial artwork, moving needles and a small digital display.
  function screen(width,height){
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
    return {ctx:canvas.getContext('2d'),texture,material};
  }
  const gauges=new T.Group();
  gauges.position.set(.34,1.001,-.674);
  gauges.rotation.x=-.19;
  cabin.add(gauges);
  fascia(gauges,dash,0,0,0,.478,.191,.145,.08);
  fascia(gauges,alloy,0,0,.008,.46,.174,.013,.08);
  fascia(gauges,rubber,0,0,.014,.45,.164,.01,.077);
  const needles=[];
  const needlePaint=new T.MeshBasicMaterial({color:0xff633a,toneMapped:false});
  for(const rpm of [true,false]){
    const dial=new T.Group();
    dial.position.set(rpm?-.143:.143,0,.021);
    gauges.add(dial);
    const {ctx,material}=screen(384,384);
    ctx.translate(192,192);
    ctx.fillStyle='#0a1119';
    ctx.fillRect(-192,-192,384,384);
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    const steps=rpm?7:8;
    for(let i=0;i<=steps*5;i++){
      const a=(-.72+1.44*i/(steps*5))*Math.PI;
      const major=i%5===0;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle=rpm&&i>=27?'#ff653f':major?'#f4ffff':'#68baca';
      ctx.fillRect(major?-3:-1.5,-182,major?6:3,major?24:12);
      ctx.restore();
      if(major){
        ctx.font='bold 32px sans-serif';
        ctx.fillStyle='#ecf7fa';
        ctx.fillText(String(i/5*(rpm?1:10)),Math.sin(a)*129,-Math.cos(a)*129);
      }
    }
    ctx.font='bold 22px sans-serif';
    ctx.fillStyle='#87d5df';
    ctx.fillText(rpm?'×1000 rpm':'km/h',0,85);
    dial.add(new T.Mesh(new T.CircleGeometry(.073,64),material));
    dial.add(new T.Mesh(new T.TorusGeometry(.074,.002,6,48),satin));
    const needle=new T.Group();
    panel(needle,needlePaint,0,.027,.005,.004,.077,.003);
    panel(needle,alloy,0,0,.009,.015,.015,.007);
    dial.add(needle);
    needles.push(needle);
  }
  const display=screen(320,224);
  const lcd=new T.Mesh(new T.PlaneGeometry(.123,.086),display.material);
  lcd.position.z=.024;
  gauges.add(lcd);
  let readout='';
  function instruments(kph,gear,braking){
    const text=gear+' '+kph+' '+braking;
    if(text===readout) return;
    readout=text;
    const {ctx,texture}=display;
    ctx.fillStyle='#08141b';
    ctx.fillRect(0,0,320,224);
    ctx.textAlign='center';
    ctx.fillStyle='#ecfcff';
    ctx.font='bold 128px sans-serif';
    ctx.fillText(kph,160,133);
    ctx.font='bold 34px sans-serif';
    ctx.fillStyle='#7ddedb';
    ctx.fillText('km/h',160,194);
    ctx.fillStyle=braking?'#ff785d':'#cbf59b';
    ctx.fillText(gear,38,46);
    if(braking) ctx.fillText('BRAKE',248,46);
    texture.needsUpdate=true;
  }

  const wheel=new T.Group();
  wheel.position.set(.34,.842,-.46);
  wheel.rotation.x=-.32;
  cabin.add(wheel);
  wheel.add(new T.Mesh(new T.TorusGeometry(.164,.021,12,64),leather));
  for(const angle of [-1.43,1.43,Math.PI]){
    const spoke=new T.Group();
    spoke.rotation.z=angle;
    wheel.add(spoke);
    panel(spoke,satin,0,.10,0,.049,.125,.024);
    panel(spoke,dash,0,.10,.008,.042,.123,.023);
    if(angle!==Math.PI){
      for(let i=0;i<3;i++) panel(spoke,alloy,0,.091+i*.018,.022,.021,.008,.004);
    }
  }
  fascia(wheel,leather,0,0,.045,.149,.12,.064,.047);
  const emblem=new T.Mesh(new T.TorusGeometry(.018,.002,6,32),satin);
  emblem.position.z=.052;
  wheel.add(emblem);
  panel(wheel,satin,0,.164,0,.012,.045,.045);
  const beam=new T.SpotLight(0xffefd4,540,65,.51,.76,1.55);
  beam.position.set(0,.64,-1.98);
  beam.target.position.set(0,-.4,-17);
  cabin.add(beam,beam.target);
  const eye=new T.Vector3();
  const position=new T.Vector3();
  let heading=0,speed=0,steeringAngle=0,rpm=850,tilt=0,lean=0;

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
    speed=steeringAngle=tilt=lean=0;
    lastMirror=-Infinity;
    rpm=850;
    cabin.visible=true;
  }

  function update(dt,throttle,steering,brake,camera,lookYaw,lookPitch,night,reducedMotion){
    const prev=speed;
    beam.visible=!!night;
    const surface=roadAt(position.x,position.z);
    const limit=surface?.width>=3.4?15:7.5;
    const target=brake?0:throttle*(throttle<0?3.6:limit);
    const acceleration=brake?15:throttle===0?2.7:target*speed<0?8:3.7;
    speed+=T.MathUtils.clamp(target-speed,-acceleration*dt,acceleration*dt);
    const maxSteer=T.MathUtils.lerp(.57,.26,T.MathUtils.smoothstep(Math.abs(speed),4,14));
    steeringAngle=T.MathUtils.damp(steeringAngle,steering*maxSteer,steering===0?12:6.5,dt);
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
    const rearHeight=roadAt(px-fx,pz-fz)?.y??y;
    position.y=y;
    cabin.position.copy(position);
    const kph=Math.abs(speed)*3.6;
    const gear=speed<-.02?'R':kph<.1?'N':kph<18?'D1':kph<35?'D2':'D3';
    const revs=850+kph*(gear==='D3'?44:gear==='D2'?65:112);
    rpm=T.MathUtils.damp(rpm,revs,7,dt);
    const accel=T.MathUtils.clamp((speed-prev)/Math.max(dt,.001),-9,5);
    tilt=T.MathUtils.damp(tilt,reducedMotion?0:accel*.0018,7,dt);
    lean=T.MathUtils.damp(lean,reducedMotion?0:steeringAngle*Math.min(.09,speed*speed*.0008),6,dt);
    cabin.rotation.set(Math.atan2(front-rearHeight,2)+tilt,heading,lean);
    rear.position.set(0,1.28,1.55).applyQuaternion(cabin.quaternion).add(position);
    rear.rotation.set(-cabin.rotation.x-.045,heading+Math.PI,0,'YXZ');
    wheel.rotation.z=-steeringAngle*4.6;
    needles[0].rotation.z=(.72-rpm/7000*1.44)*Math.PI;
    needles[1].rotation.z=(.72-kph/80*1.44)*Math.PI;
    instruments(Math.round(kph),gear,brake);
    eye.set(.34,1.23,.23).applyQuaternion(cabin.quaternion).add(position);
    camera.position.copy(eye);
    camera.rotation.set(cabin.rotation.x+lookPitch-.055,heading+lookYaw,lean);
    return kph;
  }

  return {cabin,position,enter,update,rear,renderMirrors,get heading(){return heading;}};
}
