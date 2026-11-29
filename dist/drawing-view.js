import * as T from 'three';
import {drawingViews} from './drawing-registration.js';

export function showDrawingView({scene,bridge,renderer,view,deck,deckSurface,grade,deckWidth,bottomChord}){
  document.body.classList.add('drawing-view');
  const drawingCamera=new T.OrthographicCamera();
  drawingCamera.near=.1;
  drawingCamera.far=800;
  const slice=(low,high)=>[
    new T.Plane(new T.Vector3(1,0,0),-low),
    new T.Plane(new T.Vector3(-1,0,0),high)
  ];
  const cameras={
    tower:{datum:deck,from:[-200,0,0],target:[0,0,0],clip:slice(-6.8,6.8)},
    profile:{datum:deck,from:[0,0,200],target:[0,0,0],clip:slice(-27,27)},
    deck:{datum:grade(-150),from:[-180,0,0],target:[-150,0,0],clip:slice(-150.45,-149.55)},
    anchor:{datum:grade(165)+bottomChord,from:[165,0,60],target:[165,0,0],clip:slice(157,175.5)}
  };
  const shot=cameras[view]??cameras.tower;
  const {width,height,u,v,pixelsPerMetre}=drawingViews[view]??drawingViews.tower;
  for(const item of [...scene.children]){
    if(item!==bridge && item.isMesh) item.visible=false;
  }
  scene.fog=null;
  scene.background=new T.Color(0xe8eee9);
  renderer.shadowMap.enabled=false;
  renderer.clippingPlanes=shot.clip;
  for(const light of scene.children.filter(child=>child.isDirectionalLight)){
    light.position.set(-100,150,100);
  }

  if(view==='deck'){
    // Close the exposed slab section at the cut plane.
    const shape=new T.Shape();
    const x=-150.43;
    const edge=deckWidth/2;
    const crown=deckSurface(x,0), shoulder=deckSurface(x,edge);
    shape.moveTo(-edge,shoulder);
    shape.lineTo(0,crown);
    shape.lineTo(edge,shoulder);
    shape.lineTo(edge,shoulder-.225);
    shape.lineTo(0,crown-.225);
    shape.lineTo(-edge,shoulder-.225);
    shape.closePath();
    const cap=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshStandardMaterial({color:0x9e9a86,side:T.DoubleSide}));
    cap.rotation.y=Math.PI/2;
    cap.position.x=x;
    bridge.add(cap);
  }
  drawingCamera.position.set(...shot.from);
  drawingCamera.position.y=shot.datum;
  drawingCamera.lookAt(shot.target[0],shot.datum,shot.target[2]);
  drawingCamera.left=-u/pixelsPerMetre;
  drawingCamera.right=(width-u)/pixelsPerMetre;
  drawingCamera.top=v/pixelsPerMetre;
  drawingCamera.bottom=(v-height)/pixelsPerMetre;
  drawingCamera.updateProjectionMatrix();

  function draw(){
    renderer.setSize(innerWidth,innerHeight);
    renderer.render(scene,drawingCamera);
  }
  draw();
  window.addEventListener('resize',draw);
}
