// قياس الأداء على بروفايل موبايل منخفض (Galaxy A16-class):
//   node qa/perf.mjs <url> [--throttle 4] [--secs 20] [--breakdown]
// بيقيس fps من فريمات rAF الحقيقية وقت لعب فعلي (حركة + ضرب)، ويطبع الوسيط وp10 وزمن الفريم.
// تحذير: الرندر هنا software (swiftshader) — أبطأ من GPU الموبايل، فالرقم حد أدنى متشائم،
// بس صالح للمقارنة بين نسختين ولتحديد أثقل بند.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/perf.mjs <url> [--throttle 4] [--secs 20] [--breakdown]'); process.exit(2); }
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const THROTTLE = arg('--throttle', 4), SECS = arg('--secs', 20);
const BREAKDOWN = process.argv.includes('--breakdown');
const NORENDER = process.argv.includes('--norender');

const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'] });
const page = await b.newPage();
await page.setViewport({ width:360, height:800, deviceScaleFactor:2, isMobile:true, hasTouch:true });
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
await page.goto(URL, { waitUntil:'load', timeout:120000 });
await page.waitForFunction('window.__LT && window.__LT.snap', { timeout:120000 });
await new Promise(r=>setTimeout(r,800));
await page.click('#btnDiff'); await new Promise(r=>setTimeout(r,250));
await page.click('.diffCard[data-diff="1"]'); await new Promise(r=>setTimeout(r,150));
await page.click('#btnDiffOk'); await new Promise(r=>setTimeout(r,250));
await page.click('#btnPlay'); await new Promise(r=>setTimeout(r,1500));
for (let i=0;i<10;i++){ const st=await page.evaluate(()=>window.__LT.snap().state); if(st==='playing')break;
  await page.evaluate(()=>{const b=document.querySelector('#btnStartLevel');if(b&&!document.querySelector('#introScreen.hidden'))b.click();});
  await new Promise(r=>setTimeout(r,400)); }

const startSampler = () => page.evaluate(()=>{ window.__F=[]; window.__FON=true; let last=performance.now();
  (function tick(t){ if(!window.__FON)return; window.__F.push(t-last); last=t; requestAnimationFrame(tick); })(performance.now()); });
const stopSampler = () => page.evaluate(()=>{ window.__FON=false; return window.__F.slice(); });
const stats = raw => { const a = raw.filter(v=>v>=4); if(!a.length) return {n:0,raw:raw.length};
  const ms = a.slice().sort((x,y)=>x-y); const fps = a.map(v=>1000/v).sort((x,y)=>x-y);
  const q = (arr,p)=>arr[Math.min(arr.length-1,Math.max(0,Math.floor(arr.length*p)))];
  return { n:a.length, raw:raw.length, medianFps:+q(fps,0.5).toFixed(1), p10Fps:+q(fps,0.1).toFixed(1),
           medMs:+q(ms,0.5).toFixed(1), p90Ms:+q(ms,0.9).toFixed(1), maxMs:+ms[ms.length-1].toFixed(1) }; };

// لعب فعلي: ماشي وبيضرب، وبيغيّر اتجاه كل شوية
async function play(secs){
  await page.keyboard.down('w'); await page.keyboard.down(' ');
  const t0 = Date.now(); let flip = false;
  while (Date.now()-t0 < secs*1000){
    await new Promise(r=>setTimeout(r,1200));
    flip = !flip;
    if (flip) { await page.keyboard.down('d'); await page.keyboard.up('a'); }
    else { await page.keyboard.down('a'); await page.keyboard.up('d'); }
  }
  await page.keyboard.up('w'); await page.keyboard.up(' '); await page.keyboard.up('a'); await page.keyboard.up('d');
}

if (NORENDER) await page.evaluate(()=>{ window.__LT_NORENDER=1; });
const out = { url:URL, throttle:THROTTLE, secs:SECS, viewport:[360,800], dsf:2, norender:NORENDER, renderer:'swiftshader (software)' };
if (!BREAKDOWN){
  await startSampler(); await play(SECS); const f = await stopSampler();
  out.main = stats(f);
  out.rinfo = await page.evaluate(()=>window.__LT.rinfo());
  out.state = await page.evaluate(()=>{ const s=window.__LT.snap(); return {quality:s.quality,fps:s.fps,level:s.level,zombies:s.zombies}; });
} else {
  const measure = async (label, setup) => {
    if (setup) await page.evaluate(setup);
    await new Promise(r=>setTimeout(r,1200));
    await startSampler(); await play(6); const f = await stopSampler();
    const s = stats(f); return { label, ...s };
  };
  const rows = [];
  rows.push(await measure('baseline', null));
  for (const k of ['dust','steam','rim','fill','flash','gun','zombies','particles','canvas']){
    rows.push(await measure(k+' off', `window.__LT.cost('${k}',false)`));
    await page.evaluate(`window.__LT.cost('${k}',true)`);
  }
  rows.push(await measure('quality 0', `window.__LT.quality(0)`));
  await page.evaluate(`window.__LT.quality(2)`);
  out.breakdown = rows;
}
console.log(JSON.stringify(out));
await b.close();
