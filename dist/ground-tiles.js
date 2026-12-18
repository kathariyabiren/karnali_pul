import * as T from 'three';

// Split only the index list. Rendering and walking use the exact same
// vertices, including normals and UVs across tile boundaries.
export function addGroundTiles(scene,source,size){
  const {attributes,index}=source.geometry;
  const p=attributes.position,tiles=new Map(),point=new T.Vector3();
  for(let i=0;i<index.count;i+=3){
    const first=index.getX(i);
    const key=Math.floor(p.getX(first)/size)+','+Math.floor(p.getZ(first)/size);
    let tile=tiles.get(key);
    if(!tile){
      tile={indices:[],bounds:new T.Box3()};
      tiles.set(key,tile);
    }
    for(let j=i;j<i+3;j++){
      const vertex=index.getX(j);
      tile.indices.push(vertex);
      tile.bounds.expandByPoint(point.fromBufferAttribute(p,vertex));
    }
  }
  for(const {indices,bounds} of tiles.values()){
    const geometry=new T.BufferGeometry();
    for(const [name,buffer] of Object.entries(attributes)) geometry.setAttribute(name,buffer);
    geometry.setIndex(indices);
    geometry.boundingBox=bounds;
    geometry.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(geometry,source.material);
    mesh.name=source.name;
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
}
