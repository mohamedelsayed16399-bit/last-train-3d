// ختم البناء: يحسب fnv1a-32 على البايتات مع الأصفار، ويستبدلها بالهاش، ويحفظ الهاش بره الملف.
import fs from 'fs';
const args=process.argv.slice(2);
const CHECK=args[0]==='--check';
const file=(CHECK?args[1]:args[0])||'site/index.html';
const out=CHECK?'':(args[1]||'dist/manifest.json');
function fnv(b){ let h=0x811c9dc5; for(const x of b){ h^=x; h=Math.imul(h,0x01000193)>>>0; } return h.toString(16).padStart(8,'0'); }
if(CHECK){
  const t=fs.readFileSync(file,'utf8');
  const m=t.match(/FINGERPRINT='([0-9a-f]{8})'/);
  if(!m){ console.error('FAIL مفيش ختم'); process.exit(1); }
  const norm=t.replace("FINGERPRINT='"+m[1]+"'","FINGERPRINT='00000000'");
  const got=fnv(Buffer.from(norm,'utf8'));
  const ok=got===m[1];
  console.log((ok?'OK':'FAIL')+' fp='+m[1]+' recomputed='+got+' bytes='+Buffer.byteLength(t));
  process.exit(ok?0:1);
}
const PH='00000000';
let buf=fs.readFileSync(file);
const txt=buf.toString('utf8');
if(!txt.includes("FINGERPRINT='"+PH+"'")){
  if(/FINGERPRINT='[0-9a-f]{8}'/.test(txt)){ console.error('الملف مختوم بالفعل — رجّع الأصفار قبل الختم'); process.exit(2); }
  console.error('مفيش FINGERPRINT=00000000 في '+file); process.exit(2);
}
let h=0x811c9dc5;
for(const b of buf){ h^=b; h=Math.imul(h,0x01000193)>>>0; }
const fp=h.toString(16).padStart(8,'0');
const stamped=txt.replace("FINGERPRINT='"+PH+"'","FINGERPRINT='"+fp+"'");
fs.writeFileSync(file,stamped,'utf8');
const bytes=fs.statSync(file).size;
fs.mkdirSync(out.replace(/\/[^/]*$/,''),{recursive:true});
fs.writeFileSync(out,JSON.stringify({file,build:(stamped.match(/BUILD='([^']*)'/)||[])[1]||'',fp,bytes,at:new Date().toISOString()},null,1));
console.log('STAMPED fp='+fp+' bytes='+bytes+' -> '+out);
