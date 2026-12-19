import * as T from 'three';

// Native one-pixel lines switch abruptly between neighbouring pixels.
// Draw a narrow ribbon with continuous subpixel coverage instead.
export function cableMesh(points,color){
  const positions=[],opposite=[],side=[],indices=[];
  for(let i=0;i<points.length;i+=2){
    const a=points[i],b=points[i+1],j=side.length;
    positions.push(...a,...a,...b,...b);
    opposite.push(...b,...b,...a,...a);
    side.push(-1,1,1,-1);
    indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('opposite',new T.Float32BufferAttribute(opposite,3));
  geometry.setAttribute('sideSign',new T.Float32BufferAttribute(side,1));
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,depthWrite:false});
  material.forceSinglePass=true;
  const viewport=new T.Vector4();
  material.onBeforeCompile=shader=>{
    shader.uniforms.wireViewport={value:viewport};
    shader.vertexShader=`
      attribute vec3 opposite;
      attribute float sideSign;
      uniform vec4 wireViewport;
      varying float wireEdge;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 other=projectionMatrix*modelViewMatrix*vec4(opposite,1.);
      vec2 delta=(other.xy*gl_Position.w-gl_Position.xy*other.w)*wireViewport.zw;
      vec2 normal2D=vec2(-delta.y,delta.x)/max(.00001,length(delta));
      gl_Position.xy+=sideSign*normal2D*2.4*gl_Position.w/wireViewport.zw;
      wireEdge=sideSign*gl_Position.w;`);
    shader.fragmentShader='varying float wireEdge;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      float coverage=1.-smoothstep(0.,1.,abs(wireEdge*gl_FragCoord.w));
      diffuseColor.a*=.47*coverage*(1.-.82*smoothstep(65.,420.,1./gl_FragCoord.w));
      #include <opaque_fragment>`);
  };
  const mesh=new T.Mesh(geometry,material);
  mesh.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
  return mesh;
}

// Resolve very narrow, high-contrast details after MSAA. Read the finished
// display colours once, without retaining previous frames or blurring the HUD.
export function flightFilter(renderer){
  const size=new T.Vector2();
  const source={value:null},pixel={value:new T.Vector2()};
  const material=new T.ShaderMaterial({
    uniforms:{source,pixel},depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`void main(){gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D source;
      uniform vec2 pixel;
      float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){
        vec2 uv=gl_FragCoord.xy*pixel;
        vec3 c=texture2D(source,uv).rgb;
        vec3 n=texture2D(source,uv+vec2(0.,pixel.y)).rgb;
        vec3 s=texture2D(source,uv-vec2(0.,pixel.y)).rgb;
        vec3 e=texture2D(source,uv+vec2(pixel.x,0.)).rgb;
        vec3 w=texture2D(source,uv-vec2(pixel.x,0.)).rgb;
        vec3 mean=(n+s+e+w)*.25;
        float contrast=abs(luma(c-mean));
        // Opposing samples agree on either side of a subpixel feature.
        // Reduce the effect at genuine boundaries between broad surfaces.
        float edge=max(abs(luma(n-s)),abs(luma(e-w)));
        float weight=smoothstep(.018,.11,contrast)*(.58-.35*smoothstep(.05,.24,edge));
        gl_FragColor=vec4(mix(c,mean,weight),1.);
      }`
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  return ()=>{
    renderer.getDrawingBufferSize(size);
    if(size.x<2||size.y<2) return;
    if(source.value?.image.width!==size.x||source.value.image.height!==size.y){
      source.value?.dispose();
      source.value=new T.FramebufferTexture(size.x,size.y);
      pixel.value.set(1/size.x,1/size.y);
    }
    renderer.copyFramebufferToTexture(source.value);
    renderer.render(quad,camera);
  };
}
