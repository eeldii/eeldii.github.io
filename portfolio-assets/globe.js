// Orthographic projection of Natural Earth land samples onto a unit sphere.
function createGlobe(canvas, markets, select) {
  const ctx=canvas.getContext('2d');
  const radians=Math.PI/180;
  const {sin,cos,PI}=Math;
  const toggle=document.querySelector('.globe-toggle');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches, inView=false, frame, last=0;
  let longitude=-78*radians, latitude=22*radians, destination, holdUntil=0;
  let selected, drag, hover, width, height, radius, ink, amber, paper;
  const hits=[];
  const particles=[];
  const mask=document.createElement('canvas');
  mask.width=2000;
  mask.height=800;
  const paint=mask.getContext('2d');
  paint.scale(2,2);
  const ids=new Map(markets.map((m,i)=>[m.id,i+1]));
  for(const [id,path] of marketCountryPaths){
    paint.fillStyle='rgb('+(ids.get(id)||255)+',0,0)';
    paint.fill(new Path2D(path),'evenodd');
  }
  const pixels=paint.getImageData(0,0,2000,800).data;
  function sphere(lon,lat){
    return [sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat)];
  }
  const codes={'840':'US','124':'CA','076':'BR','826':'UK','250':'FR','276':'DE',
    '246':'FI','356':'IN','156':'CN','392':'JP','036':'AU','410':'KR'};
  let routeTime=0;
  // Sample the original offshore curves in geographic coordinates so the
  // route, its particles and the land share one projection and horizon.
  const tankerRoutes = [
    {start: [-72, 36], curves: [[[-47, 45], [-13, 39]]], seconds: 27, phase: 5},
    {start: [-36, -22], curves: [[[-23, -29], [-5, -33]]], seconds: 23, phase: 3},
    {start: [61, 22], curves: [[[67, 5], [78, 4]], [[86, 2], [94, 3]]], seconds: 25, phase: 8},
    {start: [145, 34], curves: [[[150, 23], [151, 12]], [[154, 2], [165, -12]], [[165, -20], [156, -32]]], seconds: 32, phase: 12},
    {start: [-179, -28], curves: [[[-149, -34], [-116, -31]]], seconds: 29, phase: 10},
  ];

  function routePoint(route,t){
    const u=t*route.curves.length;
    const i=Math.min(Math.floor(u),route.curves.length-1);
    const start=i ? route.curves[i-1][1] : route.start;
    const [control,end]=route.curves[i];
    const f=u-i;
    const coord=k=>radians*((1-f)**2*start[k]+2*f*(1-f)*control[k]+f*f*end[k]);
    return sphere(coord(0),coord(1));
  }
  function drawRoutes(project){
    ctx.save();
    ctx.fillStyle=ink;
    ctx.shadowColor=ink;
    for(const route of tankerRoutes){
      const count=Math.round(radius*route.seconds/175);
      ctx.beginPath();
      for(let i=0;i<=count;i++){
        const [x,y,z]=project(routePoint(route,i/count));
        if(z<=0) continue;
        ctx.moveTo(x+1,y);
        ctx.arc(x,y,.9,0,2*PI);
      }
      ctx.globalAlpha=.55;
      ctx.shadowBlur=5;
      ctx.fill();
      for(const offset of [0,.5]){
        const t=((routeTime+route.phase)/route.seconds+offset)%1;
        for(let j=4;j>=0;j--){
          const f=t-j*.009;
          if(f<0) continue;
          const [x,y,z]=project(routePoint(route,f));
          if(z<=0) continue;
          ctx.globalAlpha=Math.min(1,f*16,(1-f)*16,z*9)*(1-j*.19);
          ctx.shadowBlur=j?3:10;
          ctx.beginPath();
          ctx.arc(x,y,j?1.6-j*.2:2.4,0,2*PI);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // Sample uniformly by surface area, then keep the points on land.
  for(let i=0;i<165000;i++){
    const lon=(Math.random() * 2-1)*PI, lat=Math.asin(Math.random()*2-1);
    const row=Math.floor((82-lat/radians)*800/142);
    if(row<0 || row>=800) continue;
    const pos=4*(row*2000+Math.floor((lon/PI+1)*1000));
    if(pixels[pos+3]<128) continue;
    const rim=!pixels[pos+7] || !pixels[pos-1] || !pixels[pos+8003] || !pixels[pos-7997];
    const point=sphere(lon,lat);
    particles.push([...point,pixels[pos],rim?1.55:.45+Math.random()**2*.96,
      rim ? .94 : .16+Math.random()*.72,1+(Math.random()-.5)*.009]);
  }
  const lines=[];
  for(let lon=0;lon<360;lon+=20){
    const line=[];
    for(let lat=-90;lat<=90;lat+=3) line.push(sphere(lon*radians,lat*radians));
    lines.push(line);
  }
  for(let lat=-75;lat<=75;lat+=15){
    const line=[];
    for(let lon=0;lon<=360;lon+=3) line.push(sphere(lon*radians,lat*radians));
    lines.push(line);
  }

  function draw(){
    const cx=width/2,cy=height/2;
    const a=cos(longitude), b=sin(longitude), c=cos(latitude), d=sin(latitude);
    function project([x,y,z]){
      const depth=x*b+z*a;
      return [cx+radius*(x*a-z*b),cy-radius*(y*c-depth*d),depth*c+y*d];
    }
    ctx.clearRect(0,0,width,height);
    ctx.strokeStyle=ink;
    ctx.globalAlpha=.22;
    ctx.lineWidth=.7;
    ctx.beginPath();
    ctx.arc(cx,cy,radius,0,2*PI);
    ctx.shadowColor=ink;
    ctx.shadowBlur=14;
    ctx.stroke();
    ctx.shadowBlur=0;
    ctx.globalAlpha=.16;
    ctx.beginPath();
    for(const line of lines){
      let pen=false;
      for(const point of line){
        const [x,y,z]=project(point);
        if(z>=0){
          if(pen) ctx.lineTo(x,y);
          else ctx.moveTo(x,y);
        }
        pen=z>=0;
      }
    }
    ctx.stroke();
    const active=ids.get(selected?.id);
    const scale=Math.min(1.3,radius/210);
    ctx.fillStyle=ink;
    let highlighted=false;
    for(const p of particles){
      const depth=p[0]*b+p[2]*a;
      const front=depth*c+p[1]*d;
      if(front<=0) continue;
      const isActive=p[3]===active;
      if(isActive!==highlighted){
        ctx.fillStyle=isActive ? amber : ink;
        highlighted=isActive;
      }
      const r=radius*p[6];
      const size=p[4]*scale*(isActive?1.32:1);
      ctx.globalAlpha=p[5];
      ctx.fillRect(cx+r*(p[0]*a-p[2]*b),cy-r*(p[1]*c-depth*d),size,size);
    }
    // A soft bloom beneath the sharp foreground markers.
    ctx.save();
    ctx.globalAlpha=.42;
    ctx.filter='blur(4px)';
    ctx.drawImage(canvas,0,0,width,height);
    ctx.restore();
    drawRoutes(project);
    hits.length=0;
    for(const market of markets){
      const [x,y,z]=project(sphere(market.point[0]*radians,market.point[1]*radians));
      if(z<.025) continue;
      hits.push({market,x,y,anchorX:x,anchorY:y});
    }
    const focus=hover || selected;
    const size=width<450?13:15;
    // Separate closely spaced markets (especially in Europe), keeping
    // the original location visible at the end of a fine leader line.
    for(let pass=0;pass<10;pass++){
      for(let i=0;i<hits.length;i++){
        const h=hits[i];
        for(const other of hits.slice(i+1)){
          const dx=h.x-other.x,dy=h.y-other.y;
          const dist=Math.hypot(dx,dy)||.01;
          const shift=Math.max(0,2*size+6-dist)/(2*dist);
          h.x+=dx*shift; h.y+=dy*shift;
          other.x-=dx*shift; other.y-=dy*shift;
        }
        h.x=Math.max(size+2,Math.min(width-size-2,h.x));
        h.y=Math.max(size+2,Math.min(height-size-2,h.y));
      }
    }
    ctx.globalAlpha=1;
    ctx.strokeStyle=amber;
    ctx.lineWidth=1;
    for(const h of hits){
      ctx.beginPath();
      ctx.moveTo(h.anchorX,h.anchorY);
      ctx.lineTo(h.x,h.y);
      ctx.stroke();
    }
    ctx.save();
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='bold '+(size-3)+'px Menlo, monospace';
    for(const {market,x,y} of hits){
      const hot=market===focus;
      const r=size+(hot?2:0);
      ctx.shadowColor=amber;
      ctx.shadowBlur=hot?13:5;
      ctx.fillStyle=hot?amber:paper;
      ctx.beginPath();
      ctx.arc(x,y,r,0,2*PI);
      ctx.fill();
      ctx.shadowBlur=0;
      ctx.lineWidth=1.5;
      ctx.stroke();
      if(hot){
        ctx.lineWidth=1;
        ctx.beginPath();
        ctx.arc(x,y,r+4,0,2*PI);
        ctx.stroke();
      }
      ctx.fillStyle=hot?paper:ink;
      ctx.fillText(codes[market.id],x,y+.5);
    }
    ctx.restore();
    const hit=hits.find(h=>h.market===focus);
    if(hit){
      const {x,y}=hit;
      ctx.font='12px Menlo, monospace';
      const w=ctx.measureText(focus.label).width+18;
      // Put the callout on a free side of the marker, never over a button.
      let placement;
      for(const offset of [32,-28,64,-60,96,-92]){
        for(const side of [1,-1]){
          const tx=x+side*26, ty=y+offset;
          const left=Math.min(tx,tx+side*w);
          if(left<2 || left+w>width-2 || ty<22 || ty>height-2) continue;
          const overlap=hits.some(h=>h!==hit && h.x>left-size-3 && h.x<left+w+size+3 &&
            h.y>ty-21-size-3 && h.y<ty+size+3);
          if(!overlap){placement={tx,ty,side};break}
        }
        if(placement) break;
      }
      if(!placement) return;
      const {tx,ty,side:dx}=placement;
      const distance=Math.hypot(tx-x,ty-y);
      ctx.strokeStyle=amber;
      ctx.beginPath();
      ctx.moveTo(x+(tx-x)*(size+6)/distance,y+(ty-y)*(size+6)/distance);
      ctx.lineTo(tx,ty);
      ctx.lineTo(tx+dx*w,ty);
      ctx.stroke();
      ctx.fillStyle=paper;
      ctx.fillRect(Math.min(tx,tx+dx*w),ty-21,w,20);
      ctx.textAlign='center';
      ctx.fillStyle=ink;
      ctx.fillText(focus.label,tx+dx*w/2,ty-7);
    }
  }

  function resize(){
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    radius=Math.min(width,height)*.46;
    const ratio=Math.min(2,devicePixelRatio);
    canvas.width=width*ratio;
    canvas.height=height*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const style=getComputedStyle(canvas);
    [ink,amber,paper]=['--ink','--accent','--paper'].map(k=>style.getPropertyValue(k).trim());
    draw();
  }
  function tick(now){
    if(now-last<50) return;
    const dt=Math.min(100,now-last);
    last=now;
    if(drag) return;
    if(!paused) routeTime+=dt/1000;
    if(destination){
      const t=Math.min(1,(now-destination.start)/900);
      const ease=1-(1-t)**3;
      longitude=destination.from+destination.delta*ease;
      latitude=destination.lat+(destination.to-destination.lat)*ease;
      if(t>=1) destination=null;
    } else if(!paused && !hover && now>holdUntil){
      longitude+=dt*.000085;
      latitude+=(.3-latitude)*.015;
    }
    draw();
  }
  function animate(now){
    tick(now);
    if(!paused || destination) frame=requestAnimationFrame(animate);
  }
  function sync(){
    cancelAnimationFrame(frame);
    toggle.textContent=paused?'Resume globe motion':'Pause globe motion';
    if(inView && (!paused || destination) && !document.hidden) frame=requestAnimationFrame(animate);
  }
  toggle.onclick=()=>{paused=!paused;if(paused) destination=null;sync()};
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()}).observe(canvas);
  new ResizeObserver(resize).observe(canvas);
  reduced.onchange=()=>{paused=reduced.matches;sync()};
  document.addEventListener('visibilitychange',sync);
  new MutationObserver(resize).observe(document.documentElement,{attributeFilter:['data-theme']});
  function nearest(event){
    const rect=canvas.getBoundingClientRect();
    let best=23, result;
    for(const h of hits){
      const distance=Math.hypot(event.clientX-rect.left-h.x,event.clientY-rect.top-h.y);
      if(distance<best){best=distance;result=h.market}
    }
    return result;
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,longitude,latitude};
    destination=null;
  };
  canvas.onpointermove=e=>{
    if(drag){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>4) drag.moved=true;
      if(!drag.moved) return;
      hover=null;
      longitude=drag.longitude-dx/radius;
      latitude=Math.min(1.35,Math.max(-1.35,drag.latitude+dy/radius));
      draw();
    } else {
      const next=nearest(e);
      if(hover!==next){hover=next;canvas.style.cursor=hover?'pointer':'grab';draw()}
    }
  };
  canvas.onpointerleave=()=>{hover=null;draw()};
  canvas.onpointercancel=()=>{drag=null;hover=null};
  canvas.onpointerup=e=>{
    const target=drag && !drag.moved && nearest(e);
    drag=null;
    hover=null;
    holdUntil=performance.now()+2400;
    if(target) select(target,true);
    else draw();
  };
  resize();
  return (market,focus)=>{
    selected=market;
    if(focus){
      const now=performance.now();
      const delta=market.point[0]*radians-longitude;
      const to=market.point[1]*radians*.78;
      hover=null;
      const wasPaused=paused;
      paused=true;
      if(reduced.matches || wasPaused){
        longitude+=delta;
        latitude=to;
        destination=null;
      } else {
        destination={start:now,from:longitude,delta:Math.atan2(sin(delta),cos(delta)),lat:latitude,to};
      }
      sync();
    }
    draw();
  };
}
