# Online Shopping Management System (DBMS Mini Project)

Full-stack implementation of the **Online Shopping Management System**, running **without XAMPP or PHP** directly on **Oracle 11g XE** with a **Node.js** backend (v1.0.0 — see Releases) and MySQL InnoDB SQL scripts included.

## Project Structure

- `sql/oracle_schema.sql` — 5 normalized tables (`Customer`, `Product`, `Orders`, `Order_Items`, `Payment`), sequences, auto-increment triggers, `check_stock`, `reduce_stock`, `restore_stock` triggers, `order_summary` & `low_stock_products` views, and `place_order` & `get_customer_orders` stored procedures.
- `sql/oracle_seed.sql` — Sample customers, products, and initial orders via `place_order`.
- `sql/mysql_schema.sql` & `sql/mysql_seed.sql` — Complete MySQL (InnoDB) equivalents.
- `scripts/init-oracle.ps1` — Creates/resets the `online_shopping` Oracle schema and seeds data.
- `db.js` & `server.js` — Node.js backend communicating with Oracle 11g XE via SQL*Plus bridge with JSON output, transactions, and stored procedure calls.
- `public/` — 4-screen web UI: **Product Catalog**, **Orders & Payment**, **Admin Panel**, and **Login / Register**.

## Running the Project (Node.js Release)

```powershell
cd "<project-directory>"
npm run init-db   # (Re)initialize Oracle XE schema & seed data
npm start         # Starts server at http://localhost:3000
```

## Releases

- **v1.0.0 (Backend Node JS)** — Original Node.js + Oracle 11g XE backend.
- **v2.0.0 (Backend Python)** — Coming next: pure Python backend (no Node.js required).

Demo customer login: `rahul@example.com` / `rahul123`
