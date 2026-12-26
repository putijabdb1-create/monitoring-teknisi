/* PT PUTRA TIMUR JAYA - MONITORING TEKNISI V5.2
   Analisa Performansi: scope NS dan ALL sesuai ketentuan operasional.
   Tidak melakukan fetch tambahan; membaca data dari api.js.
*/
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const norm = v => String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const TARGET = { CMI:15, NJG:8, BTJ:10, CLL:8, GNH:2 };
  const STO = Object.keys(TARGET), RATIO_TARGET = 90;
  let selectedStart='', selectedEnd='';
  const getData = () => {
    try { if (typeof monitoringData !== 'undefined' && Array.isArray(monitoringData)) return monitoringData; } catch (_) {}
    return Array.isArray(window.monitoringData) ? window.monitoringData : [];
  };
  const asDate = v => {
    if (v instanceof Date && !Number.isNaN(v.getTime())) return new Date(v.getFullYear(),v.getMonth(),v.getDate());
    if (v == null || v === '') return null;
    if (typeof v === 'number' && v > 20000) { const d = new Date(Math.round((v-25569)*86400*1000)); return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()); }
    const s=String(v).trim(); let m=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if(m) return new Date(+m[1],+m[2]-1,+m[3]);
    m=/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(s);
    if(m) { let y=+m[3]; if(y<100)y+=2000; return new Date(y,+m[2]-1,+m[1]); }
    const d=new Date(s); return Number.isNaN(d.getTime())?null:new Date(d.getFullYear(),d.getMonth(),d.getDate());
  };
  const dateOf = r => asDate(r.tanggal ?? r.tglOrder ?? r.tanggalOrder ?? r.TANGGAL ?? r['TANGGAL ORDER'] ?? r.date);
  // Waktu pembaruan baris: prioritaskan Date Created, fallback ke tanggal order.
  const createdTimeOf = r => {
    const v = r.created ?? r.dateCreated ?? r.date_created ?? r['Date Created'];
    if (v instanceof Date && !Number.isNaN(v.getTime())) return v.getTime();
    if (typeof v === 'number' && v > 0) {
      // Google Sheets serial date atau Unix timestamp.
      return v > 1e11 ? v : (v > 20000 ? (v - 25569) * 86400000 : v);
    }
    if (v != null && String(v).trim() !== '') {
      const t = new Date(v).getTime();
      if (Number.isFinite(t)) return t;
    }
    const d = dateOf(r);
    return d ? d.getTime() : -Infinity;
  };

  // Satu WO hanya ditampilkan sekali; gunakan seluruh data dari baris Date Created terbaru.
  const latestByWO = rows => {
    const picked = new Map();
    rows.forEach((r, index) => {
      const wo = String(r.wo ?? r.workOrderNumber ?? '').trim();
      const key = wo ? wo.toUpperCase() : `__ROW_${index}`;
      const current = picked.get(key);
      const stamp = createdTimeOf(r);
      if (!current || stamp >= current.stamp) {
        picked.set(key, { row: r, stamp });
      }
    });
    return [...picked.values()].map(x => x.row);
  };
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const isNS = r => norm(r.layanan ?? r.service ?? r.productName) === 'NS';
  const reOf = r => norm(r.reStatus ?? r.re ?? r.statusRE ?? r.RE_STATUS);
  const progressOf = r => norm(r.statusProgres ?? r.status_progres ?? r.AV);
  const stoOf = r => {
    const z=norm(r.workzone ?? r.sto ?? r.witel ?? r.area);
    return STO.find(x=>new RegExp('(^|[^A-Z0-9])'+x+'([^A-Z0-9]|$)').test(z)) || 'LAINNYA';
  };
  const isPS = r => progressOf(r) === 'PS';
  const isRE = r => reOf(r) === 'RE HI'; // mengikuti rumus Performansi Harian V5: denominator RE HI
  const isKendala = r => progressOf(r) === 'KENDALA';
  // Kolom AF (row.status) adalah sumber jenis kendala.
  const statusAF = r => norm(r.status ?? r.status_bima ?? r.AF);
  const CUSTOMER_CAUSES = ['IZIN BREKET','RESCHEDULE BESOK','RESCHEDULE BESOK 2 HARI','BATAL','DOUBLE INPUT','PENDING','CP RNA','GANTI PAKET','INDIKASI CABUT PASANG','SALAH TAGGING'];
  const TECH_CAUSES = ['ODP FULL','ODP JAUH','ODP BELUM GOLIVE','KENDALA JALUR','TIDAK ADA ODP'];
  const PS_STATUSES = ['ACTCOMP','CONFIG','COMPLETED (PS)','SUDAH TARIK','TARIK DC','PS','COMPLETED'];
  const causeCategory = s => CUSTOMER_CAUSES.includes(s)?'PELANGGAN':TECH_CAUSES.includes(s)?'TEKNIK':(!s||PS_STATUSES.includes(s))?'': 'LAINNYA';
  const fmt=n=>Math.round(n||0).toLocaleString('id-ID');
  const pct=(n,d)=>d?n/d*100:0;
  const table=(headers,rows,cls='')=>`<div class="report-table-wrap"><table class="report-table ${cls}"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">Belum ada data pada periode ini.</td></tr>`}</tbody></table></div>`;
  function render(){
    const root=$('analyticsReport'); if(!root)return;
    const all=getData();
    const now=new Date(); now.setHours(0,0,0,0);
    const year=now.getFullYear(), month=now.getMonth(), elapsed=now.getDate(), daysInMonth=new Date(year,month+1,0).getDate(), remaining=daysInMonth-elapsed;
    const inMonth=r=>{const d=dateOf(r);return d&&d.getFullYear()===year&&d.getMonth()===month;};
    const monthAll=all.filter(inMonth);
    const availableMonths=[...new Set(all.map(r=>dateOf(r)).filter(Boolean).map(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`))].sort();
    if(!selectedStart) selectedStart=availableMonths[0]||`${year}-${String(month+1).padStart(2,'0')}`;
    if(!selectedEnd) selectedEnd=availableMonths[availableMonths.length-1]||selectedStart;
    const analysisRows=all.filter(r=>{const d=dateOf(r);if(!d)return false;const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;return k>=selectedStart&&k<=selectedEnd;});
    const analysisNS=analysisRows.filter(isNS), analysisPS=analysisRows.filter(isPS);
    const ns=monthAll.filter(isNS);
    const allPS=monthAll.filter(isPS);
    const nsRE=ns.filter(isRE), nsPS=ns.filter(isPS);
    const reCount=nsRE.length, psCount=nsPS.length, ratio=pct(psCount,reCount);
    const avgRE=elapsed?reCount/elapsed:0;
    const forecastRE=reCount+avgRE*remaining;
    const targetPS=Math.ceil(forecastRE*RATIO_TARGET/100);
    const needPS=Math.max(0,targetPS-psCount);
    const needPerDay=remaining?Math.ceil(needPS/remaining):needPS;
    const forecastPS=psCount+needPerDay*remaining;
    const forecastRatio=pct(forecastPS,forecastRE);
    const nsByDay={};
    ns.forEach(r=>{const d=dateOf(r);if(!d)return;const k=dayKey(d);(nsByDay[k] ||= []).push(r);});
    const heatRows=[];
    const stoList=[...STO,'TOTAL'];
    const stoMonthRows=sto=>sto==='TOTAL'?ns:ns.filter(r=>stoOf(r)===sto);
    const stoDailyMetrics=sto=>{
      const rows=stoMonthRows(sto), result=[];
      for(let day=1;day<=elapsed;day++){
        const d=new Date(year,month,day), dayRows=rows.filter(r=>{const x=dateOf(r);return x&&dayKey(x)===dayKey(d);});
        result.push({ps:dayRows.filter(isPS).length,re:dayRows.filter(isRE).length});
      }
      return result;
    };
    stoList.forEach(sto=>{
      const metrics=stoDailyMetrics(sto);
      const sumRE=metrics.reduce((a,x)=>a+x.re,0), sumPS=metrics.reduce((a,x)=>a+x.ps,0);
      const avgREPerDay=elapsed?sumRE/elapsed:0;
      const estRemainingRE=avgREPerDay*remaining;
      const forecastRE=sumRE+estRemainingRE;
      const targetFinalPS=Math.ceil(forecastRE*RATIO_TARGET/100);
      const requiredFuturePS=Math.max(0,targetFinalPS-sumPS);
      const requiredPSPerDay=remaining?Math.ceil(requiredFuturePS/remaining):0;
      const requiredDailyRatio=avgREPerDay>0?requiredPSPerDay/avgREPerDay*100:0;
      let cumPS=0,cumRE=0;
      const cells=metrics.map(m=>{
        cumPS+=m.ps;cumRE+=m.re;
        const p=pct(m.ps,m.re);
        const color=p>=90?'good':p>=80?'warn':'bad';
        return `<td><div class="ratio-cell ${color}" title="Aktual PS ${fmt(m.ps)} / RE ${fmt(m.re)}"><strong>${p.toFixed(1)}%</strong><small>${fmt(m.ps)}/${fmt(m.re)}</small></div></td>`;
      });
      for(let day=elapsed+1;day<=daysInMonth;day++){
        const futureRE=avgREPerDay;
        const futurePS=requiredPSPerDay;
        const color=requiredDailyRatio>=90?'good':requiredDailyRatio>=80?'warn':'bad';
        cells.push(`<td><div class="ratio-cell future ${color}" title="Target harian agar target akhir bulan 90% tercapai"><strong>${requiredDailyRatio.toFixed(1)}%</strong><small>${fmt(futurePS)}/${fmt(futureRE)}</small><em class="ratio-target-tag">TARGET</em></div></td>`);
      }
      const mtdRatio=pct(sumPS,sumRE);
      heatRows.push(`<tr><th class="ratio-sto">${sto==='TOTAL'?'TOTAL SA CIMAHI':esc(sto)}</th>${cells.join('')}<td><div class="ratio-cell mtd ${mtdRatio>=90?'good':mtdRatio>=80?'warn':'bad'}"><strong>${mtdRatio.toFixed(1)}%</strong><small>${fmt(sumPS)}/${fmt(sumRE)}</small></div><small class="ratio-plan">Target sisa: ${fmt(requiredPSPerDay)} PS/hari · ${requiredDailyRatio.toFixed(1)}%/hari</small></td></tr>`);
    });
    const dayHeaders=Array.from({length:daysInMonth},(_,i)=>`<th>${String(i+1).padStart(2,'0')} ${new Date(year,month,i+1).toLocaleString('id-ID',{month:'short'})}</th>`).join('');
    // PS MTD vs target 90% khusus NS, memakai denominator RE HI seperti Performansi Harian.
    const targetToday=Math.ceil(reCount*RATIO_TARGET/100);
    const gapToday=Math.max(0,targetToday-psCount);
    // Pencapaian PS per STO: seluruh layanan, target harian STO × kalender berjalan.
    const stoRows=STO.map(sto=>{
      const done=analysisPS.filter(r=>stoOf(r)===sto).length;
      const selectedMonthCount=availableMonths.filter(k=>k>=selectedStart&&k<=selectedEnd).length||1;
      const target=TARGET[sto]*daysInMonth*selectedMonthCount;
      const fullMonth=target;
      const need=Math.max(0,fullMonth-done);
      return [sto,fmt(done),fmt(target),`${pct(done,target).toFixed(1)}%`,fmt(TARGET[sto]),fmt(remaining?Math.ceil(need/remaining):need)];
    });
    // Deduplikasi hanya untuk Analisa Kendala; laporan performansi lain tetap memakai data asli.
    const causeRows=latestByWO(analysisRows)
      .map(r=>({...r,_cause:statusAF(r),_category:causeCategory(statusAF(r))}))
      .filter(r=>r._category);
    const causeGroups=[
      {key:'PELANGGAN',title:'Kendala Pelanggan',icon:'bi-person-exclamation',causes:CUSTOMER_CAUSES,color:'customer'},
      {key:'TEKNIK',title:'Kendala Teknik',icon:'bi-tools',causes:TECH_CAUSES,color:'technical'},
      {key:'LAINNYA',title:'Kendala Lainnya',icon:'bi-clock-history',causes:[...new Set(causeRows.filter(r=>r._category==='LAINNYA').map(r=>r._cause))].sort(),color:'other'}
    ];
    const causeStats=causeGroups.map(group=>{
      const records=causeRows.filter(r=>r._category===group.key);
      const counts=group.causes.map(cause=>({cause,count:records.filter(r=>r._cause===cause).length}))
        .filter(x=>x.count>0).sort((a,b)=>b.count-a.count);
      return {...group,total:records.length,counts,records};
    });
    const causeTotal=causeRows.length;
    const causeCards=causeStats.map(g=>`
      <div class="cause-card ${g.color}">
        <div class="cause-card-head"><span class="cause-icon"><i class="bi ${g.icon}"></i></span><div class="cause-card-name"><strong>${g.title}</strong><small>${g.counts.length} jenis kendala</small></div><div class="cause-card-total"><strong>${fmt(g.total)}</strong><small>${pct(g.total,causeTotal).toFixed(1)}%</small></div></div>
        <div class="cause-list">${g.counts.length?g.counts.map(x=>`<div class="cause-item"><span>${esc(x.cause)}</span><button type="button" class="cause-count" data-cause="${esc(x.cause)}" data-category="${g.key}">${fmt(x.count)}</button><small>${pct(x.count,g.total).toFixed(1)}%</small></div>`).join(''):'<div class="cause-empty">Tidak ada data pada kategori ini.</div>'}</div>
      </div>`).join('');
    const monthOptions=availableMonths.map(k=>{const [y,m]=k.split('-').map(Number);return `<option value="${k}">${new Date(y,m-1,1).toLocaleString('id-ID',{month:'long',year:'numeric'})}</option>`;}).join('');
    root.innerHTML=`
      <div class="report-heading"><div><h2>Analisa Performansi</h2><p>Rasio PS/RE dan PS MTD khusus NS; pencapaian PS dan kendala mencakup seluruh layanan.</p></div><div class="report-actions"><button class="btn btn-outline-primary btn-sm" onclick="window.copyV52AnalyticsImage()"><i class="bi bi-clipboard-image"></i> Copy Image</button><button class="btn btn-outline-success btn-sm" onclick="window.downloadV52Analytics()"><i class="bi bi-download"></i> Download CSV</button><button class="btn btn-outline-secondary btn-sm" onclick="window.print()">Cetak</button></div></div>
      <div class="analytics-rangebar"><label>Dari bulan <select id="analyticsMonthStart">${monthOptions}</select></label><label>Sampai bulan <select id="analyticsMonthEnd">${monthOptions}</select></label><button class="btn btn-primary btn-sm" id="analyticsApplyRange">Tampilkan</button><span>Data tabel: ${selectedStart} s.d. ${selectedEnd}</span></div>
      <div class="analytics-filter-note">Periode ${String(month+1).padStart(2,'0')}/${year} · Sumber ${fmt(all.length)} baris · NS bulan ini ${fmt(ns.length)} baris · Seluruh layanan bulan ini ${fmt(monthAll.length)} baris.</div>
      <div class="report-kpis analytics-kpis">
        <div class="report-kpi"><small>RE HI MTD — NS</small><strong>${fmt(reCount)}</strong><em>Denominator sesuai Performansi Harian V5</em></div>
        <div class="report-kpi"><small>PS MTD — NS</small><strong>${fmt(psCount)}</strong><em>Status progres AV = PS</em></div>
        <div class="report-kpi"><small>RASIO PS / RE — NS</small><strong class="${ratio>=90?'analytics-good':'analytics-bad'}">${ratio.toFixed(1)}%</strong><em>Target MTD 90%</em></div>
        <div class="report-kpi"><small>KEKURANGAN PS — NS</small><strong>${fmt(gapToday)}</strong><em>Untuk 90% dari RE HI aktual MTD</em></div>
        <div class="report-kpi"><small>RE HI FORECAST — NS</small><strong>${fmt(forecastRE)}</strong><em>Estimasi sampai akhir bulan</em></div>
        <div class="report-kpi"><small>KEBUTUHAN PS / HARI — NS</small><strong>${fmt(needPerDay)}</strong><em>Sisa ${remaining} hari kalender · forecast ${forecastRatio.toFixed(1)}%</em></div>
      </div>
      <section class="report-panel analytics-wide"><h3>PS MTD vs Target 90% — Khusus Layanan NS</h3>${table(['Indikator','Jumlah'],[['PS aktual MTD',fmt(psCount)],['RE HI aktual MTD',fmt(reCount)],['Target PS MTD (90% × RE HI aktual)',fmt(targetToday)],['Kekurangan PS untuk 90% MTD',fmt(gapToday)],['Estimasi RE HI akhir bulan',fmt(forecastRE)],['Target PS akhir bulan (90%)',fmt(targetPS)],['Kebutuhan PS tambahan',fmt(needPS)],['Rencana PS per hari sisa bulan',fmt(needPerDay)]])}</section>
      <section class="report-panel analytics-wide"><h3>Monitoring Rasio PS / RE Harian — Khusus Layanan NS</h3><p class="report-footnote">Mengikuti rumus Performansi Harian V5: PS = STATUS progres AV bernilai PS; RE = RE HI kolom A. Rasio = PS ÷ RE HI × 100%. Tanggal mendatang menampilkan target PS harian dan target rasio MTD untuk mengejar 90% di akhir bulan.</p><div class="ratio-heat-wrap"><table class="ratio-heat-table"><thead><tr><th>STO</th>${dayHeaders}<th>MTD</th></tr></thead><tbody>${heatRows.join('')}</tbody></table></div></section>
      <section class="report-panel analytics-wide"><h3>Rasio PS / RE per STO — Khusus Layanan NS</h3>${table(['STO','PS selesai NS','RE HI NS','PS / RE','Target'],STO.map(sto=>{const p=analysisNS.filter(r=>stoOf(r)===sto&&isPS(r)).length, re=analysisNS.filter(r=>stoOf(r)===sto&&isRE(r)).length;return [sto,fmt(p),fmt(re),`${pct(p,re).toFixed(1)}%`,'90%'];}))}</section>
      <section class="report-panel analytics-wide"><h3>Pencapaian PS per STO — Seluruh Layanan</h3>${table(['STO','PS aktual MTD (ALL)','Target MTD','Pencapaian','Target PS/hari','Kebutuhan PS/hari sisa'],stoRows)}<p class="report-footnote">PS dihitung dari STATUS progres AV = PS untuk semua layanan. Target STO harian: CMI 15, NJG 8, BTJ 10, CLL 8, GNH 2.</p></section>
      <section class="report-panel analytics-wide"><div class="cause-section-heading"><div><h3>Analisa Kendala — Seluruh Layanan</h3><p>Jenis kendala dibaca dari kolom AF. Klik angka untuk melihat rincian WO.</p></div><strong class="cause-total-badge">${fmt(causeTotal)} WO</strong></div><div class="cause-grid">${causeCards}</div><div id="causeDetail" class="cause-detail" hidden></div><p class="report-footnote">Klasifikasi: Kendala Pelanggan dan Kendala Teknik mengikuti daftar status yang disepakati. Kendala Lainnya menampung status AF lain yang bukan status PS/selesai dan bukan status kosong.</p></section>
      <p class="report-footnote">Catatan: deduplikasi hanya diterapkan pada Analisa Kendala berdasarkan WO dan Date Created terbaru. Perhitungan performansi lainnya tetap menggunakan seluruh data seperti sebelumnya. Forecast memakai rata-rata RE HI per hari kalender yang sudah berjalan.</p>`;
    const detailBox=$('causeDetail');
    root.querySelectorAll('.cause-count').forEach(btn=>{
      btn.onclick=()=>{
        const cause=btn.dataset.cause;
        const records=causeRows.filter(r=>r._cause===cause);
        const detailRows=records.map(r=>[
          esc(r.wo||'-'),esc(r.sc||'-'),esc(stoOf(r)),esc(r.teknisi||'-'),
          esc(r.layanan||'-'),esc(r.odp||'-'),esc(r.keterangan ?? r.KETERANGAN ?? r.AG ?? '-') ,esc(dateOf(r)?dayKey(dateOf(r)):'-')
        ]);
        detailBox.hidden=false;
        detailBox.innerHTML=`<div class="cause-detail-head"><div><strong>Rincian Kendala: ${esc(cause)}</strong><small>${fmt(records.length)} WO · Rentang ${selectedStart} s.d. ${selectedEnd}</small></div><button type="button" class="btn btn-sm btn-outline-secondary" id="closeCauseDetail">Tutup</button></div>${table(['WO','SC','STO','Teknisi','Layanan','ODP','Keterangan','Tanggal'],detailRows,'cause-detail-table')}`;
        $('closeCauseDetail').onclick=()=>{detailBox.hidden=true;detailBox.innerHTML='';};
        detailBox.scrollIntoView({behavior:'smooth',block:'nearest'});
      };
    });
    const startEl=$('analyticsMonthStart'), endEl=$('analyticsMonthEnd');
    if(startEl)startEl.value=selectedStart;
    if(endEl)endEl.value=selectedEnd;
    const apply=$('analyticsApplyRange');
    if(apply)apply.onclick=()=>{selectedStart=startEl.value;selectedEnd=endEl.value;if(selectedStart>selectedEnd){const t=selectedStart;selectedStart=selectedEnd;selectedEnd=t;}render();};
  }

  async function copyV52Image(){
    const target=$('analyticsReport');
    if(!target||!window.html2canvas){alert('Fitur gambar belum tersedia.');return;}
    const canvas=await html2canvas(target,{scale:2,backgroundColor:'#fff',useCORS:true});
    canvas.toBlob(async blob=>{
      try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);alert('Gambar berhasil disalin.');}
      catch(e){const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='Analisa_Performansi.png';a.click();}
    });
  }
  function downloadV52CSV(){
    const rows=[['Bagian','STO/Teknisi','PS/Kendala','RE/Total','Rasio']];
    const selected=getData().filter(r=>{const d=dateOf(r);if(!d)return false;const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;return k>=selectedStart&&k<=selectedEnd;});
    STO.forEach(sto=>{
      const n=selected.filter(r=>isNS(r)&&stoOf(r)===sto),p=n.filter(isPS).length,re=n.filter(isRE).length;
      rows.push(['Rasio PS/RE NS',sto,p,re,pct(p,re).toFixed(1)+'%']);
      rows.push(['Pencapaian PS ALL',sto,selected.filter(r=>stoOf(r)===sto&&isPS(r)).length,'','']);
    });
    latestByWO(selected)
      .map(r=>({...r,_cause:statusAF(r),_category:causeCategory(statusAF(r))}))
      .filter(r=>r._category)
      .forEach(r=>{rows.push(['Kendala '+r._category+' ALL',r._cause,1,r.wo||'',r.teknisi||'']);});
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='Analisa_Performansi.csv';a.click();URL.revokeObjectURL(url);
  }

  const previous=window.dashboardSummary;
  window.dashboardSummary=function(){if(typeof previous==='function')previous();render();};
  document.addEventListener('DOMContentLoaded',render);
  window.renderV52Analytics=render;
  window.copyV52AnalyticsImage=copyV52Image;
  window.downloadV52Analytics=downloadV52CSV;
})();
