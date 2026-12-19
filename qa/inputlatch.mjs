// فحص التصاق الإدخال: كل إدخال بيتقرأ لازم يرجع صفر بعد ما تسيبه.
// node qa/inputlatch.mjs <url> [--control]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/inputlatch.mjs <url> [--control]'); process.exit(2); }
const CONTROL = process.argv.includes('--control');
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'] });
const page = await b.newPage();
await page.setViewport({ width:360, height:740, deviceScaleFactor:2, isMobile:true, hasTouch:true });
await page.goto(URL, { waitUntil:'load', timeout:120000 });
await page.waitForFunction('window.__LT && window.__LT.snap', { timeout:120000 });
await new Promise(r=>setTimeout(r,800));
await page.click('#btnDiff'); await new Promise(r=>setTimeout(r,250));
await page.click('.diffCard[data-diff="1"]'); await new Promise(r=>setTimeout(r,150));
await page.click('#btnDiffOk'); await new Promise(r=>setTimeout(r,250));
await page.click('#btnPlay'); await new Promise(r=>setTimeout(r,1400));
for (let i=0;i<10;i++){ const st=await page.evaluate(()=>window.__LT.snap().state); if(st==='playing')break;
  await page.evaluate(()=>{const b=document.querySelector('#btnStartLevel');if(b&&!document.querySelector('#introScreen.hidden'))b.click();});
  await new Promise(r=>setTimeout(r,400)); }

const res = await page.evaluate(async (CONTROL)=>{
  const L=window.__LT; const inp=()=>L.input(); const out={rows:[],bad:[]};
  const frame=()=>new Promise(r=>setTimeout(r,40));
  const send=(el,type,extra)=>{ const r=el.getBoundingClientRect();
    const ev=new PointerEvent(type,Object.assign({bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2},extra||{}));
    el.dispatchEvent(ev); };
  const CONT={mx:1,my:1,fire:1,aim:1,interact:1};
  const check=async(label,fn)=>{ const before=inp(); await fn(); await frame(); await frame();
    const after=inp(); const stuck=Object.keys(CONT).filter(k=>Math.abs(Number(after[k])||0)>0.01);
    out.rows.push({label, before, after, stuck}); if(stuck.length)out.bad.push({label,stuck,after}); };

  for(const key of ['w','s','a','d',' ','shift','e']){
    await check('key '+key, async()=>{ window.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true})); await frame();
      window.dispatchEvent(new KeyboardEvent('keyup',{key,bubbles:true})); });
  }
  for(const sel of ['#btnFire','#btnJump','#btnMelee','#btnAim','#btnReload','#btnMed','#btnSwap']){
    const el=document.querySelector(sel); if(!el)continue;
    await check(sel+' up', async()=>{ send(el,'pointerdown'); await frame(); send(el,'pointerup'); });
    await check(sel+' cancel', async()=>{ send(el,'pointerdown'); await frame(); send(el,'pointercancel'); });
  }
  const sa=document.querySelector('#stickArea');
  await check('#stickArea up', async()=>{ const r=sa.getBoundingClientRect();
    send(sa,'pointerdown',{clientX:r.left+40,clientY:r.top+20}); await frame(); send(sa,'pointerup'); });
  await check('#stickArea cancel', async()=>{ const r=sa.getBoundingClientRect();
    send(sa,'pointerdown',{clientX:r.left+40,clientY:r.top+20}); await frame(); send(sa,'pointercancel'); });

  if(CONTROL){
    const fake=document.createElement('button'); fake.id='__latchTest';
    fake.style.cssText='position:fixed;left:4px;top:120px;width:44px;height:44px;z-index:99999';
    document.body.appendChild(fake);
    fake.addEventListener('pointerdown',function(){ window.__LATCH=1; });
    const r=fake.getBoundingClientRect();
    fake.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9,pointerType:'touch',clientX:r.left+10,clientY:r.top+10}));
    await frame();
    fake.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:9,pointerType:'touch',clientX:r.left+10,clientY:r.top+10}));
    await frame();
    out.control={latchValue:window.__LATCH||0, caught:(window.__LATCH||0)!==0};
    fake.remove();
  }
  return out;
}, CONTROL);

const ok = res.bad.length===0 && (!CONTROL || (res.control && res.control.caught));
console.log(JSON.stringify({ url:URL, control:CONTROL, checks:res.rows.length, bad:res.bad, controlArm:res.control||null, controlFailedAsRequired: res.control?res.control.caught:null, result: ok?'OK':'FAIL' }));
await b.close();
process.exit(ok?0:1);
