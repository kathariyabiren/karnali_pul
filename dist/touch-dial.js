export function createTouchDial(element){
  let pointer=null;
  const dial={
    x:0,y:0,
    get active(){return pointer!==null;},
    reset(){
      const active=pointer;
      pointer=null;
      if(active!==null&&element.hasPointerCapture(active)) element.releasePointerCapture(active);
      display(0,0);
    }
  };
  function display(x,y){
    dial.x=x;
    dial.y=y;
    element.style.setProperty('--dial-x',x*30+'%');
    element.style.setProperty('--dial-y',y*30+'%');
  }
  function move(event){
    if(event.pointerId!==pointer) return;
    const {left,top,width,height}=element.getBoundingClientRect();
    const x=(event.clientX-left-width/2)/(width*.30);
    const y=(event.clientY-top-height/2)/(height*.30);
    const length=Math.hypot(x,y);
    const scale=length>.1?Math.min(1,(length-.1)/.9)/length:0;
    display(x*scale,y*scale);
  }
  element.addEventListener('pointerdown',event=>{
    if(pointer!==null||event.button!==0) return;
    pointer=event.pointerId;
    element.setPointerCapture(pointer);
    move(event);
  });
  element.addEventListener('pointermove',move);
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    element.addEventListener(type,event=>{
      if(event.pointerId===pointer) dial.reset();
    });
  }
  window.addEventListener('blur',dial.reset);
  return dial;
}
