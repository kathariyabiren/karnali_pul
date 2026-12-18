import {finish} from './surface-detail.js';
import * as T from 'three';
import {buildMainCanal,openCanalOutlines} from './main-canal.js?v=valley-detail';

// OpenStreetMap ways 506335408–506335411 in bridge-local metres.
const mouth=[-315.75,80.04], riverEnd=[-303.29,165.12];
const northBank=[mouth,[-326.64,86.32],[-357.53,108.14],[-378.14,137.65],[-395.89,170.24]];
const gateWest=northBank.at(-1), gateEast=[-355.39,183.10];
const rearWest=[-396.82,176.30], rearEast=[-357.44,189.88];
const eastBank=[gateEast,[-358.53,178.35],[-355.73,171.80],[-349.52,165.77],[-339.72,164.30],riverEnd];
const basinBack=[rearWest,[-398.64,187.34],[-393.26,216.82],[-378.73,222.00],[-374.91,221.78],[-359.73,192.34],rearEast];
const riverFace=[[-302.82,78.44],[-299.68,93.12],[-295.47,119.10],[-288,163.18]];
const bankIntake=[mouth,...riverFace,riverEnd];
const outline=[...northBank,...basinBack,...eastBank,...riverFace.slice().reverse()];

const terraceCrest=[[-317,14],[-315,28],[-314.084,42.65],[-314,44],[-313.762,45.35],[-311,61],[-306,77.5]];
const terraceWidth=16, landingWidth=6;
const terraceOutline=[...terraceCrest,...terraceCrest.slice().reverse()
  .map(([x,z])=>[x+terraceWidth+landingWidth,z])];

function insideOutline(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,az]=polygon[i], [bx,bz]=polygon[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
  }
  return inside;
}

function contains(x,z){
  if(x< -1180||x> -284||z<14||z>3040) return false;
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
        p.x<${ax.toFixed(2)}+(p.y-${az.toFixed(2)})*${((bx-ax)/(bz-az)).toFixed(7)}) inside=!inside;`;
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
const footprintShader=polygonShader('inIntake',outline);
const intakeCutShader=polygonShader('cutIntake',insetOutline(outline,.58));
const terraceShader=polygonShader('inTerrace',insetOutline(terraceOutline,.68));
const canalShader=openCanalOutlines.map((points,index)=>polygonShader('inCanal'+index,insetOutline(points,.75))).join('\n');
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
        ${terraceShader}
        ${canalShader}`)
      .replace('#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\nif(cutIntake(vIntakePosition)||inTerrace(vIntakePosition)||${canalCuts}) discard;`);
  };
}

export function createIrrigationIntake({scene,terrain,groundHeight,riverLevel,clock,terrainUV,stairAccessHeight}){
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
  function lining(points){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      const sections=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/5);
      for(let j=0;j<sections;j++){
        const start=lerp(a,b,j/sections),end=lerp(a,b,(j+1)/sections);
        const top=[start,end].map(p=>Math.max(level+2,groundHeight(...p)+.16));
        const outlet=start[1]>218&&end[1]>218&&Math.min(start[0],end[0])>-384
          &&Math.max(start[0],end[0])<-373;
        const footing=outlet?level+.65:level-2.3;
        panel(start,end,[footing,footing],top,concrete);
        if(!outlet) panel(start,end,[level-.33,level-.33],[level+.42,level+.42],wetConcrete);
        beam(start,end,Math.min(...top)-.13,.52,.3,deck);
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
    for(const rail of [.47,.98]) beam(a,b,riverDeckY+rail,.09,.09,metal);
  }
  for(let i=0;i<=intakeBays;i++){
    const t=i/intakeBays;
    const [x,z]=riverPoint(t);
    const pier=mesh(new T.BoxGeometry(2.8,9.3,1.05),concrete);
    pier.rotation.y=.17;
    pier.position.set(x-.45,riverDeckY-4.65,z);
    const railPost=mesh(new T.BoxGeometry(.09,1.06,.09),metal);
    railPost.position.set(x,riverDeckY+.51,z);
  }
  for(let i=0;i<intakeBays;i++){
    const edgeA=riverPoint((i+.12)/intakeBays),edgeB=riverPoint((i+.88)/intakeBays);
    const a=[edgeA[0]-.9,edgeA[1]],b=[edgeB[0]-.9,edgeB[1]];
    // Recess the steel leaves behind the concrete piers.
    beam(a,b,level+3.15,.52,5.3,gate);
    for(const y of [level+1.38,level+3.12,level+4.86]) beam(a,b,y,.72,.13,metal);
    const [x,z]=lerp(a,b,.5);
    const hoist=mesh(new T.BoxGeometry(.48,.34,.61),metal);
    hoist.position.set(x,riverDeckY+.22,z);
  }
  // Aerial reference: yellow lifting gantry over the primary gate deck.
  const yellow=material(0xc5a349,{metalness:.36,roughness:.63});
  const [gantryX,gantryZ]=riverPoint(.57);
  const gantryTop=riverDeckY+5.3;
  for(const z of [gantryZ-1.65,gantryZ+1.65]){
    for(const x of [gantryX-1.4,gantryX-7.2]){
      const leg=mesh(new T.BoxGeometry(.28,gantryTop-riverDeckY,.28),yellow);
      leg.position.set(x,(gantryTop+riverDeckY)/2,z);
      beam([x-.48,z],[x+.48,z],riverDeckY+.13,.55,.24,metal);
    }
    beam([gantryX-7.5,z],[gantryX-1.1,z],gantryTop,.31,.35,yellow);
  }
  beam([gantryX-4.4,gantryZ-1.65],[gantryX-4.4,gantryZ+1.65],gantryTop,.43,.43,metal);

  // Broad concrete steps and a low landing run from the headworks toward
  // the west abutment. Fit the upper edge to the existing bank elevations.
  const steps=10;
  function terraceRow(point,t){
    const y=stairAccessHeight(...point)??Math.max(riverDeckY-.3,groundHeight(...point)+.15);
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
    const access=stairAccessHeight(...outer);
    return {point:outer,y:access===undefined?groundHeight(...outer)+.035:access-.045};
  }
  function terraceFooting(point){
    return Math.min(level-2,groundHeight(...point)-.65);
  }
  for(let i=1;i<terraceCrest.length;i++){
    const a=terraceCrest[i-1],b=terraceCrest[i];
    const crestA=terraceRow(a,0),crestB=terraceRow(b,0);
    tread(bankLip(a),bankLip(b),crestB,crestA,concrete);
    panel(a,b,[terraceFooting(a),terraceFooting(b)],[crestA.y,crestB.y],wetConcrete);
    for(let j=0;j<steps;j++){
      const topA=terraceRow(a,j/steps),topB=terraceRow(b,j/steps);
      const nextA=terraceRow(a,(j+1)/steps),nextB=terraceRow(b,(j+1)/steps);
      tread(topA,topB,{...nextB,y:topB.y},{...nextA,y:topA.y},concrete);
      panel(nextA.point,nextB.point,[nextA.y,nextB.y],[topA.y,topB.y],wetConcrete);
    }
    const footA=terraceRow(a,1),footB=terraceRow(b,1);
    const edgeA=[footA.point[0]+landingWidth,a[1]];
    const edgeB=[footB.point[0]+landingWidth,b[1]];
    tread(footA,footB,{point:edgeB,y:footB.y},{point:edgeA,y:footA.y},concrete);
    panel(edgeA,edgeB,[terraceFooting(edgeA),terraceFooting(edgeB)],[footA.y,footB.y],wetConcrete);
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
    for(let j=0;j<steps;j++){
      const a=terraceRow(point,j/steps);
      const b=terraceRow(point,(j+1)/steps);
      tieToBank(a,{...b,y:a.y});
    }
    const foot=terraceRow(point,1);
    tieToBank(foot,{point:[foot.point[0]+landingWidth,point[1]],y:foot.y});
  }
  for(const [a,b] of [[mouth,riverFace[0]],[riverFace.at(-1),riverEnd]]){
    const [x,z]=lerp(a,b,.5);
    const top=Math.max(riverDeckY,groundHeight(x,z)+.1);
    beam(a,b,(top+level-2)/2,1.9,top-level+2,concrete);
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
    const actuator=mesh(new T.BoxGeometry(.46,.46,.46),metal);
    actuator.position.set(p[0],deckY+1.6,p[1]);
  }
  for(const [a,b] of [[gateWest,gateEast],[rearWest,rearEast]]){
    for(const height of [.58,1.11]) beam(a,b,deckY+height,.07,.07,metal);
    const posts=Math.ceil(lineLength/2.25);
    for(let i=0;i<=posts;i++){
      const [x,z]=lerp(a,b,i/posts);
      const post=mesh(new T.BoxGeometry(.08,1.18,.08),metal);
      post.position.set(x,deckY+.62,z);
    }
  }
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
  // Figure 5 in the 2016 hydraulic study puts the conveyance level about
  // 1.35 m below the river boundary. The change is inside the covered reach.
  buildMainCanal({group,level:level-1.35,groundHeight,concrete,wetConcrete,clock,
    terrainMap:terrain.map,terrainUV});
  function stairHeight(x,z){
    if(z<terraceCrest[0][1]||z>terraceCrest.at(-1)[1]) return null;
    const end=terraceCrest.findIndex((point,i)=>i>0&&point[1]>=z);
    const a=terraceCrest[end-1],b=terraceCrest[end];
    const t=(z-a[1])/(b[1]-a[1]);
    const distance=x-T.MathUtils.lerp(a[0],b[0],t);
    if(distance<0||distance>terraceWidth+landingWidth) return null;
    const tread=Math.min(steps,Math.floor(distance/terraceWidth*steps))/steps;
    return T.MathUtils.lerp(terraceRow(a,tread).y,terraceRow(b,tread).y,t);
  }
  return {contains,footprintShader,stairHeight};
}
