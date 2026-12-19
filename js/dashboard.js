/* PT PUTRA TIMUR JAYA - Monitoring Teknisi V5 Dashboard Layer
   Uses the existing V4 Apps Script response. No backend/schema changes. */
(function(){
  const TARGETS = { CMI:15, NJG:8, BTJ:10, CLL:8, GNH:2 };
  let activeReport = 'performance';
  const $ = id => document.getElementById(id);
  const safe = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rows = () => Array.isArray(filteredData) ? filteredData : [];
  const cat = r => typeof getStatusCategory === 'function' ? getStatusCategory(getBimaStatus(r)) : 'KENDALA';
  const isDone = r => ['ACTCOMP','COMPLETED'].includes(cat(r));
  const isConfig = r => ['CONFIG','TARIK DC'].includes(cat(r));
  const isKendala = r => cat(r)==='KENDALA';
  const groupBy = (arr, keyFn) => arr.reduce((o,r)=>{const k=keyFn(r)||'TIDAK DIKETAHUI';(o[k]||(o[k]=[])).push(r);return o;},{});
  function kpi(label,value){return `<div class="report-kpi"><small>${safe(label)}</small><strong>${value}</strong></div>`;}
  function reportDate(){const d=$('filterTanggal')?.value;return d||'Semua tanggal sesuai filter';}
  function renderPerformance(){
    const d=rows(), done=d.filter(isDone).length, config=d.filter(isConfig).length, ogp=d.filter(r=>cat(r)==='OGP').length, bad=d.filter(isKendala).length, blank=d.filter(r=>!getBimaStatus(r)).length;
    const groups=groupBy(d,r=>{const z=String(r.workzone||'').toUpperCase();return Object.keys(TARGETS).find(s=>new RegExp(`(^|\\W)${s}(\\W|$)`).test(z))||'LAINNYA';});
    let targetRows=Object.entries(TARGETS).map(([sto,target])=>{const n=(groups[sto]||[]).filter(isDone).length;const pct=Math.min(100,Math.round(n/target*100));return `<tr><td><b>${sto}</b></td><td>${n}</td><td>${target}</td><td>${Math.round(n/target*100)}%</td><td><div class="target-track"><span style="width:${pct}%"></span></div></td></tr>`;}).join('');
    const statusRows=[['Completed',done],['Config / Tarik DC',config],['OGP',ogp],['Kendala',bad],['Status kosong',blank]].map(x=>`<tr><td>${x[0]}</td><td><b>${x[1]}</b></td></tr>`).join('');
    $('performanceReport').innerHTML=`<div class="report-heading"><div><b>Periode:</b> ${safe(reportDate())} <span class="report-muted">• mengikuti filter tanggal, teknisi, dan work zone di atas</span></div></div><div class="report-kpis">${kpi('Total WO',d.length)}${kpi('Completed',done)}${kpi('Config',config)}${kpi('OGP',ogp)}${kpi('Kendala',bad)}</div><div class="report-grid"><div class="report-panel"><h3>Target PS per STO</h3><div class="report-table-wrap"><table class="report-table"><thead><tr><th>STO</th><th>PS selesai*</th><th>Target harian</th><th>Achievement</th><th>Progress</th></tr></thead><tbody>${targetRows}</tbody></table></div><p class="report-muted">*Angka PS selesai dihitung dari status ACTCOMP + COMPLETED pada WO yang work zone-nya cocok dengan kode STO. Validasi nama work zone tetap diperlukan.</p></div><div class="report-panel"><h3>Komposisi Status</h3><table class="report-table"><thead><tr><th>Kategori</th><th>Jumlah</th></tr></thead><tbody>${statusRows}</tbody></table><p class="report-muted">Status dibaca dari kolom STATUS AF melalui backend V4.</p></div></div>`;
  }
  function renderProductivity(){
    const d=rows(), groups=groupBy(d,r=>String(r.teknisi||'TANPA NAMA').trim());
    const data=Object.entries(groups).map(([name,a])=>({name,total:a.length,done:a.filter(isDone).length,config:a.filter(isConfig).length,ogp:a.filter(r=>cat(r)==='OGP').length,bad:a.filter(isKendala).length,blank:a.filter(r=>!getBimaStatus(r)).length})).sort((a,b)=>b.done-a.done||b.total-a.total);
    const body=data.map(x=>`<tr><td><b>${safe(x.name)}</b></td><td>${x.total}</td><td>${x.done}</td><td>${x.config}</td><td>${x.ogp}</td><td>${x.bad}</td><td>${x.total?Math.round(x.done/x.total*100):0}%</td></tr>`).join('');
    $('productivityReport').innerHTML=`<div class="report-heading"><div><b>Periode:</b> ${safe(reportDate())} <span class="report-muted">• ${data.length} teknisi terdata</span></div></div><div class="report-kpis">${kpi('Teknisi',data.length)}${kpi('Total WO',d.length)}${kpi('Total Completed',d.filter(isDone).length)}${kpi('Total Config',d.filter(isConfig).length)}${kpi('Total Kendala',d.filter(isKendala).length)}</div><div class="report-panel"><h3>Rekap Produktivitas per Teknisi</h3><div class="report-table-wrap"><table class="report-table"><thead><tr><th>Teknisi</th><th>Total WO</th><th>Completed</th><th>Config</th><th>OGP</th><th>Kendala</th><th>% Completed</th></tr></thead><tbody>${body||'<tr><td colspan="7">Belum ada data.</td></tr>'}</tbody></table></div><p class="report-muted">Laporan ini memakai field yang tersedia pada respons Apps Script V4. Kolom jam order (11/14/16/18/20), estimasi PS, dan kendala terstruktur belum dikirim backend, sehingga tidak dibuatkan angka perkiraan.</p></div>`;
  }
  function render(){renderPerformance();renderProductivity();}
  window.exportV5Report=function(type){const d=rows();let lines=[];if(type==='productivity'){lines=[['Teknisi','Total WO','Completed','Config','OGP','Kendala','% Completed']];const g=groupBy(d,r=>r.teknisi||'TANPA NAMA');Object.entries(g).forEach(([n,a])=>{const done=a.filter(isDone).length;lines.push([n,a.length,done,a.filter(isConfig).length,a.filter(r=>cat(r)==='OGP').length,a.filter(isKendala).length,(a.length?Math.round(done/a.length*100):0)+'%']);});}else{lines=[['WO','SC','Tanggal','Work Zone','Teknisi','Status']];d.forEach(r=>lines.push([r.wo,r.sc,r.tanggal,r.workzone,r.teknisi,getBimaStatus(r)]));}const csv=lines.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`monitoring-v5-${type}-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);};
  window.printV5Report=function(){window.print();};
  document.addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('.v5-tab').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.v5-tab').forEach(x=>x.classList.toggle('active',x===btn));document.querySelectorAll('.v5-view').forEach(x=>x.classList.toggle('active',x.id===btn.dataset.view));if(btn.dataset.view!=='monitoringView')render();else if(window.map) setTimeout(()=>window.map.invalidateSize(),100);}));const date=$('filterTanggal');if(date)date.addEventListener('change',render);});
  const oldSummary=window.dashboardSummary;
  window.dashboardSummary=function(){if(typeof oldSummary==='function')oldSummary();render();};
})();
