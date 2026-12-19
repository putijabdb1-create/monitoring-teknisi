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
  // PERFORMANSI HARIAN
  // Menggunakan STATUS AF untuk monitoring. Field RE/NS/ODS tidak
  // diisi dari asumsi karena belum tersedia dalam payload backend.
  // ------------------------------------------------------------
  function renderPerformance() {
    const data = rows();
    const completed = count(data, isDone);
    const config = count(data, isConfig);
    const ogp = count(data, isOgp);
    const kendala = count(data, isBad);
    const blank = count(data, isBlank);
    const remaining = count(data, isLeft);
    const totalTarget = Object.values(TARGETS).reduce((a, b) => a + b, 0);

    const stoBody = STO_ORDER.map(sto => {
      const group = data.filter(row => getSto(row) === sto);
      if (!group.length && sto === 'LAINNYA') return '';
      const target = TARGETS[sto] || 0;
      const ps = count(group, isDone);
      return `<tr><td class="sto-cell">${safe(sto)}</td><td>${group.length}</td><td class="num-done">${ps}</td><td>${count(group, isConfig)}</td><td>${count(group, isOgp)}</td><td>${count(group, isBad)}</td><td>${count(group, isLeft)}</td><td>${target || '—'}</td><td class="pct-cell">${target ? fmtPct(pct(ps, target)) : '—'}</td><td>${target ? progressBar(ps, target) : '—'}</td></tr>`;
    }).join('');

    const table = `<div class="report-panel report-panel-wide"><div class="report-panel-title"><h3>Rekap Performansi per STO</h3><span>Target PS harian</span></div><div class="report-table-wrap"><table class="report-table report-performance-table"><thead><tr><th>STO</th><th>Total WO</th><th>PS / Completed</th><th>Config</th><th>OGP</th><th>Kendala</th><th>Sisa WO*</th><th>Target PS</th><th>Achievement</th><th>Progress</th></tr></thead><tbody>${stoBody || '<tr><td colspan="10">Belum ada data pada filter ini.</td></tr>'}</tbody><tfoot><tr><th>TOTAL</th><th>${data.length}</th><th>${completed}</th><th>${config}</th><th>${ogp}</th><th>${kendala}</th><th>${remaining}</th><th>${totalTarget}</th><th>${fmtPct(pct(completed, totalTarget))}</th><th>${progressBar(completed, totalTarget)}</th></tr></tfoot></table></div><p class="report-footnote">*Sisa WO mengikuti definisi operasional: status kosong + OGP. PS/Completed dihitung dari ACTCOMP + COMPLETED pada STATUS AF.</p></div>`;

    const statusRows = [
      ['Completed (ACTCOMP + COMPLETED)', completed],
      ['Config + Tarik DC', config],
      ['OGP', ogp],
      ['Kendala', kendala],
      ['Status kosong', blank],
      ['Sisa WO (kosong + OGP)', remaining]
    ].map(([label, value]) => `<tr><td>${safe(label)}</td><td><b>${value}</b></td></tr>`).join('');

    const hourlyCount = count(data, row => String(row.statusProgres || '').trim() !== '');
    const dataNote = `<div class="report-panel report-data-note"><h3>Kelengkapan sumber data</h3><p>Status monitoring dihitung dari kolom AF. Progres per jam pada dashboard produktivitas dihitung dari JAM AU dan STATUS AV.</p><p>Data RE Kemarin, RE HI, PS ODS, DEV, serta klasifikasi NS/RE belum ditambahkan ke perhitungan karena definisi kolom dan rumusnya belum dikonfirmasi. Data progres AV terisi pada ${hourlyCount} dari ${data.length} baris WO yang sedang difilter.</p></div>`;

    const targetKpis = `<div class="report-kpis">${kpi('Total WO', data.length)}${kpi('PS / Completed', completed)}${kpi('Config', config)}${kpi('Kendala', kendala)}${kpi('Sisa WO', remaining, 'Status kosong + OGP')}</div>`;
    const lower = `<div class="report-lower-grid"><div class="report-panel"><h3>Komposisi Status</h3><table class="report-table"><thead><tr><th>Kategori</th><th>Jumlah</th></tr></thead><tbody>${statusRows}</tbody></table></div>${dataNote}</div>`;

    const target = $('performanceReport');
    if (target) target.innerHTML = `<div class="report-capture" id="performanceCapture">${reportHeader('PENGAWALAN PERFORMANSI HARIAN', 'Monitoring WO, pencapaian PS, dan target STO')}${targetKpis}${table}${lower}<div class="capture-footer">Sumber: Spreadsheet operasional BACILU • STATUS monitoring AF • Progres teknisi AU/AV</div></div>`;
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
      target.innerHTML = `<div class="report-capture productivity-capture" id="productivityCapture">${reportHeader('PRODUKTIVITAS TEKNISI PER JAM', 'Rekap progres teknisi berdasarkan jam update operasional AU dan status progres AV')}<div class="report-kpis">${kpi('Kelompok Teknisi', records.length)}${kpi('Total WO', data.length)}${kpi('PS', allPs)}${kpi('Estimasi PS', allEstimate)}${kpi('Kendala', allKendala)}${kpi('Sisa Order', allSisa)}${kpi('Belum Order', allBelum)}</div><div class="report-panel report-panel-wide"><div class="report-panel-title"><h3>Rekap Produktivitas per Teknisi dan Jam</h3><span>Jam 11 • 14 • 16 • 18 • 20</span></div>${reportSections || '<p class="report-muted">Belum ada data pada filter ini.</p>'}</div>${note}<div class="capture-footer">Sumber: Spreadsheet operasional BACILU • Jam AU • Status progres AV • Status monitoring AF tetap terpisah</div></div>`;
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

  window.exportV5Report = function (type) {
    const data = rows();
    let output;
    if (type === 'productivity') {
      output = [['AREA', 'Teknisi', 'Work Zone', 'Jumlah Teknisi', 'Total WO', 'Jam 11 PS', 'Jam 11 Estimasi', 'Jam 11 Kendala', 'Jam 14 PS', 'Jam 14 Estimasi', 'Jam 14 Kendala', 'Jam 16 PS', 'Jam 16 Estimasi', 'Jam 16 Kendala', 'Jam 18 PS', 'Jam 18 Estimasi', 'Jam 18 Kendala', 'Jam 20 PS', 'Jam 20 Estimasi', 'Jam 20 Kendala', 'Total PS', 'Total Estimasi', 'Total Kendala', 'Sisa Order', 'Belum Order', 'PROD']];
      makeTechRecords(data).forEach(record => output.push([
        record.area, record.name, record.zone, record.technicianCount, record.total,
        ...HOUR_BUCKETS.flatMap(hour => [record.hours[hour].ps, record.hours[hour].estimasi, record.hours[hour].kendala]),
        record.ps, record.estimasi, record.kendala, record.sisa, record.belum, record.prod.toFixed(2)
      ]));
    } else {
      output = [['WO', 'SC', 'Tanggal', 'Work Zone', 'Teknisi', 'STATUS AF', 'JAM AU', 'STATUS AV', 'STATUS UPDATE']];
      data.forEach(row => output.push([row.wo, row.sc, row.tanggal, row.workzone, row.teknisi, mainStatus(row), row.jam, row.statusProgres, row.statusUpdate]));
    }
    const csv = output.map(line => line.map(value => `"${String(value == null ? '' : value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `monitoring-v5-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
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
