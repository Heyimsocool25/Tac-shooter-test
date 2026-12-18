// Procedural placeholder sounds (WebAudio). Replace with samples later.
export class Sfx{
  constructor(){this.ctx=null}
  init(){this.ctx??=new AudioContext();this.ctx.resume()}
  noise(dur,vol,freq=1200,type='lowpass'){
    if(!this.ctx)return;const c=this.ctx,n=c.createBuffer(1,Math.max(1,c.sampleRate*dur|0),c.sampleRate),d=n.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**2;
    const s=c.createBufferSource();s.buffer=n;const f=c.createBiquadFilter();f.type=type;f.frequency.value=freq;
    const g=c.createGain();g.gain.value=vol*(this.vol??1);s.connect(f).connect(g).connect(c.destination);s.start();
  }
  shot(d){this.noise(d.pellets>1?.25:.13,d.supp?.12:.45,d.cat==='SG'?900:d.cat==='PST'?2600:1800)}
  step(v=.12){this.noise(.07,v,500)}
  click(){this.noise(.03,.2,4000)}
  reload(){this.noise(.15,.2,2500)}
}
