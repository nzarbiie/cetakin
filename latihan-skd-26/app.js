'use strict';
const $=id=>document.getElementById(id), letters='ABCDE', config=window.SKD_CONFIG, banks=window.SKD_BANKS||{}, outKey='skd-sync-outbox-v2';
const packages=config.packages; let P=null,Q=[],S=null,only=false,sending=false,syncError='';
function get(key){try{return JSON.parse(localStorage.getItem(key))}catch(e){return null}}
function put(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch(e){return false}}
function key(){return 'skd-session-v2-'+P.id}
function store(){if(!put(key(),S))$('startError').textContent='Penyimpanan browser tidak tersedia. Jangan tutup halaman.';}
function read(){return get(key()) || (P.id==='paket-02'?get('skd-paket02-v1'):null)}
function show(id){for(const x of ['start','exam','result'])$(x).classList.toggle('hidden',x!==id)}
function newId(){return crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
function choose(p){if(!p.available||!banks[p.id]?.length)return; P=p;Q=banks[p.id];S=null;only=false; $('timer').textContent=String(p.minutes).padStart(2,'0')+':00';$('packageInfo').textContent=p.title+' · '+Q.length+' soal · '+p.minutes+' menit · '+['TWK','TIU','TKP'].map(c=>c+' '+Q.filter(q=>q.cat===c).length).join(', '); $('startError').textContent='';renderPackages();refreshResume()}
function renderPackages(){ $('packages').replaceChildren(); packages.forEach(p=>{let b=document.createElement('button');b.className='package-card'+(P?.id===p.id?' selected':''); b.disabled=!p.available||!banks[p.id]?.length;b.setAttribute('aria-pressed',String(P?.id===p.id));let t=document.createElement('strong');t.textContent=p.title;let s=document.createElement('span');s.className='tag';s.textContent=b.disabled?'Segera hadir':'Tersedia';let d=document.createElement('span');d.className='muted';d.textContent=b.disabled?'Belum tersedia':banks[p.id].length+' soal · '+p.minutes+' menit';b.append(t,s,d);b.onclick=()=>choose(p);$('packages').append(b)})}
function refreshResume(){const saved=read();$('resume').classList.toggle('hidden',!saved);$('resume').textContent=saved?.done?'Lihat hasil tersimpan':'Lanjutkan sesi tersimpan';if(saved?.name&&!$('name').value)$('name').value=saved.name}
function validate(){const name=$('name').value.trim(); if(!P||!name||!$('consent').checked){$('startError').textContent='Pilih paket, isi nama, dan centang persetujuan terlebih dahulu.';return null} $('startError').textContent='';return name}
function start(name){const at=Date.now(); S={id:newId(),name,at,end:at+P.minutes*60000,i:0,a:{},f:{},done:false,consent:true};store();enqueue();show('exam');draw();tick()}
function tick(){if(!S||S.done)return;let sec=Math.max(0,Math.ceil((S.end-Date.now())/1000));$('timer').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');if(!sec)finish(true)}
setInterval(tick,500);
function finish(auto=false){if(!S||S.done)return;if(!auto&&!confirm('Selesaikan ujian? '+(Q.length-Object.keys(S.a).length)+' soal masih kosong.'))return;S.done=true;S.finished=Math.min(Date.now(),S.end);store();enqueue();results()}
function score(q,i){return q.w[S.a[i]]||0}
function results(){show('result');$('timer').textContent='SELESAI';$('who').textContent=S.name+' • '+P.title+' • '+Object.keys(S.a).length+' soal dijawab';let sums=['TWK','TIU','TKP'].map(c=>Q.reduce((v,q,i)=>v+(q.cat===c?score(q,i):0),0));let max=['TWK','TIU','TKP'].map(c=>Q.filter(q=>q.cat===c).length*5);$('scores').innerHTML=['TOTAL','TWK','TIU','TKP'].map((c,i)=>`<div>${c}<strong>${i?sums[i-1]:sums.reduce((a,b)=>a+b,0)}</strong><small>/ ${i?max[i-1]:max.reduce((a,b)=>a+b,0)}</small></div>`).join('');$('status').textContent=(P.id==='paket-01'?'Acuan latihan 2026 (umum): ':'Acuan latihan 2024 (umum): ')+'TWK 65, TIU 80, TKP 166. '+(sums.every((v,i)=>v>=[65,80,166][i])?'Ketiga ambang latihan tercapai.':'Ada ambang latihan yang belum tercapai.')+' Bukan penetapan kelulusan resmi.';renderReview();updateSync()}
let volatileQueue=null;
function queue(){return volatileQueue!==null?{...volatileQueue}:{...(get(outKey)||{})}}
function writeQueue(q){volatileQueue=put(outKey,q)?null:{...q}}
function enqueue(){if(!S.consent)return;let q=queue();q[S.id]={id:S.id,name:S.name,packageId:P.id,at:S.at,finished:S.done?S.finished:null,answers:S.done?S.a:{},state:S.done?'SELESAI':'MULAI',consent:true};writeQueue(q);updateSync();flush()}
function updateSync(){const q=queue(),n=Object.keys(q).length,pending=S&&q[S.id]; const ready=!!config.endpoint; let home=!ready?'Google Sheets belum dikonfigurasi. Data baru tersimpan di perangkat.':n?`${n} pengiriman menunggu. ${syncError}`:'Tidak ada pengiriman tertunda di perangkat ini.'; $('homeSync').textContent=home; $('homeSync').className='sync '+(n||!ready?'warn':'ok');$('homeRetry').classList.toggle('hidden',!ready||!n); $('resultSync').textContent=!ready?'Hasil tersimpan di browser; Google Sheets belum dihubungkan.':pending?(sending?'Mengirim hasil ke Google Sheets…':'Hasil tersimpan di browser, belum dikonfirmasi Google Sheets. '+syncError):S?.done?'Hasil telah dikonfirmasi tersimpan di Google Sheets.':''; $('resultSync').className='sync '+(!ready||pending?'warn':'ok');$('retry').classList.toggle('hidden',!ready||!S?.done);$('retry').disabled=sending}
async function flush(){
 if(sending||!config.endpoint)return;
 sending=true;syncError='';updateSync();
 const errors=[];
 try{
  for(const item of Object.values(queue())){
   const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),20000);
   try{
    const r=await fetch(config.endpoint,{method:'POST',body:JSON.stringify(item),headers:{'Content-Type':'text/plain;charset=UTF-8'},signal:ctrl.signal,redirect:'follow',credentials:'omit'});
    const body=await r.text();let ack;
    if(!r.ok)throw Error('HTTP '+r.status);
    try{ack=JSON.parse(body)}catch(e){throw Error(/^\s*</.test(body)?'Server mengembalikan halaman HTML, bukan JSON. Periksa deployment dan izin Web App.':'Respons server bukan JSON: '+body.slice(0,120))}
    if(!ack||ack.ok!==true)throw Error(String(ack?.error||ack?.message||'Server tidak mengonfirmasi penyimpanan').slice(0,200));
    if(ack.id!==item.id)throw Error('ID konfirmasi server tidak cocok');
    let q=queue();if(q[item.id]?.state===item.state){delete q[item.id];writeQueue(q)}
   }catch(e){
    const msg=e.name==='AbortError'?'Waktu koneksi habis':e instanceof TypeError?'Koneksi gagal (jaringan, CORS, atau izin Web App).':e.message;
    errors.push(item.packageId+': '+msg);console.warn('SKD sync:',item.packageId,msg);
   }finally{clearTimeout(timer)}
  }
 }finally{syncError=errors.length?'Detail: '+errors[0]:'';sending=false;updateSync();if(!syncError&&Object.keys(queue()).length)flush()}
}
function draw(){let q=Q[S.i];$('cat').textContent=q.cat;$('num').textContent=`Soal ${q.n} / ${Q.length}`;$('question').textContent=q.img&&P.id!=='paket-01'?'Perhatikan gambar dan pilih jawaban yang tepat.':q.q;$('picture').replaceChildren();if(q.img){let im=new Image();im.src=q.img;im.alt='Gambar soal '+q.n;$('picture').append(im)}$('options').replaceChildren();q.o.forEach((o,j)=>{let l=document.createElement('label');l.className='option';let r=document.createElement('input');r.type='radio';r.name='choice';r.checked=S.a[S.i]===j;r.onchange=()=>{S.a[S.i]=j;store();drawNav()};let t=document.createElement('span');t.textContent=letters[j]+'. '+(q.img?'Pilihan '+letters[j]:o);l.append(r,t);$('options').append(l)});$('prev').disabled=S.i===0;$('next').textContent=S.i===Q.length-1?'Selesaikan':'Selanjutnya';$('mark').textContent=S.f[S.i]?'Batalkan tanda':'Tandai ragu';drawNav();store()}function drawNav(){$('nav').replaceChildren();Q.forEach((q,i)=>{let b=document.createElement('button');b.textContent=q.n;b.className=(S.f[i]?'flagged':S.a[i]!==undefined?'answered':'')+(i===S.i?' current':'');b.onclick=()=>{S.i=i;draw()};$('nav').append(b)});$('progress').textContent=`${Object.keys(S.a).length} dijawab • ${Q.length-Object.keys(S.a).length} kosong • ${Object.values(S.f).filter(Boolean).length} ragu`}

function renderReview(){$('review').replaceChildren();Q.forEach((q,i)=>{let v=score(q,i);if(only&&v===5)return;let d=document.createElement('div');d.className='review';let h=document.createElement('h3');h.textContent=q.n+'. '+q.cat+' — '+v+'/5';h.className=v===5?'good':'bad';let t=document.createElement('p');t.textContent=q.q;d.append(h,t);if(q.img){let im=new Image();im.src=q.img;d.append(im)}q.o.forEach((o,j)=>{let p=document.createElement('p');p.textContent=letters[j]+'. '+o+(q.cat==='TKP'?' (bobot '+q.w[j]+')':'')+(S.a[i]===j?' ← jawaban Anda':'')+(q.w[j]===5?' ✓':'');p.className=q.w[j]===5?'good':'';d.append(p)});let e=document.createElement('p');e.textContent='Pembahasan: '+q.e;d.append(e);$('review').append(d)})}
$('begin').onclick=()=>{let name=validate();if(!name)return;if(read()&&!confirm('Mulai sesi baru untuk paket ini? Sesi sebelumnya pada perangkat ini akan diganti.'))return;start(name)};
$('resume').onclick=()=>{let saved=read();if(!saved)return;if(!saved.consent||!saved.id){let name=validate();if(!name)return;saved.name=name;saved.id=newId();saved.consent=true;if(saved.done)saved.finished=Math.min(saved.finished||Date.now(),saved.end);S=saved;store();enqueue()}else{S=saved;if(!S.done)enqueue()}if(S.done)results();else{show('exam');draw();tick()}};
$('prev').onclick=()=>{if(S.i>0){S.i--;draw()}};$('next').onclick=()=>{if(S.i<Q.length-1){S.i++;draw()}else finish()};$('mark').onclick=()=>{S.f[S.i]=!S.f[S.i];draw()};$('clear').onclick=()=>{delete S.a[S.i];draw()};$('finish').onclick=()=>finish();$('restart').onclick=()=>{S=null;only=false;$('filter').textContent='Tampilkan jawaban belum maksimal';show('start');choose(P);updateSync()};$('print').onclick=()=>print();$('filter').onclick=()=>{only=!only;$('filter').textContent=only?'Tampilkan semua soal':'Tampilkan jawaban belum maksimal';renderReview()};$('retry').onclick=()=>{if(S?.done&&S.consent){enqueue()}else{flush()}};$('homeRetry').onclick=flush;window.addEventListener('online',flush);setInterval(flush,60000);const first=packages.find(p=>p.available&&banks[p.id]?.length);if(first)choose(first);else renderPackages();updateSync();flush();
