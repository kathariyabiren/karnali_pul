const trafficRange=145;
const vehicleSounds={
  motorcycle:{pitch:73,rev:3.4,cutoff:1040,gain:.073,tire:.055,horn:430,
    harmonics:[0,.69,.12,.46,.30,.21,.14,.07,.055]},
  car:{pitch:42,rev:1.7,cutoff:460,gain:.066,tire:.20,horn:375,
    harmonics:[0,.82,.37,.08,.12,.02,.014]},
  truck:{pitch:24,rev:1.1,cutoff:280,gain:.112,tire:.15,horn:235,
    harmonics:[0,.45,.79,.31,.19,.075,.035]},
  bus:{pitch:31,rev:1.0,cutoff:330,gain:.089,tire:.19,horn:285,
    harmonics:[0,.85,.14,.42,.075,.12,.026]}
};

export function createSceneAudio(){
  let context,master,motor,splash,traffic,driver;
  let muted=false,nextUpdate=0,nextHonk=9+Math.random()*7;

  function engine(roadWave,roadNoise,type){
    const tone=context.createOscillator();
    const rumble=context.createOscillator();
    const rumbleGain=context.createGain();
    const filter=context.createBiquadFilter();
    const gain=context.createGain();
    const pan=context.createStereoPanner();
    if(roadWave) tone.setPeriodicWave(roadWave);
    else tone.type='sawtooth';
    rumble.type=roadWave?'sine':'triangle';
    rumbleGain.gain.value=roadWave?.25:.47;
    filter.type='lowpass';
    filter.Q.value=.68;
    gain.gain.value=0;
    tone.connect(filter);
    rumble.connect(rumbleGain).connect(filter);
    filter.connect(gain).connect(pan).connect(master);
    tone.start();
    rumble.start();
    let roadGain;
    if(roadNoise){
      const tires=context.createBufferSource();
      const pavement=context.createBiquadFilter();
      roadGain=context.createGain();
      roadGain.gain.value=0;
      pavement.type='bandpass';
      pavement.frequency.value=type==='motorcycle'?810:type==='car'?620:490;
      pavement.Q.value=.53;
      tires.buffer=roadNoise;
      tires.loop=true;
      tires.connect(pavement).connect(roadGain).connect(pan);
      tires.start(0,Math.random()*2);
    }
    return {tone,rumble,filter,gain,pan,roadGain};
  }

  function noiseBuffer(){
    const length=context.sampleRate*3;
    const buffer=context.createBuffer(1,length,context.sampleRate);
    const samples=buffer.getChannelData(0);
    let seed=43163,smoothed=0;
    for(let i=0;i<length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const white=seed/2147483648-1;
      smoothed=.86*smoothed+.14*white;
      samples[i]=white*.33+smoothed*.67;
    }
    return buffer;
  }

  function water(buffer){
    const noise=context.createBufferSource();
    const filter=context.createBiquadFilter();
    const gain=context.createGain();
    const swell=context.createOscillator();
    const modulation=context.createGain();
    noise.buffer=buffer;
    noise.loop=true;
    filter.type='bandpass';
    filter.Q.value=.52;
    gain.gain.value=0;
    modulation.gain.value=0;
    noise.connect(filter).connect(gain).connect(master);
    swell.connect(modulation).connect(gain.gain);
    noise.start();
    swell.start();
    return {filter,gain,swell,modulation};
  }

  function engineLevel(voice,frequency,cutoff,level,pan,now){
    voice.tone.frequency.setTargetAtTime(frequency,now,.10);
    voice.rumble.frequency.setTargetAtTime(frequency*.5,now,.10);
    voice.filter.frequency.setTargetAtTime(cutoff,now,.10);
    voice.gain.gain.setTargetAtTime(level,now,.14);
    voice.pan.pan.setTargetAtTime(pan,now,.11);
  }

  function honk(source,now){
    const pan=context.createStereoPanner();
    const gain=context.createGain();
    const frequency=vehicleSounds[source.type].horn;
    const length=source.type==='truck'||source.type==='bus'?.38:.23;
    const peak=.12*(1-source.distance/74);
    pan.pan.value=source.pan;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(peak,now+.032);
    gain.gain.setValueAtTime(peak*.78,now+length-.075);
    gain.gain.linearRampToValueAtTime(0,now+length);
    gain.connect(pan).connect(master);
    for(const [index,ratio] of [1,1.24].entries()){
      const tone=context.createOscillator();
      tone.type=index===0?'triangle':'sine';
      tone.frequency.setValueAtTime(frequency*ratio,now);
      tone.frequency.linearRampToValueAtTime(frequency*ratio*.985,now+length);
      tone.connect(gain);
      tone.start(now);
      tone.stop(now+length+.015);
      tone.onended=()=>{
        tone.disconnect();
        if(index===1){
          gain.disconnect();
          pan.disconnect();
        }
      };
    }
  }

  return {
    unlock(){
      if(!context){
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio) return;
        try{
          context=new Audio();
          master=context.createGain();
          master.gain.value=muted?0:.78;
          master.connect(context.destination);
          motor=engine();
          const noise=noiseBuffer();
          splash=water(noise);
          traffic=Object.entries(vehicleSounds).map(([type,profile])=>{
            const harmonics=Float32Array.from(profile.harmonics);
            const wave=context.createPeriodicWave(new Float32Array(harmonics.length),harmonics);
            if(type==='car') driver=engine(wave,noise,type);
            return {type,profile,voice:engine(wave,noise,type)};
          });
        }catch{
          context?.close().catch(()=>{});
          context=null;
          return;
        }
      }
      if(context.state==='suspended') context.resume().catch(()=>{});
    },
    setMuted(value){
      muted=value;
      if(master) master.gain.setTargetAtTime(muted?0:.78,context.currentTime,.055);
    },
    update(mode,speed,wooden,vehicles,camera,carSpeed=0){
      if(context?.state!=='running') return;
      const now=context.currentTime;
      if(now<nextUpdate) return;
      nextUpdate=now+.065;
      const boating=mode==='boat';
      const rev=Math.min(carSpeed/15,1);
      engineLevel(driver,36+rev*56,320+rev*530,mode==='drive'?.019+rev*.042:0,0,now);
      const flow=Math.min(Math.abs(speed)/9,1);
      // Keep a little outboard idle and let the splash grow on both craft.
      const motorLevel=boating&&wooden?.027+flow*.083:0;
      const waterLevel=boating?.019+Math.pow(flow,.78)*.145:0;
      engineLevel(motor,35+flow*51,350+flow*760,motorLevel,0,now);
      splash.gain.gain.setTargetAtTime(waterLevel,now,.16);
      splash.modulation.gain.setTargetAtTime(waterLevel*.25,now,.16);
      splash.swell.frequency.setTargetAtTime(.72+flow*3.6,now,.12);
      splash.filter.frequency.setTargetAtTime(430+flow*1350,now,.16);

      const listeners=mode==='intro'?[]:vehicles;
      const nearby=[];
      const {x,y,z}=camera.position;
      const rotation=camera.matrixWorld.elements;
      for(const {pose,type,speed,direction} of listeners){
        const dx=pose.x-x,dy=pose.y-y,dz=pose.z-z;
        const distance=Math.hypot(dx,dy,dz);
        if(distance>=trafficRange) continue;
        const radial=(dx*Math.sin(pose.yaw)+dz*Math.cos(pose.yaw))*speed*(direction??1)/Math.max(4,distance);
        nearby.push({type,speed,distance,doppler:343/(343+radial),
          pan:Math.max(-.88,Math.min(.88,(dx*rotation[0]+dy*rotation[1]+dz*rotation[2])/Math.max(8,distance)))});
      }
      nearby.sort((a,b)=>a.distance-b.distance);
      if(!muted&&now>=nextHonk){
        const candidate=nearby.find(source=>source.distance<48);
        if(candidate){
          honk(candidate,now);
          nextHonk=now+19+Math.random()*24;
        }
      }
      for(const {type,profile,voice} of traffic){
        const source=nearby.find(candidate=>candidate.type===type);
        if(!source){
          voice.gain.gain.setTargetAtTime(0,now,.36);
          voice.roadGain.gain.setTargetAtTime(0,now,.26);
          continue;
        }
        const {pitch,rev,cutoff,gain,tire}=profile;
        const distance=source.distance;
        const fade=(1-distance/trafficRange)**1.55;
        const attenuation=fade/(1+distance*.055);
        engineLevel(voice,(pitch+source.speed*rev)*source.doppler,cutoff,
          gain*1.62*attenuation,source.pan,now);
        voice.roadGain.gain.setTargetAtTime(tire*attenuation*Math.min(source.speed/8,1),now,.20);
      }
    }
  };
}
