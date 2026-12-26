const state = {
  token: localStorage.getItem('osms_token') || '',
  user: JSON.parse(localStorage.getItem('osms_user') || 'null'),
  products: [],
  categories: [],
  cart: []
};

// Static client-side image map so the DB Product table strictly matches the ER/Schema diagrams
const PRODUCT_IMAGES = {
  'AirPods Max Studio Silver': 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/thumbnail.webp',
  'True Wireless Earbuds Pro': 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/thumbnail.webp',
  'Echo Studio Smart Speaker': 'https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/thumbnail.webp',
  'MacBook Pro 14 Space Grey': 'https://cdn.dummyjson.com/product-images/laptops/apple-macbook-pro-14-inch-space-grey/thumbnail.webp',
  'Zenbook Pro Dual Screen': 'https://cdn.dummyjson.com/product-images/laptops/asus-zenbook-pro-dual-screen-laptop/thumbnail.webp',
  'iPad Mini Starlight Edition': 'https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021-starlight/thumbnail.webp',
  'Galaxy Tab S8+ AMOLED': 'https://cdn.dummyjson.com/product-images/tablets/samsung-galaxy-tab-s8-plus-grey/thumbnail.webp',
  'Multi-Coil Mag Charger Pad': 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpower-wireless-charger/thumbnail.webp',
  'Air Jordan 1 Retro Red': 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-air-jordan-1-red-and-black/thumbnail.webp',
  'Nike Pro Turf Sneakers': 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-baseball-cleats/thumbnail.webp',
  'Heavyweight Flannel Overshirt': 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/thumbnail.webp',
  'Cyber Tech Graphic Tee': 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/thumbnail.webp',
  'Chronograph Leather Watch': 'https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/thumbnail.webp',
  'Automatic Steel Timepiece': 'https://cdn.dummyjson.com/product-images/mens-watches/longines-master-collection/thumbnail.webp',
  'Matte Noir Shades': 'https://cdn.dummyjson.com/product-images/sunglasses/black-sun-glasses/thumbnail.webp',
  'Retro Aviator Frames': 'https://cdn.dummyjson.com/product-images/sunglasses/classic-sun-glasses/thumbnail.webp',
  'Anodized Thermal Tumbler': 'https://cdn.dummyjson.com/product-images/kitchen-accessories/black-aluminium-cup/thumbnail.webp',
  'Brutalist Ceramic Planter': 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/thumbnail.webp'
};

function getProductImage(product) {
  return product?.image_url || PRODUCT_IMAGES[product?.name] || '';
}

const el = (id) => document.getElementById(id);

function showToast(message, type = 'success') {
  const toast = el('toast');
  toast.textContent = message;
  toast.className = `toast ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 3800);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function switchScreen(name) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.screen === name);
  });
  document.querySelectorAll('.screen').forEach((s) => {
    s.classList.toggle('active', s.id === `screen-${name}`);
  });

  if (name === 'catalog') loadProducts();
  if (name === 'orders') {
    renderCart();
    loadMyOrders();
  }
  if (name === 'admin') loadAdminDashboard();
}

function updateUserUI() {
  if (state.user) {
    el('userLabel').textContent = `${state.user.name.toUpperCase()}`;
    el('logoutBtn').classList.remove('hidden');
    el('authTabBtn').textContent = '04 ACCOUNT';
  } else {
    el('userLabel').textContent = 'GUEST';
    el('logoutBtn').classList.add('hidden');
    el('authTabBtn').textContent = '04 LOGIN / JOIN';
  }
}

function updateCartBadge() {
  const count = state.cart.reduce((sum, i) => sum + i.quantity, 0);
  el('cartCount').textContent = String(count);
}

function openDrawer() {
  renderCart();
  el('cartDrawer').classList.add('open');
  el('cartDrawer').setAttribute('aria-hidden', 'false');
  el('cartDrawerBackdrop').classList.remove('hidden');
}

function closeDrawer() {
  el('cartDrawer').classList.remove('open');
  el('cartDrawer').setAttribute('aria-hidden', 'true');
  el('cartDrawerBackdrop').classList.add('hidden');
}

function renderSpotlight(products) {
  const box = el('spotlightBody');
  if (!products.length) {
    box.innerHTML = '<p>No products in catalog.</p>';
    return;
  }
  const pick = products.find((p) => p.stock_quantity > 0 && p.stock_quantity <= 6) || products[0];
  box.innerHTML = `
    <div class="spotlight-img-wrap">
      <img src="${getProductImage(pick)}" alt="${pick.name}" onerror="this.style.display='none'" />
    </div>
    <div class="spotlight-meta">
      <div>
        <span class="volt-tag">${pick.category || 'GENERAL'}</span>
        <h3>${pick.name}</h3>
        <span class="mono-price" style="color:var(--volt)">&#8377;${Number(pick.price).toLocaleString('en-IN')}</span>
      </div>
      <button class="btn btn-volt btn-sm" onclick="addToCart(${pick.product_id})" ${pick.stock_quantity === 0 ? 'disabled' : ''}>
        + BAG IT
      </button>
    </div>
  `;
}

function renderCategoryPills(categories, activeCat) {
  const allCats = ['All', ...categories];
  el('categoryPills').innerHTML = allCats
    .map(
      (c) => `
      <button type="button" class="cat-pill ${c === activeCat ? 'active' : ''}" onclick="selectCategory('${c.replace(/'/g, "\\'")}')">
        ${c === 'All' ? 'ALL DROPS' : c}
      </button>`
    )
    .join('');
}

window.selectCategory = (cat) => {
  el('categorySelect').value = cat;
  loadProducts();
};

function sortProducts(list) {
  const mode = el('sortSelect').value;
  const copy = [...list];
  if (mode === 'price-asc') copy.sort((a, b) => a.price - b.price);
  if (mode === 'price-desc') copy.sort((a, b) => b.price - a.price);
  if (mode === 'stock-asc') copy.sort((a, b) => a.stock_quantity - b.stock_quantity);
  return copy;
}

async function loadProducts() {
  try {
    const params = new URLSearchParams({
      category: el('categorySelect').value,
      q: el('searchInput').value.trim(),
      inStockOnly: String(el('inStockOnly').checked)
    });
    const data = await api(`/api/products?${params}`);
    state.products = data.products;
    state.categories = data.categories;

    const currentCat = el('categorySelect').value;
    el('categorySelect').innerHTML =
      '<option value="All">All Categories</option>' +
      data.categories.map((c) => `<option value="${c}">${c}</option>`).join('');
    if ([...el('categorySelect').options].some((o) => o.value === currentCat)) {
      el('categorySelect').value = currentCat;
    }

    renderCategoryPills(data.categories, el('categorySelect').value);

    el('statSkus').textContent = String(data.products.length).padStart(2, '0');
    el('statCats').textContent = String(data.categories.length).padStart(2, '0');
    el('statLow').textContent = String(data.products.filter((p) => p.stock_quantity <= 5).length).padStart(2, '0');
    renderSpotlight(data.products);

    const sorted = sortProducts(data.products);
    const grid = el('productGrid');
    if (sorted.length === 0) {
      grid.innerHTML = '<div class="card">NO MATCHING SKUS FOUND IN ORACLE INVENTORY.</div>';
      return;
    }

    grid.innerHTML = sorted
      .map((p, idx) => {
        const sku = `#${String(p.product_id).padStart(2, '0')}`;
        const stockClass = p.stock_quantity === 0 ? 'out' : p.stock_quantity <= 5 ? 'low' : '';
        const stockText =
          p.stock_quantity === 0
            ? 'SOLD OUT'
            : p.stock_quantity <= 5
            ? `LOW STOCK: ${p.stock_quantity}`
            : `IN STOCK: ${p.stock_quantity}`;

        return `
          <article class="product-card" data-idx="${idx}">
            <div class="prod-top">
              <span>${sku} // ${(p.category || 'GENERAL').toUpperCase()}</span>
              <span>QTY:${p.stock_quantity}</span>
            </div>
            <div class="prod-img-box" onclick="openQuickView(${p.product_id})">
              ${
                getProductImage(p)
                  ? `<img src="${getProductImage(p)}" alt="${p.name}" loading="lazy" onerror="this.alt='NO IMAGE';this.style.opacity='0.3'" />`
                  : `<span class="mono-tag">NO IMAGE</span>`
              }
              <span class="stock-sticker ${stockClass}">${stockText}</span>
            </div>
            <div class="prod-body">
              <h3 class="prod-title" onclick="openQuickView(${p.product_id})">${p.name}</h3>
              <div class="prod-foot">
                <div class="price">&#8377;${Number(p.price).toLocaleString('en-IN')}</div>
                <button class="btn btn-sm btn-volt" ${p.stock_quantity === 0 ? 'disabled' : ''} onclick="addToCart(${p.product_id})">
                  + ADD
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.openQuickView = (productId) => {
  const p = state.products.find((x) => x.product_id === productId);
  if (!p) return;
  el('quickModalBody').innerHTML = `
    <div class="modal-grid">
      <div class="modal-img">
        <img src="${getProductImage(p)}" alt="${p.name}" onerror="this.style.display='none'" />
      </div>
      <div class="stack-form">
        <span class="volt-tag" style="align-self:flex-start">SKU #${String(p.product_id).padStart(2, '0')} // ${p.category}</span>
        <h2 style="margin:0;font-family:'Syne',sans-serif">${p.name}</h2>
        <div class="mono-price" style="font-size:1.6rem">&#8377;${Number(p.price).toLocaleString('en-IN')}</div>
        <p class="muted">Live stock in Oracle XE: <strong>${p.stock_quantity} units</strong>. Protected by <code>check_stock</code> trigger.</p>
        <button class="btn btn-volt btn-block" ${p.stock_quantity === 0 ? 'disabled' : ''} onclick="addToCart(${p.product_id}); closeQuickView();">
          ADD TO SHOPPING BAG &rarr;
        </button>
      </div>
    </div>
  `;
  el('quickModalBackdrop').classList.remove('hidden');
};

window.closeQuickView = () => {
  el('quickModalBackdrop').classList.add('hidden');
};

window.addToCart = (productId) => {
  const prod = state.products.find((p) => p.product_id === productId);
  if (!prod) return;
  const existing = state.cart.find((c) => c.product_id === productId);
  if (existing) {
    if (existing.quantity >= prod.stock_quantity) {
      return showToast(`Only ${prod.stock_quantity} units available in stock`, 'error');
    }
    existing.quantity += 1;
  } else {
    state.cart.push({ ...prod, quantity: 1 });
  }
  updateCartBadge();
  renderCart();
  showToast(`ADDED "${prod.name.toUpperCase()}" TO BAG`);
};

window.changeCartQty = (productId, delta) => {
  const idx = state.cart.findIndex((c) => c.product_id === productId);
  if (idx === -1) return;
  const next = state.cart[idx].quantity + delta;
  if (next > state.cart[idx].stock_quantity) {
    return showToast(`Max stock reached (${state.cart[idx].stock_quantity})`, 'error');
  }
  state.cart[idx].quantity = next;
  if (state.cart[idx].quantity <= 0) state.cart.splice(idx, 1);
  updateCartBadge();
  renderCart();
};

function renderCartHtml(items) {
  if (items.length === 0) {
    return '<p class="muted">Your bag is empty. Add items from 01 CATALOG.</p>';
  }
  return items
    .map((item) => {
      const sub = item.price * item.quantity;
      return `
        <div class="cart-item">
          <div>
            <strong>${item.name}</strong>
            <div class="muted" style="margin:2px 0 0">&#8377;${Number(item.price).toLocaleString('en-IN')} &times; ${item.quantity} = <strong>&#8377;${sub.toLocaleString('en-IN')}</strong></div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="btn btn-sm btn-outline" onclick="changeCartQty(${item.product_id}, -1)">-</button>
            <span class="mono-price" style="font-size:0.9rem">${item.quantity}</span>
            <button class="btn btn-sm btn-outline" onclick="changeCartQty(${item.product_id}, 1)">+</button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderCart() {
  const total = state.cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const html = renderCartHtml(state.cart);
  el('cartItems').innerHTML = html;
  el('drawerCartItems').innerHTML = html;
  el('cartTotal').textContent = `₹${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  el('drawerCartTotal').textContent = `₹${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

async function placeOrder(modeSourceId = 'paymentMode') {
  if (!state.user) {
    closeDrawer();
    showToast('Log in first to execute place_order()', 'error');
    return switchScreen('auth');
  }
  if (state.cart.length === 0) {
    return showToast('Your bag is empty.', 'error');
  }
  try {
    const res = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: state.cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity })),
        payment_mode: el(modeSourceId).value
      })
    });
    state.cart = [];
    updateCartBadge();
    renderCart();
    closeDrawer();
    showToast(`ORDER #${res.order_id} COMMITTED IN ORACLE XE!`);
    loadMyOrders();
    loadProducts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderTimeline(status) {
  if (status === 'Cancelled') {
    return `<div class="order-timeline"><span class="step-chip cancelled">CANCELLED (STOCK RESTORED)</span></div>`;
  }
  const steps = ['Pending', 'Shipped', 'Delivered'];
  const activeIdx = steps.indexOf(status);
  return `
    <div class="order-timeline">
      ${steps.map((s, i) => `<span class="step-chip ${i <= activeIdx ? 'done' : ''}">${s.toUpperCase()}</span>`).join('')}
    </div>
  `;
}

async function loadMyOrders() {
  const list = el('myOrdersList');
  if (!state.user) {
    list.innerHTML = '<p class="muted">Log in to view your order history.</p>';
    return;
  }
  try {
    const data = await api('/api/orders/my');
    if (data.orders.length === 0) {
      list.innerHTML = '<p class="muted">No orders placed yet.</p>';
      return;
    }

    const grouped = new Map();
    for (const row of data.orders) {
      if (!grouped.has(row.order_id)) {
        grouped.set(row.order_id, {
          order_id: row.order_id,
          order_date: row.order_date,
          total_amount: row.total_amount,
          order_status: row.order_status,
          payment_mode: row.payment_mode,
          payment_status: row.payment_status,
          items: []
        });
      }
      grouped.get(row.order_id).items.push(row);
    }

    list.innerHTML = [...grouped.values()]
      .map(
        (o) => `
        <div class="order-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong class="mono-price">ORDER #${o.order_id}</strong>
            <span class="badge">${o.order_status.toUpperCase()}</span>
          </div>
          ${renderTimeline(o.order_status)}
          <div class="muted" style="margin:4px 0">
            ${o.payment_mode || '-'} (${o.payment_status || '-'}) &bull; TOTAL: <strong>&#8377;${Number(o.total_amount).toLocaleString('en-IN')}</strong>
          </div>
          <ul style="margin:6px 0 10px;padding-left:18px;font-size:0.86rem">
            ${o.items.map((i) => `<li>${i.product_name} &times; ${i.quantity} (&#8377;${Number(i.line_total).toLocaleString('en-IN')})</li>`).join('')}
          </ul>
          ${
            o.order_status === 'Pending'
              ? `<button class="btn btn-sm btn-danger" onclick="cancelOrder(${o.order_id})">CANCEL ORDER (RESTORE_STOCK)</button>`
              : ''
          }
        </div>
      `
      )
      .join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.cancelOrder = async (orderId) => {
  try {
    const res = await api(`/api/orders/${orderId}/cancel`, { method: 'POST' });
    showToast(res.message);
    loadMyOrders();
    loadProducts();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

async function loadAdminDashboard() {
  try {
    const d = await api('/api/admin/dashboard');
    const k = d.kpis;
    el('kpiGrid').innerHTML = `
      <div class="kpi-card"><div class="label">Total Revenue</div><div class="value">&#8377;${Number(k.total_revenue).toLocaleString('en-IN')}</div></div>
      <div class="kpi-card"><div class="label">Total Orders</div><div class="value">${k.total_orders}</div></div>
      <div class="kpi-card"><div class="label">Total SKUs</div><div class="value">${k.total_products}</div></div>
      <div class="kpi-card"><div class="label">Low Stock Alerts</div><div class="value">${k.low_stock_count}</div></div>
      <div class="kpi-card"><div class="label">Customers</div><div class="value">${k.total_customers}</div></div>
    `;

    el('lowStockList').innerHTML =
      d.low_stock_products.length === 0
        ? '<p class="muted">All products are sufficiently stocked.</p>'
        : `<table>
            <thead><tr><th>Product</th><th>Stock</th><th>Action</th></tr></thead>
            <tbody>
              ${d.low_stock_products
                .map(
                  (p) => `<tr>
                    <td>${p.name} <span class="muted">(${p.category})</span></td>
                    <td><strong>${p.stock_quantity}</strong></td>
                    <td><button class="btn btn-sm btn-volt" onclick="restockProduct(${p.product_id}, 10)">+10 RESTOCK</button></td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`;

    el('adminOrdersTable').innerHTML = `
      <table>
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Product</th><th>Qty</th><th>Line Total</th><th>Order Status</th><th>Payment</th><th>Save</th></tr>
        </thead>
        <tbody>
          ${d.order_summary
            .map(
              (r) => `<tr>
                <td><strong>#${r.order_id}</strong></td>
                <td>${r.customer_name}</td>
                <td>${r.product_name}</td>
                <td>${r.quantity}</td>
                <td>&#8377;${Number(r.line_total).toLocaleString('en-IN')}</td>
                <td>
                  <select id="ost-${r.order_id}">
                    ${['Pending', 'Shipped', 'Delivered', 'Cancelled']
                      .map((s) => `<option ${s === r.order_status ? 'selected' : ''}>${s}</option>`)
                      .join('')}
                  </select>
                </td>
                <td>
                  <select id="pst-${r.order_id}">
                    ${['Pending', 'Paid', 'Failed']
                      .map((s) => `<option ${s === r.payment_status ? 'selected' : ''}>${s}</option>`)
                      .join('')}
                  </select>
                </td>
                <td><button class="btn btn-sm btn-primary" onclick="updateOrderStatus(${r.order_id})">SAVE</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

    el('salesByProductTable').innerHTML = `
      <table>
        <thead><tr><th>Product</th><th>Category</th><th>Units</th><th>Revenue</th></tr></thead>
        <tbody>
          ${d.sales_by_product
            .map(
              (s) => `<tr><td>${s.name}</td><td>${s.category}</td><td>${s.units_sold}</td><td><strong>&#8377;${Number(s.sales_amount).toLocaleString('en-IN')}</strong></td></tr>`
            )
            .join('')}
        </tbody>
      </table>`;

    el('electronicsBuyersTable').innerHTML = `
      <table>
        <thead><tr><th>ID</th><th>Customer</th><th>Email</th></tr></thead>
        <tbody>
          ${d.electronics_buyers.map((c) => `<tr><td>#${c.customer_id}</td><td>${c.name}</td><td>${c.email}</td></tr>`).join('')}
        </tbody>
      </table>`;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.restockProduct = async (id, amount) => {
  try {
    await api(`/api/admin/products/${id}/restock`, { method: 'PATCH', body: JSON.stringify({ amount }) });
    showToast(`Restocked product #${id} (+${amount})`);
    loadAdminDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

window.updateOrderStatus = async (orderId) => {
  try {
    await api(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        order_status: el(`ost-${orderId}`).value,
        payment_status: el(`pst-${orderId}`).value
      })
    });
    showToast(`Updated Order #${orderId}`);
    loadAdminDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// Event Listeners
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
});

el('searchInput').addEventListener('input', loadProducts);
el('categorySelect').addEventListener('change', loadProducts);
el('sortSelect').addEventListener('change', loadProducts);
el('inStockOnly').addEventListener('change', loadProducts);
el('checkoutBtn').addEventListener('click', () => placeOrder('paymentMode'));
el('drawerCheckoutBtn').addEventListener('click', () => placeOrder('drawerPaymentMode'));
el('refreshOrdersBtn').addEventListener('click', loadMyOrders);
el('openCartBtn').addEventListener('click', openDrawer);
el('closeCartBtn').addEventListener('click', closeDrawer);
el('cartDrawerBackdrop').addEventListener('click', closeDrawer);
el('closeModalBtn').addEventListener('click', closeQuickView);
el('quickModalBackdrop').addEventListener('click', (e) => {
  if (e.target === el('quickModalBackdrop')) closeQuickView();
});

el('demoLoginBtn').addEventListener('click', () => {
  el('loginEmail').value = 'rahul@example.com';
  el('loginPassword').value = 'rahul123';
});

el('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: el('loginEmail').value,
        password: el('loginPassword').value
      })
    });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem('osms_token', res.token);
    localStorage.setItem('osms_user', JSON.stringify(res.user));
    updateUserUI();
    showToast(`SIGNED IN AS ${res.user.name.toUpperCase()}`);
    switchScreen('catalog');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: el('regName').value,
        email: el('regEmail').value,
        phone: el('regPhone').value,
        address: el('regAddress').value,
        password: el('regPassword').value
      })
    });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem('osms_token', res.token);
    localStorage.setItem('osms_user', JSON.stringify(res.user));
    updateUserUI();
    showToast(`ACCOUNT CREATED: ${res.user.name.toUpperCase()}`);
    switchScreen('catalog');
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el('logoutBtn').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.token = '';
  state.user = null;
  localStorage.removeItem('osms_token');
  localStorage.removeItem('osms_user');
  updateUserUI();
  showToast('LOGGED OUT');
});

el('addProductForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: el('newProdName').value,
        category: el('newProdCategory').value,
        price: el('newProdPrice').value,
        stock_quantity: el('newProdStock').value
      })
    });
    e.target.reset();
    showToast('PRODUCT ADDED TO ORACLE CATALOG');
    loadAdminDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

updateUserUI();
updateCartBadge();
loadProducts();
