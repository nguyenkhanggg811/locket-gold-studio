let adminToken = '';
let config = null;
let currentTab = 'notes';

const API_BONUS_APPS = ['youtube', 'spotify', 'soundcloud', 'meitu', 'wink', 'duolingo'];
const DEMO_19_APPS = [
  'Locket Gold', 'YouTube', 'Spotify', 'SoundCloud', 'Meitu', 'Wink', 'Duolingo',
  'CapCut', 'PicsArt', 'Remini', 'VSCO', 'Lightroom', 'Figma', 'Notion',
  'Canva', 'ChatGPT', 'Grammarly', 'Discord', 'Telegram'
];
const SAMPLE_FRAMES = [
  { name: 'Hóa Đơn Tình Yêu Noel', cat: 'noel', tag: 'Xmas 2026' },
  { name: 'Photobooth Nhung Đỏ', cat: 'noel', tag: '4-Cut' },
  { name: 'Now Playing Music Booth', cat: 'trend', tag: 'Hot' },
  { name: 'AI Anime Tuyết Rơi', cat: 'ai', tag: 'AI HD' },
  { name: 'Nơ Đỏ Coquette', cat: 'trend', tag: '2-Cut' },
  { name: 'Cyberpunk Gold', cat: 'ai', tag: 'VIP' }
];
const FAQ_ITEMS = [
  ['Cài DNS có đụng iCloud không?', 'Không. Chỉ cài cấu hình DNS qua Safari, không hỏi mật khẩu hay OTP.'],
  ['Khác gì giữa 6 app API và 19 app hiển thị?', 'API v1.4 của bot điều khiển thật 6 công tắc tặng kèm; danh sách 19 app ở trên là khối tham khảo giao diện.'],
  ['Không có terminal thì sửa web thế nào?', 'Sửa trực tiếp trên GitHub (web hoặc app điện thoại), Render tự deploy lại.']
];

function getTargetUser() {
  const raw = document.getElementById('targetUserInput').value || document.getElementById('usernameInput').value || '';
  const clean = raw.replace(/^@/, '').trim();
  if (!clean) { alert('Nhập username nick trước.'); return null; }
  if (!adminToken) { alert('Đăng nhập Admin trước để gọi API bot.'); return null; }
  return encodeURIComponent(clean);
}

async function callBot(endpoint, method = 'GET', body = null) {
  const url = `/api/bot?endpoint=${encodeURIComponent(endpoint)}&method=${method}`;
  const res = await fetch(url, {
    method: method === 'GET' ? 'GET' : 'POST',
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

function renderDemoApps() {
  document.getElementById('demoAppsGrid').innerHTML = DEMO_19_APPS.map((a) => `<span class="chip">${a}</span>`).join('');
}

function renderFrames() {
  const q = document.getElementById('frameSearch').value.trim().toLowerCase();
  const cat = document.getElementById('frameCat').value;
  const list = SAMPLE_FRAMES.filter((f) => (cat === 'all' || f.cat === cat) && f.name.toLowerCase().includes(q));
  document.getElementById('framesGrid').innerHTML = list.map((f) => `
    <div class="card">
      <div class="chip">${f.tag}</div>
      <h3 style="margin:10px 0 6px">${f.name}</h3>
      <button type="button" onclick="document.getElementById('targetUserInput').scrollIntoView({behavior:'smooth'})">Dùng ở Trung tâm</button>
    </div>
  `).join('');
}

function renderPlans() {
  const grid = document.getElementById('plansGrid');
  grid.innerHTML = '';
  config.plans.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'card';
    el.innerHTML = `
      <span class="pill">${p.badge}</span>
      <h3 style="margin:10px 0 4px">${p.name}</h3>
      <div><span class="price-old">${p.oldPrice.toLocaleString('vi-VN')}đ</span><span class="price-now">${p.price.toLocaleString('vi-VN')}đ</span></div>
      <button type="button" style="margin-top:12px;width:100%">Chọn gói</button>`;
    el.querySelector('button').onclick = () => checkout(p.id);
    grid.appendChild(el);
  });
}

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
    <p>Mã đơn: <strong>${data.order.code}</strong> · Nick: <strong>@${data.order.username}</strong></p>
    <p>CK: <strong>${data.bank.bankCode}</strong> · STK: <strong>${data.bank.accountNumber}</strong> · <strong>${data.bank.accountName}</strong></p>
    ${data.order.amount > 0 ? `<img src="${data.qrUrl}" alt="VietQR" style="max-width:250px;border-radius:12px" />` : '<p>Gói dùng thử 0đ — vào Admin bấm Kích hoạt.</p>'}
  `;
}

function renderTab() {
  const box = document.getElementById('tabBody');
  if (currentTab === 'notes') {
    box.innerHTML = `
      <div class="lookup-box">
        <input id="noteText" placeholder="Nội dung ghi chú ghim" />
        <input id="noteTheme" value="random" placeholder="theme / random" />
        <label class="inline"><input id="noteSnow" type="checkbox" checked /> Tuyết rơi</label>
        <button id="pinBtn" type="button">Ghim Note</button>
        <button id="unpinBtn" type="button">Gỡ ghim</button>
      </div>`;
    document.getElementById('pinBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/pinned-note`, 'POST', {
        text: document.getElementById('noteText').value,
        theme: document.getElementById('noteTheme').value || 'random',
        snow: document.getElementById('noteSnow').checked
      });
    };
    document.getElementById('unpinBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/pinned-note`, 'DELETE');
    };
  } else if (currentTab === 'frames') {
    box.innerHTML = `
      <form id="frameUploadForm" class="lookup-box">
        <input name="name" placeholder="Tên khung" required />
        <input name="shots" type="number" min="1" max="4" value="4" />
        <input name="file" type="file" accept="image/*" required />
        <button type="submit">Upload Khung</button>
      </form>`;
    document.getElementById('frameUploadForm').onsubmit = async (e) => {
      e.preventDefault();
      const u = getTargetUser(); if (!u) return;
      const fd = new FormData(e.target);
      fd.append('endpoint', `/accounts/${u}/frames`);
      const res = await fetch('/api/bot-upload', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: fd });
      document.getElementById('botOutput').textContent = JSON.stringify(await res.json(), null, 2);
    };
  } else if (currentTab === 'apps') {
    box.innerHTML = `
      <div class="chips">${API_BONUS_APPS.map((a) => `<button data-app="${a}" type="button">${a.toUpperCase()}: Tắt</button>`).join('')}</div>
      <button id="resetAppsBtn" type="button" style="margin-top:10px">Bật lại cả 6 app</button>`;
    box.querySelectorAll('button[data-app]').forEach((btn) => {
      btn.onclick = async () => {
        const u = getTargetUser(); if (!u) return;
        const next = btn.dataset.on !== 'true';
        btn.dataset.on = String(next);
        btn.textContent = `${btn.dataset.app.toUpperCase()}: ${next ? 'Bật' : 'Tắt'}`;
        await callBot(`/accounts/${u}/bonus-apps/${btn.dataset.app}`, 'PUT', { enabled: next });
      };
    });
    document.getElementById('resetAppsBtn').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/bonus-apps`, 'DELETE');
    };
  } else if (currentTab === 'prefs') {
    box.innerHTML = `
      <div class="lookup-box">
        <input id="goldSince" placeholder="gold_since (vd: 19/05/2005)" />
        <select id="streakStyle">
          <option value="hourglass_spinning">hourglass_spinning</option>
          <option value="hourglass">hourglass</option>
          <option value="flame">flame</option>
        </select>
        <button id="savePrefs" type="button">Lưu</button>
        <button id="getPreview" type="button">Preview</button>
      </div>`;
    document.getElementById('savePrefs').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/preferences`, 'PUT', {
        gold_since: document.getElementById('goldSince').value || undefined,
        streak_style: document.getElementById('streakStyle').value
      });
    };
    document.getElementById('getPreview').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/preferences/preview`, 'GET');
    };
  } else if (currentTab === 'widgets') {
    box.innerHTML = `
      <form id="widgetForm" class="lookup-box">
        <input name="day" value="all" placeholder="mon..sun hoặc all" />
        <input name="file" type="file" accept="image/png,image/webp" required />
        <button type="submit">Upload Widget</button>
      </form>`;
    document.getElementById('widgetForm').onsubmit = async (e) => {
      e.preventDefault();
      const u = getTargetUser(); if (!u) return;
      const fd = new FormData(e.target);
      const day = fd.get('day') || 'all';
      fd.delete('day');
      fd.append('endpoint', `/accounts/${u}/widgets/${day}`);
      const res = await fetch('/api/bot-upload', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: fd });
      document.getElementById('botOutput').textContent = JSON.stringify(await res.json(), null, 2);
    };
  } else if (currentTab === 'music') {
    box.innerHTML = `
      <div class="lookup-box">
        <select id="preset"><option value="lofi">lofi</option><option value="synth">synth</option><option value="musicbox">musicbox</option></select>
        <button id="saveMusic" type="button">Cập nhật Đĩa nhạc</button>
      </div>`;
    document.getElementById('saveMusic').onclick = async () => {
      const u = getTargetUser(); if (!u) return;
      await callBot(`/accounts/${u}/music-note`, 'PUT', { fx_enabled: true, audio_mode: 'preset', preset: document.getElementById('preset').value });
    };
  } else {
    box.innerHTML = `
      <div class="lookup-box">
        <button id="diagBtn" type="button">Chẩn đoán</button>
        <button id="rotateBtn" type="button">Đổi mới DNS</button>
      </div>`;
    document.getElementById('diagBtn').onclick = async () => { const u = getTargetUser(); if (u) await callBot(`/accounts/${u}/diagnose`, 'GET'); };
    document.getElementById('rotateBtn').onclick = async () => { const u = getTargetUser(); if (u) await callBot(`/accounts/${u}/dns/rotate`, 'POST', {}); };
  }
}

// Tuyết rơi canvas + bấm nổ tim/tuyết
const canvas = document.getElementById('snowCanvas');
const ctx = canvas.getContext('2d');
let flakes = [];
function resizeSnow() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  flakes = Array.from({ length: 45 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1.5 + Math.random() * 2.5,
    s: 0.6 + Math.random() * 1.4
  }));
}
function tickSnow() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (const f of flakes) {
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    f.y += f.s; if (f.y > canvas.height) { f.y = -5; f.x = Math.random() * canvas.width; }
  }
  requestAnimationFrame(tickSnow);
}
window.addEventListener('resize', resizeSnow);

let fxCount = 0;
document.addEventListener('click', (e) => {
  if (e.target.closest('button, input, select, a, .card, details')) return;
  if (fxCount > 18) return;
  fxCount++;
  const el = document.createElement('span');
  el.className = 'heart-fx';
  el.textContent = Math.random() > 0.45 ? '❤️' : '❄️';
  el.style.left = `${e.clientX}px`;
  el.style.top = `${e.clientY}px`;
  document.body.appendChild(el);
  setTimeout(() => { el.remove(); fxCount--; }, 900);
});

// Privacy demo & FAQ
document.querySelectorAll('.privacy-switch button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('.privacy-switch button').forEach((x) => x.classList.toggle('active', x === b));
    document.getElementById('privacyBadge').textContent = b.dataset.privacy;
  };
});
document.getElementById('faqList').innerHTML = FAQ_ITEMS.map(([q, a]) => `<details><summary>${q}</summary><p class="muted">${a}</p></details>`).join('');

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

// Lookup & Tabs & Admin
document.getElementById('lookupBtn').onclick = async () => {
  const input = document.getElementById('usernameInput').value.trim();
  if (!input) return;
  const res = await fetch(`/api/lookup?input=${encodeURIComponent(input)}`);
  document.getElementById('lookupResult').textContent = JSON.stringify(await res.json());
};
document.getElementById('frameSearch').oninput = renderFrames;
document.getElementById('frameCat').onchange = renderFrames;
document.getElementById('customTabs').onclick = (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  currentTab = b.dataset.tab;
  document.querySelectorAll('#customTabs button').forEach((x) => x.classList.toggle('active', x === b));
  renderTab();
};
document.getElementById('openAdminBtn').onclick = () => document.getElementById('adminPanel').classList.toggle('hidden');
document.getElementById('adminLoginBtn').onclick = async () => {
  const res = await fetch('/api/admin/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: document.getElementById('adminUser').value, password: document.getElementById('adminPass').value })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Sai thông tin');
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
  const box = document.getElementById('ordersList');
  box.innerHTML = '';
  (data.orders || []).forEach((o) => {
    const row = document.createElement('div');
    row.className = 'order-row';
    row.innerHTML = `<span>${o.code} · @${o.username} · ${o.planId} · <strong>${o.status}</strong></span><button type="button">Kích hoạt</button>`;
    row.querySelector('button').onclick = async () => {
      await fetch(`/api/admin/orders/${o.code}/fulfill`, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } });
      loadAdmin();
    };
    box.appendChild(row);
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
  await boot();
  await loadAdmin();
};

async function boot() {
  const res = await fetch('/api/config');
  config = await res.json();
  document.body.dataset.theme = config.theme;
  if (config.festiveMusicUrl) document.getElementById('festiveAudio').src = config.festiveMusicUrl;
  renderDemoApps();
  renderFrames();
  renderPlans();
  renderTab();
}
resizeSnow();
tickSnow();
boot();
