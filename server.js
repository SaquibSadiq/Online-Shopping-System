const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const { queryRows, execPlsql, sqlLiteral } = require('./db');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const sessions = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) reject(new Error('Request body too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return token ? sessions.get(token) || null : null;
}

function friendlyOracleError(err) {
  const msg = String(err?.message || 'Database error');
  if (msg.includes('Not enough stock available')) return 'Not enough stock available';
  if (msg.includes('ORA-00001')) return 'Record already exists (unique constraint violated)';
  if (msg.includes('ORA-02290')) return 'Invalid value (check constraint violated)';
  if (msg.includes('ORA-02291') || msg.includes('ORA-02292')) return 'Referenced record constraint violation';
  const oraLine = msg.split(/\r?\n/).find((l) => l.includes('ORA-'));
  return oraLine ? oraLine.trim() : msg.split(/\r?\n/)[0];
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;

  try {
    if (method === 'GET' && pathname === '/api/health') {
      const rows = await queryRows('SELECT 1 AS ok FROM dual');
      return sendJson(res, 200, { status: 'ok', database: 'Oracle 11g XE', check: rows[0] });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const { name, email, phone = '', address = '', password } = await parseBody(req);
      if (!name || !email || !password) {
        return sendJson(res, 400, { error: 'Name, email, and password are required.' });
      }
      const cleanEmail = email.trim().toLowerCase();
      const existing = await queryRows('SELECT customer_id FROM Customer WHERE LOWER(email) = LOWER(:email)', {
        email: cleanEmail
      });
      if (existing.length > 0) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const out = await execPlsql(
        `DECLARE
           v_id NUMBER;
         BEGIN
           INSERT INTO Customer (name, email, phone, address, password)
           VALUES (:name, :email, :phone, :address, :password)
           RETURNING customer_id INTO v_id;
           COMMIT;
           DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
         END;
         /`,
        {
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          address: address.trim(),
          password
        }
      );
      const idMatch = out.match(/__ID__(\d+)/);
      const user = {
        customer_id: idMatch ? Number(idMatch[1]) : null,
        name: name.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        address: address.trim()
      };
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, user);
      return sendJson(res, 201, { token, user });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const { email, password } = await parseBody(req);
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }
      const rows = await queryRows(
        `SELECT customer_id, name, email, phone, address
         FROM Customer
         WHERE LOWER(email) = LOWER(:email) AND password = :password`,
        { email: email.trim(), password }
      );
      if (rows.length === 0) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const user = rows[0];
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, user);
      return sendJson(res, 200, { token, user });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (token) sessions.delete(token);
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Not authenticated' });
      return sendJson(res, 200, { user });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const category = (url.searchParams.get('category') || '').trim();
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const inStockOnly = url.searchParams.get('inStockOnly') === 'true';

      const conditions = [];
      const binds = {};
      if (category && category !== 'All') {
        conditions.push('category = :category');
        binds.category = category;
      }
      if (q) {
        conditions.push('(LOWER(name) LIKE :q OR LOWER(category) LIKE :q)');
        binds.q = `%${q}%`;
      }
      if (inStockOnly) {
        conditions.push('stock_quantity > 0');
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const [products, cats] = await Promise.all([
        queryRows(`SELECT product_id, name, category, price, stock_quantity, image_url FROM Product ${whereClause} ORDER BY product_id ASC`, binds),
        queryRows(`SELECT DISTINCT category FROM Product WHERE category IS NOT NULL ORDER BY category ASC`)
      ]);
      return sendJson(res, 200, {
        products,
        categories: cats.map((r) => r.category)
      });
    }

    if (method === 'POST' && pathname === '/api/orders') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please log in to place an order.' });

      const { items, payment_mode } = await parseBody(req);
      if (!Array.isArray(items) || items.length === 0) {
        return sendJson(res, 400, { error: 'At least one item is required.' });
      }
      if (!payment_mode) {
        return sendJson(res, 400, { error: 'Payment mode is required.' });
      }

      if (items.length === 1) {
        const item = items[0];
        const out = await execPlsql(
          `DECLARE
             v_oid NUMBER;
           BEGIN
             place_order(:customer_id, :product_id, :quantity, :payment_mode, v_oid);
             DBMS_OUTPUT.PUT_LINE('__OID__' || v_oid);
           END;
           /`,
          {
            customer_id: Number(user.customer_id),
            product_id: Number(item.product_id),
            quantity: Number(item.quantity),
            payment_mode
          }
        );
        const m = out.match(/__OID__(\d+)/);
        return sendJson(res, 201, {
          order_id: m ? Number(m[1]) : null,
          message: 'Order placed via place_order stored procedure!'
        });
      }

      const itemBlocks = items
        .map((item) => {
          const pid = Number(item.product_id);
          const qty = Number(item.quantity);
          return `
            SELECT price INTO v_price FROM Product WHERE product_id = ${sqlLiteral(pid)};
            v_total := v_total + (v_price * ${sqlLiteral(qty)});
            INSERT INTO Order_Items (order_id, product_id, quantity, price)
            VALUES (v_oid, ${sqlLiteral(pid)}, ${sqlLiteral(qty)}, v_price);`;
        })
        .join('\n');

      const out = await execPlsql(
        `DECLARE
           v_oid        NUMBER;
           v_price      NUMBER(10, 2);
           v_total      NUMBER(10, 2) := 0;
           v_pay_status VARCHAR2(20);
         BEGIN
           INSERT INTO Orders (customer_id, order_date, total_amount, status)
           VALUES (:customer_id, SYSDATE, 0, 'Pending')
           RETURNING order_id INTO v_oid;

           ${itemBlocks}

           UPDATE Orders SET total_amount = v_total WHERE order_id = v_oid;

           IF :payment_mode = 'Cash on Delivery' THEN
             v_pay_status := 'Pending';
           ELSE
             v_pay_status := 'Paid';
           END IF;

           INSERT INTO Payment (order_id, payment_mode, payment_status, payment_date)
           VALUES (v_oid, :payment_mode, v_pay_status, SYSDATE);

           COMMIT;
           DBMS_OUTPUT.PUT_LINE('__OID__' || v_oid);
         EXCEPTION
           WHEN OTHERS THEN
             ROLLBACK;
             RAISE;
         END;
         /`,
        {
          customer_id: Number(user.customer_id),
          payment_mode
        }
      );
      const m = out.match(/__OID__(\d+)/);
      return sendJson(res, 201, {
        order_id: m ? Number(m[1]) : null,
        message: 'Multi-item order placed atomically!'
      });
    }

    if (method === 'GET' && pathname === '/api/orders/my') {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please log in to view your orders.' });

      const orders = await queryRows(
        `SELECT o.order_id, o.order_date, o.total_amount, o.status AS order_status,
                p.name AS product_name, p.category, oi.quantity, oi.price,
                (oi.quantity * oi.price) AS line_total,
                pay.payment_mode, pay.payment_status, pay.payment_date
         FROM Orders o
         JOIN Order_Items oi ON o.order_id = oi.order_id
         JOIN Product p ON oi.product_id = p.product_id
         LEFT JOIN Payment pay ON o.order_id = pay.order_id
         WHERE o.customer_id = :customer_id
         ORDER BY o.order_id DESC, oi.order_item_id ASC`,
        { customer_id: Number(user.customer_id) }
      );
      return sendJson(res, 200, { orders });
    }

    const cancelMatch = pathname.match(/^\/api\/orders\/(\d+)\/cancel$/);
    if (method === 'POST' && cancelMatch) {
      const user = getSessionUser(req);
      if (!user) return sendJson(res, 401, { error: 'Please log in first.' });
      const orderId = Number(cancelMatch[1]);

      const check = await queryRows(
        `SELECT status FROM Orders WHERE order_id = :order_id AND customer_id = :customer_id`,
        { order_id: orderId, customer_id: Number(user.customer_id) }
      );
      if (check.length === 0) return sendJson(res, 404, { error: 'Order not found.' });
      if (check[0].status !== 'Pending') {
        return sendJson(res, 400, { error: 'Only Pending orders can be cancelled.' });
      }

      await execPlsql(
        `BEGIN
           UPDATE Orders SET status = 'Cancelled' WHERE order_id = :order_id;
           COMMIT;
         END;
         /`,
        { order_id: orderId }
      );
      return sendJson(res, 200, { message: `Order #${orderId} cancelled and stock restored.` });
    }

    if (method === 'POST' && pathname === '/api/admin/products') {
      const { name, category, price, stock_quantity, image_url } = await parseBody(req);
      if (!name || Number(price) <= 0 || Number(stock_quantity) < 0) {
        return sendJson(res, 400, { error: 'Valid name, positive price, and non-negative stock are required.' });
      }
      const out = await execPlsql(
        `DECLARE
           v_id NUMBER;
         BEGIN
           INSERT INTO Product (name, category, price, stock_quantity, image_url)
           VALUES (:name, :category, :price, :stock_quantity, :image_url)
           RETURNING product_id INTO v_id;
           COMMIT;
           DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
         END;
         /`,
        {
          name: name.trim(),
          category: (category || 'General').trim(),
          price: Number(price),
          stock_quantity: Number(stock_quantity),
          image_url: (image_url || '').trim() || null
        }
      );
      const m = out.match(/__ID__(\d+)/);
      return sendJson(res, 201, { product_id: m ? Number(m[1]) : null });
    }

    const restockMatch = pathname.match(/^\/api\/admin\/products\/(\d+)\/restock$/);
    if (method === 'PATCH' && restockMatch) {
      const productId = Number(restockMatch[1]);
      const { amount } = await parseBody(req);
      const qty = Number(amount);
      if (!Number.isInteger(qty) || qty <= 0) {
        return sendJson(res, 400, { error: 'Restock amount must be a positive integer.' });
      }
      await execPlsql(
        `BEGIN
           UPDATE Product SET stock_quantity = stock_quantity + :qty WHERE product_id = :id;
           COMMIT;
         END;
         /`,
        { qty, id: productId }
      );
      return sendJson(res, 200, { ok: true });
    }

    const statusMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/status$/);
    if (method === 'PATCH' && statusMatch) {
      const orderId = Number(statusMatch[1]);
      const { order_status, payment_status } = await parseBody(req);
      await execPlsql(
        `BEGIN
           IF :order_status IS NOT NULL THEN
             UPDATE Orders SET status = :order_status WHERE order_id = :id;
           END IF;
           IF :payment_status IS NOT NULL THEN
             UPDATE Payment SET payment_status = :payment_status WHERE order_id = :id;
           END IF;
           COMMIT;
         END;
         /`,
        {
          order_status: order_status || null,
          payment_status: payment_status || null,
          id: orderId
        }
      );
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/admin/dashboard') {
      const [order_summary, low_stock_products, sales_by_product, electronics_buyers, kpiRows] = await Promise.all([
        queryRows(`SELECT * FROM order_summary ORDER BY order_id DESC`),
        queryRows(`SELECT * FROM low_stock_products`),
        queryRows(
          `SELECT p.product_id, p.name, p.category,
                  NVL(SUM(oi.quantity), 0) AS units_sold,
                  NVL(SUM(oi.quantity * oi.price), 0) AS sales_amount
           FROM Product p
           JOIN Order_Items oi ON p.product_id = oi.product_id
           JOIN Orders o ON oi.order_id = o.order_id
           WHERE o.status <> 'Cancelled'
           GROUP BY p.product_id, p.name, p.category
           ORDER BY sales_amount DESC`
        ),
        queryRows(
          `SELECT c.customer_id, c.name, c.email
           FROM Customer c
           WHERE EXISTS (
               SELECT 1 FROM Orders o
               JOIN Order_Items oi ON o.order_id = oi.order_id
               JOIN Product p ON oi.product_id = p.product_id
               WHERE o.customer_id = c.customer_id
                 AND p.category = 'Electronics'
                 AND o.status <> 'Cancelled'
           )
           ORDER BY c.customer_id`
        ),
        queryRows(
          `SELECT
             (SELECT COUNT(*) FROM Customer) AS total_customers,
             (SELECT COUNT(*) FROM Product) AS total_products,
             (SELECT COUNT(*) FROM Orders) AS total_orders,
             (SELECT NVL(SUM(total_amount), 0) FROM Orders WHERE status <> 'Cancelled') AS total_revenue,
             (SELECT COUNT(*) FROM low_stock_products) AS low_stock_count
           FROM dual`
        )
      ]);

      return sendJson(res, 200, {
        kpis: kpiRows[0],
        order_summary,
        low_stock_products,
        sales_by_product,
        electronics_buyers
      });
    }

    return sendJson(res, 404, { error: 'API endpoint not found' });
  } catch (err) {
    return sendJson(res, 400, { error: friendlyOracleError(err) });
  }
}

function serveStatic(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname.startsWith('/api/')) {
    return handleApi(req, res, url);
  }
  return serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`Online Shopping Management System running at http://localhost:${PORT}`);
  console.log('Connected to Oracle 11g XE via sqlplus (online_shopping@XE)');
});
