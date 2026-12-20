const tiers=[
  {pixelRatio:1.75,shadowSize:2048,reflectionScale:1,reflectionInterval:0},
  {pixelRatio:1.20,shadowSize:1024,reflectionScale:.68,reflectionInterval:.067},
  {pixelRatio:.85,shadowSize:512,reflectionScale:.45,reflectionInterval:.133}
];

// Desktop keeps native resolution as its floor. Only reduce supersampling
// and secondary passes after sustained pressure, with a slow recovery.
const desktopTiers=[
  tiers[0],
  {pixelRatio:1.35,shadowSize:2048,reflectionScale:.82,reflectionInterval:.082},
  {pixelRatio:1,shadowSize:1024,reflectionScale:.68,reflectionInterval:.1}
];

export function monitorQuality(phone,apply){
  const levels=phone?tiers:desktopTiers;
  let tier=0, duration=0,frames=0,slow=0,fast=0,settleUntil=0;

  function reset(now){
    duration=frames=slow=fast=0;
    settleUntil=now+1300;
  }

  return {
    reset,
    sample(now,frameTime){
      if(frameTime>=500){
        reset(now);
        return;
      }
      if(now<settleUntil||frameTime<=0) return;
      duration+=frameTime;
      frames++;
      if(duration<1200) return;
      const fps=frames*1000/duration;
      duration=frames=0;

      // Require sustained changes. Recovery is slower to avoid oscillating
      // when the camera moves between quiet and demanding parts of the scene.
      slow=fps<(tier===0?42:35)?slow+1:0;
      fast=fps>=54?fast+1:0;
      const next=slow>=2?Math.min(tier+1,levels.length-1):fast>=8?Math.max(tier-1,0):tier;
      if(next===tier) return;
      tier=next;
      reset(now);
      apply(levels[tier]);
    }
  };
}
