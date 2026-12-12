const glide="cubic-bezier(.2,.82,.2,1)";
const motion=()=>typeof window!=="undefined" && !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !document.hidden && typeof Element.prototype.animate==="function";
const animations=new WeakMap<HTMLElement, Animation>();

function play(target:HTMLElement, frames:Keyframe[], duration:number) {
  animations.get(target)?.cancel();
  const animation=target.animate(frames,{duration,easing:glide});
  animations.set(target,animation);
  animation.onfinish=()=>animations.delete(target);
}

// Measure only when the composer changes modes. Typing and transcript scrolling
// never start a layout transition, and these transforms never change flow.
export function moveComposer(el:HTMLElement, next:()=>Promise<void>) {
  if(!motion() || window.innerWidth<=900)return;
  const top=el.getBoundingClientRect().top;
  void next().then(()=>{
    if(!el.isConnected)return;
    const delta=top-el.getBoundingClientRect().top;
    if(Math.abs(delta)>10)play(el,[
      {transform:"translateY("+delta+"px) scale(.991)"},
      {transform:"translateY(0) scale(1)"}
    ],485);
  });
}

export function switchConversation(content?:HTMLElement) {
  if(!content || !motion())return;
  play(content,[{opacity:.18,transform:"translateY(7px)"},{opacity:1,transform:"translateY(0)"}],310);
}

export function sendPulse(form?:HTMLElement) {
  if(!form || !motion())return;
  const button=form.querySelector<HTMLElement>(".send");
  if(!button)return;
  const b=button.getBoundingClientRect();
  const cx=b.left+b.width/2,cy=b.top+b.height/2;
  play(button,[{transform:"scale(.78)"},{transform:"scale(1.12)",offset:.56},{transform:"scale(1)"}],380);
  const field=document.createElement("div");
  field.className="spark-launch";
  field.setAttribute("aria-hidden","true");
  field.style.left=cx+"px";
  field.style.top=cy+"px";
  document.body.appendChild(field);
  for(let i=0;i<15;i++){
    const mote=document.createElement("i");
    field.appendChild(mote);
    const angle=-Math.PI*(.27+.68*((i*11)%15)/15);
    const radius=36+((i*29)%83);
    const dx=Math.cos(angle)*radius,dy=Math.sin(angle)*radius;
    mote.animate([
      {transform:"translate(0,0) scale(.25)",opacity:0},
      {transform:"translate("+dx*.36+"px,"+dy*.30+"px) scale(1)",opacity:.9,offset:.22},
      {transform:"translate("+(dx-12)+"px,"+(dy-15)+"px) scale(.22)",opacity:0}
    ],{duration:480+i*12,easing:"cubic-bezier(.17,.62,.3,1)",fill:"both"});
  }
  window.setTimeout(()=>field.remove(),710);
}

export function changePalette(e:MouseEvent, apply:()=>void) {
  if (!motion() || !document.startViewTransition) {apply();return;}
  const rect=(e.currentTarget as HTMLElement).getBoundingClientRect();
  const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
  const root=document.documentElement;
  root.classList.add("ink-reveal");
  const transition=document.startViewTransition(()=>apply());
  void transition.ready.then(()=>{
    const center=" at "+x+"px "+y+"px)";
    root.animate({clipPath:["circle(0px"+center,"circle("+Math.ceil(radius)+"px"+center]},
      {duration:570,easing:"cubic-bezier(.3,.03,.15,1)",pseudoElement:"::view-transition-new(root)"});
  }).catch(()=>{});
  void transition.finished.finally(()=>root.classList.remove("ink-reveal")).catch(()=>{});
}
