document.addEventListener("DOMContentLoaded", () => {

    // ── Elements ──
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("csv-file");
    const uploadSection = document.getElementById("upload-section");
    const mappingSection = document.getElementById("mapping-section");
    const mappingContainer = document.getElementById("mapping-container");
    const exportBtn = document.getElementById("export-btn");
    const resetBtn = document.getElementById("reset-btn");
    const fileInfoEl = document.getElementById("file-info");
    const stepsRow = document.getElementById("steps-row");

    // ── State ──
    let parsedData = [];
    let fileHeaders = [];
    let exportFileName = "formatted_contacts.csv";

    // GHL required output columns (matches the GHL sample file exactly)
    const GHL_FIELDS = [
        "Phone",
        "Email",
        "First Name",
        "Last Name",
        "Business Name",
        "Source",
        "Additional Emails",
        "Additional Phones",
        "Notes",
        "Tags"
    ];

    // ── Drag & Drop / File Picker ──
    dropZone.addEventListener("click", () => fileInput.click());

    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
    });

    ["dragleave", "dragend"].forEach(evt =>
        dropZone.addEventListener(evt, () => dropZone.classList.remove("dragover"))
    );

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
        const file = e.dataTransfer.files[0];
        if (file) handleFile(file);
    });

    fileInput.addEventListener("change", (e) => {
        if (e.target.files[0]) handleFile(e.target.files[0]);
    });

    resetBtn.addEventListener("click", reset);
    exportBtn.addEventListener("click", exportData);

    // ── Core logic ──

    function handleFile(file) {
        if (!file.name.toLowerCase().endsWith(".csv")) {
            showError("Please upload a .csv file.");
            return;
        }

        exportFileName = file.name.replace(/\.csv$/i, "_GHL_Formatted.csv");

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                if (!results.data.length) {
                    showError("The CSV appears to be empty.");
                    return;
                }

                parsedData = results.data;
                fileHeaders = results.meta.fields || [];

                if (!fileHeaders.length) {
                    showError("No columns detected in this file.");
                    return;
                }

                // Show file metadata
                fileInfoEl.textContent = `${parsedData.length.toLocaleString()} rows · ${fileHeaders.length} columns`;

                generateMappingUI();
            },
            error: () => showError("Failed to parse the CSV. Please check the file.")
        });
    }

    function generateMappingUI() {
        mappingContainer.innerHTML = "";

        GHL_FIELDS.forEach(ghlField => {
            const row = document.createElement("div");
            row.className = "mapping-row";

            // Left: GHL target label
            const ghlDiv = document.createElement("div");
            ghlDiv.className = "ghl-field";
            ghlDiv.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                <span>${ghlField}</span>`;

            // Arrow
            const sepDiv = document.createElement("div");
            sepDiv.className = "mapping-separator";
            sepDiv.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;

            // Right: CSV column dropdown
            const csvDiv = document.createElement("div");
            csvDiv.className = "csv-field";

            const select = document.createElement("select");
            select.dataset.ghlRef = ghlField;

            const defaultOpt = document.createElement("option");
            defaultOpt.value = "";
            defaultOpt.textContent = "— Not mapped —";
            select.appendChild(defaultOpt);

            fileHeaders.forEach(header => {
                const opt = document.createElement("option");
                opt.value = header;
                opt.textContent = header;
                select.appendChild(opt);
            });

            const autoMatch = findBestMatch(ghlField, fileHeaders);
            if (autoMatch) {
                select.value = autoMatch;
                select.classList.add("matched");
            } else {
                select.classList.add("unmatched");
            }

            select.addEventListener("change", (e) => {
                e.target.classList.remove("matched", "unmatched");
                e.target.classList.add(e.target.value ? "matched" : "unmatched");
            });

            csvDiv.appendChild(select);
            row.append(ghlDiv, sepDiv, csvDiv);
            mappingContainer.appendChild(row);
        });

        // Transition screens
        uploadSection.classList.add("hidden");
        stepsRow && stepsRow.classList.add("hidden");
        mappingSection.classList.remove("hidden");
    }

    function findBestMatch(ghlField, headers) {
        const clean = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
        const target = clean(ghlField);

        // Exact
        const exact = headers.find(h => clean(h) === target);
        if (exact) return exact;

        // Fuzzy keyword rules
        const rules = {
            "firstname": h => h.includes("first"),
            "lastname": h => h.includes("last") || h.includes("surname"),
            "phone": h => h.includes("phone") || h.includes("mobile") || h.includes("number"),
            "email": h => h.includes("email") || h.includes("mail"),
            "notes": h => h.includes("note") || h.includes("comment") || h.includes("question"),
            "tags": h => h.includes("tag"),
            "businessname": h => h.includes("business") || h.includes("company") || h.includes("org"),
            "source": h => h.includes("source") || h.includes("origin") || h.includes("referral"),
            "additionalemails": h => h.includes("additional") && h.includes("email"),
            "additionalphones": h => h.includes("additional") && (h.includes("phone") || h.includes("mobile")),
        };

        const rule = rules[target];
        if (rule) {
            const match = headers.find(h => rule(clean(h)));
            if (match) return match;
        }

        return null;
    }

    function exportData() {
        const selects = mappingContainer.querySelectorAll("select");
        const fieldMap = {};
        selects.forEach(s => {
            fieldMap[s.dataset.ghlRef] = s.value;
        });

        // Normalise phone numbers to +61 format (Australian)
        const normalisePhone = (raw) => {
            if (!raw) return "";
            // Strip whitespace, dashes, brackets
            let p = raw.replace(/[\s\-().]/g, "");
            // Remove leading zeros: 04xx → +614xx
            if (/^0[0-9]/.test(p)) p = "+61" + p.slice(1);
            // Prefix 61 without + 
            if (/^61[0-9]/.test(p)) p = "+" + p;
            return p;
        };

        const formatted = parsedData.map(row => {
            const newRow = {};
            GHL_FIELDS.forEach(field => {
                const src = fieldMap[field];
                let val = src ? (row[src] || "").trim() : "";

                // Clean phone fields
                if (field === "Phone" || field === "Additional Phones") {
                    val = normalisePhone(val);
                }

                newRow[field] = val;
            });
            return newRow;
        });

        const csv = Papa.unparse(formatted);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), {
            href: url, download: exportFileName, style: "display:none"
        });
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function reset() {
        parsedData = []; fileHeaders = [];
        fileInput.value = "";
        mappingSection.classList.add("hidden");
        uploadSection.classList.remove("hidden");
        stepsRow && stepsRow.classList.remove("hidden");
    }

    function showError(msg) {
        alert(`⚠️ ${msg}`);
    }
});
