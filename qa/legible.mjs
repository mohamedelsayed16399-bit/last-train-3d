// فحص الوضوح على ٣٦٠: نص أصغر من ١١px = FAIL · HUD أقرب من ٦px من زر لمس = FAIL
// الاستخدام: node qa/legible.mjs <url>   (exit 1 لو فيه مخالفة)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/legible.mjs <url>'); process.exit(2); }
const MIN_TEXT = 11, MIN_GAP = 6;
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'] });
const page = await b.newPage();
await page.setViewport({ width:360, height:740, deviceScaleFactor:2, isMobile:true, hasTouch:true });
await page.goto(URL, { waitUntil:'load', timeout:90000 });
await page.waitForFunction('window.__LT && window.__LT.snap', { timeout:90000 });
await new Promise(r=>setTimeout(r,800));
await page.click('#btnDiff'); await new Promise(r=>setTimeout(r,250));
await page.click('.diffCard[data-diff="1"]'); await new Promise(r=>setTimeout(r,150));
await page.click('#btnDiffOk'); await new Promise(r=>setTimeout(r,250));
await page.click('#btnPlay'); await new Promise(r=>setTimeout(r,1400));
for (let i=0;i<10;i++){ const st=await page.evaluate(()=>window.__LT.snap().state); if(st==='playing')break;
  await page.evaluate(()=>{const b=document.querySelector('#btnStartLevel');if(b&&!document.querySelector('#introScreen.hidden'))b.click();});
  await new Promise(r=>setTimeout(r,400)); }
await new Promise(r=>setTimeout(r,800));
// --neg: تحكم سلبي — نلزق صندوق الفلوس فوق عصا الحركة عن قصد، لازم يطلع FAIL (يثبت إن فحص المسافة مش ميت)
if (process.argv.includes('--neg')) await page.addStyleTag({content:'#moneyBox{position:fixed!important;left:6px!important;bottom:6px!important;width:140px!important;height:70px!important;z-index:99999!important;display:block!important;opacity:1!important}'});
const res = await page.evaluate((MIN_TEXT, MIN_GAP)=>{
  const vis=e=>{ const cs=getComputedStyle(e), r=e.getBoundingClientRect();
    return cs.display!=='none'&&cs.visibility!=='hidden'&&parseFloat(cs.opacity)>0.05&&r.width>1&&r.height>1; };
  const rect=e=>{ const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,r2:r.right,b2:r.bottom}; };
  const lab=e=>e.id?('#'+e.id):(e.className&&typeof e.className==='string'&&e.className.trim()?('.'+e.className.trim().split(/\s+/)[0]):e.tagName.toLowerCase());
  const texts=[];
  document.querySelectorAll('#hud *').forEach(e=>{ if(!vis(e))return;
    if(!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))return;
    const fs=parseFloat(getComputedStyle(e).fontSize);
    texts.push({el:lab(e), txt:e.textContent.trim().slice(0,16), fs}); });
  const hudIds=['hpWrap','moneyBox','ammoBox','btnUp','btnPause','objWrap','mini','crosshair','toast'];
  const touchSel=['#btnJump','#btnMelee','#btnAim','#btnFire','#btnReload','#btnMed','#btnSwap','#stick'];
  const hud=[], touch=[];
  hudIds.forEach(id=>{ const e=document.getElementById(id); if(e&&vis(e))hud.push({id,rect:rect(e)}); });
  touchSel.forEach(s=>{ const e=document.querySelector(s); if(e&&vis(e))touch.push({id:s,rect:rect(e)}); });
  const gap=(a,b)=>{ const dx=Math.max(a.x-b.r2,b.x-a.r2,0), dy=Math.max(a.y-b.b2,b.y-a.b2,0);
    const ovl=!(a.r2<=b.x||b.r2<=a.x||a.b2<=b.y||b.b2<=a.y);
    return ovl?-Math.round(Math.min(a.r2,b.r2)-Math.max(a.x,b.x)):Math.round(Math.hypot(dx,dy)); };
  const pairs=[]; hud.forEach(h=>touch.forEach(t=>pairs.push({hud:h.id,touch:t.id,gap:gap(h.rect,t.rect)})));
  pairs.sort((p,q)=>p.gap-q.gap);
  const small=texts.filter(t=>t.fs<MIN_TEXT);
  const tight=pairs.filter(p=>p.gap<MIN_GAP);
  return {texts, small, tight, worst:pairs.slice(0,3), vw:innerWidth};
}, MIN_TEXT, MIN_GAP);
await b.close();
const ok = res.small.length===0 && res.tight.length===0;
console.log(JSON.stringify({url:URL, neg:process.argv.includes('--neg'), viewport:res.vw, texts:res.texts.length, minFont:Math.min(...res.texts.map(t=>t.fs)),
  smallText:res.small, pairsChecked:res.worst.length?undefined:0, tightPairs:res.tight, closest:res.worst, result:ok?'OK':'FAIL'}));
process.exit(ok?0:1);
