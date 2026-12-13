import * as T from 'three';
import {addStorefrontSigns,matchBazarBuildings} from './storefront-signs.js?v=stable-storefronts';

const wallColors=[0xbca483,0xded8c5,0xa17457,0xb8c8c8,0xd2b789,0x85aaa1,0xc29284];
const roofs=[0x8e989d,0x5d8798,0x926551,0x617b90,0xaaa9a0,0x648eaa,0x729bb0,0x69746d];
const glass=0x343735;
const facadeDepth=2;

export async function buildChisapani({scene,footprints,heightAt,roadNear,fitFootprint,random}){
  const storefronts=[],batches=new Map();
  let batch,groundLevel=0;
  const color=new T.Color();
  function triangle(a,b,c,hex,ribAxis=null){
    const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2];
    const acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2];
    if((aby*acz-abz*acy)**2+(abz*acx-abx*acz)**2+(abx*acy-aby*acx)**2<1e-10) return;
    batch.positions.push(...a,...b,...c);
    color.setHex(hex);
    for(const [x,y,z] of [a,b,c]){
      const contact=.75+.25*T.MathUtils.smoothstep(y-groundLevel,0,1.35);
      batch.colors.push(color.r*contact,color.g*contact,color.b*contact);
      batch.surfaces.push(ribAxis?x*ribAxis.x+z*ribAxis.y:0,ribAxis?1:0);
    }
  }
  function quad(a,b,c,d,hex,ribAxis=null){
    triangle(a,b,c,hex,ribAxis);
    triangle(a,c,d,hex,ribAxis);
  }
  const grid=new Map();
  const cell=24;
  const coordinate=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  const mappedBuildings=matchBazarBuildings(footprints);
  const fittedBuildings=new Map();
  for(const original of footprints){
    const fitted=fitFootprint(original);
    const footprint=fitted.filter(([x,z],index)=>index===0||
      Math.hypot(x-fitted[index-1][0],z-fitted[index-1][1])>.01);
    if(footprint.length<3) continue;
    fittedBuildings.set(original,footprint);
    const xs=footprint.map(p=>p[0]),zs=footprint.map(p=>p[1]);
    for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++){
      for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++){
        const key=x+','+z;
        if(!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(footprint);
      }
    }
  }

  function wallDetailScale(a,b,outward,footprint){
    // Both façades can project into a narrow gap. Reserve clearance for each.
    const maxGap=.85;
    let gap=maxGap;
    const count=Math.ceil(a.distanceTo(b));
    for(let i=0;i<count;i++){
      const x=T.MathUtils.lerp(a.x,b.x,(i+.5)/count),z=T.MathUtils.lerp(a.y,b.y,(i+.5)/count);
      const endX=x+outward.x*maxGap,endZ=z+outward.y*maxGap;
      for(let u=Math.floor(Math.min(x,endX)/cell);u<=Math.floor(Math.max(x,endX)/cell);u++){
        for(let v=Math.floor(Math.min(z,endZ)/cell);v<=Math.floor(Math.max(z,endZ)/cell);v++){
          for(const other of grid.get(u+','+v)??[]){
            if(other===footprint) continue;
            for(let j=0;j<other.length;j++){
              const [px,pz]=other[j],[qx,qz]=other[(j+1)%other.length];
              const dx=qx-px,dz=qz-pz;
              const cross=outward.x*dz-outward.y*dx;
              if(Math.abs(cross)<1e-8) continue;
              const t=((px-x)*dz-(pz-z)*dx)/cross;
              const s=((px-x)*outward.y-(pz-z)*outward.x)/cross;
              if(s>=0&&s<=1&&t>.02&&t<gap) gap=Math.max(0,t);
            }
          }
        }
      }
    }
    return Math.max(1,Math.min(facadeDepth,gap*.45/.19));
  }

  for(const [original,footprint] of fittedBuildings){
    const business=mappedBuildings.get(original);
    const civic=business?.civic;
    const facade=business?.facade;
    const firstStorefront=storefronts.length;
    const points=footprint.map(([x,z])=>new T.Vector2(x,z));
    const center=points.reduce((total,p)=>total.add(p),new T.Vector2()).multiplyScalar(1/points.length);
    // Spatial batches let the view and both shadow/reflection passes
    // reject buildings on the other side of town.
    const key=Math.floor(center.x/176)+','+Math.floor(center.y/176);
    if(!batches.has(key)) batches.set(key,{positions:[],colors:[],surfaces:[]});
    batch=batches.get(key);
    groundLevel=heightAt(center.x,center.y);
    const area=Math.abs(T.ShapeUtils.area(points));
    const road=roadNear(center.x,center.y);
    const frontage=road&&road.distance<28;
    const twoStoreys=(frontage&&area>36&&random()<.56)||(area>100&&random()<.50);
    const thirdStorey=twoStoreys&&frontage&&area>85&&Math.abs(Math.floor(center.x*3+center.y))%7===0;
    const randomHeight=2.75+(twoStoreys?2.55:0)+(thirdStorey?2.55:0)+random()*.62;
    const height=facade?2.85+(facade.floors-1)*2.58:randomHeight;
    const ground=footprint.map(([x,z])=>heightAt(x,z));
    const foundation=Math.min(...ground)-.25;
    const eaves=Math.max(groundLevel,Math.max(...ground)-.45)+height;
    const baseWall=wallColors[Math.floor(random()*wallColors.length)];
    const wall=facade?.wall??(civic==='police'?0xd6d9d2:civic==='hospital'?0xe1dfd0:baseWall);
    const sheet=roofs[Math.floor(random()*roofs.length)];
    const pitch=area>32?random():0;
    const flat=facade?facade.roofHeight===0:thirdStorey||(twoStoreys&&pitch<.58);
    const roof=facade?.roof??(flat?0x9b988c:sheet);
    const roofHeight=facade?.roofHeight??(flat?.07:pitch>.29?Math.min(1.24,.24+Math.sqrt(area)*.067):.07);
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
    const trim=facade?.trim??[0x416965,0xc7b592,0x794f3e,0x526d83][Math.abs(Math.floor(center.x+center.y))%4];
    let shopEdge=-1, bestExposure=0;
    if(frontage||business){
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        const length=a.distanceTo(b);
        if(length<3.4) continue;
        const mid=a.clone().lerp(b,.5), nearest=roadNear(mid.x,mid.y);
        if(!nearest) continue;
        const normal=new T.Vector2(b.y-a.y,a.x-b.x).multiplyScalar(orientation/length);
        const facing=normal.dot(new T.Vector2(nearest.x-mid.x,nearest.z-mid.y));
        const exposure=facing>1?length*facing/Math.max(1,nearest.distance)**2:0;
        if(exposure>bestExposure){
          shopEdge=i;
          bestExposure=exposure;
        }
      }
    }

    if(business&&shopEdge<0){
      // A mapped business may be set back from the road or face an unmapped forecourt.
      shopEdge=points.findIndex((point,i)=>point.distanceToSquared(points[(i+1)%points.length])===maxLength);
    }

    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      quad([a.x,foundation,a.y],[b.x,foundation,b.y],[b.x,eaves,b.y],[a.x,eaves,a.y],wall);
      if(flat){
        quad([a.x,eaves,a.y],[b.x,eaves,b.y],[b.x,eaves+.37,b.y],[a.x,eaves+.37,a.y],wall);
      }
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
      const buildingLevel=eaves-height;
      const mid=a.clone().lerp(b,.5);
      let level=buildingLevel;
      const along=b.clone().sub(a).divideScalar(length);
      const detailScale=wallDetailScale(a,b,outward,footprint);
      // Separate trim, glazing and shutters enough for the depth buffer
      // to distinguish them when viewed down a long street.
      const point=(u,y,d)=>[a.x+along.x*u+outward.x*d*detailScale,level+y,
        a.y+along.y*u+outward.y*d*detailScale];
      const panel=(l,r,low,high,depth,color)=>quad(
        point(l,low,depth),point(r,low,depth),point(r,high,depth),point(l,high,depth),color);
      function block(l,r,low,high,back,front,color){
        panel(l,r,low,high,front,color);
        quad(point(l,high,back),point(l,high,front),point(r,high,front),point(r,high,back),color);
        for(const edge of [l,r]){
          quad(point(edge,low,back),point(edge,low,front),point(edge,high,front),point(edge,high,back),color);
        }
      }
      function window(l,r,sill,head){
        block(l-.07,r+.07,sill-.08,head+.08,0,.095,trim);
        panel(l,r,sill,head,.10,glass);
        panel(l+.04,r-.04,head-.26,head-.05,.104,0x566662);
        for(const division of [.28,.50,.72]){
          const bar=T.MathUtils.lerp(l,r,division);
          panel(bar-.018,bar+.018,sill,head,.113,0x817d6d);
        }
        block(l-.12,r+.12,sill-.10,sill-.045,0,.18,0xa49b85);
      }
      const groundA=ground[i],groundB=ground[(i+1)%points.length];
      quad(point(0,groundA-level-.06,.013),point(length,groundB-level-.06,.013),
        point(length,groundB-level+.23,.013),point(0,groundA-level+.23,.013),0x7f7665);
      const shop=i===shopEdge;
      const storefrontLevel=Math.min(buildingLevel,heightAt(mid.x,mid.y));
      if(shop&&civic){
        level=storefrontLevel;
        const center=length/2;
        const door=Math.min(length*.25,1.05);
        const accent=civic==='police'?0x244775:0x367065;
        const head=Math.min(2.69,eaves-level-.10);
        block(center-door,center+door,.03,head,0,.145,accent);
        panel(center-door+.12,center+door-.12,.13,head-.52,.156,0x37545a);
        panel(center-.025,center+.025,.13,head-.52,.164,0xc4c9bc);
        for(const side of [-1,1]){
          const position=center+side*length*.33;
          const pane=Math.min(.62,length*.10);
          window(position-pane,position+pane,.76,1.90);
        }
        const [x,y,z]=point(center,head-.255,0);
        storefronts.push({x,y,z,normal:outward,width:Math.min(length-.32,4.45),
          depth:.163*detailScale,rank:0,name:business.name,civic});
        continue;
      }
      if(facade){
        const bays=Math.max(1,Math.round(length/3.1));
        for(let floor=0;floor<facade.floors;floor++){
          const base=floor*2.58;
          if(facade.stone){
            for(let course=base+.27;course<base+2.5;course+=.29){
              panel(.05,length-.05,course,course+.014,.032,0x807563);
            }
          }
          for(let bay=0;bay<bays;bay++){
            const mid=(bay+.5)*length/bays;
            const width=Math.min(.62,length/bays*.23);
            if(shop&&floor===0&&bay===Math.floor(bays/2)){
              block(mid-.86,mid+.86,.02,2.33,0,.16,trim);
              panel(mid-.73,mid+.73,.08,2.21,.17,0x364b4d);
            }else{
              window(mid-width,mid+width,base+.87,base+2.08);
            }
          }
        }
        if(shop){
          const [x,y,z]=point(length/2,2.67,0);
          storefronts.push({x,y,z,normal:outward,width:Math.min(length-.3,5.6),
            depth:.19*detailScale,rank:2,name:business.name});
        }
        continue;
      }
      const bays=Math.min(4,Math.max(1,Math.floor(length/(shop?3:3.5))));
      const bay=length/bays;
      for(let j=0;j<bays;j++){
        const center=(j+.5)*bay;
        level=buildingLevel;
        if(height>4.5) window(center-.58,center+.58,3.19,4.32);
        if(thirdStorey) window(center-.58,center+.58,5.74,6.87);
        if(!shop){
          const base=point(center,0,0);
          level=Math.min(buildingLevel,heightAt(base[0],base[2]));
          if(i===0&&j===0){
            block(center-.52,center+.52,.04,2.15,0,.09,trim);
            panel(center-.43,center+.43,.11,2.06,.102,0x544b40);
            panel(center+.25,center+.34,.94,.99,.112,0xafa276);
          }else window(center-.56,center+.56,.89,2.06);
          continue;
        }
        level=storefrontLevel;
        const l=j*bay+.23,r=(j+1)*bay-.23;
        const stall=(Math.floor(Math.abs(a.x+a.y))+j)%5;
        block(l-.09,r+.09,.05,2.36,0,.12,trim);
        panel(l,r,.13,2.13,.125,stall===0?0x778382:0x242824);
        if(stall===0){
          for(let y=.20;y<2.10;y+=.13) panel(l,r,y,y+.024,.137,0x505e60);
        }else{
          panel(l+.12,r-.12,1.49,1.56,.137,0x756348);
          for(let u=l+.23;u<r-.14;u+=.29){
            const tin=stall===1?0xb4a363:0x8e815e;
            panel(u,u+.14,1.56,1.77,.144,tin);
          }
          panel(l+.08,r-.08,.14,stall===1?.77:.58,.146,0x776349);
        }
        panel(l,r,2.18,2.32,.131,stall===1?0xb17730:0xc0b7a1);
        const [x,y,z]=point(center,2.46,0);
        // Mix position bits so the selection is stable and independent of the scenery RNG.
        const key=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663);
        const rank=Math.imul(key^(key>>>16),0x45d9f3b)>>>0;
        storefronts.push({x,y,z,rank,normal:outward,width:Math.min(r-l,3.1),
          depth:.17*detailScale});
      }
    }
    if(business&&storefronts.length>firstStorefront){
      const closest=storefronts.slice(firstStorefront).reduce((best,shop)=>{
        const {x,y:z}=business.location;
        return Math.hypot(shop.x-x,shop.z-z)<Math.hypot(best.x-x,best.z-z)?shop:best;
      });
      closest.name=business.name;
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
          triangle(roofPoint(clipped[0]),roofPoint(clipped[i]),roofPoint(clipped[i+1]),roof,flat?null:axis);
        }
      }
    }
  }

  const material=new T.MeshStandardMaterial({
    vertexColors:true,roughness:.89,side:T.DoubleSide
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec2 surface;
        varying vec2 vSurface;
        varying vec3 vTownPosition;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSurface=surface;
        vTownPosition=position;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 vSurface;
        varying vec3 vTownPosition;
        float townNoise(vec3 p){
          vec3 cell=floor(p), f=fract(p);
          f=f*f*(3.0-2.0*f);
          vec4 corners=dot(cell,vec3(1.0,57.0,113.0))+vec4(0.0,57.0,113.0,170.0);
          vec4 x=mix(fract(sin(corners)*43758.5453),fract(sin(corners+1.0)*43758.5453),f.x);
          return mix(mix(x.x,x.y,f.y),mix(x.z,x.w,f.y),f.z);
        }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        float footprint=max(length(dFdx(vTownPosition)),length(dFdy(vTownPosition)));
        float grain=(townNoise(vTownPosition*19.0)-0.5)*(1.0-smoothstep(.018,.075,footprint));
        float stains=(townNoise(vTownPosition*vec3(2.6,0.65,2.6))-0.5)
          *(1.0-smoothstep(.18,.65,footprint));
        float phase=vSurface.x*40.0;
        float ribs=sin(phase);
        float ribVisibility=1.0-smoothstep(.75,2.45,fwidth(phase));
        diffuseColor.rgb*=1.0+0.14*grain+0.25*stains+0.16*ribs*ribVisibility*vSurface.y;`);
  };
  for(const {positions,colors,surfaces} of batches.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('surface',new T.Float32BufferAttribute(surfaces,2));
    geometry.computeVertexNormals();
    const buildings=new T.Mesh(geometry,material);
    buildings.name='Chisapani building tile';
    buildings.castShadow=buildings.receiveShadow=true;
    scene.add(buildings);
  }
  await addStorefrontSigns(scene,storefronts);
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
