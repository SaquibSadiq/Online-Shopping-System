# Online Shopping Management System (DBMS Mini Project)

Full-stack implementation of the **Online Shopping Management System** (DBMS Mini Project) with **3 versioned backend releases** — currently defaulting to **PHP 8.3 + Oracle 11g XE / MySQL (InnoDB)** with no XAMPP required, plus preserved **Python 3** and **Node.js** releases below.

## Releases & Reference Guides (3 Versions)

All **3 versions** are preserved in the [Releases](https://github.com/SaquibSadiq/Online-Shopping-System/releases) section with sanitized public reference PDFs inside [`docs/`](docs/):

| Release | Backend Tech Stack | Database Support | Reference PDF |
| --- | --- | --- | --- |
| **[`v3.0.0 (Backend PHP — Oracle & MySQL)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v3.0.0)** *(Latest / `main`)* | **PHP 8.3** (`router.php`, `api.php`, `db.php`) | **Oracle 11g XE** (default) **& MySQL InnoDB** (via PDO) | [`Online_Shopping_System_Guide_v3_PHP.pdf`](docs/Online_Shopping_System_Guide_v3_PHP.pdf) |
| **[`v2.0.0 (Backend Python — No Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v2.0.0)** | **Python 3 stdlib** (`server.py`, `db.py`) | **Oracle 11g XE** | [`Online_Shopping_System_Guide_v2_Python.pdf`](docs/Online_Shopping_System_Guide_v2_Python.pdf) |
| **[`v1.0.0 (Backend Node JS)`](https://github.com/SaquibSadiq/Online-Shopping-System/releases/tag/v1.0.0)** | **Node.js `http`** (`server.js`, `db.js`) | **Oracle 11g XE** | [`Online_Shopping_System_Guide_v1_NodeJS.pdf`](docs/Online_Shopping_System_Guide_v1_NodeJS.pdf) |

## Project Structure

- `router.php` — Front controller for PHP's built-in server (`php -S localhost:3000 router.php`), routing `/api/*` to `api.php` and serving `public/` safely.
- `api.php` — All 13 REST API endpoints written in pure PHP with Bearer token sessions, input validation, and unified error mapping.
- `db.php` — Dual-driver database bridge:
  - **`oracle` (default):** Connects to Oracle 11g XE via `sqlplus.exe` (`proc_open`) with `:bind` literal escaping and `DBMS_SQL` JSON output (zero OCI8 DLL setup).
  - **`mysql`:** Connects to MySQL / MariaDB (InnoDB) via standard PHP `PDO` prepared statements and transactions.
- `start.ps1` — One-click PowerShell launcher (`.\start.ps1`) that finds `php.exe` automatically and starts the server.
- `public/` — 4-screen web UI: **Product Catalog**, **Orders & Payment**, **Admin Panel**, and **Login / Register**.
- `sql/oracle_schema.sql` & `sql/oracle_seed.sql` — 5 normalized tables, 5 sequences, 8 triggers (`check_stock`, `reduce_stock`, `restore_stock` + auto-ID triggers), 2 views, and 2 stored procedures.
- `sql/mysql_schema.sql` & `sql/mysql_seed.sql` — Complete MySQL (InnoDB) equivalents.
- `scripts/init-oracle.ps1` — Initializes/resets the `online_shopping` Oracle XE schema and seeds sample data.
- `.env.example` — Template to switch between `DB_DRIVER=oracle` and `DB_DRIVER=mysql` or change ports/credentials.

## Running the Project (PHP + Oracle 11g XE)

```powershell
cd "<project-directory>"

# (Optional) Initialize or reset the Oracle XE schema & seed data
powershell -ExecutionPolicy Bypass -File scripts/init-oracle.ps1

# Start the PHP server at http://localhost:3000
.\start.ps1
# OR directly if php is already on PATH:
php -S localhost:3000 router.php
```

## Switching to MySQL (InnoDB)

1. Import `sql/mysql_schema.sql` and `sql/mysql_seed.sql` into your MySQL server.
2. Copy `.env.example` to `.env` and set:
   ```env
   DB_DRIVER=mysql
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_DB=online_shopping
   MYSQL_USER=root
   MYSQL_PASSWORD=
   ```
3. Restart `.\start.ps1`.

## Demo Customer Account

- **Email:** `rahul@example.com`
- **Password:** `rahul123`

## Switching Between Releases

```powershell
git checkout v3.0.0   # PHP (Oracle + MySQL)
git checkout v2.0.0   # Python (Oracle)
git checkout v1.0.0   # Node.js (Oracle)
```
