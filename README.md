# Online Shopping Management System (DBMS Mini Project)

![Latest Release](https://img.shields.io/github/v/release/SaquibSadiq/Online-Shopping-System?style=for-the-badge&color=d6ff00&labelColor=0e0e0e)
![License](https://img.shields.io/github/license/SaquibSadiq/Online-Shopping-System?style=for-the-badge&color=0e0e0e&labelColor=555)
![Stars](https://img.shields.io/github/stars/SaquibSadiq/Online-Shopping-System?style=for-the-badge&color=ff3b00&labelColor=0e0e0e)
![PHP 8.3](https://img.shields.io/badge/PHP-8.3-777BB4?style=for-the-badge&logo=php&logoColor=white)
![Python 3](https://img.shields.io/badge/Python-3.9+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Oracle 11g XE](https://img.shields.io/badge/Oracle-11g%20XE-F80000?style=for-the-badge&logo=oracle&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-InnoDB-4479A1?style=for-the-badge&logo=mysql&logoColor=white)

Full-stack implementation of the **Online Shopping Management System** (DBMS Mini Project) with **3 versioned backend releases** — currently defaulting to **PHP 8.3 + Oracle 11g XE / MySQL (InnoDB)** with no XAMPP required, plus preserved **Python 3** and **Node.js** releases below.

All three versions share the exact same **4-screen web UI** (`public/`), **13 REST API endpoints**, and **Oracle 11g XE / MySQL (InnoDB) relational database schema**.

---

## Database Diagrams

### ER Diagram (Chen Notation)

![Online Shopping Management System ER Diagram](docs/diagrams/er_diagram.jpg)

### Relational Schema Diagram

![Online Shopping Management System Schema Diagram](docs/diagrams/schema_diagram.jpg)

---

## Releases & Reference Guides

| Release | Backend Tech Stack | Database Support | Guide (`docs/`) | Release Asset |
| --- | --- | --- | --- | --- |
| **[`v3.0.1 (Backend PHP — Oracle & MySQL)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v3.0.1)** *(Latest / `main`)* | **PHP 8.3** (`router.php`, `api.php`, `db.php`) | **Oracle 11g XE** (default) **& MySQL InnoDB** (via PDO) | [`Project V3_PHP.pdf`](docs/Project%20V3_PHP.pdf) | [Download PDF](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v3.0.0/Project.V3_PHP.pdf) |
| **[`v2.0.1 (Backend Python — No Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v2.0.1)** | **Python 3 stdlib** (`server.py`, `db.py`) | **Oracle 11g XE** | [`Project V2_Python.pdf`](docs/Project%20V2_Python.pdf) | [Download PDF](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v2.0.0/Project.V2_Python.pdf) |
| **[`v1.0.1 (Backend Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v1.0.1)** | **Node.js `http`** (`server.js`, `db.js`) | **Oracle 11g XE** | [`Project V1_NodeJS.pdf`](docs/Project%20V1_NodeJS.pdf) | [Download PDF](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v1.0.0/Project.V1_NodeJS.pdf) |

---

## Shared Database Schema (`sql/`)

- **`sql/oracle_schema.sql` & `sql/oracle_seed.sql`** — Oracle 11g XE schema & seed data.
- **`sql/mysql_schema.sql` & `sql/mysql_seed.sql`** — Equivalent MySQL (InnoDB) schema & seed data.
- **5 Normalized Tables:** `Customer`, `Product`, `Orders`, `Order_Items`, `Payment` (1:1 `Orders`–`Payment` enforced via `UNIQUE` FK), matching the ER and relational schema diagrams strictly. Product images are mapped client-side in `public/app.js`.
- **Auto-Increment:** 5 sequences + 5 `BEFORE INSERT` triggers on Oracle 11g XE (`AUTO_INCREMENT` in MySQL).
- **Business Triggers:**
  - `check_stock` — Locks the product row (`FOR UPDATE`) and raises `ORA-20001: Not enough stock available` if ordered quantity exceeds stock.
  - `reduce_stock` — Deducts ordered quantity from `Product.stock_quantity` on insert into `Order_Items`.
  - `restore_stock` — Restores stock automatically whenever an order's status changes to `'Cancelled'`.
- **Views:** `order_summary` (4-table join + payment status) and `low_stock_products` (`stock_quantity <= 5`).
- **Stored Procedures:** `place_order` (atomic checkout with `COMMIT`/`ROLLBACK`) and `get_customer_orders` (order history cursor).
- **Seeded Data:** 3 sample customers, 18 products across 6 categories, and initial sample orders placed via `place_order`.

---

## Version 3.0.0 — PHP 8.3 (Oracle 11g XE & MySQL InnoDB) *(Latest)*

The classic DBMS stack rebuilt in pure **PHP 8.3** — **no Node.js, no Python, and no XAMPP required**. Uses PHP's built-in development server and supports **both Oracle 11g XE (default) and MySQL InnoDB (via PDO)** through a single `.env` switch.

- **Release:** [`v3.0.0 (Backend PHP — Oracle & MySQL)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v3.0.0)
- **Guide:** [`docs/Project V3_PHP.pdf`](docs/Project%20V3_PHP.pdf) · [Release Asset](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v3.0.0/Project.V3_PHP.pdf)

### Key Files
- `router.php` — Front controller for `php -S`, routing `/api/*` to `api.php` and serving `public/` with `realpath()` path-traversal protection.
- `api.php` — All 13 REST endpoints with JSON validation (1 MB cap), `flock()`-locked Bearer token sessions, and unified DB error handling.
- `db.php` — Dual-driver database bridge (`oracle` via `sqlplus.exe` + `DBMS_SQL` JSON output; `mysql` via PHP `PDO` prepared statements & transactions).
- `start.ps1` — One-click PowerShell launcher that auto-detects `php.exe` and starts the server.
- `.env.example` — Configuration template for switching between `oracle` and `mysql`.

### Prerequisites
- **PHP 8.2+** (e.g., `winget install PHP.PHP.8.3`)
- **Oracle Database 11g XE** (`OracleServiceXE` + `OracleXETNSListener`) **or** **MySQL / MariaDB**

### How to Run (Oracle 11g XE — Default)
```powershell
git clone https://github.com/SaquibSadiq/Online-Shopping-System.git
cd Online-Shopping-System

# (Optional) Initialize or reset Oracle XE schema & seed data
powershell -ExecutionPolicy Bypass -File scripts/init-oracle.ps1

# Start the PHP server at http://localhost:3000
.\start.ps1
# OR directly if php is already on PATH:
php -S localhost:3000 router.php
```

### How to Switch to MySQL (InnoDB)
1. Import `sql/mysql_schema.sql` and `sql/mysql_seed.sql` into your MySQL server.
2. Copy `.env.example` to `.env` and update:
   ```env
   DB_DRIVER=mysql
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_DB=online_shopping
   MYSQL_USER=root
   MYSQL_PASSWORD=
   ```
3. Restart `.\start.ps1` — zero code changes needed.

---

## Version 2.0.0 — Pure Python 3 (No Node.js)

A zero-dependency **Python 3 standard library** backend targeting **Oracle 11g XE** — **no Node.js, no `npm`, no third-party `pip` packages, and no XAMPP/PHP**.

- **Release:** [`v2.0.0 (Backend Python — No Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v2.0.0)
- **Guide:** [`docs/Project V2_Python.pdf`](docs/Project%20V2_Python.pdf) · [Release Asset](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v2.0.0/Project.V2_Python.pdf)

### Key Files
- `server.py` — Multi-threaded `ThreadingHTTPServer` serving `public/` and all 13 `/api/*` routes with `threading.Lock()` sessions and `ThreadPoolExecutor` for parallel queries.
- `db.py` — Pure Python Oracle 11g XE bridge using `subprocess.run(sqlplus)` (30s timeout), `:bind` literal escaping, `DBMS_SQL` JSON output, and built-in `.env` loading.
- `requirements.txt` — Notes zero third-party packages required (Python 3.9+ stdlib only).

### Prerequisites
- **Python 3.9+** on `PATH`
- **Oracle Database 11g XE** running with `sqlplus` available

### How to Run
```powershell
git clone https://github.com/SaquibSadiq/Online-Shopping-System.git
cd Online-Shopping-System
git checkout v2.0.1

# (Optional) Initialize or reset Oracle XE schema & seed data
powershell -ExecutionPolicy Bypass -File scripts/init-oracle.ps1

# Start the Python server at http://localhost:3000
python server.py
```

---

## Version 1.0.0 — Node.js

The original **Node.js** implementation connected directly to **Oracle 11g XE** without XAMPP or PHP.

- **Release:** [`v1.0.0 (Backend Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v1.0.0)
- **Guide:** [`docs/Project V1_NodeJS.pdf`](docs/Project%20V1_NodeJS.pdf) · [Release Asset](https://github.com/SaquibSadiq/Online-Shopping-System/releases/download/v1.0.0/Project.V1_NodeJS.pdf)

### Key Files
- `server.js` — Node.js `http` server serving `public/` and all 13 `/api/*` routes with in-memory `Map` sessions.
- `db.js` — Oracle 11g XE bridge using `child_process.spawn(sqlplus)` with `DBMS_SQL` JSON serialization.
- `package.json` — Defines `npm start` and `npm run init-db`.

### Prerequisites
- **Node.js 18+**
- **Oracle Database 11g XE** running with `sqlplus` available

### How to Run
```powershell
git clone https://github.com/SaquibSadiq/Online-Shopping-System.git
cd Online-Shopping-System
git checkout v1.0.1

# (Optional) Initialize or reset Oracle XE schema & seed data
npm run init-db

# Start the Node.js server at http://localhost:3000
npm start
```

---

## REST API Overview (All 3 Versions)

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Verify database connectivity |
| `POST` | `/api/auth/register` | Public | Register new customer and issue Bearer token |
| `POST` | `/api/auth/login` | Public | Authenticate customer and issue Bearer token |
| `POST` | `/api/auth/logout` | Bearer | Invalidate active Bearer token |
| `GET` | `/api/auth/me` | Bearer | Get current logged-in customer profile |
| `GET` | `/api/products` | Public | List products (`category`, `q`, `inStockOnly` filters) |
| `POST` | `/api/orders` | Bearer | Place single-item (`place_order` SP) or multi-item atomic order |
| `GET` | `/api/orders/my` | Bearer | View logged-in customer's order history |
| `POST` | `/api/orders/:id/cancel` | Bearer | Cancel a `Pending` order (fires `restore_stock`) |
| `GET` | `/api/admin/dashboard` | Open | KPIs, `order_summary`, `low_stock_products`, sales & buyers analytics |
| `POST` | `/api/admin/products` | Open | Add a new product |
| `PATCH` | `/api/admin/products/:id/restock` | Open | Increase `Product.stock_quantity` |
| `PATCH` | `/api/admin/orders/:id/status` | Open | Update `Orders.status` and/or `Payment.payment_status` |

---

## Demo Account & Live SQL*Plus Check

- **Demo Customer:** `rahul@example.com` / `rahul123` *(or click **AUTO-FILL DEMO** on `04 LOGIN / JOIN`)*
- **Admin Ops:** Open **`03 ADMIN OPS`** directly in the navbar (no separate login required for demos).

Verify triggers and rollback directly in Oracle XE:

```sql
sqlplus online_shopping/shopping123@XE

SELECT table_name FROM user_tables ORDER BY table_name;
SELECT * FROM order_summary ORDER BY order_id DESC;
SELECT * FROM low_stock_products;

VARIABLE v_oid NUMBER;
EXEC place_order(1, 1, 2, 'UPI', :v_oid);          -- reduces stock by 2
UPDATE Orders SET status = 'Cancelled' WHERE order_id = :v_oid;
COMMIT;                                             -- restores stock by 2
EXEC place_order(1, 1, 999, 'UPI', :v_oid);        -- fails with ORA-20001
```

---

## Troubleshooting

- **Oracle `ORA-12560` / `ORA-01034`:** Start services in an Administrator PowerShell:
  ```powershell
  Start-Service OracleXETNSListener
  Start-Service OracleServiceXE
  ```
- **Port `3000` already in use:** Set `PORT=3001` in `.env` or run `$env:PORT=3001` before starting the server.
- **Reset database to clean seed data:** Run `powershell -ExecutionPolicy Bypass -File scripts/init-oracle.ps1`.

---

## Contributors

1. **[Saquib Sadiq (@SaquibSadiq)](https://github.com/SaquibSadiq)**
2. **[@moiz-on-git](https://github.com/moiz-on-git)**
3. **[@nrzprajapati-ux](https://github.com/nrzprajapati-ux)**

---

## Contributing & License

- Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
- Licensed under the [MIT License](LICENSE).

If this project helped you with your DBMS course, mini project, or viva preparation, consider giving it a ⭐ **star** so other students can find it!
