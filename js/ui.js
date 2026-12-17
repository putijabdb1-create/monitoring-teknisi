
/*************************************************
 * PT PUTRA TIMUR JAYA
 * MONITORING TEKNISI V3.1 FINAL
 * UI ENGINE
 *
 * STATUS UTAMA:
 * STATUS BIMA
 *************************************************/


//=======================================
// AMBIL STATUS BIMA
//=======================================

function getBimaStatus(row){

    if(!row) return "";

    // Prioritaskan STATUS BIMA.
    // Jika property tersedia tetapi kosong,
    // jangan mengambil kolom Status INDIHOME.

    if(
        Object.prototype.hasOwnProperty.call(
            row,
            "status_bima"
        )
    ){

        return String(
            row.status_bima || ""
        ).trim().toUpperCase();

    }

    // Kompatibilitas dengan API versi lama
    return String(
        row.status || ""
    ).trim().toUpperCase();

}


//=======================================
// KATEGORI KENDALA
//=======================================

function isKendalaStatus(status){

    status = String(status || "")
        .trim()
        .toUpperCase();

    const kendalaList = [

        "WORKFAIL",
        "SEND SURVEY",
        "RESCHEDULE",
        "KENDALA",
        "GAGAL",
        "FAILED",
        "REJECT",
        "CANCEL",
        "COMWORK"

    ];

    return kendalaList.some(item =>
        status.includes(item)
    );

}


//=======================================
// KATEGORI COMPLETED
//=======================================

function isCompletedStatus(status){

    status = String(status || "")
        .trim()
        .toUpperCase();

    return (

        status.includes("COMPLETED") ||

        status.includes("ACTCOMP") ||

        status.includes("COMPCWORK")

    );

}


//=======================================
// HITUNG DASHBOARD
//=======================================

function dashboardSummary(){

    document.getElementById("totalWO").innerHTML =
        filteredData.length;

    let completed = 0;

    let config = 0;

    let ogp = 0;

    let kendala = 0;

    const teknisi = new Set();

    filteredData.forEach(row => {

        if(row.teknisi){

            teknisi.add(row.teknisi);

        }

        const status = getBimaStatus(row);

        if(isCompletedStatus(status)){

            completed++;

        }

        else if(status.includes("CONFIG")){

            config++;

        }

        else if(status.includes("OGP")){

            ogp++;

        }

        else if(isKendalaStatus(status)){

            kendala++;

        }

    });

    document.getElementById("completed").innerHTML =
        completed;

    document.getElementById("config").innerHTML =
        config;

    document.getElementById("ogp").innerHTML =
        ogp;

    document.getElementById("kendala").innerHTML =
        kendala;

    document.getElementById("teknisiAktif").innerHTML =
        teknisi.size;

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

                    ${row.wo || "-"}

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

    let color = "#111827";

    let textColor = "#FFFFFF";

    // HIJAU
    if(isCompletedStatus(status)){

        color = "#16A34A";

    }

    // BIRU
    else if(status.includes("CONFIG")){

        color = "#2563EB";

    }

    // KUNING
    else if(status.includes("OGP")){

        color = "#FACC15";

        textColor = "#111827";

    }

    // MERAH
    else if(isKendalaStatus(status)){

        color = "#DC2626";

    }

    // HITAM
    // STARWORK / KOSONG / STATUS BELUM DIKENALI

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

            ${status}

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

            STATUS_BIMA: getBimaStatus(row),

            WARNA: statusBadge(row)

        }))

    );

}
