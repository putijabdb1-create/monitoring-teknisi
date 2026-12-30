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
  // PRODUKTIVITAS BERDASARKAN POIN PS
  // Hanya teknisi/team dengan nama diawali PTJ.
  // Poin layanan: HSI/NS/PDA/VULA/WMS = 1; MO/ORBIT = 0,25.
  // Poin team dibagi rata ke jumlah nama yang dipisahkan tanda &.
  // ------------------------------------------------------------
  const SERVICE_POINTS = {
    HSI: 1, NS: 1, PDA: 1, VULA: 1, WMS: 1,
    MO: 0.25, ORBIT: 0.25
  };

  function productivityDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    }
    const raw = String(value == null ? '' : value).trim();
    if (!raw) return null;
    let match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    match = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  const dateKey = date => date ? `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` : '';
  const displayDate = key => {
    const d = productivityDate(key);
    return d ? d.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }) : key;
  };
  const pointFmt = value => Number(value || 0).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function getServicePoints(row) {
    const service = norm(serviceLabel(row)).replace(/\s+/g, ' ');
    return Object.prototype.hasOwnProperty.call(SERVICE_POINTS, service) ? SERVICE_POINTS[service] : 0;
  }

  function getTeamMembers(rawName) {
    return String(rawName || '').trim().split('&').map((name, index) => {
      let clean = name.trim();
      if (index > 0) clean = clean.replace(/^PTJ\s*/i, '');
      return clean;
    }).filter(Boolean);
  }

  function renderProductivity() {
    const target = $('productivityReport');
    if (!target) return;

    const source = (typeof monitoringData !== 'undefined' && Array.isArray(monitoringData)) ? monitoringData : rows();
    const now = new Date();
    const monthDefault = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;

    // Pertahankan pilihan bulan saat render ulang/filter berubah.
    const currentMonth = $('productivityMonth') ? $('productivityMonth').value : monthDefault;
    const monthValue = /^\d{4}-\d{2}$/.test(currentMonth) ? currentMonth : monthDefault;

    const eligible = source.filter(row => {
      const teamName = String(row.teknisi || '').trim();
      return /^PTJ\b/i.test(teamName) && getProgress(row) === 'PS' && getServicePoints(row) > 0;
    });

    const monthRows = eligible.map(row => {
      const date = productivityDate(row.tanggal);
      return { row, date, key: dateKey(date), points: getServicePoints(row), team: String(row.teknisi || '').trim(), members: getTeamMembers(row.teknisi) };
    }).filter(item => item.date && item.key.slice(0,7) === monthValue && item.members.length);

    const byPerson = new Map();
    const byDay = new Map();
    let totalWO = 0;
    let totalPoints = 0;

    monthRows.forEach(item => {
      const share = item.points / item.members.length;
      totalWO++;
      totalPoints += item.points;
      item.members.forEach(member => {
        const person = member.replace(/^PTJ\s*/i, '').trim();
        if (!person) return;
        const key = person.toUpperCase();
        if (!byPerson.has(key)) byPerson.set(key, { name: person, points: 0, woShare: 0, services: {} });
        const p = byPerson.get(key);
        p.points += share;
        p.woShare += 1 / item.members.length;
        const service = norm(serviceLabel(item.row));
        p.services[service] = (p.services[service] || 0) + share;

        const dayKey = item.key;
        if (!byDay.has(dayKey)) byDay.set(dayKey, new Map());
        const dayMap = byDay.get(dayKey);
        if (!dayMap.has(key)) dayMap.set(key, { name: person, points: 0, woShare: 0 });
        const d = dayMap.get(key);
        d.points += share;
        d.woShare += 1 / item.members.length;
      });
    });

    const people = [...byPerson.values()].sort((a,b) => b.points-a.points || a.name.localeCompare(b.name));
    const days = [...byDay.keys()].sort();
    const monthPoints = people.reduce((sum, p) => sum + p.points, 0);
    const uniquePeople = people.length;
    const avg = uniquePeople ? monthPoints / uniquePeople : 0;

    const monthLabel = new Date(Number(monthValue.slice(0,4)), Number(monthValue.slice(5,7))-1, 1)
      .toLocaleDateString('id-ID', { month:'long', year:'numeric' });

    const personRows = people.map((p, index) => `
      <tr>
        <td class="prod-rank">${index+1}</td>
        <td><b>${safe(p.name)}</b></td>
        <td class="prod-number">${pointFmt(p.woShare)}</td>
        <td class="prod-score">${pointFmt(p.points)}</td>
        <td>${Object.entries(p.services).sort((a,b)=>b[1]-a[1]).map(([service,points])=>`<span class="prod-service">${safe(service)} · ${pointFmt(points)}</span>`).join(' ')}</td>
      </tr>`).join('');

    const dailyRows = days.map(day => {
      const map = byDay.get(day);
      const list = [...map.values()].sort((a,b)=>b.points-a.points || a.name.localeCompare(b.name));
      const totalDay = list.reduce((sum,p)=>sum+p.points,0);
      return `<tr class="prod-day-row"><td colspan="4"><i class="bi bi-calendar3"></i> ${safe(displayDate(day))}</td><td class="prod-score">${pointFmt(totalDay)} poin</td></tr>` +
        list.map(p=>`<tr><td></td><td>${safe(p.name)}</td><td class="prod-number">${pointFmt(p.woShare)}</td><td class="prod-score">${pointFmt(p.points)}</td><td><span class="prod-mini-bar"><i style="width:${Math.min(100, totalDay ? p.points/totalDay*100 : 0)}%"></i></span></td></tr>`).join('');
    }).join('');

    const css = `
      <style>
        .prod-v2{color:#172b4d}
        .prod-v2 .prod-hero{background:linear-gradient(120deg,#102d52,#155e91);color:#fff;border-radius:14px;padding:20px 22px;margin-bottom:15px;display:flex;align-items:center;justify-content:space-between;gap:15px;flex-wrap:wrap;box-shadow:0 8px 22px rgba(15,45,80,.14)}
        .prod-v2 .prod-hero h2{font-size:20px;font-weight:800;margin:0 0 5px;letter-spacing:.2px}
        .prod-v2 .prod-hero p{margin:0;color:#dbeafe;font-size:12px}
        .prod-v2 .prod-month{background:#fff;color:#163454;border:1px solid #cbd5e1;border-radius:8px;padding:8px 11px;font-weight:700}
        .prod-v2 .prod-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}
        .prod-v2 .prod-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:11px;padding:14px 16px;box-shadow:0 3px 12px rgba(15,23,42,.04);border-top:3px solid #2563eb}
        .prod-v2 .prod-kpi small{display:block;color:#64748b;font-size:10px;font-weight:800;letter-spacing:.6px;text-transform:uppercase}
        .prod-v2 .prod-kpi strong{display:block;font-size:25px;line-height:1.3;color:#102d52;margin-top:4px}
        .prod-v2 .prod-kpi em{font-size:11px;color:#64748b;font-style:normal}
        .prod-v2 .prod-panel{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:14px 0;box-shadow:0 3px 12px rgba(15,23,42,.035)}
        .prod-v2 .prod-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}
        .prod-v2 .prod-panel-head h3{font-size:15px;font-weight:800;margin:0;color:#173b63}
        .prod-v2 .prod-panel-head span{font-size:11px;color:#64748b}
        .prod-v2 .prod-table-wrap{overflow:auto}
        .prod-v2 table{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;min-width:620px}
        .prod-v2 th{background:#edf4fb;color:#23476b;font-size:10px;text-transform:uppercase;letter-spacing:.35px;padding:10px;border-bottom:1px solid #d8e3ef;white-space:nowrap}
        .prod-v2 td{padding:10px;border-bottom:1px solid #edf1f5;vertical-align:middle}
        .prod-v2 tbody tr:hover{background:#f8fbff}
        .prod-v2 .prod-rank{color:#64748b;font-weight:800;width:42px}
        .prod-v2 .prod-number{text-align:center;font-variant-numeric:tabular-nums}
        .prod-v2 .prod-score{font-weight:800;color:#087443;font-variant-numeric:tabular-nums}
        .prod-v2 .prod-service{display:inline-block;background:#eff6ff;color:#1d4ed8;border-radius:5px;padding:3px 6px;margin:2px;font-size:10px;font-weight:700}
        .prod-v2 .prod-day-row td{background:#eaf2fb;color:#173b63;font-weight:800;border-bottom:1px solid #d5e2ef}
        .prod-v2 .prod-mini-bar{display:block;height:7px;background:#e8eef5;border-radius:20px;overflow:hidden;min-width:70px}
        .prod-v2 .prod-mini-bar i{display:block;height:100%;background:linear-gradient(90deg,#2563eb,#16a34a);border-radius:20px}
        .prod-v2 .prod-note{font-size:11px;color:#64748b;line-height:1.6;margin-top:12px;padding:11px 13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px}
        .prod-v2 .prod-empty{text-align:center;color:#64748b;padding:25px!important}
        @media(max-width:800px){.prod-v2 .prod-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.prod-v2 .prod-hero h2{font-size:17px}}
        @media(max-width:480px){.prod-v2 .prod-kpis{grid-template-columns:1fr 1fr}.prod-v2 .prod-kpi{padding:10px}.prod-v2 .prod-kpi strong{font-size:20px}}
      </style>`;

    target.innerHTML = `${css}<div class="prod-v2">
      <div class="prod-hero">
        <div><h2><i class="bi bi-bar-chart-line-fill"></i> PRODUKTIVITAS TEKNISI</h2><p>Perhitungan poin pekerjaan PS • Alokasi poin dibagi rata per anggota tim</p></div>
        <label class="d-flex align-items-center gap-2 small fw-bold">PERIODE <input id="productivityMonth" class="prod-month" type="month" value="${safe(monthValue)}"></label>
      </div>
      <div class="prod-kpis">
        <div class="prod-kpi"><small>Total WO PS</small><strong>${totalWO}</strong><em>WO PS yang memenuhi kategori poin</em></div>
        <div class="prod-kpi"><small>Total Poin Tim</small><strong>${pointFmt(totalPoints)}</strong><em>Akumulasi poin seluruh WO PS</em></div>
        <div class="prod-kpi"><small>Jumlah Teknisi</small><strong>${uniquePeople}</strong><em>Anggota individu dari tim PTJ</em></div>
        <div class="prod-kpi"><small>Rata-rata Poin / Teknisi</small><strong>${pointFmt(avg)}</strong><em>MTD bulan ${safe(monthLabel)}</em></div>
      </div>
      <div class="prod-panel">
        <div class="prod-panel-head"><h3><i class="bi bi-trophy-fill text-warning"></i> Produktivitas MTD per Teknisi</h3><span>Urutan berdasarkan total poin tertinggi</span></div>
        <div class="prod-table-wrap"><table><thead><tr><th>Rank</th><th>Nama Teknisi</th><th>Alokasi WO</th><th>Total Poin MTD</th><th>Rincian Poin Layanan</th></tr></thead><tbody>${personRows || '<tr><td colspan="5" class="prod-empty">Belum ada WO PS PTJ pada bulan ini.</td></tr>'}</tbody></table></div>
      </div>
      <div class="prod-panel">
        <div class="prod-panel-head"><h3><i class="bi bi-calendar-week"></i> Produktivitas Harian per Teknisi</h3><span>Rincian poin PS setiap tanggal</span></div>
        <div class="prod-table-wrap"><table><thead><tr><th>Tanggal</th><th>Nama Teknisi</th><th>Alokasi WO</th><th>Poin Harian</th><th>Proporsi Poin Hari Itu</th></tr></thead><tbody>${dailyRows || '<tr><td colspan="5" class="prod-empty">Belum ada data produktivitas harian pada periode ini.</td></tr>'}</tbody></table></div>
      </div>
      <div class="prod-note"><b>Ketentuan perhitungan:</b> hanya WO dengan STATUS PROGRES (AV) = PS dan nama teknisi diawali PTJ yang dihitung. HSI, NS, PDA, VULA, WMS = 1 poin/WO; MO dan ORBIT = 0,25 poin/WO. Poin setiap WO dibagi rata ke anggota tim yang dipisahkan tanda &amp;. Contoh: 3 WO NS oleh PTJ ENJANG &amp; WAWAN = 3 poin tim ÷ 2 orang = 1,5 poin per orang. WO non-PTJ dan layanan di luar daftar poin tidak dihitung. Tanggal diambil dari field tanggal pada data WO.</div>
    </div>`;

    $('productivityMonth').addEventListener('change', renderProductivity);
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
  });

  const previousSummary = window.dashboardSummary;
  window.dashboardSummary = function () {
    if (typeof previousSummary === 'function') previousSummary();
    renderAll();
  };
})();
