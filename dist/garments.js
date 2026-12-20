import * as T from 'three';

// Keep the UV seam at the back. Average its two normals after shaping the
// fabric so the weave can wrap without putting a hard crease down the back.
export function garment(rows,segments,shape){
  const mesh=new T.LatheGeometry(rows.map(([r,h])=>new T.Vector2(r,h)),segments,-Math.PI);
  const {position,uv}=mesh.attributes;
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),angle=2*Math.PI*(uv.getX(i)-.5);
    const [radius,dy,depth]=shape(angle,y);
    position.setXYZ(i,position.getX(i)*radius,y+dy,position.getZ(i)*radius*depth);
    uv.setY(i,(y-rows[0][1])/(rows.at(-1)[1]-rows[0][1]));
  }
  mesh.computeVertexNormals();
  const n=mesh.attributes.normal,a=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<rows.length;i++){
    const j=i+segments*rows.length;
    a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,j)).normalize();
    n.setXYZ(i,a.x,a.y,a.z);
    n.setXYZ(j,a.x,a.y,a.z);
  }
  return mesh;
}

export const shirtBody=garment([
  [.38,-.50],[.46,-.49],[.47,-.46],[.45,-.40],[.465,-.35],[.44,-.30],
  [.44,-.20],[.46,-.06],[.485,.09],[.49,.21],[.47,.32],[.40,.40],[.19,.475],[0,.48]
],28,(a,y)=>{
  const hem=1-T.MathUtils.smoothstep(y,-.49,.23);
  const fold=Math.cos(a*8+y*3)+.55*Math.sin(a*13-4*y);
  return [1+fold*(.009+.032*hem),hem*.021*Math.sin(3*a+5*y),1];
});
export const lowerLeg=garment([
  [.34,-.50],[.405,-.47],[.41,-.43],[.36,-.37],[.39,-.32],
  [.37,-.26],[.42,-.08],[.45,.11],[.42,.31],[.45,.4],[.36,.49],[0,.5]
],12,(a,y)=>[1+.036*Math.cos(a*5+y*2),.024*Math.sin(a*2+y*5),1]);

// Mipmapped textile designs, shared by outfit rather than by pedestrian.
// Plackets, pockets and seams follow the body, with no floating decals.
const fabrics=new Map();
export function textile(name){
  if(fabrics.has(name)) return fabrics.get(name);
  const cloth=document.createElement('canvas');
  cloth.width=512;cloth.height=512;
  const c=cloth.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,512,512);
  function line(color,width,...points){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.stroke();
  }
  const sleeve=name.endsWith('-sleeve');
  const design=name.split('-')[0];
  if(design==='check'||design==='stripe'){
    for(let x=0;x<=512;x+=32){
      line('#24263238',9,[x,0],[x,512]);
      line('#37223477',1.5,[x+8,0],[x+8,512]);
    }
    if(design==='check')for(let y=0;y<=512;y+=64){
      line('#23354840',16,[0,y],[512,y]);
      line('#30283470',3,[0,y+15],[512,y+15]);
    }
  }
  if(!sleeve&&(name==='check'||name==='stripe'||name==='plain')){
    line('#1714205c',2,[249,70],[249,503]);
    line('#31262f70',2,[263,70],[263,503]);
    line('#2c1c244c',3,[0,498],[512,498]);
    line('#31212685',2,[281,146],[281,237],[305,253],[330,237],[330,146],[281,146]);
    line('#31212664',5,[281,155],[330,155]);
    for(let y=99;y<485;y+=72){
      c.fillStyle='#342e35';c.beginPath();c.ellipse(256,y,3.3,6,0,0,2*Math.PI);c.fill();
      c.fillStyle='#f0e5cc';c.beginPath();c.ellipse(255.5,y-1.3,2.35,4,0,0,2*Math.PI);c.fill();
    }
  }else if(name==='daura'){
    line('#665742aa',5,[239,43],[311,155],[323,506]);
    line('#66574275',1.5,[245,43],[317,155],[329,506]);
    for(const y of [155,274,385]){
      const x=311+(y-155)*.034;
      line('#625341b0',5,[x-7,y-5],[x+15,y+6],[x+5,y+25]);
    }
  }else if(!sleeve){
    for(let y=0;y<512;y+=32)for(let x=(y%64?16:0);x<512;x+=32){
      line('#4c203969',2,[x-4,y],[x,y-6],[x+4,y],[x,y+6],[x-4,y]);
      c.fillStyle='#85483966';c.fillRect(x-1,y-2,2,4);
    }
    if(name==='tunic'){
      for(const x of [244,268])line('#3d1a29b0',5,[x,22],[x,171],[256,192]);
    }
    for(const y of [466,475,501])line('#491829aa',3,[0,y],[512,y]);
  }
  const map=new T.CanvasTexture(cloth);
  map.colorSpace=T.SRGBColorSpace;
  if(sleeve) map.repeat.set(.36,.55);
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=4;
  fabrics.set(name,map);
  return map;
}

// Sweep elliptical sections from wrist to palm and along each digit.
// Local +Z is the thumb side, with fingers curling towards the body.
function makeHand(side,gripping){
  const vertices=[],faces=[],steps=7;
  function sweep(rows){
    const base=vertices.length/3;
    rows.forEach(([x,y,z,r,w],i)=>{
      const prev=rows[Math.max(0,i-1)],next=rows[Math.min(rows.length-1,i+1)];
      const angle=Math.atan2(next[0]-prev[0],prev[1]-next[1]);
      for(let j=0;j<steps;j++){
        const a=2*Math.PI*j/steps,t=r*Math.cos(a);
        vertices.push(side*(x+t*Math.cos(angle)),y+t*Math.sin(angle),z+w*Math.sin(a));
        if(!i) continue;
        const k=base+i*steps+j,l=base+i*steps+(j+1)%steps;
        if(side>0) faces.push(k-steps,l-steps,k,k,l-steps,l);
        else faces.push(k-steps,k,l-steps,k,l,l-steps);
      }
    });
  }
  sweep([[0,.024,0,.019,.023],[0,0,0,.022,.027],[.001,-.026,0,.023,.037],
    [.002,-.059,0,.018,.042],[0,-.077,0,.014,.038],[0,-.084,0,.001,.004]]);
  for(let i=0;i<4;i++){
    const z=.028-i*.0185,l=[.067,.074,.069,.055][i],bend=gripping?1.85:.28+.08*i;
    const rows=[];
    for(const [t,r] of [[0,.010],[.27,.0096],[.55,.009],[.85,.0077],[.96,.006],[1,0]]){
      const angle=t*bend;
      rows.push([-.003-l*t*Math.sin(angle)*.72,-.066-l*t*Math.cos(angle*.87),z*(1+t*.07),r,r]);
    }
    sweep(rows);
  }
  sweep([[0,-.014,.018,.014,.016],[-.01,-.036,.033,.013,.014],
    [-.019,-.054,.04,.011,.011],[-.024,-.069,gripping?.025:.038,.009,.01],[-.025,-.076,gripping?.021:.037,0,0]]);
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  mesh.setIndex(faces);
  mesh.computeVertexNormals();
  return mesh;
}
export const hands=[makeHand(-1,false),makeHand(1,false),makeHand(-1,true),makeHand(1,true)];
