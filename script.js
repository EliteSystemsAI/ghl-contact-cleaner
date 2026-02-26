document.addEventListener("DOMContentLoaded", () => {
    // --- Elements ---
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("csv-file");
    const uploadSection = document.getElementById("upload-section");
    const mappingSection = document.getElementById("mapping-section");
    const mappingContainer = document.getElementById("mapping-container");
    const exportBtn = document.getElementById("export-btn");
    const resetBtn = document.getElementById("reset-btn");

    // --- State ---
    let parsedData = [];
    let fileHeaders = [];
    let inputFileName = "formatted_contacts.csv";

    // Required required fields exactly as seen in the GHL Sample File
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

    // --- Event Listeners for Upload ---
    dropZone.addEventListener("click", () => fileInput.click());

    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
    });

    dropZone.addEventListener("dragleave", () => {
        dropZone.classList.remove("dragover");
    });

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    fileInput.addEventListener("change", (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0]);
        }
    });

    resetBtn.addEventListener("click", () => {
        parsedData = [];
        fileHeaders = [];
        fileInput.value = "";
        uploadSection.classList.remove("hidden");
        mappingSection.classList.add("hidden");
    });

    exportBtn.addEventListener("click", exportData);

    // --- Core Functions ---
    function handleFile(file) {
        if (!file.name.endsWith(".csv")) {
            alert("Please upload a valid CSV file.");
            return;
        }

        inputFileName = file.name.replace(".csv", "_GHL_Formatted.csv");

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: function(results) {
                if(results.errors.length && !results.data.length) {
                    alert("Error parsing CSV. Please check the file format.");
                    console.error(results.errors);
                    return;
                }
                
                parsedData = results.data;
                fileHeaders = results.meta.fields || [];

                if (fileHeaders.length === 0) {
                    alert("No columns found in the CSV.");
                    return;
                }

                generateMappingUI();
            }
        });
    }

    function generateMappingUI() {
        mappingContainer.innerHTML = "";

        GHL_FIELDS.forEach(ghlField => {
            const row = document.createElement("div");
            row.className = "mapping-row";

            // Left side: GHL Target Field
            const ghlDiv = document.createElement("div");
            ghlDiv.className = "ghl-field";
            
            // Add an icon or just styled text
            ghlDiv.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg> <span>${ghlField}</span>`;

            // Arrow separator
            const sepDiv = document.createElement("div");
            sepDiv.className = "mapping-separator";
            sepDiv.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;

            // Right side: CSV Source Dropdown
            const csvDiv = document.createElement("div");
            csvDiv.className = "csv-field";
            
            const select = document.createElement("select");
            select.dataset.ghlRef = ghlField;
            
            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "-- Map to column --";
            select.appendChild(defaultOption);

            fileHeaders.forEach(header => {
                const option = document.createElement("option");
                option.value = header;
                option.textContent = header;
                select.appendChild(option);
            });

            // Smart auto-mapping heuristic
            const autoMatch = findBestMatch(ghlField, fileHeaders);
            if (autoMatch) {
                select.value = autoMatch;
                select.style.borderColor = "rgba(59, 130, 246, 0.5)"; // highlight mapped
            } else {
                 select.style.borderColor = "rgba(239, 68, 68, 0.5)"; // highlight unmapped
            }

            // Update styling on change
            select.addEventListener("change", (e) => {
                if (e.target.value === "") {
                    e.target.style.borderColor = "rgba(239, 68, 68, 0.5)";
                } else {
                    e.target.style.borderColor = "rgba(59, 130, 246, 0.5)";
                }
            });

            csvDiv.appendChild(select);

            row.appendChild(ghlDiv);
            row.appendChild(sepDiv);
            row.appendChild(csvDiv);
            
            mappingContainer.appendChild(row);
        });

        // Toggle sections
        uploadSection.classList.add("hidden");
        mappingSection.classList.remove("hidden");
    }

    function findBestMatch(ghlField, headers) {
        const targetClean = ghlField.toLowerCase().replace(/[^a-z0-9]/g, "");
        
        for (let header of headers) {
            const headerClean = header.toLowerCase().replace(/[^a-z0-9]/g, "");
            
            // Exact match
            if (targetClean === headerClean) return header;
            
            // Common variations
            if (targetClean === "firstname" && headerClean.includes("first")) return header;
            if (targetClean === "lastname" && headerClean.includes("last")) return header;
            if (targetClean === "phone" && (headerClean.includes("phone") || headerClean.includes("mobile"))) return header;
            if (targetClean === "email" && headerClean.includes("mail")) return header;
            if (targetClean === "notes" && headerClean.includes("comment")) return header;
        }
        return null;
    }

    function exportData() {
        const selects = document.querySelectorAll("#mapping-container select");
        const mapConfig = {}; // e.g. { "First Name": "First_Name_In_CSV" }
        
        selects.forEach(select => {
            const ghlField = select.dataset.ghlRef;
            const mappedHeader = select.value;
            mapConfig[ghlField] = mappedHeader; // can be empty string
        });

        // Build new dataset
        const formattedData = parsedData.map(row => {
            const newRow = {};
            GHL_FIELDS.forEach(ghlField => {
                const sourceField = mapConfig[ghlField];
                newRow[ghlField] = sourceField ? (row[sourceField] || "") : "";
            });
            return newRow;
        });

        // Convert back to CSV
        const csvString = Papa.unparse(formattedData);

        // Download trigger
        const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement("a");
        a.href = url;
        a.download = inputFileName;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
});
