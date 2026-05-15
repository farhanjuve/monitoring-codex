const demoWarehouses = [
  {
    code: "GDG-SBY-01",
    name: "Gudang Surabaya Barat",
    location: "Surabaya",
    verified: true,
    updatedAt: "07 Mei 2026 23:05",
    stock: {
      Urea: [12840, 920, 11920, 760, 12680],
      NPK: [9340, 610, 8730, 420, 9150],
    },
  },
  {
    code: "GDG-SMG-04",
    name: "Gudang Semarang Utara",
    location: "Semarang",
    verified: true,
    updatedAt: "07 Mei 2026 22:58",
    stock: {
      Urea: [10520, 1150, 9370, 980, 10350],
      NPK: [7880, 430, 7450, 360, 7810],
    },
  },
  {
    code: "GDG-MDN-02",
    name: "Gudang Medan Timur",
    location: "Medan",
    verified: false,
    updatedAt: "07 Mei 2026 21:44",
    stock: {
      Urea: [14360, 1310, 13050, 1180, 14230],
      NPK: [10110, 860, 9250, 740, 9990],
    },
  },
  {
    code: "GDG-MKS-03",
    name: "Gudang Makassar",
    location: "Makassar",
    verified: true,
    updatedAt: "07 Mei 2026 23:14",
    stock: {
      Urea: [9740, 580, 9160, 390, 9550],
      NPK: [6850, 510, 6340, 280, 6620],
    },
  },
];

let masterWarehouses = [];
let warehouses = [...demoWarehouses];

let auditItems = [
  ["Mode demo aktif", "Upload MB52 dan zsd_sodo untuk memakai data SAP asli"],
  ["Upload MB52 berhasil", "Admin Regional, 23:12 WIB, 42.180 baris"],
  ["Foto CCTV diperbarui", "Gudang Makassar, 23:09 WIB, 2 foto"],
  ["Kalkulasi stok selesai", "4 gudang, Urea dan NPK, 23:08 WIB"],
];

let selectedFertilizer = "all";
let selectedWarehouseCode = warehouses[0].code;
let cctvPhotos = new Map();
let drillState = {
  level: "province",
  province: "",
  city: "",
};

const mb52RequiredColumns = [
  "Plant",
  "Material",
  "Material Description",
  "Unrestricted",
  "Transit and Transfer",
  "Base Unit of Measure",
  "Name 1",
  "Descr. of Storage Loc.",
];

const soRequiredColumns = [
  "Plant SO",
  "Gudang SO Deskripsi",
  "Kode Gudang",
  "Nomor Material",
  "Deskripsi Material",
  "Outstanding SO",
  "Status SO",
];

const ureaMaterialCodes = new Set(["1000036", "1000031", "100036"]);
const fertilizerTypes = ["Urea", "NPK"];

const formatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 3,
});

const searchInput = document.querySelector("#searchInput");
const stockRows = document.querySelector("#stockRows");
const summaryGrid = document.querySelector("#summaryGrid");
const resultCount = document.querySelector("#resultCount");
const cameraGrid = document.querySelector("#cameraGrid");
const cctvTitle = document.querySelector("#cctvTitle");
const verifiedCount = document.querySelector("#verifiedCount");
const verifiedBar = document.querySelector("#verifiedBar");
const toast = document.querySelector("#toast");
const mb52Input = document.querySelector("#mb52Input");
const soInput = document.querySelector("#soInput");
const cctvInput = document.querySelector("#cctvInput");
const mb52FileLabel = document.querySelector("#mb52FileLabel");
const soFileLabel = document.querySelector("#soFileLabel");
const processBtn = document.querySelector("#processBtn");
const processHint = document.querySelector("#processHint");
const validationPanel = document.querySelector("#validationPanel");
const masterInput = document.querySelector("#masterInput");
const masterFileLabel = document.querySelector("#masterFileLabel");
const drillTitle = document.querySelector("#drillTitle");
const stockHeadRow = document.querySelector("#stockHeadRow");
const backBtn = document.querySelector("#backBtn");
const breadcrumbLabel = document.querySelector("#breadcrumbLabel");

function cleanHeader(value) {
  return value.replace(/^\uFEFF/, "").trim();
}

function normalizeLookupText(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
}

function createEmptyStock() {
  return {
    Urea: [0, 0, 0, 0, 0],
    NPK: [0, 0, 0, 0, 0],
  };
}

function fertilizerFromMaterial(material) {
  const code = String(material || "").trim();
  return ureaMaterialCodes.has(code) ? "Urea" : "NPK";
}

function normalizeDuplicateHeaders(headers) {
  const seen = new Map();
  return headers.map((rawHeader) => {
    const header = cleanHeader(rawHeader);
    const count = seen.get(header) || 0;
    seen.set(header, count + 1);
    return count === 0 ? header : `${header}_${count + 1}`;
  });
}

function parseCsvLine(line, delimiter = ";") {
  const cells = [];
  let value = "";
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const nextChar = line[index + 1];

    if (char === '"' && nextChar === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === delimiter && !insideQuotes) {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  cells.push(value.trim());
  return cells;
}

function parseDelimitedCsv(text, options = {}) {
  const delimiter = options.delimiter || ";";
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [], warnings: ["File kosong."] };
  }

  const rawHeaders = parseCsvLine(lines[0], delimiter);
  const headers = normalizeDuplicateHeaders(rawHeaders);
  const warnings = [];
  const rows = [];

  lines.slice(1).forEach((line, lineIndex) => {
    const cells = parseCsvLine(line, delimiter);
    if (cells.length !== headers.length) {
      warnings.push(
        `Baris ${lineIndex + 2}: jumlah kolom ${cells.length}, seharusnya ${headers.length}.`
      );
    }

    const row = {};
    headers.forEach((header, headerIndex) => {
      row[header] = cells[headerIndex] || "";
    });
    rows.push(row);
  });

  return { headers, rows, warnings };
}

function parseSapNumber(value, warnings, context) {
  const rawValue = String(value || "").trim();
  if (rawValue === "") return 0;

  let normalized = rawValue;
  if (rawValue.includes(",") && rawValue.includes(".")) {
    normalized = rawValue.replace(/\./g, "").replace(",", ".");
  } else if (rawValue.includes(",")) {
    normalized = rawValue.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(rawValue)) {
    normalized = rawValue.replace(/\./g, "");
  }

  const parsed = Number(normalized);

  if (!Number.isFinite(parsed)) {
    warnings.push(`${context}: nilai angka "${rawValue}" tidak valid, dihitung 0.`);
    return 0;
  }

  return parsed;
}

function parseMasterGudang(masterParse) {
  const requiredColumns = ["Nama Gudang", "Kode1", "Kode2", "Kode3", "Kota", "kodekab", "Provinsi"];
  const errors = validateColumns(masterParse.headers, requiredColumns, "Master Gudang");
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }

  return masterParse.rows.map((row, index) => {
    const aliases = [row.Kode1, row.Kode2, row.Kode3]
      .map((code) => String(code || "").trim())
      .filter(Boolean);
    const primaryCode = aliases[0] || `MASTER-${index + 1}`;

    return {
      code: primaryCode,
      aliases,
      name: row["Nama Gudang"].trim() || primaryCode,
      location: row.Kota.trim(),
      city: row.Kota.trim(),
      cityCode: row.kodekab.trim(),
      province: row.Provinsi.trim(),
      verified: false,
      updatedAt: "Master gudang",
      source: {
        mb52Rows: 0,
        soRows: 0,
      },
      stock: createEmptyStock(),
    };
  });
}

function resetWarehouseStock(masterRows) {
  return masterRows.map((warehouse) => ({
    ...warehouse,
    verified: false,
    updatedAt: document.querySelector("#dateInput").value || "Master gudang",
    source: {
      mb52Rows: 0,
      soRows: 0,
    },
    stock: createEmptyStock(),
  }));
}

function validateColumns(headers, requiredColumns, label) {
  const missingColumns = requiredColumns.filter((column) => !headers.includes(column));
  return missingColumns.map((column) => `${label}: kolom wajib "${column}" tidak ditemukan.`);
}

function addToGroup(groups, key, defaults = {}) {
  if (!groups.has(key)) {
    groups.set(key, {
      plant: key,
      code: key,
      name: "",
      location: "",
      stock: {
        Urea: { physical: 0, outstanding: 0, intransit: 0 },
        NPK: { physical: 0, outstanding: 0, intransit: 0 },
      },
      mb52Rows: 0,
      soRows: 0,
      verified: false,
      ...defaults,
    });
  }
  return groups.get(key);
}

function buildSapGroups(mb52Parse, soParse) {
  const warnings = [...mb52Parse.warnings, ...soParse.warnings];
  const groups = new Map();

  mb52Parse.rows.forEach((row, index) => {
    const plant = row.Plant.trim();
    if (!plant) {
      warnings.push(`MB52 baris ${index + 2}: Plant kosong, baris dilewati.`);
      return;
    }

    const group = addToGroup(groups, plant);
    const fertilizer = fertilizerFromMaterial(row.Material);
    group.name = group.name || row["Name 1"].trim() || row["Descr. of Storage Loc."].trim() || plant;
    group.location = group.location || row["Descr. of Storage Loc."].trim() || row["Name 1"].trim();
    group.stock[fertilizer].physical += parseSapNumber(row.Unrestricted, warnings, `MB52 baris ${index + 2} Unrestricted`);
    group.stock[fertilizer].intransit += parseSapNumber(
      row["Transit and Transfer"],
      warnings,
      `MB52 baris ${index + 2} Transit and Transfer`
    );
    group.mb52Rows += 1;
  });

  soParse.rows.forEach((row, index) => {
    const plant = row["Plant SO"].trim();
    if (!plant) {
      warnings.push(`SO baris ${index + 2}: Plant SO kosong, baris dilewati.`);
      return;
    }

    const group = addToGroup(groups, plant);
    const fertilizer = fertilizerFromMaterial(row["Nomor Material"]);
    group.name = row["Gudang SO Deskripsi"].trim() || group.name || plant;
    group.location = row["Kode Gudang"].trim() || group.location || plant;
    group.stock[fertilizer].outstanding += parseSapNumber(
      row["Outstanding SO"],
      warnings,
      `SO baris ${index + 2} Outstanding SO`
    );
    group.soRows += 1;
  });

  return {
    warnings,
    groups,
  };
}

function applySapGroupsToMaster(sapGroups) {
  const sourceMaster = masterWarehouses.length ? resetWarehouseStock(masterWarehouses) : [];
  const aliasMap = new Map();
  const nameMap = new Map();

  sourceMaster.forEach((warehouse) => {
    warehouse.aliases.forEach((alias) => aliasMap.set(alias, warehouse));
    nameMap.set(normalizeLookupText(warehouse.name), warehouse);
  });

  sapGroups.forEach((group, plant) => {
    const stock = {};
    fertilizerTypes.forEach((fertilizer) => {
      const metrics = group.stock[fertilizer];
      const physical = roundMetric(metrics.physical);
      const outstanding = roundMetric(metrics.outstanding);
      const intransit = roundMetric(metrics.intransit);
      const adminWithoutTransit = roundMetric(physical - outstanding);
      const admin = roundMetric(adminWithoutTransit + intransit);
      stock[fertilizer] = [physical, outstanding, adminWithoutTransit, intransit, admin];
    });
    const matchedWarehouse = aliasMap.get(plant) || nameMap.get(normalizeLookupText(group.name));

    if (matchedWarehouse) {
      matchedWarehouse.verified = group.mb52Rows > 0 && group.soRows > 0;
      matchedWarehouse.updatedAt = document.querySelector("#dateInput").value || "Data SAP";
      matchedWarehouse.source = {
        mb52Rows: (matchedWarehouse.source?.mb52Rows || 0) + group.mb52Rows,
        soRows: (matchedWarehouse.source?.soRows || 0) + group.soRows,
      };
      fertilizerTypes.forEach((fertilizer) => {
        matchedWarehouse.stock[fertilizer] = matchedWarehouse.stock[fertilizer].map((value, index) =>
          roundMetric(value + stock[fertilizer][index])
        );
      });
      return;
    }

    sourceMaster.push({
      code: plant,
      aliases: [plant],
      name: group.name || plant,
      location: group.location || "Belum terdaftar",
      city: "BELUM TERDAFTAR",
      cityCode: "",
      province: "BELUM TERDAFTAR",
      verified: false,
      updatedAt: document.querySelector("#dateInput").value || "Data SAP",
      source: {
        mb52Rows: group.mb52Rows,
        soRows: group.soRows,
      },
      stock,
    });
  });

  return sourceMaster;
}

function roundMetric(value) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}.`));
    reader.readAsText(file);
  });
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}.`));
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function parseSapFile(file) {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".csv")) {
    return parseDelimitedCsv(await readFileAsText(file), { delimiter: ";" });
  }

  if (lowerName.endsWith(".xlsx")) {
    return parseXlsxWorkbook(await readFileAsArrayBuffer(file));
  }

  throw new Error(`Format file ${file.name} belum didukung. Gunakan CSV atau XLSX.`);
}

async function parseXlsxWorkbook(buffer) {
  const files = await unzipXlsx(buffer);
  const workbookXml = files.get("xl/workbook.xml");
  if (!workbookXml) throw new Error("Workbook XLSX tidak valid: xl/workbook.xml tidak ditemukan.");

  const workbookDoc = new DOMParser().parseFromString(workbookXml, "application/xml");
  const firstSheet = workbookDoc.querySelector("sheet");
  if (!firstSheet) throw new Error("Workbook XLSX tidak memiliki sheet.");

  const relId = firstSheet.getAttribute("r:id");
  let sheetPath = "xl/worksheets/sheet1.xml";
  const relsXml = files.get("xl/_rels/workbook.xml.rels");
  if (relsXml && relId) {
    const relsDoc = new DOMParser().parseFromString(relsXml, "application/xml");
    const rel = Array.from(relsDoc.querySelectorAll("Relationship")).find((item) => item.getAttribute("Id") === relId);
    const target = rel?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  }

  const sheetXml = files.get(sheetPath);
  if (!sheetXml) throw new Error(`Sheet XLSX tidak ditemukan: ${sheetPath}`);

  const sharedStrings = parseSharedStrings(files.get("xl/sharedStrings.xml") || "");
  const sheetDoc = new DOMParser().parseFromString(sheetXml, "application/xml");
  const matrix = [];

  Array.from(sheetDoc.querySelectorAll("sheetData row")).forEach((rowNode) => {
    const row = [];
    Array.from(rowNode.querySelectorAll("c")).forEach((cellNode) => {
      const ref = cellNode.getAttribute("r") || "";
      const colIndex = ref ? columnRefToIndex(ref.replace(/[0-9]/g, "")) : row.length;
      row[colIndex] = readXlsxCell(cellNode, sharedStrings);
    });
    matrix.push(row.map((cell) => (cell == null ? "" : String(cell).trim())));
  });

  const nonEmptyRows = matrix.filter((row) => row.some((cell) => cell !== ""));
  if (nonEmptyRows.length === 0) return { headers: [], rows: [], warnings: ["Sheet XLSX kosong."] };

  const headers = normalizeDuplicateHeaders(nonEmptyRows[0]);
  const rows = nonEmptyRows.slice(1).map((cells) => {
    const row = {};
    headers.forEach((header, index) => {
      row[header] = cells[index] || "";
    });
    return row;
  });

  return { headers, rows, warnings: [] };
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return Array.from(doc.querySelectorAll("si")).map((item) =>
    Array.from(item.querySelectorAll("t"))
      .map((textNode) => textNode.textContent || "")
      .join("")
  );
}

function readXlsxCell(cellNode, sharedStrings) {
  const type = cellNode.getAttribute("t");
  if (type === "s") {
    const index = Number(cellNode.querySelector("v")?.textContent || 0);
    return sharedStrings[index] || "";
  }
  if (type === "inlineStr") {
    return Array.from(cellNode.querySelectorAll("t"))
      .map((node) => node.textContent || "")
      .join("");
  }
  return cellNode.querySelector("v")?.textContent || "";
}

function columnRefToIndex(columnRef) {
  return columnRef.split("").reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0) - 1;
}

async function unzipXlsx(buffer) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Browser ini belum mendukung pembacaan XLSX lokal. Gunakan Chrome/Edge terbaru atau simpan file sebagai CSV.");
  }

  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const eocdOffset = findEndOfCentralDirectory(bytes);
  if (eocdOffset < 0) throw new Error("File XLSX tidak valid: central directory tidak ditemukan.");

  const centralDirectorySize = view.getUint32(eocdOffset + 12, true);
  const centralDirectoryOffset = view.getUint32(eocdOffset + 16, true);
  const files = new Map();
  let offset = centralDirectoryOffset;
  const decoder = new TextDecoder();

  while (offset < centralDirectoryOffset + centralDirectorySize) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + fileNameLength)).replace(/\\/g, "/");

    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);

    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      const fileBytes = method === 0 ? compressed : await inflateRaw(compressed);
      if (uncompressedSize === 0 || fileBytes.length >= 0) files.set(name, decoder.decode(fileBytes));
    }

    offset += 46 + fileNameLength + extraLength + commentLength;
  }

  return files;
}

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function findEndOfCentralDirectory(bytes) {
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (
      bytes[index] === 0x50 &&
      bytes[index + 1] === 0x4b &&
      bytes[index + 2] === 0x05 &&
      bytes[index + 3] === 0x06
    ) {
      return index;
    }
  }
  return -1;
}

async function loadMasterGudangFromText(text, label = "master-gudang.csv") {
  const masterParse = parseDelimitedCsv(text, { delimiter: ";" });
  masterWarehouses = parseMasterGudang(masterParse);
  await activateMasterGudang(masterWarehouses, label, masterParse.warnings);
}

async function activateMasterGudang(masterRows, label, warnings = []) {
  masterWarehouses = masterRows;
  warehouses = resetWarehouseStock(masterWarehouses);
  selectedWarehouseCode = warehouses[0]?.code || "";
  drillState = { level: "province", province: "", city: "" };
  auditItems = [
    ["Master gudang dimuat", `${label}, ${formatter.format(masterWarehouses.length)} gudang`],
    ["Dashboard wilayah aktif", "Klik provinsi untuk melihat kota/kab, lalu klik kota/kab untuk melihat gudang"],
    ["Data SAP belum diproses", "Tonase akan terisi setelah upload MB52 dan zsd_sodo"],
  ];
  renderAudit();
  renderValidation({
    errors: [],
    warnings,
    stats: {
      mb52File: label,
      soFile: "Belum ada data SAP",
      mb52Rows: masterWarehouses.length,
      soRows: 0,
      warehouses: masterWarehouses.length,
      errors: 0,
    },
  });
  render();
}

async function loadDefaultMasterGudang() {
  if (Array.isArray(window.MASTER_GUDANG_DATA) && window.MASTER_GUDANG_DATA.length > 0) {
    await activateMasterGudang(parseMasterGudang({ headers: Object.keys(window.MASTER_GUDANG_DATA[0]), rows: window.MASTER_GUDANG_DATA }), "master-gudang-data.js");
    showToast("Master gudang dimuat");
    return;
  }

  try {
    const response = await fetch("master-gudang.csv", { cache: "no-store" });
    if (!response.ok) throw new Error("Master gudang lokal tidak ditemukan.");
    await loadMasterGudangFromText(await response.text(), "master-gudang.csv");
    showToast("Master gudang otomatis dimuat");
  } catch (error) {
    showToast("Buka via server lokal atau upload master gudang");
    renderValidation({
      errors: [],
      warnings: [
        "Master gudang belum termuat otomatis. Jika halaman dibuka langsung via file, browser bisa memblokir pembacaan CSV lokal. Gunakan upload Master Gudang atau buka lewat server lokal.",
      ],
    });
  }
}

async function processSapFiles() {
  const mb52File = mb52Input.files[0];
  const soFile = soInput.files[0];

  if (!mb52File || !soFile) {
    showToast("Upload MB52 dan zsd_sodo terlebih dahulu");
    renderValidation({
      errors: ["MB52 dan zsd_sodo wajib dipilih sebelum proses."],
      warnings: [],
    });
    return;
  }

  processBtn.disabled = true;
  processHint.textContent = "Memproses file SAP...";

  try {
    const [mb52Parse, soParse] = await Promise.all([parseSapFile(mb52File), parseSapFile(soFile)]);
    const errors = [
      ...validateColumns(mb52Parse.headers, mb52RequiredColumns, "MB52"),
      ...validateColumns(soParse.headers, soRequiredColumns, "SO Outstanding"),
    ];

    if (errors.length > 0) {
      renderValidation({ errors, warnings: [...mb52Parse.warnings, ...soParse.warnings] });
      showToast("Validasi gagal, cek kolom wajib");
      return;
    }

    const result = buildSapGroups(mb52Parse, soParse);
    warehouses = applySapGroupsToMaster(result.groups);
    selectedWarehouseCode = warehouses[0]?.code || "";
    drillState = { level: "province", province: "", city: "" };
    auditItems = [
      [
        "Kalkulasi stok Urea selesai",
        `${warehouses.length} plant, MB52 ${formatter.format(mb52Parse.rows.length)} baris, SO ${formatter.format(
          soParse.rows.length
        )} baris`,
      ],
      ["Upload MB52 diproses", `${mb52File.name}, ${formatter.format(mb52Parse.rows.length)} baris`],
      ["Upload zsd_sodo diproses", `${soFile.name}, ${formatter.format(soParse.rows.length)} baris`],
      [
        "Join gudang selesai",
        `Kunci kode SAP ke master gudang, ${formatter.format(
          warehouses.filter((warehouse) => warehouse.verified).length
        )} gudang punya MB52 dan SO`,
      ],
    ];

    renderAudit();
    render();
    renderValidation({
      errors: [],
      warnings: result.warnings,
      stats: {
        mb52File: mb52File.name,
        soFile: soFile.name,
        mb52Rows: mb52Parse.rows.length,
        soRows: soParse.rows.length,
        warehouses: warehouses.length,
        errors: 0,
      },
    });
    showToast("File SAP berhasil diproses");
  } catch (error) {
    renderValidation({ errors: [error.message], warnings: [] });
    showToast("Gagal memproses file");
  } finally {
    processBtn.disabled = false;
    processHint.textContent = "Upload MB52 dan zsd_sodo CSV/XLSX untuk mengganti data dummy.";
  }
}

function getRows() {
  const query = searchInput.value.trim().toLowerCase();
  const scopedWarehouses = warehouses.filter((warehouse) => {
    if (selectedFertilizer !== "all" && !warehouse.stock[selectedFertilizer]) return false;
    if (drillState.level === "city" && warehouse.province !== drillState.province) return false;
    if (drillState.level === "warehouse") {
      return warehouse.province === drillState.province && warehouse.city === drillState.city;
    }
    return true;
  });

  const searchedWarehouses = scopedWarehouses.filter((warehouse) => {
    const haystack = [
      warehouse.name,
      warehouse.code,
      warehouse.location,
      warehouse.city,
      warehouse.cityCode,
      warehouse.province,
      ...(warehouse.aliases || []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  if (drillState.level === "province") {
    return aggregateBy(searchedWarehouses, "province", "province");
  }

  if (drillState.level === "city") {
    return aggregateBy(searchedWarehouses, "city", "city");
  }

  return searchedWarehouses
    .map((warehouse) => ({
      type: "warehouse",
      key: warehouse.code,
      label: warehouse.name,
      sublabel: `${warehouse.code} - ${warehouse.city}`,
      count: 1,
      values: metricValues(warehouse),
      warehouse,
    }))
    .sort((a, b) => b.values[4] - a.values[4] || a.label.localeCompare(b.label));
}

function metricValues(warehouse) {
  if (selectedFertilizer !== "all") return warehouse.stock[selectedFertilizer] || [0, 0, 0, 0, 0];
  return Object.values(warehouse.stock).reduce(
    (totals, values) => totals.map((total, index) => total + values[index]),
    [0, 0, 0, 0, 0]
  );
}

function aggregateBy(items, keyName, type) {
  const groups = new Map();
  items.forEach((warehouse) => {
    const key = warehouse[keyName] || "BELUM TERDAFTAR";
    if (!groups.has(key)) {
      groups.set(key, {
        type,
        key,
        label: key,
        sublabel: type === "province" ? "Provinsi" : warehouse.province,
        count: 0,
        values: [0, 0, 0, 0, 0],
      });
    }
    const group = groups.get(key);
    const values = metricValues(warehouse);
    group.count += 1;
    group.values = group.values.map((value, index) => value + values[index]);
  });

  return Array.from(groups.values()).sort((a, b) => b.values[4] - a.values[4] || a.label.localeCompare(b.label));
}

function renderSummary(rows) {
  const labels = [
    ["Stok Fisik", 0],
    ["Outstanding SO", 1],
    ["Admin Tanpa Intransit", 2],
    ["Intransit", 3],
    ["Stok Admin", 4],
  ];

  summaryGrid.innerHTML = labels
    .map(([label, index]) => {
      const total = rows.reduce((sum, row) => sum + row.values[index], 0);
      return `
        <article class="summary-card">
          <span>${label}</span>
          <strong>${formatter.format(roundMetric(total))}</strong>
          <small>Tonase terfilter</small>
        </article>
      `;
    })
    .join("");
}

function renderRows(rows) {
  renderDrillHeader();

  if (rows.length === 0) {
    stockRows.innerHTML = `
      <tr>
        <td colspan="7">Tidak ada gudang yang cocok dengan filter saat ini.</td>
      </tr>
    `;
    resultCount.textContent = "0 gudang";
    return;
  }

  stockRows.innerHTML = rows
    .map((row) => {
      const selected = row.warehouse?.code === selectedWarehouseCode ? "selected" : "";
      const clickHint = row.type === "warehouse" ? "data-code" : "data-drill";
      return `
        <tr class="${selected}" ${clickHint}="${escapeHtml(row.key)}">
          <td>
            <div class="warehouse-cell">
              <strong>${escapeHtml(row.label)}</strong>
              <span>${escapeHtml(row.sublabel)}</span>
            </div>
          </td>
          <td>${row.type === "warehouse" ? renderFertilizerBadge() : `${formatter.format(row.count)} gudang`}</td>
          <td>${formatter.format(roundMetric(row.values[0]))}</td>
          <td>${formatter.format(roundMetric(row.values[1]))}</td>
          <td>${formatter.format(roundMetric(row.values[2]))}</td>
          <td>${formatter.format(roundMetric(row.values[3]))}</td>
          <td><strong>${formatter.format(roundMetric(row.values[4]))}</strong></td>
        </tr>
      `;
    })
    .join("");

  const totalWarehouses = rows.reduce((sum, row) => sum + row.count, 0);
  resultCount.textContent = `${formatter.format(totalWarehouses)} gudang`;

  document.querySelectorAll("tbody tr[data-drill]").forEach((row) => {
    row.addEventListener("click", () => {
      if (drillState.level === "province") {
        drillState = { level: "city", province: row.dataset.drill, city: "" };
      } else if (drillState.level === "city") {
        drillState = { ...drillState, level: "warehouse", city: row.dataset.drill };
      }
      render();
    });
  });

  document.querySelectorAll("tbody tr[data-code]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedWarehouseCode = row.dataset.code;
      render();
    });
  });
}

function renderFertilizerBadge() {
  if (selectedFertilizer === "Urea") return `<span class="fertilizer urea">Urea</span>`;
  if (selectedFertilizer === "NPK") return `<span class="fertilizer npk">NPK</span>`;
  return `<span class="fertilizer">Urea + NPK</span>`;
}

function renderDrillHeader() {
  if (drillState.level === "province") {
    drillTitle.textContent = "Ringkasan per provinsi";
    breadcrumbLabel.textContent = "Provinsi";
    backBtn.disabled = true;
    stockHeadRow.innerHTML = `
      <th>Provinsi</th>
      <th>Gudang</th>
      <th>Stok Fisik</th>
      <th>Outstanding SO</th>
      <th>Admin Tanpa Intransit</th>
      <th>Intransit</th>
      <th>Stok Admin</th>
    `;
  } else if (drillState.level === "city") {
    drillTitle.textContent = `Ringkasan kota/kab di ${drillState.province}`;
    breadcrumbLabel.textContent = `${drillState.province} / Kota-Kab`;
    backBtn.disabled = false;
    stockHeadRow.innerHTML = `
      <th>Kota/Kab</th>
      <th>Gudang</th>
      <th>Stok Fisik</th>
      <th>Outstanding SO</th>
      <th>Admin Tanpa Intransit</th>
      <th>Intransit</th>
      <th>Stok Admin</th>
    `;
  } else {
    drillTitle.textContent = `Daftar gudang di ${drillState.city}`;
    breadcrumbLabel.textContent = `${drillState.province} / ${drillState.city} / Gudang`;
    backBtn.disabled = false;
    stockHeadRow.innerHTML = `
      <th>Gudang</th>
      <th>Pupuk</th>
      <th>Stok Fisik</th>
      <th>Outstanding SO</th>
      <th>Admin Tanpa Intransit</th>
      <th>Intransit</th>
      <th>Stok Admin</th>
    `;
  }
}

function renderCctv() {
  const warehouse = warehouses.find((item) => item.code === selectedWarehouseCode) || warehouses[0];
  if (!warehouse) {
    cctvTitle.textContent = "Foto gudang";
    cameraGrid.innerHTML = "";
    verifiedCount.textContent = "0/0 gudang lengkap";
    verifiedBar.style.width = "0";
    return;
  }

  cctvTitle.textContent = warehouse.name;
  const photos = cctvPhotos.get(warehouse.code) || [];
  cameraGrid.innerHTML = [1, 2]
    .map(
      (camera) => {
        const photo = photos[camera - 1];
        return `
      <figure class="camera-frame ${photo ? "has-image" : ""}">
        ${photo ? `<img src="${photo.dataUrl}" alt="CCTV ${camera} ${escapeHtml(warehouse.name)}" />` : ""}
        <small>CAM ${camera}</small>
        <span>${warehouse.code} - ${photo ? escapeHtml(photo.name) : warehouse.updatedAt}</span>
      </figure>
    `;
      }
    )
    .join("");

  const verified = warehouses.filter((item) => (cctvPhotos.get(item.code) || []).length >= 2).length;
  verifiedCount.textContent = `${verified}/${warehouses.length} gudang punya 2 foto`;
  verifiedBar.style.width = `${warehouses.length ? (verified / warehouses.length) * 100 : 0}%`;
}

function renderAudit() {
  document.querySelector("#auditList").innerHTML = auditItems
    .map(
      ([title, meta]) => `
      <div class="audit-item">
        <span class="audit-dot"></span>
        <div>
          <strong>${title}</strong>
          <span>${meta}</span>
        </div>
      </div>
    `
    )
    .join("");
}

function renderValidation({ errors = [], warnings = [], stats = null }) {
  const visibleWarnings = warnings.slice(0, 6);
  const hiddenWarningCount = Math.max(warnings.length - visibleWarnings.length, 0);

  if (!stats && errors.length === 0 && warnings.length === 0) {
    validationPanel.innerHTML = `<div class="validation-empty">Belum ada file yang diproses.</div>`;
    return;
  }

  validationPanel.innerHTML = `
    ${
      stats
        ? `
      <div class="validation-grid">
        <div class="validation-stat"><span>MB52</span><strong>${formatter.format(stats.mb52Rows)}</strong></div>
        <div class="validation-stat"><span>SO</span><strong>${formatter.format(stats.soRows)}</strong></div>
        <div class="validation-stat"><span>Plant</span><strong>${formatter.format(stats.warehouses)}</strong></div>
        <div class="validation-stat"><span>Error</span><strong>${formatter.format(stats.errors)}</strong></div>
      </div>
      <div class="validation-card">
        <ul class="validation-list">
          <li>MB52: ${escapeHtml(stats.mb52File)}</li>
          <li>zsd_sodo: ${escapeHtml(stats.soFile)}</li>
        </ul>
      </div>
    `
        : ""
    }
    ${
      errors.length
        ? `
      <div class="validation-card">
        <ul class="validation-list">
          ${errors.map((error) => `<li class="error">${escapeHtml(error)}</li>`).join("")}
        </ul>
      </div>
    `
        : ""
    }
    ${
      warnings.length
        ? `
      <div class="validation-card">
        <ul class="validation-list">
          ${visibleWarnings.map((warning) => `<li class="warning">${escapeHtml(warning)}</li>`).join("")}
          ${hiddenWarningCount ? `<li class="warning">${formatter.format(hiddenWarningCount)} warning lain disembunyikan.</li>` : ""}
        </ul>
      </div>
    `
        : ""
    }
  `;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2200);
}

async function downloadPowerPointReport() {
  const reportWarehouses = warehouses.filter((warehouse) => hasReportData(warehouse));
  if (reportWarehouses.length === 0) {
    throw new Error("Belum ada data stok untuk dibuat report");
  }

  const cityGroups = groupReportWarehousesByCity(reportWarehouses);
  const pptxBytes = await buildPowerPoint(cityGroups);
  const date = document.querySelector("#dateInput").value || new Date().toISOString().slice(0, 10);
  downloadBlob(
    new Blob([pptxBytes], {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    }),
    `report-stok-gudang-${date}.pptx`
  );
}

function hasReportData(warehouse) {
  const values = selectedFertilizer === "all" ? metricValues(warehouse) : warehouse.stock[selectedFertilizer] || [];
  const hasStock = values.some((value) => Math.abs(value) > 0);
  const hasCctv = (cctvPhotos.get(warehouse.code) || []).length > 0;
  return hasStock || hasCctv;
}

function groupReportWarehousesByCity(items) {
  const groups = new Map();
  items.forEach((warehouse) => {
    const city = warehouse.city || warehouse.location || "BELUM TERDAFTAR";
    const province = warehouse.province || "BELUM TERDAFTAR";
    const key = `${province}||${city}`;
    if (!groups.has(key)) {
      groups.set(key, { city, province, warehouses: [] });
    }
    groups.get(key).warehouses.push(warehouse);
  });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      warehouses: group.warehouses.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.province.localeCompare(b.province) || a.city.localeCompare(b.city));
}

async function buildPowerPoint(cityGroups) {
  const files = new Map();
  const mediaFiles = [];
  const slideEntries = [];

  addTemplateParts(files);

  for (let index = 0; index < cityGroups.length; index += 1) {
    const slideNumber = index + 1;
    const result = await buildSlideXml(cityGroups[index], slideNumber, mediaFiles);
    files.set(`ppt/slides/slide${slideNumber}.xml`, encodeText(result.xml));
    files.set(`ppt/slides/_rels/slide${slideNumber}.xml.rels`, encodeText(result.rels));
    slideEntries.push(slideNumber);
  }

  mediaFiles.forEach((media) => files.set(media.path, media.bytes));
  files.set("[Content_Types].xml", encodeText(contentTypesXml(slideEntries.length, mediaFiles)));
  files.set("_rels/.rels", encodeText(rootRelsXml()));
  files.set("ppt/presentation.xml", encodeText(presentationXml(slideEntries)));
  files.set("ppt/_rels/presentation.xml.rels", encodeText(presentationRelsXml(slideEntries)));

  return createZip(files);
}

function addTemplateParts(files) {
  const parts = window.PPTX_TEMPLATE_PARTS || {};
  Object.entries(parts).forEach(([path, part]) => {
    files.set(path, part.type === "base64" ? base64ToBytes(part.data) : encodeText(part.data));
  });
}

async function buildSlideXml(cityGroup, slideNumber, mediaFiles) {
  const slideWidth = 13.333;
  const slideHeight = 7.5;
  const margin = 0.32;
  const titleY = 0.18;
  const gridY = 0.82;
  const gridH = slideHeight - gridY - 0.28;
  const gridW = slideWidth - margin * 2;
  const count = cityGroup.warehouses.length;
  const cols = count <= 1 ? 1 : count <= 4 ? 2 : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const gap = 0.08;
  const panelW = (gridW - gap * (cols - 1)) / cols;
  const panelH = (gridH - gap * (rows - 1)) / rows;
  const rels = [];
  const shapes = [
    pptTextBox(slideNumber * 1000 + 1, `${cityGroup.city}`, cityGroup.province, margin, titleY, 8.7, 0.48, 18, true),
    pptTextBox(
      slideNumber * 1000 + 2,
      `Report stok ${selectedFertilizer === "all" ? "Urea + NPK" : selectedFertilizer} | ${formatter.format(count)} gudang`,
      "",
      9.1,
      titleY + 0.05,
      3.9,
      0.34,
      9,
      false
    ),
  ];

  for (let index = 0; index < cityGroup.warehouses.length; index += 1) {
    const warehouse = cityGroup.warehouses[index];
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (panelW + gap);
    const y = gridY + row * (panelH + gap);
    const shapeId = slideNumber * 1000 + 10 + index * 10;
    shapes.push(pptPanel(shapeId, x, y, panelW, panelH));
    shapes.push(pptTextBox(shapeId + 1, warehouse.name, `${warehouse.code} | ${warehouse.city}`, x + 0.08, y + 0.07, panelW - 0.16, 0.34, 8, true));
    shapes.push(pptTextBox(shapeId + 2, reportMetricText(warehouse), "", x + 0.08, y + 0.42, panelW - 0.16, Math.min(0.95, panelH * 0.34), 6.2, false));

    const photos = cctvPhotos.get(warehouse.code) || [];
    const imageY = y + Math.min(1.42, panelH * 0.52);
    const imageH = Math.max(0.34, panelH - (imageY - y) - 0.08);
    const imageW = (panelW - 0.24) / 2;
    for (let camera = 0; camera < 2; camera += 1) {
      const imageX = x + 0.08 + camera * (imageW + 0.08);
      const photo = photos[camera];
      if (photo) {
        const relId = `rId${rels.length + 1}`;
        const media = dataUrlToMedia(photo.dataUrl, mediaFiles.length + 1);
        mediaFiles.push(media);
        rels.push({ id: relId, target: `../media/${media.name}` });
        shapes.push(pptImage(shapeId + 3 + camera, relId, imageX, imageY, imageW, imageH));
      } else {
        shapes.push(pptPlaceholder(shapeId + 3 + camera, `CCTV ${camera + 1}\nbelum ada`, imageX, imageY, imageW, imageH));
      }
    }
  }

  return {
    xml: slideXml(shapes.join("")),
    rels: slideRelsXml(rels),
  };
}

function reportMetricText(warehouse) {
  const types = selectedFertilizer === "all" ? fertilizerTypes : [selectedFertilizer];
  return types
    .map((type) => {
      const values = warehouse.stock[type] || [0, 0, 0, 0, 0];
      return `${type}: Fisik ${compactNumber(values[0])} | SO ${compactNumber(values[1])} | Adm-T ${compactNumber(
        values[2]
      )} | IT ${compactNumber(values[3])} | Adm ${compactNumber(values[4])}`;
    })
    .join("\n");
}

function compactNumber(value) {
  return formatter.format(roundMetric(value || 0));
}

function pptPanel(id, x, y, w, h) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Panel ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${pptXfrm(
    x,
    y,
    w,
    h
  )}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="F8FBF8"/></a:solidFill><a:ln w="6350"><a:solidFill><a:srgbClr val="DCE4DD"/></a:solidFill></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody></p:sp>`;
}

function pptTextBox(id, title, subtitle, x, y, w, h, size, bold) {
  const text = [title, subtitle].filter(Boolean).join("\n");
  const lines = text.split("\n");
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${pptXfrm(
    x,
    y,
    w,
    h
  )}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"/><a:lstStyle/>${lines
    .map(
      (line, index) =>
        `<a:p><a:r><a:rPr lang="id-ID" sz="${Math.round((index === 0 ? size : Math.max(size - 2, 5)) * 100)}"${
          bold && index === 0 ? ' b="1"' : ""
        }><a:solidFill><a:srgbClr val="${index === 0 ? "172018" : "657067"}"/></a:solidFill></a:rPr><a:t>${xmlEscape(
          line
        )}</a:t></a:r></a:p>`
    )
    .join("")}</p:txBody></p:sp>`;
}

function pptPlaceholder(id, text, x, y, w, h) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="CCTV placeholder ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${pptXfrm(
    x,
    y,
    w,
    h
  )}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="EDF2EE"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="DCE4DD"/></a:solidFill></a:ln></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/>${text
    .split("\n")
    .map((line) => `<a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="700"><a:solidFill><a:srgbClr val="657067"/></a:solidFill></a:rPr><a:t>${xmlEscape(line)}</a:t></a:r></a:p>`)
    .join("")}</p:txBody></p:sp>`;
}

function pptImage(id, relId, x, y, w, h) {
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="CCTV ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${pptXfrm(
    x,
    y,
    w,
    h
  )}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}

function pptXfrm(x, y, w, h) {
  return `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
}

function emu(inches) {
  return Math.round(inches * 914400);
}

function slideXml(content) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F5F7F4"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${content}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function slideRelsXml(rels) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLayout" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>${rels
    .map(
      (rel) =>
        `<Relationship Id="${rel.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${rel.target}"/>`
    )
    .join("")}</Relationships>`;
}

function contentTypesXml(slideCount, mediaFiles) {
  const imageDefaults = Array.from(new Set(mediaFiles.map((media) => media.ext)))
    .map((ext) => `<Default Extension="${ext}" ContentType="image/${ext === "jpg" ? "jpeg" : ext}"/>`)
    .join("");
  const layoutOverrides = Array.from(
    { length: 11 },
    (_, index) =>
      `<Override PartName="/ppt/slideLayouts/slideLayout${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>`
  ).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>${imageDefaults}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>${layoutOverrides}<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${Array.from(
    { length: slideCount },
    (_, index) =>
      `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
  ).join("")}</Types>`;
}

function rootRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
}

function presentationXml(slideEntries) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideEntries
    .map((slide, index) => `<p:sldId id="${256 + index}" r:id="rId${10 + index}"/>`)
    .join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>${defaultTextStyleXml()}</p:presentation>`;
}

function presentationRelsXml(slideEntries) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/><Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>${slideEntries
    .map((slide, index) => `<Relationship Id="rId${10 + index}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${slide}.xml"/>`)
    .join("")}</Relationships>`;
}

function defaultTextStyleXml() {
  return `<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr><a:lvl2pPr marL="457200" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl2pPr><a:lvl3pPr marL="914400" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl3pPr></p:defaultTextStyle>`;
}

function slideMasterXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`;
}

function slideMasterRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`;
}

function slideLayoutXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
}

function slideLayoutRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
}

function themeXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Stok Pupuk"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:srgbClr val="172018"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="102316"/></a:dk2><a:lt2><a:srgbClr val="F5F7F4"/></a:lt2><a:accent1><a:srgbClr val="257143"/></a:accent1><a:accent2><a:srgbClr val="2563EB"/></a:accent2><a:accent3><a:srgbClr val="B7791F"/></a:accent3><a:accent4><a:srgbClr val="657067"/></a:accent4><a:accent5><a:srgbClr val="DCE4DD"/></a:accent5><a:accent6><a:srgbClr val="EDF2EE"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="657067"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

function dataUrlToMedia(dataUrl, index) {
  const [meta, payload] = dataUrl.split(",");
  const mime = (meta.match(/data:(.*?);base64/) || [])[1] || "image/jpeg";
  const ext = mime.includes("png") ? "png" : "jpg";
  const bytes = base64ToBytes(payload || "");
  const name = `cctv-${index}.${ext}`;
  return { name, ext, path: `ppt/media/${name}`, bytes };
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function encodeText(text) {
  return new TextEncoder().encode(text);
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function createZip(files) {
  const entries = [];
  const chunks = [];
  let offset = 0;

  files.forEach((data, name) => {
    const nameBytes = encodeText(name);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    chunks.push(local, data);
    entries.push({ nameBytes, crc, size: data.length, offset });
    offset += local.length + data.length;
  });

  const centralStart = offset;
  entries.forEach((entry) => {
    const central = new Uint8Array(46 + entry.nameBytes.length);
    const view = new DataView(central.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, 0, true);
    view.setUint32(16, entry.crc, true);
    view.setUint32(20, entry.size, true);
    view.setUint32(24, entry.size, true);
    view.setUint16(28, entry.nameBytes.length, true);
    view.setUint32(42, entry.offset, true);
    central.set(entry.nameBytes, 46);
    chunks.push(central);
    offset += central.length;
  });

  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, offset - centralStart, true);
  view.setUint32(16, centralStart, true);
  chunks.push(end);
  return new Blob(chunks);
}

function crc32(bytes) {
  let crc = -1;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[index]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let c = index;
    for (let bit = 0; bit < 8; bit += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[index] = c >>> 0;
  }
  return table;
})();

function render() {
  const rows = getRows();
  renderSummary(rows);
  renderRows(rows);
  renderCctv();
}

document.querySelectorAll("[data-fertilizer]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-fertilizer]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    selectedFertilizer = button.dataset.fertilizer;
    render();
  });
});

mb52Input.addEventListener("change", () => {
  mb52FileLabel.textContent = mb52Input.files[0]?.name || "Tarik file stok fisik CSV/XLSX atau pilih dari komputer";
  if (mb52Input.files[0]) showToast("File MB52 masuk antrean validasi");
});

soInput.addEventListener("change", () => {
  soFileLabel.textContent = soInput.files[0]?.name || "Tarik file outstanding SO CSV/XLSX atau pilih dari komputer";
  if (soInput.files[0]) showToast("File zsd_sodo masuk antrean validasi");
});

cctvInput.addEventListener("change", async () => {
  const warehouse = warehouses.find((item) => item.code === selectedWarehouseCode);
  const files = Array.from(cctvInput.files || []).slice(0, 2);
  if (!warehouse || files.length === 0) return;

  const photos = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      mimeType: file.type || "image/jpeg",
      dataUrl: await readFileAsDataUrl(file),
    }))
  );
  cctvPhotos.set(warehouse.code, photos);
  cctvInput.value = "";
  renderCctv();
  showToast(`${photos.length} foto CCTV disimpan untuk ${warehouse.name}`);
});

processBtn.addEventListener("click", processSapFiles);
backBtn.addEventListener("click", () => {
  if (drillState.level === "warehouse") {
    drillState = { level: "city", province: drillState.province, city: "" };
  } else if (drillState.level === "city") {
    drillState = { level: "province", province: "", city: "" };
  }
  render();
});
masterInput.addEventListener("change", async () => {
  const file = masterInput.files[0];
  if (!file) return;
  masterFileLabel.textContent = file.name;
  try {
    await loadMasterGudangFromText(await readFileAsText(file), file.name);
    showToast("Master gudang berhasil dimuat");
  } catch (error) {
    renderValidation({ errors: [error.message], warnings: [] });
    showToast("Master gudang gagal dimuat");
  }
});
searchInput.addEventListener("input", render);
document.querySelector("#dateInput").addEventListener("change", () => {
  showToast("Dashboard diperbarui untuk tanggal pilihan");
});
document.querySelector("#exportBtn").addEventListener("click", async () => {
  try {
    await downloadPowerPointReport();
    showToast("PowerPoint report berhasil dibuat");
  } catch (error) {
    showToast(error.message || "Gagal membuat PowerPoint");
  }
});
document.querySelector("#zoomBtn").addEventListener("click", () => {
  showToast("Mode zoom CCTV dibuka untuk gudang terpilih");
});

renderAudit();
renderValidation({});
render();
loadDefaultMasterGudang();
