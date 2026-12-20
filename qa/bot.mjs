/* qa/bot.mjs — بوت اللعب الكامل (نسخة الريبو من bot_live_dodge.js).
   التشغيل: LTURL=<url> LTSEED=<seed> LTMODE=floor|dodge node qa/bot.mjs <diff> <startLevel>
   بيطبع BOTVER = بصمة الاسكربت. أي رقم بوت لازم يتبعت معاها، لأن تغيير الاسكربت بيغيّر الأرقام.
   قاعدة: البوت ما بيسحبش ولا مرة من Math.random بتاع الصفحة. */
import { createRequire } from 'module';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
const require = createRequire(import.meta.url);
const BOTVER = createHash('sha1').update(readFileSync(new URL(import.meta.url))).digest('hex').slice(0,8);
/* Full win simulation: a bot plays all three levels with real inputs only
   (walk stick, yaw, fire, melee, interact, reload, medkit, weapon switch).
   No cheat hooks: killAll / tp are never used. Physics runs at a fixed
   1/30 s step through __LT.stepSim, the same update path the live loop uses.
   Rendering and game audio are off for speed; both are measured separately. */
const puppeteer=require('./puppeteer-core');
const fs=require('fs');
console.log('BOTVER '+BOTVER);
const DIFF=parseInt(process.argv[2]||'1',10);
const MODE=process.env.LTMODE||'floor';
const SEED=parseInt(process.env.LTSEED||'0',10);
const SHOTS=process.argv[4]==='shots';
const SHOTS_FLAG=SHOTS;
const LOG='/tmp/bot_d'+DIFF+'.log';
const T0=Date.now();
const log=m=>{const l=`[${((Date.now()-T0)/1000).toFixed(1)}s] ${m}`;console.log(l);fs.appendFileSync(LOG,l+'\n');};
fs.writeFileSync(LOG,'');
(async()=>{
  const b=await puppeteer.launch({executablePath:require('./puppeteer-core').chromePath(),headless:'new',
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']});
  const page=await b.newPage();
if(SEED){
  await page.evaluateOnNewDocument((sd)=>{
    window.__LT_TS=0;
    function mk(seed){ let a=seed>>>0; return function(){ window.__RCOUNT=(window.__RCOUNT||0)+1; a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
    window.requestAnimationFrame=function(){ return 0; };  // مفيش فريمات قبل ما البوت يبدأ
    window.__RESEED=function(){ Math.random=mk(sd); };  // إعادة تصفير تيار العالم
    Math.random=mk(sd);                    // تيار العالم
    window.__BOTRND=mk((sd^0x9E3779B9)>>>0); // تيار قرارات البوت — منفصل
  }, SEED);
}
  await page.evaluateOnNewDocument((m)=>{ window.__MODE=m; }, process.env.LTMODE||'floor');
  await page.setViewport({width:320,height:560,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  page.on('error',e=>log('PAGE CRASH '+e.message));
  await page.goto(process.env.LTURL||'https://mohamedelsayed16399-bit.github.io/last-train-3d/?v=99',{waitUntil:'load'});
  await page.waitForFunction('window.__LT && window.__LT.snap && window.__LT.stepSim',{timeout:90000});
  await new Promise(r=>setTimeout(r,600));
  log('hooks ready');
  await page.click('#btnDiff'); await new Promise(r=>setTimeout(r,250));
  await page.click(`.diffCard[data-diff="${DIFF}"]`); await new Promise(r=>setTimeout(r,150));
  await page.click('#btnDiffOk'); await new Promise(r=>setTimeout(r,250));
  await page.click('#btnPlay'); await new Promise(r=>setTimeout(r,400));
  await page.evaluate(()=>{ if(window.__RESEED) window.__RESEED(); });
  await page.click('#btnStartLevel'); await new Promise(r=>setTimeout(r,600));
  await page.evaluate(sf=>{window.__LT_NORENDER=true; window.__SHOTS=sf; const A=window.__LT.audio(); if(A){A.on=false; if(A.musicStop)A.musicStop();}}, SHOTS);
  const START_LEVEL=parseInt(process.argv[3]||'0',10);
  try{
    await page.evaluate(()=>{
      try{ if(window.__LT&&window.__LT.audio){ const A=window.__LT.audio(); ['init','resume','music','ui','musicCut'].forEach(k=>{ if(typeof A[k]==='function') A[k]=function(){}; }); } }catch(e){}
      window.__LT_TS=0;
      window.requestAnimationFrame=function(){ return 0; };   // أوقف حلقة الصفحة تمامًا                                  // حلقة اللعبة ما تتقدمش لوحدها
      if(window.QUALITY&&window.applyQuality){ window.QUALITY.level=2; window.applyQuality(); window.applyQuality=function(){}; }
    });
  }catch(e){ console.log('DET FAIL '+e.message); }
  
  if(START_LEVEL){ await page.evaluate(n=>{window.__LT.level(n);}, START_LEVEL); await new Promise(r=>setTimeout(r,800)); }

  await page.evaluate(()=>{
    const L=window.__LT;
    const G={W0:-7.4,W1:7.4,Z0:-30,Z1:30,res:0.5};
    let NI=0,NJ=0;
    function setBounds(){
      const lv=(L.state()||{}).level||1;
      if(lv===1){ G.W0=-7.4; G.W1=7.4; G.Z0=-30; G.Z1=30; }
      else { G.W0=-17.0; G.W1=17.0; G.Z0=-30; G.Z1=27.0; }
      NI=Math.round((G.W1-G.W0)/G.res)+1; NJ=Math.round((G.Z1-G.Z0)/G.res)+1;
    }
    setBounds();
    const key=(i,j)=>i*1000+j, cell=(x,z)=>[Math.round((x-G.W0)/G.res),Math.round((z-G.Z0)/G.res)];
    const pos=(i,j)=>[G.W0+i*G.res,G.Z0+j*G.res];
    const free=(i,j)=>{ if(i<0||j<0||i>=NI||j>=NJ)return false; const p=pos(i,j); return !L.blockedAt(p[0],p[1],0.45); };
    function astar(sx,sz,tx,tz){
      setBounds();
      let [si,sj]=cell(sx,sz),[ti,tj]=cell(tx,tz);
      const snapFree=(i,j,r)=>{ if(free(i,j))return[i,j]; let best=null,bd=1e9;
        for(let di=-r;di<=r;di++)for(let dj=-r;dj<=r;dj++){ if(free(i+di,j+dj)){const d=di*di+dj*dj; if(d<bd){bd=d;best=[i+di,j+dj];}}} return best; };
      const t2=snapFree(ti,tj,10); if(!t2)return null; [ti,tj]=t2;
      const s2=snapFree(si,sj,4); if(!s2)return null; [si,sj]=s2;
      const open=[[0,si,sj]],g=new Map([[key(si,sj),0]]),from=new Map();
      const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
      let it=0;
      while(open.length&&it++<30000){
        open.sort((a,b)=>a[0]-b[0]); const [f,ci,cj]=open.shift();
        if(ci===ti&&cj===tj){ const path=[]; let k=key(ci,cj); while(k!==undefined){ path.push(pos(Math.floor(k/1000),k%1000)); k=from.get(k);} return path.reverse(); }
        for(const [di,dj] of dirs){ const ni=ci+di,nj=cj+dj; if(!free(ni,nj))continue; if(di&&dj&&(!free(ci+di,cj)||!free(ci,cj+dj)))continue;
          const ng=g.get(key(ci,cj))+(di&&dj?1.414:1), nk=key(ni,nj);
          if(!g.has(nk)||ng<g.get(nk)){ g.set(nk,ng); from.set(nk,key(ci,cj)); open.push([ng+Math.hypot(ti-ni,tj-nj),ni,nj]); } }
      }
      return null;
    }
    const B={path:null,pathT:-99,goalKey:'',stuck:0,lastP:null,notes:[],lastMed:-99,lastMelee:-9,
             stats:{stuckEvents:0,maxStuck:0,reloads:0,meds:0,melees:0,buy:0,deaths:0,ticks_err:0}};
    const RUN={steps:0,done:false,win:false,fails:0,levels:[],t0:performance.now(),shopCount:0,log:[],fp:[],rnd:[]};
    window.__BOT=B; window.__RUN=RUN; window.__ASTAR=astar;
    function goalFor(S){
      if(S.level===3){
        if(!S.surv||!S.surv.freed){ const c=S.inter.find(i=>!i.done); return c?{x:c.x,z:c.z,inter:c}:null; }
        if(!S.bossSpawned) return {x:0,z:-18};
        if(!S.bossDead){ const bb=S.zs.find(z=>z.boss); return bb?{x:bb.x,z:bb.z}:{x:-1,z:-16}; }
        return {x:0,z:-27};
      }
      const c=S.inter.find(i=>!i.done); if(c) return {x:c.x,z:c.z,inter:c};
      if(S.gateOpen) return {x:0,z:-29.6};
      return null;
    }
    B.tick=function(S){
      const P=S.p;
      // nearest threat
      let near=null,nd=1e9;
      for(const z of S.zs){ const d=Math.hypot(z.x-P.x,z.z-P.z); if(d<nd){nd=d;near=z;} }
      const ndReal=nd;
      const boss=S.zs.find(z=>z.boss)||null;
      const bossD=boss?Math.hypot(boss.x-P.x,boss.z-P.z):1e9;
      const goal=goalFor(S);
      // ---------- 1. interaction wins over everything
      if(goal&&goal.inter){
        const d=Math.hypot(goal.x-P.x,goal.z-P.z);
        if(d<goal.inter.r*0.85){
          L.walk(0,0); L.setInteract(true);
          if(near&&ndReal<12){ L.aimAt(near.x,1.05*near.s,near.z); L.setFire(!P.reloading&&P.ammo>0); } else L.setFire(false);
          if(nd<2.6&&(S.runTime-B.lastMelee)>0.7){ L.melee(); B.lastMelee=S.runTime; B.stats.melees++; }
          if(P.ammo<=0&&!P.reloading){L.reload();B.stats.reloads++;}
          B.lastP=null; return;
        }
        L.setInteract(false);
      }
      // ---------- 2. path to the goal (always fresh when stale)
      let dirx=0,dirz=0,moving=false;
      if(goal){
        const gk=goal.x.toFixed(1)+','+goal.z.toFixed(1);
        const dg=Math.hypot(goal.x-P.x,goal.z-P.z);
        const needPlan=!B.path||B.goalKey!==gk||(S.runTime-B.pathT)>2.5;
        if(dg<3.0){ B.path=[[goal.x,goal.z]]; B.goalKey=gk; B.pathT=S.runTime; B.pi=0; }
        else if(needPlan){
          let gx=goal.x,gz=goal.z;
          if(goal.inter){ const vx=goal.x-P.x,vz=goal.z-P.z,vl=Math.hypot(vx,vz)||1,back=goal.inter.r*0.4; gx=goal.x-vx/vl*back; gz=goal.z-vz/vl*back; }
          B.path=astar(P.x,P.z,gx,gz); B.goalKey=gk; B.pathT=S.runTime; B.pi=0;
          if(!B.path){ B.notes.push('NOPATH L'+S.level+' '+gk); B.path=[[gx,gz]]; B.pi=0; }
        }
        if(B.path&&B.path.length){
          if(B.pi===undefined)B.pi=0;
          while(B.pi<B.path.length-1&&Math.hypot(B.path[B.pi][0]-P.x,B.path[B.pi][1]-P.z)<1.2)B.pi++;
          let wi=B.pi;
          while(wi<B.path.length-1&&Math.hypot(B.path[wi][0]-P.x,B.path[wi][1]-P.z)<1.2)wi++;
          const wp=B.path[wi];
          const dx=wp[0]-P.x,dz=wp[1]-P.z,dl=Math.hypot(dx,dz)||1; dirx=dx/dl; dirz=dz/dl; moving=true;
        }
      }
      // ---------- 2b. roll away from the boss charge (1.4 s telegraph)
      const bi=L.bossInfo?L.bossInfo():null;
      if(bi&&!bi.dead){
        const bd=Math.hypot(bi.x-P.x,bi.z-P.z);
        if(bi.tele>0&&bd<14&&(S.runTime-(B.lastRoll||-9))>0.9){
          L.roll(); B.lastRoll=S.runTime; B.stats.rolls=(B.stats.rolls||0)+1;
        }
        // cover: at low hp break away from the boss until we can heal
        if(P.hp<38&&bd<9){
          dirx=(P.x-bi.x)/(bd||1); dirz=(P.z-bi.z)/(bd||1); moving=true;
        }
      }
      // ---------- 3. boss kite: hold 6-9 m, always face it
      if(boss&&bossD<6.5){
        const bx=(P.x-boss.x)/(bossD||1), bz=(P.z-boss.z)/(bossD||1);
        if(bossD<4.5){ dirx=bx; dirz=bz; moving=true; }
        else {
          let sx=-bz, sz=bx;
          if(L.blockedAt(P.x+sx*1.2,P.z+sz*1.2,0.45)){ sx=-sx; sz=-sz; }
          dirx=sx*0.9; dirz=sz*0.9; moving=true;
        }
        L.aimAt(boss.x,1.05*boss.s,boss.z);
        L.setFire(!P.reloading&&P.ammo>0);
      } else if(near&&ndReal<2.8){
        // ---------- 4. point-blank: melee and back off
        if((S.runTime-B.lastMelee)>0.7){ L.melee(); B.lastMelee=S.runTime; B.stats.melees++; }
        dirx=(P.x-near.x)/(nd||1)*0.9+dirx*0.4; dirz=(P.z-near.z)/(nd||1)*0.9+dirz*0.4; moving=true;
      }
      // ---------- 5. shooting (no aim mode: aim mode slows you below a running zombie)
      if(true){
        if(near&&ndReal<12){ L.aimAt(near.x,1.05*near.s,near.z); L.setFire(!P.reloading&&P.ammo>0); }
        else L.setFire(false);
      }
      if(P.ammo<=0&&!P.reloading){ L.reload(); B.stats.reloads++; }
      else if(!(near&&ndReal<12)&&P.ammo<5&&!P.reloading){ L.reload(); B.stats.reloads++; }
      if(P.hp<62&&P.med>0&&(S.runTime-B.lastMed)>3){ L.med(); B.lastMed=S.runTime; B.stats.meds++; }
      if(P.x<-5.2){ dirx+=0.55; moving=true; }
      else if(P.x>5.2){ dirx-=0.55; moving=true; }
      // ---------- 6. wall-aware stick
      if(B.escapeT!==undefined&&S.runTime-B.escapeT<1.4){ dirx=Math.cos(B.escapeDir); dirz=Math.sin(B.escapeDir); moving=true; }
      if(moving){
        const dl=Math.hypot(dirx,dirz)||1; dirx/=dl; dirz/=dl;
        if(L.blockedAt(P.x+dirx*0.6,P.z+dirz*0.6,0.4)){
          const base=Math.atan2(dirz,dirx); let found=false;
          for(let off=1;off<=8&&!found;off++){
            for(const sgn of [1,-1]){
              const a=base+sgn*off*Math.PI/8, cx=Math.cos(a), cz=Math.sin(a);
              if(!L.blockedAt(P.x+cx*0.7,P.z+cz*0.7,0.4)){ dirx=cx; dirz=cz; found=true; break; }
            }
          }
          if(!found){ dirx=0; dirz=0; moving=false; }
        }
      }
      if(window.__MODE==='roll'&&near&&ndReal<2.8&&S.runTime>(B.dodgeCd||0)){
        B.dodgeCd=S.runTime+1.5;
        if(moving) L.roll();     // دحرجة (اللعبة بتعملها لما تقفز وانت بتتحرك)
      }
      if(window.__MODE==='strafe'&&near&&ndReal<2.6&&S.runTime>(B.dodgeCd||0)){
        B.dodgeCd=S.runTime+1.2; B.dodgeUntil=S.runTime+0.6;
        const ax=P.x-near.x, az=P.z-near.z, al=Math.hypot(ax,az)||1;
        // عمودي على اتجاه الزومبي، ناحية أوسع جزء من الممر
        let sx=-az/al, sz=ax/al;
        if((P.x+sx*1.2)>5.0||(P.x+sx*1.2)<-5.0){ sx=-sx; sz=-sz; }
        B.ddx=sx; B.ddz=sz;
      }
      if(window.__MODE==='dodge'&&near&&ndReal<2.2&&S.runTime>(B.dodgeCd||0)){
        B.dodgeCd=S.runTime+1.6; B.dodgeUntil=S.runTime+0.45;
        const ax=P.x-near.x, az=P.z-near.z, al=Math.hypot(ax,az)||1;
        B.ddx=ax/al; B.ddz=az/al;
      }
      if((window.__MODE==='dodge'||window.__MODE==='strafe')&&S.runTime<(B.dodgeUntil||0)){ dirx=B.ddx; dirz=B.ddz; moving=true; }
      if(moving){ const nrm=Math.hypot(dirx,dirz)||1; dirx/=nrm; dirz/=nrm; }   // دايماً وحدة — كان الـstrafe بيعدّي بسرعة غير طبيعية
      if(moving){
        const cyaw=L.camYaw();
        const fx=-Math.sin(cyaw),fz=-Math.cos(cyaw),rx=Math.cos(cyaw),rz=-Math.sin(cyaw);
        L.walk(dirx*rx+dirz*rz, dirx*fx+dirz*fz);
      } else L.walk(0,0);
      if(!(near&&ndReal<12)&&moving) L.yaw(Math.atan2(-dirx,-dirz));
      // ---------- 7. progress watchdog (breaks any loop, whatever caused it)
      if(!B.wd||S.runTime-B.wd.t>2.0){
        if(B.wd){
          const moved=Math.hypot(P.x-B.wd.x,P.z-B.wd.z);
          if(moved<0.35){
            B.stalls=(B.stalls||0)+1;
            const bl=[]; for(let a2=0;a2<8;a2++){ const ang=a2*Math.PI/4; bl.push(L.blockedAt(P.x+Math.cos(ang)*0.7,P.z+Math.sin(ang)*0.7,0.4)?'#':'.'); }
            B.notes.push('STALL#'+B.stalls+' t'+S.runTime.toFixed(0)+' pos'+P.x.toFixed(2)+','+P.z.toFixed(2)
              +' moved'+moved.toFixed(2)+' goal'+(goal?goal.x+','+goal.z:'-')+' dg'+(goal?Math.hypot(goal.x-P.x,goal.z-P.z).toFixed(1):'-')
              +' dir'+dirx.toFixed(2)+','+dirz.toFixed(2)+' mv'+(moving?1:0)+' st'+B.stuck
              +' path'+(B.path?B.path.length:'-')+' pi'+B.pi+' wp'+(B.path&&B.path[B.pi]?B.path[B.pi][0].toFixed(1)+','+B.path[B.pi][1].toFixed(1):'-')
              +' yaw'+L.camYaw().toFixed(2)+' in'+JSON.stringify(L.input())+' dirs'+bl.join(''));
            if(B.notes.length>40)B.notes.shift();
            B.escapeT=S.runTime; B.escapeDir=window.__BOTRND()*6.283; B.path=null; B.pi=0;
          }
        }
        B.wd={t:S.runTime,x:P.x,z:P.z};
      }
      // ---------- 8. stuck detection
      if(B.lastP&&moving&&Math.hypot(P.x-B.lastP[0],P.z-B.lastP[1])<0.02){
        B.stuck++;
        if(B.stuck>B.stats.maxStuck)B.stats.maxStuck=B.stuck;
        if(B.stuck===45){ B.stats.stuckEvents++; B.notes.push('STUCK L'+S.level+' at '+P.x.toFixed(1)+','+P.z.toFixed(1)+' -> '+(goal?goal.x+','+goal.z:'none')); B.path=null; B.escapeT=S.runTime; B.escapeDir=window.__BOTRND()*6.283; }
      } else B.stuck=0;
      // خط زمني كل ٣٠ ثانية لعب
      if(!B.tlT||S.runTime-B.tlT>=30){
        B.tlT=S.runTime;
        const scales={}; for(const z of S.zs){ const k=z.s.toFixed(2); scales[k]=(scales[k]||0)+1; }
        window.__TL=window.__TL||[];
        let mh=0; for(const z of S.zs){ if(z.hp>mh)mh=z.hp; }
        window.__TL.push({t:Math.round(S.runTime), lv:S.level, hp:P.hp, z:S.zs.length, maxz:Math.round(mh), ammo:P.ammo, money:S.money, dmgMoney:Math.round(window.__DMGMONEY||0), up:(window.__LT.upinfo?window.__LT.upinfo():null), kills:S.kills, st:S.state});
      }
      if(S.state!=='playing'){ B.dp=null; }                      // حد فاصل: موت / تغيير مستوى / إعادة
      else if(B.dp){ const dd=Math.hypot(P.x-B.dp[0],P.z-B.dp[1]); if(dd<2) B.dist=(B.dist||0)+dd; else B.tele=(B.tele||0)+1; B.dp=[P.x,P.z]; }
      else B.dp=[P.x,P.z];
      window.__DIST=B.dist||0; window.__DEATHS=B.stats.deaths||0; window.__TELE=B.tele||0; window.__GT=S.runTime||0;
      // زرار الترقية داخل اللعب (لو النسخة فيها)
      if(!window.__NOBUY){ var ub=document.getElementById('btnUp');
        if(ub&&ub.style.display!=='none'&&!ub.classList.contains('off')){ ub.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); B.stats.buy++; } }
      // لوغ أحداث للانتشار: سبونات / خبطات / حالات
      if(!B.ev){B.ev=[];B.evZ=S.zs.length;B.evHp=P.hp;B.evState=S.state;B.seen=new WeakSet();}
      for(const z of S.zs){
        if(!B.seen.has(z)){ B.seen.add(z);
          const d=Math.hypot(z.x-P.x,z.z-P.z);
          if(B.ev.length<1500)B.ev.push({t:+S.runTime.toFixed(1),k:'z',n:S.zs.length,d:+d.toFixed(1),b:z.boss?1:0});
        }
      }
      B.evZ=S.zs.length;
      if(P.hp<B.evHp-0.5){
        let nd=99; for(const z of S.zs){const d=Math.hypot(z.x-P.x,z.z-P.z); if(d<nd)nd=d;}
        if(B.ev.length<1500)B.ev.push({t:+S.runTime.toFixed(1),k:'hit',a:Math.round(B.evHp-P.hp),d:+nd.toFixed(1),hp:Math.round(P.hp)});
      }
      B.evHp=P.hp;
      if(S.state!==B.evState){ if(B.ev.length<1500)B.ev.push({t:+S.runTime.toFixed(1),k:'st',v:S.state,lv:S.level}); B.evState=S.state; }
      B.lastP=[P.x,P.z];
    };
    function shop(){
      const order=['[data-weapon="shotgun"]','[data-weapon="smg"]','[data-buy="hp"]','[data-buy="dmg"]','[data-buy="mag"]','[data-buy="rel"]'];
      for(let k=0;k<14;k++){ let clicked=false;
        for(const sel of order){ const el=document.querySelector('#shopList '+sel); if(el&&!el.disabled){ el.click(); B.stats.buy++; clicked=true; break; } }
        if(!clicked)break;
      }
      RUN.shopCount++;
      document.querySelector('#btnNextLevel').click();
    }
    function run(){
      if(window.__PAUSED){ setTimeout(run,60); return; }
      for(let k=0;k<50;k++){
        const S=L.snap();
        if(RUN.fp.length<200){
          let nx=0,nz=0,nd=99;
          for(const z of S.zs){ const d=Math.hypot(z.x-S.p.x,z.z-S.p.z); if(d<nd){nd=d;nx=z.x;nz=z.z;} }
          RUN.fp.push([RUN.fp.length,+S.p.x.toFixed(3),+S.p.z.toFixed(3),Math.round(S.p.hp),S.zs.length,+nx.toFixed(2),+nz.toFixed(2),S.state,window.__RCOUNT||0]);
          // ممنوع نسحب من تيار العالم للقياس: السحب نفسه بيغيّر اللعبة. العدّاد __RCOUNT في العمود الأخير كفاية.
        }
        if(!window.__RUN.m) window.__RUN.m={hp:S.p.hp,dmg:0,first:0,boss:0,steps:0};
        const M=window.__RUN.m;
        M.steps++;
        if(S.state==='playing'){
          if(S.p.hp<M.hp){ M.dmg+=(M.hp-S.p.hp); if(!M.first) M.first=+S.runTime.toFixed(1); }
          M.hp=S.p.hp;
          if(!M.boss && S.zs.some(z=>z.boss)) M.boss=+S.runTime.toFixed(1);
          if(!M.firstKill && S.kills>0) M.firstKill=+S.runTime.toFixed(1);
        }
        if(S.state==='playing'&&window.__SHOTS){
          const B2=window.__BOT;
          if(!B2.shotDone){ B2.shotDone={}; }
          let nd3=99,boss3=null;
          for(const z of S.zs){ const d=Math.hypot(z.x-S.p.x,z.z-S.p.z); if(d<nd3)nd3=d; if(z.boss)boss3=z; }
          if(!B2.shotDone.fight&&S.level===1&&nd3<4.5&&S.zs.length>=3){ B2.shotDone.fight=1; B2.shotWanted='fight'; }
          if(!B2.shotDone.phase2&&boss3&&boss3.hp<450&&Math.hypot(boss3.x-S.p.x,boss3.z-S.p.z)<9){
            B2.shotDone.phase2=1; B2.shotWanted='phase2';
            window.__LT.aimAt(boss3.x,1.15*boss3.s,boss3.z);
          }
          if(!B2.shotDone.boss&&boss3&&Math.hypot(boss3.x-S.p.x,boss3.z-S.p.z)<6){
            B2.shotDone.boss=1; B2.shotWanted='boss';
            window.__LT.aimAt(boss3.x,1.15*boss3.s,boss3.z);
          }
        }
        if(S.state==='playing'){
          if(S.owned&&S.owned.smg&&S.cur!=='smg')L.equip('smg');
          else if(S.owned&&S.owned.shotgun&&S.cur==='pistol'&&!S.owned.smg)L.equip('shotgun');
          try{ B.tick(S); }catch(e){ B.stats.ticks_err=(B.stats.ticks_err||0)+1; if(B.notes.length<40)B.notes.push('ERR '+e.message); }
          L.stepSim(2); RUN.steps++;
        }
        else if(S.state==='shop'){ if(window.__SHOTS&&!window.__BOT.shotDone.shop){window.__BOT.shotDone.shop=1;window.__BOT.shotWanted='shop';} RUN.levels.push({level:S.level,gameT:+S.runTime.toFixed(1),wall:+(performance.now()-RUN.t0)/1000}); shop(); }
        else if(S.state==='intro'){ const s=document.querySelector('#btnStartLevel'); if(window.__RESEED&&!window.__RESEEDED){ window.__RESEEDED=1; window.__RESEED(); } if(s)s.click(); }
        else if(S.state==='over'){ RUN.fails++; B.stats.deaths++;
          if(RUN.fails<=10||RUN.fails%10===0){ RUN.log.push('DEATH L'+S.level+' t'+S.runTime.toFixed(0)+' at '+S.p.x.toFixed(1)+','+S.p.z.toFixed(1)+' z'+S.zs.length+' kills'+S.kills); if(RUN.log.length>90)RUN.log.shift(); }
          document.querySelector('#btnRetry').click(); }
        else if(S.state==='win'){ RUN.win=true; RUN.done=true; const M2=window.__RUN.m; RUN.final={gameT:+S.runTime.toFixed(1),wall:+(performance.now()-RUN.t0)/1000,firstHit:M2.first,firstKill:M2.firstKill||0,bossT:M2.boss,dmg:M2.dmg,steps:M2.steps,dmgPer100:+(M2.dmg/Math.max(1,M2.steps)*100).toFixed(2),q:(window.__Q===null?'never':window.__Q),parts:(window.__Q!==null?1:0),runTime:+S.runTime.toFixed(1),ts:window.__LT_TS}; return; }
        else { RUN.done=true; RUN.otherState=S.state; return; }
        if(RUN.steps%600===0){ const g2=goalFor(S);
          let nd2=99; for(const z of S.zs){ const d=Math.hypot(z.x-S.p.x,z.z-S.p.z); if(d<nd2)nd2=d; }
          RUN.log.push('L'+S.level+' t'+S.runTime.toFixed(0)+' pos'+S.p.x.toFixed(1)+','+S.p.z.toFixed(1)+' hp'+Math.round(S.p.hp)+' am'+S.p.ammo+' z'+S.zs.length+' nd'+nd2.toFixed(1)+' goal'+(g2?g2.x.toFixed(1)+','+g2.z.toFixed(1):'-')+' path'+(B.path?B.path.length:'-')+' st'+B.stuck+' k'+S.kills+' boss'+(S.zs.find(z=>z.boss)?Math.round(S.zs.find(z=>z.boss).hp):'-'));
          if(RUN.log.length>90)RUN.log.shift(); }
        if(RUN.steps>500000){ RUN.done=true; RUN.timeout=true; return; }
      }
      setTimeout(run,4);
    }
    run();
  });
  let last='';
  for(let i=0;i<700;i++){
    await new Promise(r=>setTimeout(r,1000));
    let st;
    try{ st=await page.evaluate(()=>({run:{done:window.__RUN.done,win:window.__RUN.win,fails:window.__RUN.fails,steps:window.__RUN.steps,lv:window.__RUN.levels.length,shop:window.__RUN.shopCount,log:window.__RUN.log.slice(-4),final:window.__RUN.final}, bot:{stats:window.__BOT.stats,notes:window.__BOT.notes.slice(0,25)},fp:window.__RUN.fp.slice(0,200),rnd:window.__RUN.rnd.slice(0,10)})); }
    catch(e){ log('PAGE LOST '+e.message.split('\n')[0]); break; }
    const shot=await page.evaluate(()=>{ const B=window.__BOT; if(!B.shotWanted)return null; const w=B.shotWanted; B.shotWanted=null; return w; }).catch(()=>null);
    if(SHOTS&&shot){ try{
      await page.evaluate(()=>{window.__PAUSED=true; window.__LT_NORENDER=false;});
      await new Promise(r=>setTimeout(r,2600));
      await page.screenshot({path:'shots/live_'+shot+'.png'});
      await page.evaluate(()=>{window.__LT_NORENDER=true; window.__PAUSED=false;});
      log('SHOT '+shot);
    }catch(e){ log('SHOTFAIL '+shot); } }
    const s=JSON.stringify({done:st.run.done,win:st.run.win,fails:st.run.fails,steps:st.run.steps,lv:st.run.lv});
    if(s!==last){ last=s; log('progress '+s); }
    if(i%15===0&&st.run.log.length){ log('SELF '+st.run.log[st.run.log.length-1]); }
    try{ const cen=await page.evaluate(()=>{ const o={idle:0,investigate:0,search:0,chase:0}; const a=(window.__LT.zstates?window.__LT.zstates():[]); for(const t of a){ const st=t.split(':')[1]; if(o[st]!==undefined)o[st]++; } return o; });
      global.__TALLY=global.__TALLY||{idle:0,investigate:0,search:0,chase:0,n:0};
      for(const k in cen) global.__TALLY[k]+=cen[k]; global.__TALLY.n++; }catch(e){}
    if(st.run.done){ log('FINAL '+JSON.stringify(st.run)); log('BOTSTATS '+JSON.stringify(st.bot)); log('TL '+JSON.stringify(await page.evaluate(()=>window.__TL||[]).catch(()=>[]))); log('EV '+JSON.stringify(await page.evaluate(()=>(window.__BOT&&window.__BOT.ev)||[]).catch(()=>[])));
 log('MODE '+(process.env.LTMODE||'floor')+' '+JSON.stringify(await page.evaluate(()=>({dist:+(window.__DIST||0).toFixed(1),deaths:window.__DEATHS||0,d100:+(((window.__DEATHS||0)/Math.max(1,(window.__DIST||0)/100)).toFixed(2)), tele:window.__TELE||0, gameT:+(window.__GT||0).toFixed(1)})).catch(()=>({})))); log('SAVEDUMP '+JSON.stringify(await page.evaluate(()=>{ try{ const s=JSON.parse(localStorage.getItem('lastTrain.v1')||'{}'); return {up:s.up,money:s.money,weapons:s.weapons}; }catch(e){ return 'ERR'; } })));
 log('AITALLY '+JSON.stringify(global.__TALLY||{})); log('RNDGATE '+(st.fp&&st.fp[0]?st.fp[0][8]:'?')); log('FP '+JSON.stringify(st.fp||[])); log('RND '+JSON.stringify(st.rnd||[])); break; }
  }
  try{ await page.screenshot({path:'shots/bot_end_d'+DIFF+'.png'}); }catch(e){}
  log('ERRS '+JSON.stringify(errs.slice(0,5)));
  console.log('BOTVER '+BOTVER+' END');
  await b.close();
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
