import * as T from 'three';

export const noiseSource = `
  #ifndef LANDSCAPE_NOISE
  #define LANDSCAPE_NOISE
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
  #endif
`;

const lowCloudSource = `
  vec2 lowCloudCoordinates(vec3 origin,vec3 direction,float seconds){
    vec2 projected=origin.xz+direction.xz*((2050.-origin.y)/direction.y);
    return projected*.0012+vec2(-3.2,1.6)+(seconds/3.)*vec2(-.034,-.092);
  }

  float cloudDensity(vec2 p,float detail){
    float shape=valueNoise(p*.61);
    vec2 q=rotateNoise(p)*1.03+vec2(shape*.95,-shape*.58);
    float broad=.46*valueNoise(q)+.27*valueNoise(rotateNoise(q)*2.10);
    float fine=.17*valueNoise(q*4.32)+.10*valueNoise(rotateNoise(q)*8.7);
    return broad+mix(.135,fine,detail);
  }
`;

export const cloudShadowSource = `
  ${noiseSource}
  ${lowCloudSource}
  float cloudShade(vec3 worldPosition,vec3 sunDirection,float seconds){
    vec2 cloud=lowCloudCoordinates(worldPosition,sunDirection,seconds);
    return smoothstep(.43,.64,cloudDensity(cloud,.28));
  }
`;

export function addCloudShadows(surface,skyUniforms){
  const configure=surface.onBeforeCompile;
  surface.onBeforeCompile=shader=>{
    configure.call(surface,shader);
    shader.uniforms.cloudTime=skyUniforms.time;
    shader.uniforms.cloudSun=skyUniforms.sun;
    shader.vertexShader=`varying vec3 cloudWorldPosition;\n${shader.vertexShader}`
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 cloudPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          cloudPoint=instanceMatrix*cloudPoint;
        #endif
        cloudWorldPosition=(modelMatrix*cloudPoint).xyz;`);
    shader.fragmentShader=`
      varying vec3 cloudWorldPosition;
      uniform float cloudTime;
      uniform vec3 cloudSun;
      ${cloudShadowSource}
      ${shader.fragmentShader}
    `.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      float shade=cloudShade(cloudWorldPosition,cloudSun,cloudTime);
      reflectedLight.directDiffuse*=1.-.39*shade;
      reflectedLight.directSpecular*=1.-.55*shade;
    `);
  };
}

export function createSkyMaterial(sun){
  return new T.ShaderMaterial({
    side:T.BackSide,
    depthWrite:false,
    uniforms:{
      sun:{value:sun},time:{value:0},night:{value:0},
      horizonTint:{value:new T.Color()},zenithTint:{value:new T.Color()},
      glowTint:{value:new T.Color()},diskTint:{value:new T.Color()},
      cloudTint:{value:new T.Color()},cloudLight:{value:new T.Color()},
      haloFalloff:{value:14}
    },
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
      uniform float night,haloFalloff;
      uniform vec3 horizonTint,zenithTint,glowTint,diskTint,cloudTint,cloudLight;
      ${noiseSource}

      ${lowCloudSource}

      void main(){
        vec3 d=normalize(ray);
        float elevation=max(d.y,0.);
        vec3 color=mix(horizonTint,zenithTint,pow(elevation,.57));
        float glow=max(dot(d,sun),0.);
        color+=glowTint*pow(glow,haloFalloff);
        color+=diskTint*smoothstep(.99984,.99995,glow);
        if(night>.5&&d.y>.02){
          vec2 grid=vec2(atan(d.z,d.x)*115.,asin(d.y)*100.);
          vec2 cell=floor(grid);
          float seed=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453);
          vec2 center=.25+.5*vec2(fract(seed*173.3),fract(seed*237.7));
          float radius=length(fract(grid)-center);
          float edge=max(.04,length(fwidth(grid))*.56);
          float star=(1.-smoothstep(.045,.045+edge,radius))*step(.974,seed);
          color+=star*vec3(.43,.57,.78)*smoothstep(.025,.28,d.y)*(1.-pow(glow,24.));
        }

        if(d.y>.02){
          float driftTime=time/3.;
          float fade=smoothstep(.025,.19,d.y);
          vec2 upper=(cameraPosition.xz+d.xz*((3800.-cameraPosition.y)/d.y))*.00062;
          upper+=vec2(4.7,-3.4)+driftTime*vec2(-.009,-.004);
          float veil=valueNoise(vec2(upper.x*.46,upper.y*1.85))
            *(.60+.40*valueNoise(rotateNoise(upper)*2.9));
          color=mix(color,mix(vec3(.69,.76,.84),cloudLight,night),smoothstep(.48,.80,veil)*fade*.41);

          vec2 lower=lowCloudCoordinates(cameraPosition,d,time);
          float density=cloudDensity(lower,1.);
          float coverage=smoothstep(.49,.62,density)*fade;
          if(coverage>.001){
            float lit=clamp(.50+(density-cloudDensity(lower+sun.xz*.23,1.))*3.4,0.,1.);
            vec3 shade=mix(vec3(.36,.45,.57),vec3(.56,.64,.72),lit);
            vec3 cloud=mix(shade*cloudTint,cloudLight,lit*.76+.13);
            cloud=mix(horizonTint,cloud,smoothstep(.035,.3,d.y));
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

      float crownRelief(vec2 p){
        vec2 cell=floor(p), local=fract(p);
        float canopy=0.;
        for(int y=-1;y<=1;y++){
          for(int x=-1;x<=1;x++){
            vec2 neighbour=vec2(float(x),float(y));
            vec2 id=cell+neighbour;
            vec2 center=.18+.64*vec2(hashCell(id),hashCell(id+47.));
            vec2 delta=local-neighbour-center;
            float radiusSq=mix(.29,.55,hashCell(id+19.));
            float crown=1.-smoothstep(.015,radiusSq,dot(delta,delta));
            canopy=1.-(1.-canopy)*(1.-crown);
          }
        }
        return canopy;
      }

      vec3 reliefNormal(vec3 position,vec3 baseNormal,float height){
        vec3 dx=dFdx(position),dy=dFdy(position);
        vec3 tangentX=cross(dy,baseNormal),tangentY=cross(baseNormal,dx);
        float determinant=dot(dx,tangentX);
        vec3 gradient=sign(determinant)*(dFdx(height)*tangentX+dFdy(height)*tangentY);
        return normalize(baseNormal-gradient/max(abs(determinant),.00001));
      }

      ${shader.fragmentShader}
    `.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 land=detailPosition.xz;
      float footprint=max(length(dFdx(land)),length(dFdy(land)));
      float fineFade=1.-smoothstep(1.7,8.,footprint);
      float crownFade=1.-smoothstep(3.,14.,footprint);
      float colorScale=max(max(diffuseColor.r,diffuseColor.g),.035);
      float green=(diffuseColor.g-diffuseColor.r)/colorScale;
      float cover=smoothstep(.025,.31,green)
        *smoothstep(.03,.29,(diffuseColor.g-diffuseColor.b)/colorScale);
      float landVariation=valueNoise(land*.038)+valueNoise(rotateNoise(land)*.10)*.35;

      // The coarse pattern reads as groups of trees from across the gorge.
      // Smaller crowns separate as the camera approaches a slope.
      float groves=valueNoise(rotateNoise(land)*.093);
      float foliage=crownRelief(rotateNoise(land)*.24);
      float needles=valueNoise(land*.91);
      float forestLight=.77+.33*groves+.17*landVariation
        +(.55-foliage)*.11*crownFade+(needles-.5)*.15*fineFade;

      float rock=smoothstep(.066,.32,terrainSlope)*(1.-cover*.91);
      float faults=valueNoise(rotateNoise(land)*.039);
      vec2 bedding=vec2(land.x*.079+land.y*.050,
        detailPosition.y*.31+land.x*.046-land.y*.022+faults*1.25);
      float layers=valueNoise(bedding);
      float exposedLayers=smoothstep(.29,.70,layers);
      float chips=valueNoise(rotateNoise(land)*.47+detailPosition.y*.13);
      float grain=valueNoise(land*1.13);
      float scree=smoothstep(.31,.77,chips)*smoothstep(.20,.72,grain);
      float bareLight=.83+.22*landVariation+(chips-.5)*.16*crownFade
        +(scree-.23)*.18*fineFade;
      bareLight+=rock*(exposedLayers-.50)*.32;

      // Heights are in metres. The broad terrain continues to come from the DEM.
      float forestHeight=(foliage-.5)*(.22+groves*.16)*crownFade
        +(needles-.5)*.07*fineFade;
      float openHeight=(chips-.5)*.09*crownFade+(scree-.23)*.075*fineFade
        +rock*(exposedLayers-.5)*.28*crownFade;
      float surfaceHeight=mix(openHeight,forestHeight,cover);
      vec3 soilTint=mix(vec3(.90,.93,1.02),vec3(1.14,1.04,.88),layers);
      vec3 forests=diffuseColor.rgb*forestLight*mix(vec3(.94,1.,.94),vec3(1.06,1.015,.92),groves);
      vec3 openGround=diffuseColor.rgb*bareLight*mix(vec3(1.),soilTint,rock*.68);
      diffuseColor.rgb=mix(openGround,forests,cover);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(-vViewPosition,normal,surfaceHeight);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor*=mix(1.,.79,rock*(.45+.55*exposedLayers));
    `);
  };
}
