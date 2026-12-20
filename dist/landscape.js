import {detailField} from './surface-detail.js';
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
          float wisps=valueNoise(rotateNoise(lower)*16.+density*3.);
          density+=(wisps-.5)*.045*fade;
          float coverage=smoothstep(.49,.64,density)*fade;
          if(coverage>.001){
            float lit=clamp(.50+(density-cloudDensity(lower+sun.xz*.23,1.))*3.4,0.,1.);
            vec3 shade=mix(vec3(.36,.45,.57),vec3(.56,.64,.72),lit);
            vec3 cloud=mix(shade*cloudTint,cloudLight,lit*.76+.13);
            cloud=mix(horizonTint,cloud,smoothstep(.035,.3,d.y));
            cloud+=cloudLight*pow(glow,9.)*.24*(1.-coverage);
            color=mix(color,cloud,coverage*.94);
          }
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `
  });
}

// Bake rounded gravel once. Alpha stores relief, so the same mip levels
// soften both the stone outlines and the normals on distant banks.
function pebbleField(){
  const n=512,data=new Uint8Array(n*n*4);
  const colors=[[218,211,199],[151,145,138],[203,200,195],[123,130,134],
    [174,155,140],[222,217,202],[91,91,94],[188,180,168]];
  let seed=317;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<data.length;i+=4){
    const sand=95+random()*44;
    data[i]=sand;data[i+1]=sand*.93;data[i+2]=sand*.86;
  }
  for(let i=0;i<9400;i++){
    const x=random()*n,z=random()*n,r=1.4+random()**2*8,b=r*(.48+.49*random());
    const angle=random()*Math.PI,c=Math.cos(angle),s=Math.sin(angle);
    const color=colors[Math.floor(random()*colors.length)];
    for(let j=Math.floor(z-r);j<=z+r;j++) for(let k=Math.floor(x-r);k<=x+r;k++){
      const u=((k-x)*c+(j-z)*s)/r,v=((j-z)*c-(k-x)*s)/b;
      const dome=1-u*u-v*v;
      if(dome<=0) continue;
      const offset=((j&511)*n+(k&511))*4;
      const height=Math.sqrt(dome)*r*26;
      if(height<data[offset+3]) continue;
      const shade=.48+.52*Math.sqrt(dome);
      for(let channel=0;channel<3;channel++) data[offset+channel]=color[channel]*shade;
      data[offset+3]=height;
    }
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

export function addTerrainDetail(surface,riverMask,contactMap){
  const pebbles=pebbleField();
  // The satellite image provides land cover. These metre-scale layers
  // restore local contrast below the resolution of the original mosaic.
  surface.onBeforeCompile=shader=>{
    shader.uniforms.riverTerrainMask={value:riverMask};
    shader.uniforms.pebbleMap={value:pebbles};
    shader.uniforms.landField={value:detailField};
    shader.uniforms.townShade={value:contactMap};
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
      uniform sampler2D riverTerrainMask,landField,townShade,pebbleMap;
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
      vec3 riverSurface=vec3(0.);
      #ifdef USE_MAP
        if(land.y>250.){
          riverSurface=texture2D(riverTerrainMask,vMapUv).rgb;
          riverSurface.b*=smoothstep(250.,610.,land.y);
        }
      #endif
      float fineFade=1.-smoothstep(.25,1.15,footprint);
      float grainFade=1.-smoothstep(.10,.43,footprint);
      float crownFade=1.-smoothstep(2.2,11.,footprint);
      float colorScale=max(max(diffuseColor.r,diffuseColor.g),.035);
      float green=(diffuseColor.g-diffuseColor.r)/colorScale;
      float cover=smoothstep(.025,.31,green)
        *smoothstep(.03,.29,(diffuseColor.g-diffuseColor.b)/colorScale);
      vec2 brokenSlope=rotateNoise(land);
      float clearings=smoothstep(.35,.68,valueNoise(brokenSlope*vec2(.025,.059))
        +.14*(valueNoise(brokenSlope*.14)-.5));
      float hillside=smoothstep(18.,110.,detailPosition.y);
      cover*=1.-.38*clearings*hillside;
      float landVariation=valueNoise(land*.038)+valueNoise(brokenSlope*.10)*.35;

      // Keep large forest patches tied to the satellite colours. The smaller
      // crown clusters resolve into uneven canopy heights as the camera nears.
      vec2 forestDomain=brokenSlope+vec2(landVariation*7.,clearings*4.);
      float groves=valueNoise(forestDomain*.093);
      vec3 ridgeDetail=texture2D(landField,forestDomain/139.).rgb-.5;
      vec3 soilDetail=texture2D(landField,rotateNoise(land)/5.7).rgb-.5;
      float foliage=crownRelief(forestDomain*.24+ridgeDetail.r*.32);
      float canopyGroups=valueNoise(forestDomain*.158+vec2(4.8,9.2));
      float needles=valueNoise(land*.91);
      float forestLight=.79+.30*groves+.14*landVariation
        +(foliage-.53)*.48*crownFade+(needles-.5)*.11*fineFade
        +(canopyGroups-.5)*hillside*.31;

      forestLight+=hillside*(ridgeDetail.r*.71+ridgeDetail.g*.51)
        +soilDetail.r*.32;
      float steepness=smoothstep(.038,.24,terrainSlope);
      float rock=steepness*(1.-cover*.92);
      float faults=valueNoise(brokenSlope*.038);
      float brokenRock=smoothstep(.28,.78,valueNoise(brokenSlope*vec2(.036,.084)));
      rock=clamp(rock+clearings*hillside*smoothstep(.09,.28,terrainSlope)*.30,0.,1.);
      // Tilt and shift the bedding through the rock so it follows elevation
      // and breaks along faults. Vary layer spacing to avoid parallel stripes.
      vec2 bedding=vec2(land.x*.070+land.y*.052,
        detailPosition.y*.24+land.x*.045-land.y*.027+faults*2.2);
      float layers=valueNoise(bedding);
      float ledges=smoothstep(.30,.71,layers*.72+valueNoise(bedding*vec2(1.46,2.2)+8.4)*.28);
      ledges=mix(.5,ledges,1.-smoothstep(.32,1.4,max(fwidth(bedding.x),fwidth(bedding.y))));
      float joints=1.-abs(2.*valueNoise(vec2(bedding.x*.73+bedding.y*.34,bedding.y*.69)-9.)-1.);
      float crag=smoothstep(.31,.72,brokenRock*.70+joints*.30)*hillside;
      float chips=valueNoise(rotateNoise(land)*.47+detailPosition.y*.13);
      float grain=mix(.5,valueNoise(land*1.13),fineFade);
      float scree=smoothstep(.31,.77,chips)*smoothstep(.20,.72,grain);
      float loose=(1.-steepness)*smoothstep(.3,.72,brokenRock)*hillside;
      float bareLight=.83+.22*landVariation+(chips-.5)*.16*crownFade
        +(scree-.23)*(.18+loose*.14)*fineFade;
      float weathering=mix(faults,brokenRock,.54);
      bareLight+=rock*((ledges-.5)*(.35+crag*.29)-.16*crag*(1.-joints))
        +clearings*hillside*.08+(weathering-.45)*hillside*.18;

      // These are surface normal details in metres. The elevation mesh still
      // determines the larger hills, valleys, and silhouettes.
      float forestHeight=(foliage-.5)*(.19+groves*.25)*crownFade
        +(needles-.5)*.055*fineFade;
      float openHeight=(chips-.5)*.10*crownFade+(scree-.23)*(.075+loose*.095)*fineFade
        +rock*(ledges-.5)*(.24+.25*crag)*crownFade;
      float surfaceHeight=mix(openHeight,forestHeight,cover);
      vec2 cliff=vec2(bedding.x*.42,detailPosition.y*.024+bedding.x*.053);
      vec3 strata=texture2D(landField,cliff+faults*.13).rgb-.5;
      bareLight+=rock*(strata.r*.75+strata.g*.42)+dot(soilDetail,vec3(.38,.26,.16));
      surfaceHeight+=rock*strata.r*.25+dot(soilDetail,vec3(.021,.008,.002));
      forestLight=clamp(forestLight,.42,1.55);
      vec3 rockTint=mix(vec3(.83,.91,1.05),vec3(1.17,1.045,.86),ledges);
      vec3 weatheredTint=mix(vec3(.95,.98,1.035),vec3(1.08,1.03,.91),weathering);
      rockTint*=mix(vec3(1.),weatheredTint,hillside);
      vec3 canopyTint=mix(vec3(.91,.975,1.015),vec3(1.085,1.02,.88),groves);
      vec3 forests=diffuseColor.rgb*forestLight*canopyTint;
      vec3 openGround=diffuseColor.rgb*bareLight*mix(vec3(1.),rockTint,rock*.68);
      diffuseColor.rgb=mix(openGround,forests,cover);
      // Exposed alluvium and damp sand along the waterline.
      float downstream=max(0.,land.y-220.);
      float aboveWater=detailPosition.y-(2.-land.y*.0027+.0012*downstream*downstream/(downstream+350.));
      float shore=(1.-smoothstep(.6,5.,aboveWater))*(1.-cover);
      float wetSand=1.-smoothstep(.08,.84,aboveWater+soilDetail.r*.32);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.26,.217)*(1.+soilDetail.r),shore*.38);
      diffuseColor.rgb*=1.-.38*wetSand*shore;
      surfaceHeight+=shore*(soilDetail.g*.043+soilDetail.b*.009);
      // Long, braided strips of coarse material on the east bank.
      float reachMask=smoothstep(145.,280.,land.y)*(1.-smoothstep(930.,1170.,land.y));
      float barLimit=land.x-.093*land.y+39.*(landVariation-.6);
      float apron=reachMask*smoothstep(-160.,-95.,land.x)*(1.-smoothstep(-12.,83.,barLimit));
      // Follow the exposed low banks through the bazar and around the
      // upstream bend. Let the local slope and height set the beach width.
      float crossStream=land.x+170.-min(0.,land.y+370.)*.42;
      float upstream=smoothstep(-1080.,-830.,land.y)*(1.-smoothstep(-20.,9.,land.y))
        *(1.-smoothstep(206.,286.,abs(crossStream)));
      float bankHeight=aboveWater+1.45*(landVariation-.65);
      float lowBank=upstream*(1.-smoothstep(3.3,6.8,bankHeight))
        *(1.-smoothstep(.08,.235,terrainSlope))*(1.-.8*cover);
      float sandShare=0.;
      if(lowBank>.001){
        vec2 drift=vec2(crossStream*.095,land.y*.028)+ridgeDetail.xy*.56;
        float patches=valueNoise(drift)*.7+.3*valueNoise(drift*2.43);
        sandShare=smoothstep(.23,.78,patches+.09*smoothstep(-10.,90.,crossStream))
          *mix(.46,1.,smoothstep(.12,1.65,bankHeight));
      }
      // Pale gravel fan around the pier, fading into the higher wooded bank.
      float barEdge=length((land-vec2(26.,4.))/vec2(188.,284.));
      float barMask=(1.-smoothstep(.74,1.05,barEdge+.09*(landVariation-.6)))
        *(1.-smoothstep(5.6,11.,aboveWater))*(1.-cover)*(1.-smoothstep(.08,.24,terrainSlope));
      barMask=max(barMask,apron*(1.-smoothstep(3.6,6.,aboveWater))*(1.-cover));
      // Sandy deposits beyond the end of the intake, with a coarser
      // fringe along the opposite bank. Keep the upper terraces clear.
      float damBank=(1.-smoothstep(310.,440.,land.y))
        *(1.-smoothstep(2.7,5.2,bankHeight))*(1.-smoothstep(.08,.24,terrainSlope));
      float beachStart=land.y+5.*(landVariation-.65);
      float gateBeach=damBank*smoothstep(193.,213.,beachStart)
        *smoothstep(-346.,-319.,land.x)*(1.-smoothstep(-258.,-220.,land.x));
      float eastBeach=damBank*smoothstep(4.,60.,land.y)
        *smoothstep(-150.,-97.,land.x)*(1.-smoothstep(-38.,-6.,land.x));
      barMask=max(max(barMask,lowBank),max(gateBeach,eastBeach));
      if(barMask>.001){
        float streak=valueNoise(land*vec2(.11,.034)+ridgeDetail.xy*.42);
        vec4 coarse=texture2D(pebbleMap,land/14.6);
        vec4 small=texture2D(pebbleMap,brokenSlope/5.3);
        vec4 cobbles=mix(small,coarse,smoothstep(.14,.88,streak));
        float lightness=.69+.37*streak+.46*(chips-.5)+.27*soilDetail.r;
        float swale=valueNoise(vec2((land.x-.135*land.y)*.064,land.y*.012)+ridgeDetail.rg*.56);
        lightness*=.74+.38*smoothstep(.22,.8,swale);
        vec3 bed=cobbles.rgb*vec3(.99,.98,.99)*lightness;
        bed*=mix(.43,1.,smoothstep(.08,1.12,aboveWater+.32*soilDetail.r));
        diffuseColor.rgb=mix(diffuseColor.rgb,bed,barMask*(.83+.15*streak));
        surfaceHeight+=barMask*(cobbles.a-.35)*.084*fineFade;
      }
      vec2 townUV=(land+vec2(944.,440.))/640.;
      vec2 campusUV=vec2(townUV.x,1.-townUV.y);
      vec3 contact=texture2D(townShade,campusUV).rgb;
      float shadeMask=contact.r;
      float courtyard=clamp(contact.r-contact.g,0.,1.);
      vec3 earth=vec3(.465,.362,.245)*(.82+.23*landVariation+.39*soilDetail.g+.25*(chips-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,earth,courtyard*.83);
      vec2 townEdge=min(townUV,1.-townUV);
      diffuseColor.rgb*=mix(1.,shadeMask,smoothstep(0.,.018,min(townEdge.x,townEdge.y)));
      if(riverSurface.b>.01){
        float aggregate=mix(.5,valueNoise(land*2.7),grainFade);
        float bars=valueNoise(land*vec2(.082,.037));
        float gravelDetail=.86+bars*.23+(aggregate-.5)*fineFade*.24;
        vec3 gravelColor=mix(diffuseColor.rgb,vec3(.44,.40,.32),.31)*gravelDetail;
        diffuseColor.rgb=mix(diffuseColor.rgb,gravelColor,riverSurface.b*.78*(1.-barMask));
        surfaceHeight+=(aggregate-.5)*.062*fineFade*riverSurface.b;
      }
      // Fine warm sand on the canal side with darker wet gravel seams.
      float setback=39.*exp(-pow(abs(land.y-346.)/85.,2.));
      float beach=reachMask*smoothstep(191.,210.,beachStart)*(1.-smoothstep(-225.,-170.,land.x))
        *smoothstep(-332.,-295.,land.x+land.y*.15-setback+13.*(landVariation-.6))*(1.-smoothstep(3.2,5.2,aboveWater));
      float sandLenses=smoothstep(.21,.93,landVariation+.23*ridgeDetail.g);
      beach=max(beach,lowBank*sandShare);
      beach=max(beach,max(gateBeach*(.49+.5*sandLenses),eastBeach*.74*sandLenses));
      if(beach>.001){
        float ribbons=valueNoise(vec2(land.x*.073,land.y*.017)+ridgeDetail.rg*.6);
        float wash=smoothstep(.39,.81,ribbons)*(1.-smoothstep(.3,2.35,aboveWater));
        float shoals=valueNoise(land*vec2(.034,.011)+ridgeDetail.rg*.25);
        vec4 shingle=texture2D(pebbleMap,brokenSlope/4.8);
        vec3 sand=vec3(.56,.521,.46)*(.71+.32*shoals+.22*ribbons+.18*soilDetail.r+.25*soilDetail.g);
        sand=mix(sand,shingle.rgb,wash*.8)*(1.-wetSand*.47);
        diffuseColor.rgb=mix(diffuseColor.rgb,sand,beach*.94);
        surfaceHeight+=beach*(wash*shingle.a*.04+soilDetail.b*.012)*fineFade;
      }
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(-vViewPosition,normal,surfaceHeight*crownFade);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor*=mix(1.,.87,rock*(.45+.55*ledges));
    `);
  };
}
