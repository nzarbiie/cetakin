(() => {
  'use strict';

  const CONFIG = window.APP_CONFIG || {};
  const Report = window.WorkspaceReport;
  const API_URL = String(CONFIG.API_URL || '').trim();
  const MEMBERS = CONFIG.MEMBERS || [
    { name: 'Nazzar Arobbi', portfolioName: 'Nazzar Arobbi', portfolioKey: 'nazzar', cvUrl: '', short: 'Nazzar', initials: 'N', tone: 'blue', photo: 'assets/nazzar.webp', role: 'Pengembang Teknologi Pembelajaran (PTP) · Marketing · Information Technology (IT)' },
    { name: 'Silvi Qotrun Nada', portfolioName: 'Silvi Qotrun Nada', portfolioKey: 'silvi', cvUrl: '', short: 'Silvi', initials: 'S', tone: 'violet', photo: 'assets/silvi.webp', role: 'Pengembang Teknologi Pembelajaran (PTP) · Marketing · Information Technology (IT)' }
  ];

  const STATUS = {
    submitted: { label: 'WO Masuk', className: 'status-submitted' },
    in_progress: { label: 'On Progress', className: 'status-in_progress' },
    pending_validation: { label: 'Menunggu Validasi', className: 'status-pending_validation' },
    revision: { label: 'Perlu Revisi', className: 'status-revision' },
    done: { label: 'Work Done', className: 'status-done' }
  };

  const CATEGORY_ICONS = {
    'Social Media': '◎', 'Design': '✳', 'Campaign': '↗', 'Content': '▤',
    'Event': '✦', 'Copywriting': 'Aa', 'Other': '◈'
  };

  const state = {
    orders: [],
    logs: [],
    partnerships: [],
    partnershipLogs: [],
    partnershipSearch: '',
    partnershipStatusFilter: 'all',
    page: 'overview',
    search: '',
    statusFilter: 'all',
    assigneeFilter: 'all',
    actor: sessionStorage.getItem('mw_actor') || MEMBERS[0].name,
    adminPassword: sessionStorage.getItem('mw_admin_password') || '',
    adminMode: sessionStorage.getItem('mw_admin_mode') === 'true' && Boolean(sessionStorage.getItem('mw_admin_password')),
    transitioning: {},
    loading: true,
    connected: false,
    reportAuth: false,
    reportMember: '',
    reportRange: Report.preset('week'),
    reportSync: '',
    reportDownloading: false,
    reportRefreshing: false
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const content = $('#content-area');
  const modalBackdrop = $('#modal-backdrop');
  const modalContent = $('#modal-content');

  function isConfigured() {
    return API_URL.startsWith('https://script.google.com/macros/s/') && API_URL.endsWith('/exec');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function safeUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch (_) { return ''; }
  }

  function formatDate(value, withTime = false) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const options = withTime
      ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: '2-digit', month: 'short', year: 'numeric' };
    return new Intl.DateTimeFormat('id-ID', options).format(date);
  }

  function relativeDate(value) {
    if (!value) return 'Tanggal belum tersedia';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return formatDate(value);
    const diff = Date.now() - date.getTime();
    const day = Math.floor(diff / 86400000);
    if (day <= 0) return 'Hari ini';
    if (day === 1) return 'Kemarin';
    if (day < 7) return `${day} hari lalu`;
    return formatDate(value);
  }

  function memberInfo(name) {
    return MEMBERS.find(member => member.name === name) || MEMBERS[0];
  }

  function avatar(name, extraClass = '') {
    const member = memberInfo(name);
    const fallback = escapeHtml(member.initials || member.short?.[0] || '?');
    const photo = safeUrl(member.photo) || (member.photo && !String(member.photo).includes(':') ? String(member.photo) : '');
    return `<span class="avatar avatar-${escapeHtml(member.tone || 'blue')} ${extraClass}">${photo ? `<img src="${escapeHtml(photo)}" alt="${escapeHtml(member.name)}" loading="lazy">` : fallback}</span>`;
  }

  function statusPill(status) {
    const item = STATUS[status] || { label: status || 'Unknown', className: 'status-submitted' };
    return `<span class="status-pill ${item.className}">${escapeHtml(item.label)}</span>`;
  }

  function setConnection(label, mode) {
    const el = $('#connection-status');
    if (!el) return;
    el.className = `connection-status ${mode || ''}`;
    el.title = label;
    el.setAttribute('aria-label', label);
    el.innerHTML = '<span class="status-dot" aria-hidden="true"></span>';
  }

  function toast(message, type = '') {
    const region = $('#toast-region');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    region.appendChild(el);
    window.setTimeout(() => el.remove(), 4200);
  }

  function sleep(ms) { return new Promise(resolve => window.setTimeout(resolve, ms)); }

  function jsonp(params = {}) {
    return new Promise((resolve, reject) => {
      const callbackName = `mw_jsonp_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
      const script = document.createElement('script');
      const url = new URL(API_URL);
      Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
      url.searchParams.set('callback', callbackName);
      url.searchParams.set('_', String(Date.now()));

      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        delete window[callbackName];
        script.remove();
      };

      window[callbackName] = data => {
        cleanup();
        resolve(data);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error('Tidak dapat menghubungi Google Apps Script.'));
      };
      script.src = url.toString();
      document.body.appendChild(script);
      window.setTimeout(() => {
        if (!finished) {
          cleanup();
          reject(new Error('Koneksi ke spreadsheet terlalu lama.'));
        }
      }, 18000);
    });
  }

  async function loadData({ quiet = false } = {}) {
    if (!isConfigured()) {
      state.loading = false;
      state.connected = false;
      state.reportAuth = false;
      setConnection('Belum terhubung', 'error');
      render();
      return false;
    }
    if (!quiet) setConnection('Memuat data...', '');
    try {
      const result = await jsonp(state.adminMode && state.adminPassword
        ? { action: 'list', actor: state.actor, adminPassword: state.adminPassword }
        : { action: 'list' });
      if (!result || result.ok !== true) throw new Error(result?.message || 'Respons server tidak valid.');
      if (state.adminMode && result.authenticated !== true) {
        state.adminMode = false;
        state.adminPassword = '';
        sessionStorage.removeItem('mw_admin_password');
        sessionStorage.removeItem('mw_admin_mode');
      }
      state.reportAuth = state.adminMode && result.authenticated === true;
      state.reportSync = new Date().toISOString();
      state.orders = Array.isArray(result.orders) ? result.orders : [];
      state.logs = Array.isArray(result.logs) ? result.logs : [];
      state.partnerships = Array.isArray(result.partnerships) ? result.partnerships : [];
      state.partnershipLogs = Array.isArray(result.partnershipLogs) ? result.partnershipLogs : [];
      state.connected = true;
      state.loading = false;
      setConnection('Spreadsheet terhubung', 'connected');
      render();
      return true;
    } catch (error) {
      state.loading = false;
      state.connected = false;
      state.reportAuth = false;
      setConnection('Koneksi bermasalah', 'error');
      render();
      if (!quiet) toast(error.message || 'Gagal memuat data.', 'error');
      return false;
    }
  }

  async function postData(payload) {
    if (!isConfigured()) throw new Error('Website belum dihubungkan ke Google Sheets.');
    // Apps Script ContentService does not reliably expose CORS response headers.
    // A simple text/plain POST avoids a preflight; the app confirms writes by re-reading the sheet.
    await fetch(API_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  function makeWorkOrderId() {
    const date = new Date();
    const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `WO-${ymd}-${suffix}`;
  }

  function showModal(title, eyebrow, html) {
    $('#modal-title').textContent = title;
    $('#modal-eyebrow').textContent = eyebrow;
    modalContent.innerHTML = html;
    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    modalContent.innerHTML = '';
  }

  function openNewWoModal() {
    const memberOptions = MEMBERS.map(member => `<option value="${escapeHtml(member.name)}">${escapeHtml(member.name)}</option>`).join('');
    showModal('Buat Work Order', 'NEW REQUEST', `
      <form id="wo-form">
        <div class="form-grid">
          <div class="form-field">
            <label for="requester">Nama pemohon *</label>
            <input id="requester" name="requester" maxlength="80" placeholder="Nama orang yang meminta" required>
          </div>
          <div class="form-field">
            <label for="requesterTeam">Divisi / tim <span class="optional">(opsional)</span></label>
            <input id="requesterTeam" name="requesterTeam" maxlength="80" placeholder="Contoh: Marketing, Event, Sales">
          </div>
          <div class="form-field full">
            <label for="clientName">Klien / perusahaan / brand <span class="optional">(opsional)</span></label>
            <input id="clientName" name="clientName" maxlength="150" placeholder="Contoh: nama perusahaan, klien freelance, atau proyek pribadi">
            <div class="form-hint">Isi nama pihak atau brand yang terkait dengan pekerjaan ini.</div>
          </div>
          <div class="form-field full">
            <label for="title">Judul pekerjaan *</label>
            <input id="title" name="title" maxlength="120" placeholder="Contoh: Desain poster promo akhir tahun" required>
          </div>
          <div class="form-field">
            <label for="category">Kategori *</label>
            <select id="category" name="category" required>
              <option value="">Pilih kategori</option>
              <option>Social Media</option><option>Design</option><option>Campaign</option>
              <option>Content</option><option>Event</option><option>Copywriting</option><option>Other</option>
            </select>
          </div>
          <div class="form-field">
            <label for="assignee">Ditujukan kepada *</label>
            <select id="assignee" name="assignee" required>${memberOptions}</select>
          </div>
          <div class="form-field">
            <label for="priority">Prioritas</label>
            <select id="priority" name="priority"><option>Normal</option><option>High</option><option>Urgent</option></select>
          </div>
          <div class="form-field">
            <label for="deadline">Deadline <span class="optional">(opsional)</span></label>
            <input id="deadline" name="deadline" type="date">
          </div>
          <div class="form-field full">
            <label for="description">Brief / detail pekerjaan *</label>
            <textarea id="description" name="description" maxlength="2000" placeholder="Jelaskan kebutuhan, tujuan, ukuran, format, atau detail penting lainnya..." required></textarea>
          </div>
          <div class="form-field full">
            <label for="referenceUrl">Link referensi <span class="optional">(opsional)</span></label>
            <input id="referenceUrl" name="referenceUrl" type="url" placeholder="https://...">
            <div class="form-hint">Bisa berupa Google Drive, contoh desain, brief, atau referensi lainnya.</div>
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="button button-quiet" data-close-modal>Batal</button>
          <button type="submit" class="button button-primary" id="submit-wo">Kirim Work Order ↗</button>
        </div>
      </form>
    `);
    $('#wo-form').addEventListener('submit', submitWorkOrder);
  }

  async function submitWorkOrder(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('#submit-wo');
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    payload.action = 'submit';
    payload.id = makeWorkOrderId();
    payload.createdAt = new Date().toISOString();
    payload.status = 'submitted';
    if (!payload.referenceUrl) payload.referenceUrl = '';
    if (!safeUrl(payload.referenceUrl) && payload.referenceUrl) {
      toast('Link referensi harus menggunakan URL http atau https.', 'error');
      return;
    }
    button.disabled = true;
    button.innerHTML = '<span class="inline-spinner" aria-hidden="true"></span> Mengirim...';
    try {
      await postData(payload);
      closeModal();
      toast('WO dikirim. Sedang memastikan data masuk ke spreadsheet...');
      let confirmed = false;
      for (let attempt = 0; attempt < 4; attempt++) {
        await sleep(850);
        await loadData({ quiet: true });
        if (state.orders.some(order => order.id === payload.id)) { confirmed = true; break; }
      }
      if (confirmed) toast(`Work Order ${payload.id} berhasil dicatat.`, 'success');
      else toast('Permintaan sudah dikirim, tetapi belum terkonfirmasi. Refresh beberapa saat lagi.', 'error');
      state.page = 'orders';
      render();
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Kirim Work Order ↗';
      toast(error.message || 'Gagal mengirim WO.', 'error');
    }
  }

  function openAdminModal() {
    const selected = state.actor;
    const options = MEMBERS.map(member => `<option value="${escapeHtml(member.name)}" ${member.name === selected ? 'selected' : ''}>${escapeHtml(member.name)}</option>`).join('');
    showModal('Akses Pengelola', 'ADMIN ACCESS', `
      <form id="admin-form">
        <div class="form-grid">
          <div class="form-field full">
            <label for="admin-actor">Masuk sebagai</label>
            <select id="admin-actor" name="actor">${options}</select>
          </div>
          <div class="form-field full">
            <label for="admin-password">Password Admin</label>
            <input id="admin-password" name="password" type="password" autocomplete="current-password" placeholder="Masukkan password akun" required>
          </div>
        </div>
        <div class="admin-note">Nazzar dan Silvi memiliki password masing-masing. Gunakan password sesuai akun yang dipilih. Password diverifikasi oleh server dan tidak disimpan di GitHub.</div>
        <div class="form-actions">
          <button type="button" class="button button-quiet" data-close-modal>Batal</button>
          <button type="submit" class="button button-primary" id="admin-submit">Masuk Admin</button>
        </div>
      </form>
    `);
    $('#admin-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const actor = String(form.get('actor') || MEMBERS[0].name);
      const adminPassword = String(form.get('password') || '').trim();
      const button = $('#admin-submit');
      button.disabled = true;
      button.innerHTML = '<span class="inline-spinner" aria-hidden="true"></span> Memeriksa akun...';
      try {
        const result = await jsonp({ action: 'auth', actor, adminPassword });
        if (!result || result.ok !== true || result.authenticated !== true) {
          throw new Error(result?.message || 'Password tidak sesuai dengan akun yang dipilih.');
        }
        state.actor = actor;
        state.reportMember = actor;
        state.adminPassword = adminPassword;
        state.adminMode = true;
        sessionStorage.setItem('mw_actor', state.actor);
        sessionStorage.setItem('mw_admin_password', state.adminPassword);
        sessionStorage.setItem('mw_admin_mode', 'true');
        sessionStorage.removeItem('mw_admin_pin');
        closeModal();
        await loadData({ quiet: true });
        render();
        toast(`Login berhasil sebagai ${state.actor}.`, 'success');
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Masuk Admin';
        toast(error.message || 'Tidak dapat memverifikasi akun admin.', 'error');
      }
    });
  }

  function logoutAdmin() {
    state.adminPassword = '';
    state.adminMode = false;
    state.reportAuth = false;
    state.reportMember = '';
    state.partnerships = state.partnerships.map(item => ({ id: item.id, partnerName: item.partnerName, party1: item.party1, party2: item.party2, periodLabel: item.periodLabel, endDate: item.endDate, status: item.status }));
    state.partnershipLogs = [];
    sessionStorage.removeItem('mw_admin_password');
    sessionStorage.removeItem('mw_admin_pin');
    sessionStorage.removeItem('mw_admin_mode');
    render();
    loadData({ quiet: true });
    toast('Mode admin dinonaktifkan.');
  }

  async function transitionOrder(orderId, nextStatus) {
    if (!state.adminMode || !state.adminPassword) {
      openAdminModal();
      return;
    }
    if (state.transitioning[orderId]) return;
    const order = state.orders.find(item => item.id === orderId);
    if (!order) return;

    let note = '';
    let outputUrl = '';
    if (nextStatus === 'pending_validation') {
      outputUrl = window.prompt('Masukkan link hasil pekerjaan (opsional):', order.outputUrl || '') || '';
      if (outputUrl && !safeUrl(outputUrl)) {
        toast('Link hasil harus menggunakan URL http atau https.', 'error');
        return;
      }
      note = window.prompt('Catatan saat mengajukan validasi (opsional):', 'Pekerjaan selesai dan siap divalidasi.') || '';
    } else if (nextStatus === 'done') {
      note = window.prompt('Catatan validasi (opsional):', 'Hasil pekerjaan telah diperiksa dan disetujui.') || '';
    } else if (nextStatus === 'revision') {
      note = window.prompt('Tuliskan bagian yang perlu direvisi:', 'Mohon lakukan penyesuaian pada hasil pekerjaan.') || '';
      if (!note.trim()) { toast('Catatan revisi perlu diisi.', 'error'); return; }
    } else if (nextStatus === 'in_progress' && order.status === 'revision') {
      note = window.prompt('Catatan mulai pengerjaan ulang (opsional):', 'Revisi mulai dikerjakan.') || '';
    }

    const payload = {
      action: 'transition', id: orderId, toStatus: nextStatus,
      actor: state.actor, adminPassword: state.adminPassword, note, outputUrl
    };
    state.transitioning[orderId] = nextStatus;
    render();

    try {
      await postData(payload);
      let confirmed = false;
      for (let attempt = 0; attempt < 7; attempt++) {
        await sleep(attempt === 0 ? 650 : 900);
        await loadData({ quiet: true });
        const updated = state.orders.find(item => item.id === orderId);
        if (updated && updated.status === nextStatus) {
          confirmed = true;
          break;
        }
      }
      if (confirmed) {
        toast(`Status ${orderId} diperbarui menjadi ${STATUS[nextStatus].label}.`, 'success');
      } else {
        toast('Perubahan belum terkonfirmasi. Coba periksa koneksi atau password admin.', 'error');
      }
    } catch (error) {
      toast(error.message || 'Tidak dapat memperbarui status.', 'error');
    } finally {
      delete state.transitioning[orderId];
      render();
    }
  }

  function emptyState(title, description, buttonLabel = '', buttonAction = '') {
    return `<div class="empty-state"><div class="empty-icon">◫</div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(description)}</p>${buttonLabel ? `<button class="button button-primary" data-action="${buttonAction}">${escapeHtml(buttonLabel)}</button>` : ''}</div>`;
  }

  function renderSetupAlert() {
    if (isConfigured()) return '';
    return `<div class="setup-alert"><div>⚙</div><div><strong>Website belum terhubung ke Google Sheets.</strong><p>Buka <b>config.js</b>, tempel URL Google Apps Script Web App pada bagian API_URL, lalu unggah ulang file tersebut ke GitHub. Panduan lengkap ada di README.</p></div></div>`;
  }

  function renderTeamProfiles() {
    return `<section class="team-profile-grid" aria-label="Profil tim multidisiplin">${MEMBERS.map(member => `
      <article class="team-profile-card team-profile-${escapeHtml(member.tone || 'blue')}">
        <div class="team-profile-copy">
          <div class="team-profile-kicker">CORE TEAM</div>
          <div class="team-profile-name">${escapeHtml(member.name)}</div>
          <div class="team-profile-role">${escapeHtml(member.role || 'Marketing')}</div>
        </div>
        <div class="team-profile-image-wrap">
          ${member.photo ? `<img class="team-profile-image" src="${escapeHtml(member.photo)}" alt="Foto ${escapeHtml(member.name)}" loading="lazy">` : `<span class="team-profile-initial">${escapeHtml(member.initials || '?')}</span>`}
        </div>
      </article>`).join('')}</section>`;
  }

  function renderStats() {
    const total = state.orders.length;
    const active = state.orders.filter(order => order.status === 'in_progress').length;
    const validation = state.orders.filter(order => order.status === 'pending_validation').length;
    const done = state.orders.filter(order => order.status === 'done').length;
    return `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-top"><span>Total Work Order</span><span class="stat-icon blue">▤</span></div><div class="stat-value">${total}</div><div class="stat-foot">Semua permintaan tercatat</div></div>
        <div class="stat-card"><div class="stat-top"><span>On Progress</span><span class="stat-icon amber">◷</span></div><div class="stat-value">${active}</div><div class="stat-foot">Sedang dikerjakan tim</div></div>
        <div class="stat-card"><div class="stat-top"><span>Menunggu Validasi</span><span class="stat-icon violet">⌕</span></div><div class="stat-value">${validation}</div><div class="stat-foot">Perlu diperiksa sebelum selesai</div></div>
        <div class="stat-card"><div class="stat-top"><span>Work Done</span><span class="stat-icon green">✓</span></div><div class="stat-value">${done}</div><div class="stat-foot">Tampil di portofolio anggota</div></div>
      </div>`;
  }

  function renderTeamPanel() {
    const doneAll = state.orders.filter(order => order.status === 'done').length;
    return `<section class="panel"><div class="panel-header"><div><div class="panel-title">Team Performance</div><div class="panel-subtitle">Pekerjaan selesai per anggota</div></div></div><div class="team-panel-body">${MEMBERS.map(member => {
      const assigned = state.orders.filter(order => order.assignee === member.name);
      const done = assigned.filter(order => order.status === 'done').length;
      const progress = assigned.length ? Math.round(done / assigned.length * 100) : 0;
      return `<div class="team-member">${avatar(member.name)}<div class="team-member-info"><div class="team-member-name">${escapeHtml(member.name)}</div><div class="team-member-role">${assigned.length} WO ditugaskan</div><div class="team-progress"><span style="width:${progress}%"></span></div></div><div class="team-member-count">${done}<small>done</small></div></div>`;
    }).join('')}</div></section>`;
  }


  function monthlyWorkOrderData() {
    const now = new Date();
    const months = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      months.push({
        year: date.getFullYear(),
        month: date.getMonth(),
        label: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(date),
        value: 0
      });
    }
    state.orders.forEach(order => {
      const date = new Date(order.createdAt || '');
      if (Number.isNaN(date.getTime())) return;
      const point = months.find(item => item.year === date.getFullYear() && item.month === date.getMonth());
      if (point) point.value += 1;
    });
    return months;
  }

  function renderWorkTrendChart() {
    const points = monthlyWorkOrderData();
    const width = 700;
    const height = 230;
    const left = 42;
    const right = 16;
    const top = 16;
    const bottom = 38;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxValue = Math.max(0, ...points.map(point => point.value));
    const maxY = Math.max(4, Math.ceil(maxValue / 4) * 4);
    const coords = points.map((point, index) => ({
      ...point,
      x: left + (plotWidth * index / Math.max(1, points.length - 1)),
      y: top + plotHeight - (point.value / maxY * plotHeight)
    }));
    const line = coords.map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
    const area = `${line} L ${coords[coords.length - 1].x.toFixed(1)} ${(top + plotHeight).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(top + plotHeight).toFixed(1)} Z`;
    const grid = Array.from({ length: 5 }, (_, index) => {
      const value = maxY - (maxY * index / 4);
      const y = top + (plotHeight * index / 4);
      return `<g><line x1="${left}" y1="${y.toFixed(1)}" x2="${width - right}" y2="${y.toFixed(1)}" class="chart-gridline"/><text x="${left - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label">${Math.round(value)}</text></g>`;
    }).join('');
    const dots = coords.map(point => `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4.5" class="chart-point"><title>${escapeHtml(point.label)}: ${point.value} Work Order</title></circle>`).join('');
    const labels = coords.map(point => `<text x="${point.x.toFixed(1)}" y="${height - 9}" text-anchor="middle" class="chart-month-label">${escapeHtml(point.label)}</text>`).join('');
    return `<section class="chart-panel trend-panel">
      <div class="chart-panel-header"><div><div class="chart-kicker">WORK ACTIVITY</div><div class="chart-title">Tren Work Order</div><div class="chart-subtitle">Jumlah pekerjaan yang masuk dalam 6 bulan terakhir</div></div><span class="chart-period-pill">6 bulan terakhir</span></div>
      <div class="chart-body"><div class="chart-summary"><strong>${state.orders.length}</strong><span>Total pekerjaan tercatat</span></div>
        <svg class="trend-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik jumlah Work Order selama enam bulan terakhir">
          <defs><linearGradient id="trend-area-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6e8fff" stop-opacity=".30"/><stop offset="100%" stop-color="#6e8fff" stop-opacity="0"/></linearGradient></defs>
          ${grid}<path d="${area}" fill="url(#trend-area-gradient)"/><path d="${line}" class="trend-line"/>${dots}${labels}
        </svg>
        ${state.orders.length ? '' : '<div class="chart-empty-note">Grafik akan terisi otomatis seiring Work Order baru dicatat.</div>'}
      </div>
    </section>`;
  }

  function renderStatusAnalytics() {
    const statuses = [
      { key: 'done', label: 'Work Done', color: '#27b88a' },
      { key: 'in_progress', label: 'On Progress', color: '#e8a846' },
      { key: 'pending_validation', label: 'Menunggu Validasi', color: '#8d78e8' },
      { key: 'submitted', label: 'WO Masuk', color: '#5c88ed' },
      { key: 'revision', label: 'Perlu Revisi', color: '#e36f7c' }
    ].map(item => ({ ...item, value: state.orders.filter(order => order.status === item.key).length }));
    const total = statuses.reduce((sum, item) => sum + item.value, 0);
    const circumference = 2 * Math.PI * 47;
    let offset = 0;
    const arcs = total ? statuses.filter(item => item.value > 0).map(item => {
      const length = item.value / total * circumference;
      const circle = `<circle cx="60" cy="60" r="47" fill="none" stroke="${item.color}" stroke-width="13" stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)"/>`;
      offset += length;
      return circle;
    }).join('') : '<circle cx="60" cy="60" r="47" fill="none" stroke="#e9edf4" stroke-width="13"/>';
    const legend = statuses.map(item => `<div class="status-legend-row"><span class="legend-dot" style="--legend-color:${item.color}"></span><span>${item.label}</span><strong>${item.value}</strong></div>`).join('');
    const categories = Object.entries(state.orders.reduce((acc, order) => {
      const key = order.category || 'Other';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const maxCategory = Math.max(1, ...categories.map(item => item[1]));
    const categoryBars = categories.length ? categories.map(([name, value]) => `<div class="category-bar-row"><div class="category-bar-label"><span>${escapeHtml(name)}</span><strong>${value}</strong></div><div class="category-bar-track"><span style="width:${(value / maxCategory * 100).toFixed(1)}%"></span></div></div>`).join('') : '<div class="chart-empty-note compact">Kategori pekerjaan akan muncul setelah ada WO.</div>';
    return `<section class="chart-panel status-panel">
      <div class="chart-panel-header"><div><div class="chart-kicker">WORK OVERVIEW</div><div class="chart-title">Komposisi Pekerjaan</div><div class="chart-subtitle">Distribusi berdasarkan status terkini</div></div><span class="chart-icon-badge">◉</span></div>
      <div class="chart-body">
        <div class="donut-layout"><div class="donut-wrap"><svg class="status-donut" viewBox="0 0 120 120" role="img" aria-label="Diagram status seluruh Work Order">${arcs}</svg><div class="donut-center"><strong>${total}</strong><span>Work Order</span></div></div><div class="status-legend">${legend}</div></div>
        <div class="category-breakdown"><div class="category-breakdown-heading"><strong>Jenis pekerjaan</strong><span>Top kategori</span></div>${categoryBars}</div>
      </div>
    </section>`;
  }

  function orderRow(order) {
    const icon = CATEGORY_ICONS[order.category] || '◈';
    return `<div class="order-row"><div class="order-type-mark">${escapeHtml(icon)}</div><div class="order-main"><div class="order-name">${escapeHtml(order.title)}</div><div class="order-meta"><span>${escapeHtml(order.id)}</span><span>•</span><span>${escapeHtml(order.category || 'Other')}</span><span>•</span><span>${relativeDate(order.createdAt)}</span></div><div class="order-requester-meta"><span>Pemohon: ${escapeHtml(order.requester || 'Belum diisi')}</span><span>Divisi: ${escapeHtml(order.requesterTeam || 'Belum dicantumkan')}</span>${order.clientName ? `<span>Klien: ${escapeHtml(order.clientName)}</span>` : ''}</div></div><div class="order-right">${avatar(order.assignee)}${statusPill(order.status)}</div></div>`;
  }

  function renderOverview() {
    const latest = [...state.orders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 5);
    const recentLogs = [...state.logs].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 4);
    const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    return `<div class="overview-dashboard">
      ${renderSetupAlert()}
      <section class="overview-intro"><div class="overview-intro-copy"><div class="overview-kicker"><span class="live-indicator"></span> YOUR CAREER WORKSPACE</div><h2>Build your work.<br><span>Track your growth.</span></h2><p>Semua proyek, kolaborasi, dan pencapaian kerja terdokumentasi dalam satu tempat.</p></div><div class="overview-date-card"><span class="overview-date-label">WORKSPACE OVERVIEW</span><strong>${escapeHtml(today)}</strong><span class="overview-date-caption">${state.orders.length} pekerjaan telah tercatat</span><div class="overview-date-orbit orbit-one"></div><div class="overview-date-orbit orbit-two"></div></div></section>
      ${renderTeamProfiles()}${renderStats()}
      <section class="analytics-grid" aria-label="Analitik workspace">${renderWorkTrendChart()}${renderStatusAnalytics()}</section>
      <div class="section-grid">
        <div class="panel"><div class="panel-header"><div><div class="panel-title">Work Order Terbaru</div><div class="panel-subtitle">Pantau permintaan yang masuk ke tim</div></div><button class="text-link" data-page="orders">Lihat semua →</button></div>
          <div class="order-list">${latest.length ? latest.map(orderRow).join('') : emptyState('Belum ada Work Order', 'Permintaan pekerjaan yang masuk akan muncul di sini.', 'Buat WO pertama', 'new-wo')}</div>
        </div>
        <div class="right-stack">${renderTeamPanel()}
          <section class="panel" style="margin-top:15px"><div class="panel-header"><div><div class="panel-title">Quick Actions</div><div class="panel-subtitle">Akses cepat workspace</div></div></div><div class="quick-actions"><button class="quick-action" data-action="new-wo"><b>＋ Buat Work Order</b><span>Kirim brief pekerjaan baru</span></button><button class="quick-action" data-page="portfolio-nazzar"><b>▧ Portofolio Nazzar</b><span>Lihat hasil pekerjaan Nazzar</span></button><button class="quick-action" data-page="portfolio-silvi"><b>▧ Portofolio Silvi</b><span>Lihat hasil pekerjaan Silvi</span></button></div></section>
        </div>
      </div>
      ${recentLogs.length ? `<section class="panel" style="margin-top:19px"><div class="panel-header"><div><div class="panel-title">Aktivitas Terbaru</div><div class="panel-subtitle">Jejak perubahan pekerjaan</div></div><button class="text-link" data-page="timeline">Buka timeline →</button></div><div class="timeline-list">${recentLogs.map(timelineItem).join('')}</div></section>` : ''}
    </div>`;
  }

  function renderOrders() {
    const filtered = state.orders.filter(order => {
      const text = `${order.id} ${order.title} ${order.description} ${order.requester} ${order.requesterTeam} ${order.clientName || ''} ${order.category}`.toLowerCase();
      return (state.search === '' || text.includes(state.search.toLowerCase()))
        && (state.statusFilter === 'all' || order.status === state.statusFilter)
        && (state.assigneeFilter === 'all' || order.assignee === state.assigneeFilter);
    }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    return `${renderSetupAlert()}
      <div class="toolbar"><div class="toolbar-left"><div class="search-box"><span class="search-symbol">⌕</span><input id="order-search" type="search" placeholder="Cari judul, ID, atau pemohon..." value="${escapeHtml(state.search)}"></div></div><div class="toolbar-right"><select class="filter-select" id="status-filter"><option value="all">Semua status</option>${Object.entries(STATUS).map(([key, item]) => `<option value="${key}" ${state.statusFilter === key ? 'selected' : ''}>${item.label}</option>`).join('')}</select><select class="filter-select" id="assignee-filter"><option value="all">Semua anggota</option>${MEMBERS.map(member => `<option value="${escapeHtml(member.name)}" ${state.assigneeFilter === member.name ? 'selected' : ''}>${escapeHtml(member.short)}</option>`).join('')}</select></div></div>
      <div class="order-cards">${filtered.length ? filtered.map(orderCard).join('') : emptyState('Work Order tidak ditemukan', state.orders.length ? 'Coba ubah kata kunci atau filter yang digunakan.' : 'Belum ada permintaan. Buat WO pertama untuk memulai alur kerja.', state.orders.length ? '' : 'Buat Work Order', state.orders.length ? '' : 'new-wo')}</div>`;
  }

  function orderCard(order) {
    const member = memberInfo(order.assignee);
    const ref = safeUrl(order.referenceUrl);
    const output = safeUrl(order.outputUrl);
    let actions = '';
    const pendingTransition = state.transitioning[order.id];
    if (pendingTransition) {
      const busyLabels = {
        in_progress: 'Memproses...',
        pending_validation: 'Mengajukan validasi...',
        done: 'Memvalidasi...',
        revision: 'Mengirim revisi...'
      };
      actions = `<button class="action-button primary is-loading" type="button" disabled aria-live="polite"><span class="inline-spinner" aria-hidden="true"></span>${busyLabels[pendingTransition] || 'Memproses...'}</button>`;
    } else if (state.adminMode) {
      if (order.status === 'submitted') actions = `<button class="action-button primary" data-transition="in_progress" data-id="${escapeHtml(order.id)}">Mulai Kerjakan</button>`;
      if (order.status === 'in_progress') actions = `<button class="action-button primary" data-transition="pending_validation" data-id="${escapeHtml(order.id)}">Ajukan Validasi</button>`;
      if (order.status === 'pending_validation') actions = `<button class="action-button success" data-transition="done" data-id="${escapeHtml(order.id)}">✓ Validasi & Work Done</button><button class="action-button danger" data-transition="revision" data-id="${escapeHtml(order.id)}">Minta Revisi</button>`;
      if (order.status === 'revision') actions = `<button class="action-button primary" data-transition="in_progress" data-id="${escapeHtml(order.id)}">Lanjutkan Revisi</button>`;
    } else if (order.status !== 'done') {
      actions = `<button class="action-button" data-action="admin-login">Masuk Admin untuk update</button>`;
    }
    if (output) actions += `<a class="action-button" href="${escapeHtml(output)}" target="_blank" rel="noopener">Lihat Hasil ↗</a>`;
    const priorityLabel = order.priority && order.priority !== 'Normal' ? `<span>Prioritas: ${escapeHtml(order.priority)}</span>` : '';
    return `<article class="order-card"><div><div class="order-card-top"><span class="order-id">${escapeHtml(order.id)}</span>${statusPill(order.status)}${priorityLabel ? `<span class="order-id">${priorityLabel}</span>` : ''}</div><h3>${escapeHtml(order.title)}</h3><p class="order-description">${escapeHtml(order.description || '')}</p><div class="order-card-meta"><span>◉ Pemohon: ${escapeHtml(order.requester || 'Belum diisi')}</span><span>▦ Divisi: ${escapeHtml(order.requesterTeam || 'Belum dicantumkan')}</span>${order.clientName ? `<span>▣ Klien: ${escapeHtml(order.clientName)}</span>` : ''}<span>${avatar(member.name)} ${escapeHtml(member.short)}</span><span>◷ ${formatDate(order.createdAt)}</span>${order.deadline ? `<span>Deadline ${formatDate(order.deadline)}</span>` : ''}${ref ? `<a class="portfolio-link" href="${escapeHtml(ref)}" target="_blank" rel="noopener">Referensi ↗</a>` : ''}</div></div><div class="order-card-actions">${actions}</div></article>`;
  }

  function renderPortfolio(personKey) {
    const member = MEMBERS.find(item => item.portfolioKey === personKey) || MEMBERS[0];
    const displayName = member.portfolioName || member.name;
    const completed = state.orders
      .filter(order => order.status === 'done' && order.assignee === member.name)
      .sort((a, b) => new Date(b.completedAt || b.updatedAt || 0) - new Date(a.completedAt || a.updatedAt || 0));
    const cvUrl = safeUrl(member.cvUrl);

    return `${renderSetupAlert()}
      <section class="portfolio-profile portfolio-owner-${escapeHtml(member.tone || 'blue')}">
        <div class="portfolio-profile-identity">
          ${avatar(member.name, 'portfolio-profile-avatar')}
          <div>
            <div class="portfolio-person-kicker">PERSONAL PORTFOLIO</div>
            <h2>${escapeHtml(displayName)}</h2>
            <p>${escapeHtml(member.role || '')}</p>
          </div>
        </div>
        <span class="portfolio-count">${completed.length} pekerjaan selesai</span>
      </section>

      <section class="cv-panel">
        <div class="cv-panel-icon">▤</div>
        <div class="cv-panel-copy">
          <div class="portfolio-person-kicker">CURRICULUM VITAE</div>
          <h3>Curriculum Vitae</h3>
          <p>${cvUrl ? `CV ${escapeHtml(displayName)} tersedia untuk dilihat.` : 'CV akan ditampilkan di sini.'}</p>
        </div>
        ${cvUrl ? `<a class="button button-primary" href="${escapeHtml(cvUrl)}" target="_blank" rel="noopener">Lihat CV ↗</a>` : '<span class="cv-status">Belum tersedia</span>'}
      </section>

      <section class="portfolio-work-section">
        <div class="portfolio-work-heading">
          <div><div class="panel-title">Hasil Pekerjaan</div><div class="panel-subtitle">Pekerjaan yang telah selesai dan divalidasi.</div></div>
          <span class="portfolio-count">${completed.length} proyek</span>
        </div>
        <div class="portfolio-grid">${completed.length ? completed.map(portfolioCard).join('') : emptyState('Belum ada hasil pekerjaan', 'Pekerjaan yang sudah berstatus Work Done akan tampil di sini.')}</div>
      </section>`;
  }

  function portfolioCard(order) {
    const member = memberInfo(order.assignee);
    const output = safeUrl(order.outputUrl);
    const category = order.category || 'Other';
    return `<article class="portfolio-card"><div class="portfolio-cover"><div class="cover-symbol">${escapeHtml(CATEGORY_ICONS[category] || '◈')}</div><span class="done-label">✓ WORK DONE</span></div><div class="portfolio-body"><div class="portfolio-category">${escapeHtml(category)}${order.clientName ? ` · ${escapeHtml(order.clientName)}` : ''}</div><h3>${escapeHtml(order.title)}</h3><p>${escapeHtml(order.description || 'Pekerjaan telah diselesaikan dan divalidasi.')}</p><div class="portfolio-footer"><span class="person-chip">${avatar(member.name)} ${escapeHtml(member.short)}</span><span class="portfolio-date">${formatDate(order.completedAt || order.updatedAt)}</span></div>${output ? `<div style="margin-top:12px"><a class="portfolio-link" href="${escapeHtml(output)}" target="_blank" rel="noopener">Lihat hasil pekerjaan ↗</a></div>` : ''}</div></article>`;
  }

  function timelineItem(log) {
    const from = STATUS[log.fromStatus]?.label || log.fromStatus || '';
    const to = STATUS[log.toStatus]?.label || log.toStatus || '';
    const transition = from && to ? `${from} → ${to}` : (log.action || 'Aktivitas');
    return `<div class="timeline-item"><div class="timeline-dot">◷</div><div class="timeline-copy"><strong>${escapeHtml(log.action || 'Pembaruan Work Order')}</strong><p><b>${escapeHtml(log.workOrderId || '')}</b> · ${escapeHtml(transition)}${log.note ? `<br>${escapeHtml(log.note)}` : ''}</p><div class="timeline-time">${escapeHtml(log.actor || 'System')} · ${formatDate(log.timestamp, true)}</div></div></div>`;
  }

  function renderTimeline() {
    const logs = [...state.logs].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return `${renderSetupAlert()}<section class="panel"><div class="panel-header"><div><div class="panel-title">Activity Timeline</div><div class="panel-subtitle">Riwayat pengajuan, pengerjaan, revisi, dan validasi.</div></div><span class="status-pill status-submitted">${logs.length} aktivitas</span></div><div class="timeline-list">${logs.length ? logs.map(timelineItem).join('') : emptyState('Belum ada aktivitas', 'Setiap perubahan status WO akan tercatat otomatis di timeline.')}</div></section>`;
  }

  function getReport() {
    return Report.build({
      orders: state.orders, member: state.reportMember || state.actor,
      ...state.reportRange, syncedAt: state.reportSync
    });
  }

  // Read the controls at click time. Changing a date never rebuilds the form
  // while the native calendar or a manually typed date is still being edited.
  function applyReportFilters() {
    const form = $('#report-filter-form');
    if (!form) return false;
    const feedback = $('#report-form-feedback');
    const member = $('#report-member').value;
    const from = $('#report-from').value;
    const to = $('#report-to').value;
    try {
      if (!MEMBERS.some(m=>m.name===member)) throw new Error('Pilih admin / PIC.');
      Report.build({orders:[],member,from,to});
      state.reportMember = member;
      state.reportRange = {from,to};
      return true;
    } catch(e) {
      feedback.textContent = e.message;
      feedback.classList.add('report-error');
      return false;
    }
  }

  function renderReports() {
    if (!state.adminMode) return `${renderSetupAlert()}<section class="panel report-gate">
      <div class="report-gate-icon" aria-hidden="true">▥</div>
      <h2>Laporan khusus admin</h2><p>Masuk sebagai Nazzar atau Silvi untuk melihat daftar Work Order dan mengunduh laporan PDF.</p>
      <button class="button button-primary" data-action="admin-login">Masuk Admin</button>
    </section>`;
    if (!state.connected || !state.reportAuth) return `<section class="panel report-gate"><h2>Data belum terverifikasi</h2><p>Hubungkan ulang ke spreadsheet agar laporan menggunakan data terbaru.</p><button class="button button-primary" data-action="refresh-report" ${state.reportRefreshing?'disabled':''}>${state.reportRefreshing?'Memuat...':'Muat ulang data'}</button></section>`;
    const member = state.reportMember || state.actor;
    const {from,to} = state.reportRange;
    const report = getReport();
    const rows = report.rows;
    const busy = state.reportDownloading || state.reportRefreshing;
    const options = MEMBERS.map(m=>`<option value="${escapeHtml(m.name)}" ${m.name===member?'selected':''}>${escapeHtml(m.portfolioName||m.name)}</option>`).join('');
    return `<section class="panel report-filter-panel">
      <div class="panel-header report-heading"><div><div class="panel-title">Atur periode laporan WO</div><div class="panel-subtitle">Pilih admin dan tentukan sendiri tanggal awal serta tanggal akhir WO masuk.</div></div>
      <button class="button button-quiet" data-action="refresh-report" ${busy?'disabled':''}>${state.reportRefreshing?'<span class="inline-spinner"></span> Memuat...':'↻ Muat ulang data'}</button></div>
      <form id="report-filter-form" class="report-filter-body" novalidate>
      <div class="report-filter-grid">
        <div class="form-field"><label for="report-member">Admin / PIC</label><select id="report-member" ${busy?'disabled':''}>${options}</select></div>
        <div class="form-field report-date-field"><label for="report-from">Dari tanggal</label><input type="date" id="report-from" value="${escapeHtml(from)}" required ${busy?'disabled':''}></div>
        <div class="form-field report-date-field"><label for="report-to">Sampai tanggal</label><input type="date" id="report-to" value="${escapeHtml(to)}" required ${busy?'disabled':''}></div>
      </div>
      <div class="report-filter-bottom"><div class="report-presets" aria-label="Pilihan periode cepat">${[['day','Hari ini'],['week','7 hari terakhir'],['month','Bulan ini']].map(([key,label])=>{const p=Report.preset(key);const active=p.from===from&&p.to===to;return `<button type="button" class="report-preset ${active?'selected':''}" data-report-preset="${key}" aria-pressed="${active}" ${busy?'disabled':''}>${label}</button>`;}).join('')}</div>
      <div class="report-actions">
        <button type="submit" name="intent" value="preview" class="button button-quiet" ${busy?'disabled':''}>Tampilkan</button>
        <button type="submit" name="intent" value="download" class="button button-primary report-download" ${busy?'disabled':''}>${state.reportDownloading?'<span class="inline-spinner"></span> Membuat PDF...':'↓ Download PDF'}</button>
      </div></div>
      <div class="report-hint">${escapeHtml(Report.scopeNote())} Kedua tanggal termasuk dalam periode.</div>
      <div id="report-form-feedback" class="report-form-feedback" role="status" aria-live="polite"></div>
      </form>
    </section>
    <section class="report-summary" aria-label="Ringkasan periode">${report.summary.map(item=>`<div class="report-summary-card"><span>${escapeHtml(item.label)}</span><strong class="${item.key==='done'?'report-done':''}">${item.value}</strong></div>`).join('')}</section>
    <section class="panel report-table-panel"><div class="panel-header report-heading"><div><div class="panel-title">Daftar Work Order · ${escapeHtml(member)}</div><div class="panel-subtitle">WO masuk ${escapeHtml(Report.periodText(from,to))} (WIB) · ${rows.length} WO</div></div><span class="report-sync">Sinkron: ${escapeHtml(Report.timestampText(state.reportSync))}</span></div>
    ${rows.length?`<div class="report-table-scroll"><table class="report-table"><thead><tr><th scope="col">No.</th><th scope="col">Tanggal masuk</th><th scope="col">Work Order / ID</th><th scope="col">Status terkini</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${row.number}</td><td class="report-date">${escapeHtml(Report.dateText(row.createdAt))}</td><td><strong>${escapeHtml(row.title)}</strong><small>${escapeHtml(row.ref)}</small></td><td>${STATUS[row.status]?statusPill(row.status):escapeHtml(row.statusLabel)}</td></tr>`).join('')}</tbody></table></div>`:`<div class="report-empty"><strong>Tidak ada Work Order dalam periode ini</strong><p>Silakan ganti admin atau rentang tanggal. PDF tetap dapat diunduh sebagai laporan nihil.</p></div>`}
    <div class="report-table-foot">Setiap WO ditampilkan satu kali sesuai status terkini di spreadsheet.</div></section>`;
  }

  async function refreshReport() {
    if (!state.adminMode || state.reportRefreshing || state.reportDownloading) return;
    if ($('#report-filter-form') && !applyReportFilters()) return;
    state.reportRefreshing = true;
    render();
    const ok = await loadData({quiet:true});
    state.reportRefreshing = false;
    render();
    toast(ok && state.reportAuth ? 'Data laporan diperbarui.' : 'Data laporan belum dapat diverifikasi.', ok && state.reportAuth ? 'success' : 'error');
  }

  async function downloadReport() {
    if (!state.adminMode || !state.reportAuth || !state.connected || state.reportDownloading || state.reportRefreshing) return;
    let report;
    try { report=getReport(); } catch(e) { toast(e.message,'error'); return; }
    state.reportDownloading=true;
    const actorAtStart=state.actor;
    render();
    try {
      const bytes=await Report.createPdf(report);
      if(!state.adminMode || !state.reportAuth || state.actor!==actorAtStart) return;
      const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      const anchor=document.createElement('a');
      anchor.href=url;
      anchor.download=`Laporan-WO-${report.member.replace(/[^a-z0-9]+/gi,'-')}-${report.from}_sd_${report.to}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      toast('Laporan PDF siap diunduh.','success');
    } catch(e) {
      toast(e.message || 'Gagal membuat laporan PDF.','error');
    } finally {
      state.reportDownloading=false;
      render();
    }
  }

  function partnershipStatusPill(status) {
    const map = {
      'Aktif': 'active',
      'Perlu Perpanjangan': 'renewal',
      'Dalam Proses': 'process',
      'Berakhir': 'ended'
    };
    return `<span class="partner-status ${map[status] || 'active'}">${escapeHtml(status || 'Aktif')}</span>`;
  }

  function partnerInitials(name) {
    const words = String(name || 'Mitra').trim().split(/\s+/).filter(Boolean);
    if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
    return String(words[0] || 'M').slice(0, 2).toUpperCase();
  }

  function renderPartnerships() {
    const filtered = state.partnerships.filter(item => {
      const text = `${item.partnerName || ''} ${item.party1 || ''} ${item.party2 || ''} ${item.mouNumber || ''}`.toLowerCase();
      return (!state.partnershipSearch || text.includes(state.partnershipSearch.toLowerCase()))
        && (state.partnershipStatusFilter === 'all' || item.status === state.partnershipStatusFilter);
    }).sort((a, b) => String(a.partnerName || '').localeCompare(String(b.partnerName || '')));
    const active = state.partnerships.filter(item => item.status === 'Aktif').length;
    const renewal = state.partnerships.filter(item => item.status === 'Perlu Perpanjangan').length;
    const uploaded = state.partnerships.filter(item => safeUrl(item.driveUrl)).length;
    const uploadedDisplay = state.adminMode ? uploaded : '—';
    return `${renderSetupAlert()}
      <div class="partner-intro panel"><div><div class="eyebrow">CLIENTS &amp; PARTNERSHIPS</div><h2>Relasi kerja, terkelola dalam satu tempat.</h2><p>Kelola klien, perusahaan, instansi, dan mitra kolaborasi beserta identitas, masa berlaku, serta dokumen pendukungnya.</p></div><button class="button button-primary" data-action="new-partnership">＋ Tambah Relasi</button></div>
      <div class="stats-grid partner-stats">
        <div class="stat-card"><div class="stat-top"><span>Total Relasi</span><span class="stat-icon blue">⇄</span></div><div class="stat-value">${state.partnerships.length}</div><div class="stat-foot">Klien dan mitra tercatat</div></div>
        <div class="stat-card"><div class="stat-top"><span>Aktif</span><span class="stat-icon green">✓</span></div><div class="stat-value">${active}</div><div class="stat-foot">Relasi yang masih berjalan</div></div>
        <div class="stat-card"><div class="stat-top"><span>Perlu Perpanjangan</span><span class="stat-icon amber">◷</span></div><div class="stat-value">${renewal}</div><div class="stat-foot">Perlu ditindaklanjuti</div></div>
        <div class="stat-card"><div class="stat-top"><span>Dokumen Tersimpan</span><span class="stat-icon violet">▤</span></div><div class="stat-value">${uploadedDisplay}</div><div class="stat-foot">Dokumen MOU di Drive</div></div>
      </div>
      <div class="toolbar partner-toolbar"><div class="toolbar-left"><div class="search-box"><span class="search-symbol">⌕</span><input id="partner-search" type="search" placeholder="Cari klien, perusahaan, atau nomor MOU..." value="${escapeHtml(state.partnershipSearch)}"></div></div><div class="toolbar-right"><select class="filter-select" id="partner-status-filter"><option value="all">Semua status</option>${['Aktif','Perlu Perpanjangan','Dalam Proses','Berakhir'].map(status => `<option value="${status}" ${state.partnershipStatusFilter === status ? 'selected' : ''}>${status}</option>`).join('')}</select><span class="partner-result-count">${filtered.length} relasi</span></div></div>
      <div class="partner-grid">${filtered.length ? filtered.map(partnershipCard).join('') : emptyState('Relasi tidak ditemukan', state.partnerships.length ? 'Coba ubah kata kunci atau filter status.' : 'Data klien dan mitra akan muncul di sini.')}</div>`;
  }

  function partnershipCard(item) {
    const driveUrl = safeUrl(item.driveUrl);
    const logoUrl = safeUrl(item.logoUrl);
    const period = item.periodLabel || (item.endDate ? `Sampai ${formatDate(item.endDate)}` : 'Masa berlaku belum diisi');
    const mou = !state.adminMode ? '<span class="muted-value">Detail khusus admin</span>' : (item.mouNumber ? escapeHtml(item.mouNumber) : '<span class="muted-value">Belum diisi</span>');
    const documentLink = !state.adminMode
      ? '<span class="muted-value">Detail khusus admin</span>'
      : (driveUrl ? `<a class="portfolio-link" href="${escapeHtml(driveUrl)}" target="_blank" rel="noopener">Buka dokumen MOU ↗</a>` : '<span class="muted-value">Belum diunggah</span>');
    const logoMark = logoUrl
      ? `<div class="partner-mark partner-mark-image"><img src="${escapeHtml(logoUrl)}" alt="Logo ${escapeHtml(item.partnerName || 'mitra')}" loading="lazy" referrerpolicy="no-referrer"></div>`
      : `<div class="partner-mark partner-mark-fallback" aria-label="Inisial ${escapeHtml(item.partnerName || 'mitra')}">${escapeHtml(partnerInitials(item.partnerName))}</div>`;
    const actions = state.adminMode
      ? `<button class="action-button" data-edit-partnership="${escapeHtml(item.id)}">Edit data / logo</button><button class="action-button primary" data-upload-mou="${escapeHtml(item.id)}">${driveUrl ? 'Ganti MOU' : 'Upload MOU'}</button>`
      : `<button class="action-button" data-action="admin-login">Masuk admin untuk mengedit</button>`;
    return `<article class="partner-card"><div class="partner-card-head"><div class="partner-brand-identity">${logoMark}<div class="partner-card-heading"><div class="partner-card-kicker">CLIENT / PARTNER</div><h3>${escapeHtml(item.partnerName || 'Mitra')}</h3><span>${escapeHtml(period)}</span></div></div>${partnershipStatusPill(item.status)}</div><div class="partner-parties"><div><small>PIHAK 1</small><strong>${escapeHtml(item.party1 || '—')}</strong></div><span>↔</span><div><small>PIHAK 2</small><strong>${escapeHtml(item.party2 || item.partnerName || '—')}</strong></div></div><div class="partner-details"><div><small>Nomor MOU</small><strong>${mou}</strong></div><div><small>Dokumen</small><strong>${documentLink}</strong></div></div>${item.notes ? `<p class="partner-notes">${escapeHtml(item.notes)}</p>` : ''}<div class="partner-card-actions">${actions}</div></article>`;
  }

  function openPartnershipModal(id = '') {
    if (!state.adminMode || !state.adminPassword) { openAdminModal(); return; }
    const item = state.partnerships.find(record => record.id === id) || {};
    const isEdit = Boolean(item.id);
    showModal(isEdit ? 'Edit Relasi' : 'Tambah Relasi', 'CLIENT / PARTNERSHIP', `
      <form id="partnership-form">
        <div class="form-grid">
          <div class="form-field full"><label for="partnerName">Nama klien / perusahaan / mitra *</label><input id="partnerName" name="partnerName" maxlength="150" value="${escapeHtml(item.partnerName || '')}" placeholder="Nama perusahaan / instansi" required></div>
          <div class="form-field"><label for="party1">Pihak 1 *</label><input id="party1" name="party1" maxlength="150" value="${escapeHtml(item.party1 || '')}" placeholder="Nama pihak pertama / perusahaan kamu" required></div>
          <div class="form-field"><label for="party2">Pihak 2 *</label><input id="party2" name="party2" maxlength="150" value="${escapeHtml(item.party2 || item.partnerName || '')}" placeholder="Nama pihak kedua / klien" required></div>
          <div class="form-field"><label for="mouNumber">Nomor MOU</label><input id="mouNumber" name="mouNumber" maxlength="100" value="${escapeHtml(item.mouNumber || '')}" placeholder="Kosongkan jika belum ada"></div>
          <div class="form-field"><label for="status">Status kerja sama</label><select id="status" name="status">${['Aktif','Perlu Perpanjangan','Dalam Proses','Berakhir'].map(status => `<option ${String(item.status || 'Aktif') === status ? 'selected' : ''}>${status}</option>`).join('')}</select></div>
          <div class="form-field"><label for="periodLabel">Masa berlaku (teks)</label><input id="periodLabel" name="periodLabel" maxlength="80" value="${escapeHtml(item.periodLabel || '')}" placeholder="Contoh: Sampai 2026"></div>
          <div class="form-field"><label for="startDate">Tanggal mulai <span class="optional">(opsional)</span></label><input id="startDate" name="startDate" type="date" value="${escapeHtml(item.startDate || '')}"></div>
          <div class="form-field"><label for="endDate">Tanggal berakhir <span class="optional">(opsional)</span></label><input id="endDate" name="endDate" type="date" value="${escapeHtml(item.endDate || '')}"></div>
          <div class="form-field full"><label for="driveUrl">Link Google Drive MOU <span class="optional">(opsional)</span></label><input id="driveUrl" name="driveUrl" type="url" value="${escapeHtml(item.driveUrl || '')}" placeholder="https://drive.google.com/..."></div>
          <div class="form-field full"><label for="partner-logo">Logo klien / perusahaan <span class="optional">(opsional)</span></label><div class="partner-logo-input-row">${item.logoUrl ? `<img class="partner-logo-preview" src="${escapeHtml(safeUrl(item.logoUrl))}" alt="Logo ${escapeHtml(item.partnerName || 'mitra')} saat ini" referrerpolicy="no-referrer">` : '<div class="partner-logo-preview partner-logo-placeholder">⇄</div>'}<div class="partner-logo-file"><input id="partner-logo" name="partnerLogo" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"><div class="form-hint">PNG, JPG, atau WEBP. Maksimal 3 MB. Logo akan disimpan di folder khusus Google Drive dan ditampilkan pada direktori relasi.</div></div></div>${item.logoUrl ? '<div class="form-hint">Logo saat ini sudah tersimpan di Drive. Pilih file baru hanya jika ingin menggantinya.</div>' : ''}</div>
          <div class="form-field full"><label for="notes">Catatan <span class="optional">(opsional)</span></label><textarea id="notes" name="notes" maxlength="1500" placeholder="Catatan kerja sama, ruang lingkup, atau informasi perpanjangan...">${escapeHtml(item.notes || '')}</textarea></div>
        </div>
        <div class="admin-note">Logo ditampilkan pada direktori relasi. Dokumen MOU tetap terpisah dan mengikuti pengaturan akses Google Drive.</div>
        <div class="form-actions"><button type="button" class="button button-quiet" data-close-modal>Batal</button><button type="submit" class="button button-primary" id="save-partnership">Simpan Relasi</button></div>
      </form>`);
    $('#partnership-form').dataset.id = item.id || '';
    $('#partnership-form').addEventListener('submit', submitPartnership);
  }

  async function submitPartnership(event) {
    event.preventDefault();
    if (!state.adminMode || !state.adminPassword) { toast('Masuk sebagai admin terlebih dahulu.', 'error'); return; }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const record = Object.fromEntries(form.entries());
    const logoFile = $('#partner-logo')?.files?.[0] || null;
    delete record.partnerLogo;
    const editing = state.partnerships.find(item => item.id === (event.currentTarget.dataset.id || ''));
    if (editing) record.id = editing.id;
    const driveUrl = record.driveUrl ? safeUrl(record.driveUrl) : '';
    if (record.driveUrl && !driveUrl) { toast('Link Drive harus menggunakan URL http atau https.', 'error'); return; }
    if (logoFile) {
      const allowedLogoTypes = ['image/png', 'image/jpeg', 'image/webp'];
      if (!allowedLogoTypes.includes(logoFile.type)) { toast('Format logo harus PNG, JPG, atau WEBP.', 'error'); return; }
      if (logoFile.size > 3 * 1024 * 1024) { toast('Ukuran logo maksimal 3 MB.', 'error'); return; }
    }
    const button = $('#save-partnership');
    button.disabled = true;
    button.textContent = 'Menyimpan data...';
    try {
      await postData({ action: 'savePartnership', adminPassword: state.adminPassword, actor: state.actor, record });
      await sleep(1000);
      await loadData({ quiet: true });
      let savedItem = state.partnerships.find(item => item.id === record.id)
        || state.partnerships.find(item => item.partnerName === record.partnerName && item.party2 === record.party2);
      if (!savedItem) throw new Error('Data belum terkonfirmasi. Periksa koneksi dan password admin.');
      formElement.dataset.id = savedItem.id;
      if (logoFile) {
        button.textContent = 'Mengunggah logo ke Drive...';
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('File logo tidak dapat dibaca.'));
          reader.readAsDataURL(logoFile);
        });
        const base64 = dataUrl.split(',')[1] || '';
        await postData({ action: 'uploadPartnershipLogo', adminPassword: state.adminPassword, actor: state.actor, partnershipId: savedItem.id, fileName: logoFile.name, mimeType: logoFile.type, base64 });
        await sleep(1400);
        await loadData({ quiet: true });
        savedItem = state.partnerships.find(item => item.id === savedItem.id);
        if (!savedItem || !safeUrl(savedItem.logoUrl)) {
          button.disabled = false;
          button.textContent = 'Simpan Relasi';
          toast('Data relasi tersimpan, tetapi logo belum terkonfirmasi di Drive. Coba unggah kembali.', 'error');
          return;
        }
      }
      closeModal();
      toast(logoFile ? 'Data dan logo berhasil disimpan ke Google Drive.' : 'Data relasi berhasil disimpan.', 'success');
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Simpan Relasi';
      toast(error.message || 'Gagal menyimpan relasi.', 'error');
    }
  }

  function openMouUploadModal(id) {
    if (!state.adminMode || !state.adminPassword) { openAdminModal(); return; }
    const item = state.partnerships.find(record => record.id === id);
    if (!item) return;
    showModal('Upload Dokumen MOU', 'SAVE TO GOOGLE DRIVE', `
      <form id="mou-upload-form">
        <div class="partner-upload-target"><strong>${escapeHtml(item.partnerName)}</strong><span>${escapeHtml(item.periodLabel || 'Masa berlaku belum diisi')}</span></div>
        <div class="form-field"><label for="mou-file">Pilih dokumen MOU *</label><input id="mou-file" name="file" type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required><div class="form-hint">Format PDF, DOC, atau DOCX. Maksimal 8 MB. File disimpan di folder dokumen MOU pada Google Drive.</div></div>
        <div class="admin-note">Dokumen akan tersimpan di Google Drive akun yang menjalankan Apps Script. Jika Silvi menggunakan akun Google berbeda, bagikan folder MOU kepadanya agar ia dapat membuka dokumen.</div>
        <div class="form-actions"><button type="button" class="button button-quiet" data-close-modal>Batal</button><button type="submit" class="button button-primary" id="upload-mou-button">Upload ke Drive</button></div>
      </form>`);
    $('#mou-upload-form').addEventListener('submit', event => submitMouUpload(event, item));
  }

  async function submitMouUpload(event, item) {
    event.preventDefault();
    const file = $('#mou-file').files[0];
    if (!file) { toast('Pilih file MOU terlebih dahulu.', 'error'); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Ukuran file maksimal 8 MB.', 'error'); return; }
    const allowed = ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowed.includes(file.type)) { toast('Format file harus PDF, DOC, atau DOCX.', 'error'); return; }
    const button = $('#upload-mou-button');
    button.disabled = true;
    button.textContent = 'Mengunggah...';
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('File tidak dapat dibaca.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.split(',')[1] || '';
      await postData({ action: 'uploadMou', adminPassword: state.adminPassword, actor: state.actor, partnershipId: item.id, fileName: file.name, mimeType: file.type, base64 });
      await sleep(1400);
      await loadData({ quiet: true });
      const updated = state.partnerships.find(record => record.id === item.id);
      if (updated && safeUrl(updated.driveUrl)) { closeModal(); toast('MOU berhasil disimpan ke Google Drive.', 'success'); }
      else { button.disabled = false; button.textContent = 'Upload ke Drive'; toast('Upload belum terkonfirmasi. Periksa izin Drive dan Apps Script.', 'error'); }
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Upload ke Drive';
      toast(error.message || 'Gagal mengunggah MOU.', 'error');
    }
  }

  function render() {
    document.body.dataset.page = state.page;
    const titles = {
      overview: ['WORKSPACE OVERVIEW', 'Semua pekerjaan, satu ruang kerja.'],
      orders: ['WORK MANAGEMENT', 'Semua pekerjaan, satu tempat.'],
      'portfolio-nazzar': ['PERSONAL PORTFOLIO', 'Nazzar Arobbi'],
      'portfolio-silvi': ['PERSONAL PORTFOLIO', 'Silvi Qotrun Nada'],
      timeline: ['ACTIVITY HISTORY', 'Setiap progress punya ceritanya.'],
      reports: ['PROGRESS REPORT', 'Laporan progress pekerjaan.'],
      partnerships: ['CLIENTS & PARTNERSHIPS', 'Klien dan kolaborasi, tercatat rapi.']
    };
    const [eyebrow, title] = titles[state.page] || titles.overview;
    $('#page-eyebrow').textContent = eyebrow;
    $('#page-title').textContent = title;
    $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.page === state.page));
    $('#nav-order-count').textContent = String(state.orders.length);
    const partnerCount = $('#nav-partner-count');
    if (partnerCount) partnerCount.textContent = String(state.partnerships.length);
    const adminButton = $('#admin-button');
    adminButton.textContent = state.adminMode ? `Admin: ${memberInfo(state.actor).short} · Keluar` : 'Masuk Admin';
    adminButton.className = state.adminMode ? 'button button-quiet' : 'button button-quiet';

    if (state.loading && !state.orders.length) {
      content.innerHTML = `<div class="loading-panel"><div class="loader"></div><p>Menyiapkan workspace...</p></div>`;
      return;
    }

    const pages = {
      overview: renderOverview,
      orders: renderOrders,
      'portfolio-nazzar': () => renderPortfolio('nazzar'),
      'portfolio-silvi': () => renderPortfolio('silvi'),
      timeline: renderTimeline,
      reports: renderReports,
      partnerships: renderPartnerships
    };
    content.innerHTML = `<div class="page-enter">${(pages[state.page] || renderOverview)()}</div>`;
    bindDynamicEvents();
  }

  function bindDynamicEvents() {
    $$('[data-page]', content).forEach(button => button.addEventListener('click', () => navigate(button.dataset.page)));
    $$('[data-action]', content).forEach(button => button.addEventListener('click', () => {
      const action = button.dataset.action;
      if (action === 'new-wo') openNewWoModal();
      if (action === 'admin-login') openAdminModal();
      if (action === 'new-partnership') openPartnershipModal();
      if (action === 'refresh-report') refreshReport();
    }));
    $$('[data-edit-partnership]', content).forEach(button => button.addEventListener('click', () => openPartnershipModal(button.dataset.editPartnership)));
    $$('[data-upload-mou]', content).forEach(button => button.addEventListener('click', () => openMouUploadModal(button.dataset.uploadMou)));
    $$('[data-transition]', content).forEach(button => button.addEventListener('click', () => transitionOrder(button.dataset.id, button.dataset.transition)));

    const reportForm = $('#report-filter-form');
    if (reportForm) {
      reportForm.addEventListener('input', () => {
        const feedback = $('#report-form-feedback');
        feedback.classList.remove('report-error');
        feedback.textContent = 'Klik Tampilkan untuk memperbarui preview, atau langsung Download PDF dengan pilihan ini.';
        $$('[data-report-preset]', content).forEach(button => {button.classList.remove('selected');button.setAttribute('aria-pressed','false');});
      });
      reportForm.addEventListener('submit', event => {
        event.preventDefault();
        if (state.reportDownloading || state.reportRefreshing || !applyReportFilters()) return;
        if (event.submitter?.value === 'download') downloadReport();
        else render();
      });
      $$('[data-report-preset]', content).forEach(button => button.addEventListener('click', () => {
        const period=Report.preset(button.dataset.reportPreset);
        $('#report-from').value=period.from;
        $('#report-to').value=period.to;
        if (applyReportFilters()) render();
      }));
    }
    const search = $('#order-search');
    if (search) search.addEventListener('input', event => { state.search = event.target.value; const pos = event.target.selectionStart; render(); const next = $('#order-search'); next.focus(); next.setSelectionRange(pos, pos); });
    const statusFilter = $('#status-filter');
    if (statusFilter) statusFilter.addEventListener('change', event => { state.statusFilter = event.target.value; render(); });
    const assigneeFilter = $('#assignee-filter');
    if (assigneeFilter) assigneeFilter.addEventListener('change', event => { state.assigneeFilter = event.target.value; render(); });
    const partnerSearch = $('#partner-search');
    if (partnerSearch) partnerSearch.addEventListener('input', event => { state.partnershipSearch = event.target.value; const pos = event.target.selectionStart; render(); const next = $('#partner-search'); if (next) { next.focus(); next.setSelectionRange(pos, pos); } });
    const partnerStatusFilter = $('#partner-status-filter');
    if (partnerStatusFilter) partnerStatusFilter.addEventListener('change', event => { state.partnershipStatusFilter = event.target.value; render(); });
  }

  function navigate(page) {
    if (!['overview', 'orders', 'portfolio-nazzar', 'portfolio-silvi', 'timeline', 'reports', 'partnerships'].includes(page)) return;
    state.page = page;
    $('#sidebar').classList.remove('open');
    render();
  }

  // Global event bindings
  $$('.nav-item').forEach(button => button.addEventListener('click', () => navigate(button.dataset.page)));
  $('#new-wo-button').addEventListener('click', openNewWoModal);
  $('#admin-button').addEventListener('click', () => state.adminMode ? logoutAdmin() : openAdminModal());
  $('#close-modal').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', event => { if (event.target === modalBackdrop) closeModal(); });
  modalContent.addEventListener('click', event => { if (event.target.closest('[data-close-modal]')) closeModal(); });
  $('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });

  if (isConfigured()) {
    loadData();
  } else {
    state.loading = false;
    render();
    setConnection('Belum terhubung', 'error');
  }
})();
