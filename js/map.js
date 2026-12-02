
/*************************************************
 * PT PUTRA TIMUR JAYA
 * MAP ENGINE V4.1
 *
 * STATUS SUMBER:
 * STATUS BIMA
 * BUKAN STATUS INDIHOME
 *************************************************/

let map;
let markerGroup = L.layerGroup();

const DEFAULT_CENTER = [-6.917464, 107.619123];
const DEFAULT_ZOOM = 11;


// ================================================
// INIT MAP
// ================================================

function initMap() {

    map = L.map("map", {
        zoomControl: true
    }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap",
            maxZoom: 20
        }
    ).addTo(map);

    markerGroup.addTo(map);

}


// ================================================
// HAPUS MARKER
// ================================================

function clearMarkers() {

    markerGroup.clearLayers();

}


// ================================================
// AMBIL STATUS BIMA
// ================================================

function getMonitoringStatus(row) {

    if (!row) return "";

    return String(
        row.status_bima || row.status || ""
    ).trim().toUpperCase();

}


// ================================================
// WARNA STATUS
// ================================================

function getMarkerColor(status) {

    status = String(status || "")
        .trim()
        .toUpperCase();

    // HIJAU
    if (
        status.includes("ACTCOMP") ||
        status.includes("COMPLETED") ||
        status.includes("COMPCWORK")
    ) {
        return "#16A34A";
    }

    // BIRU
    if (status.includes("CONFIG")) {
        return "#2563EB";
    }

    // KUNING
    if (status.includes("OGP")) {
        return "#FACC15";
    }

    // HITAM = STATUS KOSONG
    if (!status) {
        return "#111827";
    }

    // MERAH = KENDALA / STATUS LAINNYA
    return "#DC2626";

}


// ================================================
// WARNA NAMA TEKNISI
// ================================================

function statusColor(status) {

    return getMarkerColor(status);

}


// ================================================
// DRAW MARKER
// ================================================

function drawMarkers() {

    clearMarkers();

    if (!Array.isArray(filteredData)) {
        console.error("filteredData bukan array");
        return;
    }

    filteredData.forEach((row) => {

        if (row.visible === false) return;

        const lat = Number(row.lat);
        const lng = Number(row.lng);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            lat < -90 ||
            lat > 90 ||
            lng < -180 ||
            lng > 180
        ) {
            return;
        }

        const originalIndex =
            monitoringData.indexOf(row);

        if (originalIndex < 0) return;

        // SELALU AMBIL STATUS BIMA
        const status = getMonitoringStatus(row);

        const color = getMarkerColor(status);

        const nama = shortName(row.teknisi);

        const icon = L.divIcon({

            className: "",

            html: `
                <div class="tech-marker">

                    <i
                        class="bi bi-person-workspace helmet"
                        style="color:${color} !important;">
                    </i>

                    <span
                        class="name"
                        style="
                            color:${color} !important;
                            font-weight:700;
                        ">

                        ${nama}

                    </span>

                </div>
            `,

            iconSize: [70, 20],

            iconAnchor: [10, 10]

        });

        const marker = L.marker(
            [lat, lng],
            {
                icon: icon
            }
        );

        marker.addTo(markerGroup);

        marker.on("click", function() {

            showDetail(originalIndex);

        });

    });

}


// ================================================
// DETAIL WO
// ================================================

function showDetail(index) {

    const row = monitoringData[index];

    if (!row) return;

    const status = getMonitoringStatus(row);

    const color = getMarkerColor(status);

    document.getElementById("detailWO").innerHTML = `

        <table class="table">

            <tr>
                <th>WO</th>
                <td>${row.wo || "-"}</td>
            </tr>

            <tr>
                <th>Teknisi</th>
                <td>${row.teknisi || "-"}</td>
            </tr>

            <tr>
                <th>Status BIMA</th>

                <td>
                    <span style="
                        background:${color};
                        color:${status === "OGP" ? "#111827" : "#ffffff"};
                        padding:4px 9px;
                        border-radius:5px;
                        font-weight:bold;
                    ">
                        ${status || "BELUM UPDATE"}
                    </span>
                </td>
            </tr>

            <tr>
                <th>SC</th>
                <td>${row.sc || "-"}</td>
            </tr>

            <tr>
                <th>ODP</th>
                <td>${row.odp || "-"}</td>
            </tr>

            <tr>
                <th>Tanggal</th>
                <td>${row.tanggal || "-"}</td>
            </tr>

            <tr>
                <th>Keterangan</th>
                <td>${row.keterangan || "-"}</td>
            </tr>

            <tr>
                <th>Tikor</th>
                <td>${row.lat}, ${row.lng}</td>
            </tr>

        </table>

    `;

    map.flyTo(
        [Number(row.lat), Number(row.lng)],
        17,
        {
            animate: true,
            duration: 1
        }
    );

}


// ================================================
// ZOOM KE WO
// ================================================

function zoomToWO(index) {

    const row = monitoringData[index];

    if (!row) return;

    const lat = Number(row.lat);
    const lng = Number(row.lng);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
    ) return;

    map.flyTo(
        [lat, lng],
        17
    );

    showDetail(index);

}


// ================================================
// WARNA BADGE STATUS
// ================================================

function markerColor(status) {

    status = String(status || "")
        .trim()
        .toUpperCase();

    if (
        status.includes("ACTCOMP") ||
        status.includes("COMPLETED") ||
        status.includes("COMPCWORK")
    ) {
        return "green";
    }

    if (status.includes("CONFIG")) {
        return "blue";
    }

    if (status.includes("OGP")) {
        return "yellow";
    }

    if (!status) {
        return "black";
    }

    return "red";

}


// ================================================
// NAMA SINGKAT TEKNISI
// ================================================

function shortName(nama) {

    nama = String(nama || "").trim();

    nama = nama.replace(/PTJ\s*/i, "");

    nama = nama.split("&")[0];

    nama = nama.trim();

    return nama.split(/\s+/)[0] || "-";

}


// ================================================
// DEBUG STATUS
// ================================================

function debugStatusMonitoring() {

    console.table(

        monitoringData.map(row => ({

            WO: row.wo,

            Teknisi: row.teknisi,

            StatusBima: row.status_bima,

            Status: row.status,

            Warna: getMarkerColor(
                getMonitoringStatus(row)
            )

        }))

    );

}
