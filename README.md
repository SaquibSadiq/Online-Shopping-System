# Online Shopping Management System (DBMS Mini Project)

Full-stack implementation of the **Online Shopping Management System** running **without Node.js, XAMPP, or PHP** — built directly on **Oracle Database 11g XE** + a **pure Python 3 backend** (zero third-party `pip` dependencies!). Equivalent MySQL (InnoDB) SQL scripts are also included.

## Releases

| Release | Backend Stack | Notes |
| --- | --- | --- |
| **`v1.0.0 (Backend Node JS)`** | Node.js `http` + `sqlplus.exe` bridge | Original implementation preserved in tag `v1.0.0` |
| **`v2.0.0 (Backend Python — No Node JS)`** | Python 3 stdlib `ThreadingHTTPServer` + `sqlplus.exe` bridge | Current `main` branch — zero Node.js, zero `npm`, zero `pip install` |

## Project Structure

- `server.py` — Multi-threaded HTTP server (`ThreadingHTTPServer`) serving the REST API and static frontend on port `3000`.
- `db.py` — Pure Python Oracle 11g XE bridge using `sqlplus.exe` (`subprocess.run`) with named `:bind` escaping, `DBMS_SQL` JSON serialization, and automatic `.env` support.
- `public/` — 4-screen web UI: **Product Catalog**, **Orders & Payment**, **Admin Panel**, and **Login / Register**.
- `sql/oracle_schema.sql` — 5 normalized tables (`Customer`, `Product`, `Orders`, `Order_Items`, `Payment`), sequences, auto-increment triggers, `check_stock`, `reduce_stock`, `restore_stock` triggers, `order_summary` & `low_stock_products` views, and `place_order` & `get_customer_orders` stored procedures.
- `sql/oracle_seed.sql` — Sample customers, products, and initial orders via `place_order`.
- `sql/mysql_schema.sql` & `sql/mysql_seed.sql` — Complete MySQL (InnoDB) equivalents.
- `scripts/init-oracle.ps1` — Creates/resets the `online_shopping` Oracle schema and seeds sample data.
- `.env.example` — Template for customizing `ORACLE_CONN`, `SQLPLUS_BIN`, `PORT`, and `HOST`.
- `requirements.txt` — Documents zero third-party dependencies (Python 3.9+ stdlib only).

## Prerequisites

1. **Python 3.9+** installed and on `PATH`
2. **Oracle Database 11g XE** running (`OracleServiceXE` and `OracleXETNSListener`) with `sqlplus` available

## Running the Project (No Node.js)

```powershell
cd "<project-directory>"

# (Optional) Initialize or reset the Oracle XE schema & seed data
powershell -ExecutionPolicy Bypass -File scripts/init-oracle.ps1

# Start the Python backend (http://localhost:3000)
python server.py
```

## Optional Configuration

Copy `.env.example` to `.env` if you want to override defaults:

```env
ORACLE_CONN=online_shopping/shopping123@XE
SQLPLUS_BIN=C:\oraclexe\app\oracle\product\11.2.0\server\bin\sqlplus.exe
PORT=3000
HOST=0.0.0.0
```

## Demo Customer Account

- **Email:** `rahul@example.com`
- **Password:** `rahul123`

## Switching Back to the Original Node.js Release

```powershell
git checkout v1.0.0
```

## API Overview

- `GET /api/health` — Verify Oracle XE connectivity
- `POST /api/auth/register` • `POST /api/auth/login` • `POST /api/auth/logout` • `GET /api/auth/me`
- `GET /api/products` — Query params: `category`, `q`, `inStockOnly`
- `POST /api/orders` — Single-item via `place_order` stored procedure; multi-item via atomic PL/SQL transaction
- `GET /api/orders/my` • `POST /api/orders/:id/cancel`
- `GET /api/admin/dashboard` • `POST /api/admin/products` • `PATCH /api/admin/products/:id/restock` • `PATCH /api/admin/orders/:id/status`
