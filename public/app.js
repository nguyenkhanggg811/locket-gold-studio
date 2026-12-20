let adminToken = '';
let configData = null;
let currentTab = 'notes';

const BONUS_APPS = ['youtube', 'spotify', 'soundcloud', 'meitu', 'wink', 'duolingo'];

async function init() {
  const res = await fetch('/api/config');
  configData = await res.json();
  document.body.dataset.theme = configData.theme;
  if (configData.festiveMusicUrl) {
    document.getElementById('festiveAudio').src = configData.festiveMusicUrl;
  }
  renderPlans();
  renderTab();
}

function renderPlans() {
  const wrap = document.getElementById('plansGrid');
  wrap.innerHTML = '';
  configData.plans.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'plan-card';
    el.innerHTML = `<div>${p.badge}</div><h3>${p.name}</h3><p><strong>${p.price.toLocaleString('vi-VN')}đ</strong></p><button type="button">Chọn gói</button>`;
    el.querySelector('button').onclick = () => checkout(p.id);
    wrap.appendChild(el);
  });
}

document.getElementById('lookupBtn').onclick = async () => {
  const input = document.getElementById('usernameInput').value.trim();
  if (!input) return;
  const res = await fetch(`/api/lookup?input=${encodeURIComponent(input)}`);
  const data = await res.json();
  document.getElementById('lookupResult').textContent = JSON.stringify(data);
};

async function checkout(planId) {
  const username = document.getElementById('usernameInput').value.trim();
  const res = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, planId })
  });
  const data = await res.json();
  const box = document.getElementById('checkoutResult');
  box.classList.remove('hidden');
  if (!res.ok) return (box.innerHTML = `<p>${data.error}</p>`);
  box.innerHTML = `
    <p>Mã đơn: <strong>${data.order.code}</strong> — Nick: <strong>@${data.order.username}</strong></p>
    <p>CK: <strong>${data.bank.bankCode}</strong> | STK: <strong>${data.bank.accountNumber}</strong> | <strong>${data.bank.accountName}</strong></p>
    ${data.order.amount > 0 ? `<img src="${data.qrUrl}" alt="VietQR" style="max-width:260px;border-radius:12px" />` : '<p>Gói dùng thử 0đ — báo Admin kích hoạt.</p>'}
  `;
}

// Trung tâm tùy chỉnh
document.getElementById('customTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  currentTab = btn.dataset.tab;
  document.querySelectorAll('#customTabs button').forEach((b) => b.classList.toggle('active', b === btn));
  renderTab();
});

function getTargetUser() {
  const u = (document.getElementById('targetUserInput').value || document.getElementById('usernameInput').value || '').replace(/^@/, '').trim();
  if (!u) { alert('Nhập username nick trước.'); return null; }
  if (!adminToken) { alert('Mở Admin và đăng nhập trước.'); return null; }
  return encodeURIComponent(u);
}

async function callBot(endpoint, method = 'GET', body = null) {
  const res = await fetch(`/api/bot${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  document.getElementById('botOutput').textContent = JSON.stringify(data, null, 2);
  return data;
}

function renderTab() {
  const box = document.getElementById('tabBody');
  if (currentTab === 'notes') {
    box.innerHTML = `
      <div class="lookup-row">
        <input id="noteText" placeholder="Nội dung ghi chú ghim (vd: ☕ Cà phê)" />
        <input id="noteTheme" value="random" placeholder="theme hoặc random" />
        <label class="inline"><input id="noteSnow" type="checkbox" checked /> Tuyết rơi</label>
        <button id="pinNoteBtn" type="button">Ghim Note</button>
        <button id="unpinNoteBtn" type="button">Gỡ ghim</button>
      </div>`;
    document.getElementById('pinNoteBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/pinned-note`, 'POST', {
        text: document.getElementById('noteText').value,
        theme: document.getElementById('noteTheme').value || 'random',
        snow: document.getElementById('noteSnow').checked
      });
    };
    document.getElementById('unpinNoteBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/pinned-note`, 'DELETE');
    };
  } else if (currentTab === 'apps') {
    box.innerHTML = `
      <div class="apps-grid">
        ${BONUS_APPS.map((app) => `<button data-app="${app}" type="button">${app.toUpperCase()} (Tắt)</button>`).join('')}
      </div>
      <button id="resetAppsBtn" type="button">Bật lại cả 6 app</button>`;
    box.querySelectorAll('button[data-app]').forEach((b) => {
      b.onclick = async () => {
        const u = getTargetUser(); if (!u) return;
        const nextState = b.dataset.state !== 'true';
        b.dataset.state = String(nextState);
        b.textContent = `${b.dataset.app.toUpperCase()} (${nextState ? 'Bật' : 'Tắt'})`;
        await callBot(`/accounts/${u}/bonus-apps/${b.dataset.app}`, 'PUT', { enabled: nextState });
      };
    });
    document.getElementById('resetAppsBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/bonus-apps`, 'DELETE');
    };
  } else if (currentTab === 'prefs') {
    box.innerHTML = `
      <div class="lookup-row">
        <input id="goldSinceInput" placeholder="gold_since (vd: 19/05/2005)" />
        <select id="streakStyle">
          <option value="hourglass_spinning">hourglass_spinning</option>
          <option value="hourglass">hourglass</option>
          <option value="flame">flame</option>
        </select>
        <button id="savePrefsBtn" type="button">Lưu Preferences</button>
        <button id="previewBtn" type="button">Xem Preview</button>
      </div>`;
    document.getElementById('savePrefsBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/preferences`, 'PUT', {
        gold_since: document.getElementById('goldSinceInput').value || undefined,
        streak_style: document.getElementById('streakStyle').value
      });
    };
    document.getElementById('previewBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/preferences/preview`, 'GET');
    };
  } else if (currentTab === 'music') {
    box.innerHTML = `
      <div class="lookup-row">
        <select id="musicPreset">
          <option value="lofi">lofi</option>
          <option value="synth">synth</option>
          <option value="musicbox">musicbox</option>
        </select>
        <button id="saveMusicBtn" type="button">Cập nhật Đĩa nhạc</button>
      </div>`;
    document.getElementById('saveMusicBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/music-note`, 'PUT', {
        fx_enabled: true,
        audio_mode: 'preset',
        preset: document.getElementById('musicPreset').value
      });
    };
  } else {
    box.innerHTML = `
      <div class="lookup-row">
        <button id="diagBtn" type="button">Chẩn đoán lỗi (/diagnose)</button>
        <button id="rotateDnsBtn" type="button">Xoay link DNS</button>
      </div>`;
    document.getElementById('diagBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/diagnose`, 'GET');
    };
    document.getElementById('rotateDnsBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/dns/rotate`, 'POST', {});
    };
  }
}

// Hiệu ứng bấm màn hình
let activeParticles = 0;
document.addEventListener('click', (e) => {
  if (e.target.closest('button, input, select, a, .card')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (activeParticles > 18) return;
  activeParticles++;
  const el = document.createElement('span');
  el.className = 'floating-particle';
  el.textContent = Math.random() > 0.4 ? '❤️' : '❄️';
  el.style.left = `${e.clientX}px`;
  el.style.top = `${e.clientY}px`;
  document.body.appendChild(el);
  setTimeout(() => { el.remove(); activeParticles--; }, 900);
});

// Nhạc lễ hội
const audio = document.getElementById('festiveAudio');
const musicBtn = document.getElementById('musicBtn');
musicBtn.onclick = async () => {
  if (!audio.src) return alert('Vào Admin dán link MP3/OGG nhạc lễ hội trước.');
  if (audio.paused) { await audio.play(); musicBtn.textContent = '♪ Nhạc Noel: Bật'; }
  else { audio.pause(); musicBtn.textContent = '♪ Nhạc Noel: Tắt'; }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !audio.paused) { audio.pause(); musicBtn.textContent = '♪ Nhạc Noel: Tắt'; }
});

// Admin
document.getElementById('openAdminBtn').onclick = () => document.getElementById('adminPanel').classList.toggle('hidden');
document.getElementById('adminLoginBtn').onclick = async () => {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: document.getElementById('adminUser').value,
      password: document.getElementById('adminPass').value
    })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Đăng nhập lỗi');
  adminToken = data.token;
  document.getElementById('adminLogin').classList.add('hidden');
  document.getElementById('adminDashboard').classList.remove('hidden');
  loadAdmin();
};

async function loadAdmin() {
  const res = await fetch('/api/admin/overview', { headers: { Authorization: `Bearer ${adminToken}` } });
  const data = await res.json();
  document.getElementById('walletInfo').textContent = `Ví bot: ${JSON.stringify(data.wallet)}`;
  document.getElementById('maintenanceToggle').checked = data.config.maintenance;
  document.getElementById('musicUrlInput').value = data.config.festiveMusicUrl || '';
  const list = document.getElementById('ordersList');
  list.innerHTML = '';
  (data.orders || []).forEach((o) => {
    const row = document.createElement('div');
    row.className = 'order-row';
    row.innerHTML = `<span>${o.code} · @${o.username} · ${o.planId} · <strong>${o.status}</strong></span><button type="button">Kích hoạt</button>`;
    row.querySelector('button').onclick = async () => {
      await fetch(`/api/admin/orders/${o.code}/fulfill`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      loadAdmin();
    };
    list.appendChild(row);
  });
}

document.getElementById('saveConfigBtn').onclick = async () => {
  await fetch('/api/admin/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      maintenance: document.getElementById('maintenanceToggle').checked,
      festiveMusicUrl: document.getElementById('musicUrlInput').value
    })
  });
  await init();
  await loadAdmin();
};

init();
