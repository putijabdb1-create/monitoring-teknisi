/* PT PUTRA TIMUR JAYA - MONITORING TEKNISI V5.2
   Analisa MTD dan rencana pencapaian. Tidak melakukan fetch tambahan.
*/
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const norm = v => String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const TARGET = { CMI:15, NJG:8, BTJ:10, CLL:8, GNH:2 };
  const STO = Object.keys(TARGET), DAILY_TARGET = 43, RATIO_TARGET = 90;
  const PS_STATUS = new Set(['ACTCOMP','CONFIG','COMPLETED (PS)','SUDAH TARIK','TARIK DC']);
  const CUSTOMER = new Set(['IZIN BREKET','RESCHEDULE BESOK','RESCHEDULE BESOK 2 HARI','BATAL','DOUBLE INPUT','PENDING','CP RNA','GANTI PAKET','INDIKASI CABUT PASANG','SALAH TAGGING']);
  const TECHNICAL = new Set(['ODP FULL','ODP JAUH','ODP BELUM GOLIVE','KENDALA JALUR','TIDAK ADA ODP']);
  const getData = () => {
    // api.js mendeklarasikan `let monitoringData` sebagai global lexical,
    // sehingga nilainya tidak selalu tersedia sebagai window.monitoringData.
    try { if (typeof monitoringData !== 'undefined' && Array.isArray(monitoringData)) return monitoringData; } catch (_) {}
    return Array.isArray(window.monitoringData) ? window.monitoringData : [];
  };
  const asDate = v => {
    if (v instanceof Date && !Number.isNaN(v.getTime())) return new Date(v.getFullYear(),v.getMonth(),v.getDate());
    if (v == null || v === '') return null;
    if (typeof v === 'number' && v > 20000) { const d = new Date(Math.round((v-25569)*86400*1000)); return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()); }
    const s=String(v).trim();
    let m=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if(m) return new Date(+m[1],+m[2]-1,+m[3]);
    m=/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(s);
    if(m) { let y=+m[3]; if(y<100)y+=2000; return new Date(y,+m[2]-1,+m[1]); }
    const d=new Date(s); return Number.isNaN(d.getTime())?null:new Date(d.getFullYear(),d.getMonth(),d.getDate());
  };
  const dateOf = r => asDate(r.tanggal ?? r.tglOrder ?? r.tanggalOrder ?? r.TANGGAL ?? r['TANGGAL ORDER'] ?? r.date);
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const stoOf = r => {
    const z=norm(r.workzone ?? r.sto ?? r.witel ?? r.area);
    return STO.find(x=>new RegExp('(^|[^A-Z0-9])'+x+'([^A-Z0-9]|$)').test(z)) || 'LAINNYA';
  };
  const reOf = r => norm(r.reStatus ?? r.re ?? r.statusRE ?? r.RE_STATUS);
  const statusOf = r => norm(r.status ?? r.status_bima ?? r.statusAF ?? r.AF);
  const category = r => {
    const s=statusOf(r);
    if(!s) return 'Belum Update';
    if(PS_STATUS.has(s)) return 'PS / Progres';
    if(CUSTOMER.has(s)) return 'Kendala Pelanggan';
    if(TECHNICAL.has(s)) return 'Kendala Teknik';
    return 'Kendala Lainnya';
  };
  function uniqueRows(rows) {
    const map=new Map();
    rows.forEach(r=>{
      const id=norm(r.wo ?? r.WO ?? r.sc ?? r.SC);
      if(!id) return;
      const old=map.get(id);
      if(!old){map.set(id,r);return;}
      const a=reOf(old),b=reOf(r);
      if(b==='RE HI'&&a!=='RE HI') map.set(id,r);
      else if(category(r)==='PS / Progres'&&category(old)!=='PS / Progres') map.set(id,r);
    });
    return [...map.values()];
  }
  const fmt=n=>Math.round(n||0).toLocaleString('id-ID');
  const pct=(n,d)=>d?n/d*100:0;
  const table=(headers,rows,cls='')=>`<div class="report-table-wrap"><table class="report-table ${cls}"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">Belum ada data pada periode ini.</td></tr>`}</tbody></table></div>`;
  function render(){
    const root=$('analyticsReport'); if(!root)return;
    const all=getData();
    const now=new Date(); now.setHours(0,0,0,0);
    const year=now.getFullYear(), month=now.getMonth(), elapsed=now.getDate(), daysInMonth=new Date(year,month+1,0).getDate(), remaining=daysInMonth-elapsed;
    const monthRows=uniqueRows(all.filter(r=>{const d=dateOf(r);return d&&d.getFullYear()===year&&d.getMonth()===month;}));
    const byDate={};
    monthRows.forEach(r=>{const d=dateOf(r);if(!d)return;const k=dayKey(d);(byDate[k] ||= []).push(r);});
    const reRows=monthRows.filter(r=>['RE HI','RE KEMARIN'].includes(reOf(r)));
    const psRows=monthRows.filter(r=>category(r)==='PS / Progres');
    const reCount=reRows.length, psCount=psRows.length, ratio=pct(psCount,reCount);
    const avgRE=elapsed?reCount/elapsed:0;
    const forecastRE=reCount+avgRE*remaining;
    const targetPS=Math.ceil(forecastRE*RATIO_TARGET/100);
    const needPS=Math.max(0,targetPS-psCount);
    const needPerDay=remaining?Math.ceil(needPS/remaining):needPS;
    const avgPS=elapsed?psCount/elapsed:0;
    const forecastPS=psCount+avgPS*remaining;
    const forecastRatio=pct(forecastPS,forecastRE);
    const psTargetMonth=Math.ceil(DAILY_TARGET*daysInMonth*RATIO_TARGET/100);
    const psTargetToday=Math.ceil(DAILY_TARGET*elapsed*RATIO_TARGET/100);
    const psGapToday=Math.max(0,psTargetToday-psCount);
    const psPerDayRemaining=remaining?Math.ceil(Math.max(0,psTargetMonth-psCount)/remaining):Math.max(0,psTargetMonth-psCount);
    const stoRows=STO.map(sto=>{const rr=reRows.filter(r=>stoOf(r)===sto), pp=psRows.filter(r=>stoOf(r)===sto);return [sto,fmt(pp.length),fmt(rr.length),`${pct(pp.length,rr.length).toFixed(1)}%`,fmt(TARGET[sto])];});
    const cats=['Kendala Pelanggan','Kendala Teknik','Kendala Lainnya','Belum Update'];
    const catCounts=cats.map(c=>[c,fmt(monthRows.filter(r=>category(r)===c).length),`${pct(monthRows.filter(r=>category(r)===c).length,monthRows.length).toFixed(1)}%`]);
    const dailyRows=[];
    let cumRE=0,cumPS=0;
    for(let day=1;day<=daysInMonth;day++){
      const d=new Date(year,month,day), k=dayKey(d), rows=byDate[k]||[];
      const rr=rows.filter(r=>['RE HI','RE KEMARIN'].includes(reOf(r))).length;
      const pp=rows.filter(r=>category(r)==='PS / Progres').length;
      if(day<=elapsed){cumRE+=rr;cumPS+=pp;}
      const cumulativePct=day<=elapsed?pct(cumPS,cumRE):pct(cumPS+(needPerDay*(day-elapsed)),forecastRE);
      const target=day<=elapsed?RATIO_TARGET:Math.min(100,cumulativePct);
      dailyRows.push([String(day),day<=elapsed?fmt(pp):'—',day<=elapsed?fmt(rr):'—',day<=elapsed?`${pct(pp,rr).toFixed(1)}%`:'—',day<=elapsed?`${pct(cumPS,cumRE).toFixed(1)}%`:`Rencana ${target.toFixed(1)}%`,day<=elapsed?'Aktual':`Kejar ${fmt(needPerDay)} PS/hari`]);
    }
    const open=monthRows.filter(r=>category(r)!=='PS / Progres');
    const tech={};
    open.forEach(r=>{const name=String(r.teknisi||'Belum ditentukan').trim()||'Belum ditentukan';tech[name] ||= {sto:stoOf(r),total:0,customer:0,technical:0,other:0,blank:0};tech[name].total++;const c=category(r);if(c==='Kendala Pelanggan')tech[name].customer++;else if(c==='Kendala Teknik')tech[name].technical++;else if(c==='Belum Update')tech[name].blank++;else tech[name].other++;});
    const techRows=Object.entries(tech).sort((a,b)=>b[1].total-a[1].total).slice(0,50).map(([n,v])=>[esc(n),v.sto,fmt(v.total),fmt(v.customer),fmt(v.technical),fmt(v.other+v.blank)]);
    const dailyTargetRows=STO.map(s=>{const done=psRows.filter(r=>stoOf(r)===s).length;const target=Math.ceil(TARGET[s]*elapsed*RATIO_TARGET/100);return [s,fmt(done),fmt(target),`${pct(done,target).toFixed(1)}%`,fmt(Math.max(0,Math.ceil((Math.ceil(TARGET[s]*daysInMonth*RATIO_TARGET/100)-done)/Math.max(1,remaining))))];});
    root.innerHTML=`
      <div class="report-heading"><div><h2>Analisa Performansi</h2><p>Fokus: rasio PS/RE, pencapaian PS, dan pengendalian kendala MTD.</p></div><div class="report-actions"><button class="btn btn-outline-primary btn-sm" onclick="window.print()"><i class="bi bi-printer"></i> Cetak</button><button class="btn btn-outline-secondary btn-sm" onclick="window.renderV52Analytics()">Refresh Analisa</button></div></div>
      <div class="analytics-filter-note">Periode ${month+1}/${year} · ${fmt(all.length)} baris sumber · ${fmt(monthRows.length)} WO unik bulan berjalan. Jika angka sumber 0, cek kolom tanggal dan data API.</div>
      <div class="report-kpis analytics-kpis">
        <div class="report-kpi"><small>RE MTD unik</small><strong>${fmt(reCount)}</strong><em>RE HI + RE KEMARIN, HI prioritas</em></div>
        <div class="report-kpi"><small>PS selesai MTD</small><strong>${fmt(psCount)}</strong><em>WO unik dengan status PS/Progres</em></div>
        <div class="report-kpi"><small>Rasio PS / RE</small><strong class="${ratio>=90?'analytics-good':'analytics-bad'}">${ratio.toFixed(1)}%</strong><em>Target minimal 90%</em></div>
        <div class="report-kpi"><small>Tambahan PS dibutuhkan</small><strong>${fmt(needPS)}</strong><em>Estimasi RE akhir bulan × 90%</em></div>
        <div class="report-kpi"><small>Rencana PS / hari</small><strong>${fmt(needPerDay)}</strong><em>Sisa ${remaining} hari kalender</em></div>
        <div class="report-kpi"><small>Forecast PS/RE</small><strong class="${forecastRatio>=90?'analytics-good':'analytics-bad'}">${forecastRatio.toFixed(1)}%</strong><em>Proyeksi berdasarkan rata-rata harian MTD</em></div>
      </div>
      <div class="report-grid">
        <section class="report-panel"><h3>PS MTD vs Target 90%</h3>${table(['Indikator','Jumlah'],[['PS aktual MTD',fmt(psCount)],['Target PS sampai hari ini (90%)',fmt(psTargetToday)],['Kekurangan terhadap target MTD',fmt(psGapToday)],['Target PS akhir bulan (90%)',fmt(psTargetMonth)],['Kebutuhan PS/hari sisa bulan',fmt(psPerDayRemaining)]])}</section>
        <section class="report-panel"><h3>Rekap Kendala MTD</h3>${table(['Kategori kendala','WO unik','Persentase'],catCounts)}<p class="report-footnote">Persentase dihitung dari seluruh WO unik MTD, termasuk status belum update.</p></section>
      </div>
      <section class="report-panel analytics-wide"><h3>Monitoring Rasio PS / RE Harian</h3><p class="report-footnote">Kolom kumulatif memperlihatkan posisi terhadap target 90%. Tanggal setelah hari ini berisi rencana kebutuhan PS harian agar target akhir bulan tercapai.</p>${table(['Tgl','PS harian','RE harian','Rasio harian','Rasio kumulatif / rencana','Keterangan'],dailyRows,'analytics-daily-table')}</section>
      <div class="report-grid">
        <section class="report-panel"><h3>Rasio PS / RE per STO</h3>${table(['STO','PS selesai','Total RE','PS / RE','Target PS/hari'],stoRows)}</section>
        <section class="report-panel"><h3>Pencapaian PS per STO</h3>${table(['STO','PS aktual MTD','Target MTD 90%','Pencapaian','Rencana PS/hari'],dailyTargetRows)}</section>
      </div>
      <section class="report-panel analytics-wide"><h3>Analisa Kendala per Teknisi</h3>${table(['Teknisi','STO','Total WO kendala','Pelanggan','Teknik','Lainnya / belum update'],techRows)}</section>
      <p class="report-footnote">Target harian dasar: CMI 15, NJG 8, BTJ 10, CLL 8, GNH 2 (total 43). Rencana 90% memakai proyeksi RE berdasarkan rata-rata RE harian MTD. Forecast kalender ini belum mengurangi hari libur atau jadwal kerja efektif.</p>`;
  }
  const previous=window.dashboardSummary;
  window.dashboardSummary=function(){if(typeof previous==='function')previous();render();};
  document.addEventListener('DOMContentLoaded',render);
  window.renderV52Analytics=render;
})();
