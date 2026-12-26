
/*************************************************
 * PT PUTRA TIMUR JAYA
 * MONITORING TEKNISI V3.1 FINAL
 * MAP ENGINE
 *
 * STATUS UTAMA:
 * STATUS AF
 *************************************************/


//=======================================
// MAP CONFIG
//=======================================

let map;

let markerGroup = L.layerGroup();

const DEFAULT_CENTER = [-6.917464, 107.619123];

const DEFAULT_ZOOM = 11;


//=======================================
// INIT MAP
//=======================================

function initMap(){

    map = L.map("map",{

        zoomControl:true

    }).setView(

        DEFAULT_CENTER,

        DEFAULT_ZOOM

    );

    L.tileLayer(

        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",

        {

            attribution:"&copy; OpenStreetMap",

            maxZoom:20

        }

    ).addTo(map);

    markerGroup.addTo(map);

}


//=======================================
// STATUS ENGINE FINAL - SUMBER KOLOM AF
//=======================================

function getBimaStatus(row){

    if(!row) return "";

    // Backend mengirim row.status dari kolom AF.
    // Alias status_bima hanya untuk kompatibilitas lama.
    const value = Object.prototype.hasOwnProperty.call(row, "status")
        ? row.status
        : row.status_bima;

    return String(value || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");
}

function getStatusCategory(status){

    status = String(status || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");

    if(!status) return "BLANK";

    if(status === "ACTCOMP") return "ACTCOMP";

    if(status.startsWith("COMPLETED")) return "COMPLETED";

    if(status === "CONFIG") return "CONFIG";

    if(status === "TARIK DC") return "TARIK DC";

    if(status === "CP RNA") return "CP RNA";

    if(status === "OGP") return "OGP";

    if(status === "SUDAH TARIK") return "SUDAH TARIK";

    return "KENDALA";
}

function getStatusColor(status){

    const category = getStatusCategory(status);

    const colors = {
        ACTCOMP: "#2563EB",       // Biru
        COMPLETED: "#16A34A",     // Hijau
        CONFIG: "#2563EB",        // Biru
        "TARIK DC": "#2563EB",    // Biru
        "CP RNA": "#FACC15",      // Kuning
        OGP: "#6B7280",         // Abu-abu
        "SUDAH TARIK": "#6B7280", // Abu-abu
        BLANK: "#111827",         // Hitam
        KENDALA: "#DC2626"        // Merah
    };

    return colors[category];
}

function isCompletedStatus(status){

    const category = getStatusCategory(status);

    return category === "ACTCOMP" ||
           category === "COMPLETED";
}

function isKendalaStatus(status){

    return getStatusCategory(status) === "KENDALA";
}

//=======================================
// WARNA MARKER
//=======================================

function getMarkerColor(status){
    return getStatusColor(status);
}

function statusColor(status){
    return getStatusColor(status);
}

//=======================================
// HAPUS MARKER
//=======================================

function clearMarkers(){

    markerGroup.clearLayers();

}


//=======================================
// DRAW MARKER
//=======================================

function drawMarkers(){

    clearMarkers();

    if(!Array.isArray(filteredData)){

        console.error("filteredData bukan array");

        return;

    }

    filteredData.forEach(row=>{

        if(row.visible === false) return;

        // Koordinat kosong/null tidak boleh berubah menjadi 0,0.
        if(row.lat === null || row.lat === undefined || row.lat === "" ||
           row.lng === null || row.lng === undefined || row.lng === ""){
            return;
        }

        const lat = Number(row.lat);

        const lng = Number(row.lng);


        // VALIDASI KOORDINAT

        if(

            !Number.isFinite(lat) ||

            !Number.isFinite(lng) ||

            lat < -90 ||

            lat > 90 ||

            lng < -180 ||

            lng > 180

        ){

            return;

        }


        const originalIndex =

            monitoringData.indexOf(row);

        if(originalIndex < 0) return;


        // STATUS AF

        const status = getBimaStatus(row);

        const color = getMarkerColor(status);


        // NAMA TEKNISI

        const nama = shortName(row.teknisi);


        // ICON TETAP SAMA
        // HANYA WARNA YANG BERUBAH

        const icon = L.divIcon({

            className:"",

            html:`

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

            iconSize:[70,20],

            iconAnchor:[10,10]

        });


        const marker = L.marker(

            [lat,lng],

            {

                icon:icon

            }

        );


        marker.addTo(markerGroup);


        marker.on("click",function(){

            showDetail(originalIndex);

        });

    });

}


//=======================================
// DETAIL WO
//=======================================

function showDetail(index, focusMap = true){

    const row = monitoringData[index];

    if(!row) return;


    const status = getBimaStatus(row);

    const color = getMarkerColor(status);


    const textColor =
        getStatusCategory(status) === "CP RNA"
        ? "#111827"
        : "#FFFFFF";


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

                <th>Layanan</th>

                <td>${row.layanan || "-"}</td>

            </tr>

            <tr>

                <th>Status</th>

                <td>

                    <span style="

                        background:${color};

                        color:${textColor};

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


    // Klik WO dari daftar hanya membuka detail; tidak memaksa peta berpindah.
    if(!focusMap) return;

    if(row.lat === null || row.lat === undefined || row.lat === "" ||
       row.lng === null || row.lng === undefined || row.lng === ""){
        return;
    }

    const lat = Number(row.lat);
    const lng = Number(row.lng);

    if(
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 &&
        lng >= -180 && lng <= 180
    ){
        map.flyTo(
            [lat, lng],
            17,
            {
                animate:true,
                duration:1
            }
        );
    }

}


//=======================================
// ZOOM KE WO
//=======================================

function zoomToWO(index){

    const row = monitoringData[index];

    if(!row) return;

    if(row.lat === null || row.lat === undefined || row.lat === "" ||
       row.lng === null || row.lng === undefined || row.lng === ""){
        showDetail(index);
        return;
    }

    const lat = Number(row.lat);

    const lng = Number(row.lng);

    if(

        !Number.isFinite(lat) ||

        !Number.isFinite(lng)

    ) return;


    map.flyTo(

        [lat,lng],

        17

    );

    showDetail(index);

}


//=======================================
// BADGE COLOR
//=======================================

function markerColor(status){

    return getMarkerColor(status);

}


//=======================================
// NAMA SINGKAT TEKNISI
//=======================================

function shortName(nama){

    nama = String(nama || "").trim();

    nama = nama.replace(/PTJ\s*/i,"");

    nama = nama.split("&")[0];

    nama = nama.trim();

    return nama.split(/\s+/)[0] || "-";

}


//=======================================
// DEBUG STATUS MAP
//=======================================

function debugStatusMap(){

    console.table(

        monitoringData.map(row=>({

            WO:row.wo,

            Teknisi:row.teknisi,

            StatusAF:getBimaStatus(row),

            Warna:getMarkerColor(

                getBimaStatus(row)

            ),

            Latitude:row.lat,

            Longitude:row.lng

        }))

    );

}
