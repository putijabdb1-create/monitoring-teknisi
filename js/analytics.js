/* PT PUTRA TIMUR JAYA - MONITORING TEKNISI V5.2
   Add-on analisa performansi. Membaca monitoringData yang sudah dimuat api.js.
   Tidak melakukan fetch tambahan dan tidak mengubah engine V5 yang sudah ada.
*/
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const norm = v => String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const TARGET = { CMI:15, NJG:8, BTJ:10, CLL:8, GNH:2 };
  const STO = Object.keys(TARGET);
  const PS_STATUS = new Set(['ACTCOMP','CONFIG','COMPLETED (PS)','SUDAH TARIK','TARIK DC']);
  const CUSTOMER = new Set(['IZIN BREKET','RESCHEDULE BESOK','RESCHEDULE BESOK 2 HARI','BATAL','DOUBLE INPUT','PENDING','CP RNA','GANTI PAKET','INDIKASI CABUT PASANG','SALAH TAGGING']);
  const TECHNICAL = new Set(['ODP FULL','ODP JAUH','ODP BELUM GOLIVE','KENDALA JALUR','TIDAK ADA ODP']);
  const asDate = v => {
    if (!v) return null;
    const s = String(v).slice(0,10);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return new Date(+m[1], +m[2]-1, +m[3]);
    const d = new Date(v); return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(),d.getMonth(),d.getDate());
  };
  const dayDiff = (a,b) => Math.max(0, Math.floor((b-a)/86400000));
  function stoOf(r) {
    const z = norm(r.workzone);
    return STO.find(x => new RegExp('(^|[^A-Z0-9])'+x+'([^A-Z0-9]|$)').test(z)) || 'LAINNYA';
  }
  function category(r) {
    const s = norm(r.status);
    if (!s) return 'Belum Update';
    if (PS_STATUS.has(s)) return 'PS / Progres';
    if (CUSTOMER.has(s)) return 'Kendala Pelanggan';
    if (TECHNICAL.has(s)) return 'Kendala Teknik';
    return 'Kendala Lainnya';
  }
  function uniqueRows(rows) {
    const map = new Map();
    rows.forEach(r => {
      const id = norm(r.wo || r.sc);
      if (!id) return;
      const old = map.get(id);
      if (!old) { map.set(id,r); return; }
      const a = norm(old.reStatus), b = norm(r.reStatus);
      if (b === 'RE HI' && a !== 'RE HI') map.set(id,r);
      else if (b === a && category(r)==='PS / Progres' && category(old)!=='PS / Progres') map.set(id,r);
    });
    return [...map.values()];
  }
  function fmt(n) { return Math.round(n).toLocaleString('id-ID'); }
  function pct(n,d) { return d ? n/d*100 : 0; }
  function table(headers, rows) {
    return `<div class="report-table-wrap"><table class="report-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">Tidak ada data.</td></tr>`}</tbody></table></div>`;
  }
  function render() {
    const root = $('analyticsReport');
    if (!root) return;
    const all = Array.isArray(window.monitoringData) ? window.monitoringData : [];
    const today = new Date(); today.setHours(0,0,0,0);
    const month = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
    const monthRows = uniqueRows(all.filter(r => { const d=asDate(r.tanggal); return d && `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`===month; }));
    const reRows = monthRows.filter(r => ['RE HI','RE KEMARIN'].includes(norm(r.reStatus)));
    const reCount = reRows.length;
    const psCount = reRows.filter(r => category(r)==='PS / Progres').length;
    const ratio = pct(psCount,reCount);
    const daysInMonth = new Date(today.getFullYear(),today.getMonth()+1,0).getDate();
    const elapsed = today.getDate();
    const remaining = Math.max(0,daysInMonth-elapsed);
    const monthTarget = 43*daysInMonth;
    const target90 = Math.ceil(reCount*0.9);
    const needed = Math.max(0,target90-psCount);
    const dailyNeed = remaining ? Math.ceil(needed/remaining) : needed;
    const forecast = psCount + (elapsed ? psCount/elapsed*remaining : 0);
    const forecastPct = pct(forecast,monthTarget*0.9);
    const bySto = STO.map(sto => {
      const subset = monthRows.filter(r=>stoOf(r)===sto);
      const re = subset.filter(r=>['RE HI','RE KEMARIN'].includes(norm(r.reStatus))).length;
      const ps = subset.filter(r=>['RE HI','RE KEMARIN'].includes(norm(r.reStatus)) && category(r)==='PS / Progres').length;
      return [sto,fmt(ps),fmt(re),`${pct(ps,re).toFixed(1)}%`,fmt(TARGET[sto])];
    });
    const catNames = ['PS / Progres','Kendala Pelanggan','Kendala Teknik','Kendala Lainnya','Belum Update'];
    const catRows = catNames.map(name=>[name,fmt(monthRows.filter(r=>category(r)===name).length)]);
    const open = monthRows.filter(r=>category(r)!=='PS / Progres');
    const aging = {'1 hari':0,'2–3 hari':0,'4–7 hari':0,'>7 hari':0};
    const agingDetail = {};
    open.forEach(r=>{
      const d=asDate(r.tanggal); if(!d) return;
      const age=dayDiff(d,today)+1;
      const bucket=age<=1?'1 hari':age<=3?'2–3 hari':age<=7?'4–7 hari':'>7 hari';
      aging[bucket]++;
      const sto=stoOf(r); agingDetail[sto] ||= {'1 hari':0,'2–3 hari':0,'4–7 hari':0,'>7 hari':0}; agingDetail[sto][bucket]++;
    });
    const agingRows=Object.entries(aging).map(([k,v])=>[k,fmt(v)]);
    const stoAging=STO.map(s=>[s,...['1 hari','2–3 hari','4–7 hari','>7 hari'].map(k=>fmt((agingDetail[s]||{})[k]||0))]);
    const techMap={};
    monthRows.forEach(r=>{ const t=String(r.teknisi||'Belum ditentukan').trim()||'Belum ditentukan'; techMap[t] ||= {sto:stoOf(r),total:0,ps:0,open:0}; techMap[t].total++; if(category(r)==='PS / Progres') techMap[t].ps++; else techMap[t].open++; });
    const techRows=Object.entries(techMap).sort((a,b)=>b[1].open-a[1].open).slice(0,50).map(([t,v])=>[esc(t),v.sto,fmt(v.total),fmt(v.ps),fmt(v.open)]);
    root.innerHTML = `
      <div class="report-heading"><div><h2>Analisa Performansi V5.2</h2><p>Analisa MTD berdasarkan tanggal order bulan berjalan. Data memakai cache Monitoring Live.</p></div><div class="report-actions"><button class="btn btn-outline-primary btn-sm" onclick="window.print()"><i class="bi bi-printer"></i> Cetak</button></div></div>
      <div class="analytics-filter-note">Periode: <b>${esc(month)}</b> · Data unik berdasarkan WO · RE HI diprioritaskan jika WO tercatat sebagai RE HI dan RE KEMARIN.</div>
      <div class="report-kpis analytics-kpis">
        <div class="report-kpi"><small>Total RE unik</small><strong>${fmt(reCount)}</strong><em>RE HI + RE KEMARIN</em></div>
        <div class="report-kpi"><small>PS selesai unik</small><strong>${fmt(psCount)}</strong><em>Status utama AF sesuai mapping V5.2</em></div>
        <div class="report-kpi"><small>Rasio PS / RE</small><strong class="${ratio>=90?'analytics-good':'analytics-bad'}">${ratio.toFixed(1)}%</strong><em>Target minimal 90%</em></div>
        <div class="report-kpi"><small>Kebutuhan PS tambahan</small><strong>${fmt(needed)}</strong><em>Agar mencapai 90% dari RE MTD</em></div>
        <div class="report-kpi"><small>Kebutuhan PS / hari</small><strong>${fmt(dailyNeed)}</strong><em>Sisa ${remaining} hari kalender</em></div>
        <div class="report-kpi"><small>Forecast akhir bulan</small><strong class="${forecastPct>=100?'analytics-good':'analytics-bad'}">${forecastPct.toFixed(1)}%</strong><em>Forecast PS dibanding target PS 90% bulanan</em></div>
      </div>
      <div class="report-grid">
        <section class="report-panel"><h3>Komposisi Status MTD</h3>${table(['Kategori status','Jumlah WO'],catRows)}</section>
        <section class="report-panel"><h3>Aging WO belum PS</h3>${table(['Umur WO','Jumlah WO'],agingRows)}<p class="report-footnote">Umur dihitung dari TANGGAL ORDER sampai hari ini. Status PS / Progres dikeluarkan dari aging.</p></section>
        <section class="report-panel"><h3>Rasio PS / RE per STO</h3>${table(['STO','PS selesai','Total RE','PS / RE','Target PS harian'],bySto)}</section>
        <section class="report-panel"><h3>Aging per STO</h3>${table(['STO','1 hari','2–3 hari','4–7 hari','>7 hari'],stoAging)}</section>
      </div>
      <section class="report-panel analytics-tech-panel"><h3>Analisa per Teknisi (50 teratas berdasarkan WO belum PS)</h3>${table(['Teknisi','STO','Total WO','PS / Progres','Belum PS'],techRows)}</section>
      <p class="report-footnote">Catatan: target PS harian STO menggunakan CMI 15, NJG 8, BTJ 10, CLL 8, GNH 2 (total 43). Forecast menggunakan rata-rata PS harian kalender yang sudah berjalan. Perhitungan ini adalah proyeksi sederhana, bukan jadwal kerja efektif.</p>`;
  }
  const previous = window.dashboardSummary;
  window.dashboardSummary = function () { if (typeof previous==='function') previous(); render(); };
  document.addEventListener('DOMContentLoaded', render);
  window.renderV52Analytics = render;
})();
