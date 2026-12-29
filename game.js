(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const ui = { speed:$("speed"), distance:$("distance"), score:$("score"), best:$("bestDistance"),
    overlay:$("overlay"), title:$("overlayTitle"), tag:$("overlayTag"), text:$("overlayText"),
    start:$("startBtn"), status:$("statusText"), progress:$("progressBar"), pause:$("pauseChip") };

  let W=0,H=0, running=false, paused=false, gameOver=false, last=0, distance=0, score=0, speed=0, best=Number(localStorage.getItem("apexBest")||0);
  let player={x:0,lane:0}, traffic=[], particles=[], keys={}, roadOffset=0, spawnTimer=0, soundOn=false;
  const lanes=3, maxSpeed=230;
  ui.best.textContent=String(best).padStart(4,"0")+" ";

  function resize(){
    const r=canvas.getBoundingClientRect(), dpr=Math.min(devicePixelRatio||1,2);
    W=r.width; H=r.height; canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  addEventListener("resize",resize); resize();

  function roadAt(y){
    const t=y/H, topW=W*.22, bottomW=W*.78;
    const half=topW+(bottomW-topW)*t;
    const center=W*.5 + Math.sin(roadOffset*.0007+t*2)*W*.018;
    return {left:center-half/2,right:center+half/2,center,half};
  }
  function polygon(points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill();}
  function drawBackground(){
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,"#102638");sky.addColorStop(.48,"#36535b");sky.addColorStop(1,"#182b2c");ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    const sun=ctx.createRadialGradient(W*.78,H*.17,2,W*.78,H*.17,H*.2);sun.addColorStop(0,"#ffe5a0aa");sun.addColorStop(1,"#ffe5a000");ctx.fillStyle=sun;ctx.fillRect(0,0,W,H*.5);
    polygon([[0,H*.39],[0,H*.28],[W*.08,H*.22],[W*.15,H*.31],[W*.25,H*.2],[W*.36,H*.34],[W*.49,H*.23],[W*.62,H*.32],[W*.75,H*.19],[W*.88,H*.29],[W,H*.22],[W,H*.43]],"#1b333c");
    for(let i=0;i<24;i++){let x=i*W/22, y=H*(.31+(i%4)*.018), h=H*(.035+(i%5)*.012);ctx.fillStyle=i%2?"#213c43":"#29464b";ctx.fillRect(x,y, W*.025,h);}
    ctx.fillStyle="#1a352b";ctx.fillRect(0,H*.43,W,H*.57);
    for(let i=0;i<18;i++){let y=((i/18*H+roadOffset*.55)%H), t=y/H, xL=roadAt(y).left-W*.06, xR=roadAt(y).right+W*.06, s=.25+t*.85;
      [xL,xR].forEach((x,j)=>{ctx.fillStyle="#142b28";ctx.fillRect(x-3*s,y-18*s,6*s,18*s);polygon([[x,y-48*s],[x-14*s,y-10*s],[x+14*s,y-10*s]],j?"#24483b":"#1d4037");});
    }
  }
  function drawRoad(){
    const slices=70;
    for(let i=0;i<slices;i++){
      const y1=i/slices*H,y2=(i+1)/slices*H, a=roadAt(y1),b=roadAt(y2);
      const stripe=Math.floor((y1+roadOffset*.8)/34)%2;
      polygon([[a.left,y1],[a.right,y1],[b.right,y2],[b.left,y2]],stripe?"#343b43":"#30373f");
      const curbA=5+y1/H*8,curbB=5+y2/H*8;
      polygon([[a.left-curbA,y1],[a.left,y1],[b.left,y2],[b.left-curbB,y2]],stripe?"#e7e8e1":"#d34c4c");
      polygon([[a.right,y1],[a.right+curbA,y1],[b.right+curbB,y2],[b.right,y2]],stripe?"#e7e8e1":"#d34c4c");
      for(let lane=1;lane<lanes;lane++){
        if(Math.floor((y1+roadOffset)/45)%2===0){let xa=a.left+a.half/lanes*lane,xb=b.left+b.half/lanes*lane;
          polygon([[xa-1,y1],[xa+1,y1],[xb+1.5,y2],[xb-1.5,y2]],"#dce1d8a8");}
      }
    }
    const b=roadAt(H);ctx.shadowBlur=15;ctx.shadowColor="#5bd9e8";ctx.strokeStyle="#72d8db";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(roadAt(0).left,0);ctx.lineTo(b.left,H);ctx.moveTo(roadAt(0).right,0);ctx.lineTo(b.right,H);ctx.stroke();ctx.shadowBlur=0;
  }
  function drawCar(x,y,w,h,color,playerCar=false){
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle="#0009";ctx.beginPath();ctx.ellipse(0,h*.45,w*.72,h*.18,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#080c10";ctx.fillRect(-w*.53,-h*.2,w*.18,h*.48);ctx.fillRect(w*.35,-h*.2,w*.18,h*.48);
    const g=ctx.createLinearGradient(-w/2,0,w/2,0);g.addColorStop(0,"#10151b");g.addColorStop(.25,color);g.addColorStop(.72,color);g.addColorStop(1,"#10151b");
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-w*.42,h*.42);ctx.lineTo(-w*.5,-h*.18);ctx.lineTo(-w*.3,-h*.48);ctx.quadraticCurveTo(0,-h*.58,w*.3,-h*.48);ctx.lineTo(w*.5,-h*.18);ctx.lineTo(w*.42,h*.42);ctx.closePath();ctx.fill();
    polygon([[-w*.29,-h*.2],[-w*.2,-h*.42],[w*.2,-h*.42],[w*.29,-h*.2]],"#152b39");
    ctx.fillStyle="#a8d6e0";ctx.globalAlpha=.55;ctx.fillRect(-w*.2,-h*.38,w*.4,h*.035);ctx.globalAlpha=1;
    if(playerCar){ctx.fillStyle="#d7ff43";ctx.fillRect(-w*.035,-h*.08,w*.07,h*.4);}
    ctx.fillStyle="#f8e8b2";ctx.fillRect(-w*.38,h*.22,w*.17,h*.055);ctx.fillRect(w*.21,h*.22,w*.17,h*.055);
    ctx.fillStyle="#ed3f4b";ctx.fillRect(-w*.37,-h*.06,w*.13,h*.045);ctx.fillRect(w*.24,-h*.06,w*.13,h*.045);
    ctx.restore();
  }
  function draw(){
    ctx.clearRect(0,0,W,H);drawBackground();drawRoad();
    traffic.sort((a,b)=>a.y-b.y).forEach(car=>{const t=car.y/H, road=roadAt(car.y), x=road.left+road.half*(car.lane+.5)/3, w=18+t*35,h=34+t*58;drawCar(x,car.y,w,h,car.color);});
    const road=roadAt(H*.84), px=road.left+road.half*(player.lane+.5)/3;
    player.x=px;drawCar(px,H*.84,Math.max(32,W*.052),Math.max(60,H*.13),"#d7ff43",true);
    if(speed>150){ctx.strokeStyle="#c7f4ff55";ctx.lineWidth=1;for(let i=0;i<12;i++){let x=(i*97+roadOffset*2)%W;let y=(i*71+roadOffset*4)%H;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+18+speed/10);ctx.stroke();}}
  }
  function spawnTraffic(){
    const lane=Math.floor(Math.random()*3), colors=["#e35c50","#4e9fca","#d7dce2","#b17bd5","#e6a94f"];
    traffic.push({lane,y:-60,color:colors[Math.floor(Math.random()*colors.length)],passed:false});
  }
  function collide(a,b){
    const py=H*.84, px=roadAt(py).left+roadAt(py).half*(player.lane+.5)/3;
    const cx=roadAt(b.y).left+roadAt(b.y).half*(b.lane+.5)/3;
    return Math.abs(px-cx)<W*.045 && Math.abs(py-b.y)<H*.075;
  }
  function endGame(){
    running=false;gameOver=true;speed=0;ui.status.textContent="RUN COMPLETE";
    if(distance>best){best=Math.floor(distance);localStorage.setItem("apexBest",best);ui.best.textContent=String(best).padStart(4,"0")+" ";}
    ui.tag.textContent="RACE OVER";ui.title.innerHTML="YOU HIT<br><em>THE LIMIT.</em>";
    ui.text.textContent=`Distance: ${Math.floor(distance)} m  •  Score: ${Math.floor(score).toString().padStart(6,"0")}`;
    ui.start.textContent="RACE AGAIN  →";ui.overlay.classList.remove("hidden");
  }
  function update(dt){
    const accel=keys.ArrowUp||keys.w||keys.W, brake=keys.ArrowDown||keys.s||keys.S;
    speed=Math.max(0,Math.min(maxSpeed,speed+(accel?95:brake?-190:-30)*dt));
    if(keys.ArrowLeft||keys.a||keys.A)player.lane=Math.max(0,player.lane-4*dt);
    if(keys.ArrowRight||keys.d||keys.D)player.lane=Math.min(2,player.lane+4*dt);
    player.lane=Math.max(0,Math.min(2,player.lane));
    const travel=speed*dt*.95;distance+=travel*.12;score+=travel*.8;roadOffset+=travel*4;
    spawnTimer-=dt;if(spawnTimer<=0){spawnTraffic();spawnTimer=Math.max(.42,1.25-speed/300);}
    traffic.forEach(car=>{car.y+=travel*2.7+H*.19*dt;if(!car.passed&&car.y>H*.84){car.passed=true;score+=250;}if(collide(null,car))endGame();});
    traffic=traffic.filter(c=>c.y<H+100);
    ui.speed.textContent=String(Math.round(speed)).padStart(3,"0");
    ui.distance.innerHTML=String(Math.floor(distance)).padStart(4,"0")+' <small>M</small>';
    ui.score.textContent=String(Math.floor(score)).padStart(6,"0");
    ui.progress.style.width=`${(distance%1000)/10}%`;
  }
  function frame(now){
    const dt=Math.min((now-last)/1000||0,.04);last=now;
    if(running&&!paused)update(dt);draw();requestAnimationFrame(frame);
  }
  function start(){
    traffic=[];distance=0;score=0;speed=0;roadOffset=0;spawnTimer=.7;player.lane=1;gameOver=false;paused=false;running=true;
    ui.overlay.classList.add("hidden");ui.pause.classList.remove("visible");ui.status.textContent="RACE IN PROGRESS";
  }
  function togglePause(){
    if(!running)return;paused=!paused;ui.pause.classList.toggle("visible",paused);ui.status.textContent=paused?"PAUSED":"RACE IN PROGRESS";
  }
  addEventListener("keydown",e=>{
    if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," "].includes(e.key))e.preventDefault();
    keys[e.key]=true;if(e.key===" "&&!e.repeat)togglePause();
  });
  addEventListener("keyup",e=>keys[e.key]=false);
  ui.start.addEventListener("click",start);
  $("soundToggle").addEventListener("click",()=>{soundOn=!soundOn;$("soundToggle").innerHTML=soundOn?"♫ <span>ON</span>":"♫ <span>SOUND</span>";});
  requestAnimationFrame(frame);
})();