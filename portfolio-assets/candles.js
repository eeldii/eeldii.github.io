(() => {
  const chart = document.querySelector('.price-chart');
  const canvas = chart.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const toggle = chart.querySelector('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = false, frame, lastTime;
  let width, height, ratio, ink, muted, paper, amber, grain;

  // A bounded, reproducible synthetic price series. Keep only the visible
  // bars plus enough history to identify local highs and lows.
  let seed = 7943;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bars = [];
  let previous = .28, target = .28, remaining = 0, direction = 1;
  let barsSinceZone=45;
  function append() {
    if (!remaining) {
      target = direction > 0 ? .59 + random()*.27 : .14 + random()*.28;
      remaining = 9 + Math.floor(random()*22);
      direction *= -1;
    }
    const open = previous;
    const change = (target-open)/remaining-- + (random()-.5)*.136;
    const close = Math.max(.09,Math.min(.91,open+change));
    const high = Math.max(open,close) + random()**2*.064 + .007;
    const low = Math.min(open,close) - random()**2*.064 - .007;
    bars.push({open,close,high,low,texture:random()});
    previous = close;
    if (bars.length>240) bars.shift();
    // Confirm an extremum once, after 12 later bars have closed.
    // Keep that decision with its candle as history scrolls offscreen.
    if(++barsSinceZone>=45 && bars.length>=38){
      const candidate=bars.at(-14);
      const nearby=bars.slice(-38,-1);
      const peak=candidate.high>.57 && nearby.every(b=>b.high<=candidate.high);
      const trough=candidate.low<.4 && nearby.every(b=>b.low>=candidate.low);
      if(peak || trough){
        candidate.zone=peak?'high':'low';
        barsSinceZone=0;
      }
    }
  }
  for(let i=0;i<240;i++) append();
  let elapsed=0, minutes=14*60, completed=0;
  const duration=560;
  const frameInterval=1000/12;
  let nextDraw=0;

  function resize() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    ratio=Math.min(3,Math.max(2,Math.ceil(devicePixelRatio)));
    canvas.width=width*ratio;
    canvas.height=height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const style=getComputedStyle(chart);
    [ink,muted,paper,amber]=['--ink','--secondary','--paper','--accent']
      .map(key=>style.getPropertyValue(key).trim());

    // Cache the stipple for the price ranges and the dust around each wick.
    const tile=document.createElement('canvas');
    tile.width=tile.height=128*ratio;
    const dots=tile.getContext('2d');
    dots.scale(ratio,ratio);
    dots.fillStyle=ink;
    for(let i=0;i<5900;i++){
      dots.globalAlpha=Math.random()**1.5;
      const size=.32+Math.random()*.73;
      dots.fillRect(Math.random()*128,Math.random()*128,size,size);
    }
    grain=ctx.createPattern(tile,'repeat');
    draw();
  }

  // Indicators use the very same closes shown on the chart, including
  // the forming candle. RSI uses Wilder's 14-period smoothing.
  function indicators({live,x,y,right,top,bottom,axis}) {
    const points=[];
    let gain=0,loss=0,sum=0,squares=0;
    for(let i=0;i<bars.length;i++){
      const c=i===bars.length-1 ? live : bars[i].close;
      const delta=c-bars[i].open;
      const weight=i<14 ? i : 13;
      gain=(weight*gain+Math.max(delta,0))/(weight+1);
      loss=(weight*loss+Math.max(-delta,0))/(weight+1);
      sum+=c;
      squares+=c*c;
      if(i>=20){
        const old=bars[i-20].close;
        sum-=old;
        squares-=old*old;
      }
      if(i<19 || x(i)<-8) continue;
      const mean=sum/20;
      const band=2*Math.sqrt(Math.max(0,squares/20-mean*mean));
      const rsi=gain+loss ? gain/(gain+loss) : .5;
      points.push([x(i),y(mean),y(mean+band),y(mean-band),axis-rsi*(axis-bottom)]);
    }
    if(!points.length) return;
    ctx.save();
    ctx.fillStyle=muted;
    ctx.globalAlpha=.35;
    ctx.fillRect(0,axis,right,1);
    ctx.globalAlpha=1;
    ctx.fillText('RSI 14',width-4,(axis+bottom)/2);
    for(const level of [.3,.7]){
      ctx.globalAlpha=.23;
      for(let j=0;j<right;j+=5) ctx.fillRect(j,axis-level*(axis-bottom),2,.7);
    }

    for(let k=1;k<=4;k++){
      ctx.save();
      ctx.beginPath();
      ctx.rect(0,k===4?bottom:top,right,k===4?axis-bottom:bottom-top);
      ctx.clip();
      ctx.strokeStyle=k===1 ? amber : ink;
      ctx.lineWidth=k===1 ? 1.3 : 1;
      if(k===2 || k===3) ctx.setLineDash([3,3]);
      ctx.globalAlpha=k===1 ? .9 : k===4 ? .8 : .48;
      ctx.beginPath();
      for(const p of points) ctx.lineTo(p[0],p[k]);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function draw() {
    const right=width-56, top=40, axis=height-28;
    const bottom=axis-Math.max(44,height*.17);
    const span=bottom-top;
    if(span<=0 || right<=0) return;
    const step=Math.max(4.5,Math.min(7,right/106));
    const phase=elapsed/duration;
    const x=i=>right-step*(bars.length-i+phase);
    const y=v=>bottom-v*span;
    const price=v=>(157.3+v).toFixed(3);
    const start=Math.max(12,bars.length-Math.ceil(right/step)-40);
    ctx.clearRect(0,0,width,height);
    ctx.font='10px Menlo, monospace';
    ctx.textBaseline='middle';
    ctx.textAlign='right';
    ctx.lineWidth=1;
    ctx.fillStyle=muted;
    const latest=bars.at(-1);
    const live=latest.open+(latest.close-latest.open)*phase;
    // Keep the grain attached to its candles as they slide past the axis.
    grain.setTransform(new DOMMatrix().translate(-((completed+phase)*step%128),0).scale(1/ratio));
    const divisions=span<280?5:10;
    for(let i=0;i<=divisions;i++){
      const level=i/divisions;
      ctx.globalAlpha=.78;
      if(Math.abs(y(level)-y(live))>16) ctx.fillText(price(level),width-4,y(level));
      ctx.globalAlpha=.36;
      ctx.fillRect(right,y(level),5,1);
    }
    ctx.fillRect(right,top,1,span);
    ctx.fillRect(0,bottom,right,1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,top,right,height-top);
    ctx.clip();
    ctx.textAlign='center';

    for(let i=start;i<bars.length;i++){
      const px=x(i);
      const minute=(minutes-5*(bars.length-1-i)+1440)%1440;
      if(minute%(step<5.5?120:60)===0){
        ctx.fillStyle=muted;
        ctx.globalAlpha=.75*Math.max(0,Math.min(1,(right-px-17)/12));
        ctx.fillText(String(minute/60).padStart(2,'0')+':00',px,axis+16);
        ctx.fillRect(px,axis,1,4);
        ctx.globalAlpha=.07;
        ctx.fillRect(px,top,1,span);
      }
      const bar=bars[i];
      if(!bar.zone) continue;
      const peak=bar.zone==='high';
      const level=y(peak?bar.high:bar.low);
      const length=Math.min(23,bars.length-1-i)*step;
      ctx.fillStyle=grain;
      ctx.globalAlpha=.62;
      ctx.fillRect(px,level,length,span*(peak ? .08 : -.08));
      ctx.globalAlpha=.14;
      ctx.fillRect(px,level,length,y(.5)-level);
      ctx.fillStyle=ink;
      ctx.globalAlpha=.48;
      ctx.fillRect(px,level,length,.8);
      ctx.fillRect(px,level,1,peak?-9:9);
      ctx.globalAlpha=1;
      ctx.fillStyle=amber;
      ctx.shadowColor=amber;
      ctx.shadowBlur=9*ratio;
      ctx.beginPath();
      ctx.arc(px,level+(peak?-10:10),2.3,0,Math.PI*2);
      ctx.fill();
      ctx.shadowBlur=0;
    }
    ctx.restore();
    ctx.fillStyle=muted;
    ctx.globalAlpha=.45;
    for(let j=right;j>0;j-=5) ctx.fillRect(j,y(live),2,1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,top,right,span);
    ctx.clip();
    for(let i=start;i<bars.length;i++){
      const b=bars[i], px=x(i);
      if(px< -12) continue;
      const progress=b===latest?phase:1;
      const close=b===latest?live:b.close;
      const high=y(b.open+(b.high-b.open)*progress);
      const low=y(b.open+(b.low-b.open)*progress);
      const body=Math.max(1.2,Math.abs(y(b.open)-y(close)));
      const upper=y(Math.max(b.open,close));
      const size=step*.58;
      const up=close>=b.open;
      // Use a candle-specific pencil stroke so the edges travel with the bar.
      const lean=(b.texture-.5)*1.6;
      ctx.fillStyle=grain;
      ctx.globalAlpha=.38+b.texture*.36;
      ctx.fillRect(px-step/2,high-12-b.texture*34,step,low-high+30+b.texture*52);
      ctx.globalAlpha=.93;
      ctx.fillRect(px-step,high-5,step*2,low-high+10);

      ctx.strokeStyle=ctx.fillStyle=ink;
      ctx.shadowColor=ink;
      ctx.shadowBlur=8*ratio;
      ctx.globalAlpha=up ? .92 : .52;
      ctx.fillRect(px-size/2,upper,size,body);
      ctx.shadowBlur=2.5*ratio;
      ctx.globalAlpha=.92;
      ctx.lineWidth=.76;
      ctx.beginPath();
      ctx.moveTo(px+lean,high);
      ctx.lineTo(px,upper);
      ctx.lineTo(px-lean*.5,low);
      ctx.stroke();
      ctx.shadowBlur=0;

      // Fine broken hatching around the bright core, with a slight flicker.
      ctx.beginPath();
      for(let j=0;j<12;j++){
        const side=j%2?1:-1;
        const offset=side*(size*.42+Math.random()**2*2.6);
        const startY=upper+Math.random()*(body+6)-3;
        ctx.moveTo(px+offset,startY);
        ctx.lineTo(px+offset+lean,startY+(Math.random()-.5)*(body+13));
      }
      ctx.lineWidth=.42;
      ctx.globalAlpha=.48;
      ctx.stroke();
      ctx.globalAlpha=.79;
      ctx.fillStyle=grain;
      ctx.fillRect(px-size/2,upper-4,size,body+8);
    }
    ctx.restore();
    ctx.globalAlpha=1;
    ctx.fillStyle=ink;
    indicators({live,x,y,right,top,bottom,axis});
    ctx.fillRect(right+3,y(live)-9,53,18);
    ctx.fillStyle=paper;
    ctx.fillText(price(live),width-4,y(live));
  }

  function animate(now) {
    frame=requestAnimationFrame(animate);
    if(now<nextDraw) return;
    if(lastTime!==undefined) elapsed+=Math.min(now-lastTime,200);
    nextDraw=now+frameInterval-(now-nextDraw)%frameInterval;
    lastTime=now;
    if(elapsed>=duration) {
      elapsed-=duration;
      completed++;
      minutes=(minutes+5)%1440;
      append();
    }
    draw();
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastTime=undefined;
    nextDraw=0;
    toggle.setAttribute('aria-label',paused?'Play chart':'Pause chart');
    toggle.querySelector('path').setAttribute('d',paused?'M2 1L11 6 2 11Z':'M2 1h3v10H2zm5 0h3v10H7z');
    if(visible && !paused && !document.hidden) frame=requestAnimationFrame(animate);
  }
  toggle.addEventListener('click',()=>{paused=!paused;sync()});
  reduced.addEventListener('change',()=>{paused=reduced.matches;sync()});
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(chart);
  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(resize).observe(document.documentElement,{attributeFilter:['data-theme']});
  resize();
  sync();
})();
