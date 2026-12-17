/* Super Platform Adventure — original, Mario-inspired platform game.
   Uses Canvas for smooth gameplay and jQuery for UI + input event handling. */
$(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const $score = $("#score"), $coins = $("#coins"), $lives = $("#lives");
  const $start = $("#startScreen"), $pause = $("#pauseScreen"), $end = $("#endScreen");
  const keys = Object.create(null);

  let state = "start", score = 0, coinCount = 0, lives = 3, cameraX = 0;
  let lastTime = 0, animationId = 0, soundOn = true, audioCtx = null, musicTimer = null;
  let jumpWasDown = false, invulnerable = 0, levelWidth = 3000, particles = [];
  const gravity = 1900;

  const player = { x: 70, y: 300, w: 34, h: 46, vx: 0, vy: 0, onGround: false, facing: 1 };
  const platforms = [
    {x:0,y:475,w:650,h:100},{x:720,y:475,w:500,h:100},{x:1290,y:475,w:580,h:100},
    {x:1940,y:475,w:460,h:100},{x:2480,y:475,w:520,h:100},
    {x:230,y:380,w:125,h:20},{x:430,y:320,w:125,h:20},{x:800,y:370,w:140,h:20},
    {x:1040,y:305,w:125,h:20},{x:1400,y:370,w:140,h:20},{x:1620,y:315,w:120,h:20},
    {x:2050,y:370,w:135,h:20},{x:2300,y:315,w:130,h:20},{x:2630,y:370,w:150,h:20}
  ];
  const pipes = [{x:590,y:395,w:60,h:80},{x:1160,y:385,w:65,h:90},{x:1840,y:385,w:65,h:90},{x:2400,y:390,w:60,h:85}];
  const bricks = [{x:370,y:360},{x:395,y:360},{x:420,y:360},{x:970,y:330},{x:995,y:330},{x:1500,y:330},{x:1525,y:330},{x:2200,y:350},{x:2225,y:350}];
  let coins = [], enemies = [], goal = {x:2870,y:300,w:18,h:175};

  function resetWorld() {
    player.x=70; player.y=300; player.vx=0; player.vy=0; player.onGround=false; player.facing=1;
    cameraX=0; invulnerable=0; particles=[];
    coins = [];
    [[170,420],[270,335],[315,335],[470,275],[520,275],[770,420],[850,325],[900,325],
     [1070,260],[1110,260],[1350,420],[1450,325],[1490,325],[1660,270],[1710,270],
     [1990,420],[2090,325],[2140,325],[2335,270],[2380,270],[2580,420],[2680,325],[2730,325],[2810,420]]
      .forEach(([x,y])=>coins.push({x,y,r:10,taken:false,phase:Math.random()*6}));
    enemies = [{x:520,y:435,w:32,h:34,vx:55,min:470,max:625,alive:true},
      {x:930,y:435,w:32,h:34,vx:65,min:760,max:1190,alive:true},
      {x:1530,y:435,w:32,h:34,vx:70,min:1320,max:1840,alive:true},
      {x:2130,y:435,w:32,h:34,vx:75,min:1970,max:2390,alive:true},
      {x:2670,y:435,w:32,h:34,vx:65,min:2500,max:2840,alive:true}];
    updateHud();
  }
  function updateHud() {
    $score.text(String(score).padStart(6,"0"));
    $coins.text(String(coinCount).padStart(2,"0"));
    $lives.text(lives);
  }

  // Small synthesized sound effects; no audio files required.
  function audio() {
    if (!soundOn) return null;
    try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); if(audioCtx.state==="suspended") audioCtx.resume(); return audioCtx; } catch(e) { return null; }
  }
  function tone(freq, duration=.12, type="square", volume=.045, endFreq=null) {
    const a=audio(); if(!a) return;
    const osc=a.createOscillator(), gain=a.createGain();
    osc.type=type; osc.frequency.setValueAtTime(freq,a.currentTime);
    if(endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq,a.currentTime+duration);
    gain.gain.setValueAtTime(volume,a.currentTime); gain.gain.exponentialRampToValueAtTime(.001,a.currentTime+duration);
    osc.connect(gain); gain.connect(a.destination); osc.start(); osc.stop(a.currentTime+duration);
  }
  function sfx(name) {
    if(name==="jump") { tone(260,.12,"square",.04,520); }
    if(name==="coin") { tone(700,.08,"sine",.055,1050); setTimeout(()=>tone(1050,.1,"sine",.04,1300),65); }
    if(name==="stomp") tone(180,.12,"triangle",.06,90);
    if(name==="hurt") { tone(230,.22,"sawtooth",.045,75); }
    if(name==="win") { [523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.18,"square",.04),i*140)); }
    if(name==="lose") { [440,330,220,130].forEach((f,i)=>setTimeout(()=>tone(f,.25,"triangle",.05),i*180)); }
  }
  function startMusic() {
    stopMusic(); if(!soundOn) return;
    const notes=[262,330,392,330,294,349,440,349]; let i=0;
    musicTimer=setInterval(()=>{ if(state==="playing"&&soundOn) tone(notes[i++%notes.length],.16,"triangle",.012); },260);
  }
  function stopMusic(){ if(musicTimer){clearInterval(musicTimer);musicTimer=null;} }

  function startGame() {
    score=0; coinCount=0; lives=3; resetWorld(); state="playing";
    $start.addClass("hidden"); $pause.addClass("hidden"); $end.addClass("hidden");
    $("#pauseBtn").text("Ⅱ").prop("disabled",false);
    startMusic(); lastTime=performance.now(); cancelAnimationFrame(animationId); animationId=requestAnimationFrame(loop);
  }
  function pauseGame() {
    if(state==="playing"){state="paused";$pause.removeClass("hidden");$("#pauseBtn").text("▶");}
    else if(state==="paused"){state="playing";$pause.addClass("hidden");$("#pauseBtn").text("Ⅱ");lastTime=performance.now();animationId=requestAnimationFrame(loop);}
  }
  function finish(win) {
    if(state!=="playing") return;
    state=win?"won":"lost"; stopMusic();
    if(win) sfx("win"); else sfx("lose");
    $("#endEmoji").text(win?"🏆":"💔");
    $("#endEyebrow").text(win?"LEVEL COMPLETE":"GAME OVER");
    $("#endTitle").text(win?"YOU WIN!":"TRY AGAIN!");
    $("#endMessage").text(win?"You made it to the flag. Brilliant adventure!":"Those Goombas got you this time.");
    $("#finalScore").text(score); $end.removeClass("hidden");
  }

  function rects(a,b) { return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
  function addParticles(x,y,color,count=8) {
    for(let i=0;i<count;i++) particles.push({x,y,vx:(Math.random()-.5)*220,vy:-Math.random()*220-40,life:.55,color});
  }
  function hurt() {
    if(invulnerable>0) return;
    lives--; updateHud(); invulnerable=1.6; player.vy=-440; player.vx=-player.facing*230; sfx("hurt");
    if(lives<=0) finish(false);
  }

  function update(dt) {
    const left=keys.ArrowLeft||keys.a||keys.A, right=keys.ArrowRight||keys.d||keys.D;
    const jump=keys[" "]||keys.ArrowUp||keys.w||keys.W;
    const speed=300;
    if(left&&!right){player.vx=-speed;player.facing=-1;}
    else if(right&&!left){player.vx=speed;player.facing=1;}
    else player.vx*=Math.pow(.0008,dt);
    if(jump&&!jumpWasDown&&player.onGround){player.vy=-690;player.onGround=false;sfx("jump");}
    jumpWasDown=!!jump;

    const oldY=player.y;
    player.x+=player.vx*dt; player.x=Math.max(0,Math.min(levelWidth-player.w,player.x));
    player.vy+=gravity*dt; player.y+=player.vy*dt; player.onGround=false;
    // Land on platforms only while falling.
    if(player.vy>=0){
      for(const p of platforms){
        if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY+player.h<=p.y+5&&player.y+player.h>=p.y){
          player.y=p.y-player.h;player.vy=0;player.onGround=true;
        }
      }
    }
    // Head bumps against the underside of platforms.
    if(player.vy<0){
      for(const p of platforms){
        if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY>=p.y+p.h&&player.y<=p.y+p.h){
          player.y=p.y+p.h;player.vy=0;
        }
      }
    }
    // Coins.
    coins.forEach(c=>{
      if(!c.taken&&rects({x:player.x,y:player.y,w:player.w,h:player.h},{x:c.x-c.r,y:c.y-c.r,w:c.r*2,h:c.r*2})){
        c.taken=true;coinCount++;score+=100;updateHud();sfx("coin");addParticles(c.x,c.y,"#ffdf4f",7);
      }
    });
    // Enemies: stomp from above, otherwise lose a life.
    enemies.forEach(e=>{
      if(!e.alive) return;
      e.x+=e.vx*dt;if(e.x<e.min||e.x+e.w>e.max)e.vx*=-1;
      if(rects(player,e)){
        if(player.vy>80&&oldY+player.h<=e.y+17){
          e.alive=false;player.vy=-430;score+=200;updateHud();sfx("stomp");addParticles(e.x+16,e.y+10,"#a75b31",10);
        } else hurt();
      }
    });
    // Falling into a gap costs a life and returns player to the start.
    if(player.y>H+100){hurt();player.x=Math.max(40,player.x-180);player.y=300;}
    if(invulnerable>0)invulnerable-=dt;
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=500*dt;p.life-=dt;});
    particles=particles.filter(p=>p.life>0);
    cameraX=Math.max(0,Math.min(levelWidth-W,player.x-W*.38));
    if(player.x>goal.x-25) finish(true);
  }

  function roundedRect(x,y,w,h,r,fill,stroke=null) {
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=3;ctx.stroke();}
  }
  function drawBackground() {
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,"#65c9f4");sky.addColorStop(1,"#c9f4ff");ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    // Sun.
    ctx.fillStyle="#ffe77c";ctx.beginPath();ctx.arc(790,85,43,0,Math.PI*2);ctx.fill();
    // Parallax clouds.
    for(let i=0;i<8;i++){
      const x=((i*190-cameraX*.25)%(W+180)+W+180)%(W+180)-70, y=65+(i%3)*55;
      ctx.fillStyle="#ffffffdd";ctx.beginPath();ctx.arc(x,y,22,0,Math.PI*2);ctx.arc(x+24,y-10,28,0,Math.PI*2);ctx.arc(x+53,y,21,0,Math.PI*2);ctx.fill();
    }
    // Distant mountains.
    for(let i=0;i<8;i++){
      const x=i*210-(cameraX*.42%210);
      ctx.fillStyle=i%2?"#8bd5c1":"#79c7b8";ctx.beginPath();ctx.moveTo(x-40,475);ctx.lineTo(x+75,245+(i%3)*28);ctx.lineTo(x+190,475);ctx.fill();
      ctx.fillStyle="#e8fff1";ctx.beginPath();ctx.moveTo(x+47,300+(i%3)*28);ctx.lineTo(x+75,245+(i%3)*28);ctx.lineTo(x+105,306+(i%3)*28);ctx.closePath();ctx.fill();
    }
    // Background bushes.
    for(let i=0;i<18;i++){
      const x=((i*180-cameraX*.72)%(W+120)+W+120)%(W+120)-50;
      ctx.fillStyle="#51bd76";ctx.beginPath();ctx.arc(x,466,30,Math.PI,0);ctx.arc(x+29,466,22,Math.PI,0);ctx.fill();
    }
  }
  function drawWorld() {
    ctx.save();ctx.translate(-cameraX,0);
    // Ground/platforms.
    platforms.forEach(p=>{
      ctx.fillStyle="#b66a36";ctx.fillRect(p.x,p.y,p.w,p.h);
      ctx.fillStyle="#65c94e";ctx.fillRect(p.x,p.y,p.w,12);
      ctx.fillStyle="#8c4b2c";
      for(let x=p.x+12;x<p.x+p.w-5;x+=38){ctx.fillRect(x,p.y+25,3,20);ctx.fillRect(x+16,p.y+58,3,20);}
      ctx.strokeStyle="#754124";ctx.lineWidth=3;ctx.strokeRect(p.x,p.y,p.w,p.h);
    });
    // Brick blocks.
    bricks.forEach(b=>{
      ctx.fillStyle="#c96c3a";ctx.fillRect(b.x,b.y,24,24);ctx.strokeStyle="#783c29";ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,24,24);
      ctx.beginPath();ctx.moveTo(b.x,b.y+12);ctx.lineTo(b.x+24,b.y+12);ctx.moveTo(b.x+12,b.y);ctx.lineTo(b.x+12,b.y+12);ctx.stroke();
    });
    // Pipes.
    pipes.forEach(p=>{
      ctx.fillStyle="#159d53";ctx.fillRect(p.x+5,p.y+12,p.w-10,p.h-12);ctx.fillStyle="#31c96a";ctx.fillRect(p.x,p.y,p.w,19);
      ctx.strokeStyle="#08783c";ctx.lineWidth=4;ctx.strokeRect(p.x,p.y,p.w,19);ctx.strokeRect(p.x+5,p.y+12,p.w-10,p.h-12);
      ctx.fillStyle="#ffffff35";ctx.fillRect(p.x+11,p.y+22,7,p.h-35);
    });
    // Coins.
    coins.forEach(c=>{if(c.taken)return;const pulse=Math.abs(Math.sin(performance.now()/180+c.phase));ctx.fillStyle="#f7a91e";ctx.beginPath();ctx.ellipse(c.x,c.y,5+5*pulse,11,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#fff07b";ctx.lineWidth=2;ctx.stroke();});
    // Enemies.
    enemies.forEach(e=>{if(!e.alive)return;ctx.fillStyle="#9b4c2c";ctx.beginPath();ctx.ellipse(e.x+16,e.y+19,16,15,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#fff";ctx.fillRect(e.x+7,e.y+10,7,9);ctx.fillRect(e.x+19,e.y+10,7,9);ctx.fillStyle="#222";ctx.fillRect(e.x+11,e.y+14,3,4);ctx.fillRect(e.x+22,e.y+14,3,4);ctx.fillStyle="#5b2b20";ctx.fillRect(e.x+4,e.y+29,10,5);ctx.fillRect(e.x+19,e.y+29,10,5);});
    // Flag pole and flag.
    ctx.fillStyle="#f5f5f5";ctx.fillRect(goal.x,goal.y,7,175);ctx.fillStyle="#ed4f45";ctx.beginPath();ctx.moveTo(goal.x+7,goal.y+8);ctx.lineTo(goal.x+64,goal.y+27);ctx.lineTo(goal.x+7,goal.y+48);ctx.closePath();ctx.fill();
    ctx.fillStyle="#d3a65b";ctx.fillRect(goal.x-15,470,38,8);
    // Player character (original cheerful red-cap adventurer).
    const blink=invulnerable>0&&Math.floor(performance.now()/90)%2===0;
    if(!blink){
      const x=player.x,y=player.y;
      // Shoes and body.
      roundedRect(x+4,y+34,12,11,4,"#603b2d");roundedRect(x+19,y+34,12,11,4,"#603b2d");
      roundedRect(x+6,y+19,23,19,5,"#2879d0");
      roundedRect(x+4,y+16,27,14,5,"#e94c42");
      // Face.
      roundedRect(x+7,y+5,23,20,7,"#ffc58d");
      // Cap.
      roundedRect(x+3,y,27,10,5,"#e83e39");roundedRect(x+20,y+6,16,5,3,"#c92c2c");
      // Eye, moustache, overall buttons.
      ctx.fillStyle="#24384a";ctx.fillRect(x+23,y+12,3,5);ctx.fillStyle="#74412c";ctx.fillRect(x+16,y+18,13,3);
      ctx.fillStyle="#ffe16a";ctx.fillRect(x+11,y+22,4,4);ctx.fillRect(x+22,y+22,4,4);
      ctx.fillStyle="#fff";ctx.font="bold 8px Nunito";ctx.fillText("M",x+12,y+8);
    }
    // Particles.
    particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life/.55);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,5,5);ctx.globalAlpha=1;});
    ctx.restore();
  }
  function draw() { drawBackground();drawWorld(); }
  function loop(now) {
    if(state!=="playing")return;
    const dt=Math.min((now-lastTime)/1000,.033);lastTime=now;
    update(dt);draw();
    if(state==="playing")animationId=requestAnimationFrame(loop);
  }

  // UI and keyboard controls via jQuery.
  $(document).on("keydown",function(e){
    if(["ArrowLeft","ArrowRight","ArrowUp"," "].includes(e.key))e.preventDefault();
    keys[e.key]=true;
    if((e.key==="p"||e.key==="P"||e.key==="Escape")&&(state==="playing"||state==="paused"))pauseGame();
  }).on("keyup",function(e){keys[e.key]=false;});
  $(window).on("blur",function(){Object.keys(keys).forEach(k=>keys[k]=false);});
  $("#playBtn,#restartBtn").on("click",startGame);
  $("#pauseBtn,#resumeBtn").on("click",function(){if(state==="playing"||state==="paused")pauseGame();});
  $("#soundBtn").on("click",function(){soundOn=!soundOn;$(this).text(soundOn?"🔊":"🔇");if(soundOn)startMusic();else stopMusic();});
  function bindHold(selector,key){$(selector).on("pointerdown",function(e){e.preventDefault();keys[key]=true;}).on("pointerup pointerleave pointercancel",function(){keys[key]=false;});}
  bindHold("#leftBtn","ArrowLeft");bindHold("#rightBtn","ArrowRight");bindHold("#jumpBtn"," ");
  $(document).on("visibilitychange",function(){if(document.hidden&&state==="playing")pauseGame();});

  resetWorld();draw();
});
