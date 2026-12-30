/*
 * PT PUTRA TIMUR JAYA - MONITORING TEKNISI V5
 * Reporting layer: performansi STO + produktivitas per teknisi dan jam update.
 * Monitoring status utama tetap dari STATUS AF (row.status).
 * Progres per jam dibaca dari JAM AU (row.jam) dan STATUS AV (row.statusProgres).
 */
(function () {
  'use strict';

  const TARGETS = { CMI: 15, NJG: 8, BTJ: 10, CLL: 8, GNH: 2 };
  const STO_ORDER = ['CMI', 'NJG', 'BTJ', 'CLL', 'GNH', 'LAINNYA'];
  const AREA_ORDER = ['AREA 1 — CMI-NJG', 'AREA 2 — BTJ-CLL-GNH'];
  const AREA_STOS = {
    'AREA 1 — CMI-NJG': ['CMI', 'NJG'],
    'AREA 2 — BTJ-CLL-GNH': ['BTJ', 'CLL', 'GNH']
  };
  // Target AREA mengikuti sheet DASH B pada file laporan operasional: 24 + 19 = 43.
  const AREA_TARGETS = { 'AREA 1 — CMI-NJG': 24, 'AREA 2 — BTJ-CLL-GNH': 19 };
  const HOUR_BUCKETS = [11, 14, 16, 18, 20];
  const $ = id => document.getElementById(id);
  const safe = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const rows = () => Array.isArray(window.filteredData) ? window.filteredData : (typeof filteredData !== 'undefined' && Array.isArray(filteredData) ? filteredData : []);
  const mainStatus = row => typeof getBimaStatus === 'function' ? getBimaStatus(row) : String(row && row.status || '').trim().toUpperCase();
  const mainCategory = row => typeof getStatusCategory === 'function' ? getStatusCategory(mainStatus(row)) : 'KENDALA';
  const isDone = row => ['ACTCOMP', 'COMPLETED'].includes(mainCategory(row));
  const isConfig = row => ['CONFIG', 'TARIK DC'].includes(mainCategory(row));
  const isOgp = row => mainCategory(row) === 'OGP';
  const isBad = row => mainCategory(row) === 'KENDALA';
  const isBlank = row => !mainStatus(row);
  const isLeft = row => isBlank(row) || isOgp(row);
  const groupBy = (arr, keyFn) => arr.reduce((out, row) => {
    const key = keyFn(row) || 'TIDAK DIKETAHUI';
    (out[key] || (out[key] = [])).push(row);
    return out;
  }, {});
  const count = (arr, predicate) => arr.filter(predicate).length;
  const pct = (n, d) => d ? (n / d * 100) : 0;
  const fmtPct = value => `${value.toFixed(1).replace('.', ',')}%`;
  const sum = (arr, key) => arr.reduce((total, item) => total + (Number(item[key]) || 0), 0);
  const reportDate = () => $('filterTanggal') && $('filterTanggal').value || 'Semua tanggal';

  function filterDescription() {
    const date = $('filterTanggal') && $('filterTanggal').value || 'Semua tanggal';
    const techCount = typeof selectedTeknisi !== 'undefined' && selectedTeknisi.length ? `${selectedTeknisi.length} teknisi dipilih` : 'Semua teknisi';
    const zoneCount = typeof selectedZone !== 'undefined' && selectedZone.length ? `${selectedZone.length} work zone dipilih` : 'Semua work zone';
    return `${date} • ${techCount} • ${zoneCount}`;
  }

  function getSto(row) {
    const zone = String(row && row.workzone || '').toUpperCase();
    return Object.keys(TARGETS).find(sto => new RegExp(`(^|[^A-Z0-9])${sto}([^A-Z0-9]|$)`).test(zone)) || 'LAINNYA';
  }

  function reportHeader(title, subtitle) {
    return `<div class="capture-brand"><div class="capture-brand-mark">PTJ</div><div><div class="capture-company">PT PUTRA TIMUR JAYA</div><div class="capture-title">${safe(title)}</div><div class="capture-subtitle">${safe(subtitle)}</div></div><div class="capture-live">LAPORAN OPERASIONAL</div></div><div class="capture-meta"><span><b>Periode:</b> ${safe(reportDate())}</span><span><b>Filter:</b> ${safe(filterDescription())}</span><span><b>Dibuat:</b> ${safe(new Date().toLocaleString('id-ID'))}</span></div>`;
  }

  function kpi(label, value, note) {
    return `<div class="report-kpi"><small>${safe(label)}</small><strong>${safe(value)}</strong>${note ? `<em>${safe(note)}</em>` : ''}</div>`;
  }

  function progressBar(value, target) {
    const width = Math.max(0, Math.min(100, pct(value, target)));
    return `<div class="target-track"><span style="width:${width}%"></span></div>`;
  }

  // ------------------------------------------------------------
  // PERFORMANSI HARIAN - KHUSUS LAYANAN NS
  // Rumus mengikuti sheet DASH B pada file laporan operasional.
  // RE KEMARIN / RE HI dibaca dari kolom A (field reStatus dari backend).
  // Status progres AV: PS, ESTIMASI PS, KENDALA.
  // ------------------------------------------------------------
  const norm = value => String(value == null ? '' : value).trim().toUpperCase().replace(/\s+/g, ' ');
  const isNS = row => norm(row && row.layanan) === 'NS';
  const getREStatus = row => norm(row && (row.reStatus || row.re || row.statusRE));
  const getProgress = row => norm(row && row.statusProgres);
  const isPSProgress = row => getProgress(row) === 'PS';
  const isEstimateProgress = row => getProgress(row) === 'ESTIMASI PS';
  const isKendalaProgress = row => getProgress(row) === 'KENDALA';
  const STO_AREAS = {
    CMI: AREA_ORDER[0], NJG: AREA_ORDER[0],
    BTJ: AREA_ORDER[1], CLL: AREA_ORDER[1], GNH: AREA_ORDER[1]
  };

  function performanceMetrics(list) {
    const psAll = count(list, isPSProgress);                         // DASH B kolom D
    const estimasi = count(list, isEstimateProgress);                // DASH B kolom E
    const psODS = count(list, row => getREStatus(row) === 'RE HI' && isPSProgress(row)); // kolom F
    const reKemarin = count(list, row => getREStatus(row) === 'RE KEMARIN');             // kolom G
    const reHi = count(list, row => getREStatus(row) === 'RE HI');                       // kolom H
    const totalWO = reKemarin + reHi;                               // kolom I
    const kendala = count(list, isKendalaProgress);                  // kolom J
    const sisaWO = totalWO - (psAll + kendala + estimasi);           // kolom K
    return {
      psAll, estimasi, psODS, reKemarin, reHi, totalWO, kendala, sisaWO,
      pctPsODS: pct(psODS, reHi),
      pctPsRE: pct(psAll, reHi),
      estimatedPsRE: pct(psAll + estimasi, reHi)
    };
  }

  const DETAIL_COLUMNS = ['A','B','C','D','F','G','I','O','Q','R','AC','AE','AF','AH'];
  const DETAIL_LABELS = {
    A: 'RE', B: 'TANGGAL ORDER', C: 'LAYANAN', D: 'DATE CREATED',
    F: 'SC ORDER NUMBER', G: 'SERVICE NUMBER', I: 'CUSTOMER NAME',
    O: 'ODP', Q: 'WORK ZONE', R: 'TEKNISI', AC: 'MANJA',
    AE: 'TEKNISI', AF: 'STATUS', AH: 'TIKOR'
  };

  function detailValue(row, column) {
    const fields = Array.isArray(row && row.detailFields) ? row.detailFields : [];
    const found = fields.find(item => String(item.column || '').toUpperCase() === column);
    if (found) return found.value == null ? '' : found.value;
    // Fallback untuk properti yang sudah tersedia pada payload lama.
    const fallback = { A: row.reStatus, B: row.tanggal, C: row.layanan, D: row.created, F: row.sc, G: row.serviceNumber, I: row.customerName, O: row.odp, Q: row.workzone, R: row.teknisi, AC: row.manja, AE: row.teknisi, AF: row.status, AH: row.tikor };
    return fallback[column] == null ? '' : fallback[column];
  }

  function detailMatchesMetric(row, metric) {
    const re = getREStatus(row);
    const progress = getProgress(row);
    if (metric === 'psAll') return progress === 'PS';
    if (metric === 'estimasi') return progress === 'ESTIMASI PS';
    if (metric === 'psODS') return re === 'RE HI' && progress === 'PS';
    if (metric === 'reKemarin') return re === 'RE KEMARIN';
    if (metric === 'reHi') return re === 'RE HI';
    if (metric === 'totalWO') return re === 'RE HI' || re === 'RE KEMARIN';
    if (metric === 'kendala') return progress === 'KENDALA';
    if (metric === 'sisaWO') return (re === 'RE HI' || re === 'RE KEMARIN') && !['PS','ESTIMASI PS','KENDALA'].includes(progress);
    return false;
  }

  function renderDrilldown(sto, metric) {
    const metricLabels = { psAll:'PS HI ALL NS', estimasi:'ESTIMASI PS NS', psODS:'PS ODS NS', reKemarin:'RE KEMARIN NS', reHi:'RE HI NS', totalWO:'TOTAL WO NS', kendala:'KENDALA NS', sisaWO:'SISA WO NS' };
    const data = rows().filter(row => isNS(row) && (sto === 'ALL' || getSto(row) === sto) && detailMatchesMetric(row, metric));
    const panel = $('performanceDrilldown');
    if (!panel) return;
    const title = `${sto === 'ALL' ? 'SEMUA STO' : sto} — ${metricLabels[metric] || metric}`;
    const head = DETAIL_COLUMNS.map(col => {
      const sample = data.find(row => Array.isArray(row.detailFields) && row.detailFields.some(f => f.column === col));
      const field = sample && sample.detailFields.find(f => f.column === col);
      // Tampilkan nama kolom saja; huruf kolom spreadsheet tidak ditampilkan di bawahnya.
      return `<th title="Kolom sumber ${col}">${safe(field && field.header || DETAIL_LABELS[col] || col)}</th>`;
    }).join('');
    panel.innerHTML = `<style>
      .performance-drilldown{margin-top:14px;padding:14px;border:1px solid #cbd5e1;border-radius:10px;background:#fff}
      .drilldown-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
      .drilldown-head h3{font-size:15px;margin:0 0 4px;font-weight:700}
      .drilldown-head small{color:#64748b}
      .drilldown-actions{display:flex;gap:8px;flex-wrap:wrap}
      .drilldown-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 0}
      .drilldown-controls label{font-size:12px;color:#475569;display:flex;align-items:center;gap:6px}
      .drilldown-controls select,.drilldown-controls input{border:1px solid #cbd5e1;border-radius:5px;padding:5px 8px;background:#fff;font-size:12px;min-height:30px}
      .drilldown-table-wrap{overflow:auto;max-width:100%;border:1px solid #dbe2ea}
      .drilldown-table{min-width:1500px;width:100%;font-size:11px}
      .drilldown-table th{position:sticky;top:0;background:#eaf1f8;white-space:normal;min-width:105px}
      .drilldown-table td{white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
      .drilldown-pagination{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:#475569}
      .drilldown-pages{display:flex;gap:5px}
      .drilldown-pages button{border:1px solid #cbd5e1;background:#fff;border-radius:5px;padding:5px 10px;font-size:12px}
      .drilldown-pages button:disabled{opacity:.45;cursor:not-allowed}
      .metric-link:focus{outline:2px solid #2563eb;outline-offset:2px;border-radius:3px}
    </style>
    <div class="drilldown-head"><div><h3>Detail WO NS — ${safe(title)}</h3><small><span id="drilldownTotal">${data.length}</span> WO • Periode ${safe(reportDate())}</small></div><div class="drilldown-actions"><button type="button" class="btn btn-success btn-sm" id="btnDownloadDrilldownExcel"><i class="bi bi-file-earmark-excel"></i> Download Excel</button><button type="button" class="btn btn-outline-secondary btn-sm" id="btnCloseDrilldown">Tutup</button></div></div>
    <div class="drilldown-controls"><label>Show <select id="drilldownPageSize"><option value="10" selected>10</option><option value="25">25</option><option value="100">100</option><option value="all">Semua</option></select> entries</label><label>Search: <input type="search" id="drilldownSearch" placeholder="Cari WO / teknisi / status..."></label></div>
    <div class="drilldown-table-wrap"><table class="report-table drilldown-table"><thead><tr>${head}</tr></thead><tbody id="drilldownBody"></tbody></table></div>
    <div class="drilldown-pagination"><span id="drilldownInfo"></span><div class="drilldown-pages"><button type="button" id="drilldownPrev">Previous</button><button type="button" id="drilldownNext">Next</button></div></div>`;
    panel.hidden = false;
    panel.dataset.sto = sto;
    panel.dataset.metric = metric;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    let page = 1;
    const pageSizeEl = $('drilldownPageSize');
    const searchEl = $('drilldownSearch');
    const bodyEl = $('drilldownBody');
    const renderPage = () => {
      const query = norm(searchEl.value);
      const filtered = query ? data.filter(row => DETAIL_COLUMNS.some(col => norm(detailValue(row, col)).includes(query))) : data;
      const pageSize = pageSizeEl.value === 'all' ? Math.max(filtered.length, 1) : Number(pageSizeEl.value);
      const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
      page = Math.min(page, pageCount);
      const from = filtered.length ? (page - 1) * pageSize : 0;
      const shown = filtered.slice(from, from + pageSize);
      bodyEl.innerHTML = shown.map(row => `<tr>${DETAIL_COLUMNS.map(col => `<td title="${safe(detailValue(row, col))}">${safe(detailValue(row, col))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="14" style="text-align:center;padding:14px">Tidak ada data yang cocok.</td></tr>`;
      $('drilldownTotal').textContent = filtered.length;
      $('drilldownInfo').textContent = filtered.length ? `Showing ${from + 1} to ${Math.min(from + shown.length, filtered.length)} of ${filtered.length} entries` : 'Showing 0 to 0 of 0 entries';
      $('drilldownPrev').disabled = page <= 1;
      $('drilldownNext').disabled = page >= pageCount;
    };
    pageSizeEl.onchange = () => { page = 1; renderPage(); };
    searchEl.oninput = () => { page = 1; renderPage(); };
    $('drilldownPrev').onclick = () => { page--; renderPage(); };
    $('drilldownNext').onclick = () => { page++; renderPage(); };
    renderPage();
    $('btnCloseDrilldown').onclick = () => { panel.hidden = true; panel.innerHTML = ''; };
    $('btnDownloadDrilldownExcel').onclick = () => exportDrilldownExcel(data, `${sto}_${metric}`);
  }

  async function exportDrilldownExcel(data, suffix) {
    try {
      const XLSX = await loadSheetJS();
      const records = data.map(row => {
        const out = {};
        DETAIL_COLUMNS.forEach(col => {
          const sample = Array.isArray(row.detailFields) ? row.detailFields.find(f => f.column === col) : null;
          out[`${col} - ${sample && sample.header || DETAIL_LABELS[col] || col}`] = detailValue(row, col);
        });
        return out;
      });
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(records);
      ws['!cols'] = DETAIL_COLUMNS.map(() => ({ wch: 22 }));
      if (records.length) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s:{r:0,c:0}, e:{r:records.length,c:DETAIL_COLUMNS.length-1} }) };
      XLSX.utils.book_append_sheet(wb, ws, 'Detail WO NS');
      const date = ($('filterTanggal') && $('filterTanggal').value) || new Date().toISOString().slice(0,10);
      XLSX.writeFile(wb, `Detail_WO_NS_${suffix}_${date}.xlsx`);
    } catch (error) {
      console.error(error);
      alert('Gagal mengunduh detail Excel: ' + error.message);
    }
  }

  function countAreaTechnicians(list) {
    const names = new Set();
    list.forEach(row => {
      const raw = String(row.teknisi || '').trim();
      if (!raw) return;
      raw.split('&').map(name => name.trim()).filter(Boolean).forEach(name => {
        // Nama setelah tanda & kadang tidak mengulang awalan PTJ.
        const normalized = norm(name).replace(/^PTJ\s*/, '');
        if (normalized) names.add(normalized);
      });
    });
    return names.size;
  }

  function areaMetrics(nsData, area) {
    const stos = AREA_STOS[area];
    const list = nsData.filter(row => stos.includes(getSto(row)));
    const m = performanceMetrics(list);
    const target = AREA_TARGETS[area] || 0;
    const technicians = countAreaTechnicians(list);
    return {
      ...m,
      target,
      achievement: pct(m.psAll, target),
      dev: m.psAll - target,
      technicians,
      productivity: technicians ? m.psAll / technicians : 0,
      rows: list
    };
  }

  function renderPerformance() {
    const allFiltered = rows();
    const data = allFiltered.filter(isNS); // Semua perhitungan performansi hanya WO NS.
    const total = performanceMetrics(data);
    const reMissing = data.length > 0 && !data.some(row => getREStatus(row));
    const progressMissing = data.length > 0 && !data.some(row => getProgress(row));

    const stoBody = STO_ORDER.filter(sto => sto !== 'LAINNYA').map(sto => {
      const group = data.filter(row => getSto(row) === sto);
      const m = performanceMetrics(group);
      const area = STO_AREAS[sto];
      return `<tr>
        <td class="sto-cell"><b>${safe(sto)}</b></td>
        <td class="num-done"><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="psAll">${m.psAll}</button></td>
        <td class="num-estimate"><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="estimasi">${m.estimasi}</button></td>
        <td><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="psODS">${m.psODS}</button></td>
        <td><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="reKemarin">${m.reKemarin}</button></td>
        <td><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="reHi">${m.reHi}</button></td>
        <td><b><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="totalWO">${m.totalWO}</button></b></td>
        <td class="num-issue"><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="kendala">${m.kendala}</button></td>
        <td><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="${sto}" data-metric="sisaWO">${m.sisaWO}</button></td>
        <td>${fmtPct(m.pctPsODS)}</td>
        <td>${fmtPct(m.pctPsRE)}</td>
        <td>${safe(area.replace('AREA ', 'A'))}</td>
      </tr>`;
    }).join('');

    const stoTable = `<div class="report-panel report-panel-wide performance-ns-panel">
      <div class="report-panel-title"><h3>Rincian Performansi WO NS per STO</h3><span>Hanya LAYANAN NS • HSI / ORBIT / lainnya dikecualikan</span></div>
      <div class="report-table-wrap"><table class="report-table report-performance-ns-table">
        <thead><tr><th>STO</th><th>PS HI ALL<br>NS</th><th>Estimasi PS<br>NS</th><th>PS ODS<br>NS</th><th>RE Kemarin<br>NS</th><th>RE HI<br>NS</th><th>Total WO<br>NS</th><th>Kendala<br>NS</th><th>Sisa WO<br>NS</th><th>% PS ODS</th><th>% PS/RE</th><th>Area</th></tr></thead>
        <tbody>${stoBody}</tbody>
        <tfoot><tr><th>TOTAL NS</th><th>${total.psAll}</th><th>${total.estimasi}</th><th>${total.psODS}</th><th>${total.reKemarin}</th><th>${total.reHi}</th><th><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:2px 4px" data-sto="ALL" data-metric="totalWO">${total.totalWO}</button></th><th>${total.kendala}</th><th>${total.sisaWO}</th><th>${fmtPct(total.pctPsODS)}</th><th>${fmtPct(total.pctPsRE)}</th><th>2 AREA</th></tr></tfoot>
      </table></div>
      <p class="report-footnote">PS HI ALL = seluruh progres AV bernilai PS pada WO NS. Estimasi PS = progres AV bernilai ESTIMASI PS. PS ODS = progres PS pada RE HI. Total WO = RE Kemarin + RE HI. Sisa WO = Total WO − (PS HI ALL + Kendala + Estimasi PS).</p>
    </div>`;

    const drilldownPanel = `<div id="performanceDrilldown" class="performance-drilldown" hidden></div>`;

    const areaCards = AREA_ORDER.map(area => {
      const m = areaMetrics(data, area);
      const areaName = area.replace('AREA ', 'AREA ');
      const devLabel = m.dev > 0 ? `+${m.dev} di atas target` : m.dev < 0 ? `${m.dev} dari target` : 'tepat target';
      return `<div class="report-panel performance-area-card">
        <div class="performance-area-head"><h3>${safe(areaName)}</h3><span>Target ${m.target} PS</span></div>
        <div class="performance-area-kpis">
          <div><small>PS HI ALL NS</small><strong>${m.psAll}</strong></div>
          <div><small>ESTIMASI PS NS</small><strong>${m.estimasi}</strong></div>
          <div><small>RE HI NS</small><strong>${m.reHi}</strong></div>
          <div><small>PS/RE</small><strong>${fmtPct(m.pctPsRE)}</strong></div>
          <div><small>ESTIMASI PS/RE</small><strong>${fmtPct(m.estimatedPsRE)}</strong></div>
          <div><small>% PS TO TARGET</small><strong>${fmtPct(m.achievement)}</strong></div>
          <div><small>DEV</small><strong class="${m.dev >= 0 ? 'positive' : 'negative'}">${m.dev > 0 ? '+' : ''}${m.dev}</strong><em>${safe(devLabel)}</em></div>
          <div><small>PROD TEKNISI</small><strong>${m.productivity.toFixed(2).replace('.', ',')}</strong><em>${m.psAll} PS / ${m.technicians} teknisi</em></div>
        </div>
        <div class="performance-progress"><div><span>Pencapaian target PS</span><b>${fmtPct(m.achievement)}</b></div>${progressBar(m.psAll, m.target)}</div>
        <div class="performance-area-foot">PS ODS: <b>${m.psODS}</b> • RE Kemarin: <b>${m.reKemarin}</b> • Total WO: <b>${m.totalWO}</b> • Kendala: <b>${m.kendala}</b> • Sisa WO: <b>${m.sisaWO}</b></div>
      </div>`;
    }).join('');

    const totalTarget = Object.values(AREA_TARGETS).reduce((a, b) => a + b, 0);
    const totalTech = AREA_ORDER.reduce((sumTech, area) => sumTech + areaMetrics(data, area).technicians, 0);
    const overallEstimatedRatio = pct(total.psAll + total.estimasi, total.reHi);
    const summary = `<div class="report-kpis performance-ns-kpis">
      <div class="report-kpi"><small>TOTAL WO NS</small><strong><button class="metric-link" style="border:0;background:transparent;color:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:0" data-sto="ALL" data-metric="totalWO">${total.totalWO}</button></strong><em>${total.reKemarin} RE Kemarin + ${total.reHi} RE HI</em></div>
      ${kpi('PS HI ALL NS', total.psAll, 'PS aktual')}
      ${kpi('ESTIMASI PS NS', total.estimasi, 'Tarik / Config / ACTCOMP')}
      ${kpi('PS/RE', fmtPct(total.pctPsRE), `${total.psAll} PS ÷ ${total.reHi} RE HI`)}
      ${kpi('ESTIMASI PS/RE', fmtPct(overallEstimatedRatio), 'PS aktual + estimasi ÷ RE HI')}
      ${kpi('TARGET PS AREA', totalTarget, 'AREA 1: 24 • AREA 2: 19')}
    </div>`;

    const note = `<div class="report-data-note performance-source-note">
      <b>Aturan data:</b> laporan ini hanya menghitung LAYANAN = NS. HSI, ORBIT, dan layanan lain tidak dimasukkan.
      <b>Sumber:</b> RE HI / RE KEMARIN dari kolom RE (A); PS dan ESTIMASI PS dari STATUS progres (AV); Kendala dari STATUS progres (AV); STO dari Work Zone.
      ${reMissing ? '<br><span class="negative"><b>Perhatian:</b> field RE belum diterima dari backend. Perbarui Code.gs V5 dengan field reStatus sebelum memakai rasio PS/RE.</span>' : ''}
      ${progressMissing ? '<br><span class="negative"><b>Perhatian:</b> status progres AV belum terbaca pada data NS.</span>' : ''}
      Target area mengikuti sheet DASH B: AREA 1 = 24 dan AREA 2 = 19 (total 43). Rasio saat denominator RE HI = 0 ditampilkan 0%, bukan 100%, agar tidak menyesatkan.
    </div>`;

    const target = $('performanceReport');
    if (target) target.innerHTML = `<div class="report-capture" id="performanceCapture">
      ${reportHeader('PENGAWALAN PERFORMANSI HARIAN — WO NS', 'Pencapaian PS, estimasi PS, dan rasio PS/RE khusus layanan NS')}
      ${summary}
      <div class="performance-area-grid">${areaCards}</div>
      ${stoTable}
      ${drilldownPanel}
      ${note}
      <div class="capture-footer">Sumber: Spreadsheet operasional • LAYANAN NS • RE kolom A • STATUS progres AV • Periode ${safe(reportDate())}</div>
    </div>`;
    target.querySelectorAll('.metric-link').forEach(button => {
      button.addEventListener('click', () => renderDrilldown(button.dataset.sto, button.dataset.metric));
    });
  }

  // ------------------------------------------------------------
  // PRODUKTIVITAS PER JAM
  // JAM = AU; STATUS PROGRES = AV.
  // Nilai status AV yang dihitung: PS, ESTIMASI PS, KENDALA,
  // SISA ORDER, BELUM ORDER.
  // ------------------------------------------------------------
  function normalizeProgress(value) {
    return String(value == null ? '' : value).trim().toUpperCase().replace(/\s+/g, ' ');
  }

  function getHour(value) {
    if (value === null || value === undefined || value === '') return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.getHours();
    if (typeof value === 'number') {
      if (value >= 0 && value < 1) return Math.floor(value * 24);
      if (Number.isInteger(value) && value >= 0 && value <= 23) return value;
    }
    const text = String(value).trim();
    let match = text.match(/(?:^|\D)(\d{1,2})(?:[:.](\d{2}))?(?:\s*(AM|PM))?/i);
    if (!match) return null;
    let hour = Number(match[1]);
    const ampm = String(match[3] || '').toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return hour >= 0 && hour <= 23 ? hour : null;
  }

  function progressKind(value) {
    const status = normalizeProgress(value);
    if (!status) return 'KOSONG';
    if (status === 'ESTIMASI PS' || status.startsWith('ESTIMASI PS ')) return 'ESTIMASI';
    if (status === 'PS' || status.startsWith('PS ')) return 'PS';
    if (status === 'KENDALA' || status.startsWith('KENDALA ')) return 'KENDALA';
    if (status === 'SISA ORDER' || status === 'SISA WO' || status.startsWith('SISA ORDER ')) return 'SISA';
    if (status === 'BELUM ORDER' || status.startsWith('BELUM ORDER ')) return 'BELUM';
    return 'LAINNYA';
  }

  function technicianCount(name) {
    const value = String(name || '').trim();
    if (!value) return 1;
    return Math.max(1, value.split('&').map(x => x.trim()).filter(Boolean).length);
  }

  function getAreaFromSto(sto) {
    if (AREA_STOS[AREA_ORDER[0]].includes(sto)) return AREA_ORDER[0];
    if (AREA_STOS[AREA_ORDER[1]].includes(sto)) return AREA_ORDER[1];
    return 'TIDAK TERPETAKAN';
  }

  function makeTechRecords(data) {
    // Satukan teknisi berdasarkan NAMA + AREA, bukan per workzone/STO.
    // Contoh: ZAKI di CMI dan NJG menjadi satu baris di AREA 1.
    const eligible = data.filter(row => getAreaFromSto(getSto(row)) !== 'TIDAK TERPETAKAN');
    const groups = groupBy(eligible, row => `${String(row.teknisi || 'TANPA NAMA').trim()}|||${getAreaFromSto(getSto(row))}`);
    return Object.entries(groups).map(([key, items]) => {
      const parts = key.split('|||');
      const name = parts[0] || 'TANPA NAMA';
      const area = parts.slice(1).join('|||');
      const zones = [...new Set(items.map(row => String(row.workzone || '').trim()).filter(Boolean))];
      const stos = [...new Set(items.map(row => getSto(row)).filter(sto => sto !== 'LAINNYA'))];
      const zone = zones.join(' / ') || stos.join(' + ') || area;
      const record = {
        name,
        zone,
        area,
        sto: area,
        technicianCount: technicianCount(name),
        total: items.length,
        ps: 0,
        estimasi: 0,
        kendala: 0,
        sisa: 0,
        belum: 0,
        other: 0,
        noHour: 0,
        hours: {}
      };
      HOUR_BUCKETS.forEach(hour => record.hours[hour] = { ps: 0, estimasi: 0, kendala: 0, total: 0 });

      items.forEach(row => {
        const kind = progressKind(row.statusProgres);
        const hour = getHour(row.jam);
        if (kind === 'PS') record.ps++;
        else if (kind === 'ESTIMASI') record.estimasi++;
        else if (kind === 'KENDALA') record.kendala++;
        else if (kind === 'SISA') record.sisa++;
        else if (kind === 'BELUM') record.belum++;
        else if (kind === 'LAINNYA') record.other++;

        if (hour === null) record.noHour++;
        if (hour !== null && HOUR_BUCKETS.includes(hour)) {
          const cell = record.hours[hour];
          cell.total++;
          if (kind === 'PS') cell.ps++;
          if (kind === 'ESTIMASI') cell.estimasi++;
          if (kind === 'KENDALA') cell.kendala++;
        }
      });
      record.prod = record.ps / record.technicianCount;
      return record;
    }).sort((a, b) => AREA_ORDER.indexOf(a.area) - AREA_ORDER.indexOf(b.area) || a.name.localeCompare(b.name));
  }


  // ------------------------------------------------------------
  // MATRIKS PRODUKTIVITAS PS HARIAN & MTD
  // Tambahan di atas laporan produktivitas per jam yang sudah ada.
  // Hanya WO PS dari teknisi berlabel PTJ; poin tim dibagi rata.
  // ------------------------------------------------------------
  let productivityMonth = '';
  let productivityStartDate = '';
  let productivityEndDate = '';

  function productivityDate(row) {
    // SUMBER PERIODE PRODUKTIVITAS: kolom B pada sheet BACILU.
    // Backend mengirim kolom B melalui row.detailFields (column: "B").
    const fields = Array.isArray(row && row.detailFields) ? row.detailFields : [];
    const colB = fields.find(item => String(item.column || '').toUpperCase() === 'B');
    const raw = colB && colB.value != null && String(colB.value).trim()
      ? colB.value
      : (row && (row.tanggalOrder || row.orderDate));
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;

    const value = String(raw == null ? '' : raw).trim();
    if (!value) return null;

    // Format tanggal Indonesia: "01 Desember 2026 NS" (abaikan teks layanan setelah tahun).
    const monthNames = {
      januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
      juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11
    };
    const indo = value.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
    if (indo) {
      const monthIndex = monthNames[indo[2].toLowerCase()];
      if (monthIndex !== undefined) return new Date(Number(indo[3]), monthIndex, Number(indo[1]));
    }

    const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

    const dmy = value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? null
      : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  function productivityPoint(row) {
    const service = norm(row && (row.layanan || row.service || row.productName));
    if (['HSI', 'NS', 'PDA', 'VULA', 'WMS'].includes(service)) return 1;
    if (['MO', 'ORBIT'].includes(service)) return 0.25;
    return 0;
  }

  function allFetchedRows() {
    if (Array.isArray(window.monitoringData)) return window.monitoringData;
    if (typeof monitoringData !== 'undefined' && Array.isArray(monitoringData)) return monitoringData;
    return rows();
  }

  function renderDailyProductivityMatrix(data) {
    const valid = data.filter(row =>
      normalizeProgress(row.statusProgres) === 'PS' &&
      /^PTJ\b/i.test(String(row.teknisi || '').trim()) &&
      productivityDate(row) &&
      productivityPoint(row) > 0
    );
    const monthKeys = [...new Set(valid.map(row => {
      const d = productivityDate(row);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }))].sort();

    if (!monthKeys.length) {
      // Jangan membaca mtdSummaryHtml di cabang ini karena ringkasan baru dibentuk
      // setelah data bulan tersedia. Ini mencegah ReferenceError/TDZ yang dapat
      // menghentikan seluruh dashboard, termasuk Monitoring Live.
      return `<section class="report-panel report-panel-wide daily-prod-matrix"><div class="report-panel-title"><h3>Produktivitas PS Harian & MTD</h3><span>Belum ada data PS PTJ yang dapat dihitung.</span></div></section>`;
    }

    const filterDate = $('filterTanggal') && $('filterTanggal').value;
    const filterMonth = /^\d{4}-\d{2}-\d{2}$/.test(filterDate || '') ? filterDate.slice(0, 7) : '';
    if (!productivityMonth || !monthKeys.includes(productivityMonth)) {
      productivityMonth = filterMonth && monthKeys.includes(filterMonth) ? filterMonth : monthKeys[monthKeys.length - 1];
    }
    const month = productivityMonth;
    const [year, monthNum] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const monthFirst = `${month}-01`;
    const monthLast = `${month}-${String(daysInMonth).padStart(2, '0')}`;

    // Default tampilan: satu bulan penuh. Pengguna dapat memilih tanggal awal/akhir
    // dalam bulan yang sama untuk mempersempit matriks.
    if (!productivityStartDate || productivityStartDate.slice(0, 7) !== month) productivityStartDate = monthFirst;
    if (!productivityEndDate || productivityEndDate.slice(0, 7) !== month) productivityEndDate = monthLast;
    if (productivityStartDate > productivityEndDate) productivityEndDate = productivityStartDate;

    const startDay = Number(productivityStartDate.slice(8, 10));
    const endDay = Number(productivityEndDate.slice(8, 10));
    const visibleDays = Array.from({ length: endDay - startDay + 1 }, (_, i) => startDay + i);
    const monthData = valid.filter(row => {
      const d = productivityDate(row);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return key >= productivityStartDate && key <= productivityEndDate;
    });

    const teams = groupBy(monthData, row => String(row.teknisi || '').trim());
    const records = Object.entries(teams).map(([team, items]) => {
      const members = technicianCount(team);
      const dailyPoints = Array(visibleDays.length).fill(0);
      const dailyRawPoints = Array(visibleDays.length).fill(0);
      items.forEach(row => {
        const d = productivityDate(row);
        const point = productivityPoint(row);
        const rangeIndex = d.getDate() - startDay;
        dailyRawPoints[rangeIndex] += point;
        dailyPoints[rangeIndex] += point / members;
      });
      const totalPoints = dailyRawPoints.reduce((a, b) => a + b, 0);
      const mtdPerPerson = totalPoints / members;
      return { team, members, dailyPoints, dailyRawPoints, totalPoints, mtdPerPerson };
    }).sort((a, b) => b.mtdPerPerson - a.mtdPerPerson || a.team.localeCompare(b.team));

    // Ringkasan MTD per individu: poin dan jumlah WO PS tim dibagi rata ke anggota.
    const individualMap = new Map();
    monthData.forEach(row => {
      const teamName = String(row.teknisi || '').trim();
      const members = teamName.split('&').map(name => name.trim()).filter(Boolean);
      if (!members.length) return;
      const point = productivityPoint(row);
      const date = productivityDate(row);
      const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      members.forEach(name => {
        if (!individualMap.has(name)) individualMap.set(name, { name, ps: 0, points: 0, activeDates: new Set() });
        const stat = individualMap.get(name);
        stat.ps += 1 / members.length;
        stat.points += point / members.length;
        stat.activeDates.add(dateKey);
      });
    });
    const individualStats = [...individualMap.values()].map(item => ({
      ...item,
      activeDays: item.activeDates.size,
      productivity: item.activeDates.size ? item.points / item.activeDates.size : 0
    })).sort((a, b) => b.ps - a.ps || b.productivity - a.productivity || a.name.localeCompare(b.name));
    const topTen = individualStats.slice(0, 10);
    const totalPsWo = monthData.length;
    const totalWeightedPoints = monthData.reduce((sum, row) => sum + productivityPoint(row), 0);
    const totalActiveDays = individualStats.reduce((sum, item) => sum + item.activeDays, 0);
    const totalIndividualPoints = individualStats.reduce((sum, item) => sum + item.points, 0);
    const overallProductivity = totalActiveDays ? totalIndividualPoints / totalActiveDays : 0;
    const targetAchievers = individualStats.filter(item => item.productivity >= 2).length;
    const avgActiveDays = individualStats.length ? totalActiveDays / individualStats.length : 0;
    const mtdSummaryHtml = `
      <section class="mtd-productivity-summary" id="mtdProductivityCapture">
        <style>
          .mtd-productivity-summary{margin:0 0 14px;padding:16px;border:1px solid #263247;border-radius:14px;background:#101722;color:#e8edf5;overflow:hidden}
          .mtd-productivity-summary .mtd-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
          .mtd-productivity-summary h3{margin:0;color:#f8fafc;font-size:16px;font-weight:800}
          .mtd-productivity-summary .mtd-sub{font-size:11px;color:#94a3b8;margin-top:4px}
          .mtd-productivity-summary .mtd-copy{background:#16865f;color:#fff;border:0;border-radius:7px;padding:7px 11px;font-size:11px;font-weight:700}
          .mtd-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-bottom:12px}
          .mtd-kpi{background:#171f2b;border:1px solid #2b3748;border-top:3px solid #eab54a;border-radius:10px;padding:10px 12px}
          .mtd-kpi:nth-child(2){border-top-color:#22c79a}.mtd-kpi:nth-child(3){border-top-color:#e05b82}.mtd-kpi:nth-child(4){border-top-color:#35b99b}
          .mtd-kpi label{display:block;color:#a6b2c2;font-size:10px;font-weight:700;text-transform:uppercase}
          .mtd-kpi strong{display:block;color:#f8fafc;font-size:23px;line-height:1.3;margin-top:3px}
          .mtd-kpi small{color:#9aa7b8;font-size:10px}
          .mtd-rank-wrap{overflow:auto;border:1px solid #2b3748;border-radius:9px}
          .mtd-rank{width:100%;border-collapse:collapse;min-width:680px;font-size:11px}
          .mtd-rank th{background:#351a2b;color:#f4b5c8;text-align:center;padding:9px 8px}
          .mtd-rank th:first-child,.mtd-rank td:first-child{text-align:left}
          .mtd-rank td{padding:8px;border-top:1px solid #273140;text-align:center;color:#e2e8f0}
          .mtd-rank td:first-child{font-weight:700}
          .mtd-rank .mtd-green{color:#42d6a5;font-weight:800}
          .mtd-rank .mtd-gold{color:#f4c45e;font-weight:800}
          .mtd-rank .mtd-total td{background:#302719;color:#ffe08a;font-weight:800}
          .mtd-rank .mtd-empty{color:#9aa7b8;text-align:center;padding:18px}
          @media(max-width:760px){.mtd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
        </style>
        <div class="mtd-head">
          <div><h3>Produktivitas Teknisi MTD & Ranking 10 Besar</h3><div class="mtd-sub">${safe(monthLabel)} • ${safe(productivityStartDate)} s.d. ${safe(productivityEndDate)} • Berdasarkan WO PS</div></div>
          <button type="button" class="mtd-copy no-capture" id="btnCopyMtdProductivityImage">Copy Image MTD</button>
        </div>
        <div class="mtd-kpis">
          <div class="mtd-kpi"><label>Rata-rata Prod MTD</label><strong>${fmt(overallProductivity)}</strong><small>Poin / teknisi / hari aktif</small></div>
          <div class="mtd-kpi"><label>Total PS MTD</label><strong>${fmt(totalPsWo)}</strong><small>Total WO PS: ${fmt(totalPsWo)} • Bobot poin: ${fmt(totalWeightedPoints)}</small></div>
          <div class="mtd-kpi"><label>Teknisi Aktif PS</label><strong>${individualStats.length}</strong><small>Rata-rata aktif: ${fmt(avgActiveDays)} hari/teknisi</small></div>
          <div class="mtd-kpi"><label>Capai Target (≥ 2,0)</label><strong>${targetAchievers} / ${individualStats.length}</strong><small>${individualStats.length ? (targetAchievers / individualStats.length * 100).toFixed(1).replace('.', ',') : '0,0'}% teknisi produktif</small></div>
        </div>
        <div class="mtd-rank-wrap">
          <table class="mtd-rank">
            <thead><tr><th>Ranking</th><th>Teknisi</th><th>PS MTD / Orang</th><th>Poin MTD / Orang</th><th>Hari Aktif</th><th>Rata-rata Produktivitas</th></tr></thead>
            <tbody>${topTen.length ? topTen.map((item, index) => `<tr><td>${index + 1}</td><td>${safe(item.name)}</td><td class="mtd-green">${fmt(item.ps)}</td><td>${fmt(item.points)}</td><td>${item.activeDays}</td><td class="${item.productivity >= 2 ? 'mtd-gold' : ''}">${fmt(item.productivity)}</td></tr>`).join('') : `<tr><td colspan="6" class="mtd-empty">Belum ada data PS pada periode ini.</td></tr>`}</tbody>
            <tfoot><tr class="mtd-total"><td colspan="2">RINGKASAN PERIODE</td><td>${fmt(totalPsWo / Math.max(1, individualStats.reduce((sum, item) => sum + 1, 0)))}</td><td>${fmt(totalIndividualPoints)}</td><td>${fmt(totalActiveDays)}</td><td>${fmt(overallProductivity)}</td></tr></tfoot>
          </table>
        </div>
      </section>`;

    const dailyTotalPoints = Array(visibleDays.length).fill(0);
    const dailyTechCount = Array(visibleDays.length).fill(0);
    records.forEach(record => record.dailyRawPoints.forEach((value, i) => {
      dailyTotalPoints[i] += value;
      if (value > 0) dailyTechCount[i] += record.members;
    }));
    const dailyAverage = dailyTotalPoints.map((value, i) => dailyTechCount[i] ? value / dailyTechCount[i] : 0);
    const monthTotalPoints = dailyTotalPoints.length
      ? dailyTotalPoints.reduce((a, b) => a + b, 0) / dailyTotalPoints.length
      : 0;
    const monthTechCount = dailyTechCount.length
      ? dailyTechCount.reduce((a, b) => a + b, 0) / dailyTechCount.length
      : 0;
    const monthAverage = dailyAverage.length
      ? dailyAverage.reduce((a, b) => a + b, 0) / dailyAverage.length
      : 0;
    const fmt = value => Number(value || 0).toFixed(2).replace('.', ',');
    const monthLabel = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(year, monthNum - 1, 1));
    const options = monthKeys.map(key => {
      const [y, m] = key.split('-').map(Number);
      const label = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
      return `<option value="${key}" ${key === month ? 'selected' : ''}>${safe(label)}</option>`;
    }).join('');

    const headDays = visibleDays.map(day => `<th>${day}</th>`).join('');
    const body = records.map(record => {
      const cells = record.dailyPoints.map(value => {
        const active = value > 0;
        const cls = !active ? 'dp-zero' : value >= 2 ? 'dp-high' : 'dp-value';
        return `<td class="${cls}" title="${fmt(value)} poin per orang">${active ? fmt(value) : '0'}</td>`;
      }).join('');
      return `<tr><th class="dp-team">${safe(record.team)}<small>${record.members} orang</small></th>${cells}<td class="dp-total">${fmt(record.dailyPoints.reduce((sum, value) => sum + value, 0) / visibleDays.length)}</td></tr>`;
    }).join('');

    const totalCells = dailyTotalPoints.map(value => `<td class="dp-summary">${fmt(value)}</td>`).join('');
    const techCells = dailyTechCount.map(value => `<td>${value || '0'}</td>`).join('');
    const avgCells = dailyAverage.map(value => `<td class="dp-average">${fmt(value)}</td>`).join('');

    return `<section class="report-panel report-panel-wide daily-prod-matrix">
      <style>
        .daily-prod-matrix{margin-bottom:16px;overflow:hidden;border:1px solid #d9e2ef;border-radius:13px;background:#fff}
        .daily-prod-matrix .report-panel-title{padding:15px 17px;background:linear-gradient(115deg,#102b4e,#174b78);color:#fff;border:0}
        .daily-prod-matrix .report-panel-title h3{color:#fff;font-size:16px;font-weight:800}
        .daily-prod-matrix .report-panel-title span{color:#d8e8f8}
        .dp-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;background:#f5f8fc;border-bottom:1px solid #e2e8f0}
        .dp-actions{display:flex;align-items:center;gap:8px}.dp-toolbar label{font-size:12px;font-weight:700;color:#334155;display:flex;align-items:center;gap:8px}
        .dp-toolbar select{border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;background:#fff;color:#0f172a;font-weight:600}
        .dp-legend{display:flex;gap:12px;align-items:center;flex-wrap:wrap;color:#64748b;font-size:11px}
        .dp-legend span{display:inline-flex;align-items:center;gap:5px}.dp-dot{width:9px;height:9px;border-radius:3px;display:inline-block}
        .dp-table-wrap{overflow:auto;max-width:100%;max-height:650px}
        .dp-table{border-collapse:separate;border-spacing:1px;min-width:max-content;width:100%;font-size:11px;background:#e2e8f0}
        .dp-table th,.dp-table td{padding:7px 6px;text-align:center;min-width:35px;white-space:nowrap}
        .dp-table thead th{position:sticky;top:0;z-index:3;background:#eaf1f8;color:#1e3a5f;font-weight:800}
        .dp-table .dp-team{position:sticky;left:0;z-index:2;min-width:170px;text-align:left;background:#f8fafc;color:#172b4d}
        .dp-table thead .dp-team{z-index:4;background:#dce8f4}
        .dp-team small{display:block;font-size:9px;font-weight:500;color:#64748b;margin-top:2px}
        .dp-table .dp-zero{background:#f1f5f9;color:#94a3b8}
        .dp-table .dp-value{background:#dbeafe;color:#1d4ed8;font-weight:700}
        .dp-table .dp-high{background:#bbf7d0;color:#166534;font-weight:800}
        .dp-table .dp-total{background:#e0e7ff;color:#1e3a8a;font-weight:800;min-width:65px}
        .dp-table .dp-summary{background:#dbeafe;color:#1e40af;font-weight:800}
        .dp-table .dp-average{background:#dcfce7;color:#166534;font-weight:800}
        .dp-table tfoot th{position:sticky;left:0;z-index:2;background:#e2e8f0;color:#1e293b;text-align:left}
        .dp-table tfoot td{background:#f8fafc;color:#334155;font-weight:700}
        .dp-table tfoot tr:last-child td{background:#dcfce7;color:#166534}
        .dp-note{padding:10px 15px;color:#64748b;font-size:11px;line-height:1.5;background:#fbfdff}
        @media(max-width:700px){.dp-table th,.dp-table td{padding:6px 4px;min-width:30px}.dp-table .dp-team{min-width:135px}}
      </style>
      <div class="report-panel-title"><h3>Produktivitas PS Harian & MTD</h3><span>Distribusi poin PS per tim dan per tanggal</span></div>
      <div class="dp-toolbar">
        <label>Bulan <select id="dailyProductivityMonth">${options}</select></label>
        <label>Dari <input type="date" id="dailyProductivityStart" min="${monthFirst}" max="${monthLast}" value="${productivityStartDate}"></label>
        <label>Sampai <input type="date" id="dailyProductivityEnd" min="${monthFirst}" max="${monthLast}" value="${productivityEndDate}"></label>
        <div class="dp-actions no-capture"><button type="button" class="btn btn-success btn-sm" id="btnCopyDailyProductivityImage"><i class="bi bi-clipboard-image"></i> Copy 1 Gambar (Semua Produktivitas)</button></div>
        <div class="dp-legend"><span><i class="dp-dot" style="background:#dbeafe"></i>Produktivitas</span><span><i class="dp-dot" style="background:#bbf7d0"></i>≥ 2,00 poin</span><span>Total untuk rentang tanggal terpilih</span></div>
      </div>
      <div class="dp-table-wrap"><table class="dp-table"><thead><tr><th class="dp-team">TIM / TEKNISI</th>${headDays}<th>TOTAL PERIODE</th></tr></thead>
      <tbody>${body || `<tr><td colspan="${visibleDays.length + 2}">Belum ada data PS.</td></tr>`}</tbody>
      <tfoot><tr><th>RATA-RATA POIN PS / HARI</th>${totalCells}<td class="dp-total">${fmt(monthTotalPoints)}</td></tr>
      <tr><th>RATA-RATA TEKNISI AKTIF</th>${techCells}<td>${fmt(monthTechCount)}</td></tr>
      <tr><th>RATA-RATA PROD / TEKNISI</th>${avgCells}<td class="dp-average">${fmt(monthAverage)}</td></tr></tfoot></table></div>
      <div class="dp-note"><b>Perhitungan:</b> HSI, NS, PDA, VULA, WMS = 1 poin/WO; MO dan ORBIT = 0,25 poin/WO. Sumber data diambil dari seluruh data Google Sheets yang dimuat backend (tidak terpengaruh filter tanggal/teknisi/work zone pada laporan per jam). Hanya status progres PS dan nama teknisi berawalan PTJ yang dihitung. Poin tim dibagi rata ke jumlah anggota (pemisah nama menggunakan tanda &amp;). TOTAL PERIODE adalah rata-rata poin per hari per anggota tim selama rentang tanggal terpilih (termasuk hari bernilai 0). Baris footer menampilkan rata-rata harian pada rentang tersebut.</div>
    </section>`;
  }

  function renderProductivity() {
    const data = rows();
    const records = makeTechRecords(data);
    const byArea = groupBy(records, record => record.area);
    const unmappedCount = count(data, row => getAreaFromSto(getSto(row)) === 'TIDAK TERPETAKAN');
    const allPs = sum(records, 'ps');
    const allEstimate = sum(records, 'estimasi');
    const allKendala = sum(records, 'kendala');
    const allSisa = sum(records, 'sisa');
    const allBelum = sum(records, 'belum');
    const progressFilled = count(data, row => String(row.statusProgres || '').trim() !== '');
    const jamFilled = count(data, row => getHour(row.jam) !== null);
    const reportSections = AREA_ORDER.map(area => {
      const list = byArea[area] || [];
      if (!list.length) return '';
      const body = list.map(record => {
        const hourCells = HOUR_BUCKETS.map(hour => {
          const h = record.hours[hour];
          return `<td class="hour-ps">${h.ps}</td><td class="hour-estimate">${h.estimasi}</td><td class="hour-issue">${h.kendala}</td>`;
        }).join('');
        return `<tr><td class="tech-name">${safe(record.name)}</td><td>${safe(record.zone || area)}</td><td class="center-num">${record.technicianCount}</td><td>${record.total}</td>${hourCells}<td class="total-ps">${record.ps}</td><td class="total-estimate">${record.estimasi}</td><td class="total-issue">${record.kendala}</td><td class="total-left">${record.sisa}</td><td>${record.belum}</td><td class="prod-cell">${record.prod.toFixed(2).replace('.', ',')}</td></tr>`;
      }).join('');
      const totals = {
        tech: sum(list, 'technicianCount'), total: sum(list, 'total'), ps: sum(list, 'ps'),
        estimasi: sum(list, 'estimasi'), kendala: sum(list, 'kendala'), sisa: sum(list, 'sisa'),
        belum: sum(list, 'belum'), prod: (sum(list, 'ps') / Math.max(1, sum(list, 'technicianCount')))
      };
      const hourTotals = HOUR_BUCKETS.map(hour => {
        const ps = sum(list.map(x => x.hours[hour]), 'ps');
        const estimasi = sum(list.map(x => x.hours[hour]), 'estimasi');
        const kendala = sum(list.map(x => x.hours[hour]), 'kendala');
        return `<td class="hour-ps">${ps}</td><td class="hour-estimate">${estimasi}</td><td class="hour-issue">${kendala}</td>`;
      }).join('');
      const areaIndex = AREA_ORDER.indexOf(area) + 1;
      const areaCapture = `productivityAreaCapture${areaIndex}`;
      const areaTable = `<div class="sto-section area-section"><div class="sto-section-head"><b>${safe(area)}</b><span>${list.length} kelompok teknisi • ${totals.total} WO • ${totals.ps} PS</span></div><div class="report-table-wrap hourly-table-wrap"><table class="report-table productivity-hour-table"><thead><tr><th rowspan="2">Nama Teknisi</th><th rowspan="2">Sektor / Work Zone</th><th rowspan="2">JML<br>Teknisi</th><th rowspan="2">Order</th>${HOUR_BUCKETS.map(hour => `<th colspan="3">${hour}:00</th>`).join('')}<th colspan="6">TOTAL ORDER</th></tr><tr>${HOUR_BUCKETS.map(() => '<th>PS</th><th>Estimasi</th><th>Kendala</th>').join('')}<th>PS</th><th>Estimasi</th><th>Kendala</th><th>Sisa WO</th><th>Belum Order</th><th>PROD</th></tr></thead><tbody>${body}</tbody><tfoot><tr><th colspan="2">SUBTOTAL ${safe(area)}</th><th>${totals.tech}</th><th>${totals.total}</th>${hourTotals}<th>${totals.ps}</th><th>${totals.estimasi}</th><th>${totals.kendala}</th><th>${totals.sisa}</th><th>${totals.belum}</th><th>${totals.prod.toFixed(2).replace('.', ',')}</th></tr></tfoot></table></div></div>`;
      return `<div class="area-report-block"><div class="area-copy-toolbar no-capture"><b>${safe(area)}</b><div class="d-flex gap-2 flex-wrap"><button type="button" class="btn btn-outline-primary btn-sm" onclick="copyV5AreaText(${areaIndex})"><i class="bi bi-clipboard"></i> Copy Teks ${safe(area)}</button><button type="button" class="btn btn-success btn-sm" onclick="copyV5AreaImage(${areaIndex})"><i class="bi bi-clipboard-image"></i> Copy Gambar ${safe(area)}</button></div></div><div class="area-capture" id="${areaCapture}">${reportHeader('PRODUKTIVITAS TEKNISI PER JAM', area)}${areaTable}<div class="capture-footer">PT PUTRA TIMUR JAYA • ${safe(area)} • Periode ${safe(reportDate())} • Sumber jam AU dan status progres AV</div></div></div>`;
    }).join('');

    const note = `<div class="report-data-note compact-note"><b>Pembagian area:</b> AREA 1 = CMI + NJG; AREA 2 = BTJ + CLL + GNH. Nama teknisi yang sama pada beberapa STO dalam satu area digabung menjadi satu baris; jumlah WO dan progres dijumlahkan. <b>Sumber perhitungan:</b> Jam update AU (JAM), status progres AV (STATUS). <b>${jamFilled}/${data.length}</b> baris memiliki jam terbaca; <b>${progressFilled}/${data.length}</b> baris memiliki status progres. Baris tanpa jam tetap masuk total area tetapi tidak ke bucket jam. PROD = jumlah PS dibagi jumlah personel pada nama teknisi (dipisahkan tanda &). ${unmappedCount ? `<b>Perhatian:</b> ${unmappedCount} baris work zone tidak dikenali dan tidak dimasukkan ke dua area.` : ''}</div>`;

    const target = $('productivityReport');
    if (target) {
      target.innerHTML = `<div class="report-capture productivity-capture" id="productivityCapture">${reportHeader('PRODUKTIVITAS TEKNISI', 'Produktivitas PS harian dan MTD, dilanjutkan rekap progres per jam')} ${renderDailyProductivityMatrix(allFetchedRows())}<div class="report-kpis">${kpi('Kelompok Teknisi', records.length)}${kpi('Total WO', data.length)}${kpi('PS', allPs)}${kpi('Estimasi PS', allEstimate)}${kpi('Kendala', allKendala)}${kpi('Sisa Order', allSisa)}${kpi('Belum Order', allBelum)}</div><div class="report-panel report-panel-wide"><div class="report-panel-title"><h3>Rekap Produktivitas per Teknisi dan Jam</h3><span>Jam 11 • 14 • 16 • 18 • 20</span></div>${reportSections || '<p class="report-muted">Belum ada data pada filter ini.</p>'}</div>${note}<div class="capture-footer">Sumber: Spreadsheet operasional BACILU • Jam AU • Status progres AV • Status monitoring AF tetap terpisah</div></div>`;
    }
  }

  function renderAll() {
    renderPerformance();
    renderProductivity();
  }

  async function captureReport(type, action) {
    const id = type === 'productivity' ? 'productivityCapture' : 'performanceCapture';
    const node = $(id);
    if (!node) { alert('Area laporan belum tersedia.'); return; }
    if (typeof window.html2canvas !== 'function') { alert('Fitur gambar belum termuat. Muat ulang halaman dan coba lagi.'); return; }
    const canvas = await window.html2canvas(node, {
      backgroundColor: '#ffffff', scale: 2, useCORS: true, logging: false,
      windowWidth: Math.max(document.documentElement.clientWidth, node.scrollWidth),
      width: node.scrollWidth, height: node.scrollHeight
    });
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Gagal membuat gambar laporan.');
    const date = ($('filterTanggal') && $('filterTanggal').value) || new Date().toISOString().slice(0, 10);
    const filename = `laporan-${type}-PTJ-${date}.png`;
    if (action === 'copy' && navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        alert('Gambar laporan berhasil disalin. Silakan paste ke WhatsApp Web.');
        return;
      } catch (error) {
        console.warn('Clipboard gambar tidak tersedia; file akan diunduh.', error);
      }
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    if (action === 'copy') alert('Browser tidak mengizinkan salin gambar langsung. PNG sudah diunduh; silakan lampirkan ke WhatsApp.');
  }

  async function copyNodeAsImage(node, successMessage) {
    if (!node) throw new Error('Area laporan tidak ditemukan.');
    if (typeof window.html2canvas !== 'function') throw new Error('Pustaka pembuat gambar belum termuat. Muat ulang halaman.');
    const canvas = await window.html2canvas(node, {
      backgroundColor: '#ffffff', scale: 2, useCORS: true, logging: false,
      width: node.scrollWidth, height: node.scrollHeight,
      windowWidth: Math.max(document.documentElement.clientWidth, node.scrollWidth),
      ignoreElements: element => element.classList && element.classList.contains('no-capture')
    });
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Gagal membuat gambar PNG.');
    if (!navigator.clipboard || !window.ClipboardItem) throw new Error('Browser belum mengizinkan salin gambar. Buka melalui HTTPS dan gunakan Chrome/Edge terbaru.');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    alert(successMessage + ' berhasil disalin. Buka WhatsApp Web lalu tekan Ctrl+V pada kolom chat.');
  }

  function formatDateId(value) {
    const raw = String(value || '').trim();
    let date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) date = new Date(`${raw}T00:00:00`);
    else date = new Date();
    if (Number.isNaN(date.getTime())) date = new Date();
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }

  function areaTextRows(area) {
    return rows().filter(row => getAreaFromSto(getSto(row)) === area);
  }

  function textCategory(row) {
    const status = mainStatus(row);
    const category = mainCategory(row);
    if (['ACTCOMP', 'COMPLETED', 'CONFIG', 'TARIK DC', 'SUDAH TARIK'].includes(category)) return 'KONFIG';
    if (['OGP', 'BLANK', 'CP RNA'].includes(category) || status === 'CEKLOK') return 'CEKLOK';
    return 'KENDALA';
  }

  function serviceLabel(row) {
    return String(row.layanan || row.service || row.productName || '').trim() || '-';
  }

  function textLine(row, category) {
    const wo = String(row.wo || '').trim() || '-';
    const service = serviceLabel(row);
    const status = mainStatus(row);
    const tech = String(row.teknisi || '').trim() || 'TANPA NAMA';
    if (category === 'KENDALA') {
      const reason = String(row.manja || row.keterangan || status || 'KENDALA').trim();
      return `${wo}  ${service}  ${reason}  ${tech}`;
    }
    return `${wo}  ${service}  ${status}  ${tech}`;
  }

  function buildAreaText(area) {
    const areaRows = areaTextRows(area);
    const sections = [
      { key: 'KONFIG', title: 'KONFIG/TARIK DC/PS' },
      { key: 'CEKLOK', title: 'CEKLOK/MANJA' },
      { key: 'KENDALA', title: 'KENDALA' }
    ];
    const lines = [area === AREA_ORDER[0] ? 'STO CMI-NJG' : 'STO BTJ-CLL-GNH', formatDateId(reportDate()), ''];
    sections.forEach(section => {
      lines.push(section.title, '================');
      const matches = areaRows.filter(row => textCategory(row) === section.key);
      if (!matches.length) lines.push('Tidak ada data');
      else matches.forEach(row => lines.push(textLine(row, section.key)));
      lines.push('');
    });
    lines.push('======================================');
    return lines.join('\n');
  }

  window.copyV5AreaText = async function(areaIndex) {
    const area = areaIndex === 1 ? AREA_ORDER[0] : AREA_ORDER[1];
    const text = buildAreaText(area);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const box = document.createElement('textarea');
        box.value = text;
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.appendChild(box);
        box.select();
        const ok = document.execCommand('copy');
        box.remove();
        if (!ok) throw new Error('Browser tidak mengizinkan penyalinan teks.');
      }
      alert(`Teks laporan ${area} berhasil disalin. Silakan paste ke WhatsApp.`);
    } catch (error) {
      console.error(error);
      alert('Gagal menyalin teks: ' + error.message);
    }
  };

  window.copyMtdProductivityImage = function() {
    const node = $('mtdProductivityCapture');
    copyNodeAsImage(node, 'Produktivitas Teknisi MTD & Ranking 10 Besar').catch(error => {
      console.error(error);
      alert('Gagal menyalin gambar MTD: ' + error.message);
    });
  };

  document.addEventListener('click', event => {
    if (event.target.closest('#btnCopyMtdProductivityImage')) {
      window.copyMtdProductivityImage();
    }
  });

  window.copyDailyProductivityImage = function() {
    // Hanya matriks Produktivitas PS Harian & MTD yang disalin sebagai satu gambar utuh.
    const node = document.querySelector('.daily-prod-matrix');
    copyNodeAsImage(node, 'Produktivitas PS Harian & MTD').catch(error => {
      console.error(error);
      alert('Belum bisa menyalin gambar produktivitas: ' + error.message);
    });
  };

  document.addEventListener('click', event => {
    if (event.target.closest('#btnCopyDailyProductivityImage')) {
      window.copyDailyProductivityImage();
    }
  });

  window.copyV5AreaImage = function(areaIndex) {
    const node = $(`productivityAreaCapture${areaIndex}`);
    const areaName = areaIndex === 1 ? 'AREA 1 — CMI-NJG' : 'AREA 2 — BTJ-CLL-GNH';
    copyNodeAsImage(node, areaName).catch(error => {
      console.error(error);
      alert('Belum bisa menyalin gambar: ' + error.message);
    });
  };

  window.copyV5ReportImage = type => captureReport(type, 'copy').catch(error => { console.error(error); alert('Gagal menyalin gambar: ' + error.message); });
  window.downloadV5ReportImage = type => captureReport(type, 'download').catch(error => { console.error(error); alert('Gagal membuat PNG: ' + error.message); });

  function loadSheetJS() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (window.__v5SheetJsPromise) return window.__v5SheetJsPromise;
    window.__v5SheetJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      script.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('Library Excel tidak berhasil dimuat.'));
      script.onerror = () => reject(new Error('Gagal memuat library Excel. Periksa koneksi internet.'));
      document.head.appendChild(script);
    });
    return window.__v5SheetJsPromise;
  }

  function exportPerformanceExcel(XLSX) {
    const nsData = rows().filter(isNS);
    const workbook = XLSX.utils.book_new();
    const areaRows = AREA_ORDER.map(area => {
      const m = areaMetrics(nsData, area);
      return {
        AREA: area,
        'Target PS': m.target,
        'PS HI ALL NS': m.psAll,
        'Estimasi PS NS': m.estimasi,
        'RE HI NS': m.reHi,
        'RE Kemarin NS': m.reKemarin,
        'Total WO NS': m.totalWO,
        'PS ODS NS': m.psODS,
        'Kendala NS': m.kendala,
        'Sisa WO NS': m.sisaWO,
        '% PS ODS': m.pctPsODS / 100,
        '% PS/RE': m.pctPsRE / 100,
        'Estimasi PS/RE': m.estimatedPsRE / 100,
        'Pencapaian Target': m.achievement / 100,
        'DEV': m.dev,
        'Jumlah Teknisi': m.technicians,
        'PROD TEKNISI': m.productivity
      };
    });
    const stoRows = STO_ORDER.filter(sto => sto !== 'LAINNYA').map(sto => {
      const m = performanceMetrics(nsData.filter(row => getSto(row) === sto));
      return {
        STO: sto,
        AREA: (STO_AREAS[sto] || '').replace('AREA ', 'AREA '),
        LAYANAN: 'NS',
        'PS HI ALL NS': m.psAll,
        'Estimasi PS NS': m.estimasi,
        'PS ODS NS': m.psODS,
        'RE Kemarin NS': m.reKemarin,
        'RE HI NS': m.reHi,
        'Total WO NS': m.totalWO,
        'Kendala NS': m.kendala,
        'Sisa WO NS': m.sisaWO,
        '% PS ODS': m.pctPsODS / 100,
        '% PS/RE': m.pctPsRE / 100,
        'Estimasi PS/RE': m.estimatedPsRE / 100
      };
    });
    const detailRows = nsData.map(row => {
      const out = {};
      DETAIL_COLUMNS.forEach(col => {
        const field = Array.isArray(row.detailFields) ? row.detailFields.find(item => item.column === col) : null;
        out[`${col} - ${field && field.header || DETAIL_LABELS[col] || col}`] = detailValue(row, col);
      });
      return out;
    });

    const wsArea = XLSX.utils.json_to_sheet(areaRows);
    const wsSto = XLSX.utils.json_to_sheet(stoRows);
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    wsArea['!cols'] = [
      { wch: 24 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 16 },
      { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
      { wch: 16 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 14 }
    ];
    wsSto['!cols'] = Array.from({ length: 14 }, () => ({ wch: 16 }));
    wsDetail['!cols'] = DETAIL_COLUMNS.map(() => ({ wch: 24 }));
    // Format kolom rasio sebagai persen pada Excel.
    [wsArea, wsSto].forEach((ws, index) => {
      Object.keys(ws).forEach(address => {
        if (address[0] === '!') return;
        const cell = ws[address];
        const isPercentColumn = index === 0 ? /^(K|L|M|N)\d+$/.test(address) : /^(L|M|N)\d+$/.test(address);
        if (cell && typeof cell.v === 'number' && isPercentColumn) cell.z = '0.0%';
      });
    });
    wsArea['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, areaRows.length), c: 16 } }) };
    wsSto['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, stoRows.length), c: 13 } }) };
    wsDetail['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, detailRows.length), c: 13 } }) };
    wsArea['!freeze'] = { xSplit: 1, ySplit: 1, topLeftCell: 'B2', activePane: 'bottomRight', state: 'frozen' };
    wsSto['!freeze'] = { xSplit: 1, ySplit: 1, topLeftCell: 'B2', activePane: 'bottomRight', state: 'frozen' };
    XLSX.utils.book_append_sheet(workbook, wsArea, 'Ringkasan Area');
    XLSX.utils.book_append_sheet(workbook, wsSto, 'Rincian STO');
    XLSX.utils.book_append_sheet(workbook, wsDetail, 'Data WO NS');
    const date = ($('filterTanggal') && $('filterTanggal').value) || new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `Performansi_Harian_NS_${date}.xlsx`);
  }

  window.exportV5Report = async function (type) {
    if (type === 'performance') {
      try {
        const XLSX = await loadSheetJS();
        exportPerformanceExcel(XLSX);
      } catch (error) {
        console.error(error);
        alert('Gagal membuat Excel: ' + error.message);
      }
      return;
    }
    // Produktivitas tetap menyediakan CSV seperti sebelumnya.
    const data = rows();
    const output = [['AREA', 'Teknisi', 'Work Zone', 'Jumlah Teknisi', 'Total WO', 'Jam 11 PS', 'Jam 11 Estimasi', 'Jam 11 Kendala', 'Jam 14 PS', 'Jam 14 Estimasi', 'Jam 14 Kendala', 'Jam 16 PS', 'Jam 16 Estimasi', 'Jam 16 Kendala', 'Jam 18 PS', 'Jam 18 Estimasi', 'Jam 18 Kendala', 'Jam 20 PS', 'Jam 20 Estimasi', 'Jam 20 Kendala', 'Total PS', 'Total Estimasi', 'Total Kendala', 'Sisa Order', 'Belum Order', 'PROD']];
    makeTechRecords(data).forEach(record => output.push([
      record.area, record.name, record.zone, record.technicianCount, record.total,
      ...HOUR_BUCKETS.flatMap(hour => [record.hours[hour].ps, record.hours[hour].estimasi, record.hours[hour].kendala]),
      record.ps, record.estimasi, record.kendala, record.sisa, record.belum, record.prod.toFixed(2)
    ]));
    const csv = output.map(line => line.map(value => `"${String(value == null ? '' : value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `monitoring-v5-productivity-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  window.printV5Report = function () { window.print(); };

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.v5-tab').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('.v5-tab').forEach(item => item.classList.toggle('active', item === button));
      document.querySelectorAll('.v5-view').forEach(view => view.classList.toggle('active', view.id === button.dataset.view));
      if (button.dataset.view !== 'monitoringView') renderAll();
      else if (window.map) setTimeout(() => window.map.invalidateSize(), 100);
    }));
    $('filterTanggal') && $('filterTanggal').addEventListener('change', renderAll);
    document.addEventListener('change', event => {
      if (event.target && event.target.id === 'dailyProductivityMonth') {
        productivityMonth = event.target.value;
        productivityStartDate = `${productivityMonth}-01`;
        const [y, m] = productivityMonth.split('-').map(Number);
        productivityEndDate = `${productivityMonth}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
        renderProductivity();
      }
      if (event.target && event.target.id === 'dailyProductivityStart') {
        productivityStartDate = event.target.value;
        if (productivityStartDate && productivityEndDate && productivityStartDate > productivityEndDate) {
          productivityEndDate = productivityStartDate;
        }
        renderProductivity();
      }
      if (event.target && event.target.id === 'dailyProductivityEnd') {
        productivityEndDate = event.target.value;
        if (productivityStartDate && productivityEndDate && productivityEndDate < productivityStartDate) {
          productivityStartDate = productivityEndDate;
        }
        renderProductivity();
      }
    });
  });

  const previousSummary = window.dashboardSummary;
  window.dashboardSummary = function () {
    if (typeof previousSummary === 'function') previousSummary();
    renderAll();
  };
})();
