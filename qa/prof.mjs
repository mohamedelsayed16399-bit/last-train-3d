// تفصيل تكلفة الفريم على المعالج (الرندر مطفّي): سيموليشن / HUD / مؤثرات / ميني ماب / الباقي
// node qa/prof.mjs <url> [--throttle 4] [--secs 12] [--ablate]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/prof.mjs <url> [--throttle 4] [--secs 12] [--ablate]'); process.exit(2); }
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?Number(process.argv[i+1]):d;};
const TH=arg('--throttle',4), SECS=arg('--secs',12), ABL=process.argv.includes('--ablate');
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'] });
const page = await b.newPage();
await page.setViewport({ width:360, height:800, deviceScaleFactor:2, isMobile:true, hasTouch:true });
const cdp = await page.createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate',{rate:TH});
await page.goto(URL,{waitUntil:'load',timeout:120000});
await page.waitForFunction('window.__LT && window.__LT.snap',{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await page.click('#btnDiff'); await new Promise(r=>setTimeout(r,250));
await page.click('.diffCard[data-diff="1"]'); await new Promise(r=>setTimeout(r,150));
await page.click('#btnDiffOk'); await new Promise(r=>setTimeout(r,250));
await page.click('#btnPlay'); await new Promise(r=>setTimeout(r,1500));
for(let i=0;i<10;i++){ const st=await page.evaluate(()=>window.__LT.snap().state); if(st==='playing')break;
  await page.evaluate(()=>{const b=document.querySelector('#btnStartLevel');if(b&&!document.querySelector('#introScreen.hidden'))b.click();});
  await new Promise(r=>setTimeout(r,400)); }
await page.evaluate(()=>{ window.__LT_NORENDER=1; window.__LT_PROF=true; });
async function play(secs){
  await page.keyboard.down('w'); await page.keyboard.down(' ');
  const t0=Date.now(); let flip=false;
  while(Date.now()-t0<secs*1000){ await new Promise(r=>setTimeout(r,1200)); flip=!flip;
    if(flip){await page.keyboard.down('d');await page.keyboard.up('a');} else {await page.keyboard.down('a');await page.keyboard.up('d');} }
  await page.keyboard.up('w'); await page.keyboard.up(' '); await page.keyboard.up('a'); await page.keyboard.up('d');
}
const out={url:URL,throttle:TH,norender:true,viewport:[360,800]};
if(!ABL){
  await page.evaluate(()=>window.__LT.prof(true));
  const t0=Date.now(); await play(SECS); const wall=(Date.now()-t0)/1000;
  const p=await page.evaluate(()=>window.__LT.prof());
  const per=p.perFrame||{sim:0,hud:0,fx:0,mini:0};
  const frameMs=wall*1000/Math.max(1,p.frames);
  out.profile={wall:+wall.toFixed(1), frames:p.frames, fps:+(p.frames/wall).toFixed(1), frameMs:+frameMs.toFixed(1),
    perFrameMs:per, share:{ sim:+(per.sim/frameMs*100).toFixed(1), hud:+(per.hud/frameMs*100).toFixed(1),
      fx:+(per.fx/frameMs*100).toFixed(1), mini:+(per.mini/frameMs*100).toFixed(1),
      other:+((frameMs-per.sim-per.hud-per.fx-per.mini)/frameMs*100).toFixed(1) }};
}else{
  const rows=[];
  const run=async(label,off)=>{ await page.evaluate((o)=>{ window.__LT_OFF={}; if(o) window.__LT_OFF[o]=true; window.__LT.prof(true); }, off);
    const t0=Date.now(); await play(6); const wall=(Date.now()-t0)/1000;
    const p=await page.evaluate(()=>window.__LT.prof());
    rows.push({label, frames:p.frames, fps:+(p.frames/wall).toFixed(1), frameMs:+(wall*1000/Math.max(1,p.frames)).toFixed(1)}); };
  await run('baseline', null);
  for(const k of ['hud','fx','mini','sim']) await run(k+' off', k);
  await page.evaluate(()=>{ window.__LT_OFF={}; });
  out.ablation=rows;
}
console.log(JSON.stringify(out));
await b.close();
