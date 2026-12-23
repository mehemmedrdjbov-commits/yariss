// İşə salmaq: node komanda-yarisi.js   (sonra brauzerdə http://localhost:3000)
const http = require('http'), os = require('os'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;

// SUALLAR: təsadüfi toplama, çıxma, vurma və bölmə
function yeniSual() {
  const r = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const emel = '+−×÷'[r(0, 3)];
  let a, b, c;
  if (emel === '+') { a = r(1, 20); b = r(1, 20); c = a + b; }
  if (emel === '−') { a = r(2, 20); b = r(1, a); c = a - b; }       // cavab mənfi olmur
  if (emel === '×') { a = r(2, 10); b = r(2, 10); c = a * b; }
  if (emel === '÷') { b = r(2, 10); c = r(1, Math.floor(20 / b)); a = b * c; } // qalıqsız
  const yanlis = [c + 1, c + 2, c + 3, c - 1, c - 2].filter(x => x >= 0).sort(() => Math.random() - .5);
  const v = [c, ...yanlis.slice(0, 3)].sort(() => Math.random() - .5);
  return { s: `${a} ${emel} ${b} = ?`, v, d: v.indexOf(c) };
}

const otaqlar = {};
const saylar = (o, t) => Object.values(o.p).filter(x => x.t === t && !x.atildi).length;
function faza(o, f, san) { o.f = f; o.bitme = Date.now() + san * 1000; }
function sualVer(o) { o.q = yeniSual(); o.n++; o.cavab = {}; o.ses = {}; o.qalibT = null; o.mesaj = ''; faza(o, 'sual', 20); }
function at(o, id) {
  o.p[id].atildi = true;
  o.mesaj = o.p[id].ad + ' oyundan atıldı!';
  faza(o, 'netice', 4);
}
// Səs çoxluğu olan rəqib çıxır; bərabərlik olsa heç kim çıxmır
function sayim(o) {
  const say = {};
  Object.values(o.ses).forEach(i => say[i] = (say[i] || 0) + 1);
  const max = Math.max(0, ...Object.values(say)), bas = Object.keys(say).filter(i => say[i] === max);
  if (bas.length === 1) return at(o, bas[0]);
  o.mesaj = bas.length ? 'Səslər bərabərdir, heç kim çıxmadı.' : 'Heç kim səs vermədi, heç kim çıxmadı.';
  faza(o, 'netice', 4);
}
function yoxla(o) {
  const vaxt = Date.now() >= o.bitme;
  if (o.f === 'sual' && (vaxt || (o.cavab[0] && o.cavab[1]))) { o.mesaj = 'Düz cavab verən olmadı. Düzgün cavab: ' + o.q.v[o.q.d]; faza(o, 'netice', 4); }
  else if (o.f === 'sec' && vaxt) { sayim(o);
  } else if (o.f === 'netice' && vaxt) {
    if (!saylar(o, 0) || !saylar(o, 1)) { o.f = 'son'; o.mesaj = (saylar(o, 0) ? 'Göy' : 'Qırmızı') + ' komanda qalib gəldi!'; }
    else sualVer(o);
  }
}

function emel(m) {
  if (m.act === 'yarat') {
    let pin; do pin = String(100000 + crypto.randomInt(900000)); while (otaqlar[pin]);
    const host = crypto.randomUUID();
    otaqlar[pin] = { host, p: {}, f: 'lobi', n: 0, mesaj: '' };
    return { pin, id: host };
  }
  const o = otaqlar[m.pin];
  if (!o) return { xeta: 'Belə kodlu otaq yoxdur.' };
  yoxla(o);
  if (m.act === 'qosul') {
    if (o.f !== 'lobi') return { xeta: 'Oyun artıq başlayıb.' };
    const ad = String(m.ad || '').trim().slice(0, 16);
    if (!ad) return { xeta: 'Adınızı yazın.' };
    const id = crypto.randomUUID();
    o.p[id] = { ad, t: saylar(o, 0) <= saylar(o, 1) ? 0 : 1 };
    return { pin: m.pin, id };
  }
  const men = o.p[m.id], host = m.id === o.host;
  if (!men && !host) return { xeta: 'Otaqdan çıxmısınız.' };
  if (m.act === 'komanda' && men && o.f === 'lobi') men.t = m.t ? 1 : 0;
  if (m.act === 'basla' && host && (o.f === 'lobi' || o.f === 'son')) {
    Object.values(o.p).forEach(x => x.atildi = false);
    if (saylar(o, 0) && saylar(o, 1)) sualVer(o);
    else o.f = 'lobi'; // komandalardan biri boşdursa, lobiyə qayıdır
  }
  // Ana səhifəyə qayıdan oyunçu otaqdan silinir
  if (m.act === 'cix' && men && o.f === 'son') delete o.p[m.id];
  // Komandadan birinci gələn cavab komandanın cavabı sayılır
  if (m.act === 'cavab' && men && !men.atildi && o.f === 'sual' && m.n === o.n && !o.cavab[men.t] && [0, 1, 2, 3].includes(m.v)) {
    o.cavab[men.t] = { id: m.id, v: m.v };
    if (m.v === o.q.d) { o.qalibT = men.t; o.mesaj = `${men.t ? 'Qırmızı' : 'Göy'} komanda birinci düz cavab verdi! Komanda səs verir…`; faza(o, 'sec', 15); }
    else yoxla(o);
  }
  const secen = !!men && o.f === 'sec' && men.t === o.qalibT && !men.atildi;
  if (m.act === 'at' && secen) {
    const h = o.p[m.hedef];
    if (h && h.t !== men.t && !h.atildi) {
      o.ses[m.id] = m.hedef;
      if (Object.keys(o.ses).length >= saylar(o, men.t)) sayim(o);
    }
  }
  const acar = i => crypto.createHash('sha1').update(i).digest('hex').slice(0, 10);
  const sesler = {};
  if (secen && o.f === 'sec') Object.values(o.ses).forEach(i => sesler[acar(i)] = (sesler[acar(i)] || 0) + 1);
  // Hər kəs yalnız görməli olduğunu alır (düz cavab əvvəlcədən göndərilmir)
  return {
    f: o.f, n: o.n, host, mesaj: o.mesaj, san: Math.max(0, Math.ceil((o.bitme - Date.now()) / 1000)) || 0,
    men: men && { t: men.t, atildi: !!men.atildi }, menimKod: men ? acar(m.id) : null, secen: secen && o.f === 'sec', sesler, menimSes: secen && o.ses[m.id] ? acar(o.ses[m.id]) : null,
    sual: o.q && o.f !== 'lobi' ? { s: o.q.s, v: o.q.v } : null,
    komandaCavabi: men && o.cavab ? o.cavab[men.t]?.v ?? null : null,
    p: Object.entries(o.p).map(([id, x]) => ({ kod: id, ad: x.ad, t: x.t, atildi: !!x.atildi }))
      // başqalarının gizli id-si paylaşılmır
      .map(x => ({ ...x, kod: crypto.createHash('sha1').update(x.kod).digest('hex').slice(0, 10) }))
  };
}

// K.Y loqosu
const LOGO = '<svg class="logo" viewBox="82 297 652 386" role="img" aria-label="K.Y"><path fill="#1565ff" d="M82 371 L136 364 L242 341 L214 384 L248 577 L272 591 L236 597 L222 641 L200 611 L174 541 L132 537 L166 514 L138 404 Z M244 471 L338 367 L378 351 L476 301 L414 371 L426 377 L304 491 L254 519 Z M266 511 L326 469 L418 601 L458 627 L442 635 L464 681 L370 641 L358 617 Z M492 597 L542 583 L526 639 L474 653 Z"/><path fill="#e8192c" d="M486 367 L508 354 L576 341 L564 364 L618 447 L576 499 Z M734 297 L686 377 L702 379 L612 501 L574 479 L634 391 L676 341 Z M572 479 L630 467 L608 593 L630 607 L598 613 L552 683 L560 619 L538 607 L562 589 Z"/></svg>';

const SEHIFE = `<!doctype html><html lang="az"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Komanda Yarışı</title><link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='82 297 652 386'><path fill='%231565ff' d='M82 371 L136 364 L242 341 L214 384 L248 577 L272 591 L236 597 L222 641 L200 611 L174 541 L132 537 L166 514 L138 404 Z M244 471 L338 367 L378 351 L476 301 L414 371 L426 377 L304 491 L254 519 Z M266 511 L326 469 L418 601 L458 627 L442 635 L464 681 L370 641 L358 617 Z M492 597 L542 583 L526 639 L474 653 Z'/><path fill='%23e8192c' d='M486 367 L508 354 L576 341 L564 364 L618 447 L576 499 Z M734 297 L686 377 L702 379 L612 501 L574 479 L634 391 L676 341 Z M572 479 L630 467 L608 593 L630 607 L598 613 L552 683 L560 619 L538 607 L562 589 Z'/></svg>">
<style>
body{margin:0;min-height:100vh;background:#fdf6ec;color:#1f2933;font:18px system-ui,sans-serif;text-align:center}
h1{margin:12px 0}.bas{display:flex;align-items:center;justify-content:center;gap:14px}h1.bas{font-size:min(2.2rem,7vw);white-space:nowrap}.logo{height:1.8em;width:auto;flex:none}
.men{display:inline-block;padding:6px 20px;border:3px solid #1f2933;border-radius:50%;background:#fde047;font-weight:900}
main{max-width:720px;margin:auto;padding:22px}
h1{font-size:2.2rem}
input,button{font:inherit;font-weight:700;padding:14px 22px;border:2px solid #1f2933;border-radius:40px;margin:6px;cursor:pointer;background:#fff;color:#1f2933;box-shadow:0 4px 0 #1f2933}
input{width:220px;text-align:center;box-shadow:none}
.k{display:flex;gap:12px;margin-top:18px}.k>div{flex:1;border-radius:22px;padding:8px;background:#dbeafe;border:3px solid #1d4ed8}.k>div+div{background:#fee2e2;border-color:#b91c1c}
.v{display:flex;flex-direction:column;gap:6px;counter-reset:h}
.v button{text-align:left;font-size:1.5rem}
.v button::before{counter-increment:h;content:counter(h,upper-alpha);display:inline-block;width:36px;line-height:36px;margin-right:16px;border-radius:50%;background:#1f2933;color:#fde68a;text-align:center;font-size:1rem}
.v button.sec,.k button.sec{background:#fde047}
.atildi{opacity:.4;text-decoration:line-through}
.pin{font-size:3.5rem;font-weight:900;letter-spacing:6px;border:4px dashed #1f2933;border-radius:22px;background:#fff}
</style><main id="m"></main><script>
let S=JSON.parse(sessionStorage.getItem('s')||'null'),son='';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
async function api(b){const r=await fetch('/api',{method:'POST',body:JSON.stringify({...S,...b})});return r.json()}
function giris(x){S=null;sessionStorage.clear();son='';m.innerHTML='<h1 class="bas">${LOGO}<span>Komanda Yarışı</span></h1><input id="pin" inputmode="numeric" placeholder="Oyun kodu"><br><input id="ad" maxlength="16" placeholder="Adın"><br><button onclick="gir(\\'qosul\\')">Daxil ol</button><p>'+esc(x||'')+'</p><button onclick="gir(\\'yarat\\')">Yeni oyun yarat (müəllim)</button>'}
async function gir(act){const b=act==='qosul'?{act,pin:pin.value.trim(),ad:ad.value}:{act};const r=await api(b);if(r.xeta)return giris(r.xeta);S=r;sessionStorage.setItem('s',JSON.stringify(r));dovr()}
async function gonder(b){const s=S,d=await api(b);if(S===s)cek(d)}
function anaSehife(){api({act:'cix'}).catch(()=>{});giris()}
function cek(d){if(d.xeta)return giris(d.xeta);
 const siyahi=(t,sec)=>d.p.filter(x=>x.t===t).map(x=>sec&&!x.atildi?'<button class="'+(d.menimSes===x.kod?'sec':'')+'" data-k="'+x.kod+'">'+esc(x.ad)+' · '+(d.sesler[x.kod]||0)+' səs</button><br>':'<div class="'+(x.atildi?'atildi':'')+'">'+(x.kod===d.menimKod?'<span class="men">'+esc(x.ad)+' (Sən)</span>':esc(x.ad))+'</div>').join('');
 const komandalar=sec=>'<div class="k">'+[0,1].map(t=>'<div><h3>'+(t?'Qırmızı':'Göy')+' ('+d.p.filter(x=>x.t===t&&!x.atildi).length+')</h3>'+siyahi(t,sec&&d.men.t!==t)+'</div>').join('')+'</div>';
 let h='';
 if(d.f==='lobi')h=(d.host?'<h2>Oyun kodu</h2><div class="pin">'+S.pin+'</div><button data-a="basla">Oyunu başlat</button><p>Hər komandada ən azı 1 nəfər olmalıdır.</p>':'<h2>Komandanı seç</h2><button data-t="0" style="background:#93c5fd">Göy</button><button data-t="1" style="background:#fca5a5">Qırmızı</button>')+komandalar();
 else if(d.f==='son')h='<h1>🏆 '+esc(d.mesaj)+'</h1>'+komandalar()+(d.host?'<button data-a="basla">Yenidən oyna</button><br>':'')+'<button onclick="anaSehife()">Ana səhifəyə qayıt</button>';
 else{h='<p>Sual '+d.n+' · '+d.san+' san</p><h1>'+esc(d.sual.s)+'</h1>';
  if(d.f==='sual'){const bagli=d.host||d.men.atildi||d.komandaCavabi!==null;
   h+='<div class="v">'+d.sual.v.map((v,i)=>'<button data-v="'+i+'" class="'+(d.komandaCavabi===i?'sec':'')+'" style="'+(bagli&&d.komandaCavabi!==i?'opacity:.5':'')+'" '+(bagli?'disabled':'')+'>'+esc(v)+'</button>').join('')+'</div>';
   if(d.komandaCavabi!==null)h+='<p>Komandanın cavabı qəbul edildi.</p>'}
  else h+='<h2>'+esc(d.mesaj)+'</h2>';
  if(d.men&&d.men.atildi)h+='<p>Sən oyundan atıldın, indi izləyirsən.</p>';
  if(d.secen)h+='<p>Rəqibdən kimin çıxacağına səs ver:</p>';
  h+=komandalar(d.secen)}
 if(h!==son){son=h;m.innerHTML=h}}
m.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b||!S)return;const x=b.dataset;
 if(x.a)gonder({act:x.a});if(x.t)gonder({act:'komanda',t:+x.t});
 if(x.v)gonder({act:'cavab',v:+x.v,n:+m.querySelector('p').textContent.split(' ')[1]});
 if(x.k)gonder({act:'at',hedef:x.k})});
let dovrede=false;
async function dovr(){if(dovrede)return;dovrede=true;while(S){try{const s=S,d=await api({act:'veziyyet'});if(S===s)cek(d)}catch(e){}await new Promise(r=>setTimeout(r,400))}dovrede=false}
if(S)dovr();else giris();
</script></html>`;

// Seçilən oyunçunun açıq kodunu gizli id-yə çevirir
function hedefTap(m) {
  const o = otaqlar[m.pin];
  if (m.act === 'at' && o) m.hedef = Object.keys(o.p).find(i => crypto.createHash('sha1').update(i).digest('hex').slice(0, 10) === m.hedef);
  return m;
}

http.createServer((req, res) => {
  if (req.method !== 'POST') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(SEHIFE); }
  let govde = '';
  req.on('data', d => { govde += d; if (govde.length > 2000) req.destroy(); });
  req.on('end', () => {
    let c; try { c = emel(hedefTap(JSON.parse(govde))); } catch (e) { c = { xeta: 'Xəta baş verdi.' }; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(c));
  });
}).listen(PORT, () => {
  console.log('Bu kompüterdə: http://localhost:' + PORT);
  for (const i of Object.values(os.networkInterfaces()).flat())
    if (i.family === 'IPv4' && !i.internal) console.log('Telefonlar üçün (eyni Wi-Fi): http://' + i.address + ':' + PORT);
});
