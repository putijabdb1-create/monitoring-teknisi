
/*************************************************
 * PT PUTRA TIMUR JAYA
 * MONITORING TEKNISI V3.1 FINAL
 * UI ENGINE
 *
 * STATUS UTAMA:
 * STATUS AF
 *************************************************/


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
        OGP: "#6B7280",          // Abu-abu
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
// HITUNG DASHBOARD
//=======================================

function dashboardSummary(){

    const data = Array.isArray(filteredData) ? filteredData : [];

    let completed = 0;
    let config = 0;
    let ogp = 0;
    let kendala = 0;

    const teknisi = new Set();

    data.forEach(row => {

        const status = getBimaStatus(row);
        const category = getStatusCategory(status);

        if(row.teknisi && String(row.teknisi).trim()){
            teknisi.add(String(row.teknisi).trim());
        }

        // Completed = ACTCOMP + COMPLETED
        if(category === "ACTCOMP" || category === "COMPLETED"){
            completed++;
        }

        // Config = CONFIG + TARIK DC
        else if(category === "CONFIG" || category === "TARIK DC"){
            config++;
        }

        else if(category === "OGP"){
            ogp++;
        }

        // Kendala = semua status yang dikategorikan merah.
        // CP RNA, OGP, SUDAH TARIK, BLANK tidak dihitung kendala.
        else if(category === "KENDALA"){
            kendala++;
        }

    });

    const setText = (id, value) => {
        const el = document.getElementById(id);
        if(el) el.textContent = value;
    };

    setText("totalWO", data.length);
    setText("completed", completed);
    setText("config", config);
    setText("ogp", ogp);
    setText("kendala", kendala);
    setText("teknisiAktif", teknisi.size);
}

//=======================================
// LIST TEKNISI
// GROUP BY TEKNISI
//=======================================

function buildWOList(){

    const list = document.getElementById("woList");

    let teknisiGroup = {};

    filteredData.forEach((row,index)=>{

        const nama = row.teknisi || "TANPA NAMA";

        if(!teknisiGroup[nama]){

            teknisiGroup[nama] = [];

        }

        row.index = monitoringData.indexOf(row);

        teknisiGroup[nama].push(row);

    });

    let html = "";

    Object.keys(teknisiGroup).forEach((namaTeknisi,i)=>{

        const dataWO = teknisiGroup[namaTeknisi];

        html += `

        <div class="wo-card">

            <div

                style="
                    cursor:pointer;
                    display:flex;
                    justify-content:space-between;
                    align-items:center;
                "

                onclick="toggleGroup(${i})">

                <div>

                    <div class="wo-title">

                        👷 ${namaTeknisi}

                    </div>

                    <small>

                        ${dataWO.length} WO

                    </small>

                </div>

                <div>

                    ▼

                </div>

            </div>

            <div
                id="group${i}"
                style="margin-top:10px;"
            >

        `;

        dataWO.forEach(row=>{

            html += `

            <div

                style="
                    display:flex;
                    justify-content:space-between;
                    align-items:center;
                    margin:6px 0;
                    gap:5px;
                ">

                <label>

                    <input

                        type="checkbox"

                        ${row.visible !== false ? "checked" : ""}

                        onchange="toggleWO(${row.index},this.checked)"
                    >

                    <button
                        type="button"
                        onclick="showDetail(${row.index}, false)"
                        style="
                            border:0;
                            background:transparent;
                            color:#1d4ed8;
                            font-weight:600;
                            padding:2px 4px;
                            text-align:left;
                            cursor:pointer;
                            text-decoration:underline;
                        "
                        title="Klik untuk melihat detail WO">
                        ${row.wo || "-"}
                    </button>

                </label>

                ${statusBadge(row)}

            </div>

            `;

        });

        html += `

            </div>

        </div>

        `;

    });

    list.innerHTML = html;

}


//=======================================
// WARNA STATUS BADGE
//=======================================

function statusBadge(row){

    const status = getBimaStatus(row);
    const category = getStatusCategory(status);
    const color = getStatusColor(status);
    const textColor = category === "CP RNA" ? "#111827" : "#FFFFFF";

    return `
        <span
            style="
                color:${textColor};
                background:${color};
                padding:4px 10px;
                border-radius:8px;
                font-size:12px;
                display:inline-block;
                white-space:nowrap;
            ">
            ${status || "BLANK"}
        </span>
    `;
}

//=======================================
// CHECKLIST WO
//=======================================

function toggleWO(index,checked){

    if(!monitoringData[index]) return;

    monitoringData[index].visible = checked;

    applyFilter();

}


//=======================================
// EXPAND / COLLAPSE
//=======================================

function toggleGroup(id){

    const div = document.getElementById("group"+id);

    if(!div) return;

    if(div.style.display === "none"){

        div.style.display = "block";

    }

    else{

        div.style.display = "none";

    }

}


//=======================================
// DEBUG STATUS
//=======================================

function debugStatusUI(){

    console.table(

        filteredData.map(row=>({

            WO: row.wo,

            Teknisi: row.teknisi,

            STATUS_AF: getBimaStatus(row),

            WARNA: statusBadge(row)
        }))

    );

}
