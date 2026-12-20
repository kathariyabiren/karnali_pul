const phrases=[
  ['नमस्ते', 'Namaste! (Hello)', 'Nah mah stay!'],
  ['सन्चै हुनुहुन्छ?', 'Are you well?', 'Sun chai hoo noo hoon chha?'],
  ['कहाँ सम्म हो?', 'Where are you headed?', 'Kah haan samma ho?']
];
const interval=()=>4+Math.floor(Math.random()*5);

// SpeechSynthesisVoice has no standard gender field. Prefer labelled voices,
// then split unlabelled pairs consistently and tune single-voice devices.
function voiceType(voice){
  const name=voice.name.replace(/([a-z])([A-Z])/g,'$1 $2');
  if(/\b(female|hemkala|swara|lekha|kalpana|heera|priya|veena|neerja)\b/i.test(name)) return 'female';
  if(/\b(male|sagar|madhur|hemant|ravi|prabhat|rishi)\b/i.test(name)) return 'male';
  return null;
}

function selectVoice(voices,woman){
  const type=woman?'female':'male';
  for(const language of [/^ne(?:[-_]|$)/i,/^hi(?:[-_]|$)/i,/^en[-_]IN/i,/^en(?:[-_]|$)/i]){
    const candidates=voices.filter(v=>language.test(v.lang));
    if(!candidates.length) continue;
    const match=candidates.find(v=>voiceType(v)===type);
    if(match) return match;
    const unknown=candidates.filter(v=>!voiceType(v));
    return unknown[woman?0:1]||unknown[0]||candidates[0];
  }
}

export function createGreetings(caption){
  const speech=window.speechSynthesis;
  speech?.getVoices(); // Some browsers populate the voice list asynchronously.
  let remaining=interval(),until=0,utterance;
  // Open with Namaste, then use every phrase before reshuffling.
  const pending=[];
  let previous=-1;
  let x,y,z,dx,dz,now;

  function stop(){
    caption.hidden=true;
    until=0;
    if(utterance){
      speech.cancel();
      utterance=null;
    }
  }

  function greet(walker){
    if(!pending.length){
      pending.push(...phrases.keys());
      for(let i=pending.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [pending[i],pending[j]]=[pending[j],pending[i]];
      }
      if(previous<0) pending.push(...pending.splice(pending.indexOf(0),1));
      else if(pending.at(-1)===previous) pending.unshift(pending.pop());
    }
    previous=pending.pop();
    const [ne,en,phonetic]=phrases[previous];
    caption.firstElementChild.textContent=ne;
    caption.lastElementChild.textContent=en;
    caption.hidden=false;
    until=now+2600;
    if(!speech||speech.speaking||!window.SpeechSynthesisUtterance) return;
    const voice=selectVoice(speech.getVoices(),walker.woman);
    const devanagari=voice&&/^(ne|hi)(?:[-_]|$)/i.test(voice.lang);
    const line=new SpeechSynthesisUtterance(devanagari?ne:phonetic);
    if(voice) line.voice=voice;
    line.lang=voice?.lang||'en-IN';
    const matched=voice&&voiceType(voice)===(walker.woman?'female':'male');
    const variation=((walker.index??0)%9-4)*.012;
    line.pitch=(matched?1:walker.woman?1.17:.79)+variation;
    line.rate=(walker.woman?.98:.93)+variation;
    line.volume=.76;
    utterance=line;
    line.onend=line.onerror=()=>{if(utterance===line) utterance=null;};
    speech.speak(line);
  }

  // Count an approach once, even if the player pauses or turns around nearby.
  function encounter(walker){
    const a=walker.pose.x-x,b=walker.pose.z-z;
    const distance=a*a+b*b;
    // Bridge footways sit 4.15 m either side of the default walking line.
    // Leave the tighter bazar radius in place to avoid greetings across shops.
    const radius=walker.route?.street===null?5.5:3;
    if(distance>49) walker.passed=false;
    if(walker.passed||distance>radius*radius||Math.abs(walker.pose.y-y)>1.25||a*dx+b*dz<=0) return;
    walker.passed=true;
    if(remaining>1){remaining--;return;}
    if(now<until) return;
    remaining=interval();
    greet(walker);
    return true;
  }

  return {
    stop,
    reset(){stop();remaining=interval();pending.length=0;previous=-1;},
    frame(time,viewer,eyeHeight,oldX,oldZ){
      now=time;
      if(until&&time>=until) stop();
      x=viewer.x;y=viewer.y-eyeHeight;z=viewer.z;
      dx=x-oldX;dz=z-oldZ;
      return dx||dz?encounter:null;
    }
  };
}
