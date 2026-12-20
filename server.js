require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const { Pool } = require('pg');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DEFAULT_CONFIG = {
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
    { id: 'trial', name: 'Dùng thử 24h', price: 0, oldPrice: 79000, badge: 'Miễn phí' },
    { id: '1y', name: 'Gói 1 Năm', price: 49000, oldPrice: 399000, badge: 'Phổ biến' },
    { id: 'vv', name: 'Gói Vĩnh Viễn', price: 89000, oldPrice: 599000, badge: 'VIP Gold' }
  ]
};

let shopConfig = structuredClone(DEFAULT_CONFIG);
const memoryOrders = [];
const sessions = new Map();

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : null;

async function initDb() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS shop_config (
      id INT PRIMARY KEY,
      data JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      code VARCHAR(32) PRIMARY KEY,
      username VARCHAR(120) NOT NULL,
      plan_id VARCHAR(32) NOT NULL,
      amount INT NOT NULL,
      status VARCHAR(32) NOT NULL,
      bot_response JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  const res = await pool.query('SELECT data FROM shop_config WHERE id = 1');
  if (res.rows.length) {
    shopConfig = { ...DEFAULT_CONFIG, ...res.rows[0].data, bank: DEFAULT_CONFIG.bank, plans: DEFAULT_CONFIG.plans };
  } else {
    await pool.query('INSERT INTO shop_config (id, data) VALUES (1, $1)', [JSON.stringify(shopConfig)]);
  }
}

async function saveConfig() {
  if (!pool) return;
  await pool.query('UPDATE shop_config SET data = $1 WHERE id = 1', [JSON.stringify(shopConfig)]);
}

async function saveOrder(order) {
  if (!pool) {
    const idx = memoryOrders.findIndex((o) => o.code === order.code);
    if (idx >= 0) memoryOrders[idx] = order;
    else memoryOrders.unshift(order);
    return;
  }
  await pool.query(
    `INSERT INTO orders (code, username, plan_id, amount, status, bot_response, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (code) DO UPDATE SET status = EXCLUDED.status, bot_response = EXCLUDED.bot_response`,
    [order.code, order.username, order.planId, order.amount, order.status, JSON.stringify(order.botResponse || null), order.createdAt]
  );
}

async function listOrders() {
  if (!pool) return memoryOrders;
  const res = await pool.query('SELECT code, username, plan_id AS "planId", amount, status, bot_response AS "botResponse", created_at AS "createdAt" FROM orders ORDER BY created_at DESC LIMIT 100');
  return res.rows;
}

function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token || !sessions.has(token)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

async function callBotApi(endpoint, method = 'GET', body = null, extraHeaders = {}, rawForm = null) {
  const base = (process.env.BOT_API_BASE || 'https://caidat.xyz/api/v1').replace(/\/$/, '');
  const url = `${base}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${process.env.BOT_API_KEY}`,
    ...extraHeaders
  };
  const opts = { method, headers };

  if (rawForm) {
    opts.body = rawForm;
  } else if (body !== null && method !== 'GET' && method !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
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
  res.json({ ...shopConfig, dbEnabled: Boolean(pool) });
});

app.get('/api/lookup', async (req, res) => {
  const input = encodeURIComponent(req.query.input || '');
  const r = await callBotApi(`/lookup?input=${input}`, 'GET');
  res.status(r.status).json(r.data);
});

app.post('/api/checkout', async (req, res) => {
  if (shopConfig.maintenance) return res.status(503).json({ error: 'Hệ thống đang bảo trì' });
  const { username, planId } = req.body || {};
  const plan = shopConfig.plans.find((p) => p.id === planId);
  if (!username || !plan) return res.status(400).json({ error: 'Thiếu username hoặc gói' });

  const cleanUser = String(username).replace(/^@/, '').trim();
  const code = 'LGS' + crypto.randomInt(100000, 999999);
  const order = {
    code,
    username: cleanUser,
    planId: plan.id,
    amount: plan.price,
    status: plan.price === 0 ? 'READY_TRIAL' : 'PENDING_QR',
    createdAt: new Date().toISOString()
  };
  await saveOrder(order);

  const { bankCode, accountNumber, accountName } = shopConfig.bank;
  const qrUrl = `https://img.vietqr.io/image/${bankCode}-${accountNumber}-compact2.png?amount=${plan.price}&addInfo=${encodeURIComponent(code)}&accountName=${encodeURIComponent(accountName)}`;
  res.json({ order, qrUrl, bank: shopConfig.bank });
});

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
  const [me, orders] = await Promise.all([callBotApi('/me', 'GET'), listOrders()]);
  res.json({ config: shopConfig, wallet: me.data, orders });
});

app.put('/api/admin/config', requireAdmin, async (req, res) => {
  const { maintenance, festiveMusicUrl, theme } = req.body || {};
  if (typeof maintenance === 'boolean') shopConfig.maintenance = maintenance;
  if (typeof festiveMusicUrl === 'string') shopConfig.festiveMusicUrl = festiveMusicUrl.trim();
  if (typeof theme === 'string' && theme.trim()) shopConfig.theme = theme.trim();
  await saveConfig();
  res.json({ ok: true, config: shopConfig });
});

app.post('/api/admin/orders/:code/fulfill', requireAdmin, async (req, res) => {
  const orders = await listOrders();
  const order = orders.find((o) => o.code === req.params.code);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn' });

  const endpoint = order.planId === 'trial' ? '/trials' : '/orders';
  const payload = order.planId === 'trial'
    ? { username: order.username }
    : { username: order.username, plan_id: order.planId };

  const r = await callBotApi(endpoint, 'POST', payload, { 'Idempotency-Key': order.code });
  order.status = r.status < 300 ? 'ACTIVATED' : 'FAILED';
  order.botResponse = r.data;
  await saveOrder(order);
  res.json({ order, botStatus: r.status });
});

// Upload multipart cho khung photobooth / widget 7 ngày / đĩa nhạc
app.post('/api/bot-upload', requireAdmin, upload.any(), async (req, res) => {
  const endpoint = req.body.endpoint;
  if (!endpoint || !endpoint.startsWith('/accounts/')) {
    return res.status(400).json({ error: 'Endpoint không hợp lệ' });
  }
  const form = new FormData();
  for (const [k, v] of Object.entries(req.body || {})) {
    if (k !== 'endpoint') form.append(k, String(v));
  }
  for (const f of req.files || []) {
    form.append(f.fieldname, new Blob([f.buffer], { type: f.mimetype }), f.originalname);
  }
  const r = await callBotApi(endpoint, 'POST', null, {}, form);
  res.status(r.status).json(r.data);
});

// Proxy JSON mọi method cho /accounts/*, /orders/*, /fun/*
app.all('/api/bot', requireAdmin, async (req, res) => {
  const endpoint = req.query.endpoint;
  const method = (req.query.method || req.method || 'GET').toUpperCase();
  if (!endpoint || !String(endpoint).startsWith('/')) {
    return res.status(400).json({ error: 'Thiếu endpoint' });
  }
  const body = method === 'GET' || method === 'DELETE' ? null : req.body;
  const r = await callBotApi(String(endpoint), method, body);
  res.status(r.status).json(r.data);
});

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => app.listen(PORT, () => console.log(`Locket Gold Studio v2 on :${PORT}`)))
  .catch((err) => {
    console.error('DB init error, starting without DB:', err.message);
    app.listen(PORT, () => console.log(`Locket Gold Studio v2 (memory) on :${PORT}`));
  });
