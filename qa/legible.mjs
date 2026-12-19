// فحص الوضوح على ٣٦٠:
//   ١) أي نص ظاهر أصغر من ١١px = FAIL
//   ٢) أي عنصر HUD أقرب من ٦px من زر لمس = FAIL
//   ٣) تباين أي نص ظاهر أقل من ٤.٥:١ مع خلفيته المحلية المقاسة = FAIL
// الاستخدام: node qa/legible.mjs <url> [--neg] [--neg-contrast]
//   --neg           لزق صندوق الفلوس فوق عصا الحركة (تحكم سلبي لفحص المسافة)
//   --neg-contrast  تغميق ليبل الفلوس عن قصد (تحكم سلبي لفحص التباين)
// exit 1 لو أي فحص وقع.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const puppeteer = require('/home/sandbox/projects/last-train/node_modules/puppeteer-core');
const URL = process.argv[2];
if (!URL) { console.error('usage: node qa/legible.mjs <url> [--neg] [--neg-contrast]'); process.exit(2); }
const NEG = process.argv.includes('--neg');
const NEGC = process.argv.includes('--neg-contrast');
const NEGCUT = process.argv.includes('--neg-cut'); // كونترول: نضيّق صندوق الهدف عمدًا — لازم يمسك قطع
const NEGOV = process.argv.includes('--neg-overlap'); // كونترول: نرجّع الشريط فوق الأزرار عمدًا
const MIN_TEXT = 11, MIN_GAP = 6, MIN_CONTRAST = 4.5;
const DSF = 2;

// sRGB relative luminance / WCAG contrast
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const la = L(a), lb = L(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); };
const parseCol = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const p = m[1].split(',').map(v => parseFloat(v.trim())); return { rgb: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 }; };

const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'] });
const page = await b.newPage();
await page.setViewport({ width:360, height:740, deviceScaleFactor:DSF, isMobile:true, hasTouch:true });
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
// الهود بيفتح بتدريج — نستنى يكتمل قبل أي قياس
await page.waitForFunction(()=>{const m=document.getElementById('moneyBox'); if(!m)return true;
  let n=m,o=1; while(n&&n!==document.body){o*=parseFloat(getComputedStyle(n).opacity);n=n.parentElement;} return o>0.99;},{timeout:15000}).catch(()=>{});
await new Promise(r=>setTimeout(r,2500));
if (NEG) await page.addStyleTag({content:'#moneyBox{position:fixed!important;left:6px!important;bottom:6px!important;width:140px!important;height:70px!important;z-index:99999!important;display:block!important;opacity:1!important}'});
if (NEGC) await page.addStyleTag({content:'#moneyBox .hlbl{color:#3a3a3a!important}'});
if (NEGCUT) await page.addStyleTag({content:'#objTxt{max-width:70px!important;overflow:hidden!important}'});
if (NEGOV) await page.addStyleTag({content:'#toast{top:40px!important}'});

// ١) النصوص + ٢) المسافات
const geo = await page.evaluate((MIN_TEXT, MIN_GAP)=>{
  const vis=e=>{ const cs=getComputedStyle(e), r=e.getBoundingClientRect();
    return cs.display!=='none'&&cs.visibility!=='hidden'&&parseFloat(cs.opacity)>0.05&&r.width>1&&r.height>1; };
  const rect=e=>{ const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,r2:r.right,b2:r.bottom}; };
  const lab=e=>e.id?('#'+e.id):(e.className&&typeof e.className==='string'&&e.className.trim()?('.'+e.className.trim().split(/\s+/)[0]):e.tagName.toLowerCase());
  const texts=[]; let i=0;
  document.querySelectorAll('#hud *').forEach(e=>{ if(!vis(e))return;
    if(!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))return;
    const cs=getComputedStyle(e); const r=rect(e);
    let op=1,n=e; while(n&&n!==document.body){op*=parseFloat(getComputedStyle(n).opacity);n=n.parentElement;}
    e.dataset.lgid=String(i);
    texts.push({id:i, el:lab(e), txt:e.textContent.trim().slice(0,16), full:e.textContent.trim(),
      cut:(e.scrollWidth>e.clientWidth+Math.max(3,0.45*parseFloat(cs.fontSize)))||(e.scrollHeight>e.clientHeight+Math.max(3,0.45*parseFloat(cs.fontSize))), fs:parseFloat(cs.fontSize),
      color:cs.color, opacity:+op.toFixed(3), rect:[+r.x.toFixed(1),+r.y.toFixed(1),+r.w.toFixed(1),+r.h.toFixed(1)]});
    i++; });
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
  // تراكب الصف العلوي: ممنوع أي تقاطع بين الأزرار وشريط الهدف وشريط التعليمات
  var ovl=null;
  try{
    var tt=document.getElementById('toast'); var oe2=document.getElementById('objTxt'); var prevObj=oe2?oe2.textContent:null;
    if(oe2) oe2.textContent='المفتاح جوه واحد من الأكشاك المفتوحة';
    if(tt){ tt.textContent='اضرب الزومبي قبل ما يقرب'; tt.classList.add('on');
      var ow2=document.getElementById('objWrap'); var rr=ow2?ow2.getBoundingClientRect():null;
      if(rr&&rr.bottom) tt.style.top=Math.max(142,Math.round(rr.bottom+8))+'px'; }
    var sel=['#btnPause','#btnUp','#ammoBox','#moneyBox','#hpWrap','#objWrap','#toast'];
    var box=sel.map(function(s2){ var e=document.querySelector(s2); if(!e) return null; var r=e.getBoundingClientRect(); var cs=getComputedStyle(e);
      if(cs.display==='none'||cs.visibility==='hidden'||r.width<1||r.height<1) return null; return {s:s2,x:r.x,y:r.y,w:r.width,h:r.height}; }).filter(Boolean);
    var hit=[];
    for(var i2=0;i2<box.length;i2++)for(var j2=i2+1;j2<box.length;j2++){ var A=box[i2],B=box[j2];
      if(!(A.x+A.w<=B.x||B.x+B.w<=A.x||A.y+A.h<=B.y||B.y+B.h<=A.y)) hit.push([A.s,B.s]); }
    ovl={boxes:box,hit:hit};
    if(tt) tt.classList.remove('on');
    if(oe2&&prevObj!==null) oe2.textContent=prevObj;
  }catch(e){ ovl={err:String(e)}; }
  // النص المضغوط (بعد ٦ ثواني) هو اللي اللاعب بيشوفه أغلب الدور — نقيسه كمان
  var objC=null; var oe=document.getElementById('objTxt');
  if(oe){ var had=oe.classList.contains('compact'); oe.classList.add('compact'); void oe.offsetHeight;
    objC={txt:oe.textContent.trim(), sw:oe.scrollWidth, cw:oe.clientWidth, sh:oe.scrollHeight, ch:oe.clientHeight,
      cut:(oe.scrollWidth>oe.clientWidth+Math.max(3,0.45*parseFloat(getComputedStyle(oe).fontSize)))||(oe.scrollHeight>oe.clientHeight+Math.max(3,0.45*parseFloat(getComputedStyle(oe).fontSize)))};
    if(!had) oe.classList.remove('compact'); }
  return {texts, small:texts.filter(t=>t.fs<MIN_TEXT), tight:pairs.filter(p=>p.gap<MIN_GAP), worst:pairs.slice(0,3), vw:innerWidth,
    cut:texts.filter(t=>t.cut).map(t=>({el:t.el,txt:t.full,rect:t.rect})), objCompact:objC, overlap:ovl};
}, MIN_TEXT, MIN_GAP);

// ٣) التباين: نخفي لون النص، نصوّر، ونقيس الخلفية المحلية بالبكسل، وبعدين نرجّع اللون
await page.evaluate(()=>{ document.querySelectorAll('#hud *[data-lgid]').forEach(e=>{ e.dataset.lgcol=e.style.color||''; e.style.setProperty('color','transparent','important'); }); });
const shot = await page.screenshot({ encoding:'base64' });
const bg = await page.evaluate(async (b64, items)=>{
  const img=new Image(); img.src='data:image/png;base64,'+b64; await img.decode();
  const c=document.createElement('canvas'); c.width=img.width; c.height=img.height;
  const ctx=c.getContext('2d'); ctx.drawImage(img,0,0);
  const s=img.width/innerWidth;
  return items.map(it=>{ const [x,y,w,h]=it.rect;
    const px=ctx.getImageData(Math.round(x*s),Math.round(y*s),Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))).data;
    const ch=[[],[],[]]; for(let i=0;i<px.length;i+=4){ch[0].push(px[i]);ch[1].push(px[i+1]);ch[2].push(px[i+2]);}
    const med=a=>{a.sort((p,q)=>p-q);return a[a.length>>1];};
    return {id:it.id, bg:[med(ch[0]),med(ch[1]),med(ch[2])]}; });
}, shot, geo.texts.map(t=>({id:t.id, rect:t.rect})));
await page.evaluate(()=>{ document.querySelectorAll('#hud *[data-lgid]').forEach(e=>{ if(e.dataset.lgcol) e.style.color=e.dataset.lgcol; else e.style.removeProperty('color'); }); });
await b.close();

const bgById = Object.fromEntries(bg.map(o=>[o.id, o.bg]));
const contrast = geo.texts.map(t=>{
  const c = parseCol(t.color) || {rgb:[0,0,0], a:1};
  const back = bgById[t.id] || [0,0,0];
  const a = c.a * t.opacity;
  const fg = c.rgb.map((v,i)=>v*a + back[i]*(1-a));
  return {el:t.el, txt:t.txt, fs:t.fs, color:t.color, opacity:t.opacity, bg:back, fg:fg.map(v=>Math.round(v)), ratio:+ratio(fg,back).toFixed(2)};
});
const lowContrast = contrast.filter(c=>c.ratio < MIN_CONTRAST);
const ok = geo.small.length===0 && geo.tight.length===0 && lowContrast.length===0
  && geo.cut.length===0 && !(geo.objCompact&&geo.objCompact.cut)
  && !(geo.overlap&&geo.overlap.hit&&geo.overlap.hit.length);
console.log(JSON.stringify({ url:URL, neg:NEG, negContrast:NEGC, negCut:NEGCUT, negOverlap:NEGOV, viewport:geo.vw, texts:geo.texts.length,
  minFont:Math.min(...geo.texts.map(t=>t.fs)), smallText:geo.small, tightPairs:geo.tight, closest:geo.worst,
  minContrast:Math.min(...contrast.map(c=>c.ratio)), lowContrast, cut:geo.cut, objCompact:geo.objCompact, overlap:geo.overlap, contrast,
  result: ok?'OK':'FAIL' }));
process.exit(ok?0:1);
