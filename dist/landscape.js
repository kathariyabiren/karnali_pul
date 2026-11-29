import * as T from 'three';

const noiseSource = `
  float hashCell(vec2 cell){
    vec3 p=fract(vec3(cell.xyx)*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }

  float valueNoise(vec2 p){
    vec2 cell=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(
      mix(hashCell(cell),hashCell(cell+vec2(1.,0.)),f.x),
      mix(hashCell(cell+vec2(0.,1.)),hashCell(cell+vec2(1.,1.)),f.x),f.y);
  }

  vec2 rotateNoise(vec2 p){
    return mat2(.80,.60,-.60,.80)*p;
  }
`;

export function createSkyMaterial(sun){
  return new T.ShaderMaterial({
    side:T.BackSide,
    depthWrite:false,
    uniforms:{sun:{value:sun},time:{value:0}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 sun;
      uniform float time;
      ${noiseSource}

      float cloudDensity(vec2 p){
        float shape=valueNoise(p*.61);
        vec2 q=rotateNoise(p)*(1.03)+vec2(shape*.95,-shape*.58);
        return .46*valueNoise(q)+.27*valueNoise(rotateNoise(q)*2.10)
          +.17*valueNoise(q*4.32)+.10*valueNoise(rotateNoise(q)*8.7);
      }

      void main(){
        vec3 d=normalize(ray);
        float elevation=max(d.y,0.);
        vec3 horizon=vec3(.57,.70,.81);
        vec3 blue=vec3(.075,.248,.53);
        vec3 color=mix(horizon,blue,pow(elevation,.57));
        float glow=max(dot(d,sun),0.);
        color+=vec3(.24,.13,.055)*pow(glow,14.);
        color+=vec3(.98,.79,.54)*smoothstep(.99984,.99995,glow);

        if(d.y>.02){
          float fade=smoothstep(.025,.19,d.y);
          vec2 upper=(cameraPosition.xz+d.xz*((3800.-cameraPosition.y)/d.y))*.00062;
          upper+=vec2(4.7,-3.4)+time*vec2(.002,-.003);
          float veil=valueNoise(vec2(upper.x*.46,upper.y*1.85))
            *(.60+.40*valueNoise(rotateNoise(upper)*2.9));
          color=mix(color,vec3(.69,.76,.84),smoothstep(.48,.80,veil)*fade*.41);

          vec2 lower=(cameraPosition.xz+d.xz*((2050.-cameraPosition.y)/d.y))*.0012;
          lower+=vec2(-3.2,1.6)+time*vec2(-.006,-.003);
          float density=cloudDensity(lower);
          float coverage=smoothstep(.49,.62,density)*fade;
          if(coverage>.001){
            float lit=clamp(.50+(density-cloudDensity(lower+sun.xz*.23))*3.4,0.,1.);
            vec3 shade=mix(vec3(.36,.45,.57),vec3(.56,.64,.72),lit);
            vec3 cloud=mix(shade,vec3(.94,.93,.88),lit*.76+.13);
            cloud=mix(horizon,cloud,smoothstep(.035,.3,d.y));
            color=mix(color,cloud,coverage*.94);
          }
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `
  });
}

export function addTerrainDetail(surface){
  // The satellite image provides land cover. These metre-scale layers
  // restore local contrast below the resolution of the original mosaic.
  surface.onBeforeCompile=shader=>{
    shader.vertexShader=`
      varying vec3 detailPosition;
      varying float terrainSlope;
      ${shader.vertexShader}
    `.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      detailPosition=transformed;
      terrainSlope=1.-abs(objectNormal.y);
    `);

    shader.fragmentShader=`
      varying vec3 detailPosition;
      varying float terrainSlope;
      ${noiseSource}
      ${shader.fragmentShader}
    `.replace('#include <map_fragment>',`
      #include <map_fragment>
      float distanceToLand=length(cameraPosition-detailPosition);
      float cover=smoothstep(.004,.040,diffuseColor.g-diffuseColor.r)
        *smoothstep(.003,.035,diffuseColor.g-diffuseColor.b);
      vec2 land=detailPosition.xz;
      float landVariation=valueNoise(land*.043);
      float trees=valueNoise(rotateNoise(land)*.21);
      float foliage=mix(trees,valueNoise(land*.63),.20*(1.-smoothstep(300.,900.,distanceToLand)));
      float canopy=smoothstep(.22,.78,foliage);
      float stones=valueNoise(rotateNoise(land)*.27+detailPosition.y*vec2(.074,.16));
      float rock=smoothstep(.075,.37,terrainSlope)*(1.-cover*.86);
      float strata=valueNoise(vec2(land.x*.15+land.y*.09,detailPosition.y*.42+stones*.75));
      float soil=mix(stones,strata,rock);
      float forestLight=.76+.47*canopy+.15*landVariation;
      float openLight=.83+.31*soil+.10*landVariation;
      float localLight=mix(openLight,forestLight,cover);
      diffuseColor.rgb*=mix(localLight,1.,smoothstep(820.,3600.,distanceToLand));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.09,1.015,.91),
        rock*(.28+.44*strata));
    `);
  };
}
