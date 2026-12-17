/* Report model and PDF export; all dates are Indonesian Western Time (WIB). */
(function (root) {
  'use strict';
  const STATUS = {submitted:'WO Masuk', in_progress:'On Progress', pending_validation:'Menunggu Validasi', revision:'Perlu Revisi', done:'Work Done'};
  const TZ = 'Asia/Jakarta';
  const dateParts = new Intl.DateTimeFormat('en-CA', {timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit'});
  const dateLabel = new Intl.DateTimeFormat('id-ID', {timeZone:TZ, day:'2-digit',month:'short',year:'numeric'});
  const timeLabel = new Intl.DateTimeFormat('id-ID', {timeZone:TZ, hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function dateKey(value) {
    if (!value) return '';
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return '';
    const p = Object.fromEntries(dateParts.formatToParts(d).map(part => [part.type,part.value]));
    return p.year+'-'+p.month+'-'+p.day;
  }
  function validDay(key) {
    return /^\d{4}-\d{2}-\d{2}$/.test(key) && dateKey(key+'T12:00:00+07:00') === key;
  }
  function dateText(value) {
    return dateKey(value) ? dateLabel.format(new Date(value)) : '-';
  }
  function timestampText(value) {
    return dateKey(value) ? dateText(value)+' '+timeLabel.format(new Date(value)).replace('.',':')+' WIB' : '-';
  }
  function periodText(from,to) {
    return validDay(from) && validDay(to) ? dateText(from+'T12:00:00+07:00')+' - '+dateText(to+'T12:00:00+07:00') : '-';
  }
  function preset(kind, now = new Date()) {
    const to = dateKey(now);
    let from = to;
    if(kind === 'week') {const d = new Date(to+'T12:00:00+07:00'); d.setUTCDate(d.getUTCDate()-6); from=dateKey(d);}
    if(kind === 'month') from=to.slice(0,8)+'01';
    return {from,to};
  }
  function scopeLabel(scope) {return scope === 'actor' ? 'Aktivitas admin (pelaku)' : 'Progress WO (PIC/penerima)';}
  function scopeNote(scope) {
    return scope === 'actor'
      ? 'Mencakup perubahan WO oleh akun admin terpilih dan aktivitas kerja sama. Pengajuan WO publik tidak dihitung.'
      : 'Mencakup pengajuan dan seluruh perubahan status WO yang ditujukan kepada PIC terpilih, termasuk perubahan oleh admin lain.';
  }
  function build({orders=[],logs=[],partnerships=[],partnershipLogs=[],member,from,to,scope='pic'}) {
    if(!validDay(from)||!validDay(to)||from>to) throw new Error('Pilih rentang tanggal yang valid. Tanggal awal tidak boleh melebihi tanggal akhir.');
    const orderMap=new Map(orders.map(o=>[String(o.id),o]));
    const partnerMap=new Map(partnerships.map(p=>[String(p.id),p]));
    const rows=[];
    const inRange = timestamp => {const key=dateKey(timestamp);return key && key>=from && key<=to;};
    for(const log of logs){
      if(!inRange(log.timestamp)) continue;
      const order=orderMap.get(String(log.workOrderId));
      const created = !log.fromStatus && log.toStatus === 'submitted';
      // Public submission actors are requester names, not authenticated admin accounts.
      if(scope === 'actor' ? (log.actor !== member || created || !log.fromStatus) : (!order || order.assignee !== member)) continue;
      rows.push({timestamp:log.timestamp, type:'WO',ref:String(log.workOrderId||'-'), title:order?.title||'Work Order',client:order?.clientName||'',actor:log.actor||'-',pic:order?.assignee||'-',action:log.action||'Status diperbarui', from:log.fromStatus||'',to:log.toStatus||'',note:log.note||''});
    }
    if(scope === 'actor') for(const log of partnershipLogs){
      if(log.actor!==member||!inRange(log.timestamp)) continue;
      const partner=partnerMap.get(String(log.partnershipId));
      rows.push({timestamp:log.timestamp,type:'Relasi',ref:String(log.partnershipId||'-'),title:partner?.partnerName||'Kerja sama',client:'',actor:log.actor,pic:'',action:log.action||'Aktivitas kerja sama',from:'',to:'',note:log.detail||''});
    }
    rows.sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp));
    return {member,from,to,scope,rows,summary:[
      {label:'Total aktivitas',value:rows.length},
      {label:'WO terkait (unik)',value:new Set(rows.filter(r=>r.type==='WO').map(r=>r.ref)).size},
      {label:'Work Done (unik)',value:new Set(rows.filter(r=>r.type==='WO'&&r.to==='done').map(r=>r.ref)).size},
      scope==='actor' ? {label:'Aktivitas relasi',value:rows.filter(r=>r.type==='Relasi').length}
        : {label:'WO Masuk (unik)',value:new Set(rows.filter(r=>r.type==='WO'&&r.to==='submitted').map(r=>r.ref)).size}
    ]};
  }
  function transitionText(row){
    const from=STATUS[row.from]||row.from, to=STATUS[row.to]||row.to;
    return from && to ? from+' -> '+to : (to||'-');
  }
  async function createPdf(report, generatedAt = new Date()){
    if(!root.PDFLib) throw new Error('Modul PDF belum termuat. Muat ulang halaman.');
    const {PDFDocument,StandardFonts,rgb}=root.PDFLib;
    const doc=await PDFDocument.create();
    doc.setTitle('Laporan Progress - '+report.member);
    doc.setAuthor('Working Space');
    doc.setSubject('Riwayat aktivitas '+periodText(report.from, report.to));
    const regular=await doc.embedFont(StandardFonts.Helvetica);
    const bold=await doc.embedFont(StandardFonts.HelveticaBold);
    const chars=new Set(regular.getCharacterSet());
    // The built-in Helvetica has Latin/WinAnsi coverage. Replace unsupported glyphs safely.
    function clean(value){
      return Array.from(String(value??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/→/g,'->').replace(/✓/g,'OK').replace(/\t/g,' '), ch => ch==='\n'||chars.has(ch.codePointAt(0)) ? ch : '?').join('');
    }
    const W=841.89,H=595.28,M=32, WIDTH=W-M*2;
    const ink=rgb(.09,.15,.24), navy=rgb(.07,.12,.21),muted=rgb(.33,.40,.49),line=rgb(.86,.89,.93),blue=rgb(.22,.42,.82),white=rgb(1,1,1), pale=rgb(.95,.97,.99);
    let page,y;
    const cols=[91,184,131,180,WIDTH-91-184-131-180];
    function rect(x,top,w,h,fill,border){
      page.drawRectangle({x,y:H-top-h,width:w,height:h,color:fill,...(border?{borderColor:border,borderWidth:.6}:{})});
    }
    function txt(s,x,top,size=10,font=regular,color=ink){
      const t=clean(s); if(!t) return;
      page.drawText(t,{x,y:H-top-size,size,font,color});
    }
    function wrap(value,width,font=regular,size=10){
      const out=[];
      const fits=s=>font.widthOfTextAtSize(s,size)<=width;
      for(const para of clean(value).split('\n')){
        let cur='';
        for(const word of para.split(/\s+/).filter(Boolean)){
          if(fits(cur ? cur+' '+word:word)){cur=cur ? cur+' '+word:word;continue;}
          if(cur){out.push(cur);cur='';}
          if(fits(word)){cur=word;continue;}
          let part='';
          for(const ch of word){if(part&&!fits(part+ch)){out.push(part);part='';}part+=ch;}
          cur=part;
        }
        out.push(cur);
      }
      return out.length?out:[''];
    }
    function newPage(first){
      page=doc.addPage([W,H]);
      rect(0,0,W,82,navy);
      txt('WORKING SPACE',M,17,10,bold,rgb(.66,.78,1));
      txt('Laporan Progress & Riwayat Aktivitas',M,33,23,bold,white);
      txt(report.member,W-260,22,12,bold,white);
      txt(periodText(report.from,report.to)+'  |  WIB',W-260,43,10,regular,white);
      y=96;
      txt(scopeLabel(report.scope),M,y,12,bold,blue);
      y+=19;
      if(first){
        const lines=wrap(scopeNote(report.scope),WIDTH,regular,10);
        lines.forEach((s,i)=>txt(s,M,y+i*13,10,regular,muted));
        y+=lines.length*13+12;
        const boxW=(WIDTH-30)/4;
        report.summary.forEach((s,i)=>{
          const x=M+i*(boxW+10);
          rect(x,y,boxW,52,pale,line);
          txt(s.label,x+10,y+8,10,regular,muted);
          txt(String(s.value),x+10,y+23,20,bold,ink);
        });
        y+=67;
        txt('Riwayat aktivitas  |  Urutan dari terlama ke terbaru',M,y,11,bold);
        y+=20;
      }
      tableHeader();
    }
    function tableHeader(){
      rect(M,y,WIDTH,27,blue);
      let x=M;
      ['Tanggal / waktu','Pekerjaan / relasi','Pelaku / PIC','Aktivitas / status','Catatan'].forEach((h,i)=>{txt(h,x+7,y+8,10,bold,white);x+=cols[i];});
      y+=27;
    }
    const rowFont=9.5, leading=13, limit=H-46;
    newPage(true);
    if(!report.rows.length){
      rect(M,y,WIDTH,45,pale,line);
      txt('Tidak ada aktivitas tercatat pada periode ini.',M+10,y+15,11,regular,muted);
    }
    for(let index=0;index<report.rows.length;index++){
      const r=report.rows[index];
      const cells=[
        dateText(r.timestamp)+'\n'+timeLabel.format(new Date(r.timestamp)).replace('.',':')+' WIB',
        [r.title,r.type+' / '+r.ref,r.client?'Klien: '+r.client:''].filter(Boolean).join('\n'),
        ['Pelaku: '+r.actor,r.pic?'PIC: '+r.pic:''].filter(Boolean).join('\n'),
        [r.action,r.to||r.from?transitionText(r):''].filter(Boolean).join('\n'),
        r.note||'-'
      ].map((v,i)=>wrap(v,cols[i]-14,regular,rowFont));
      let offset=0;
      const total=Math.max(...cells.map(c=>c.length));
      while(offset<total){
        let remaining=Math.floor((limit-y-14)/leading);
        if(remaining<1 || (offset===0 && total>remaining && total<=30)){newPage(false);remaining=Math.floor((limit-y-14)/leading);}
        const n=Math.min(remaining,total-offset);
        const height=n*leading+14;
        rect(M,y,WIDTH,height,index%2===0?white:pale,line);
        let x=M;
        cells.forEach((c,i)=>{
          if(offset>0&&i===0&&offset>=c.length)txt('(lanjutan)',x+7,y+7,rowFont,regular,muted);
          else c.slice(offset,offset+n).forEach((s,j)=>txt(s,x+7,y+7+j*leading,rowFont,i===0?bold:regular,ink));
          x+=cols[i];
        });
        y+=height;offset+=n;
        if(offset<total)newPage(false);
      }
    }
    const pages=doc.getPages();
    for(let i=0;i<pages.length;i++){
      page=pages[i];
      rect(M,H-36,WIDTH,1,line);
      txt('Sumber: log Working Space  |  Dibuat: '+timestampText(generatedAt),M,H-29,8,regular,muted);
      txt('Halaman '+(i+1)+' / '+pages.length,W-105,H-29,8,bold,muted);
    }
    return doc.save();
  }
  root.WorkspaceReport={dateKey,dateText,timestampText,periodText,preset,scopeLabel,scopeNote,build,transitionText,createPdf};
})(typeof window!=='undefined'?window:globalThis);
