import * as T from 'three';
import {addStorefrontSigns,assignStorefrontNames,matchBazarBuildings} from './storefront-signs.js?v=market-displays';

const wallColors=[0xbca483,0xded8c5,0xa17457,0xb8c8c8,0xd2b789,0x85aaa1,0xc29284];
const roofs=[0x8e989d,0x5d8798,0x926551,0x617b90,0xaaa9a0,0x648eaa,0x729bb0,0x69746d];
const glass=0x343735;
const facadeDepth=2;

export async function buildChisapani({scene,footprints,heightAt,roadNear,fitFootprint,random,contactMap,night}){
  const storefronts=[],batches=new Map(),displays=[];
  let batch,groundLevel=0,windowSeed=0;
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
      batch.surfaces.push(ribAxis?x*ribAxis.x+z*ribAxis.y:hex===glass?windowSeed:0,ribAxis?1:hex===glass?-1:0);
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

  // Bake soft contact shade into a single ground mask. Fitted footprints
  // follow any setbacks applied to the mapped buildings along road edges.
  const ctx=contactMap.image.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,1024,1024);
  ctx.fillStyle='#969696';
  ctx.shadowBlur=6;
  ctx.shadowColor='rgba(0,0,0,.72)';
  for(const footprint of fittedBuildings.values()){
    ctx.beginPath();
    for(const [x,z] of footprint) ctx.lineTo((x+944)*1.6,(z+440)*1.6);
    ctx.closePath();
    ctx.fill();
  }
  contactMap.needsUpdate=true;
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
    const roofHeight=facade?.roofHeight??(flat?0:pitch>.29?Math.min(1.24,.24+Math.sqrt(area)*.067):.07);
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
      if(roofHeight>0){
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
      // Thin fascia, rainwater pipes and floor slabs stay inside the existing
      // façade clearance, including along the narrowest side streets.
      const fascia=flat?height+.37:height;
      block(.015,length-.015,fascia-.106,fascia,0,.065,flat?0xbdb6a5:0x545b59);
      if(height>4.5) block(.01,length-.01,2.69,2.80,0,.062,0xbcb7a8);
      if(height>7.5) block(.01,length-.01,5.23,5.33,0,.062,0xbcb7a8);
      if(length>4.2&&(i+Math.floor(area))%2===0){
        block(.06,.124,.24,height-.11,.066,.108,0x727878);
        for(let y=.56;y<height-.15;y+=2.3) panel(.04,.144,y,y+.038,.117,0x414d4e);
      }
      function window(l,r,sill,head){
        block(l-.07,r+.07,sill-.08,head+.08,0,.095,trim);
        windowSeed=Math.abs(Math.sin(a.x*49.3+a.y*71.7+l*5.31+sill*84.8));
        panel(l,r,sill,head,.10,glass);
        const wood=windowSeed<.46?0x523b2e:0x415153;
        if(windowSeed>.38){
          const cloth=windowSeed>.8?0xb5a083:0x728387;
          for(const edge of [l,r-.16]) panel(edge,edge+.16,sill,head-.26,.106,cloth);
        }
        panel(l,r,head-.265,head-.222,.115,wood);
        panel(l-.025,l+.028,sill,head,.117,wood);
        panel(r-.028,r+.025,sill,head,.117,wood);
        for(const division of [.28,.50,.72]){
          const bar=T.MathUtils.lerp(l,r,division);
          panel(bar-.017,bar+.017,sill,head,.122,wood);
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
            for(const side of [-1,1]){
              const stile=center+side*.195;
              panel(stile-.164,stile+.164,.21,.84,.112,0x6a503a);
              panel(stile-.164,stile+.164,1.02,1.92,.112,0x6a503a);
            }
            block(center+.25,center+.30,.91,1.07,.116,.138,0xbaa16d);
          }else window(center-.56,center+.56,.89,2.06);
          continue;
        }
        level=storefrontLevel;
        const l=j*bay+.23,r=(j+1)*bay-.23;
        const stall=(Math.floor(Math.abs(a.x+a.y))+j)%5;
        block(l-.09,r+.09,.05,2.36,0,.12,trim);
        panel(l,r,.13,2.13,.125,stall===0?0x778382:0x27241f);
        if(stall===0){
          for(let y=.20;y<2.10;y+=.13) panel(l,r,y,y+.024,.137,0x505e60);
          block(center-.13,center+.13,.37,.43,.139,.161,0x333b39);
        }else{
          // Resolve stock after the bilingual names have been assigned.
          // Capture absolute corners here because the wall datum changes per bay.
          displays.push({batch,groundLevel,shopIndex:storefronts.length,stall,
            left:point(l,0,.125),right:point(r,0,.125),outward,detailScale});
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
    // Ribbed water tanks on a subset of larger flat terraces. Keep the
    // complete base within a triangle, even on concave building footprints.
    const roofFaces=T.ShapeUtils.triangulateShape(points,[]);
    if(flat&&area>46&&Math.abs(Math.floor(center.x*17+center.y*7))%5<2){
      const face=roofFaces.find(indices=>{
        const [a,b,c]=indices.map(i=>points[i]);
        return 2*Math.abs(T.ShapeUtils.area([a,b,c]))/(a.distanceTo(b)+b.distanceTo(c)+c.distanceTo(a))>.92;
      });
      if(face){
        const [a,b,c]=face.map(i=>points[i]);
        const u=b.distanceTo(c),v=c.distanceTo(a),w=a.distanceTo(b);
        const base=a.clone().multiplyScalar(u).addScaledVector(b,v).addScaledVector(c,w).divideScalar(u+v+w);
        const ring=(r,h,i)=>[base.x+r*Math.cos(i*Math.PI/6),eaves+h,base.y+r*Math.sin(i*Math.PI/6)];
        const profile=[[.44,0],[.46,.09],[.46,.33],[.48,.36],[.46,.40],[.46,.78],
          [.48,.81],[.46,.85],[.46,1.02],[.23,1.14],[.23,1.21],[0,1.21]];
        for(let j=1;j<profile.length;j++){
          const [r,h]=profile[j-1],[nextR,nextH]=profile[j];
          for(let i=0;i<12;i++) quad(ring(r,h,i),ring(r,h,i+1),ring(nextR,nextH,i+1),
            ring(nextR,nextH,i),j===10?0x49504d:0x343b39);
        }
      }
    }
    // Split roof triangles along the ridge so irregular mapped footprints retain their shape.
    for(const indices of roofFaces){
      const polygon=indices.map(index=>points[index]);
      if(flat){
        const [a,b,c]=polygon.map(p=>[p.x,eaves,p.y]);
        triangle(a,b,c,roof);
        continue;
      }
      for(const side of [-1,1]){
        const clipped=[];
        for(let i=0;i<polygon.length;i++){
          const a=polygon[i],b=polygon[(i+1)%polygon.length];
          const da=(a.dot(cross)-ridge)*side,db=(b.dot(cross)-ridge)*side;
          if(da>=0) clipped.push(a);
          if(da*db<0) clipped.push(a.clone().lerp(b,da/(da-db)));
        }
        const roofPoint=p=>[p.x,roofY(p),p.y];
        for(let i=1;i<clipped.length-1;i++){
          triangle(roofPoint(clipped[0]),roofPoint(clipped[i]),roofPoint(clipped[i+1]),roof,flat?null:axis);
        }
      }
    }
  }

  const names=assignStorefrontNames(storefronts);
  for(const display of displays){
    const {left,right,outward,detailScale,stall,shopIndex}=display;
    batch=display.batch;
    groundLevel=display.groundLevel;
    const width=Math.hypot(right[0]-left[0],right[2]-left[2]);
    const name=names.get(storefronts[shopIndex])?.[0]??'';
    const produce=/fruit|vegetable/i.test(name)||(!name&&stall===1);
    const food=/restaurant|fish|khaja|dal bhat/i.test(name)||(!name&&stall===3);
    const fabric=/garment|tailor|fancy/i.test(name);
    const repair=/repair|workshop|electric|hardware/i.test(name);
    const at=(x,y,d)=>[left[0]+(right[0]-left[0])*x/width+outward.x*d*detailScale,
      left[1]+y,left[2]+(right[2]-left[2])*x/width+outward.y*d*detailScale];
    function face(l,r,low,high,d,tint){
      quad(at(l,low,d),at(r,low,d),at(r,high,d),at(l,high,d),tint);
    }
    const stock=[0xb14532,0xcc9b43,0x668456,0x55889b,0xb8a88a,0x914c46];
    const end=width-Math.min(.83,width*.31);
    face(end+.035,width-.045,.14,2.10,.007,0x242420);
    face(end+.05,width-.065,.145,.19,.014,0x786751);
    face(end,end+.035,.14,2.10,.028,0x715646);
    let stockSeed=shopIndex+783;
    function stockRandom(){
      stockSeed=(Math.imul(stockSeed,1664525)+1013904223)>>>0;
      return stockSeed/4294967296;
    }
    const rows=repair||food?[.98,1.56]:[.93,1.31,1.69];
    for(const y of rows){
      face(.06,end,y-.053,y,.025,0x775a40);
      const count=Math.min(13,Math.floor((end-.1)/(.14+stockRandom()*.15)));
      for(let i=0;i<count;i++){
        const x=.07+i*(end-.12)/count;
        const w=(end-.12)/count-.025;
        if(stockRandom()<.12) continue;
        const variant=Math.floor(stockRandom()*stock.length);
        const tint=repair?[0x697579,0x847764,0x535d62][i%3]:stock[variant];
        const h=fabric?.079:.11+stockRandom()*.20;
        if(repair&&i%2===0){
          face(x+w*.4,x+w*.6,y,y+.27,.015,0x938676);
          face(x+w*.1,x+w*.9,y+.24,y+.30,.017,0x858c88);
          continue;
        }
        if(!fabric&&w>.095&&stockRandom()<.38){
          face(x+w*.23,x+w*.77,y,y+h*.76,.015,tint);
          face(x+w*.37,x+w*.63,y+h*.76,y+h,.016,0xb1ab90);
          face(x+w*.23,x+w*.77,y+.026,y+h*.55,.022,0xb5b9ac);
          continue;
        }
        face(x,x+w,y,y+h,.015,tint);
        if(fabric){
          face(x,x+w,y+.09,y+.164,.016,stock[(variant+2)%6]);
          face(x,x+w,y+.175,y+.252,.016,stock[(variant+3)%6]);
        }else face(x+.01,x+w-.01,y+.042,y+.09,.021,food?0xb99665:0xddd0a7);
      }
    }
    face(.025,end,.13,.76,.047,food?0x527b77:0x755840);
    face(.01,end+.02,.73,.79,.061,0xb09773);
    for(let x=.13;x<end-.15;x+=.38) face(x,x+.028,.18,.69,.054,0x533b2e);
    if(produce||food){
      const count=Math.floor((end-.18)/.128);
      for(let j=0;j<count;j++){
        const x=.14+j*.128;
        const y=.83+.015*Math.sin(j*3.3);
        const tint=produce?[0xd67926,0xe7a52b,0x849844][Math.floor(j*3/count)]:0xb38b52;
        if(food){
          if(j%3!==0||j+2>=count) continue;
          quad(at(x,y,.055),at(x+.13,y+.068,.055),at(x+.29,y,.055),at(x+.12,y-.04,.055),tint);
          triangle(at(x+.24,y,.056),at(x+.33,y+.05,.056),at(x+.33,y-.035,.056),0x866245);
        }else{
          for(let k=0;k<6;k++){
            const rim=t=>at(x+.067*Math.cos(t),y+.065*Math.sin(t),.053);
            triangle(at(x,y+.016,.064),rim(k*Math.PI/3),rim((k+1)*Math.PI/3),tint);
          }
        }
      }
    }
  }

  const material=new T.MeshStandardMaterial({
    vertexColors:true,roughness:.89,side:T.DoubleSide
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.nightLight=night;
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
        uniform float nightLight;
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
        float sheet=max(vSurface.y,0.);
        float panel=floor(vSurface.x/.93);
        float age=fract(sin(panel*73.41)*4375.13);
        float runoff=smoothstep(.06,.36,stains+.28*grain);
        diffuseColor.rgb*=1.+.16*grain+.27*stains+.22*ribs*ribVisibility*sheet;
        diffuseColor.rgb*=1.+(age-.5)*.20*sheet*(1.-smoothstep(.2,1.,footprint));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.103,.052),sheet*runoff*age*.5);
        if(vSurface.y<-.5){
          float skyline=smoothstep(-.3,.24,-normalize(vViewPosition).y);
          diffuseColor.rgb=mix(vec3(.035,.055,.06),vec3(.115,.165,.195),skyline);
        }`).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.54,sheet);
        if(vSurface.y<-.5) roughnessFactor=.21;
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(vSurface.y<-.5&&vSurface.x>.75){
          vec3 lampTint=mix(vec3(.72,.38,.14),vec3(.53,.53,.41),smoothstep(.91,.99,vSurface.x));
          totalEmissiveRadiance+=nightLight*lampTint*(.58+.25*vSurface.x);
        }
      `);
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
  await addStorefrontSigns(scene,names);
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
