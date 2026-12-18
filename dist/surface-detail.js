import * as T from 'three';

// A tileable, mipmapped field shared by stone, paint, fabric and terrain.
// Pack broad weathering, fine aggregate and pores into separate channels.
function makeField(){
  const size=512;
  const pixels=new Uint8Array(size*size*4);
  let seed=715;
  function sample(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const layer=new Float32Array(size*size);
  for(let cells=4;cells<=size;cells*=2){
    const lattice=Float32Array.from({length:cells*cells},sample);
    const mask=cells-1;
    for(let row=0;row<size;row++){
      const y=row*cells/size,j=Math.floor(y),fy=y-j;
      const a=j*cells,b=((j+1)&mask)*cells;
      for(let col=0;col<size;col++){
        const x=col*cells/size,i=Math.floor(x),next=(i+1)&mask;
        const u=x-i,v=fy*fy*(3-2*fy);
        const f=u*u*(3-2*u);
        const low=lattice[a+i]*(1-f)+lattice[a+next]*f;
        const high=lattice[b+i]*(1-f)+lattice[b+next]*f;
        const k=row*size+col;
        const value=low+(high-low)*v;
        layer[k]=cells===4?value:layer[k]*.60+value*.40;
        if(cells===32) pixels[k*4]=255*layer[k];
        if(cells===128) pixels[k*4+1]=255*layer[k];
        if(cells===512){
          pixels[k*4+2]=255*value;
          pixels[k*4+3]=255;
        }
      }
    }
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}
export const detailField=makeField();

const finishes={
  concrete:[5,.46,.23],paint:[3,.20,.10],metal:[2,.11,.06],
  vinyl:[.52,.09,.09],cloth:[.21,.17,.16],hide:[.36,.22,.14]
};
export function finish(material,kind,local=false){
  const [scale,contrast,roughness]=finishes[kind];
  material.customProgramCacheKey=()=>kind+(local?'-local':'-world');
  material.onBeforeCompile=shader=>{
    shader.uniforms.finishField={value:detailField};
    shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 surfacePoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        surfacePoint=instanceMatrix*surfacePoint;
      #endif
      finishPoint=${local?'surfacePoint.xyz':'(modelMatrix*surfacePoint).xyz'};
    `);
    shader.fragmentShader='uniform sampler2D finishField;varying vec3 finishPoint;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 coord=finishPoint.xz+finishPoint.y*vec2(.53,.89);
        vec3 fleck=texture2D(finishField,coord/${scale.toFixed(2)}).rgb-.5;
        diffuseColor.rgb*=1.+dot(fleck,vec3(1.,.67,.34))*${contrast};
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+fleck.g*${roughness},.08,1.);
      `);
  };
  return material;
}

// Shared lenses let one time-of-day change reach every traffic detail level.
export const headlamp=new T.MeshStandardMaterial({color:0xebe4c7,emissive:0xffefce,roughness:.22});
export const tailLamp=new T.MeshStandardMaterial({color:0xa33227,emissive:0xff2010,roughness:.3});
