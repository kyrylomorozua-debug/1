import express, { Request as ExpRequest, Response as ExpResponse } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import crypto from 'crypto';
import { readData, writeData } from './src/dataStore';
import { initializeDatabase, pool } from './src/db';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory logger
const logBuffer: { ts: string, level: string, message: string }[] = [];
const MAX_LOGS = 200;

const log = async (level: 'INFO' | 'SUCCESS' | 'ERROR' | 'WARN', message: string, meta?: any) => {
  const timestamp = new Date().toISOString();
  let logMessage = message;
  if (meta) {
    try {
      logMessage += ` ${JSON.stringify(meta)}`;
    } catch (e) {
      logMessage += ` [Meta Error]`;
    }
  }
  
  const logEntry = { ts: timestamp, level, message: logMessage };
  console.log(`[${timestamp.replace('T', ' ').substring(0, 19)}] [${level}] ${logMessage}`);
  
  // In-memory buffer for immediate access
  logBuffer.unshift(logEntry);
  if (logBuffer.length > MAX_LOGS) {
    logBuffer.pop();
  }

  // Persist to database
  try {
    // We store the full message including meta stringified
    await pool.query('INSERT INTO logs_store (ts, level, message) VALUES ($1, $2, $3)', [timestamp, level, logMessage]);
  } catch (dbErr: any) {
    console.error('Failed to write log to database, attempting to fix schema:', dbErr.message);
    try {
      await pool.query('DROP TABLE IF EXISTS logs_store');
      await pool.query(`
        CREATE TABLE logs_store (
          id BIGSERIAL PRIMARY KEY,
          ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          level TEXT NOT NULL,
          message TEXT NOT NULL
        )
      `);
      await pool.query('INSERT INTO logs_store (ts, level, message) VALUES ($1, $2, $3)', [timestamp, level, logMessage]);
    } catch (e) {
      console.error('Failed to recreate logs_store:', e);
    }
  }
};

const safeReadText = async (response: Response): Promise<string> => {
  try {
    return await response.text();
  } catch (e) {
    return '[Failed to read response body]';
  }
};

// --- Secrets Management ---
const ALGORITHM = 'aes-256-gcm';
const getSecretKey = () => {
  const key = process.env.SECRET_ENC_KEY;
  if (!key || key.length !== 32) {
    // Warning is now logged at startup
    return crypto.createHash('sha256').update(String(process.env.ADMIN_TOKEN || 'fallback')).digest();
  }
  return Buffer.from(key, 'utf8');
};

function encrypt(text: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getSecretKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

function decrypt(encryptedText: string): string {
  const [ivHex, authTagHex, encryptedHex] = encryptedText.split(':');
  if (!ivHex || !authTagHex || !encryptedHex) throw new Error('Invalid encrypted format');
  const decipher = crypto.createDecipheriv(ALGORITHM, getSecretKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

async function setSecret(key: string, value: string) {
  const encrypted = encrypt(value);
  const query = `
    INSERT INTO secrets_store (key, value, updated_at)
    VALUES ($1, $2, NOW())
    ON CONFLICT (key)
    DO UPDATE SET value = $2, updated_at = NOW();
  `;
  await pool.query(query, [key, encrypted]);
}

async function getSecret(key: string): Promise<string | null> {
  try {
    const res = await pool.query('SELECT value FROM secrets_store WHERE key = $1', [key]);
    if (res.rows.length > 0) {
      return decrypt(res.rows[0].value);
    }
  } catch (e) {
    console.error(`Failed to get or decrypt secret for key ${key}:`, e);
  }
  return null;
}

async function hasSecret(key: string): Promise<boolean> {
  const res = await pool.query('SELECT 1 FROM secrets_store WHERE key = $1', [key]);
  return res.rows.length > 0;
}

async function getNPKey() {
  const secret = await getSecret('np_api_key');
  return secret || process.env.NP_API_KEY;
}

// --- Caching Logic ---
async function cacheSet(key: string, value: any, ttlSeconds: number = 86400) {
  try {
    const query = `
      INSERT INTO cache_store (key, value, expires_at, updated_at)
      VALUES ($1, $2, NOW() + INTERVAL '${ttlSeconds} seconds', NOW())
      ON CONFLICT (key)
      DO UPDATE SET value = $2, expires_at = NOW() + INTERVAL '${ttlSeconds} seconds', updated_at = NOW();
    `;
    await pool.query(query, [key, JSON.stringify(value)]);
  } catch (e) {
    console.error('Cache set failed', e);
  }
}

async function cacheGet(key: string): Promise<any | null> {
  try {
    // Lazily delete expired entries
    await pool.query('DELETE FROM cache_store WHERE expires_at < NOW()');

    const res = await pool.query('SELECT value FROM cache_store WHERE key = $1 AND expires_at >= NOW()', [key]);
    if (res.rows.length > 0) {
      return res.rows[0].value;
    }
  } catch (e) {
    console.error('Cache get failed', e);
  }
  return null;
}

async function startServer() {
  await initializeDatabase();
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  // Check for SECRET_ENC_KEY at startup
  const secretKey = process.env.SECRET_ENC_KEY;
  if (!secretKey || secretKey.length !== 32) {
    await log('ERROR', 'SECRET_ENC_KEY must be 32 bytes; set it on Render (Environment)');
  }

  app.use('/api/webhooks/woocommerce', express.raw({ type: 'application/json' }));
  app.use('/api/webhooks/mono/acquiring', express.raw({ type: '*/*' }));
  app.use(express.json());

  // In-memory cache for NP tracking status
  const trackingCache: Record<string, { timestamp: number, data: any }> = {};
  const TRACKING_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

  app.get('/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ts: new Date().toISOString() });
  });

  app.get('/api/system/logs', async (req, res) => {
    try {
      const result = await pool.query('SELECT ts as timestamp, level, message FROM logs_store ORDER BY ts DESC LIMIT 200');
      res.json({ success: true, logs: result.rows });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  // Protect /api/secrets/*, /api/np/*, and /api/woo/* routes
  // EXCEPT for WooCommerce webhooks which use their own signature validation
  app.use(['/api/np', '/api/secrets', '/api/woo'], (req, res, next) => {
    if (req.originalUrl.startsWith('/api/webhooks/woocommerce')) {
      return next();
    }
    const adminToken = process.env.ADMIN_TOKEN;
    if (!adminToken) {
      return res.status(401).json({ success: false, errors: ['ADMIN_TOKEN is not configured on the server'] });
    }
    const providedToken = req.headers['x-admin-token'];
    if (!providedToken || providedToken !== adminToken) {
      return res.status(401).json({ success: false, errors: ['Unauthorized: Invalid or missing x-admin-token'] });
    }
    next();
  });

  // --- Secrets Endpoints ---
  const secretsGuard = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = process.env.SECRET_ENC_KEY;
    if (process.env.NODE_ENV === 'production' && (!key || key.length !== 32)) {
      return res.status(500).json({ success: false, errors: ['Secrets functionality is disabled due to missing or invalid SECRET_ENC_KEY.'] });
    }
    next();
  };

  app.use('/api/secrets', secretsGuard);
  app.post('/api/secrets/woo', async (req, res) => {
    try {
      const { consumerKey, consumerSecret, storeUrl, webhookSecret } = req.body;
      if (!consumerKey || !consumerSecret || !storeUrl) {
        return res.status(400).json({ success: false, errors: ['consumerKey, consumerSecret, and storeUrl are required'] });
      }
      await setSecret('woo_consumer_key', consumerKey);
      await setSecret('woo_consumer_secret', consumerSecret);
      await setSecret('woo_store_url', storeUrl);
      if (webhookSecret) {
        await setSecret('woo_webhook_secret', webhookSecret);
      }
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/woo', async (req, res) => {
    try {
      const configured = await hasSecret('woo_consumer_key') && await hasSecret('woo_consumer_secret');
      const storeUrl = await getSecret('woo_store_url');
      const storeId = storeUrl ? crypto.createHash('sha1').update(storeUrl).digest('hex').slice(0, 10) : null;
      res.json({ configured, storeUrl, storeId });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });
  app.post('/api/secrets/np', async (req, res) => {
    try {
      const { apiKey } = req.body;
      if (!apiKey) return res.status(400).json({ success: false, errors: ['apiKey is required'] });
      await setSecret('np_api_key', apiKey);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/np', async (req, res) => {
    try {
      const configured = await hasSecret('np_api_key') || !!process.env.NP_API_KEY;
      res.json({ configured });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/secrets/mono', async (req, res) => {
    try {
      const { token } = req.body;
      if (!token) return res.status(400).json({ success: false, errors: ['token is required'] });
      await setSecret('mono_token', token);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/mono', async (req, res) => {
    try {
      const configured = await hasSecret('mono_token');
      res.json({ configured });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/secrets/mono_acquiring_token', async (req, res) => {
    try {
      const { token } = req.body;
      if (!token) return res.status(400).json({ success: false, errors: ['token is required'] });
      await setSecret('mono_acquiring_token', token);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/mono_acquiring_token', async (req, res) => {
    try {
      const configured = await hasSecret('mono_acquiring_token');
      res.json({ configured });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/secrets/mono_auto_mark_paid', async (req, res) => {
    try {
      const { value } = req.body;
      await setSecret('mono_auto_mark_paid', String(value));
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/mono_auto_mark_paid', async (req, res) => {
    try {
      const value = await getSecret('mono_auto_mark_paid');
      res.json({ value: value || 'true' }); // default true
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  // --- WooCommerce Sync & Webhooks ---
  async function getWooClient() {
    const consumerKey = await getSecret('woo_consumer_key');
    const consumerSecret = await getSecret('woo_consumer_secret');
    const storeUrl = await getSecret('woo_store_url');
    if (!consumerKey || !consumerSecret || !storeUrl) return null;
    
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    return { storeUrl, auth };
  }

async function safeReadText(response: Response): Promise<string> {
  const maxBytes = 2048; // 2KB
  const reader = response.body?.getReader();
  if (!reader) return '';
  
  const decoder = new TextDecoder();
  let result = '';
  let bytesRead = 0;

  while (bytesRead < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = value.slice(0, maxBytes - bytesRead);
    result += decoder.decode(chunk, { stream: true });
    bytesRead += chunk.length;
  }
  
  return result;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let i = 0;
  const workers = new Array(limit).fill(0).map(async () => {
    while (i < items.length) {
      const index = i++;
      results[index] = await mapper(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function wooFetch(url: string, options: any, retryCount = 0, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        'User-Agent': 'theothers-crm/1.0 (+Render)',
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error: any) {
    clearTimeout(timeoutId);
    const isNetworkError = ['AbortError', 'ECONNRESET', 'ETIMEDOUT'].includes(error.code) || 
                           (error.name === 'TypeError' && error.message.includes('fetch failed'));

    if (isNetworkError && retryCount < 3) {
      const delays = [500, 1500, 3500];
      const delay = delays[retryCount];
      log('INFO', `WooCommerce fetch threw: ${error.name}: ${error.message}. Retrying in ${delay}ms... (${retryCount + 1}/3)`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return wooFetch(url, options, retryCount + 1, timeoutMs);
    }
    throw error; // Rethrow if not a network error or retries exhausted
  }
}

const normalizePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('380')) return digits;
  if (digits.length === 10 && digits.startsWith('0')) return '38' + digits;
  if (digits.length === 9) return '380' + digits;
  return digits;
};

const mapWooItems = (lineItems: any[]) => {
  return lineItems.map((li: any) => ({
    productId: li.product_id.toString(),
    variationId: li.variation_id ? li.variation_id.toString() : null,
    sku: li.sku || '',
    name: li.name,
    qty: li.quantity,
    unitPrice: parseFloat(li.price) || 0,
    total: parseFloat(li.total) || 0,
    meta: li.meta_data ? li.meta_data.map((m: any) => ({ key: m.key, value: m.value })) : [],
    productSku: li.variation_id ? '' : (li.sku || ''),
    variantSku: li.variation_id ? (li.sku || '') : ''
  }));
};

const ensureCustomerExists = (order: any, customers: any[]) => {
  if (!order.customer) return null;
  
  const phone = order.customer.phone ? normalizePhone(order.customer.phone) : '';
  const email = order.customer.email ? order.customer.email.toLowerCase() : '';
  
  let customer = customers.find(c => {
    if (c.id === order.customerId) return true; // Direct match if already linked
    if (phone && c.phone && normalizePhone(c.phone) === phone) return true;
    if (email && c.email && c.email.toLowerCase() === email) return true;
    return false;
  });
  
  if (!customer) {
    customer = {
      id: `c${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      fullName: order.customer.name || 'WooCommerce Customer',
      phone: order.customer.phone || '',
      email: order.customer.email || '',
      city: order.customer.city || '',
      source: 'woocommerce',
      createdAt: new Date().toISOString(),
      ordersCount: 0,
      totalSpent: 0
    };
    customers.push(customer);
  }

  // Update NP Warehouse info if available
  if (order.npCityName) {
    customer.npCityName = order.npCityName;
    customer.city = order.npCityName; // Update display city
  }
  if (order.npCityRef) customer.npCityRef = order.npCityRef;
  if (order.npWarehouseName) customer.npWarehouseName = order.npWarehouseName;
  if (order.npWarehouseRef) customer.npWarehouseRef = order.npWarehouseRef;
  
  return customer.id;
};

const createReservationsFromOrder = (order: any, reservations: any[]) => {
  const newReservationIds: string[] = [];
  
  if (!Array.isArray(order.items)) return [];

  order.items.forEach((item: any) => {
    const exists = reservations.some(r => r.orderId === order.id && r.productId === item.productId);
    
    if (!exists) {
      const reservation = {
        id: `r${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        orderId: order.id,
        productId: item.productId,
        sku: item.sku,
        qtyReserved: item.qty,
        createdAt: new Date().toISOString(),
        status: 'active'
      };
      reservations.push(reservation);
      newReservationIds.push(reservation.id);
    }
  });
  
  return newReservationIds;
};

const normalizeOrder = (order: any) => {
  let changed = false;

  if (!Array.isArray(order.items)) {
    order.items = [];
    changed = true;
  }

  if (!Array.isArray(order.reservationIds)) {
    order.reservationIds = [];
    changed = true;
  }

  if (!Array.isArray(order.paymentIds)) {
    order.paymentIds = [];
    changed = true;
  }

  if (!Array.isArray(order.productionIds)) {
    order.productionIds = [];
    changed = true;
  }

  if (!Array.isArray(order.returnIds)) {
    order.returnIds = [];
    changed = true;
  }

  if (!order.customer || typeof order.customer !== 'object') {
    order.customer = {
      name: 'Unknown',
      phone: '',
      email: '',
      city: ''
    };
    changed = true;
  } else {
    // Ensure customer fields exist
    if (!order.customer.name) { order.customer.name = 'Unknown'; changed = true; }
    if (!order.customer.phone) { order.customer.phone = ''; changed = true; }
    if (!order.customer.email) { order.customer.email = ''; changed = true; }
    if (!order.customer.city) { order.customer.city = ''; changed = true; }
  }

  if (order.customerId === undefined) {
    order.customerId = null;
    changed = true;
  }

  // Guarantee order.id
  if (!order.id) {
    order.id = order.wooId || order.number || order.externalId;
    if (order.id) changed = true;
  }

  // Guarantee order.createdAt
  if (!order.createdAt) {
    order.createdAt = order.date_created || order.date_created_gmt || new Date().toISOString();
    changed = true;
  }

  // Guarantee paymentMethod
  if (order.paymentMethod === undefined || order.paymentMethod === null) {
    order.paymentMethod = '';
    changed = true;
  }
  if (order.paymentMethodTitle === undefined || order.paymentMethodTitle === null) {
    order.paymentMethodTitle = '';
    changed = true;
  }

  return { order, changed };
};

const mapWooOrder = (woo: any, storeId: string | null) => {
  const now = new Date().toISOString();
  // Use Woo date or GMT date, fallback to now only if absolutely missing
  const createdAt = woo.date_created || woo.date_created_gmt || now;
  
  const billing = woo.billing || {};
  const customer = {
    name: `${billing.first_name || ''} ${billing.last_name || ''}`.trim() || 'WooCommerce Customer',
    phone: billing.phone || '',
    email: billing.email || '',
    city: billing.city || ''
  };
  
  // NP Data Extraction
  const shippingLines = woo.shipping_lines || [];
  const meta = [
    ...(woo.meta_data || []),
    ...(shippingLines[0]?.meta_data || []),
    ...(woo.shipping?.meta_data || []),
    ...(woo.line_items?.flatMap((li: any) => li.meta_data || []) || [])
  ];

  const findMeta = (keys: string[]) => {
    const found = meta.find((m: any) => keys.includes(m.key));
    return found ? found.value : null;
  };

  const npCityRef = findMeta(['wcus_city_ref', 'np_city_ref', 'city_ref', 'Nova Poshta City Ref']);
  const npWarehouseRef = findMeta(['wcus_warehouse_ref', 'np_warehouse_ref', 'warehouse_ref', 'Nova Poshta Warehouse Ref']);
  
  // Robust City Name extraction
  let npCityName = findMeta(['wcus_city', 'wcus_city_name', 'city_name', 'Nova Poshta City']);
  if (!npCityName) {
    npCityName = (woo.shipping?.city || woo.billing?.city || '').trim();
  }

  // Robust Warehouse Name extraction
  let npWarehouseName = findMeta(['wcus_warehouse', 'wcus_warehouse_name', 'warehouse_name', 'Nova Poshta Warehouse']);
  if (!npWarehouseName) {
    // Fallback to address fields if meta is missing
    const addr1 = woo.shipping?.address_1 || woo.billing?.address_1 || '';
    const addr2 = woo.shipping?.address_2 || woo.billing?.address_2 || '';
    const combinedAddr = `${addr1} ${addr2}`.trim();
    
    // If address contains "відділення" or "поштомат" or just a number
    if (combinedAddr.toLowerCase().includes('відділення') || 
        combinedAddr.toLowerCase().includes('поштомат') || 
        combinedAddr.toLowerCase().includes('№') ||
        /^\d+$/.test(combinedAddr)) {
      npWarehouseName = combinedAddr;
    }
  }
  
  let deliveryType = findMeta(['wcus_shipping_type', 'shipping_type', 'np_delivery_type', 'delivery_type']);

  // Heuristics for deliveryType
  if (!deliveryType) {
    const lowerWarehouse = (npWarehouseName || '').toLowerCase();
    if (lowerWarehouse.includes('поштомат') || lowerWarehouse.includes('postomat')) {
      deliveryType = 'postomat';
    } else if (billing.address_1 || billing.address_2) {
       if (billing.address_1) deliveryType = 'courier';
       else deliveryType = 'branch';
    } else {
      deliveryType = 'branch';
    }
  }
  
  if (deliveryType === 'Nova Poshta Service' || deliveryType === 'service') deliveryType = 'branch';

  return {
    ...woo,
    source: 'woocommerce',
    wooStoreId: storeId,
    createdAt: createdAt,
    createdAtCrm: now,
    lastWooSyncAt: now,
    status: 'Нове',
    wooStatus: woo.status,
    customer,
    paymentMethod: woo.payment_method || '',
    paymentMethodTitle: woo.payment_method_title || '',
    delivery: {
      cityRef: npCityRef || '',
      warehouseRef: npWarehouseRef || '',
      cityName: npCityName,
      warehouseName: npWarehouseName,
      deliveryType: deliveryType || 'branch'
    },
    npCityRef,
    npCityName,
    npWarehouseRef,
    npWarehouseName,
    statusHistory: [{ status: 'Нове', timestamp: now, actor: 'system' }],
    items: mapWooItems(woo.line_items || []),
    reservationIds: [],
    paymentIds: [],
    productionIds: [],
    returnIds: [],
    customerId: null
  };
};

const mergeWooOrder = (existing: any, woo: any) => {
  const now = new Date().toISOString();
  const isCrmEdited = !!(existing.crmEdited || existing.crmLocked);
  
  const merged = {
    ...existing,
    wooStatus: woo.status,
    date_modified: woo.date_modified,
    date_paid: woo.date_paid,
    total: woo.total,
    currency: woo.currency,
    payment_method: woo.payment_method,
    payment_method_title: woo.payment_method_title,
    paymentMethod: woo.payment_method || existing.paymentMethod || '',
    paymentMethodTitle: woo.payment_method_title || existing.paymentMethodTitle || '',
    line_items: woo.line_items,
    shipping_total: woo.shipping_total,
    discount_total: woo.discount_total,
    fee_lines: woo.fee_lines,
    coupon_lines: woo.coupon_lines,
    customer_note: woo.customer_note,
    lastWooSyncAt: now,
    // Guarantee structure
    items: Array.isArray(woo.line_items) ? mapWooItems(woo.line_items) : (Array.isArray(existing.items) ? existing.items : []),
    reservationIds: Array.isArray(existing.reservationIds) ? existing.reservationIds : [],
    paymentIds: Array.isArray(existing.paymentIds) ? existing.paymentIds : [],
    productionIds: Array.isArray(existing.productionIds) ? existing.productionIds : [],
    returnIds: Array.isArray(existing.returnIds) ? existing.returnIds : [],
    customerId: existing.customerId || null
  };

  // Merge meta_data safely
  const existingMeta = existing.meta_data || [];
  const wooMeta = woo.meta_data || [];
  const mergedMeta = [...existingMeta];
  wooMeta.forEach((wm: any) => {
    const idx = mergedMeta.findIndex((em: any) => em.key === wm.key);
    if (idx !== -1) {
      mergedMeta[idx] = wm;
    } else {
      mergedMeta.push(wm);
    }
  });
  merged.meta_data = mergedMeta;

  if (!isCrmEdited) {
    merged.billing = woo.billing;
    merged.shipping = woo.shipping;
    
    const billing = woo.billing || {};
    merged.customer = {
      ...merged.customer,
      name: `${billing.first_name || ''} ${billing.last_name || ''}`.trim() || merged.customer.name,
      phone: billing.phone || merged.customer.phone,
      email: billing.email || merged.customer.email,
      city: billing.city || merged.customer.city
    };

    // NP Data Extraction (Same logic as mapWooOrder)
    const shippingLines = woo.shipping_lines || [];
    const meta = [
      ...(woo.meta_data || []),
      ...(shippingLines[0]?.meta_data || []),
      ...(woo.shipping?.meta_data || []),
      ...(woo.line_items?.flatMap((li: any) => li.meta_data || []) || [])
    ];

    const findMeta = (keys: string[]) => {
      const found = meta.find((m: any) => keys.includes(m.key));
      return found ? found.value : null;
    };

    const npCityRef = findMeta(['wcus_city_ref', 'np_city_ref', 'city_ref', 'Nova Poshta City Ref']) || merged.npCityRef;
    const npWarehouseRef = findMeta(['wcus_warehouse_ref', 'np_warehouse_ref', 'warehouse_ref', 'Nova Poshta Warehouse Ref']) || merged.npWarehouseRef;
    
    let npCityName = findMeta(['wcus_city', 'wcus_city_name', 'city_name', 'Nova Poshta City']);
    if (!npCityName) {
      npCityName = (woo.shipping?.city || woo.billing?.city || merged.npCityName || '').trim();
    }

    let npWarehouseName = findMeta(['wcus_warehouse', 'wcus_warehouse_name', 'warehouse_name', 'Nova Poshta Warehouse']);
    if (!npWarehouseName) {
      const addr1 = woo.shipping?.address_1 || woo.billing?.address_1 || '';
      const addr2 = woo.shipping?.address_2 || woo.billing?.address_2 || '';
      const combinedAddr = `${addr1} ${addr2}`.trim();
      if (combinedAddr.toLowerCase().includes('відділення') || 
          combinedAddr.toLowerCase().includes('поштомат') || 
          combinedAddr.toLowerCase().includes('№') ||
          /^\d+$/.test(combinedAddr)) {
        npWarehouseName = combinedAddr;
      }
    }
    if (!npWarehouseName) npWarehouseName = merged.npWarehouseName || '';
    
    let deliveryType = findMeta(['wcus_shipping_type', 'shipping_type', 'np_delivery_type', 'delivery_type']);

    if (!deliveryType) {
        const lowerWarehouse = (npWarehouseName || '').toLowerCase();
        if (lowerWarehouse.includes('поштомат') || lowerWarehouse.includes('postomat')) {
          deliveryType = 'postomat';
        } else if (billing.address_1 || billing.address_2) {
           if (billing.address_1) deliveryType = 'courier';
           else deliveryType = 'branch';
        } else {
          deliveryType = 'branch';
        }
    }
    if (deliveryType === 'Nova Poshta Service' || deliveryType === 'service') deliveryType = 'branch';

    merged.npCityRef = npCityRef;
    merged.npWarehouseRef = npWarehouseRef;
    merged.npCityName = npCityName;
    merged.npWarehouseName = npWarehouseName;
    
    if (!merged.delivery) merged.delivery = {};
    merged.delivery.cityRef = npCityRef;
    merged.delivery.warehouseRef = npWarehouseRef;
    merged.delivery.cityName = npCityName;
    merged.delivery.warehouseName = npWarehouseName;
    merged.delivery.deliveryType = deliveryType || merged.delivery.deliveryType || 'branch';
  }

  return merged;
};

const fetchWooVariations = async (client: any, productId: number) => {
  try {
    const url = `${client.storeUrl}/wp-json/wc/v3/products/${productId}/variations?per_page=100`;
    const res = await wooFetch(url, { headers: { Authorization: `Basic ${client.auth}` } }, 0, 60000);
    if (res.ok) {
      const vars = await res.json();
      return vars.map((v: any) => ({
        id: v.id,
        sku: v.sku,
        price: v.price,
        regular_price: v.regular_price,
        sale_price: v.sale_price,
        attributes: v.attributes
      }));
    }
  } catch (e) {
    log('WARN', `Failed to fetch variations for product ${productId}: ${e}`);
  }
  return [];
};

const mergeWooProduct = async (existing: any, woo: any, client: any) => {
  const now = new Date().toISOString();
  let variationsData = existing.variationsData || [];
  
  if (woo.type === 'variable' && woo.variations?.length > 0) {
    if (!existing.date_modified || existing.date_modified !== woo.date_modified || !variationsData.length) {
      variationsData = await fetchWooVariations(client, woo.id);
    }
  }

  return {
    ...existing,
    name: woo.name,
    price: parseFloat(woo.price || '0'),
    stock_status: woo.stock_status,
    stock_quantity: woo.stock_quantity,
    images: woo.images,
    permalink: woo.permalink,
    attributes: woo.attributes,
    variations: woo.variations,
    variationsData,
    date_modified: woo.date_modified,
    lastWooSyncAt: now
  };
};

let productsCache: any = null;

async function getProductsCached() {
  if (!productsCache) {
    productsCache = await readData('products');
  }
  return productsCache;
}

function invalidateProductsCache() {
  productsCache = null;
}

// NP Helpers
async function searchNPCities(query: string) {
  if (!query || query.length < 2) return [];
  const cacheKey = `cities:${query.toLowerCase()}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  const apiKey = await getNPKey();
  if (!apiKey) return [];

  try {
    const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey,
        modelName: 'Address',
        calledMethod: 'getCities',
        methodProperties: { FindByString: query }
      })
    });
    const data = await response.json();
    if (data.success) {
      const result = data.data.map((c: any) => ({ Description: c.Description, Ref: c.Ref }));
      await cacheSet(cacheKey, result);
      return result;
    }
  } catch (e) {
    log('ERROR', `NP City Search failed: ${e}`);
  }
  return [];
}

async function searchNPWarehouses(cityRef: string, query: string) {
  if (!cityRef) return [];
  // Cache key doesn't include type here as we might search broadly
  const cacheKey = `warehouses:${cityRef}:all:${query.toLowerCase()}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  const apiKey = await getNPKey();
  if (!apiKey) return [];

  try {
    const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey,
        modelName: 'Address',
        calledMethod: 'getWarehouses',
        methodProperties: { CityRef: cityRef, FindByString: query }
      })
    });
    const data = await response.json();
    if (data.success) {
      const result = data.data.map((w: any) => ({ Description: w.Description, Ref: w.Ref, Number: w.Number }));
      await cacheSet(cacheKey, result);
      return result;
    }
  } catch (e) {
    log('ERROR', `NP Warehouse Search failed: ${e}`);
  }
  return [];
}

async function resolveNPRefsForOrder(order: any) {
  let changed = false;
  try {
    const { npCityName, npCityRef, npWarehouseName, npWarehouseRef } = order;

    // 1. Resolve City Ref if missing
    if (npCityName && !npCityRef) {
      log('INFO', `NP Resolve start: Order ${order.id}, City='${npCityName}'`);
      const cities = await searchNPCities(npCityName);
      if (cities && cities.length > 0) {
        // Try exact match first
        const exact = cities.find((c: any) => c.Description.toLowerCase() === npCityName.toLowerCase());
        const best = exact || cities[0];
        
        if (best) {
          order.npCityRef = best.Ref;
          order.npCityName = best.Description; // Normalize name
          if (!order.delivery) order.delivery = {};
          order.delivery.cityRef = best.Ref;
          order.delivery.cityName = best.Description;
          changed = true;
          log('SUCCESS', `NP Resolve: City resolved to '${best.Description}' (${best.Ref})`);
        }
      } else {
        log('WARN', `NP Resolve: City '${npCityName}' not found`);
      }
    }

    // 2. Resolve Warehouse Ref if missing (requires City Ref)
    const currentCityRef = order.npCityRef || order.delivery?.cityRef;
    let currentWarehouseName = order.npWarehouseName || order.delivery?.warehouseName;
    const currentWarehouseRef = order.npWarehouseRef || order.delivery?.warehouseRef;

    if (currentCityRef && currentWarehouseName && !currentWarehouseRef) {
       log('INFO', `NP Resolve: Searching warehouse '${currentWarehouseName}' in city ${currentCityRef}`);
       
       // Try to extract a number from the warehouse name (e.g. "Відділення №31" -> "31")
       const numMatch = currentWarehouseName.match(/(\d+)/);
       const searchStr = numMatch ? numMatch[1] : currentWarehouseName;
       
       const warehouses = await searchNPWarehouses(currentCityRef, searchStr);
       
       if (warehouses && warehouses.length > 0) {
         const isPostomatQuery = currentWarehouseName.toLowerCase().includes('поштомат') || currentWarehouseName.toLowerCase().includes('postomat');
         
         let match;
         
         // 1. Try to match by Number if we extracted one
         if (numMatch) {
           const targetNum = numMatch[1];
           // Filter by number
           const numMatches = warehouses.filter((w: any) => w.Number === targetNum);
           if (numMatches.length === 1) {
             match = numMatches[0];
           } else if (numMatches.length > 1) {
             // If multiple, prefer postomat if query says so
             if (isPostomatQuery) {
               match = numMatches.find((w: any) => w.Description.toLowerCase().includes('поштомат') || w.Description.toLowerCase().includes('postomat'));
             }
             if (!match) match = numMatches[0];
           }
         }
         
         // 2. Try fuzzy match on description
         if (!match) {
           match = warehouses.find((w: any) => w.Description.toLowerCase().includes(currentWarehouseName.toLowerCase()));
         }
         
         // 3. Fallback to first result if it's a very specific search
         if (!match && warehouses.length > 0 && searchStr.length > 0) {
            match = warehouses[0];
         }

         if (match) {
           order.npWarehouseRef = match.Ref;
           order.npWarehouseName = match.Description;
           if (!order.delivery) order.delivery = {};
           order.delivery.warehouseRef = match.Ref;
           order.delivery.warehouseName = match.Description;
           
           // Update deliveryType if it was branch but resolved to postomat
           if (match.Description.toLowerCase().includes('поштомат') || match.Description.toLowerCase().includes('postomat')) {
             order.delivery.deliveryType = 'postomat';
           }

           changed = true;
           log('SUCCESS', `NP Resolve: Warehouse resolved to '${match.Description}' (${match.Ref})`);
         } else {
           log('WARN', `NP Resolve: Warehouse '${currentWarehouseName}' not found`);
         }
       }
    }
  } catch (e: any) {
    log('ERROR', `NP Resolve exception for order ${order.id}: ${e.message}`);
  }
  return changed;
}

const runWooSync = async (type: 'products' | 'orders', params: any) => {
  const { 
    after, 
    statuses, 
    perPage = 100, 
    maxPages: maxPagesReq = 100,
    maxItems: maxItemsReq = 5000,
    delayMs = 700 
  } = params;

  const mode = params.mode || 'manual';
  log('INFO', `Woo ${type} sync started (mode: ${mode}) with params: ${JSON.stringify(params)}`);

  const maxPages = Math.min(maxPagesReq, 100); 
  const maxItems = Math.min(maxItemsReq, 10000); 

  try {
    const client = await getWooClient();
    if (!client) {
      log('ERROR', 'WooCommerce not configured');
      return { success: false, errors: ['WooCommerce not configured'] };
    }

    const storeId = crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10);

    let allItems: any[] = [];
    let totalPages = 1; 
    let hitRateLimit = false;
    let rateLimitEvents: any[] = [];
    let fatalError: any = null;

    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    let baseUrl = `${client.storeUrl}/wp-json/wc/v3/${type}?per_page=${Math.min(perPage, 100)}`;
    
    if (type === 'orders') {
      baseUrl += `&orderby=date&order=desc`;
      if (after) baseUrl += `&after=${new Date(after).toISOString()}`;
      if (statuses) baseUrl += `&status=${statuses}`;
    } else {
      baseUrl += `&orderby=id&order=desc`;
      if (after) baseUrl += `&after=${new Date(after).toISOString()}`;
    }

    // Loop for page=1..maxPages
    for (let page = 1; page <= maxPages; page++) {
      if (allItems.length >= maxItems) break;
      if (page > totalPages && page > 1) break;

      const url = `${baseUrl}&page=${page}`;
      let pageRetries = 3;
      let pageSuccess = false;

      while (pageRetries >= 0 && !pageSuccess) {
        try {
          log('INFO', `Fetching ${type} page ${page}...`);
          const response = await wooFetch(url, {
            headers: { Authorization: `Basic ${client.auth}` }
          });

          if (response.status === 429) {
            hitRateLimit = true;
            const retryAfterHeader = response.headers.get('retry-after');
            const retryAfter = retryAfterHeader ? parseInt(retryAfterHeader, 10) : Math.pow(2, 3 - pageRetries + 1);
            
            rateLimitEvents.push({ page, retryAfter, attempts: 3 - pageRetries + 1 });
            
            if (pageRetries > 0) {
              log('WARN', `WooCommerce API rate limit hit (429) on page ${page}. Retrying in ${retryAfter} seconds... (${pageRetries} retries left)`);
              await delay(retryAfter * 1000);
              pageRetries--;
              continue;
            } else {
              log('ERROR', `WooCommerce API rate limit hit (429) on page ${page}. Retries exhausted.`);
              break; 
            }
          }
          
          if (!response.ok) {
            const bodySnippet = await safeReadText(response);
            const message = `WooCommerce API error: ${response.status} ${response.statusText}`;
            log('ERROR', `${message} - ${bodySnippet}`);
            fatalError = { status: response.status, message, bodySnippet };
            break; 
          }

          const items = await response.json();
          const totalPagesHeader = response.headers.get('x-wp-totalpages');
          if (totalPagesHeader) {
            totalPages = parseInt(totalPagesHeader, 10);
          }
          
          allItems = allItems.concat(items);
          
          log('INFO', `Fetched ${items.length} ${type}. Total: ${allItems.length}. Total pages: ${totalPages}`);

          pageSuccess = true;
          
          if (items.length === 0) {
            page = maxPages + 1; 
          }

        } catch (error: any) {
          log('ERROR', `Exception during fetch: ${error.message}`);
          fatalError = { status: 500, message: error.message };
          break; 
        }
      }

      if (fatalError) break; 
      if (!pageSuccess && hitRateLimit && pageRetries < 0) break; 

      if (page < maxPages && page < totalPages && allItems.length < maxItems) {
        await delay(delayMs);
      }
    }

    log('INFO', `Finished fetching ${type}. Total items: ${allItems.length}`);

    let newCount = 0;
    let updatedCount = 0;
    if (allItems.length > 0) {
      const existingItems = await readData(type);
      const existingIds = new Set(existingItems.map((item: any) => item.id));
      
      let customers: any[] = [];
      let reservations: any[] = [];
      if (type === 'orders') {
        customers = await readData('customers');
        reservations = await readData('reservations');
      }
      
      const newItemsRaw = allItems.filter(item => !existingIds.has(item.id));
      const updatedItemsRaw = allItems.filter(item => existingIds.has(item.id));
      
      const now = new Date().toISOString();
      
      const processedNewItems = await mapWithConcurrency(newItemsRaw, 3, async woo => {
        if (type === 'orders') {
          const order = mapWooOrder(woo, storeId);
          await resolveNPRefsForOrder(order);
          order.customerId = ensureCustomerExists(order, customers);
          const newResIds = createReservationsFromOrder(order, reservations);
          order.reservationIds = newResIds;
          return order;
        } else {
          let variationsData = [];
          if (woo.type === 'variable' && woo.variations?.length > 0) {
            variationsData = await fetchWooVariations(client, woo.id);
          }
          return {
            ...woo,
            wooStoreId: storeId,
            price: parseFloat(woo.price || '0'),
            variationsData,
            date_modified: woo.date_modified,
            lastWooSyncAt: now
          };
        }
      });

      const processedUpdatedItems = await mapWithConcurrency(updatedItemsRaw, 3, async woo => {
        const existing = existingItems.find((ei: any) => ei.id === woo.id);
        if (type === 'orders') {
          const merged = mergeWooOrder(existing, woo);
          merged.wooStoreId = storeId;
          await resolveNPRefsForOrder(merged);
          merged.customerId = ensureCustomerExists(merged, customers);
          const newResIds = createReservationsFromOrder(merged, reservations);
          newResIds.forEach(id => {
            if (!merged.reservationIds.includes(id)) {
              merged.reservationIds.push(id);
            }
          });
          return merged;
        } else {
          const merged = await mergeWooProduct(existing, woo, client);
          merged.wooStoreId = storeId;
          return merged;
        }
      });

      newCount = processedNewItems.length;
      updatedCount = processedUpdatedItems.length;

      if (newCount > 0 || updatedCount > 0) {
        const finalItems = [
          ...existingItems.filter((item: any) => !updatedItemsRaw.some((uItem: any) => uItem.id === item.id)),
          ...processedUpdatedItems,
          ...processedNewItems
        ];
        await writeData(type, finalItems);
        
        if (type === 'orders') {
          await writeData('customers', customers);
          await writeData('reservations', reservations);
        }
        
        if (type === 'products') invalidateProductsCache();
        log('SUCCESS', `Saved ${newCount} new and ${updatedCount} updated ${type} (Partial: ${hitRateLimit || !!fatalError}).`);
      }
    }

    const summary = {
      success: true,
      partial: !!(hitRateLimit || fatalError),
      rateLimited: hitRateLimit,
      imported: newCount,
      updated: updatedCount,
      totalSynced: allItems.length,
      lastSyncAt: new Date().toISOString()
    };

    if (type === 'orders') {
      await setSecret('lastOrdersSyncAt', summary.lastSyncAt);
    } else {
      await setSecret('lastProductsSyncAt', summary.lastSyncAt);
    }

    return summary;

  } catch (error: any) {
    log('ERROR', `Error saving synced ${type}: ${error.message}`);
    return { success: false, errors: [`Error saving synced ${type}: ${error.message}`] };
  }
};

const syncWoo = async (req: ExpRequest, res: ExpResponse, type: 'products' | 'orders') => {
  const result = await runWooSync(type, req.body);
  if (!result.success) return res.status(500).json(result);
  res.json(result);
};

app.post('/api/woo/sync/orders/all', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const result = await runWooSync('orders', { mode: 'all', perPage: 100, maxPages: 100, delayMs: 700 });
  res.json(result);
});

app.post('/api/woo/sync/orders/new', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const lastSync = await getSecret('lastOrdersSyncAt');
  const result = await runWooSync('orders', { mode: 'new', after: lastSync, perPage: 100, maxPages: 100, delayMs: 700 });
  res.json(result);
});

app.post('/api/woo/sync/orders/from-date', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const { after } = req.body;
  const result = await runWooSync('orders', { mode: 'from-date', after, perPage: 100, maxPages: 100, delayMs: 700 });
  res.json(result);
});

app.post('/api/woo/sync/products/all', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const result = await runWooSync('products', { mode: 'all', perPage: 100, maxPages: 100, delayMs: 700 });
  res.json(result);
});

app.post('/api/woo/sync/products/new', async (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  const lastSync = await getSecret('lastProductsSyncAt');
  const result = await runWooSync('products', { mode: 'new', after: lastSync, perPage: 100, maxPages: 100, delayMs: 700 });
  res.json(result);
});

app.post('/api/woo/sync/products', (req, res) => syncWoo(req, res, 'products'));
app.post('/api/woo/sync/orders', (req, res) => syncWoo(req, res, 'orders'));

  app.get('/api/orders', async (req, res) => {
    try {
      const client = await getWooClient();
      const storeId = client ? crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10) : null;
      let orders = await readData('orders');
      
      // Normalize orders on read
      let hasChanges = false;
      const validOrders: any[] = [];
      
      orders.forEach((o: any) => {
        const { order, changed } = normalizeOrder(o);
        if (changed) hasChanges = true;
        
        // Only keep if it has an ID
        if (order.id) {
          validOrders.push(order);
        } else {
           // If we drop it, it means we changed the array effectively
           hasChanges = true; 
        }
      });
      
      orders = validOrders;

      if (hasChanges) {
        await writeData('orders', orders);
      }

      if (storeId) {
        orders = orders.filter((o: any) => o.wooStoreId === storeId);
      }
      res.json({ success: true, orders });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/orders/:id', async (req, res) => {
    try {
      const orders = await readData<any>('orders');
      // Filter out orders without ID before finding to avoid crash
      let order = orders.find(o => o.id && o.id.toString() === req.params.id);
      
      if (order) {
        const { order: normalized, changed } = normalizeOrder(order);
        if (changed) {
          // Update in array and save
          const idx = orders.findIndex(o => o.id && o.id.toString() === req.params.id);
          if (idx !== -1) {
            orders[idx] = normalized;
            await writeData('orders', orders);
          }
          order = normalized;
        }
        res.json({ success: true, order });
      } else {
        res.status(404).json({ success: false, errors: ['Order not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  // PATCH endpoints for Order updates
  app.patch('/api/orders/:id/status', async (req, res) => {
    try {
      const { status } = req.body;
      if (!status) return res.status(400).json({ success: false, errors: ['Status is required'] });
      
      const orders = await readData<any>('orders');
      const idx = orders.findIndex(o => o.id.toString() === req.params.id);
      
      if (idx !== -1) {
        let order = orders[idx];
        
        order.status = status;
        order.crmEdited = true;
        
        if (!order.statusHistory) order.statusHistory = [];
        order.statusHistory.push({
          status,
          timestamp: new Date().toISOString(),
          actor: 'user'
        });
        
        const { order: normalized } = normalizeOrder(order);
        orders[idx] = normalized;
        
        await writeData('orders', orders);
        res.json({ success: true, order: normalized });
      } else {
        res.status(404).json({ success: false, errors: ['Order not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.patch('/api/orders/:id/logistics', async (req, res) => {
    try {
      const { delivery } = req.body;
      if (!delivery) return res.status(400).json({ success: false, errors: ['Delivery data is required'] });
      
      const orders = await readData<any>('orders');
      const idx = orders.findIndex(o => o.id.toString() === req.params.id);
      
      if (idx !== -1) {
        let order = orders[idx];
        
        order.delivery = { ...order.delivery, ...delivery };
        
        // Sync legacy fields
        order.npCityRef = order.delivery.cityRef;
        order.npCityName = order.delivery.cityName;
        order.npWarehouseRef = order.delivery.warehouseRef;
        order.npWarehouseName = order.delivery.warehouseName;
        
        order.crmEdited = true;
        
        const { order: normalized } = normalizeOrder(order);
        orders[idx] = normalized;
        
        await writeData('orders', orders);
        res.json({ success: true, order: normalized });
      } else {
        res.status(404).json({ success: false, errors: ['Order not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.patch('/api/orders/:id/customer', async (req, res) => {
    try {
      const { customer } = req.body;
      if (!customer) return res.status(400).json({ success: false, errors: ['Customer data is required'] });
      
      const orders = await readData<any>('orders');
      const idx = orders.findIndex(o => o.id.toString() === req.params.id);
      
      if (idx !== -1) {
        let order = orders[idx];
        
        order.customer = { ...order.customer, ...customer };
        order.crmEdited = true;
        
        const { order: normalized } = normalizeOrder(order);
        orders[idx] = normalized;
        
        await writeData('orders', orders);
        res.json({ success: true, order: normalized });
      } else {
        res.status(404).json({ success: false, errors: ['Order not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/customers', async (req, res) => {
    try {
      const customers = await readData<any>('customers');
      const orders = await readData<any>('orders');
      
      // Compute stats
      const customersWithStats = customers.map((c: any) => {
        const customerOrders = orders.filter((o: any) => {
             if (o.customerId === c.id) return true;
             // Fallback
             const cPhone = c.phone ? normalizePhone(c.phone) : '';
             const oPhone = o.customer?.phone ? normalizePhone(o.customer.phone) : '';
             if (cPhone && oPhone && cPhone === oPhone) return true;
             
             const cEmail = c.email ? c.email.toLowerCase() : '';
             const oEmail = o.customer?.email ? o.customer.email.toLowerCase() : '';
             if (cEmail && oEmail && cEmail === oEmail) return true;
             
             return false;
        });
        const ordersCount = customerOrders.length;
        
        let ltv = 0;
        let lastOrderAt = '';

        if (ordersCount > 0) {
          ltv = customerOrders.reduce((sum: number, o: any) => {
            const total = parseFloat(o.total);
            if (!isNaN(total)) return sum + total;
            // Fallback to items sum
            const itemsTotal = (o.items || []).reduce((is: number, i: any) => is + (i.unitPrice * i.qty), 0);
            return sum + itemsTotal;
          }, 0);

          // Find max date
          lastOrderAt = customerOrders.reduce((max: string, o: any) => {
            const date = o.createdAt || o.date_created || o.updatedAt || '';
            return date > max ? date : max;
          }, '');
        }

        return {
          ...c,
          ordersCount,
          totalSpent: ltv, // Map LTV to totalSpent as per common usage
          lastOrderAt
        };
      });

      res.json({ success: true, customers: customersWithStats });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/customers/:id', async (req, res) => {
    try {
      const customers = await readData<any>('customers');
      let customer = customers.find((c: any) => c.id === req.params.id);

      // Fallback search if not found by ID directly (e.g. legacy IDs or mismatch)
      if (!customer) {
         customer = customers.find((c: any) => c.id == req.params.id);
         
         if (!customer) {
             // Try to find by phone/email if id looks like one
             const idParam = req.params.id.toLowerCase();
             customer = customers.find((c: any) => {
                 if (c.email && c.email.toLowerCase() === idParam) return true;
                 if (c.phone && normalizePhone(c.phone) === normalizePhone(idParam)) return true;
                 return false;
             });
         }
      }

      if (customer) {
        const orders = await readData<any>('orders');
        const customerOrders = orders.filter((o: any) => {
             if (o.customerId === customer.id) return true;
             // Fallback
             const cPhone = customer.phone ? normalizePhone(customer.phone) : '';
             const oPhone = o.customer?.phone ? normalizePhone(o.customer.phone) : '';
             if (cPhone && oPhone && cPhone === oPhone) return true;
             
             const cEmail = customer.email ? customer.email.toLowerCase() : '';
             const oEmail = o.customer?.email ? o.customer.email.toLowerCase() : '';
             if (cEmail && oEmail && cEmail === oEmail) return true;
             
             return false;
        });
        
        const ordersCount = customerOrders.length;
        let ltv = 0;
        let lastOrderAt = '';

        if (ordersCount > 0) {
          ltv = customerOrders.reduce((sum: number, o: any) => {
            const total = parseFloat(o.total);
            if (!isNaN(total)) return sum + total;
            const itemsTotal = (o.items || []).reduce((is: number, i: any) => is + (i.unitPrice * i.qty), 0);
            return sum + itemsTotal;
          }, 0);

          lastOrderAt = customerOrders.reduce((max: string, o: any) => {
            const date = o.createdAt || o.date_created || o.updatedAt || '';
            return date > max ? date : max;
          }, '');
        }

        const customerWithStats = {
          ...customer,
          ordersCount,
          totalSpent: ltv,
          lastOrderAt
        };

        res.json({ success: true, customer: customerWithStats });
      } else {
        res.status(404).json({ success: false, errors: ['Customer not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/maintenance/fix-customer-links', async (req, res) => {
    try {
      const orders = await readData<any>('orders');
      const customers = await readData<any>('customers');
      
      let fixedCount = 0;
      let createdCount = 0;
      const initialCustomersCount = customers.length;

      for (let i = 0; i < orders.length; i++) {
        const order = orders[i];
        
        // If order has a customerId, check if it exists
        if (order.customerId) {
          const exists = customers.find((c: any) => c.id === order.customerId);
          if (!exists) {
            // Broken link. Try to find by phone/email
            const newId = ensureCustomerExists(order, customers);
            if (newId && newId !== order.customerId) {
              order.customerId = newId;
              fixedCount++;
            }
          }
        } else {
            // No customerId, try to link
            const newId = ensureCustomerExists(order, customers);
            if (newId) {
                order.customerId = newId;
                fixedCount++;
            }
        }
      }
      
      createdCount = customers.length - initialCustomersCount;

      if (fixedCount > 0 || createdCount > 0) {
        await writeData('orders', orders);
        await writeData('customers', customers);
      }

      res.json({ success: true, fixedCount, createdCount });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/reservations', async (req, res) => {
    try {
      const reservations = await readData('reservations');
      res.json({ success: true, reservations });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/bank-transactions', async (req, res) => {
    try {
      const transactions = await readData('bank_transactions');
      res.json({ success: true, transactions });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/mono/acquiring/payments', async (req, res) => {
    try {
      const payments = await readData('mono_acquiring_payments');
      res.json({ success: true, payments });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/products', async (req, res) => {
    try {
      const client = await getWooClient();
      const storeId = client ? crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10) : null;
      let products = await getProductsCached();
      
      if (storeId) {
        products = products.filter((p: any) => p.wooStoreId === storeId);
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
      const search = (req.query.search as string || '').toLowerCase();
      const sort = (req.query.sort as string) || 'name_asc';

      if (search) {
        products = products.filter((p: any) => 
          (p.name && p.name.toLowerCase().includes(search)) || 
          (p.sku && p.sku.toLowerCase().includes(search))
        );
      }

      products.sort((a: any, b: any) => {
        if (sort === 'name_asc') return (a.name || '').localeCompare(b.name || '');
        if (sort === 'name_desc') return (b.name || '').localeCompare(a.name || '');
        if (sort === 'created_desc') {
          const dateA = new Date(a.date_created || 0).getTime();
          const dateB = new Date(b.date_created || 0).getTime();
          return dateB - dateA;
        }
        return 0;
      });

      const total = products.length;
      const startIndex = (page - 1) * limit;
      const endIndex = page * limit;
      
      let items = products.slice(startIndex, endIndex);
      
      // items = items.map((p: any) => {
      //   const { variationsData, ...rest } = p;
      //   return rest;
      // });

      res.json({ success: true, items, total, page, limit });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/products/:id', async (req, res) => {
    try {
      const products = await getProductsCached();
      const product = products.find((p: any) => p.id.toString() === req.params.id);
      if (product) {
        res.json({ success: true, product });
      } else {
        res.status(404).json({ success: false, errors: ['Product not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/woo/products/:id/sync-variations', async (req, res) => {
    try {
      const client = await getWooClient();
      if (!client) return res.status(400).json({ success: false, errors: ['WooCommerce not configured'] });
      
      const productId = parseInt(req.params.id, 10);
      const variationsData = await fetchWooVariations(client, productId);
      
      const products = await readData<any>('products');
      const idx = products.findIndex((p: any) => p.id === productId);
      if (idx !== -1) {
        products[idx].variationsData = variationsData;
        await writeData('products', products);
        invalidateProductsCache();
        res.json({ success: true, variationsData });
      } else {
        res.status(404).json({ success: false, errors: ['Product not found'] });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/admin/purge-other-store', async (req, res) => {
    try {
      const client = await getWooClient();
      if (!client) return res.status(400).json({ success: false, errors: ['WooCommerce not configured'] });
      
      const storeId = crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10);
      
      const orders = await readData<any>('orders');
      const products = await readData<any>('products');
      
      const validOrders = orders.filter((o: any) => o.wooStoreId === storeId);
      const validProducts = products.filter((p: any) => p.wooStoreId === storeId);
      
      const deletedOrders = orders.length - validOrders.length;
      const deletedProducts = products.length - validProducts.length;
      
      if (deletedOrders > 0) await writeData('orders', validOrders);
      if (deletedProducts > 0) {
        await writeData('products', validProducts);
        invalidateProductsCache();
      }
      
      res.json({ success: true, deletedOrders, deletedProducts });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/maintenance/rebuild-orders', async (req, res) => {
    try {
      const orders = await readData<any>('orders');
      const customers = await readData<any>('customers');
      const reservations = await readData<any>('reservations');
      
      let fixedOrdersCount = 0;
      let createdCustomersCount = 0;
      let createdReservationsCount = 0;
      
      const initialCustomersCount = customers.length;
      const initialReservationsCount = reservations.length;

      for (let i = 0; i < orders.length; i++) {
        let order = orders[i];
        let wasFixed = false;

        // 1. Normalize structure
        const { order: normalized, changed } = normalizeOrder(order);
        if (changed) {
          order = normalized;
          orders[i] = order;
          wasFixed = true;
        }

        // 2. Ensure Customer
        if (!order.customerId) {
          const customerId = ensureCustomerExists(order, customers);
          if (customerId) {
            order.customerId = customerId;
            wasFixed = true;
          }
        }

        // 3. Ensure Reservations
        if (!order.reservationIds || order.reservationIds.length === 0 || order.reservationIds.length < order.items.length) {
             const newResIds = createReservationsFromOrder(order, reservations);
             if (newResIds.length > 0) {
               order.reservationIds = [...(order.reservationIds || []), ...newResIds];
               // Deduplicate just in case
               order.reservationIds = [...new Set(order.reservationIds)];
               wasFixed = true;
             }
        }
        
        if (wasFixed) fixedOrdersCount++;
      }

      createdCustomersCount = customers.length - initialCustomersCount;
      createdReservationsCount = reservations.length - initialReservationsCount;

      if (fixedOrdersCount > 0 || createdCustomersCount > 0 || createdReservationsCount > 0) {
        await writeData('orders', orders);
        await writeData('customers', customers);
        await writeData('reservations', reservations);
      }

      res.json({ 
        success: true, 
        fixedOrdersCount, 
        createdCustomersCount, 
        createdReservationsCount 
      });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/woo/product/:id', async (req, res) => {
    try {
      const client = await getWooClient();
      if (!client) return res.status(400).json({ success: false, errors: ['WooCommerce not configured'] });

      const response = await fetch(`${client.storeUrl}/wp-json/wc/v3/products/${req.params.id}`, {
        headers: { Authorization: `Basic ${client.auth}` }
      });
      if (!response.ok) throw new Error(`WooCommerce API error: ${response.statusText}`);
      
      const product = await response.json();
      res.json({ success: true, product });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  // --- Monobank Integration ---
  
  let lastMonoSyncTime = 0;

  app.get('/api/mono/accounts', async (req, res) => {
    const hasAdminHeader = !!req.headers['x-admin-token'];
    log('INFO', `Monobank accounts request`, { hasAdminHeader });

    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) {
      log('ERROR', 'Monobank accounts unauthorized (missing/invalid ADMIN_TOKEN)');
      return res.status(401).json({ error: 'Unauthorized (missing/invalid ADMIN_TOKEN)' });
    }

    try {
      const monoToken = await getSecret('mono_token');
      if (!monoToken) {
        log('ERROR', 'Monobank token missing in secrets');
        return res.status(400).json({ error: 'Monobank token not configured' });
      }

      const response = await fetch('https://api.monobank.ua/personal/client-info', {
        headers: { 'X-Token': monoToken }
      });

      if (!response.ok) {
        const bodyText = await safeReadText(response);
        const logBody = bodyText.length > 2000 ? bodyText.substring(0, 2000) + '...' : bodyText;
        
        log('ERROR', `Monobank API error: ${response.status} ${response.statusText}`, { body: logBody });

        if (response.status === 401 || response.status === 403) {
          return res.status(401).json({ error: 'Invalid Monobank token', details: bodyText });
        }
        if (response.status === 429) {
           const retryAfter = response.headers.get('retry-after');
           return res.status(429).json({ error: 'Too many requests', retryAfterSeconds: retryAfter, details: bodyText });
        }
        
        return res.status(response.status).json({ error: `Monobank API error: ${response.status}`, details: bodyText });
      }

      const data = await response.json();
      log('INFO', `Monobank accounts fetched successfully. Count: ${data.accounts?.length}`);
      res.json({ accounts: data.accounts || [] });
    } catch (e: any) {
      log('ERROR', `Mono accounts exception: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/secrets/monoAccountId', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
    const accountId = await getSecret('mono_account_id');
    res.json({ accountId });
  });

  app.post('/api/secrets/monoAccountId', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
    const { accountId } = req.body;
    if (!accountId) return res.status(400).json({ error: 'AccountId is required' });
    
    await setSecret('mono_account_id', accountId);
    res.json({ success: true });
  });

  app.get('/api/mono/transactions', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
    
    try {
      const transactions = await readData('bank_transactions');
      res.json(transactions);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/mono/sync', async (req, res) => {
    const hasAdminHeader = !!req.headers['x-admin-token'];
    log('INFO', `Monobank sync request`, { hasAdminHeader });

    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) {
      log('ERROR', 'Monobank sync unauthorized');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const now = Date.now();
    if (now - lastMonoSyncTime < 70000) {
      const retryAfter = Math.ceil((70000 - (now - lastMonoSyncTime)) / 1000);
      log('WARN', `Monobank sync rate limited (internal guard). Retry after ${retryAfter}s`);
      return res.status(429).json({ error: 'Too Many Requests', retryAfter });
    }

    const { days = 31, accountId: reqAccountId } = req.body;
    
    try {
      const monoToken = await getSecret('mono_token');
      if (!monoToken) {
        log('ERROR', 'Monobank token missing for sync');
        return res.status(400).json({ error: 'Token not found' });
      }

      let accountId = reqAccountId;
      if (!accountId) {
        accountId = await getSecret('mono_account_id');
      }
      if (!accountId) {
        log('ERROR', 'Monobank account ID not selected for sync');
        return res.status(400).json({ error: 'Account ID not selected' });
      }

      lastMonoSyncTime = now;
      await log('INFO', `Starting Monobank sync for account ${accountId}, days=${days}`);

      const to = Math.floor(now / 1000);
      const from = to - (days * 86400);

      const response = await fetch(`https://api.monobank.ua/personal/statement/${accountId}/${from}/${to}`, {
        headers: { 'X-Token': monoToken }
      });

      if (!response.ok) {
        const bodyText = await safeReadText(response);
        const logBody = bodyText.length > 2000 ? bodyText.substring(0, 2000) + '...' : bodyText;
        
        log('ERROR', `Monobank Sync API error: ${response.status} ${response.statusText}`, { body: logBody });

        if (response.status === 429) {
          const retryAfter = response.headers.get('retry-after');
          return res.status(429).json({ error: 'Too Many Requests', retryAfterSeconds: retryAfter, details: bodyText });
        }
        if (response.status === 401 || response.status === 403) {
          return res.status(401).json({ error: 'Invalid Monobank token', details: bodyText });
        }

        return res.status(response.status).json({ error: `Monobank API error: ${response.status}`, details: bodyText });
      }

      const statements = await response.json();
      if (!Array.isArray(statements)) {
        await log('WARN', 'Monobank returned non-array statement');
        return res.json({ success: true, count: 0 });
      }

      const existing = await readData('bank_transactions') as any[];
      let newCount = 0;
      
      // Upsert logic
      const transactions = [...existing];
      statements.forEach((s: any) => {
        const exists = transactions.find(t => t.externalRef === s.id);
        if (!exists) {
          transactions.push({
            id: s.id,
            provider: 'Monobank',
            occurredAt: new Date(s.time * 1000).toISOString(),
            amount: s.amount / 100, // Monobank uses cents
            currency: 'UAH', // Assuming UAH for FOP usually
            payerName: s.description || 'Monobank Transaction',
            description: s.comment || s.description || '',
            externalRef: s.id,
            linkedOrderId: null,
            accountId: accountId,
            raw: s
          });
          newCount++;
        }
      });

      if (newCount > 0) {
        await writeData('bank_transactions', transactions);
        await log('SUCCESS', `Imported ${newCount} new Monobank transactions`);
      } else {
        await log('INFO', 'No new Monobank transactions found');
      }

      res.json({ success: true, count: newCount, total: transactions.length, statements });

    } catch (e: any) {
      console.error('Sync error:', e);
      await log('ERROR', `Sync exception: ${e.message}`);
      res.status(500).json({ error: e.message });
    }
  });

  // Webhooks
  const validateWooWebhook = async (req: express.Request, res: express.Response) => {
    const webhookSecret = await getSecret('woo_webhook_secret');
    const signature = req.headers['x-wc-webhook-signature'] as string;
    const topic = req.headers['x-wc-webhook-topic'] as string;
    const event = req.headers['x-wc-webhook-event'] as string;
    const resource = req.headers['x-wc-webhook-resource'] as string;
    const deliveryId = req.headers['x-wc-webhook-delivery-id'] as string;
    
    const rawBodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
    const rawBodyLength = rawBodyBuffer ? rawBodyBuffer.length : 0;

    if (!webhookSecret) {
      await log('INFO', `WooCommerce webhook received (topic: ${topic}), but secret is not configured. Accepting for setup purposes.`);
      return rawBodyBuffer ? JSON.parse(rawBodyBuffer.toString('utf8')) : req.body;
    }

    if (!signature) {
      await log('WARN', `WooCommerce webhook validation failed: Missing signature (topic: ${topic})`);
      res.status(401).send('Missing signature');
      return null;
    }

    if (!rawBodyBuffer) {
      await log('ERROR', `WooCommerce webhook validation failed: rawBody missing (topic: ${topic})`);
      res.status(401).send('rawBody missing');
      return null;
    }

    try {
      const hmac = crypto.createHmac('sha256', webhookSecret);
      const digest = hmac.update(rawBodyBuffer).digest();
      const expectedSignature = digest.toString('base64');
      const signatureBuffer = Buffer.from(signature, 'base64');
      const expectedBuffer = Buffer.from(expectedSignature, 'base64');

      let isValid = false;
      if (expectedBuffer.length === signatureBuffer.length) {
        isValid = crypto.timingSafeEqual(expectedBuffer, signatureBuffer);
      }

      const signaturePrefix = signature.substring(0, 10);
      const expectedPrefix = expectedSignature.substring(0, 10);

      await log('INFO', `WooCommerce webhook debug: topic=${topic}, event=${event}, resource=${resource}, deliveryId=${deliveryId}, hasSignature=${!!signature}, rawBodyLength=${rawBodyLength}, sigPrefix=${signaturePrefix}, expPrefix=${expectedPrefix}, result=${isValid ? 'ok' : 'failed'}`);

      if (!isValid) {
        res.status(401).send('Invalid signature');
        return null;
      }
      
      const allowedTopics = ['order.created', 'product.created', 'product.updated'];
      if (!allowedTopics.includes(topic)) {
         await log('INFO', `WooCommerce webhook ignored: topic ${topic} is not in allowed list.`);
         res.status(200).send('Ignored topic');
         return null;
      }

      return JSON.parse(rawBodyBuffer.toString('utf8'));
    } catch (err: any) {
      await log('ERROR', `WooCommerce webhook validation exception: ${err.message}`);
      res.status(401).send('Validation error');
      return null;
    }
  };

  app.post('/api/webhooks/woocommerce/order', async (req, res) => {
    const wooOrder = await validateWooWebhook(req, res);
    if (!wooOrder) return;
    
    console.log(`[Woo Webhook] Order ${wooOrder.id} received. Status: ${wooOrder.status}`);
    
    try {
      const client = await getWooClient();
      const storeId = client ? crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10) : null;
      
      const orders = await readData('orders');
      const customers = await readData('customers');
      const reservations = await readData('reservations');
      
      const existingIdx = orders.findIndex((o: any) => o.id === wooOrder.id);
      let order;
      
      if (existingIdx !== -1) {
        order = mergeWooOrder(orders[existingIdx], wooOrder);
        order.wooStoreId = storeId;
      } else {
        order = mapWooOrder(wooOrder, storeId);
      }
      
      // Resolve NP Refs
      await resolveNPRefsForOrder(order);
      
      // Ensure customer
      order.customerId = ensureCustomerExists(order, customers);
      
      // Ensure reservations
      const newResIds = createReservationsFromOrder(order, reservations);
      newResIds.forEach(id => {
        if (!order.reservationIds.includes(id)) {
          order.reservationIds.push(id);
        }
      });
      
      if (existingIdx !== -1) {
        orders[existingIdx] = order;
      } else {
        orders.push(order);
      }
      
      await writeData('orders', orders);
      await writeData('customers', customers);
      await writeData('reservations', reservations);
      
      res.status(200).send('OK');
    } catch (e: any) {
      console.error('Webhook processing error:', e);
      res.status(500).send('Error processing webhook');
    }
  });

  app.post('/api/webhooks/woocommerce/product', async (req, res) => {
    const payload = await validateWooWebhook(req, res);
    if (!payload) return;
    
    console.log(`[Woo Webhook] Product ${payload.id} received.`);
    
    try {
      const client = await getWooClient();
      const storeId = client ? crypto.createHash('sha1').update(client.storeUrl).digest('hex').slice(0, 10) : null;
      
      const products = await readData('products');
      const existingIdx = products.findIndex((p: any) => p.id === payload.id);
      
      let product;
      if (payload.type === 'variation' || (payload.parent_id && payload.parent_id !== 0)) {
        const parentId = payload.parent_id;
        const parentIdx = products.findIndex((p: any) => p.id === parentId);
        
        if (parentIdx !== -1) {
           const parentWoo = await wooFetch(`${client.storeUrl}/wp-json/wc/v3/products/${parentId}`, { headers: { Authorization: `Basic ${client.auth}` } }).then(r => r.json());
           const variationsData = await fetchWooVariations(client, parentId);
           
           product = await mergeWooProduct(products[parentIdx], parentWoo, client);
           product.variationsData = variationsData;
           product.wooStoreId = storeId;
           products[parentIdx] = product;
        } else {
           console.log(`[Woo Webhook] Parent product ${parentId} not found for variation ${payload.id}`);
           return res.status(200).send('Parent not found');
        }
      } else {
        if (existingIdx !== -1) {
          product = await mergeWooProduct(products[existingIdx], payload, client);
          product.wooStoreId = storeId;
        } else {
          let variationsData = [];
          if (payload.type === 'variable' && payload.variations?.length > 0) {
            variationsData = await fetchWooVariations(client, payload.id);
          }
          product = {
            ...payload,
            wooStoreId: storeId,
            price: parseFloat(payload.price || '0'),
            variationsData,
            date_modified: payload.date_modified,
            lastWooSyncAt: new Date().toISOString()
          };
        }
        
        if (existingIdx !== -1) {
          products[existingIdx] = product;
        } else {
          products.push(product);
        }
      }
      
      await writeData('products', products);
      invalidateProductsCache();
      
      res.status(200).send('OK');
    } catch (e: any) {
      console.error('Webhook processing error:', e);
      res.status(500).send('Error processing webhook');
    }
  });

  app.get('/api/np/settings', async (req, res) => {
    const hasApiKey = await hasSecret('np_api_key') || !!process.env.NP_API_KEY;
    res.json({ hasApiKey });
  });

  app.get('/api/np/cities', async (req, res) => {
    try {
      const query = (req.query.query as string || '').trim();
      if (query.length < 2) return res.json([]);

      const cacheKey = `cities:${query.toLowerCase()}`;
      const cached = await cacheGet(cacheKey);
      if (cached) return res.json(cached);

      const apiKeyToUse = await getNPKey();
      if (!apiKeyToUse) return res.status(400).json({ success: false, errors: ['NP API Key missing'] });

      const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKeyToUse,
          modelName: 'Address',
          calledMethod: 'getCities',
          methodProperties: { FindByString: query }
        })
      });
      const data = await response.json();
      if (data.success) {
        const result = data.data.map((c: any) => ({ Description: c.Description, Ref: c.Ref }));
        await cacheSet(cacheKey, result);
        return res.json(result);
      }
      res.status(400).json(data);
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/np/warehouses', async (req, res) => {
    try {
      const cityRef = req.query.cityRef as string;
      const type = req.query.type as string; // 'branch' | 'postomat' | 'all'
      const query = (req.query.query as string || '').trim();

      if (!cityRef) return res.status(400).json({ success: false, errors: ['cityRef is required'] });

      const cacheKey = `warehouses:${cityRef}:${type}:${query.toLowerCase()}`;
      const cached = await cacheGet(cacheKey);
      if (cached) return res.json(cached);

      const apiKeyToUse = await getNPKey();
      if (!apiKeyToUse) return res.status(400).json({ success: false, errors: ['NP API Key missing'] });

      const methodProperties: any = { CityRef: cityRef, FindByString: query };
      if (type === 'branch') methodProperties.TypeOfWarehouseRef = '9a3f2072-e80d-11e0-8b47-0025111ee147'; // Відділення
      if (type === 'postomat') methodProperties.TypeOfWarehouseRef = 'f9313370-4a3f-11e5-8282-005056801329'; // Поштомат

      const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKeyToUse,
          modelName: 'Address',
          calledMethod: 'getWarehouses',
          methodProperties
        })
      });
      const data = await response.json();
      if (data.success) {
        const result = data.data.map((w: any) => ({ Description: w.Description, Ref: w.Ref, Number: w.Number }));
        await cacheSet(cacheKey, result);
        return res.json(result);
      }
      res.status(400).json(data);
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/np/streets', async (req, res) => {
    try {
      const cityRef = req.query.cityRef as string;
      const query = (req.query.query as string || '').trim();

      if (!cityRef) return res.status(400).json({ success: false, errors: ['cityRef is required'] });
      if (query.length < 2) return res.json([]);

      const cacheKey = `streets:${cityRef}:${query.toLowerCase()}`;
      const cached = await cacheGet(cacheKey);
      if (cached) return res.json(cached);

      const apiKeyToUse = await getNPKey();
      if (!apiKeyToUse) return res.status(400).json({ success: false, errors: ['NP API Key missing'] });

      const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKeyToUse,
          modelName: 'Address',
          calledMethod: 'getStreet',
          methodProperties: { CityRef: cityRef, FindByString: query }
        })
      });
      const data = await response.json();
      if (data.success) {
        const result = data.data.map((s: any) => ({ Description: s.Description, Ref: s.Ref }));
        await cacheSet(cacheKey, result);
        return res.json(result);
      }
      res.status(400).json(data);
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  const ALLOWED_NP_METHODS = [
    'Address/getCities',
    'Address/getWarehouses',
    'Address/getStreet',
    'InternetDocument/save',
    'TrackingDocument/getStatusDocuments',
    'Common/getServiceTypes',
    'Counterparty/getCounterparties',
    'Counterparty/getCounterpartyContactPersons',
    'Counterparty/save',
    'ContactPerson/save'
  ];

  app.post('/api/np/cache/warehouses/refresh', async (req, res) => {
    try {
      const warehouses = await pool.query("DELETE FROM cache_store WHERE key LIKE 'warehouses:%'");
      const cities = await pool.query("DELETE FROM cache_store WHERE key LIKE 'cities:%'");
      const streets = await pool.query("DELETE FROM cache_store WHERE key LIKE 'streets:%'");
      
      log('SUCCESS', `Cleared NP cache: warehouses=${warehouses.rowCount}, cities=${cities.rowCount}, streets=${streets.rowCount}`);
      
      res.json({ 
        success: true, 
        deletedWarehouses: warehouses.rowCount,
        deletedCities: cities.rowCount,
        deletedStreets: streets.rowCount
      });
    } catch (e: any) {
      log('ERROR', `Failed to clear warehouse cache: ${e.message}`);
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/np/proxy', async (req, res) => {
    const apiKeyToUse = await getNPKey();
    if (!apiKeyToUse) {
      return res.status(400).json({ success: false, errors: ['API Key Nova Poshta не налаштовано на сервері'] });
    }

    try {
      const { modelName, calledMethod, methodProperties, forceSync } = req.body;
      
      if (!modelName || !calledMethod || typeof methodProperties !== 'object') {
        return res.status(400).json({ success: false, errors: ['Invalid payload shape'] });
      }

      const methodKey = `${modelName}/${calledMethod}`;
      if (!ALLOWED_NP_METHODS.includes(methodKey)) {
        return res.status(403).json({ success: false, errors: [`Method ${methodKey} is not allowed`] });
      }

      // Rate limiting for TrackingDocument/getStatusDocuments
      if (methodKey === 'TrackingDocument/getStatusDocuments') {
        const documents = methodProperties.Documents || [];
        if (documents.length === 1) {
          const ttn = documents[0].DocumentNumber;
          const cached = trackingCache[ttn];
          const now = Date.now();
          if (!forceSync && cached && (now - cached.timestamp < TRACKING_CACHE_TTL)) {
            const minutesAgo = Math.round((now - cached.timestamp) / 60000);
            return res.json({
              success: true,
              data: cached.data,
              throttled: true,
              minutesAgo
            });
          }
        }
      }

      const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: apiKeyToUse,
          modelName,
          calledMethod,
          methodProperties
        })
      });
      const data = await response.json();

      // Cache successful tracking responses
      if (methodKey === 'TrackingDocument/getStatusDocuments' && data.success) {
        const documents = methodProperties.Documents || [];
        if (documents.length === 1) {
          const ttn = documents[0].DocumentNumber;
          trackingCache[ttn] = {
            timestamp: Date.now(),
            data: data.data
          };
        }
      }

      res.json(data);
    } catch (error: any) {
      res.status(500).json({ success: false, errors: [error.message] });
    }
  });

  app.post('/api/orders/:id/resolve-np', async (req, res) => {
    try {
      const { id } = req.params;
      const orders = await readData('orders') as any[];
      const orderIdx = orders.findIndex((o: any) => o.id == id);
      
      if (orderIdx === -1) return res.status(404).json({ success: false, error: 'Order not found' });
      
      const order = orders[orderIdx];
      const changed = await resolveNPRefsForOrder(order);
      
      if (changed) {
        await writeData('orders', orders);
        
        // Also update customer if linked
        if (order.customerId) {
           const customers = await readData('customers') as any[];
           const customer = customers.find((c: any) => c.id === order.customerId);
           if (customer) {
             let custChanged = false;
             if (order.npCityName && customer.npCityName !== order.npCityName) { customer.npCityName = order.npCityName; custChanged = true; }
             if (order.npCityRef && customer.npCityRef !== order.npCityRef) { customer.npCityRef = order.npCityRef; custChanged = true; }
             if (order.npWarehouseName && customer.npWarehouseName !== order.npWarehouseName) { customer.npWarehouseName = order.npWarehouseName; custChanged = true; }
             if (order.npWarehouseRef && customer.npWarehouseRef !== order.npWarehouseRef) { customer.npWarehouseRef = order.npWarehouseRef; custChanged = true; }
             
             if (custChanged) await writeData('customers', customers);
           }
        }
      }
      
      res.json({ success: true, order, changed });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.patch('/api/customers/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const customers = await readData('customers') as any[];
      const idx = customers.findIndex((c: any) => c.id === id);
      
      if (idx === -1) return res.status(404).json({ success: false, error: 'Customer not found' });
      
      // Allowed fields
      const allowed = ['fullName', 'phone', 'email', 'city', 'notes', 'instagram', 'npCityName', 'npCityRef', 'npWarehouseName', 'npWarehouseRef'];
      
      let changed = false;
      allowed.forEach(field => {
        if (updates[field] !== undefined) {
          customers[idx][field] = updates[field];
          changed = true;
        }
      });
      
      if (changed) {
        await writeData('customers', customers);
      }
      
      res.json({ success: true, customer: customers[idx] });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/np/create-ttn', async (req, res) => {
    const { orderId, methodProperties } = req.body;
    log('INFO', `TTN creation started for order ${orderId}`);
    try {
      if (!orderId || !methodProperties) return res.status(400).json({ success: false, errors: ['Missing orderId or methodProperties'] });

      const orders = await readData<any>('orders');
      let order = orders.find((o: any) => o.id === orderId || o.id.toString() === orderId.toString());
      
      if (!order) {
         // Try finding by wooId
         order = orders.find((o: any) => o.wooId && (o.wooId === orderId || o.wooId.toString() === orderId.toString()));
      }

      if (!order) {
        log('WARN', `Create TTN: Order not found for ID ${orderId}`);
        return res.status(404).json({ success: false, errors: ['Замовлення не знайдено на сервері'] });
      }

      const apiKeyToUse = await getNPKey();
      if (!apiKeyToUse) return res.status(400).json({ success: false, errors: ['NP API Key missing'] });

      // Inject API key
      const payload = {
        apiKey: apiKeyToUse,
        modelName: 'InternetDocument',
        calledMethod: 'save',
        methodProperties
      };

      const response = await fetch('https://api.novaposhta.ua/v2.0/json/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (data.success && data.data && data.data.length > 0) {
        const ttn = data.data[0].IntDocNumber;
        const ref = data.data[0].Ref;
        
        // Update order
        order.trackingNumber = ttn;
        order.ttnRef = ref;
        order.ttnSource = 'auto';
        order.delivery = {
            ...(order.delivery || {}),
            ttnNumber: ttn,
            ttnRef: ref,
            ttnData: data.data[0]
        };
        
        await writeData('orders', orders);
        
        log('SUCCESS', `TTN created: ${ttn} for order ${order.id}`);
        return res.json({ success: true, ttn, ref, data: data.data });
      } else {
        log('ERROR', `NP API error for order ${order.id}: ${JSON.stringify(data.errors)}`);
        return res.status(400).json({ success: false, errors: data.errors || ['Failed to create TTN'] });
      }

    } catch (e: any) {
      log('ERROR', `Create TTN exception: ${e.message}`);
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });





  // Manual Linking
  app.post('/api/payments/link', async (req, res) => {
    try {
      const { transactionId, orderId, note } = req.body;
      if (!transactionId || !orderId) return res.status(400).json({ success: false, errors: ['Missing transactionId or orderId'] });

      const transactions = await readData<any>('bank_transactions');
      const orders = await readData<any>('orders');

      const txIndex = transactions.findIndex((t: any) => t.id === transactionId);
      if (txIndex === -1) return res.status(404).json({ success: false, errors: ['Transaction not found'] });

      // Check if already linked to ANOTHER order
      if (transactions[txIndex].linkedOrderId && transactions[txIndex].linkedOrderId.toString() !== orderId.toString()) {
        return res.status(409).json({ 
          success: false, 
          errors: [`Payment already linked to order #${transactions[txIndex].linkedOrderId}`] 
        });
      }

      const order = orders.find((o: any) => o.id === orderId || o.id.toString() === orderId.toString());
      if (!order) return res.status(404).json({ success: false, errors: ['Order not found'] });

      // Update Transaction
      transactions[txIndex].linkedOrderId = order.id;
      transactions[txIndex].linkedAt = Date.now();
      transactions[txIndex].linkNote = note || null;

      // Update Order
      if (!order.paymentIds) order.paymentIds = [];
      if (!order.paymentIds.includes(transactionId)) {
        order.paymentIds.push(transactionId);
        order.crmEdited = true;
      }

      await writeData('bank_transactions', transactions);
      await writeData('orders', orders);

      log('SUCCESS', `Linked transaction ${transactionId} to order ${order.id}`);
      res.json({ success: true, transaction: transactions[txIndex], order });

    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/payments/unlink', async (req, res) => {
    try {
      const { transactionId } = req.body;
      if (!transactionId) return res.status(400).json({ success: false, errors: ['Missing transactionId'] });

      const transactions = await readData<any>('bank_transactions');
      const orders = await readData<any>('orders');

      const txIndex = transactions.findIndex((t: any) => t.id === transactionId);
      if (txIndex === -1) return res.status(404).json({ success: false, errors: ['Transaction not found'] });

      const linkedOrderId = transactions[txIndex].linkedOrderId;

      // Update Transaction
      transactions[txIndex].linkedOrderId = null;
      transactions[txIndex].linkedAt = null;
      transactions[txIndex].linkNote = null;

      // Update Order if exists
      if (linkedOrderId) {
        const order = orders.find((o: any) => o.id === linkedOrderId || o.id.toString() === linkedOrderId.toString());
        if (order && order.paymentIds) {
          order.paymentIds = order.paymentIds.filter((id: string) => id !== transactionId);
          order.crmEdited = true;
        }
      }

      await writeData('bank_transactions', transactions);
      await writeData('orders', orders);

      log('SUCCESS', `Unlinked transaction ${transactionId}`);
      res.json({ success: true, transaction: transactions[txIndex] });

    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  const getMonoAcquiringPubkey = async () => {
    const cachedKey = await cacheGet('mono_acquiring_pubkey');
    if (cachedKey) return cachedKey;

    const acquiringToken = await getSecret('mono_acquiring_token');
    if (!acquiringToken) return null;

    const response = await fetch('https://api.monobank.ua/api/merchant/pubkey', {
      headers: { 'X-Token': acquiringToken }
    });

    if (response.ok) {
      const data = await response.json();
      if (data.key) {
        await cacheSet('mono_acquiring_pubkey', data.key, 24 * 60 * 60 * 1000);
        return data.key;
      }
    }
    return null;
  };

  app.post('/api/orders/:id/items', async (req, res) => {
    try {
      const { id } = req.params;
      const { item } = req.body;
      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.id.toString() === id.toString());
      if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

      if (!order.items) order.items = [];
      order.items.push(item);
      
      // Recalculate total
      order.total = order.items.reduce((sum: number, i: any) => sum + (i.qty * i.unitPrice), 0).toString();
      order.crmEdited = true;

      // Handle reservation
      const reservations = await readData<any>('reservations');
      const resId = `res_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
      reservations.push({
        id: resId,
        orderId: order.id,
        productId: item.productId,
        sku: item.sku,
        barcode: item.barcode || '',
        qtyReserved: item.qty,
        createdAt: new Date().toISOString(),
        status: 'active'
      });

      await writeData('orders', orders);
      await writeData('reservations', reservations);
      res.json({ success: true, order });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.patch('/api/orders/:id/items/:index/price', async (req, res) => {
    try {
      const { id, index } = req.params;
      const { unitPrice } = req.body;
      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.id.toString() === id.toString());
      if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

      const idx = parseInt(index);
      if (order.items && order.items[idx]) {
        order.items[idx].unitPrice = unitPrice;
        // Recalculate total
        order.total = order.items.reduce((sum: number, i: any) => sum + (i.qty * i.unitPrice), 0).toString();
        order.crmEdited = true;
        await writeData('orders', orders);
        res.json({ success: true, order });
      } else {
        res.status(404).json({ success: false, error: 'Item not found' });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.delete('/api/orders/:id/items/:index', async (req, res) => {
    try {
      const { id, index } = req.params;
      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.id.toString() === id.toString());
      if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

      const idx = parseInt(index);
      if (order.items && order.items[idx]) {
        const removedItem = order.items[idx];
        order.items.splice(idx, 1);
        
        // Recalculate total
        order.total = order.items.reduce((sum: number, i: any) => sum + (i.qty * i.unitPrice), 0).toString();
        order.crmEdited = true;

        // Adjust reservation
        const reservations = await readData<any>('reservations');
        const resIdx = reservations.findIndex((r: any) => r.orderId.toString() === id.toString() && r.productId === removedItem.productId && r.status === 'active');
        if (resIdx !== -1) {
          reservations[resIdx].status = 'released';
        }

        await writeData('orders', orders);
        await writeData('reservations', reservations);
        res.json({ success: true, order });
      } else {
        res.status(404).json({ success: false, error: 'Item not found' });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.get('/api/orders/:id/linked-documents', async (req, res) => {
    try {
      const { id } = req.params;
      const transactions = await readData<any>('bank_transactions');
      const linkedPayments = transactions.filter((t: any) => t.linkedOrderId?.toString() === id.toString());
      
      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.id.toString() === id.toString());
      
      const docs: any[] = [];
      
      // Payments
      linkedPayments.forEach((p: any) => {
        docs.push({
          id: p.id,
          type: 'payment',
          number: p.id.substring(0, 8),
          date: p.occurredAt,
          amount: p.amount,
          status: 'Проведено'
        });
      });

      // TTN
      if (order?.trackingNumber) {
        docs.push({
          id: order.trackingNumber,
          type: 'ttn',
          number: order.trackingNumber,
          date: order.createdAt,
          status: order.deliveryStatus || 'Створено'
        });
      }

      // Sales, Returns, etc (Mocked for now as we don't have a separate table for them yet, but we can use stock movements)
      const movements = await readData<any>('stock_movements');
      const linkedMovements = movements.filter((m: any) => m.sourceId?.toString() === id.toString());
      
      linkedMovements.forEach((m: any) => {
        if (m.sourceType === 'sale' || m.sourceType === 'shipment' || m.sourceType === 'production') {
          if (!docs.find(d => d.id === m.id)) {
             docs.push({
               id: m.id,
               type: m.sourceType === 'production' ? 'receipt' : 'sale',
               number: m.id,
               date: m.createdAt,
               status: 'Проведено'
             });
          }
        }
        if (m.sourceType === 'return') {
          if (!docs.find(d => d.id === m.id)) {
            docs.push({
              id: m.id,
              type: 'return',
              number: m.id,
              date: m.createdAt,
              status: 'Проведено'
            });
          }
        }
      });

      // Production Orders
      const prodOrders = await readData<any>('production_orders');
      const linkedProd = prodOrders.filter((p: any) => p.orderId.toString() === id.toString());
      linkedProd.forEach((p: any) => {
        docs.push({
          id: p.id,
          type: 'production',
          number: p.id,
          date: p.createdAt,
          status: p.status
        });
      });

      res.json({ success: true, documents: docs });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.patch('/api/orders/:id/shipment-date', async (req, res) => {
    try {
      const { id } = req.params;
      const { shipmentDate } = req.body;
      const orders = await readData<any>('orders');
      const idx = orders.findIndex(o => o.id.toString() === id.toString());
      if (idx === -1) return res.status(404).json({ success: false, error: 'Order not found' });
      
      orders[idx].shipmentDate = shipmentDate;
      orders[idx].crmEdited = true;
      await writeData('orders', orders);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Materials
  app.get('/api/materials', async (req, res) => {
    try {
      const materials = await readData<any>('materials');
      res.json({ success: true, materials });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/materials', async (req, res) => {
    try {
      const materials = await readData<any>('materials');
      const newMaterial = {
        id: `mat_${Date.now()}`,
        ...req.body,
        stock: req.body.stock || 0
      };
      materials.push(newMaterial);
      await writeData('materials', materials);
      res.json({ success: true, material: newMaterial });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Material Receipts
  app.get('/api/material-receipts', async (req, res) => {
    try {
      const receipts = await readData<any>('material_receipts');
      res.json({ success: true, receipts });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/material-receipts', async (req, res) => {
    try {
      const receipts = await readData<any>('material_receipts');
      const newReceipt = {
        id: `mr_${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'draft',
        ...req.body
      };
      receipts.push(newReceipt);
      await writeData('material_receipts', receipts);
      res.json({ success: true, receipt: newReceipt });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/material-receipts/:id/post', async (req, res) => {
    try {
      const { id } = req.params;
      const receipts = await readData<any>('material_receipts');
      const idx = receipts.findIndex((r: any) => r.id === id);
      if (idx === -1 || receipts[idx].status !== 'draft') {
        return res.status(404).json({ success: false, error: 'Receipt not found or already posted' });
      }

      const receipt = receipts[idx];
      const materials = await readData<any>('materials');

      receipt.items.forEach((item: any) => {
        const material = materials.find((m: any) => m.id === item.materialId);
        if (material) {
          material.stock += item.qty;
        }
      });

      receipt.status = 'posted';
      await writeData('material_receipts', receipts);
      await writeData('materials', materials);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Production Orders
  app.get('/api/production-orders', async (req, res) => {
    try {
      const orders = await readData<any>('production_orders');
      res.json({ success: true, orders });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/production-orders', async (req, res) => {
    try {
      const orders = await readData<any>('production_orders');
      const newOrder = {
        id: `prod_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'Нове',
        ...req.body
      };
      orders.push(newOrder);
      await writeData('production_orders', orders);
      res.json({ success: true, order: newOrder });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.patch('/api/production-orders/:id/status', async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const orders = await readData<any>('production_orders');
      const idx = orders.findIndex(o => o.id === id);
      if (idx === -1) return res.status(404).json({ success: false, error: 'Production order not found' });
      
      const oldStatus = orders[idx].status;
      orders[idx].status = status;
      orders[idx].updatedAt = new Date().toISOString();

      // Logic for "Вироблено"
      if (status === 'Вироблено' && oldStatus !== 'Вироблено') {
        const prodOrder = orders[idx];
        const products = await readData<any>('products');
        const materials = await readData<any>('materials');
        const movements = await readData<any>('stock_movements');

        // 1. Subtract materials
        if (prodOrder.specification && Array.isArray(prodOrder.specification)) {
          prodOrder.specification.forEach((bom: any) => {
            const material = materials.find((m: any) => m.id === bom.materialId);
            if (material) {
              material.stock -= (bom.quantity * prodOrder.qty);
            }
          });
        }

        // 2. Add finished product to stock
        const product = products.find((p: any) => p.id === prodOrder.productId);
        if (product) {
          const qtyBefore = product.inStockQty;
          product.inStockQty += prodOrder.qty;
          
          // 3. Create stock movement
          movements.push({
            id: `mv_prod_${Date.now()}`,
            createdAt: new Date().toISOString(),
            sourceType: 'production',
            sourceId: prodOrder.id,
            productId: product.id,
            sku: product.sku,
            barcode: product.barcode,
            qtyDelta: prodOrder.qty,
            qtyBefore,
            qtyAfter: product.inStockQty,
            note: `Виробництво #${prodOrder.id}`
          });
          product.crmEdited = true;
        }

        await writeData('products', products);
        await writeData('materials', materials);
        await writeData('stock_movements', movements);
      }

      await writeData('production_orders', orders);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/production-orders/bulk-status', async (req, res) => {
    try {
      const { ids, status } = req.body;
      const orders = await readData<any>('production_orders');
      let changed = false;
      
      for (const id of ids) {
        const idx = orders.findIndex((o: any) => o.id === id);
        if (idx !== -1) {
          const oldStatus = orders[idx].status;
          orders[idx].status = status;
          orders[idx].updatedAt = new Date().toISOString();
          changed = true;

          // Logic for "Вироблено" in bulk
          if (status === 'Вироблено' && oldStatus !== 'Вироблено') {
            const prodOrder = orders[idx];
            const products = await readData<any>('products');
            const materials = await readData<any>('materials');
            const movements = await readData<any>('stock_movements');

            if (prodOrder.specification && Array.isArray(prodOrder.specification)) {
              prodOrder.specification.forEach((bom: any) => {
                const material = materials.find((m: any) => m.id === bom.materialId);
                if (material) {
                  material.stock -= (bom.quantity * prodOrder.qty);
                }
              });
            }

            const product = products.find((p: any) => p.id === prodOrder.productId);
            if (product) {
              const qtyBefore = product.inStockQty;
              product.inStockQty += prodOrder.qty;
              movements.push({
                id: `mv_prod_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
                createdAt: new Date().toISOString(),
                sourceType: 'production',
                sourceId: prodOrder.id,
                productId: product.id,
                sku: product.sku,
                barcode: product.barcode,
                qtyDelta: prodOrder.qty,
                qtyBefore,
                qtyAfter: product.inStockQty,
                note: `Виробництво #${prodOrder.id}`
              });
              product.crmEdited = true;
            }
            await writeData('products', products);
            await writeData('materials', materials);
            await writeData('stock_movements', movements);
          }
        }
      }

      if (changed) {
        await writeData('production_orders', orders);
      }
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  app.post('/api/inventory/:id/post', async (req, res) => {
    try {
      const { id } = req.params;
      const docs = await readData<any>('inventory_docs');
      const docIdx = docs.findIndex((d: any) => d.id === id);
      if (docIdx === -1 || docs[docIdx].status !== 'draft') {
        return res.status(404).json({ success: false, error: 'Document not found or already posted' });
      }

      const doc = docs[docIdx];
      const products = await readData<any>('products');
      const movements = await readData<any>('stock_movements');

      doc.lines.forEach((line: any) => {
        const product = products.find((p: any) => p.id === line.productId);
        if (product) {
          const qtyDelta = line.qtyScanned - line.qtyBook;
          if (qtyDelta !== 0) {
            const movementType = qtyDelta > 0 ? 'receipt' : 'write-off';
            movements.push({
              id: `mv_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
              createdAt: new Date().toISOString(),
              sourceType: movementType,
              sourceId: doc.id,
              productId: product.id,
              sku: product.sku,
              barcode: product.barcode,
              qtyDelta,
              qtyBefore: line.qtyBook,
              qtyAfter: line.qtyScanned,
              note: `Інвентаризація #${doc.id}`
            });
            product.inStockQty = line.qtyScanned;
            product.crmEdited = true;
          }
        }
      });

      doc.status = 'posted';
      await writeData('inventory_docs', docs);
      await writeData('products', products);
      await writeData('stock_movements', movements);

      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });
  app.get('/api/mono/acquiring/pubkey', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const pubkey = await getMonoAcquiringPubkey();
      if (pubkey) {
        return res.json({ success: true, pubkey });
      } else {
        return res.status(500).json({ success: false, error: 'Failed to get pubkey from Monobank or token is missing' });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // --- Monobank Acquiring ---

  app.post('/api/secrets/mono_invoice_caption', async (req, res) => {
    try {
      const { value } = req.body;
      await setSecret('mono_invoice_caption', String(value));
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.get('/api/secrets/mono_invoice_caption', async (req, res) => {
    try {
      const value = await getSecret('mono_invoice_caption');
      res.json({ success: true, value: value || '' });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  app.post('/api/mono/acquiring/invoice', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token !== process.env.ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });

    try {
      const { orderId, additionalAmount = 0 } = req.body;
      if (!orderId) return res.status(400).json({ success: false, error: 'Missing orderId' });

      const acquiringToken = await getSecret('mono_acquiring_token');
      if (!acquiringToken) {
        return res.status(400).json({ success: false, error: 'Acquiring token not configured' });
      }

      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.id === orderId || o.id.toString() === orderId.toString());
      if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

      const totalAmount = parseFloat(order.total || '0') + parseFloat(additionalAmount);
      const amountMinor = Math.round(totalAmount * 100);

      const itemsSummary = order.items?.map((i: any) => i.name).join(', ') || 'Товари';
      const orderNum = order.number || order.id;

      let caption = await getSecret('mono_invoice_caption');
      if (!caption) caption = 'Замовлення #{{orderNumber}} — THE OTHERS';
      
      const destination = caption.replace('{{orderNumber}}', String(orderNum));

      const payload = {
        amount: amountMinor,
        ccy: 980,
        reference: String(orderNum),
        webHookUrl: `${process.env.APP_URL || 'https://' + req.get('host')}/api/plata/webhook`,
        merchantPaymInfo: {
          reference: String(orderNum),
          destination: destination,
          comment: itemsSummary.substring(0, 255)
        }
      };

      const response = await fetch('https://api.monobank.ua/api/merchant/invoice/create', {
        method: 'POST',
        headers: {
          'X-Token': acquiringToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const text = await safeReadText(response);
        return res.status(response.status).json({ success: false, error: `Monobank API error: ${response.status}`, details: text });
      }

      const data = await response.json();
      if (data.invoiceId && data.pageUrl) {
        order.monoInvoiceId = data.invoiceId;
        order.monoInvoiceUrl = data.pageUrl;
        order.crmEdited = true;
        await writeData('orders', orders);
        
        // Also save to mono_acquiring_payments
        const invoices = await readData<any>('mono_acquiring_payments');
        const existing = invoices.find((i: any) => i.invoiceId === data.invoiceId);
        if (!existing) {
          invoices.push({
            id: `mono_acq_evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            invoiceId: data.invoiceId,
            status: 'created',
            amountMinor: amountMinor,
            amount: amountMinor / 100,
            currency: 'UAH',
            reference: String(orderNum),
            linkedOrderId: order.id,
            rawPayload: null,
            createdDate: new Date().toISOString(),
            modifiedDate: new Date().toISOString()
          });
          await writeData('mono_acquiring_payments', invoices);
        }

        return res.json({ success: true, invoiceUrl: data.pageUrl, invoiceId: data.invoiceId });
      } else {
        return res.status(500).json({ success: false, error: 'Invalid response from Monobank', details: data });
      }
    } catch (e: any) {
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Pay by Mono (Acquiring)
  app.post('/api/mono/acquiring/register', async (req, res) => {
    try {
      const { invoiceId, orderId } = req.body;
      if (!invoiceId || !orderId) return res.status(400).json({ success: false, errors: ['Missing invoiceId or orderId'] });

      const invoices = await readData<any>('mono_invoices');
      const existing = invoices.find((i: any) => i.invoiceId === invoiceId);

      if (existing) {
        existing.orderId = orderId;
      } else {
        invoices.push({
          invoiceId,
          orderId,
          status: 'created', // default
          amount: 0,
          ccy: 980,
          createdDate: new Date().toISOString(),
          modifiedDate: new Date().toISOString(),
          raw: {}
        });
      }

      await writeData('mono_invoices', invoices);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ success: false, errors: [e.message] });
    }
  });

  // Webhook handler logic
  const handleMonoWebhook = async (req: ExpRequest, res: ExpResponse) => {
    try {
      const xSign = req.headers['x-sign'] as string;
      if (!xSign) {
        await log('WARN', 'Monobank Acquiring webhook missing X-Sign header');
        return res.status(401).send('Missing signature');
      }

      const rawBodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!rawBodyBuffer) {
        await log('ERROR', 'Monobank Acquiring webhook missing rawBody');
        return res.status(400).send('Missing body');
      }

      const pubkey = await getMonoAcquiringPubkey();
      if (!pubkey) {
        await log('ERROR', 'Monobank Acquiring webhook failed: pubkey not available');
        return res.status(500).send('Internal error');
      }

      let isValid = false;
      try {
        const verify = crypto.createVerify('SHA256');
        verify.update(rawBodyBuffer);
        verify.end();
        isValid = verify.verify(pubkey, xSign, 'base64');
      } catch (e: any) {
        await log('ERROR', `Monobank Acquiring signature verification error: ${e.message}`);
      }

      if (!isValid) {
        await log('WARN', 'Monobank Acquiring webhook invalid signature');
        return res.status(401).send('Invalid signature');
      }

      // Valid signature, respond 200 OK immediately
      res.status(200).send('OK');

      const body = JSON.parse(rawBodyBuffer.toString('utf8'));
      const { invoiceId, status, modifiedDate, amount, ccy, reference } = body;
      
      if (!invoiceId) return;

      await log('INFO', `Monobank Acquiring webhook received: invoiceId=${invoiceId}, status=${status}`);

      const invoices = await readData<any>('mono_acquiring_payments');
      let invoice = invoices.find((i: any) => i.invoiceId === invoiceId);

      if (!invoice) {
        invoice = {
          id: `mono_acq_evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          invoiceId,
          status,
          amountMinor: amount,
          amount: amount / 100,
          currency: 'UAH',
          reference,
          linkedOrderId: null,
          rawPayload: body,
          createdDate: body.createdDate || new Date().toISOString(),
          modifiedDate
        };
        invoices.push(invoice);
      } else {
        if (new Date(modifiedDate).getTime() > new Date(invoice.modifiedDate).getTime()) {
           invoice.status = status;
           invoice.modifiedDate = modifiedDate;
           invoice.amountMinor = amount;
           invoice.amount = amount / 100;
           invoice.reference = reference;
           invoice.rawPayload = body;
        } else {
           // Idempotent: already processed this or newer state
           return;
        }
      }

      await writeData('mono_acquiring_payments', invoices);

      let orderId = invoice.linkedOrderId;
      const orders = await readData<any>('orders');
      
      if (!orderId && reference) {
         const refStr = String(reference).trim();
         // Match priority: a) order.number, b) order.wooId
         let matchedOrder = orders.find((o: any) => String(o.number) === refStr);
         if (!matchedOrder) {
           matchedOrder = orders.find((o: any) => String(o.wooId) === refStr);
         }
         
         // Fallback: exact amount + time window +/- 2h
         if (!matchedOrder) {
           const amountUAH = amount / 100;
           const webhookTime = new Date(modifiedDate).getTime();
           matchedOrder = orders.find((o: any) => {
             if (Math.abs(parseFloat(o.total || '0') - amountUAH) > 0.01) return false;
             const orderTime = new Date(o.createdAt).getTime();
             if (Math.abs(orderTime - webhookTime) > 2 * 60 * 60 * 1000) return false;
             // Optional: check phone/email if present in payload
             return true;
           });
         }

         if (matchedOrder) {
            orderId = matchedOrder.id;
            invoice.linkedOrderId = orderId;
            await writeData('mono_acquiring_payments', invoices);
            await log('INFO', `Monobank Acquiring matched order: ${orderId} (ref: ${reference})`);
         } else {
            await log('WARN', `Monobank Acquiring no match found for reference: ${reference}`);
         }
      }

      const autoMarkPaid = await getSecret('mono_auto_mark_paid');
      
      if (orderId && status === 'success') {
         // Verify amount matches order total if we found an order
         const order = orders.find((o: any) => o.id === orderId || o.id.toString() === orderId.toString());
         if (order) {
           const orderTotal = parseFloat(order.total || '0');
           const paidAmount = amount / 100;
           if (Math.abs(orderTotal - paidAmount) > 1.0) { // Allow 1 UAH difference
             await log('WARN', `Monobank Acquiring: Amount mismatch for order ${orderId}. Paid: ${paidAmount}, Order: ${orderTotal}`);
             // We still record the transaction but maybe don't mark as fully paid automatically?
             // For now, let's proceed but log warning.
           }
         }

         const transactions = await readData<any>('bank_transactions');
         const txId = `mono_acq_${invoiceId}`;
         const existingTx = transactions.find((t: any) => t.id === txId);
         
         if (!existingTx) {
           const tx: any = {
             id: txId,
             source: 'mono_acquiring',
             occurredAt: new Date(modifiedDate).toISOString(),
             amount: amount / 100,
             currency: 'UAH',
             description: `Plata by Mono: Invoice ${invoiceId}`,
             linkedOrderId: orderId,
             linkedAt: Date.now(),
             linkNote: 'Auto-linked via Webhook',
             provider: 'mono_acquiring',
             payerName: body.walletData?.cardMask || 'Card',
             externalRef: invoiceId,
             raw: body,
             status: 'linked'
           };
           transactions.push(tx);
           await writeData('bank_transactions', transactions);
           
           if (autoMarkPaid !== 'false' && order) {
             if (!order.paymentIds) order.paymentIds = [];
             if (!order.paymentIds.includes(txId)) {
               order.paymentIds.push(txId);
               order.paymentStatus = 'paid';
               if (!order.paidAt) order.paidAt = new Date().toISOString();
               order.crmEdited = true;
               await writeData('orders', orders);
               await log('SUCCESS', `Plata by Mono: Auto-linked invoice ${invoiceId} to order ${orderId} and marked as paid`);
             }
           }
         }
      }
    } catch (e: any) {
      console.error('Monobank Acquiring webhook error:', e);
      await log('ERROR', `Monobank Acquiring webhook error: ${e.message}`);
      if (!res.headersSent) res.status(500).send('Internal error');
    }
  };

  app.post('/api/webhooks/mono/acquiring', handleMonoWebhook);
  app.post('/api/plata/webhook', handleMonoWebhook); // Alias for new endpoint

  // Polling fallback
  const pollMonoInvoices = async () => {
    try {
      const acquiringToken = await getSecret('mono_acquiring_token');
      if (!acquiringToken) return;

      // Last 24 hours
      const from = Math.floor((Date.now() - 24 * 60 * 60 * 1000) / 1000);
      const to = Math.floor(Date.now() / 1000);

      const response = await fetch(`https://api.monobank.ua/api/merchant/invoice/list?from=${from}&to=${to}`, {
        headers: { 'X-Token': acquiringToken }
      });

      if (!response.ok) return;

      const invoices = await response.json();
      if (!Array.isArray(invoices)) return;

      const dbInvoices = await readData<any>('mono_acquiring_payments');
      const orders = await readData<any>('orders');
      const transactions = await readData<any>('bank_transactions');
      const autoMarkPaid = await getSecret('mono_auto_mark_paid');
      let changes = false;

      for (const inv of invoices) {
        if (inv.status !== 'success') continue;

        const invoiceId = inv.invoiceId;
        const amount = inv.amount; // minor units
        const modifiedDate = inv.modifiedDate;
        const reference = inv.reference;

        let dbInv = dbInvoices.find((i: any) => i.invoiceId === invoiceId);
        if (!dbInv) {
           dbInv = {
            id: `mono_acq_evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            invoiceId,
            status: inv.status,
            amountMinor: amount,
            amount: amount / 100,
            currency: 'UAH',
            reference,
            linkedOrderId: null,
            rawPayload: inv,
            createdDate: inv.createdDate,
            modifiedDate
          };
          dbInvoices.push(dbInv);
          changes = true;
        } else {
           if (dbInv.status !== inv.status) {
             dbInv.status = inv.status;
             dbInv.modifiedDate = modifiedDate;
             changes = true;
           }
        }

        // Matching logic
        let orderId = dbInv.linkedOrderId;
        if (!orderId && reference) {
           const refStr = String(reference).trim();
           let matchedOrder = orders.find((o: any) => String(o.number) === refStr);
           if (!matchedOrder) matchedOrder = orders.find((o: any) => String(o.wooId) === refStr);
           
           if (matchedOrder) {
              orderId = matchedOrder.id;
              dbInv.linkedOrderId = orderId;
              changes = true;
              await log('INFO', `Monobank Polling matched order: ${orderId} (ref: ${reference})`);
           }
        }

        if (orderId && inv.status === 'success') {
           const txId = `mono_acq_${invoiceId}`;
           const existingTx = transactions.find((t: any) => t.id === txId);
           
           if (!existingTx) {
             const tx: any = {
               id: txId,
               source: 'mono_acquiring',
               occurredAt: new Date(modifiedDate).toISOString(),
               amount: amount / 100,
               currency: 'UAH',
               description: `Plata by Mono: Invoice ${invoiceId}`,
               linkedOrderId: orderId,
               linkedAt: Date.now(),
               linkNote: 'Auto-linked via Polling',
               provider: 'mono_acquiring',
               payerName: inv.walletData?.cardMask || 'Card',
               externalRef: invoiceId,
               raw: inv,
               status: 'linked'
             };
             transactions.push(tx);
             await writeData('bank_transactions', transactions);
             
             const order = orders.find((o: any) => o.id === orderId || o.id.toString() === orderId.toString());
             if (order && autoMarkPaid !== 'false') {
               if (!order.paymentIds) order.paymentIds = [];
               if (!order.paymentIds.includes(txId)) {
                 order.paymentIds.push(txId);
                 order.paymentStatus = 'paid';
                 if (!order.paidAt) order.paidAt = new Date().toISOString();
                 order.crmEdited = true;
                 await writeData('orders', orders);
                 await log('SUCCESS', `Plata by Mono Polling: Auto-linked invoice ${invoiceId} to order ${orderId}`);
               }
             }
           }
        }
      }

      if (changes) {
        await writeData('mono_acquiring_payments', dbInvoices);
      }

    } catch (e: any) {
      console.error('Polling error', e);
    }
  };

  // Poll every 5 minutes
  setInterval(pollMonoInvoices, 5 * 60 * 1000);
  // Run once on startup after a delay
  setTimeout(pollMonoInvoices, 10000);

  app.get('/api/np/label', async (req, res) => {
    const ttn = req.query.ttn as string;
    log('INFO', `Label request for TTN: ${ttn}`);

    try {
      const apiKeyToUse = await getNPKey();
      if (!apiKeyToUse) {
        log('ERROR', 'NP API Key not configured for label printing');
        return res.status(400).json({ success: false, error: 'API Key Nova Poshta не налаштовано на сервері' });
      }

      if (!ttn) {
        return res.status(400).json({ success: false, error: 'Missing TTN parameter' });
      }

      // Try to find the internal Ref for this TTN in our database
      const orders = await readData<any>('orders');
      const order = orders.find((o: any) => o.trackingNumber === ttn || o.delivery?.ttnNumber === ttn);
      const ttnRef = order?.ttnRef || order?.delivery?.ttnRef || ttn;

      log('INFO', `Using Ref: ${ttnRef} for TTN: ${ttn}`);

      // Nova Poshta printing URL for 100x100 marking
      // Format: https://my.novaposhta.ua/orders/printMarking100x100/orders/REF/type/pdf/apiKey/KEY
      const printUrl = `https://my.novaposhta.ua/orders/printMarking100x100/orders/${ttnRef}/type/pdf/apiKey/${apiKeyToUse}`;
      
      log('INFO', `Fetching label from NP: ${printUrl.replace(apiKeyToUse, '***')}`);

      const response = await fetch(printUrl);
      
      if (!response.ok) {
        const errorText = await response.text();
        log('ERROR', `NP Label API returned ${response.status}: ${errorText.substring(0, 200)}`);
        return res.status(response.status).json({ 
          success: false, 
          error: 'Failed to fetch label from Nova Poshta',
          details: errorText.substring(0, 500)
        });
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        // If NP returned JSON instead of PDF, it's likely an error
        const data = await response.json();
        log('ERROR', `NP Label API returned JSON error: ${JSON.stringify(data)}`);
        return res.status(400).json({ success: false, error: 'NP returned error instead of PDF', details: data });
      }

      const pdfBuffer = await response.arrayBuffer();
      log('SUCCESS', `Label fetched successfully for TTN: ${ttn} (${pdfBuffer.byteLength} bytes)`);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="ttn-${ttn}.pdf"`);
      res.send(Buffer.from(pdfBuffer));

    } catch (error: any) {
      log('ERROR', `Server Error generating label for ${ttn}: ${error.message}`);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
  }

  // SPA fallback
  if (process.env.NODE_ENV === "production") {
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
