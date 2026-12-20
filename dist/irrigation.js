import {finish} from './surface-detail.js';
import * as T from 'three';
import {buildMainCanal,openCanalOutlines} from './main-canal.js?v=canal-verge';

// OpenStreetMap ways 506335408–506335411 in bridge-local metres.
const mouth=[-315.75,80.04], riverEnd=[-303.29,165.12];
const northBank=[mouth,[-326.64,86.32],[-357.53,108.14],[-378.14,137.65],[-395.89,170.24]];
const gateWest=northBank.at(-1), gateEast=[-355.39,183.10];
const rearWest=[-396.82,176.30], rearEast=[-357.44,189.88];
const eastBank=[gateEast,[-358.53,178.35],[-355.73,171.80],[-349.52,165.77],[-339.72,164.30],riverEnd];
const basinBack=[rearWest,[-398.64,187.34],[-393.26,216.82],[-378.73,222.00],[-374.91,221.78],[-359.73,192.34],rearEast];
const riverFace=[[-302.82,78.44],[-299.34,93.12],[-293.16,119.10],[-288,163.18]];
// The downstream wing returns diagonally into the beach. The free end
// and the slight bend in the gate line are estimated from the aerial view.
const wingRoot=riverFace.at(-1),wingTip=[-316,199];
const wingRun=wingTip[1]-wingRoot[1];
const wingX=z=>T.MathUtils.lerp(wingRoot[0],wingTip[0],(z-wingRoot[1])/wingRun);
const wingWidth=3.1;
const returnRun=15;
const wingToe=[wingRoot,wingTip,[-319,214],[-299,201],[-272,wingRoot[1]]];
const wingWater=polygonShader('inWingWater',wingToe);
const bankIntake=[mouth,...riverFace,riverEnd];
const outline=[...northBank,...basinBack,...eastBank,...riverFace.slice().reverse()];

// From upstream to downstream: block revetment, pedestrian flight, terraces.
const stairStart=14,stairEnd=19;
const terraceCrest=[[-321,-10],[-319,2],[-317,stairStart],[-317,stairEnd],[-315,28],[-314.084,42.65],[-314,44],[-313.762,45.35],[-311,61],[-306,77.5]];
const terraceWidth=16;
const landingWidth=z=>z<14?7+5*(z+10)/24:z<61?12:12-9*(z-61)/16.5;
const terraceOutline=[...terraceCrest,...terraceCrest.slice().reverse()
  .map(([x,z])=>[x+terraceWidth+landingWidth(z),z])];

function insideOutline(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,az]=polygon[i], [bx,bz]=polygon[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
  }
  return inside;
}

function contains(x,z){
  if(x< -1180||x> -280||z<terraceCrest[0][1]||z>3040) return false;
  if(z>=wingRoot[1]&&z<=wingTip[1]+returnRun){
    const edge=z<=wingTip[1]?wingX(z):wingTip[0]-3*(z-wingTip[1])/returnRun;
    if(x<=edge+.25&&x>=edge-wingWidth-16) return true;
  }
  if(x>=-399&&z<=222&&(insideOutline(x,z,outline)||insideOutline(x,z,terraceOutline))){
    return true;
  }
  return openCanalOutlines.some(reach=>insideOutline(x,z,reach));
}

function polygonShader(name,polygon){
  const xs=polygon.map(p=>p[0]),zs=polygon.map(p=>p[1]);
  const bounds=[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)].map(n=>n.toFixed(2));
  return `bool ${name}(vec2 p){
    if(p.x<${bounds[0]}||p.x>${bounds[1]}||p.y<${bounds[2]}||p.y>${bounds[3]}) return false;
    bool inside=false;
    ${polygon.map(([ax,az],i)=>{
      const [bx,bz]=polygon[(i+1)%polygon.length];
      if(az===bz) return '';
      return `if ((${az.toFixed(2)}>p.y)!=(${bz.toFixed(2)}>p.y) &&
        p.x<${ax.toFixed(2)}+(p.y - ${az.toFixed(2)})*${((bx-ax)/(bz-az)).toFixed(7)}) inside=!inside;`;
    }).join('\n')}
    return inside;
  }`;
}
// Leave a small lip of native terrain under each modelled edge. Exact
// shared plan boundaries can expose sky when the two surfaces differ in Y.
function insetOutline(points,metres){
  const vertices=points.map(([x,z])=>new T.Vector2(x,z));
  const orientation=Math.sign(T.ShapeUtils.area(vertices));
  return vertices.map((point,i)=>{
    const previous=vertices[(i+vertices.length-1)%vertices.length];
    const next=vertices[(i+1)%vertices.length];
    const inward=(a,b)=>new T.Vector2(a.y-b.y,b.x-a.x).normalize().multiplyScalar(orientation);
    const a=inward(previous,point),b=inward(point,next);
    const normal=a.clone().add(b).normalize();
    const offset=metres/Math.max(.55,normal.dot(b));
    return point.clone().addScaledVector(normal,offset).toArray();
  });
}
// The coarse shoreline crosses the first gate openings. Extend water and
// clip terrain with the same polygon, ending under the landing and deck.
const waterEdge=[[-300,-10],[-300,2],[-294,14],[-292,60],[-300,73],[-305,79],[-299,113],[-266,113],[-266,-10]];
const forebay=polygonShader('inForebay',waterEdge);
function inForebay(x,z){
  if(z>=wingRoot[1]&&z<=wingTip[1]+returnRun) return insideOutline(x,z,wingToe);
  return x>=-305&&x<=-266&&z>=-10&&z<=113&&insideOutline(x,z,waterEdge);
}
const footprintShader=polygonShader('inIntake',outline)+forebay+wingWater;
const intakeCutShader=polygonShader('cutIntake',insetOutline(outline,.58));
const terraceShader=polygonShader('inTerrace',insetOutline(terraceOutline,.68));
// Inset the long banks, but keep the end cut under each portal roof.
// Otherwise a strip of grass pokes through the exposed concrete face.
const canalShader=openCanalOutlines.map((points,index)=>{
  const cut=insetOutline(points,.75);
  const half=points.length/2;
  for(const i of [0,half-1,half,points.length-1]){
    const other=points.length-1-i;
    const [x,z]=points[i], [dx,dz]=points[other];
    const inset=.75/Math.hypot(dx-x,dz-z);
    cut[i]=[x+(dx-x)*inset,z+(dz-z)*inset];
  }
  return polygonShader('inCanal'+index,cut);
}).join('\n');
const canalCuts=openCanalOutlines.map((_,index)=>'inCanal'+index+'(vIntakePosition)').join('||');

// Cut the mapped footprint into the rendered terrain without lowering the
// highway or whole DEM cells around the much narrower concrete headworks.
function cutTerrain(surface){
  const configure=surface.onBeforeCompile;
  surface.onBeforeCompile=shader=>{
    configure.call(surface,shader);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 vIntakePosition;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvIntakePosition=position.xz;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 vIntakePosition;
        ${intakeCutShader}
        ${wingWater}
        ${forebay}
        ${terraceShader}
        ${canalShader}`)
      .replace('#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\nif(inWingWater(vIntakePosition)||cutIntake(vIntakePosition)||inForebay(vIntakePosition)||inTerrace(vIntakePosition)||${canalCuts}) discard;`);
  };
}

export function createIrrigationIntake({scene,terrain,groundHeight,riverLevel,clock,terrainUV,stairAccessHeight}){
  // The shoulders use the valley finish inside the terrain cut.
  const verge=terrain.clone();
  verge.onBeforeCompile=terrain.onBeforeCompile;
  cutTerrain(terrain);
  const group=new T.Group();
  group.name='Rani Jamara Kulariya | Chisapani intake';
  scene.add(group);
  const material=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.9,...options});
  const concrete=finish(material(0xb1aa99,{side:T.DoubleSide}),'concrete');
  const wetConcrete=finish(material(0x7d7e6d,{side:T.DoubleSide}),'concrete');
  const deck=finish(material(0xc5bbab),'concrete');
  const gate=finish(material(0x394b47,{metalness:.44}),'paint');
  const metal=finish(material(0x51615a,{metalness:.35}),'metal');
  function mesh(geometry,surface,shadow=true){
    const object=new T.Mesh(geometry,surface);
    object.castShadow=shadow;
    object.receiveShadow=true;
    group.add(object);
    return object;
  }
  const level=riverLevel(140)+.04;
  // Vertical runoff and a pale band above the wet toe, shared across bays.
  const stained=finish(material(0x8b887e,{side:T.DoubleSide}),'concrete');
  const configureStain=stained.onBeforeCompile;
  stained.customProgramCacheKey=()=>'intake-runoff';
  stained.onBeforeCompile=shader=>{
    configureStain(shader);
    shader.uniforms.tideY={value:level};
    shader.fragmentShader='uniform float tideY;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float h=finishPoint.y-tideY;
      vec2 uvRunoff=finishPoint.xz*.19+finishPoint.y*vec2(.019,.023);
      float streak=texture2D(finishField,uvRunoff).r-.5;
      float tide=h+.18*streak+.12*fleck.g;
      diffuseColor.rgb*=clamp(.95+streak*.79+fleck.g*.52,.58,1.32);
      diffuseColor.rgb*=mix(.46,1.42,smoothstep(.3,.61,tide))-.42*smoothstep(1.92,2.2,tide);
    `);
  };
  function surface(points,y,finish){
    const polygon=points.map(([x,z])=>new T.Vector2(x,z));
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,z])=>[x,y,z]),3));
    geometry.setIndex(T.ShapeUtils.triangulateShape(polygon,[]).flatMap(([a,b,c])=>[a,c,b]));
    geometry.computeVertexNormals();
    mesh(geometry,finish,false);
  }
  surface(outline,level-2.1,wetConcrete);
  // A continuous footing backs the individual treads and retaining faces.
  surface(terraceOutline,level-2.18,wetConcrete);
  function panel(a,b,low,high,finish){
    const positions=[a[0],low[0],a[1], b[0],low[1],b[1],
      b[0],high[1],b[1], a[0],high[0],a[1]];
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex([0,1,2,0,2,3]);
    geometry.computeVertexNormals();
    mesh(geometry,finish);
  }
  function beam(a,b,y,width,height,finish){
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const object=mesh(new T.BoxGeometry(Math.hypot(dx,dz),height,width),finish);
    object.position.set((a[0]+b[0])/2,y,(a[1]+b[1])/2);
    object.rotation.y=-Math.atan2(dz,dx);
  }
  const lerp=(a,b,t)=>[T.MathUtils.lerp(a[0],b[0],t),T.MathUtils.lerp(a[1],b[1],t)];
  function strut(a,b,thickness,finish){
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const axis=end.clone().sub(start);
    const member=mesh(new T.BoxGeometry(thickness,axis.length(),thickness),finish);
    member.position.lerpVectors(start,end,.5);
    member.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
  }
  function lining(points){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      const sections=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5);
      for(let j=0;j<sections;j++){
        const start=lerp(a,b,j/sections),end=lerp(a,b,(j+1)/sections);
        const top=[start,end].map(p=>Math.max(level+2,groundHeight(...p)+.16));
        const outlet=start[1]>218&&end[1]>218&&Math.min(start[0],end[0])>-384
          &&Math.max(start[0],end[0])<-373;
        const footing=outlet?level+.85:level+.42;
        panel(start,end,[footing,footing],top,concrete);
        if(!outlet) panel(start,end,[level-2.3,level-2.3],[footing,footing],wetConcrete);
        else {
          // Recessed mouth of the covered link under the first embankment.
          const back=p=>[p[0]-.18,p[1]+.78];
          panel(back(start),back(end),[level-2,level-2],[footing,footing],wetConcrete);
          if(j===0) beam(start,back(start),level+.05,.42,2.65,concrete);
          beam(end,back(end),level+.05,.42,2.65,concrete);
          beam(start,end,footing+.17,1.6,.34,deck);
        }
        strut([start[0],top[0]-.07,start[1]],[end[0],top[1]-.07,end[1]],.34,deck);
      }
    }
  }
  lining([...northBank,...basinBack,...eastBank]);

  // The main gate line occupies the river edge of the mapped intake strip.
  // Follow the slight bends in that edge before dividing it into equal bays.
  const face=new T.CurvePath();
  for(let i=1;i<riverFace.length;i++){
    face.add(new T.LineCurve(new T.Vector2(...riverFace[i-1]),new T.Vector2(...riverFace[i])));
  }
  const riverPoint=t=>face.getPoint(t).toArray();
  const riverDeckY=level+8.25;
  const intakeBays=14;
  surface(bankIntake,riverDeckY,concrete);
  const deckEdges=[riverEnd,mouth,...riverFace,riverEnd];
  for(let i=1;i<deckEdges.length;i++){
    const a=deckEdges[i-1],b=deckEdges[i];
    panel(a,b,[riverDeckY-.65,riverDeckY-.65],[riverDeckY,riverDeckY],concrete);
  }
  for(let i=1;i<riverFace.length;i++){
    const a=riverFace[i-1],b=riverFace[i];
    beam(a,b,level-1.1,2.4,1.05,wetConcrete);

  }
  for(let i=0;i<=intakeBays;i++){
    const t=i/intakeBays;
    const [x,z]=riverPoint(t);
    const pier=mesh(new T.BoxGeometry(2.8,riverDeckY-level-.42,1.05),stained);
    const tangent=face.getTangent(t);
    pier.rotation.y=Math.atan2(tangent.x,tangent.y);
    pier.position.set(x-.45*tangent.y,(riverDeckY+level+.42)/2,z+.45*tangent.x);
    const toe=mesh(new T.BoxGeometry(2.8,1.92,1.05),wetConcrete);
    toe.rotation.y=pier.rotation.y;
    toe.position.set(pier.position.x,level-.54,pier.position.z);
    // Continue the load path below the deck to the basin side.
    beam([x-1.55,z],lerp(mouth,riverEnd,t),level+3.1,.9,9.1,concrete);
  }
  for(let i=0;i<intakeBays;i++){
    const edgeA=riverPoint((i+.12)/intakeBays),edgeB=riverPoint((i+.88)/intakeBays);
    const a=[edgeA[0]-.9,edgeA[1]],b=[edgeB[0]-.9,edgeB[1]];
    // Recess the steel leaves behind the concrete piers.
    beam(a,b,level+3.15,.52,5.3,gate);
    for(const u of [0,.25,.5,.75,1]){
      const [px,pz]=lerp(a,b,u);
      strut([px+.274,level+.5,pz],[px+.274,level+5.8,pz],.125,metal);
    }
    for(const p of [a,b]){
      strut([p[0],level-.3,p[1]],[p[0],riverDeckY-.55,p[1]],.22,metal);
    }
    const mid=lerp(a,b,.5);
    strut([mid[0],level+5.8,mid[1]],[mid[0],riverDeckY+.15,mid[1]],.114,metal);
    beam([mid[0]-8.6,mid[1]],[mid[0]-1.16,mid[1]],riverDeckY+.023,1.4,.046,gate);
    for(const dz of [-.43,0,.43]){
      beam([mid[0]-8.45,mid[1]+dz],[mid[0]-1.3,mid[1]+dz],riverDeckY+.065,.056,.045,metal);
    }
    for(const y of [level+1.38,level+3.12,level+4.86]) beam(a,b,y,.72,.13,metal);
    const [x,z]=lerp(a,b,.5);
    const hoist=mesh(new T.BoxGeometry(.48,.34,.61),metal);
    hoist.position.set(x,riverDeckY+.22,z);
  }
  // Deck tracks and lifting trolley follow the river edge rather than world X.
  const yellow=finish(material(0xe8b141,{metalness:.32,roughness:.45}),'paint');
  const track=finish(material(0x909799,{metalness:.48,roughness:.43}),'metal');
  function deckPoint(t,inset){
    const [x,z]=riverPoint(t);
    return [x-inset,z];
  }
  for(const inset of [1.65,7.7]){
    for(let i=1;i<riverFace.length;i++){
      const along=([x,z])=>[x-inset,z];
      beam(along(riverFace[i-1]),along(riverFace[i]),riverDeckY+.065,.155,.13,track);
    }
  }
  const silver=material(0xc1bfaf,{metalness:.32,roughness:.53});
  const trolley=material(0x216059,{metalness:.38,roughness:.5});
  function railing(a,b,ya,yb=ya,fenced=false){
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/2.2);
    const at=(t,h,dx=0)=>{
      const [x,z]=lerp(a,b,t);
      return [x+dx,T.MathUtils.lerp(ya,yb,t)+h,z];
    };
    for(const h of [.34,.68,1.04]) strut(at(0,h),at(1,h),.055,silver);
    for(let j=0;j<=count;j++){
      const t=j/count;
      strut(at(t,0),at(t,1.07),.064,silver);
      if(fenced){
        strut(at(t,0,-.23),at(t,1.46,-.23),.052,metal);
        for(const dx of [-.51,.05]) strut(at(t,1.46,-.23),at(t,1.94,dx),.043,metal);
      }
    }
    if(fenced) for(const dx of [-.51,.05]) strut(at(0,1.94,dx),at(1,1.94,dx),.021,metal);
  }
  // Splayed portal legs ride on two parallel tracks. Stations along each
  // deck and the relative sizes of the cranes are estimated from the photos.
  function portal(point,base,central,spread,left,right,height){
    const crown=base+height;
    const at=(t,d,h)=>{const [x,z]=point(t,d);return [x,h,z]};
    for(const d of [left,right]){
      for(const sign of [-1,1]){
        const t=central+sign*spread;
        strut(at(t,d,base+.24),at(central+sign*spread*.19,d,crown),.29,yellow);
        beam(point(t-spread*.24,d),point(t+spread*.24,d),base+.22,.42,.25,metal);
      }
    }
    beam(point(central,left-.32),point(central,right+.32),crown,.89,.56,yellow);
    const mid=(left+right)/2;
    beam(point(central,mid-.9),point(central,mid+.9),crown-.54,.68,.55,trolley);
    for(const d of [mid-.31,mid+.31]){
      strut(at(central,d,crown-.8),at(central,mid,crown-2.21),.033,metal);
    }
    beam(point(central,mid-.15),point(central,mid+.15),crown-2.26,.23,.25,metal);
  }
  portal(deckPoint,riverDeckY,.15,.021,1.65,7.7,5.12);
  for(let i=1;i<riverFace.length;i++) railing(riverFace[i-1],riverFace[i],riverDeckY);
  railing(mouth,riverEnd,riverDeckY);
  // Broad concrete steps and a low landing run from the headworks toward
  // the west abutment. Fit the upper edge to the existing bank elevations.
  const sand=finish(material(0xd3c3ab,{side:T.DoubleSide}),'concrete');
  // Tie the top landing to the final paved cross-section, not the DEM
  // beneath the roadbed. The flight itself stays level across its width.
  const entryZ=(stairStart+stairEnd)/2;
  const flightY=stairAccessHeight(-318.65,entryZ)??Math.max(riverDeckY,groundHeight(-317,stairStart)+.15,groundHeight(-317,stairEnd)+.15);
  const flightSteps=Math.max(44,Math.round((flightY-level-.57)/.19));
  const stepCount=z=>z<stairStart?0:z<stairEnd?flightSteps:10;
  function terraceRow(point,t){
    const y=point[1]===stairStart||point[1]===stairEnd?flightY:
      stairAccessHeight(...point)??Math.max(riverDeckY-.3,groundHeight(...point)+.15);
    return {point:[point[0]+terraceWidth*t,point[1]],y:T.MathUtils.lerp(y,level+.57,t)};
  }
  function tread(a,b,c,d,finish){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(
      [a,b,c,d].flatMap(({point:[x,z],y})=>[x,y,z]),3));
    geometry.setIndex([0,2,1,0,3,2]);
    geometry.computeVertexNormals();
    mesh(geometry,finish,false);
  }
  function bankLip(point){
    const outer=[point[0]-1.65,point[1]];
    if(point[1]===stairStart||point[1]===stairEnd){
      return {point:outer,y:flightY};
    }
    const access=stairAccessHeight(...outer);
    return {point:outer,y:access===undefined?groundHeight(...outer)+.035:access-.045};
  }
  function terraceFooting(point){
    return Math.min(level-2,groundHeight(...point)-.65);
  }
  const jointMortar=material(0x57564a,{side:T.DoubleSide});
  function revetment(a,b){
    // A continuous backing shows through the joints between raised slabs.
    const sample=(u,v,lift=0)=>{
      const A=terraceRow(a,u),B=terraceRow(b,u);
      return {point:lerp(A.point,B.point,v),y:T.MathUtils.lerp(A.y,B.y,v)+lift};
    };
    // Follow the same bilinear slope as each tile, including changes in
    // crest height. A single diagonal across the whole bank cuts the tiles.
    for(let col=0;col<6;col++) for(let row=0;row<10;row++){
      const base=(i,j)=>sample((row+i)/10,(col+j)/6,-.035);
      tread(base(0,0),base(0,1),base(1,1),base(1,0),jointMortar);
      const lift=.075+.045*Math.sin(col*52+row*91+a[1]);
      const tile=(i,j)=>sample((row+i)/10,(col+j)/6,lift);
      const corners=[tile(.02,.02),tile(.02,.98),tile(.98,.98),tile(.98,.02)];
      tread(...corners,row>=7?concrete:wetConcrete);
      for(let k=0;k<4;k++){
        const p=corners[k],q=corners[(k+1)%4];
        panel(p.point,q.point,[p.y-lift-.05,q.y-lift-.05],[p.y,q.y],jointMortar);
      }
    }
  }
  for(let i=1;i<terraceCrest.length;i++){
    const a=terraceCrest[i-1],b=terraceCrest[i];
    const crestA=terraceRow(a,0),crestB=terraceRow(b,0);
    const lipA=bankLip(a),lipB=bankLip(b);
    tread(lipA,lipB,crestB,crestA,concrete);
    if(a[1]<=stairEnd&&b[1]>=stairStart){
      panel(lipA.point,lipB.point,[terraceFooting(lipA.point),terraceFooting(lipB.point)],
        [lipA.y,lipB.y],wetConcrete);
    }
    panel(a,b,[terraceFooting(a),terraceFooting(b)],[crestA.y,crestB.y],wetConcrete);
    const steps=stepCount(a[1]);
    if(!steps) revetment(a,b);
    if(a[1]>=stairEnd) railing(a,b,crestA.y,crestB.y,true);
    for(let j=0;j<steps;j++){
      const topA=terraceRow(a,j/steps),topB=terraceRow(b,j/steps);
      const nextA=terraceRow(a,(j+1)/steps),nextB=terraceRow(b,(j+1)/steps);
      tread(topA,topB,{...nextB,y:topB.y},{...nextA,y:topA.y},concrete);
      panel(nextA.point,nextB.point,[nextA.y,nextB.y],[topA.y,topB.y],steps===10?stained:concrete);
      // Close the exposed ends of the two different step profiles.
      if(a[1]===stairStart||a[1]===stairEnd){
        panel(topA.point,nextA.point,[nextA.y-.25,nextA.y-.25],[topA.y,topA.y],stained);
      }
    }
    const footA=terraceRow(a,1),footB=terraceRow(b,1);
    const edgeA=[footA.point[0]+landingWidth(a[1]),a[1]];
    const edgeB=[footB.point[0]+landingWidth(b[1]),b[1]];
    const lip=([x,z])=>({point:[x-1.65,z],y:level+.57});
    tread(footA,footB,lip(edgeB),lip(edgeA),sand);
    tread(lip(edgeA),lip(edgeB),{point:edgeB,y:level-.22},{point:edgeA,y:level-.22},sand);
    panel(edgeA,edgeB,[terraceFooting(edgeA),terraceFooting(edgeB)],[level-.22,level-.22],wetConcrete);
  }
  // Nepal's two pennants share one cutout so both faces cast the same silhouette.
  const cloth=document.createElement('canvas');
  cloth.width=512;
  cloth.height=624;
  const ink=cloth.getContext('2d');
  ink.fillStyle='#003893';
  ink.fill(new Path2D('M0 0 L512 329 H230 L512 624 H0 Z'));
  ink.fillStyle='#dc143c';
  ink.fill(new Path2D('M18 33 L450 311 H188 L470 606 H18 Z'));
  ink.fillStyle='#fff';
  function rays(x,y,n,inner,outer){
    ink.beginPath();
    for(let i=0;i<2*n;i++){
      const angle=Math.PI*i/n,r=i%2?inner:outer;
      ink.lineTo(x+r*Math.sin(angle),y-r*Math.cos(angle));
    }
    ink.fill();
  }
  rays(134,462,12,65,96);
  rays(134,239,16,39,58);
  ink.fill(new Path2D('M44 209 Q134 298 224 209 C207 322 61 322 44 209'));
  const map=new T.CanvasTexture(cloth);
  map.colorSpace=T.SRGBColorSpace;
  const flag=material(0xffffff,{map,side:T.DoubleSide,alphaTest:.45});
  const poleY=level+.57;
  strut([-292,poleY,37],[-292,poleY+2.65,37],.045,metal);
  const fabric=new T.PlaneGeometry(1,1,24,4);
  const {position,uv}=fabric.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const fold=.055*u*Math.sin(9*u+v);
    position.setXYZ(i,-292+.21*u+fold,poleY+2.61-1.12*(1-v)-.07*u*u,37+.89*u);
  }
  fabric.computeVertexNormals();
  mesh(fabric,flag).name='Nepal flag | boat landing';
  for(const z of [stairStart,stairEnd]){
    const crest=terraceRow([-317,z],0),toe=terraceRow([-317,z],1);
    strut([-317,crest.y+.16,z],[-301,toe.y+.16,z],.38,concrete);
    strut([-317,crest.y,z],[-317,crest.y+1.72,z],.36,stained);
  }
  for(const [point,direction] of [[terraceCrest[0],-1],[terraceCrest.at(-1),1]]){
    function tieToBank(a,b){
      const bankSide=({point:[x,z]})=>{
        const edge=[x,z+1.2*direction];
        return {point:edge,y:groundHeight(...edge)+.025};
      };
      tread(a,b,bankSide(b),bankSide(a),concrete);
      panel(a.point,b.point,[terraceFooting(a.point),terraceFooting(b.point)],[a.y,b.y],wetConcrete);
    }
    const steps=stepCount(point[1]);
    if(!steps) tieToBank(terraceRow(point,0),terraceRow(point,1));
    for(let j=0;j<steps;j++){
      const a=terraceRow(point,j/steps);
      const b=terraceRow(point,(j+1)/steps);
      tieToBank(a,{...b,y:a.y});
    }
    const foot=terraceRow(point,1);
    const edge=foot.point[0]+landingWidth(point[1]);
    const lip={point:[edge-1.65,point[1]],y:foot.y};
    tieToBank(foot,lip);
    tieToBank(lip,{point:[edge,point[1]],y:level-.22});
  }
  // Return the exposed end of the cut to the unmodified upstream bank.
  for(let x=-302;x< -266;x++){
    const bankEdge=u=>({point:[u,-10.04],y:groundHeight(u,-10.04)+.06});
    const submerged=u=>({point:[u,-6.8],y:level-.48});
    tread(bankEdge(x),bankEdge(x+1),submerged(x+1),submerged(x),sand);
  }
  for(const [a,b] of [[mouth,riverFace[0]],[riverFace.at(-1),riverEnd]]){
    const [x,z]=lerp(a,b,.5);
    const top=Math.max(riverDeckY,groundHeight(x,z)+.1);
    beam(a,b,(top+level-2)/2,1.9,top-level+2,concrete);
  }

  // Continue the gate deck with a stained retaining face, a narrow cap
  // and a graded earthen shoulder behind it. Sample the same slope on foot.
  const wingTop=riverDeckY+.025,base=level-2.1;
  const toeX=wingTip[0]-3,toeZ=wingTip[1]+returnRun;
  const toeY=groundHeight(toeX,toeZ)-.2;
  const toeBackY=groundHeight(toeX-wingWidth,toeZ)-.2;
  const wallSteps=24,returnSteps=12,columns=40;
  const rows=[],positions=[],slopeUV=[],indices=[];
  // Use shared vertices and the valley's world-aligned material. Roll the
  // shoulder into the native triangles before the outer edge of the grid.
  for(let i=0;i<=wallSteps+returnSteps;i++){
    const t=Math.max(0,(i-wallSteps)/returnSteps);
    const z=t>0?wingTip[1]+returnRun*t:wingRoot[1]+wingRun*i/wallSteps;
    const edge=t>0?wingTip[0]-3*t:wingX(z);
    const front={point:[edge,z],y:T.MathUtils.lerp(wingTop,toeY,t)};
    const back={point:[edge-wingWidth,z],y:T.MathUtils.lerp(wingTop,toeBackY,t)};
    const row=[front,back];
    // Span the depression behind the wall instead of following its floor.
    const width=35+1.7*Math.sin(z*.26)+1.2*Math.cos(z*.47)-7*t;
    const inland=Math.min(wingTop,groundHeight(back.point[0]-width,z));
    for(let j=0;j<=columns;j++){
      const x=back.point[0]-j;
      const ground=groundHeight(x,z);
      const fade=T.MathUtils.smoothstep(j,0,width);
      const taper=T.MathUtils.smoothstep(t,.12,1)*T.MathUtils.smoothstep(j,0,9);
      const shoulder=T.MathUtils.lerp(back.y,inland,fade);
      const feather=T.MathUtils.smoothstep(j/width,.42,1);
      const y=T.MathUtils.lerp(shoulder,ground-.18,feather+(1-feather)*taper);
      if(j) row.push({point:[x,z],y});
      positions.push(x,y,z);
      slopeUV.push(...terrainUV(x,z));
      if(i&&j){
        const d=i*(columns+1)+j,a=d-columns-2;
        indices.push(a,a+1,d,a,d,d-1);
      }
    }
    if(i){
      const [prev,inner]=rows[i-1];
      panel(prev.point,front.point,[base,base],[prev.y,front.y],stained);
      tread(prev,inner,back,front,t>0?stained:concrete);
      if(!t) beam(prev.point,front.point,wingTop-.16,.35,.32,concrete);
    }
    rows.push(row);
  }
  const slope=new T.BufferGeometry();
  slope.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  slope.setAttribute('uv',new T.Float32BufferAttribute(slopeUV,2));
  slope.setIndex(indices);
  slope.computeVertexNormals();
  railing(wingRoot,wingTip,wingTop);
  function wingHeight(x,z){
    if(z<wingRoot[1]||z>toeZ) return null;
    const index=z<wingTip[1]?(z-wingRoot[1])/wingRun*wallSteps:
      wallSteps+(z-wingTip[1])/returnRun*returnSteps;
    const i=Math.min(rows.length-2,Math.floor(index));
    const a=rows[i],b=rows[i+1],t=index-i;
    const inset=T.MathUtils.lerp(a[0].point[0],b[0].point[0],t)-x;
    if(inset<0||inset>wingWidth+columns) return null;
    const j=inset<wingWidth?0:Math.min(columns,1+Math.floor(inset-wingWidth));
    const u=j===0?inset/wingWidth:inset-wingWidth-j+1;
    const y=u>t ? (1-u)*a[j].y+(u-t)*a[j+1].y+t*b[j+1].y
      : (1-t)*a[j].y+(t-u)*b[j].y+u*b[j+1].y;
    return Math.max(groundHeight(x,z),y);
  }

  // The mapped narrow strip separates the approach and regulator basins.
  // Vertical bay and deck details are estimated from published intake photos.
  const middleWest=lerp(gateWest,rearWest,.5),middleEast=lerp(gateEast,rearEast,.5);
  const bays=8, deckY=level+7.1;
  const lineLength=Math.hypot(middleEast[0]-middleWest[0],middleEast[1]-middleWest[1]);
  beam(middleWest,middleEast,deckY,6.3,.65,deck);
  beam(middleWest,middleEast,level-1.1,6.3,.9,wetConcrete);
  for(let i=0;i<=bays;i++){
    const t=i/bays;
    beam(lerp(gateWest,gateEast,t),lerp(rearWest,rearEast,t),level+2.8,.66,8.2,concrete);
  }
  for(let i=0;i<bays;i++){
    const t=(i+.5)/bays;
    const p=lerp(gateWest,gateEast,t);
    const a=lerp(gateWest,gateEast,(i+.15)/bays);
    const b=lerp(gateWest,gateEast,(i+.85)/bays);
    beam(a,b,level+3.15,.32,3.5,gate);
    for(let rib=0;rib<4;rib++) beam(a,b,level+1.57+rib*.88,.47,.11,metal);
    const spindle=mesh(new T.BoxGeometry(.12,4.6,.12),metal);
    spindle.position.set(p[0],level+6.4,p[1]);
    // Support the hoist on a steel yoke tied into the deck.
    for(const u of [-.12,.12]){
      const [x,z]=lerp(gateWest,gateEast,t+u/bays);
      strut([x,deckY+.26,z],[x,deckY+1.4,z],.115,track);
    }
    beam(lerp(gateWest,gateEast,t-.16/bays),lerp(gateWest,gateEast,t+.16/bays),deckY+1.36,.48,.14,metal);
    const actuator=mesh(new T.BoxGeometry(.46,.46,.46),yellow);
    actuator.position.set(p[0],deckY+1.6,p[1]);
  }
  const rearPoint=(t,d)=>{
    const [x,z]=lerp(middleWest,middleEast,t);
    return [x-(d-3.15)*(middleEast[1]-middleWest[1])/lineLength,
      z+(d-3.15)*(middleEast[0]-middleWest[0])/lineLength];
  };
  for(const d of [1,5.3]) beam(rearPoint(0,d),rearPoint(1,d),deckY+.39,.15,.13,track);
  portal(rearPoint,deckY+.325,.84,1.28/lineLength,1,5.3,4.2);
  for(const d of [.26,6.04]) railing(rearPoint(0,d),rearPoint(1,d),deckY+.325);
  // Deep concrete abutments join the gate deck back into the higher banks.
  for(const [a,b] of [[gateWest,rearWest],[gateEast,rearEast]]){
    const [x,z]=lerp(a,b,.5);
    const cap=Math.max(deckY+.36,groundHeight(x,z)+.18);
    beam(a,b,(cap+level-2)/2,2.5,cap-level+2,concrete);
  }
  // Bake the fixed headworks in group space before adding the long canal.
  // Keep separate batches for each finish and shadow setting.
  const batches=new Map();
  for(const object of [...group.children]){
    // The cloth needs UVs, which the static concrete batches discard.
    if(object.material===flag) continue;
    if(!object.isMesh||object.material.transparent||!object.geometry.index) continue;
    const key=object.material.id+':'+object.castShadow;
    if(!batches.has(key)) batches.set(key,{surface:object.material,shadow:object.castShadow,
      positions:[],normals:[],indices:[]});
    const {positions,normals,indices}=batches.get(key);
    object.updateMatrix();
    const geometry=object.geometry.applyMatrix4(object.matrix);
    const base=positions.length/3;
    positions.push(...geometry.attributes.position.array);
    normals.push(...geometry.attributes.normal.array);
    for(const i of geometry.index.array) indices.push(i+base);
    group.remove(object);
    geometry.dispose();
  }
  for(const {surface,shadow,positions,normals,indices} of batches.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setIndex(indices);
    mesh(geometry,surface,shadow);
  }
  // Keep terrain UVs out of the concrete batching pass.
  mesh(slope,terrain,false);
  // Figure 5 in the 2016 hydraulic study puts the conveyance level about
  // 1.35 m below the river boundary. The change is inside the covered reach.
  // Separate finishes keep the gate deck and public stairs light.
  const canalConcrete=finish(material(0x777873,{side:T.DoubleSide}),'concrete');
  const canalToe=finish(material(0x525952,{side:T.DoubleSide}),'concrete');
  buildMainCanal({group,verge,terrainUV,level:level-1.35,groundHeight,concrete:canalConcrete,wetConcrete:canalToe,clock});
  function stairHeight(x,z){
    if(z<terraceCrest[0][1]||z>terraceCrest.at(-1)[1]) return null;
    const end=terraceCrest.findIndex((point,i)=>i>0&&point[1]>=z);
    const a=terraceCrest[end-1],b=terraceCrest[end];
    const t=(z-a[1])/(b[1]-a[1]);
    const distance=x-T.MathUtils.lerp(a[0],b[0],t);
    const reach=T.MathUtils.lerp(landingWidth(a[1]),landingWidth(b[1]),t);
    if(distance<0){
      if(distance< -1.65) return null;
      const entry=T.MathUtils.lerp(bankLip(a).y,bankLip(b).y,t);
      const crest=T.MathUtils.lerp(terraceRow(a,0).y,terraceRow(b,0).y,t);
      return T.MathUtils.lerp(crest,entry,-distance/1.65);
    }
    const fromEdge=terraceWidth+reach-distance;
    if(fromEdge<0) return null;
    if(fromEdge<1.65) return level-.22+.79*fromEdge/1.65;
    const steps=stepCount(a[1]),u=Math.min(1,distance/terraceWidth);
    const tread=steps?Math.floor(u*steps)/steps:u;
    return T.MathUtils.lerp(terraceRow(a,tread).y,terraceRow(b,tread).y,t);
  }
  return {contains,inForebay,footprintShader,stairHeight,wingHeight};
}
