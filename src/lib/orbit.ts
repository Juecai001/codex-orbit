// The welcome illustration is a single parametric ribbon, not a video or a GPU shader.
const tau=Math.PI*2;
const {cos,sin,min,max,pow}=Math;
const clamp=(n:number)=>min(1,max(0,n));
const ease=(n:number)=>1-pow(1-clamp(n),3);

export function startOrbit(canvas:HTMLCanvasElement,button:HTMLButtonElement) {
  const ctx=canvas.getContext("2d");
  if(!ctx)return undefined;
  const g=ctx;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const coarse=matchMedia("(pointer: coarse)");
  const root=document.documentElement;
  let dark=false,small=false,seen=true,disposed=false;
  let w=0,h=0,r=0,ratio=1;
  let frame=0,last=0,origin=0,clock=0,burst=-10,spin=0;
  let tx=0,ty=0,x=0,y=0,press=0,held=false,hover=0;
  let base:CanvasGradient;
  let fog:CanvasGradient;
  const stars=Array.from({length:100},(_,i)=>({
    t:i*2.399963, d:(i*47%97)/97, z:(i*29%83)/83
  }));
  function measure(){
    small=window.innerWidth<=900 || coarse.matches;
    ratio=min(devicePixelRatio || 1,small ? 1.7:2);
    dark=root.dataset.theme==="dark";
    w=canvas.clientWidth; h=canvas.clientHeight;
    r=button.clientWidth*.485;
    if (!w || !h || !r) return;
    canvas.width=Math.ceil(w*ratio);
    canvas.height=Math.ceil(h*ratio);
    g.setTransform(ratio,0,0,ratio,w*ratio*.5,h*ratio*.5);
    base=g.createLinearGradient(-r*1.1,-r*.48,r*.94,r*.9);
    base.addColorStop(0,dark?"#bda1ff":"#9861f8");
    base.addColorStop(.28,dark?"#817afe":"#5242f5");
    base.addColorStop(.51,dark?"#5a9bff":"#144af4");
    base.addColorStop(.74,dark?"#3ae8fd":"#009cef");
    base.addColorStop(1,dark?"#71ffdb":"#06c6ab");
    fog=g.createRadialGradient(0,0,0,0,0,r*1.9);
    fog.addColorStop(0,dark?"#637bff22":"#8060ff0c");
    fog.addColorStop(.43,dark?"#3b80fe38":"#277cff20");
    fog.addColorStop(.8,dark?"#4dabff0a":"#6565fe06");
    fog.addColorStop(1,"#678afe00");
    refresh();
  }

  function paint(now:number) {
    frame=0;
    if(!w || !h || !r || !seen || document.hidden || disposed)return;
    const calm=reduce.matches;
    const age=clock-burst;
    const energetic=held || age<1.85 || clock<1.35 || hover>.08 || Math.abs(tx-x)+Math.abs(ty-y)>.04;
    const fps=energetic ? (small?36:60) : (small?16:22);
    if(last && !calm && now-last<1000/fps-1.5){schedule();return;}
    const dt=last?min(.065,(now-last)/1000):.016;
    last=now;
    if(!calm)clock+=dt;
    if(!origin)origin=clock;
    const intro=calm?1:ease((clock-origin)/1.1);
    const phase=calm?0:clock;
    const a=calm?10:clock-burst;
    const rise=ease(a*3.4), decay=1-ease((a-.18)/1.75), power=rise*decay;
    const follow=1-Math.exp(-dt*8);
    x+=((calm?0:tx)-x)*follow;
    y+=((calm?0:ty)-y)*follow;
    press+=((held && !calm?1:0)-press)*follow;
    hover*=Math.exp(-dt*2.6);
    if(!calm)spin+=dt*(press*1.6+power*7.2+hover*.54);
    const angle=.12*sin(phase*.72)+phase*.19+spin-.96*(1-intro);
    const ca=cos(angle),sa=sin(angle);
    const tiltX=.33+.13*sin(phase*.8)-y*.60+power*.74;
    const tiltY=-.15+.17*sin(phase*.55)+x*.68+.27*press;
    const cx=cos(tiltX),sx=sin(tiltX),cy=cos(tiltY),sy=sin(tiltY);
    const size=r*(.57+.43*intro)*(.98+.028*sin(phase*1.7)+power*.25-.25*press+.048*hover);
    g.clearRect(-w/2-1,-h/2-1,w+2,h+2);
    g.save();
    g.translate(x*r*.10,y*r*.085);
    g.globalAlpha=.2+.8*intro;
    g.fillStyle=fog;
    g.fillRect(-w/2,-h/2,w,h);
    // Small orbital particles have elliptical trajectories. During a tap they
    // stretch into tapered streaks, then dissolve before the next idle frame.
    const travel=clamp(a/1.65);
    for(const star of stars) {
      const flying=travel<1;
      if(!flying && star.z>.47) continue;
      const theta=star.t+phase*(.18+star.z*.2)+spin*.35;
      const distance=(1.1+.68*star.d)*(1-press*.36);
      const step=flying?ease(travel)*(.42+star.z*1.55):0;
      const dx=cos(theta)*(1.26+.3*star.d);
      const dy=sin(theta)*(.61+.18*star.z)-.21*dx;
      const u=(distance+step)*r*dx,v=(distance+step)*r*dy;
      const fade=clamp((w*.5-Math.abs(u)-9)/38)*clamp((h*.5-Math.abs(v)-7)/24);
      const spark=(.5+.5*sin(star.t*13+phase*1.5));
      const opacity=star.z>.47 ? power*.88 : (.13+.37*spark+power*.3);
      g.globalAlpha=clamp(opacity)*fade*intro;
      g.fillStyle=g.strokeStyle=star.d>.62 ? (dark?"#54eae9":"#07aaaf") : (dark?"#a0afff":"#596ff5");
      g.beginPath();
      if (flying && power>.05) {
        g.moveTo(u,v);g.lineTo(u-dx*power*(6+19*star.z),v-dy*power*(6+19*star.z));
        g.lineWidth=.5+star.z;g.stroke();
      } else {g.arc(u,v,.45+star.z*1.8,0,tau);g.fill();}
    }
    if(travel<1) {
      for(let k=0;k<3;k++){
        const t=clamp((a-.08*k)/1.37);
        g.save();
        g.rotate(-.28+.12*k);
        g.globalAlpha=clamp(.46*Math.sin(t*Math.PI)*(1-t));
        g.strokeStyle=base;g.lineWidth=1.1;
        g.beginPath();g.ellipse(0,0,r*(.7+2.34*ease(t)),r*(.7+.83*ease(t)),0,0,tau);g.stroke();
        g.restore();
      }
    }
    g.lineJoin="round"; g.lineCap="round";
    // Different phases at each radius braid the filaments together. Perspective
    // and depth give two near folds and an opening through the center.
    const bands=small?39:51, segments=small?84:108;
    const warp=.28*sin(phase*.88)+.6*power;
    for(let i=0;i<bands;i++){
      const q=i/(bands-1),t=q*2-1;
      const bend=t*(2.12+warp)+.53*sin(phase*.76);
      g.beginPath();
      for(let j=0;j<segments;j++){
        const b=tau*j/segments;
        const fold=b*3+bend;
        const rad=.661+.235*t+(.145+.028*cos(phase))*cos(fold)+.041*sin(b*2-phase*.5);
        const px=rad*cos(b),py=rad*sin(b);
        const pz=.26*sin(fold)+.1*sin(2*b-phase*.69)+.08*t;
        const vy=py*cx-pz*sx,vz=pz*cx+py*sx;
        const vx=px*cy+vz*sy;
        const factor=size*(1+.17*(vz*cy-px*sy));
        const xx=(vx*ca-vy*sa)*factor,yy=(vx*sa+vy*ca)*factor;
        if(j===0)g.moveTo(xx,yy);else g.lineTo(xx,yy);
      }
      g.closePath();
      g.globalAlpha=clamp((.63+.23*cos(q*10-phase*1.16)+power*.18)*intro);
      g.strokeStyle=base;
      g.lineWidth=i===0||i===bands-1 ? 1.16 : small ? .91 : .86;
      g.stroke();
      const gleam=pow(.5+.5*cos(q*8.4-phase*1.28),16);
      if(gleam>.16){
        g.globalAlpha=gleam*(dark ? .52 : .43)*intro;
        g.strokeStyle="#ddffff";g.lineWidth=.68;g.stroke();
      }
    }
    g.restore();
    if(!calm)schedule();
  }
  function schedule(){if(!frame && !disposed && seen && !document.hidden)frame=requestAnimationFrame(paint);}
  function refresh(){cancelAnimationFrame(frame);frame=0;last=0;schedule();}
  function move(e:PointerEvent){
    if(reduce.matches || (e.pointerType!=="mouse" && !held))return;
    const rect=button.getBoundingClientRect();
    tx=2*clamp((e.clientX-rect.left)/rect.width)-1;
    ty=2*clamp((e.clientY-rect.top)/rect.height)-1;
    hover=1;schedule();
  }
  function reset(){held=false;tx=0;ty=0;}
  function detonate(){
    if(reduce.matches || clock-burst<.8)return;
    burst=clock; schedule();
  }
  const abort=new AbortController();
  const options={signal:abort.signal};
  button.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0 || reduce.matches)return;
    held=true;button.setPointerCapture(e.pointerId);move(e);
  },options);
  button.addEventListener("pointermove",move,options);
  button.addEventListener("pointerleave",()=>{if(!held)reset();},options);
  button.addEventListener("pointercancel",reset,options);
  button.addEventListener("pointerup",e=>{if(held && e.isPrimary){reset();detonate();}},options);
  button.addEventListener("click",e=>{if(!e.detail)detonate();},options);
  button.addEventListener("contextmenu",e=>e.preventDefault(),options);
  window.addEventListener("blur",reset,options);
  document.addEventListener("visibilitychange",refresh,options);
  reduce.addEventListener("change",()=>{reset();refresh();},options);
  const io=new IntersectionObserver(entries=>{seen=entries[0].isIntersecting;refresh();});
  const ro=new ResizeObserver(measure);
  const theme=new MutationObserver(measure);
  io.observe(button);ro.observe(canvas);ro.observe(button);
  theme.observe(root,{attributes:true,attributeFilter:["data-theme"]});
  measure();
  return ()=>{disposed=true;cancelAnimationFrame(frame);abort.abort();theme.disconnect();ro.disconnect();io.disconnect();};
}
