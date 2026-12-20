require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json({ limit: '12mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SHOP_CONFIG = {
  brandName: 'Locket Gold Studio',
  zalo: '0359258768',
  theme: 'noel-2026',
  maintenance: false,
  festiveMusicUrl: '',
  bank: {
    bankCode: 'TCB',
    accountNumber: '5678388388',
    accountName: 'TA NGUYEN KHANG'
  },
  plans: [
    { id: 'trial', name: 'Dùng thử 24h', price: 0, badge: 'Miễn phí' },
    { id: '1y', name: 'Gói 1 Năm', price: 49000, badge: 'Phổ biến' },
    { id: 'vv', name: 'Gói Vĩnh Viễn', price: 89000, badge: 'VIP Gold' }
  ]
};

const orders = [];
const sessions = new Map();

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token || !sessions.has(token)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

async function callBotApi(endpoint, method = 'GET', body = null, extraHeaders = {}) {
  const base = process.env.BOT_API_BASE || 'https://caidat.xyz/api/v1';
  const url = `${base}${endpoint}`;
  const opts = {
    method,
    headers: {
      Authorization: `Bearer ${process.env.BOT_API_KEY}`,
      ...extraHeaders
    }
  };
  if (body !== null && method !== 'GET' && method !== 'HEAD') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) };
  } catch {
    return { status: res.status, data: { raw: text } };
  }
}

app.get('/api/config', (req, res) => {
  res.json({
    brandName: SHOP_CONFIG.brandName,
    zalo: SHOP_CONFIG.zalo,
    theme: SHOP_CONFIG.theme,
    maintenance: SHOP_CONFIG.maintenance,
    festiveMusicUrl: SHOP_CONFIG.festiveMusicUrl,
    bank: SHOP_CONFIG.bank,
    plans: SHOP_CONFIG.plans
  });
});

app.post('/api/checkout', (req, res) => {
  if (SHOP_CONFIG.maintenance) return res.status(503).json({ error: 'Hệ thống đang bảo trì' });
  const { username, planId } = req.body || {};
  const plan = SHOP_CONFIG.plans.find((p) => p.id === planId);
  if (!username || !plan) return res.status(400).json({ error: 'Thiếu username hoặc gói' });

  const cleanUser = String(username).replace(/^@/, '').trim();
  const code = 'LGS' + Date.now().toString().slice(-6);
  const order = {
    code,
    username: cleanUser,
    planId: plan.id,
    amount: plan.price,
    status: plan.price === 0 ? 'READY_TRIAL' : 'PENDING_QR',
    createdAt: new Date().toISOString()
  };
  orders.unshift(order);

  const qrUrl = `https://img.vietqr.io/image/${SHOP_CONFIG.bank.bankCode}-${SHOP_CONFIG.bank.accountNumber}-compact2.png?amount=${plan.price}&addInfo=${encodeURIComponent(code)}&accountName=${encodeURIComponent(SHOP_CONFIG.bank.accountName)}`;
  res.json({ order, qrUrl, bank: SHOP_CONFIG.bank });
});

// Tra cứu nick trước khi mua (không lộ key)
app.get('/api/lookup', async (req, res) => {
  const input = encodeURIComponent(req.query.input || '');
  const r = await callBotApi(`/lookup?input=${input}`, 'GET');
  res.status(r.status).json(r.data);
});

// Admin auth & vận hành
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { createdAt: Date.now() });
    return res.json({ token });
  }
  res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu' });
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
  const me = await callBotApi('/me', 'GET');
  res.json({ config: SHOP_CONFIG, wallet: me.data, orders });
});

app.put('/api/admin/config', requireAdmin, (req, res) => {
  const { maintenance, festiveMusicUrl, theme } = req.body || {};
  if (typeof maintenance === 'boolean') SHOP_CONFIG.maintenance = maintenance;
  if (typeof festiveMusicUrl === 'string') SHOP_CONFIG.festiveMusicUrl = festiveMusicUrl.trim();
  if (typeof theme === 'string' && theme.trim()) SHOP_CONFIG.theme = theme.trim();
  res.json({ ok: true, config: SHOP_CONFIG });
});

app.post('/api/admin/orders/:code/fulfill', requireAdmin, async (req, res) => {
  const order = orders.find((o) => o.code === req.params.code);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn' });

  const endpoint = order.planId === 'trial' ? '/trials' : '/orders';
  const payload = order.planId === 'trial' ? { username: order.username } : { username: order.username, plan_id: order.planId };
  const r = await callBotApi(endpoint, 'POST', payload, { 'Idempotency-Key': order.code });

  order.status = r.status < 300 ? 'ACTIVATED' : 'FAILED';
  order.botResponse = r.data;
  res.json({ order, botStatus: r.status });
});

// Proxy tổng quát cho Admin/Khách gọi các endpoint tùy chỉnh của bot
app.all('/api/bot/*', requireAdmin, async (req, res) => {
  const subPath = req.params[0] || '';
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const endpoint = `/${subPath}${qs}`;
  const body = req.method === 'GET' || req.method === 'HEAD' ? null : req.body;
  const r = await callBotApi(endpoint, req.method, body);
  res.status(r.status).json(r.data);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Locket Gold Studio on :${PORT}`));
