import * as T from 'three';

const profile=new T.Shape().moveTo(-.40,-.40).lineTo(.40,-.40)
  .lineTo(.40,.40).lineTo(-.40,.40).closePath();
export const roundedPanel=new T.ExtrudeGeometry(profile,{
  depth:.8,steps:1,bevelEnabled:true,bevelThickness:.1,bevelSize:.1,bevelSegments:3
}).translate(0,0,-.4);

// Each station specifies depth, half-width, lower edge and upper edge.
export function vehicleShell(stations,glazed=false){
  const positions=[],indices=[],glass=[];
  const sides=16;
  stations.forEach(([z,width,bottom,top])=>{
    for(let i=0;i<sides;i++){
      const angle=i*2*Math.PI/sides;
      const x=Math.cos(angle),y=Math.sin(angle);
      const rounded=n=>Math.sign(n)*Math.abs(n)**.47;
      positions.push(width*rounded(x),(top+bottom)/2+(top-bottom)*rounded(y)/2,z);
    }
  });
  for(let row=0;row<stations.length-1;row++){
    for(let i=0;i<sides;i++){
      const a=row*sides+i,b=row*sides+(i+1)%sides,c=a+sides,d=b+sides;
      const sideWindow=i<=2||(i>=5&&i<=7);
      const windshield=(row===0||row>=(glazed.frontScreen??stations.length-2))&&i<8;
      const target=glazed&&row!==glazed.pillar&&(sideWindow||windshield)?glass:indices;
      target.push(a,b,c,b,d,c);
    }
  }
  const end=(stations.length-1)*sides;
  for(let i=1;i<sides-1;i++){
    indices.push(0,i+1,i,end,end+i,end+i+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices.concat(glass));
  if(glass.length){
    geometry.addGroup(0,indices.length,0);
    geometry.addGroup(indices.length,glass.length,1);
  }
  geometry.computeVertexNormals();
  return geometry;
}
