import * as T from 'three';

const wallColors=[0xb49672,0xd0bc9b,0x9f7659,0xc9b3a0,0xc3a279,0xaab2a2,0xbc8576];
const roofs=[0x596769,0x667c77,0x8b674c,0x555d60,0x7d8076,0x537678];
const glass=0x343735;

export function buildChisapani({scene,footprints,heightAt,roadNear,random}){
  const positions=[],colors=[];
  const color=new T.Color();
  function triangle(a,b,c,hex){
    positions.push(...a,...b,...c);
    color.setHex(hex);
    for(let i=0;i<3;i++) colors.push(color.r,color.g,color.b);
  }
  function quad(a,b,c,d,hex){
    triangle(a,b,c,hex);
    triangle(a,c,d,hex);
  }
  const grid=new Map();
  const cell=24;
  const coordinate=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  for(const original of footprints){
    const footprint=original.filter(([x,z],index)=>index===0||
      x!==original[index-1][0]||z!==original[index-1][1]);
    if(footprint.length<3) continue;
    const points=footprint.map(([x,z])=>new T.Vector2(x,z));
    const center=points.reduce((total,p)=>total.add(p),new T.Vector2()).multiplyScalar(1/points.length);
    const area=Math.abs(T.ShapeUtils.area(points));
    const road=roadNear(center.x,center.y);
    const frontage=road&&road.distance<28;
    const height=2.75+((frontage&&area>36&&random()<.56)||(area>100&&random()<.50)?2.55:0)+random()*.62;
    const ground=footprint.map(([x,z])=>heightAt(x,z));
    const foundation=Math.min(...ground)-.25;
    const eaves=Math.max(heightAt(center.x,center.y),Math.max(...ground)-.45)+height;
    const wall=wallColors[Math.floor(random()*wallColors.length)];
    const roof=roofs[Math.floor(random()*roofs.length)];
    const roofHeight=area>32&&random()>.36?Math.min(1.58,.28+Math.sqrt(area)*.086):.07;
    const minX=Math.floor(Math.min(...points.map(p=>p.x))/cell);
    const maxX=Math.floor(Math.max(...points.map(p=>p.x))/cell);
    const minZ=Math.floor(Math.min(...points.map(p=>p.y))/cell);
    const maxZ=Math.floor(Math.max(...points.map(p=>p.y))/cell);
    for(let x=minX;x<=maxX;x++){
      for(let z=minZ;z<=maxZ;z++){
        const key=x+','+z;
        if(!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(footprint);
      }
    }

    let axis=new T.Vector2(1,0),maxLength=0;
    for(let i=0;i<points.length;i++){
      const edge=points[(i+1)%points.length].clone().sub(points[i]);
      const length=edge.lengthSq();
      if(length>maxLength){
        maxLength=length;
        axis=edge.normalize();
      }
    }
    const cross=new T.Vector2(-axis.y,axis.x);
    const across=points.map(p=>p.dot(cross));
    const ridge=(Math.min(...across)+Math.max(...across))/2;
    const halfWidth=Math.max(.1,Math.max(...across)-ridge);
    const roofY=p=>eaves+roofHeight*(1-Math.min(1,Math.abs(p.dot(cross)-ridge)/halfWidth));
    const orientation=Math.sign(T.ShapeUtils.area(points));

    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      quad([a.x,foundation,a.y],[b.x,foundation,b.y],[b.x,eaves,b.y],[a.x,eaves,a.y],wall);
      if(roofHeight>.1){
        const aOffset=a.dot(cross)-ridge,bOffset=b.dot(cross)-ridge;
        if(aOffset*bOffset<0){
          const middle=a.clone().lerp(b,aOffset/(aOffset-bOffset));
          triangle([a.x,eaves,a.y],[middle.x,roofY(middle),middle.y],[b.x,eaves,b.y],wall);
        }else{
          quad([a.x,eaves,a.y],[b.x,eaves,b.y],[b.x,roofY(b),b.y],[a.x,roofY(a),a.y],wall);
        }
      }
      const length=a.distanceTo(b);
      if(length<2.85) continue;
      const outward=new T.Vector2(b.y-a.y,a.x-b.x).multiplyScalar(orientation/length);
      const level=eaves-height;
      const windows=Math.min(4,Math.max(1,Math.floor(length/3.5)));
      const mid=a.clone().lerp(b,.5);
      const front=frontage&&outward.dot(new T.Vector2(road.x-mid.x,road.z-mid.y))>1;
      for(let window=1;window<=windows;window++){
        const t=window/(windows+1);
        const half=(front?1.12:.60)/length;
        const l=a.clone().lerp(b,t-half).addScaledVector(outward,.025);
        const r=a.clone().lerp(b,t+half).addScaledVector(outward,.025);
        const sill=level+(front?.14:.88),head=level+2.08;
        quad([l.x,sill,l.y],[r.x,sill,r.y],[r.x,head,r.y],[l.x,head,l.y],front?0x575b53:glass);
        if(height>4.5){
          quad([l.x,level+3.15,l.y],[r.x,level+3.15,r.y],[r.x,level+4.22,r.y],[l.x,level+4.22,l.y],glass);
        }
      }
      if(front&&length<22&&random()>.3){
        const extension=1.25;
        const color=random()>.5?0x657a70:0x886148;
        quad([a.x,level+2.47,a.y],[b.x,level+2.47,b.y],
          [b.x+outward.x*extension,level+2.04,b.y+outward.y*extension],
          [a.x+outward.x*extension,level+2.04,a.y+outward.y*extension],color);
      }
    }
    // Split roof triangles along the ridge so irregular mapped footprints retain their shape.
    for(const indices of T.ShapeUtils.triangulateShape(points,[])){
      const polygon=indices.map(index=>points[index]);
      for(const side of [-1,1]){
        const clipped=[];
        for(let i=0;i<polygon.length;i++){
          const a=polygon[i],b=polygon[(i+1)%polygon.length];
          const da=(a.dot(cross)-ridge)*side,db=(b.dot(cross)-ridge)*side;
          if(da>=0) clipped.push(a);
          if(da*db<0) clipped.push(a.clone().lerp(b,da/(da-db)));
        }
        const roofPoint=p=>[p.x,roofY(p)+.025,p.y];
        for(let i=1;i<clipped.length-1;i++){
          triangle(roofPoint(clipped[0]),roofPoint(clipped[i]),roofPoint(clipped[i+1]),roof);
        }
      }
    }
  }

  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const buildings=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.94,side:T.DoubleSide
  }));
  buildings.castShadow=buildings.receiveShadow=true;
  scene.add(buildings);
  return (x,z)=>{
    const footprints=grid.get(coordinate(x,z));
    return footprints?.some(polygon=>{
      let inside=false;
      for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
        const [ax,az]=polygon[i],[bx,bz]=polygon[j];
        if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
      }
      return inside;
    })??false;
  };
}
