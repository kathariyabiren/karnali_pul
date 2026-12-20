import * as T from 'three';
import {addStorefrontSigns,assignStorefrontNames,matchBazarBuildings} from './storefront-signs.js?v=landmarks';

const wallColors=[0xbca483,0xded8c5,0xa17457,0xb8c8c8,0xd2b789,0x85aaa1,0xc29284];
const roofs=[0x8e989d,0x5d8798,0x926551,0x617b90,0xaaa9a0,0x648eaa,0x729bb0,0x69746d];
const glass=0x343735;
const facadeDepth=2;

// First vertices identify existing mapped shells. Campus use and roof
// profiles are inferred from the two views across the bazar.
const classroom={school:true,wall:0xe2e6d7,trim:0x42665c,floors:1,roof:0xc2c8b8,roofHeight:0};
const annex={wall:0xcdbda6,trim:0x64453d,floors:3,roof:0x9f3936,roofHeight:1.12,resort:true};
const rearWing=[[-524.6,-210],[-498.3,-216.9],[-496,-207.6],[-522.2,-200.7]];
const landmarkShells=new Map([
  [rearWing[0].join(),classroom],
  ['-522.09,-180.23',{...classroom,roof:0x9ea7ac,roofHeight:1.22}],
  ['-535.94,-176.83',{...classroom,roof:0xb8c5cc,roofHeight:.82}],
  ['-544.27,-147.14',{...classroom,wall:0xd79c81,roof:0x4287a9,roofHeight:1.25}],
  ['-368.66,-111.98',annex],
  ['-374.17,-112.97',annex]
]);

// Align the overhead reference to the existing blue hall and two low
// classroom roofs. Coordinates are in the same bridge-local metres as OSM.
const schoolBlocks=new Map([
  [[[-541.9,-205.2],[-526.6,-209.1],[-524.1,-199.5],[-539.4,-195.6]],
    {...classroom,main:true,floors:2,roof:0xa5a7a0}],

  [[[-552,-185],[-545.2,-186.6],[-542.2,-173.4],[-549,-171.8]],
    {...classroom,roof:0xa19689}],
  [[[-560,-147.7],[-546.7,-151.1],[-545.3,-145.6],[-558.6,-142.2]],classroom]
]);
const yard=[[-562,-143],[-561,-166],[-565,-190],[-552,-198],[-543,-206],
  [-493,-218],[-486,-198],[-485,-176],[-484,-152],[-496,-156],[-535,-146]];

export async function buildChisapani({scene,footprints,heightAt,roadNear,fitFootprint,inIrrigation,random,contactMap,night}){
  const storefronts=[],batches=new Map(),displays=[],entries=[];
  let batch,groundLevel=0,windowSeed=0;
  const color=new T.Color();
  function triangle(a,b,c,hex,ribAxis=null){
    const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2];
    const acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2];
    if((aby*acz-abz*acy)**2+(abz*acx-abx*acz)**2+(abx*acy-aby*acx)**2<1e-10) return;
    // Extra coordinates on a vertex describe pane UVs or fine shop details.
    const kind=ribAxis?1:hex===glass?-1:(a[5]??0);
    color.setHex(hex);
    for(const [x,y,z,u=0,v=0] of [a,b,c]){
      batch.positions.push(x,y,z);
      const contact=.75+.25*T.MathUtils.smoothstep(y-groundLevel,0,1.35);
      batch.colors.push(color.r*contact,color.g*contact,color.b*contact);
      batch.surfaces.push(ribAxis?x*ribAxis.x+z*ribAxis.y:hex===glass?windowSeed:0,kind,u,v);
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
  const excluded=new Set();
  // The old east wing occupied the open ground shown in the top view.
  // Its replacement is the long rear block next to the stepped building.
  const lots=footprints.map(p=>p[0].join()==='-499.55,-188.74'?rearWing:p);
  for(const original of [...lots,...schoolBlocks.keys()]){
    const fitted=fitFootprint(original);
    const footprint=fitted.filter(([x,z],index)=>index===0||
      Math.hypot(x-fitted[index-1][0],z-fitted[index-1][1])>.01);
    if(footprint.length<3) continue;
    fittedBuildings.set(original,footprint);
    if(footprint.some(([x,z])=>inIrrigation(x,z))){
      excluded.add(footprint);
      continue;
    }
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
  // The red channel retains contact shade. Mark packed earth with the
  // green channel so it follows the actual terrain with no overlay mesh.
  ctx.fillStyle='#ff00ff';
  ctx.beginPath();
  for(const [x,z] of yard) ctx.lineTo((x+944)*1.6,(z+440)*1.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle='#969696';
  ctx.shadowBlur=6;
  ctx.shadowColor='rgba(0,0,0,.72)';
  for(const footprint of fittedBuildings.values()){
    if(excluded.has(footprint)) continue;
    ctx.beginPath();
    for(const [x,z] of footprint) ctx.lineTo((x+944)*1.6,(z+440)*1.6);
    ctx.closePath();
    ctx.fill();
  }
  contactMap.needsUpdate=true;
  for(const [original,footprint] of fittedBuildings){
    const business=mappedBuildings.get(original);
    const civic=business?.civic;
    const facade=business?.facade??schoolBlocks.get(original)??landmarkShells.get(original[0].join());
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
    // Added blocks have fully specified finishes. Keep the shared scenery
    // seed unchanged for buildings, trees and props elsewhere.
    const pick=schoolBlocks.has(original)?()=>.5:random;
    const twoStoreys=(frontage&&area>36&&pick()<.56)||(area>100&&pick()<.50);
    const thirdStorey=twoStoreys&&frontage&&area>85&&Math.abs(Math.floor(center.x*3+center.y))%7===0;
    const randomHeight=2.75+(twoStoreys?2.55:0)+(thirdStorey?2.55:0)+pick()*.62;
    const height=facade?2.85+(facade.floors-1)*2.58:randomHeight;
    const ground=footprint.map(([x,z])=>heightAt(x,z));
    const foundation=Math.min(...ground)-.25;
    // Keep the uphill end of each veranda above the sloping yard.
    const datum=facade?.school?Math.max(...ground)+.12:Math.max(groundLevel,Math.max(...ground)-.45);
    const eaves=datum+height;
    const baseWall=wallColors[Math.floor(pick()*wallColors.length)];
    const wall=facade?.wall??(civic==='police'?0xd6d9d2:civic==='hospital'?0xe1dfd0:baseWall);
    const sheet=roofs[Math.floor(pick()*roofs.length)];
    const pitch=area>32?pick():0;
    // Consume the original style picks so removing a lot does not reshuffle town.
    if(excluded.has(footprint)) continue;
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
    if(facade?.school){
      // Turn the classroom doors towards the shared open yard.
      const courtyard=new T.Vector2(-522,facade.main?-188:-164);
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        const normal=new T.Vector2(b.y-a.y,a.x-b.x).multiplyScalar(orientation);
        const score=normal.dot(courtyard.clone().sub(center).normalize());
        if(score>bestExposure){bestExposure=score;shopEdge=i;}
      }
    }else if(frontage||business){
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
      if(roofHeight>0&&!facade?.resort){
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
      function block(l,r,low,high,back,front,color,opening){
        // A frame surrounds the opening. A continuous backing would compete
        // with the glass or shutter for the same depth samples across the river.
        if(opening){
          const [left,right,bottom,top]=opening;
          panel(l,r,low,bottom,front,color);
          panel(l,r,top,high,front,color);
          panel(l,left,bottom,top,front,color);
          panel(right,r,bottom,top,front,color);
        }else panel(l,r,low,high,front,color);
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
        block(l-.07,r+.07,sill-.08,head+.08,0,.10,trim,[l,r,sill,head]);
        windowSeed=Math.abs(Math.sin(a.x*49.3+a.y*71.7+l*5.31+sill*84.8));
        // One pane carries the curtains and glazing bars, with no stacked faces.
        const pane=(u,v)=>[...point(u?r:l,v?head:sill,.10),u,v];
        quad(pane(0,0),pane(1,0),pane(1,1),pane(0,1),glass);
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
        block(center-door,center+door,.03,head,0,.156,accent,[center-door+.12,center+door-.12,.13,head-.52]);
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
      // Fit each entrance to its actual grade, including the downhill
      // end of the classroom gallery. Use the same treads for walking.
      function entrance(center,width,depth,top){
        const start=depth*detailScale;
        const edge=point(center,0,depth);
        const steps=Math.max(0,Math.ceil((level+top-heightAt(edge[0],edge[2]))/.17));
        let count=0;
        for(let j=0;j<steps+4;j++){
          const back=depth+j*.3/detailScale,front=back+.3/detailScale;
          const p=point(center,0,front),h=top-.17*(j+1);
          const bottom=heightAt(p[0],p[2])-level-.26;
          const road=roadNear(p[0],p[2]);
          if(h<=bottom+.15||(road&&road.distance<road.width+width/2)) break;
          block(center-width/2,center+width/2,bottom,h,back,front,0xbdb6a6);
          count++;
        }
        entries.push({a,along,outward,center,width,start,count,y:level+top});
      }
      if(facade?.school){
        const bays=Math.max(2,Math.round(length/3.45));
        const bay=length/bays;
        for(let floor=0;floor<facade.floors;floor++){
          const base=floor*2.58;
          for(let j=0;j<bays;j++){
            const x=bay*(j+.5);
            if(shop&&(facade.main?j===Math.floor(bays/2):j%3===1||j===bays-1)){
              if(!floor) entrance(x,Math.min(1.88,bay-.24),.8,.03);
              block(x-.58,x+.58,base,base+2.17,0,.11,trim);
              panel(x-.48,x+.48,base+.04,base+2.02,.12,0x304749);
              panel(x-.44,x+.44,base+1.63,base+1.96,.13,0x6b919a);
            }else window(x-.68,x+.68,base+.88,base+2.03);
          }
          if(!shop) continue;
          // Shaded classroom gallery, with posts and an upper balustrade.
          block(0,length,base-.12,base+.03,0,.8,0xb7b5a7);
          block(0,length,base+2.4,base+2.57,0,.83,trim);
          for(let j=0;j<=bays;j++){
            const x=.095+(length-.19)*j/bays;
            block(x-.088,x+.088,base+.03,base+2.4,.63,.78,wall);
          }
          if(floor){
            for(const h of [.43,.9]) block(0,length,base+h,base+h+.055,.65,.71,trim);
            for(let x=.5;x<length;x+=.51) block(x,x+.038,base+.03,base+.9,.66,.70,trim);
          }else{
            block(0,length,Math.min(...ground)-level-.2,-.12,0,.79,0x958d7e);
          }
        }
        if(shop) entries.push({a,along,outward,center:length/2,width:length,start:.8*detailScale,count:0,y:level+.03});
        if(shop&&facade.main){
          const [x,y,z]=point(length/2,2.5,0);
          block(length/2-3.6,length/2+3.6,2.20,2.8,.82,.86,trim);
          storefronts.push({x,y,z,normal:outward,width:7.1,depth:.88*detailScale,rank:0,
            name:['Shree Nepal Rastriya Karnali Secondary School','श्री नेपाल राष्ट्रिय कर्णाली माध्यमिक विद्यालय']});
        }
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
              block(mid-.86,mid+.86,.02,2.33,0,.17,trim,[mid-.73,mid+.73,.08,2.21]);
              panel(mid-.73,mid+.73,.08,2.21,.17,0x364b4d);
              if(facade.resort){
                entrance(mid,2.25,.55,.09);
                block(mid-1.12,mid+1.12,-.26,.09,0,.55,0xb8b09a);
                block(mid-1.45,mid+1.45,2.26,2.38,0,.76,trim);
                panel(mid-.025,mid+.025,.08,2.21,.184,0xd4c9af);
              }
            }else if(facade.resort&&shop&&floor&&length>=6){
              block(mid-width,mid+width,base+.17,base+2.22,0,.109,trim);
              panel(mid-width+.08,mid+width-.08,base+.24,base+2.12,.121,0x354749);
              panel(mid-.023,mid+.023,base+.22,base+2.14,.135,0xb8afa1);
            }else{
              window(mid-width,mid+width,base+.87,base+2.08);
            }
          }
        }
        if(facade.resort){
          block(.02,length-.02,height-.23,height-.05,0,.19,0x74463a);
          for(let f=1;f<facade.floors;f++){
            const y=f*2.58;
            block(.02,length-.02,y-.04,y+.048,0,.095,0xe1d6be);
            if(!shop||length<6) continue;
            block(.16,length-.16,y+.06,y+.17,0,.49,0xb5a58f);
            for(const h of [.6,1.02]) block(.16,length-.16,y+h,y+h+.049,.434,.47,trim);
            for(let x=.18;x<length-.16;x+=.44) block(x,x+.039,y+.17,y+1.02,.44,.467,trim);
          }
        }
        if(shop&&business){
          const [x,y,z]=point(length/2,2.67,0);
          storefronts.push({x,y,z,normal:outward,width:Math.min(length-.3,5.6),
            depth:(facade.resort?.51:.19)*detailScale,rank:2,name:business.name});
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
            block(center-.52,center+.52,.04,2.15,0,.102,trim,[center-.43,center+.43,.11,2.06]);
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
        block(l-.09,r+.09,.05,2.36,0,.125,trim,[l,r,.13,2.13]);

        if(stall===0){
          const shutter=(u,y)=>[...point(u,y,.125),0,y,-2];
          quad(shutter(l,.13),shutter(r,.13),shutter(r,2.13),shutter(l,2.13),0x778382);
          block(center-.13,center+.13,.37,.43,.139,.161,0x333b39);
        }else{
          panel(l,r,.13,2.13,.125,0x27241f);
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
    if(facade?.main){
      // Set-back third storey and stair head above the classroom terrace.
      const at=(u,h,v)=>[center.x+axis.x*u+cross.x*v,eaves+h,center.y+axis.y*u+cross.y*v];
      function penthouse(w,d,y,h){
        for(const side of [-1,1]){
          const face=(l,r,lo,hi,z,tint)=>quad(at(l,lo,z*side),at(r,lo,z*side),at(r,hi,z*side),at(l,hi,z*side),tint);
          face(-w,w,y,y+h,d,wall);
          face(-w-.15,w+.15,y+h-.14,y+h,d+.15,trim);
          quad(at(side*w,y,-d),at(side*w,y,d),at(side*w,y+h,d),at(side*w,y+h,-d),wall);
          for(let u=-w+1.1;u<w-.5;u+=2.1){
            face(u-.63,u+.63,y+.65,y+h-.38,d+.05,trim);
            face(u-.52,u+.52,y+.75,y+h-.48,d+.075,0x40575e);
            face(u-.024,u+.024,y+.75,y+h-.48,d+.09,trim);
            face(u-.52,u+.52,y+h-.84,y+h-.80,d+.09,trim);
          }
        }
        quad(at(-w-.15,y+h,-d-.15),at(w+.15,y+h,-d-.15),at(w+.15,y+h,d+.15),at(-w-.15,y+h,d+.15),roof);
      }
      penthouse(4.1,2.62,0,2.85);
      penthouse(1.75,1.38,2.85,2.1);
      // Tank pair on the lower roof terrace beside the stair head.
      for(const v of [-1.15,1.15]){
        const rim=(j,h,r)=>at(5.63+r*Math.cos(j*Math.PI/6),h,v+r*Math.sin(j*Math.PI/6));
        for(let j=0;j<12;j++){
          quad(rim(j,0,.6),rim(j+1,0,.6),rim(j+1,1.17,.6),rim(j,1.17,.6),0x555a55);
          triangle(rim(j,1.17,.6),rim(j+1,1.17,.6),rim(j,1.26,0),0xd2cfc4);
        }
      }
    }
    if(flat&&!facade?.school&&area>46&&Math.abs(Math.floor(center.x*17+center.y*7))%5<2){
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
    if(facade?.school&&!flat&&points.length===4){
      // Extend each pitched roof over its classroom gallery. Match the
      // existing gable slope and close the exposed sheet edges.
      const halfLength=Math.sqrt(maxLength)/2+.32;
      const at=(u,v,h=0)=>[center.x+axis.x*u+cross.x*v,
        eaves+.05+roofHeight*(1-Math.abs(v)/halfWidth)+h,center.y+axis.y*u+cross.y*v];
      for(const side of [-1,1]){
        const front=cross.dot(new T.Vector2(-522,-164).sub(center))*side>0;
        const v=side*(halfWidth+(front?1.68:.36));
        const a=at(-halfLength,0),b=at(halfLength,0),c=at(halfLength,v),d=at(-halfLength,v);
        quad(a,b,c,d,roof,axis);
        quad(c,d,at(-halfLength,v,-.1),at(halfLength,v,-.1),trim);
        for(const u of [-halfLength,halfLength]) quad(at(u,0),at(u,v),at(u,v,-.1),at(u,0,-.1),trim);
      }
      continue;
    }
    if(facade?.resort){
      // Four drained slopes with a projecting red sheet-metal eave.
      const span=Math.sqrt(maxLength)/2+.29,depth=halfWidth+.29;
      const at=(u,v,h=0)=>[center.x+axis.x*u+cross.x*v,eaves+h,center.y+axis.y*u+cross.y*v];
      const run=Math.max(.15,span-depth);
      for(const side of [-1,1]){
        quad(at(-span,side*depth),at(span,side*depth),at(run,0,roofHeight),at(-run,0,roofHeight),roof,axis);
        triangle(at(side*span,-depth),at(side*span,depth),at(side*run,0,roofHeight),roof,cross);
        quad(at(-span,side*depth),at(span,side*depth),at(span,side*depth,-.15),at(-span,side*depth,-.15),trim);
        quad(at(side*span,-depth),at(side*span,depth),at(side*span,depth,-.15),at(side*span,-depth,-.15),trim);
      }
      continue;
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

  batch={positions:[],colors:[],surfaces:[]};
  batches.set('school perimeter',batch);
  groundLevel=heightAt(-527,-164);
  // Low boundary walls along the tree line and far edge. Leave the
  // approaches and the gap between the two assembly areas open.
  for(const [[x,z],[u,v]] of [
    [[-538,-147],[-509,-154]],[[-507,-154.5],[-496,-157]],
    [[-560,-151],[-560,-174]],[[-560,-174],[-565,-191]],
    [[-507,-162],[-509,-173]]
  ]){
    const n=Math.ceil(Math.hypot(u-x,v-z)/2.5);
    const normal=new T.Vector2(z-v,u-x).normalize();
    const point=(j,h,d)=>{
      const a=T.MathUtils.lerp(x,u,j/n),b=T.MathUtils.lerp(z,v,j/n);
      return [a+normal.x*d,heightAt(a,b)+h,b+normal.y*d];
    };
    for(let j=0;j<n;j++){
      for(const d of [-.12,.12]) quad(point(j,-.22,d),point(j+1,-.22,d),
        point(j+1,1.07,d),point(j,1.07,d),0xada48e);
      quad(point(j,1.07,-.12),point(j+1,1.07,-.12),point(j+1,1.07,.12),point(j,1.07,.12),0xd1c9b1);
    }
    for(const j of [0,n]) quad(point(j,-.22,-.12),point(j,-.22,.12),point(j,1.07,.12),point(j,1.07,-.12),0xada48e);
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
      left[1]+y,left[2]+(right[2]-left[2])*x/width+outward.y*d*detailScale,0,0,-3];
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
        attribute vec4 surface;
        varying vec4 vSurface;
        varying vec3 vTownPosition;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSurface=surface;
        vTownPosition=position;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec4 vSurface;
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
        // Filter details by their projected size, including oblique views.
        vec2 pixel=max(fwidth(vSurface.zw),vec2(.0001));
        if(vSurface.y < -2.5){
          // Let shelf labels and individual items merge into the shop interior
          // before they become smaller than a pixel across the river.
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.020,.018,.014),smoothstep(.085,.32,footprint));
        }else if(vSurface.y < -1.5){
          float groove=abs(fract((vSurface.w-.212)/.13)-.5);
          float rib=smoothstep(.41-pixel.y*3.85,.41+pixel.y*3.85,groove);
          diffuseColor.rgb*=1.-.53*mix(rib,.18,smoothstep(.045,.14,pixel.y));
        }else if(vSurface.y<-.5){
          float skyline=smoothstep(-.3,.24,-normalize(vViewPosition).y);
          diffuseColor.rgb=mix(vec3(.035,.055,.06),vec3(.115,.165,.195),skyline);
          vec2 uv=vSurface.zw;
          float edge=min(uv.x,1.-uv.x);
          float dist=min(min(abs(edge-.28),abs(uv.x-.5)),edge*.62);
          float bar=1.-smoothstep(.015-pixel.x*.5,.015+pixel.x*.5,dist);
          float rail=1.-smoothstep(.019-pixel.y*.5,.019+pixel.y*.5,abs(uv.y-.79));
          float curtain=(1.-smoothstep(.14-pixel.x*.5,.14+pixel.x*.5,edge))
            *(1.-smoothstep(.78-pixel.y*.5,.78+pixel.y*.5,uv.y));
          vec3 cloth=vSurface.x>.8?vec3(.46,.35,.23):vec3(.17,.23,.24);
          vec3 wood=vSurface.x<.46?vec3(.085,.044,.027):vec3(.053,.082,.087);
          if(vSurface.x>.38) diffuseColor.rgb=mix(diffuseColor.rgb,cloth,mix(curtain,.22,smoothstep(.15,.65,max(pixel.x,pixel.y))));
          float frame=max(mix(bar,.14,smoothstep(.045,.19,pixel.x)),mix(rail,.038,smoothstep(.06,.25,pixel.y)));
          diffuseColor.rgb=mix(diffuseColor.rgb,wood,frame);
        }`).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.54,sheet);
        if(vSurface.y<-.5&&vSurface.y> -1.5) roughnessFactor=mix(.28,.75,smoothstep(.035,.23,footprint));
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
    geometry.setAttribute('surface',new T.Float32BufferAttribute(surfaces,4));
    geometry.computeVertexNormals();
    const buildings=new T.Mesh(geometry,material);
    buildings.name='Chisapani building tile';
    buildings.castShadow=buildings.receiveShadow=true;
    scene.add(buildings);
  }
  await addStorefrontSigns(scene,names);
  function contains(x,z){
    const footprints=grid.get(coordinate(x,z));
    return footprints?.some(polygon=>{
      let inside=false;
      for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
        const [ax,az]=polygon[i],[bx,bz]=polygon[j];
        if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
      }
      return inside;
    })??false;
  }

  function entryHeight(x,z){
    for(const {a,along,outward,center,width,start,count,y} of entries){
      const dx=x-a.x,dz=z-a.y;
      if(Math.abs(dx*along.x+dz*along.y-center)>width/2) continue;
      const d=dx*outward.x+dz*outward.y;
      if(d<0||d>=start+count*.3) continue;
      const step=d<start?0:1+Math.floor((d-start)/.3);
      return Math.max(heightAt(x,z),y-step*.17);
    }
    return null;
  }
  return {contains,entryHeight};
}
