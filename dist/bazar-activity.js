import * as T from 'three';

const cube=new T.BoxGeometry();
const sphere=new T.SphereGeometry(1,10,7);
const tire=new T.CylinderGeometry(.5,.5,1,12);
tire.rotateZ(Math.PI/2);
const materials=new Map();

function piece(parent,color,x,y,z,w,h,d,geometry=cube){
  let material=materials.get(color);
  if(!material){
    material=new T.MeshStandardMaterial({color,roughness:.76});
    materials.set(color,material);
  }
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

function makePerson(index,{woman=false,helmet=false}={}){
  const person=new T.Group();
  const tops=[0x9b4b3b,0x536b85,0xcbb279,0x5b745e,0x9c6780,0xb3b5a9];
  const trousers=[0x414a51,0x48423c,0x344749,0x555059];
  const scarves=[0xd0a665,0xb5bb93,0xaa6363,0x8fbbb6];
  const skinTones=[0xb17d58,0x875639,0xc08861,0x9c6243];
  const shirt=tops[(index+Math.floor(index/6))%tops.length];
  const pants=trousers[Math.floor(index/3)%trousers.length];
  const skin=skinTones[(index+Math.floor(index/4))%skinTones.length];
  const style=Math.floor(index/2)%3;
  const tunic=woman&&style!==2;
  const hair=0x2e261f;
  const shoulder=woman?.187:.204;
  piece(person,shirt,0,tunic?1.105:1.17,0,woman?.31:.34,tunic?.61:.48,.23);
  piece(person,tunic?shirt:pants,0,.89,0,.30,.19,.22);
  if(tunic&&style===0){
    const scarf=scarves[Math.floor(index/5)%scarves.length];
    piece(person,scarf,-.105,1.165,.115,.092,.46,.028).rotation.z=-.12;
    piece(person,scarf,-.099,1.365,0,.093,.062,.241);
  }
  piece(person,skin,0,1.52,.02,.103,.133,.103,sphere);
  piece(person,helmet?0x333c43:hair,0,1.59,-.006,.108,.086,.108,sphere);
  if(woman&&!helmet){
    piece(person,hair,0,1.51,-.045,.098,.112,.078,sphere);
    if(style===0){
      piece(person,hair,0,1.545,-.124,.064,.064,.061,sphere);
    }else if(style===1){
      piece(person,hair,.022,1.365,-.109,.035,.161,.032,sphere).rotation.z=.16;
    }
  }
  const limbs=[];
  for(const side of [-1,1]){
    const arm=new T.Group();
    arm.position.set(side*shoulder,1.35,0);
    person.add(arm);
    piece(arm,shirt,0,-.15,0,.095,.32,.095);
    piece(arm,skin,0,-.32,0,.042,.05,.043,sphere);
    const leg=new T.Group();
    leg.position.set(side*.087,.84,0);
    person.add(leg);
    piece(leg,pants,0,-.37,0,.133,.74,.15);
    piece(leg,0x302d2a,0,-.78,.052,.142,.11,.24);
    limbs.push({arm,leg,side});
  }
  return {model:person,limbs};
}

function makeVehicle(type,color){
  const vehicle=new T.Group();
  const glass=0x45565f, rubber=0x33332e, trim=0xbfc0ad;
  if(type==='motorcycle'){
    for(const z of [-.64,.65]) piece(vehicle,rubber,0,.29,z,.12,.58,.58,tire);
    piece(vehicle,color,0,.53,.09,.27,.31,.84);
    piece(vehicle,rubber,0,.77,-.19,.21,.12,.57);
    piece(vehicle,trim,0,.76,.55,.05,.68,.055).rotation.x=.24;
    piece(vehicle,rubber,0,1.02,.51,.53,.048,.058);
    piece(vehicle,0xe3d8a8,0,.83,.64,.16,.14,.075);
    const rider=makePerson(1,{helmet:true});
    rider.model.scale.setScalar(.72);
    rider.model.position.set(0,.17,-.15);
    for(const {arm,leg} of rider.limbs){
      arm.rotation.x=-1.18;
      leg.rotation.x=-.73;
    }
    vehicle.add(rider.model);
    return vehicle;
  }

  const bus=type==='bus', truck=type==='truck';
  const width=bus?2.26:truck?2.17:1.66;
  const length=bus?7.35:truck?6.1:3.7;
  const radius=bus||truck?.43:.30;
  const deck=radius*1.36;
  for(const side of [-1,1]){
    for(const z of [-length*.30,length*.32]){
      piece(vehicle,rubber,side*width*.48,radius,z,.24,radius*2,radius*2,tire);
      piece(vehicle,trim,side*width*.545,radius,z,.05,radius*.87,radius*.87,tire);
    }
  }
  piece(vehicle,color,0,deck+.32,0,width,.67,length);
  const upperHeight=bus?1.83:truck?1.55:.58;
  const cabLength=bus?length-.14:truck?1.75:2.01;
  const cabZ=truck?length*.30:bus?0:-.08;
  const top=deck+.65+upperHeight;
  piece(vehicle,color,0,deck+.65+upperHeight/2,cabZ,width*.92,upperHeight,cabLength);
  const screenY=top-(bus?.57:truck?.51:.34);
  const screenHeight=bus?.91:truck?.69:.42;
  piece(vehicle,glass,0,screenY,cabZ+cabLength/2+.013,width*.77,screenHeight,.027);
  piece(vehicle,glass,0,screenY,cabZ-cabLength/2-.013,width*.77,screenHeight,.027);
  const panes=bus?6:truck?1:2;
  for(const side of [-1,1]){
    for(let i=0;i<panes;i++){
      const z=cabZ+cabLength*((i+.5)/panes-.5);
      piece(vehicle,glass,side*(width*.46+.013),screenY,z,.027,screenHeight,cabLength/panes-.11);
    }
    piece(vehicle,0xe5dfb8,side*width*.34,deck+.32,length/2+.014,.24,.16,.04);
    piece(vehicle,0xa0392f,side*width*.36,deck+.28,-length/2-.014,.22,.14,.04);
    if(bus) piece(vehicle,0xe1ca8b,side*(width/2+.012),deck+.47,0,.023,.11,length-.11);
  }
  if(truck){
    piece(vehicle,0x777d67,0,deck+.83,-1.01,width*.92,.36,3.72);
    for(const side of [-1,1]) piece(vehicle,0x666d58,side*width*.44,deck+1.1,-1.01,.075,.55,3.72);
  }
  return vehicle;
}

export function createBazarActivity({scene,roadPose,stalls,townContains}){
  const group=new T.Group();
  group.name='Chisapani Bazar activity';
  scene.add(group);
  const vehicles=[
    ['bus',0x38756a,1,12],['motorcycle',0x9b3730,1,88],['car',0xb8b8ad,1,173],
    ['truck',0x7e884e,-1,36],['car',0x4a6c8a,-1,116],['motorcycle',0x4c6686,-1,213]
  ].map(([type,color,direction,offset])=>{
    const model=makeVehicle(type,color);
    group.add(model);
    return {model,direction,offset};
  });
  // Stations are measured along the sampled OSM ways. The shorter loops
  // put pedestrians in residential lanes and tracks away from NH01.
  const footRoutes=[
    {street:-1,start:76,end:250,lateral:4.15,count:8},
    {street:0,start:13,end:175,lateral:1.55,count:5},
    {street:1,start:22,end:213,lateral:.85,count:4},
    {street:3,start:10,end:105,lateral:.82,count:2},
    {street:4,start:12,end:103,lateral:.83,count:2},
    {street:6,start:9,end:104,lateral:.82,count:3},
    {street:7,start:76,end:300,lateral:1.42,count:6},
    {street:8,start:12,end:226,lateral:.86,count:4}
  ];
  const walkers=[];
  for(const route of footRoutes){
    for(let n=0;n<route.count;n++){
      const index=walkers.length;
      const person=makePerson(index,{woman:(n+route.street+1)%2===0});
      group.add(person.model);
      walkers.push({...person,route,index,side:n%2?1:-1,offset:(n+.32)*(route.end-route.start)*2/route.count});
    }
  }
  const vendors=stalls.slice(0,14).map(({x,y,z,yaw},index)=>{
    const person=makePerson(index+2,{woman:index%2===0});
    person.model.position.set(x,y,z);
    person.model.rotation.y=yaw;
    group.add(person.model);
    return person;
  });

  const wrap=T.MathUtils.euclideanModulo;
  function place(model,station,lateral,direction,street=-1,pedestrian=false){
    let pose=roadPose(station,lateral,street);
    if(pedestrian&&pose&&townContains(pose.x,pose.z)){
      pose=roadPose(station,0,street);
      if(pose&&townContains(pose.x,pose.z)) return false;
    }
    if(!pose) return false;
    model.position.set(pose.x,pose.y,pose.z);
    model.rotation.y=pose.yaw+(direction<0?Math.PI:0);
    return true;
  }
  return {
    setVisible(visible){group.visible=visible;},
    update(seconds){
      if(!group.visible) return;
      for(const {model,direction,offset} of vehicles){
        const phase=wrap(seconds*7.6+offset,390);
        const station=direction>0?38+phase:428-phase;
        model.visible=place(model,station,direction*1.78,direction);
      }
      for(const {model,limbs,route,side,index,offset} of walkers){
        const length=route.end-route.start;
        const phase=wrap(seconds*(.92+(index%3)*.14)+offset,length*2);
        const direction=phase<length?1:-1;
        const station=route.start+(direction>0?phase:length*2-phase);
        model.visible=place(model,station,side*route.lateral,direction,route.street,true);
        const swing=Math.sin(seconds*7.4+index*1.3);
        for(const limb of limbs){
          limb.leg.rotation.x=limb.side*swing*.35;
          limb.arm.rotation.x=-limb.side*swing*.28;
        }
      }
      vendors.forEach(({limbs},index)=>{
        const gesture=Math.sin(seconds*1.9+index*1.7)*.11;
        limbs[0].arm.rotation.x=-.42+gesture;
        limbs[1].arm.rotation.x=-.18-gesture;
      });
    }
  };
}
