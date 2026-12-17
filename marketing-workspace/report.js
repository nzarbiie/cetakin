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
  function statusLabel(status) { return Object.prototype.hasOwnProperty.call(STATUS,status) ? STATUS[status] : String(status || 'Belum diketahui'); }
  function scopeNote() {
    return 'WO disaring berdasarkan tanggal masuk (WIB). Status adalah status terkini saat data disinkronkan, bukan riwayat perubahan.';
  }
  function build({orders=[],member,from,to,syncedAt=''}) {
    if(!validDay(from)||!validDay(to)||from>to) throw new Error('Pilih rentang tanggal yang valid. Tanggal awal tidak boleh melebihi tanggal akhir.');
    const unique=new Map();
    for (const order of orders) {
      if (!order || !order.id || order.assignee !== member) continue;
      const day=dateKey(order.createdAt);
      if (!day || day < from || day > to) continue;
      const id=String(order.id);
      const previous=unique.get(id);
      const updated=Date.parse(order.updatedAt || order.createdAt);
      const previousUpdated=previous ? Date.parse(previous.updatedAt || previous.createdAt) : -Infinity;
      if (!previous || updated >= previousUpdated) unique.set(id,order);
    }
    const rows=[...unique.values()].sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt) || String(a.id).localeCompare(String(b.id))).map((order,i)=>({
      number:i+1, ref:String(order.id), createdAt:order.createdAt,
      title:order.title || 'Work Order', status:order.status || '', statusLabel:statusLabel(order.status)
    }));
    const count=status=>rows.filter(r=>r.status===status).length;
    const summary=[
      {label:'Total WO',value:rows.length,key:'total'},
      {label:'WO Masuk',value:count('submitted'),key:'submitted'},
      {label:'On Progress',value:count('in_progress'),key:'in_progress'},
      {label:'Menunggu Validasi',value:count('pending_validation'),key:'pending_validation'},
      {label:'Perlu Revisi',value:count('revision'),key:'revision'},
      {label:'Work Done',value:count('done'),key:'done'}
    ];
    const other=rows.filter(r=>!Object.prototype.hasOwnProperty.call(STATUS,r.status)).length;
    if(other) summary.push({label:'Status lain',value:other,key:'other'});
    return {member,from,to,rows,summary,syncedAt};
  }
  async function createPdf(report, generatedAt = new Date()){
    if(!root.PDFLib) throw new Error('Modul PDF belum termuat. Muat ulang halaman.');
    const {PDFDocument,StandardFonts,rgb}=root.PDFLib;
    const doc=await PDFDocument.create();
    doc.setTitle('Laporan Progress - '+report.member);
    doc.setAuthor('Working Space');
    doc.setSubject('Daftar Work Order masuk '+periodText(report.from, report.to));
    const regular=await doc.embedFont(StandardFonts.Helvetica);
    const bold=await doc.embedFont(StandardFonts.HelveticaBold);
    const chars=new Set(regular.getCharacterSet());
    // The built-in Helvetica has Latin/WinAnsi coverage. Replace unsupported glyphs safely.
    function clean(value){
      return Array.from(String(value??'').normalize('NFC').replace(/\r\n?/g,'\n').replace(/→/g,'->').replace(/✓/g,'OK').replace(/\t/g,' '), ch => ch==='\n'||chars.has(ch.codePointAt(0)) ? ch : '?').join('');
    }
    const W=595.28,H=841.89,M=34, WIDTH=W-M*2;
    const ink=rgb(.09,.15,.24), navy=rgb(.07,.12,.21),muted=rgb(.33,.40,.49),line=rgb(.86,.89,.93),blue=rgb(.22,.42,.82),white=rgb(1,1,1), pale=rgb(.95,.97,.99);
    let page,y;
    const cols=[30,90,WIDTH-30-90-135,135];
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
    const statusColors={
      submitted: {fill:rgb(.92,.95,1),text:rgb(.20,.34,.64)},
      in_progress:{fill:rgb(.99,.95,.88),text:rgb(.65,.36,.04)},
      pending_validation:{fill:rgb(.95,.92,1),text:rgb(.37,.22,.63)},
      revision:{fill:rgb(1,.91,.90),text:rgb(.65,.21,.23)},
      done:{fill:rgb(.89,.97,.93),text:rgb(.08,.43,.28)},
      other:{fill:pale,text:muted}
    };
    function newPage(first){
      page=doc.addPage([W,H]);
      rect(0,0,W,112,navy);
      txt('WORKING SPACE',M,18,10,bold,rgb(.66,.78,1));
      txt('Laporan Progress Work Order',M,35,23,bold,white);
      txt(report.member,M,71,12,bold,white);
      txt('Periode WO masuk: '+periodText(report.from,report.to)+' | WIB',M,88,10,regular,rgb(.80,.86,.95));
      y=128;
      if(first){
        const lines=wrap(scopeNote(),WIDTH,regular,10);
        lines.forEach((s,i)=>txt(s,M,y+i*13,10,regular,muted));
        y+=lines.length*13+12;
        const boxW=(WIDTH-16)/3;
        report.summary.forEach((s,i)=>{
          const x=M+(i%3)*(boxW+8), top=y+Math.floor(i/3)*56;
          const theme=statusColors[s.key]||{fill:pale,text:ink};
          rect(x,top,boxW,48,theme.fill,line);
          txt(s.label,x+10,top+8,9.5,regular,muted);
          txt(String(s.value),x+10,top+22,19,bold,theme.text);
        });
        y+=Math.ceil(report.summary.length/3)*56+6;
        txt('Daftar Work Order',M,y,12,bold);
        y+=21;
      }
      tableHeader();
    }
    function tableHeader(){
      rect(M,y,WIDTH,27,blue);
      let x=M;
      ['No.','Tanggal masuk','Work Order / ID','Status terkini'].forEach((h,i)=>{txt(h,x+7,y+8,10,bold,white);x+=cols[i];});
      y+=27;
    }
    const rowFont=10, leading=13, limit=H-55;
    newPage(true);
    if(!report.rows.length){
      rect(M,y,WIDTH,45,pale,line);
      txt('Tidak ada Work Order pada rentang tanggal ini.',M+10,y+15,11,regular,muted);
    }
    for(let index=0;index<report.rows.length;index++){
      const r=report.rows[index];
      const cells=[
        String(r.number),dateText(r.createdAt),
        r.title+'\n'+r.ref,r.statusLabel
      ].map((v,i)=>wrap(v,cols[i]-14,i===3?bold:regular,rowFont));
      let offset=0;
      const total=Math.max(...cells.map(c=>c.length));
      while(offset<total){
        let remaining=Math.floor((limit-y-12)/leading);
        if(remaining<1 || (offset===0 && total>remaining && total<=37)){newPage(false);remaining=Math.floor((limit-y-12)/leading);}
        const n=Math.min(remaining,total-offset);
        const height=n*leading+12;
        rect(M,y,WIDTH,height,index%2===0?white:pale,line);
        let x=M;
        cells.forEach((c,i)=>{
          if(i===3&&offset===0){
            const theme=statusColors[r.status]||statusColors.other;
            const blockHeight=Math.min(c.length,n)*leading+4;
            rect(x+4,y+4,cols[i]-8,blockHeight,theme.fill);
          }
          c.slice(offset,offset+n).forEach((s,j)=>txt(s,x+7,y+6+j*leading,rowFont,i===3?bold:regular,i===3?(statusColors[r.status]||statusColors.other).text:ink));
          x+=cols[i];
        });
        y+=height;offset+=n;
        if(offset<total)newPage(false);
      }
    }
    const pages=doc.getPages();
    for(let i=0;i<pages.length;i++){
      page=pages[i];
      rect(M,H-47,WIDTH,1,line);
      txt('Sumber: Work Orders | Dibuat: '+timestampText(generatedAt),M,H-40,8,regular,muted);
      txt('Data disinkronkan: '+timestampText(report.syncedAt || generatedAt),M,H-28,8,regular,muted);
      txt('Halaman '+(i+1)+' / '+pages.length,W-105,H-28,8,bold,muted);
    }
    return doc.save();
  }
  root.WorkspaceReport={dateKey,dateText,timestampText,periodText,preset,scopeNote,build,statusLabel,createPdf};
})(typeof window!=='undefined'?window:globalThis);
