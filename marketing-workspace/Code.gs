/**
 * WORKING SPACE — Google Sheets backend
 *
 * Run setup() once from the Apps Script editor before deploying as a Web App.
 * The script creates a Google Spreadsheet and stores its ID in Script Properties.
 */

const APP_CONFIG = {
  spreadsheetProperty: 'SPREADSHEET_ID',
  adminPasswordProperties: {
    'Nazzar Arobbi': 'ADMIN_PASSWORD_HASH_NAZZAR',
    'Silvi Qotrun Nada': 'ADMIN_PASSWORD_HASH_SILVI'
  },
  ordersSheet: 'Work Orders',
  activitySheet: 'Activity Log',
  partnershipsSheet: 'Partnerships',
  partnershipLogSheet: 'Partnership Log',
  mouFolderProperty: 'MOU_FOLDER_ID',
  logoFolderProperty: 'PARTNER_LOGO_FOLDER_ID',
  members: ['Nazzar Arobbi', 'Silvi Qotrun Nada'],
  statuses: ['submitted', 'in_progress', 'pending_validation', 'revision', 'done']
};

const ORDER_HEADERS = [
  'id', 'createdAt', 'requester', 'requesterTeam', 'title', 'category',
  'description', 'assignee', 'priority', 'deadline', 'referenceUrl',
  'outputUrl', 'status', 'updatedAt', 'startedAt', 'submittedValidationAt',
  'completedAt', 'validationNote', 'clientName'
];

const ACTIVITY_HEADERS = [
  'id', 'workOrderId', 'timestamp', 'actor', 'action',
  'fromStatus', 'toStatus', 'note'
];

const PARTNERSHIP_HEADERS = [
  'id', 'partnerName', 'party1', 'party2', 'mouNumber', 'startDate',
  'endDate', 'periodLabel', 'status', 'driveUrl', 'driveFileId',
  'driveFileName', 'notes', 'createdAt', 'updatedAt',
  'logoUrl', 'logoFileId', 'logoFileName'
];

const PARTNERSHIP_LOG_HEADERS = [
  'id', 'partnershipId', 'timestamp', 'actor', 'action', 'detail'
];

const INITIAL_PARTNERSHIPS = [
  ['PRODIA', 'Sampai 2026'],
  ['Vector Billiard', 'Sampai 2026'],
  ['Telkomsel', 'Sampai Januari 2027'],
  ['Widodo Dental', 'Sampai 2026'],
  ['Tiga Putra', 'Sampai 2026'],
  ['Sima Lab', 'Sampai 2026'],
  ['Natasha', 'Sampai 2026'],
  ['Larisa', 'Sampai 2026'],
  ['Bri Medika', 'Sampai 2026'],
  ['UB FKH', 'Sampai 2026'],
  ['UM FIP', 'Sampai 2026'],
  ['UM FEB', 'Sampai 2026'],
  ['UM FIK', 'Sampai 2026'],
  ['UM FS', 'Sampai 2026'],
  ['UNMER', 'Sampai 2026'],
  ['Univ Machung', 'Sampai 2026'],
  ['Sekolah Internasional Charis', 'Sampai 2026'],
  ['Dinas Perhutanan Malang', 'Sampai 2026'],
  ['Grab Office', 'Sampai 2026'],
  ['GunGun Sport', 'Sampai 2026'],
  ['Rank Sport', 'Sampai 2026'],
  ['Klinik Ori Skin', 'Sampai 2026'],
  ['Klinik Navagreen', 'Sampai 2026'],
  ['Klinik Havenlight', 'Sampai 2026'],
  ['Hotel Atria', 'Sampai 2026'],
  ['Hotel Grand Mercure', 'Sampai 2026'],
  ['Washinc', 'Sampai 2026'],
  ['Malang Sehat 87', 'Sampai 2026']
];

/**
 * Run this after installing the script. Existing spreadsheet data is preserved.
 * Separate admin passwords are generated only when they have not been configured.
 */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let spreadsheetId = props.getProperty(APP_CONFIG.spreadsheetProperty);
  let spreadsheet;

  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    spreadsheet = SpreadsheetApp.create('Working Space Database');
    spreadsheetId = spreadsheet.getId();
    props.setProperty(APP_CONFIG.spreadsheetProperty, spreadsheetId);
  }

  spreadsheet.rename('Working Space Database');
  const orders = ensureSheet_(spreadsheet, APP_CONFIG.ordersSheet, ORDER_HEADERS);
  const activity = ensureSheet_(spreadsheet, APP_CONFIG.activitySheet, ACTIVITY_HEADERS);
  const partnerships = ensureSheet_(spreadsheet, APP_CONFIG.partnershipsSheet, PARTNERSHIP_HEADERS);
  const partnershipLog = ensureSheet_(spreadsheet, APP_CONFIG.partnershipLogSheet, PARTNERSHIP_LOG_HEADERS);
  seedPartnerships_(partnerships);
  styleSheet_(orders, ORDER_HEADERS.length);
  styleSheet_(activity, ACTIVITY_HEADERS.length);
  styleSheet_(partnerships, PARTNERSHIP_HEADERS.length);
  styleSheet_(partnershipLog, PARTNERSHIP_LOG_HEADERS.length);
  const mouFolder = getOrCreateMouFolder_();
  const logoFolder = getOrCreatePartnerLogoFolder_();

  const generatedPasswords = initializeAdminPasswords_(props);

  const info = {
    spreadsheetUrl: spreadsheet.getUrl(),
    spreadsheetId: spreadsheetId,
    generatedAdminPasswords: generatedPasswords,
    mouFolderUrl: mouFolder.getUrl(),
    logoFolderUrl: logoFolder.getUrl(),
    message: 'Setup selesai. Data spreadsheet lama tetap dipertahankan. Password admin disimpan terpisah untuk Nazzar dan Silvi.'
  };
  Logger.log('=== WORKING SPACE SETUP ===');
  Logger.log('Spreadsheet URL: ' + info.spreadsheetUrl);
  Object.keys(generatedPasswords).forEach(actor => Logger.log('Password Admin ' + actor + ': ' + generatedPasswords[actor]));
  if (!Object.keys(generatedPasswords).length) Logger.log('Password admin sudah pernah dibuat. Gunakan resetAdminPasswords() jika perlu membuat password baru.');
  Logger.log(info.message);
  return info;
}

/** JSONP read endpoint for the static GitHub Pages frontend. */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const callback = String(params.callback || '');
  try {
    const action = String(params.action || 'list');
    if (action === 'health') {
      return output_(callback, { ok: true, message: 'Working Space API is running.' });
    }
    if (action === 'auth') {
      const actor = cleanText_(params.actor, 80);
      const authenticated = isValidAdminPassword_(params.adminPassword, actor);
      return output_(callback, { ok: true, authenticated: authenticated });
    }
    if (action !== 'list') {
      return output_(callback, { ok: false, message: 'Action tidak dikenal.' });
    }
    const orders = readObjects_(getSheet_(APP_CONFIG.ordersSheet), ORDER_HEADERS);
    const logs = readObjects_(getSheet_(APP_CONFIG.activitySheet), ACTIVITY_HEADERS);
    const allPartnerships = readObjects_(getSheet_(APP_CONFIG.partnershipsSheet), PARTNERSHIP_HEADERS);
    const fullAccess = isValidAdminPassword_(params.adminPassword, params.actor);
    const partnerships = fullAccess ? allPartnerships : allPartnerships.map(item => ({
      id: item.id, partnerName: item.partnerName, party1: item.party1, party2: item.party2,
      periodLabel: item.periodLabel, endDate: item.endDate, status: item.status, logoUrl: item.logoUrl
    }));
    const partnershipLogs = fullAccess ? readObjects_(getSheet_(APP_CONFIG.partnershipLogSheet), PARTNERSHIP_LOG_HEADERS) : [];
    return output_(callback, { ok: true, authenticated: fullAccess, orders: orders, logs: logs, partnerships: partnerships, partnershipLogs: partnershipLogs });
  } catch (error) {
    return output_(callback, { ok: false, message: error.message || 'Terjadi kesalahan server.' });
  }
}

/** Write endpoint. The frontend sends a simple text/plain POST to avoid CORS preflight. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    let result;

    if (payload.action === 'submit') {
      result = createWorkOrder_(payload);
    } else if (payload.action === 'transition') {
      result = transitionWorkOrder_(payload);
    } else if (payload.action === 'savePartnership') {
      result = savePartnership_(payload);
    } else if (payload.action === 'uploadMou') {
      result = uploadMou_(payload);
    } else if (payload.action === 'uploadPartnershipLogo') {
      result = uploadPartnershipLogo_(payload);
    } else {
      throw new Error('Action tidak dikenal.');
    }

    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    const response = { ok: false, message: error.message || 'Terjadi kesalahan server.' };
    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    try { lock.releaseLock(); } catch (ignored) {}
  }
}

function createWorkOrder_(payload) {
  const id = cleanText_(payload.id, 40);
  const requester = cleanText_(payload.requester, 80);
  const title = cleanText_(payload.title, 120);
  const category = cleanText_(payload.category, 40);
  const description = cleanText_(payload.description, 2000);
  const assignee = cleanText_(payload.assignee, 80);

  if (!/^WO-\d{8}-[A-Z0-9]{4}$/.test(id)) throw new Error('ID Work Order tidak valid.');
  if (!requester || !title || !category || !description || !assignee) {
    throw new Error('Data wajib belum lengkap.');
  }
  if (APP_CONFIG.members.indexOf(assignee) === -1) throw new Error('Penerima WO tidak dikenal.');

  const sheet = getSheet_(APP_CONFIG.ordersSheet);
  if (findOrderRow_(sheet, id) > 0) throw new Error('ID Work Order sudah digunakan.');

  const now = new Date().toISOString();
  const referenceUrl = cleanUrl_(payload.referenceUrl);
  const row = [
    id,
    now,
    requester,
    cleanText_(payload.requesterTeam, 80),
    title,
    category,
    description,
    assignee,
    normalizePriority_(payload.priority),
    cleanText_(payload.deadline, 20),
    referenceUrl,
    '',
    'submitted',
    now,
    '',
    '',
    '',
    '',
    cleanText_(payload.clientName, 150)
  ];
  sheet.appendRow(row);
  appendActivity_(id, requester, 'Work Order dibuat', '', 'submitted', 'Permintaan pekerjaan baru dikirim.');
  return { ok: true, id: id, status: 'submitted' };
}

function transitionWorkOrder_(payload) {
  const actor = requireAdminPassword_(payload);
  const id = cleanText_(payload.id, 40);
  const nextStatus = cleanText_(payload.toStatus, 40);
  const note = cleanText_(payload.note, 1000);
  const outputUrl = cleanUrl_(payload.outputUrl);
  if (APP_CONFIG.members.indexOf(actor) === -1) throw new Error('Akun pengelola tidak dikenal.');
  if (APP_CONFIG.statuses.indexOf(nextStatus) === -1) throw new Error('Status tujuan tidak valid.');

  const sheet = getSheet_(APP_CONFIG.ordersSheet);
  const rowNumber = findOrderRow_(sheet, id);
  if (rowNumber < 2) throw new Error('Work Order tidak ditemukan.');

  const values = sheet.getRange(rowNumber, 1, 1, ORDER_HEADERS.length).getValues()[0];
  const currentStatus = String(values[12] || '');
  const allowed = {
    submitted: ['in_progress'],
    in_progress: ['pending_validation'],
    pending_validation: ['done', 'revision'],
    revision: ['in_progress'],
    done: []
  };
  if (!allowed[currentStatus] || allowed[currentStatus].indexOf(nextStatus) === -1) {
    throw new Error('Perubahan status tidak diizinkan: ' + currentStatus + ' → ' + nextStatus);
  }

  const now = new Date().toISOString();
  values[12] = nextStatus;
  values[13] = now;
  if (nextStatus === 'in_progress' && !values[14]) values[14] = now;
  if (nextStatus === 'pending_validation') {
    values[15] = now;
    if (outputUrl) values[11] = outputUrl;
  }
  if (nextStatus === 'done') {
    values[16] = now;
    values[17] = note || 'Hasil pekerjaan telah diperiksa dan disetujui.';
  }
  if (nextStatus === 'revision') values[17] = note;

  sheet.getRange(rowNumber, 1, 1, ORDER_HEADERS.length).setValues([values]);
  const actionLabels = {
    in_progress: 'Pekerjaan dimulai / dilanjutkan',
    pending_validation: 'Pekerjaan diajukan untuk validasi',
    done: 'Pekerjaan divalidasi — Work Done',
    revision: 'Pekerjaan dikembalikan untuk revisi'
  };
  appendActivity_(id, actor, actionLabels[nextStatus] || 'Status diperbarui', currentStatus, nextStatus, note);
  return { ok: true, id: id, status: nextStatus };
}

function seedPartnerships_(sheet) {
  if (sheet.getLastRow() > 1) return;
  const now = new Date().toISOString();
  const rows = INITIAL_PARTNERSHIPS.map((item, index) => {
    const id = 'PRT-' + String(index + 1).padStart(3, '0');
    return [id, item[0], 'Atlas', item[0], '', '', '', item[1], 'Aktif', '', '', '', 'Data awal dari daftar tim; nomor MOU dan tautan Drive belum diisi.', now, now, '', '', ''];
  });
  if (rows.length) sheet.getRange(2, 1, rows.length, PARTNERSHIP_HEADERS.length).setValues(rows);
}

function adminPasswordPropertyForActor_(actor) {
  const property = APP_CONFIG.adminPasswordProperties[actor];
  if (!property) throw new Error('Akun pengelola tidak dikenal.');
  return property;
}

function adminPasswordHash_(password) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(password || '').trim(),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64Encode(digest);
}

function generateAdminPassword_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
}

function initializeAdminPasswords_(props) {
  const generated = {};
  const legacyPassword = props.getProperty('ADMIN_PIN') || '';
  APP_CONFIG.members.forEach((actor, index) => {
    const property = adminPasswordPropertyForActor_(actor);
    if (!props.getProperty(property)) {
      // Keep the former shared PIN for Nazzar only during migration; Silvi gets a new password.
      const password = index === 0 && legacyPassword ? legacyPassword : generateAdminPassword_();
      props.setProperty(property, adminPasswordHash_(password));
      generated[actor] = password;
    }
  });
  const nazzarHash = props.getProperty(adminPasswordPropertyForActor_(APP_CONFIG.members[0]));
  const silviHash = props.getProperty(adminPasswordPropertyForActor_(APP_CONFIG.members[1]));
  if (nazzarHash && silviHash && nazzarHash === silviHash) {
    const replacementPassword = generateAdminPassword_();
    props.setProperty(adminPasswordPropertyForActor_(APP_CONFIG.members[1]), adminPasswordHash_(replacementPassword));
    generated[APP_CONFIG.members[1]] = replacementPassword;
  }
  if (legacyPassword) props.deleteProperty('ADMIN_PIN');
  return generated;
}

/** Reset both individual admin passwords. Run manually only when credentials need rotating. */
function resetAdminPasswords() {
  const props = PropertiesService.getScriptProperties();
  const passwords = {};
  APP_CONFIG.members.forEach(actor => {
    const password = generateAdminPassword_();
    props.setProperty(adminPasswordPropertyForActor_(actor), adminPasswordHash_(password));
    passwords[actor] = password;
  });
  props.deleteProperty('ADMIN_PIN');
  Logger.log('=== PASSWORD ADMIN BARU ===');
  Object.keys(passwords).forEach(actor => Logger.log('Password Admin ' + actor + ': ' + passwords[actor]));
  Logger.log('Simpan password masing-masing secara terpisah. Nilai ini tidak dapat ditampilkan kembali.');
  return passwords;
}

function isValidAdminPassword_(provided, actor) {
  const normalizedActor = cleanText_(actor, 80);
  if (APP_CONFIG.members.indexOf(normalizedActor) === -1) return false;
  const property = adminPasswordPropertyForActor_(normalizedActor);
  const savedHash = PropertiesService.getScriptProperties().getProperty(property);
  const candidate = String(provided || '').trim();
  return Boolean(savedHash && candidate && adminPasswordHash_(candidate) === savedHash);
}

function requireAdminPassword_(payload) {
  const actor = cleanText_(payload.actor, 80);
  if (!isValidAdminPassword_(payload.adminPassword, actor)) {
    throw new Error('Password admin tidak sesuai dengan akun yang dipilih.');
  }
  return actor;
}

function savePartnership_(payload) {
  const actor = requireAdminPassword_(payload);
  const record = payload.record || {};
  const id = cleanText_(record.id, 40) || ('PRT-' + Utilities.getUuid().slice(0, 8).toUpperCase());
  const partnerName = cleanText_(record.partnerName, 150);
  const party1 = cleanText_(record.party1, 150);
  const party2 = cleanText_(record.party2, 150);
  if (!partnerName || !party1 || !party2) throw new Error('Nama mitra, Pihak 1, dan Pihak 2 wajib diisi.');

  const statusOptions = ['Aktif', 'Perlu Perpanjangan', 'Dalam Proses', 'Berakhir'];
  const status = statusOptions.indexOf(String(record.status || 'Aktif')) >= 0 ? String(record.status || 'Aktif') : 'Aktif';
  const driveUrl = cleanUrl_(record.driveUrl);
  const startDate = cleanText_(record.startDate, 20);
  const endDate = cleanText_(record.endDate, 20);
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) throw new Error('Tanggal mulai harus menggunakan format tanggal yang valid.');
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error('Tanggal berakhir harus menggunakan format tanggal yang valid.');

  const sheet = getSheet_(APP_CONFIG.partnershipsSheet);
  const rowNumber = findRowById_(sheet, id);
  const now = new Date().toISOString();
  let existing = null;
  if (rowNumber >= 2) existing = sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).getValues()[0];
  const row = [
    id, partnerName, party1, party2,
    cleanText_(record.mouNumber, 100), startDate, endDate,
    cleanText_(record.periodLabel, 80), status, driveUrl,
    existing ? (existing[10] || '') : '',
    existing ? (existing[11] || '') : '',
    cleanText_(record.notes, 1500),
    existing ? (existing[13] || now) : now,
    now,
    existing ? (existing[15] || '') : '',
    existing ? (existing[16] || '') : '',
    existing ? (existing[17] || '') : ''
  ];
  if (rowNumber >= 2) sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).setValues([row]);
  else sheet.appendRow(row);
  appendPartnershipLog_(id, actor, existing ? 'Data kerja sama diperbarui' : 'Kerja sama ditambahkan', partnerName + ' · ' + status);
  return { ok: true, id: id, action: existing ? 'updated' : 'created' };
}

function uploadMou_(payload) {
  const actor = requireAdminPassword_(payload);
  const partnershipId = cleanText_(payload.partnershipId, 40);
  const fileName = cleanText_(payload.fileName, 180);
  const mimeType = cleanText_(payload.mimeType, 120);
  const base64 = String(payload.base64 || '');
  const allowedTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];
  if (!partnershipId || !fileName || !base64) throw new Error('File atau data kerja sama tidak lengkap.');
  if (allowedTypes.indexOf(mimeType) === -1) throw new Error('Format file harus PDF, DOC, atau DOCX.');
  if (base64.length > 11000000) throw new Error('Ukuran file terlalu besar. Maksimal 8 MB.');

  const sheet = getSheet_(APP_CONFIG.partnershipsSheet);
  const rowNumber = findRowById_(sheet, partnershipId);
  if (rowNumber < 2) throw new Error('Data kerja sama tidak ditemukan.');

  const bytes = Utilities.base64Decode(base64);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Ukuran file maksimal 8 MB.');
  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const folder = getOrCreateMouFolder_();
  const file = folder.createFile(blob);
  const values = sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).getValues()[0];
  values[9] = file.getUrl();
  values[10] = file.getId();
  values[11] = safeName;
  values[14] = new Date().toISOString();
  sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).setValues([values]);
  appendPartnershipLog_(partnershipId, actor, 'Dokumen MOU diunggah ke Google Drive', safeName);
  return { ok: true, id: partnershipId, driveUrl: file.getUrl(), fileName: safeName };
}

function uploadPartnershipLogo_(payload) {
  const actor = requireAdminPassword_(payload);
  const partnershipId = cleanText_(payload.partnershipId, 40);
  const fileName = cleanText_(payload.fileName, 180);
  const mimeType = cleanText_(payload.mimeType, 120).toLowerCase();
  const base64 = String(payload.base64 || '');
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!partnershipId || !fileName || !base64) throw new Error('Logo atau data kerja sama tidak lengkap.');
  if (allowedTypes.indexOf(mimeType) === -1) throw new Error('Format logo harus PNG, JPG, atau WEBP.');
  if (base64.length > 4300000) throw new Error('Ukuran logo terlalu besar. Maksimal 3 MB.');

  const sheet = getSheet_(APP_CONFIG.partnershipsSheet);
  const rowNumber = findRowById_(sheet, partnershipId);
  if (rowNumber < 2) throw new Error('Data kerja sama tidak ditemukan. Simpan data mitra terlebih dahulu.');

  const bytes = Utilities.base64Decode(base64);
  if (bytes.length > 3 * 1024 * 1024) throw new Error('Ukuran logo maksimal 3 MB.');
  if (!bytes.length) throw new Error('File logo kosong atau tidak dapat dibaca.');

  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_');
  const partnerName = String(sheet.getRange(rowNumber, 2).getValue() || 'Mitra');
  const blob = Utilities.newBlob(bytes, mimeType, safeName);
  const folder = getOrCreatePartnerLogoFolder_();
  const file = folder.createFile(blob);
  file.setDescription('Logo mitra ' + partnerName + ' — Working Space');

  // Logos are intended for display on the public-facing partnership directory.
  // MOU documents remain in a separate private folder and are never shared here.
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (sharingError) {
    try { file.setTrashed(true); } catch (ignored) {}
    throw new Error('Drive menolak akses lihat dengan tautan untuk logo. Minta admin Google Workspace mengizinkan berbagi file logo dengan siapa saja yang memiliki link.');
  }

  const logoUrl = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(file.getId()) + '&sz=w480';
  const values = sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).getValues()[0];
  values[14] = new Date().toISOString();
  values[15] = logoUrl;
  values[16] = file.getId();
  values[17] = safeName;
  sheet.getRange(rowNumber, 1, 1, PARTNERSHIP_HEADERS.length).setValues([values]);
  appendPartnershipLog_(partnershipId, actor, 'Logo mitra diunggah ke Google Drive', partnerName + ' · ' + safeName);
  return { ok: true, id: partnershipId, logoUrl: logoUrl, fileName: safeName };
}

function getOrCreatePartnerLogoFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(APP_CONFIG.logoFolderProperty);
  if (savedId) {
    try { return DriveApp.getFolderById(savedId); } catch (ignored) {}
  }
  const folder = DriveApp.createFolder('Atlas Workspace - Logo Mitra');
  props.setProperty(APP_CONFIG.logoFolderProperty, folder.getId());
  return folder;
}

function getOrCreateMouFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(APP_CONFIG.mouFolderProperty);
  if (savedId) {
    try { return DriveApp.getFolderById(savedId); } catch (ignored) {}
  }
  const folder = DriveApp.createFolder('Atlas Workspace - Dokumen MOU');
  props.setProperty(APP_CONFIG.mouFolderProperty, folder.getId());
  return folder;
}

function appendPartnershipLog_(partnershipId, actor, action, detail) {
  getSheet_(APP_CONFIG.partnershipLogSheet).appendRow([
    Utilities.getUuid(), partnershipId, new Date().toISOString(), actor, action, detail || ''
  ]);
}

function findRowById_(sheet, id) {
  if (sheet.getLastRow() < 2) return -1;
  const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(id).matchEntireCell(true).findNext();
  return match ? match.getRow() : -1;
}

function appendActivity_(workOrderId, actor, action, fromStatus, toStatus, note) {
  const sheet = getSheet_(APP_CONFIG.activitySheet);
  sheet.appendRow([
    Utilities.getUuid(),
    workOrderId,
    new Date().toISOString(),
    actor,
    action,
    fromStatus,
    toStatus,
    note || ''
  ]);
}

function findOrderRow_(sheet, id) {
  if (sheet.getLastRow() < 2) return -1;
  const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(id)
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : -1;
}

function readObjects_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values.filter(row => row.some(value => value !== '' && value !== null)).map(row => {
    const object = {};
    headers.forEach((header, index) => {
      const value = row[index];
      object[header] = value instanceof Date ? value.toISOString() : (value == null ? '' : value);
    });
    return object;
  });
}

function ensureSheet_(spreadsheet, name, headers) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    const existingColumnCount = Math.max(sheet.getLastColumn(), 1);
    const existing = sheet.getRange(1, 1, 1, existingColumnCount).getValues()[0]
      .map(value => String(value || ''));
    const existingNonEmpty = existing.filter(value => value !== '').length;
    const sharedLength = Math.min(existingNonEmpty, headers.length);
    for (let index = 0; index < sharedLength; index++) {
      if (existing[index] !== headers[index]) {
        throw new Error('Header sheet "' + name + '" tidak sesuai pada kolom ' + (index + 1) + '. Jangan ubah nama atau urutan kolom.');
      }
    }
    if (existingNonEmpty > headers.length) {
      throw new Error('Sheet "' + name + '" memiliki kolom tambahan yang tidak dikenali. Periksa header sebelum melanjutkan.');
    }
    if (existingNonEmpty < headers.length) {
      // Add only the new trailing headers; existing rows and values are preserved.
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
  return sheet;
}

function styleSheet_(sheet, columnCount) {
  sheet.setFrozenRows(1);
  sheet.setHiddenGridlines(true);
  sheet.getRange(1, 1, 1, columnCount)
    .setBackground('#17243a')
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setWrap(true);
  sheet.setRowHeight(1, 34);
  sheet.autoResizeColumns(1, columnCount);
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 2), columnCount).setVerticalAlignment('middle');
}

function getSheet_(name) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(APP_CONFIG.spreadsheetProperty);
  if (!id) throw new Error('Database belum dibuat. Jalankan fungsi setup() terlebih dahulu.');
  const spreadsheet = SpreadsheetApp.openById(id);
  const sheet = spreadsheet.getSheetByName(name);
  if (!sheet) throw new Error('Sheet "' + name + '" tidak ditemukan. Jalankan setup() kembali.');
  if (name === APP_CONFIG.ordersSheet) {
    const clientHeaderCell = sheet.getRange(1, ORDER_HEADERS.length);
    const currentClientHeader = String(clientHeaderCell.getValue() || '').trim();
    if (!currentClientHeader) clientHeaderCell.setValue('clientName');
    else if (currentClientHeader !== 'clientName') throw new Error('Kolom tambahan Work Orders tidak sesuai. Pastikan kolom terakhir bernama clientName.');
  }
  return sheet;
}

function cleanText_(value, maxLength) {
  let text = String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (text.length > maxLength) text = text.slice(0, maxLength);
  // Prevent user-submitted text from being interpreted as a spreadsheet formula.
  if (/^[=+@]/.test(text)) text = "'" + text;
  return text;
}

function cleanUrl_(value) {
  const url = cleanText_(value, 500);
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) throw new Error('URL harus diawali http:// atau https://');
  return url;
}

function normalizePriority_(value) {
  const priority = String(value || 'Normal');
  return ['Normal', 'High', 'Urgent'].indexOf(priority) >= 0 ? priority : 'Normal';
}

function output_(callback, data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  if (callback && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
