// شرط «يتقال مرة واحدة»: كل ميكانيكا ليها سطر واحد، أول مرة، ومرة واحدة في الدور.
// node qa/teach.mjs <url> [--neg]
//   --neg = تحكم سلبي: بنصفّر الدفتر بين الزرع الأول والتاني (زي باج «الفلاج بيترجع كل مستوى»)
//           ولازم السطور تتكرر فتطلع FAIL. لو مطلعتش FAIL يبقى الاختبار نفسه مش بيمسك حاجة.
// exit 1 لو أي سطر مجاش، أو جه مرتين.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/teach.mjs <url> [--neg]'); process.exit(2); }
const NEG = process.argv.includes('--neg');
const KEYS = ['fire','roll','melee','reload','med'];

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

const res = await page.evaluate(async (NEG, KEYS)=>{
  const L = window.__LT;
  L.teachLogReset();
  const pos = () => { const s=L.state(); return s.pos; };
  // نزرع الموقف: زومبي على مسافة معروفة من اللاعب، وهادي عشان ما يقتلوش
  const plant = (dist) => { const p=pos(); L.zset(0,'patrol',p[0]+dist,p[1]); L.calm(0,true); };
  const log = () => Object.assign({}, window.__TEACH_LOG||{});
  const steps = (n) => L.stepSim(n);
  const out = {};
  plant(12); steps(25); out.fire = log().fire||0;
  plant(3.0); steps(15); out.roll = log().roll||0;
  plant(2.0); steps(15); out.melee = log().melee||0;
  L.ammo(0); steps(10); out.reload = log().reload||0;
  L.hp(20); L.med(2); steps(10); out.med = log().med||0;
  out.afterFirst = log();
  // إعادة نفس المواقف: المفروض مفيش سطر يتكرر
  if (NEG) L.teachClear();
  plant(2.0); L.ammo(0); L.hp(20); L.med(2); steps(90);
  out.afterRepeat = log();
  return out;
}, NEG, KEYS);

const first = res.afterFirst, repeat = res.afterRepeat;
const missing = KEYS.filter(k=>!first[k]);
const doubled = KEYS.filter(k=>repeat[k]>1);
const ok = missing.length===0 && doubled.length===0;
console.log(JSON.stringify({ url:URL, neg:NEG, firstRun:first, afterRepeat:repeat, missing, doubled, result: ok?'OK':'FAIL' }));
await b.close();
process.exit(ok?0:1);
