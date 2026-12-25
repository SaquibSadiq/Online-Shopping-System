"""Online Shopping Management System — Pure Python Backend (No Node.js).

Uses Python's built-in ThreadingHTTPServer and the SQL*Plus bridge in db.py
to serve the exact same REST API and 4-screen web UI directly against
Oracle Database 11g XE with zero third-party pip dependencies.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import threading
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from db import exec_plsql, query_rows, sql_literal

PORT = int(os.environ.get("PORT", "3000"))
HOST = os.environ.get("HOST", "0.0.0.0")
PUBLIC_DIR = (Path(__file__).resolve().parent / "public").resolve()
MAX_BODY_BYTES = 1024 * 1024  # 1 MB

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
}

_sessions_lock = threading.Lock()
_sessions: dict[str, dict[str, Any]] = {}

_CANCEL_RE = re.compile(r"^/api/orders/(\d+)/cancel$")
_RESTOCK_RE = re.compile(r"^/api/admin/products/(\d+)/restock$")
_STATUS_RE = re.compile(r"^/api/admin/orders/(\d+)/status$")


def friendly_oracle_error(err: Exception) -> str:
    msg = str(err) or "Database error"
    if "Not enough stock available" in msg:
        return "Not enough stock available"
    if "ORA-00001" in msg:
        return "Record already exists (unique constraint violated)"
    if "ORA-02290" in msg:
        return "Invalid value (check constraint violated)"
    if "ORA-02291" in msg or "ORA-02292" in msg:
        return "Referenced record constraint violation"
    for line in msg.splitlines():
        if "ORA-" in line:
            return line.strip()
    return msg.splitlines()[0].strip() if msg.splitlines() else "Database error"


def _create_session(user: dict[str, Any]) -> str:
    token = secrets.token_hex(24)
    with _sessions_lock:
        _sessions[token] = user
    return token


def _delete_session(token: str) -> None:
    if not token:
        return
    with _sessions_lock:
        _sessions.pop(token, None)


def _get_session(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    with _sessions_lock:
        return _sessions.get(token)


class ShoppingHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        print(f"[{self.log_date_time_string()}] {format % args}")

    def _bearer_token(self) -> str:
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return auth[7:].strip()
        return ""

    def _current_user(self) -> dict[str, Any] | None:
        return _get_session(self._bearer_token())

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _parse_json_body(self) -> dict[str, Any]:
        length_raw = self.headers.get("Content-Length", "0")
        try:
            length = int(length_raw)
        except ValueError:
            raise ValueError("Invalid Content-Length header")
        if length < 0 or length > MAX_BODY_BYTES:
            raise ValueError("Request body too large")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError("Invalid JSON payload")
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object")
        return data

    def _serve_static(self, pathname: str) -> None:
        rel = "index.html" if pathname == "/" else pathname.lstrip("/")
        full_path = (PUBLIC_DIR / rel).resolve()
        try:
            full_path.relative_to(PUBLIC_DIR)
        except ValueError:
            self.send_error(403, "Forbidden")
            return
        if not full_path.is_file():
            self.send_error(404, "Not found")
            return
        data = full_path.read_bytes()
        mime = MIME_TYPES.get(full_path.suffix.lower(), "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        pathname = parsed.path
        if pathname.startswith("/api/"):
            self._handle_api(method, pathname, parse_qs(parsed.query))
        elif method == "GET":
            self._serve_static(pathname)
        else:
            self.send_error(405, "Method Not Allowed")

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch("GET")

    def do_POST(self) -> None:  # noqa: N802
        self._dispatch("POST")

    def do_PATCH(self) -> None:  # noqa: N802
        self._dispatch("PATCH")

    def _handle_api(self, method: str, pathname: str, query: dict[str, list[str]]) -> None:
        try:
            # --- Health ---
            if method == "GET" and pathname == "/api/health":
                rows = query_rows("SELECT 1 AS ok FROM dual")
                return self._send_json(
                    200,
                    {
                        "status": "ok",
                        "backend": "Python (stdlib ThreadingHTTPServer)",
                        "database": "Oracle 11g XE",
                        "check": rows[0] if rows else None,
                    },
                )

            # --- Auth ---
            if method == "POST" and pathname == "/api/auth/register":
                body = self._parse_json_body()
                name = str(body.get("name") or "").strip()
                email = str(body.get("email") or "").strip().lower()
                phone = str(body.get("phone") or "").strip()
                address = str(body.get("address") or "").strip()
                password = str(body.get("password") or "")
                if not name or not email or not password:
                    return self._send_json(400, {"error": "Name, email, and password are required."})

                existing = query_rows(
                    "SELECT customer_id FROM Customer WHERE LOWER(email) = LOWER(:email)",
                    {"email": email},
                )
                if existing:
                    return self._send_json(409, {"error": "An account with this email already exists."})

                out = exec_plsql(
                    """DECLARE
                         v_id NUMBER;
                       BEGIN
                         INSERT INTO Customer (name, email, phone, address, password)
                         VALUES (:name, :email, :phone, :address, :password)
                         RETURNING customer_id INTO v_id;
                         COMMIT;
                         DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
                       END;
                       /""",
                    {
                        "name": name,
                        "email": email,
                        "phone": phone,
                        "address": address,
                        "password": password,
                    },
                )
                id_match = re.search(r"__ID__(\d+)", out)
                user = {
                    "customer_id": int(id_match.group(1)) if id_match else None,
                    "name": name,
                    "email": email,
                    "phone": phone,
                    "address": address,
                }
                token = _create_session(user)
                return self._send_json(201, {"token": token, "user": user})

            if method == "POST" and pathname == "/api/auth/login":
                body = self._parse_json_body()
                email = str(body.get("email") or "").strip()
                password = str(body.get("password") or "")
                if not email or not password:
                    return self._send_json(400, {"error": "Email and password are required."})

                rows = query_rows(
                    """SELECT customer_id, name, email, phone, address
                       FROM Customer
                       WHERE LOWER(email) = LOWER(:email) AND password = :password""",
                    {"email": email, "password": password},
                )
                if not rows:
                    return self._send_json(401, {"error": "Invalid email or password."})

                user = rows[0]
                token = _create_session(user)
                return self._send_json(200, {"token": token, "user": user})

            if method == "POST" and pathname == "/api/auth/logout":
                _delete_session(self._bearer_token())
                return self._send_json(200, {"ok": True})

            if method == "GET" and pathname == "/api/auth/me":
                user = self._current_user()
                if not user:
                    return self._send_json(401, {"error": "Not authenticated"})
                return self._send_json(200, {"user": user})

            # --- Products ---
            if method == "GET" and pathname == "/api/products":
                category = (query.get("category", [""])[0] or "").strip()
                q = (query.get("q", [""])[0] or "").strip().lower()
                in_stock_only = (query.get("inStockOnly", [""])[0] or "").lower() == "true"

                conditions: list[str] = []
                binds: dict[str, Any] = {}
                if category and category != "All":
                    conditions.append("category = :category")
                    binds["category"] = category
                if q:
                    conditions.append("(LOWER(name) LIKE :q OR LOWER(category) LIKE :q)")
                    binds["q"] = f"%{q}%"
                if in_stock_only:
                    conditions.append("stock_quantity > 0")

                where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
                with ThreadPoolExecutor(max_workers=2) as pool:
                    prod_fut = pool.submit(
                        query_rows,
                        f"SELECT product_id, name, category, price, stock_quantity, image_url FROM Product {where_clause} ORDER BY product_id ASC",
                        binds,
                    )
                    cat_fut = pool.submit(
                        query_rows,
                        "SELECT DISTINCT category FROM Product WHERE category IS NOT NULL ORDER BY category ASC",
                    )
                    products = prod_fut.result()
                    cats = cat_fut.result()

                return self._send_json(
                    200,
                    {"products": products, "categories": [r["category"] for r in cats]},
                )

            # --- Orders ---
            if method == "POST" and pathname == "/api/orders":
                user = self._current_user()
                if not user:
                    return self._send_json(401, {"error": "Please log in to place an order."})

                body = self._parse_json_body()
                items = body.get("items")
                payment_mode = str(body.get("payment_mode") or "").strip()
                if not isinstance(items, list) or len(items) == 0:
                    return self._send_json(400, {"error": "At least one item is required."})
                if not payment_mode:
                    return self._send_json(400, {"error": "Payment mode is required."})

                if len(items) == 1:
                    item = items[0]
                    out = exec_plsql(
                        """DECLARE
                             v_oid NUMBER;
                           BEGIN
                             place_order(:customer_id, :product_id, :quantity, :payment_mode, v_oid);
                             DBMS_OUTPUT.PUT_LINE('__OID__' || v_oid);
                           END;
                           /""",
                        {
                            "customer_id": int(user["customer_id"]),
                            "product_id": int(item["product_id"]),
                            "quantity": int(item["quantity"]),
                            "payment_mode": payment_mode,
                        },
                    )
                    m = re.search(r"__OID__(\d+)", out)
                    return self._send_json(
                        201,
                        {
                            "order_id": int(m.group(1)) if m else None,
                            "message": "Order placed via place_order stored procedure!",
                        },
                    )

                item_blocks = "\n".join(
                    f"""
            SELECT price INTO v_price FROM Product WHERE product_id = {sql_literal(int(item['product_id']))};
            v_total := v_total + (v_price * {sql_literal(int(item['quantity']))});
            INSERT INTO Order_Items (order_id, product_id, quantity, price)
            VALUES (v_oid, {sql_literal(int(item['product_id']))}, {sql_literal(int(item['quantity']))}, v_price);"""
                    for item in items
                )

                out = exec_plsql(
                    f"""DECLARE
                          v_oid        NUMBER;
                          v_price      NUMBER(10, 2);
                          v_total      NUMBER(10, 2) := 0;
                          v_pay_status VARCHAR2(20);
                        BEGIN
                          INSERT INTO Orders (customer_id, order_date, total_amount, status)
                          VALUES (:customer_id, SYSDATE, 0, 'Pending')
                          RETURNING order_id INTO v_oid;

                          {item_blocks}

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
                        /""",
                    {
                        "customer_id": int(user["customer_id"]),
                        "payment_mode": payment_mode,
                    },
                )
                m = re.search(r"__OID__(\d+)", out)
                return self._send_json(
                    201,
                    {
                        "order_id": int(m.group(1)) if m else None,
                        "message": "Multi-item order placed atomically!",
                    },
                )

            if method == "GET" and pathname == "/api/orders/my":
                user = self._current_user()
                if not user:
                    return self._send_json(401, {"error": "Please log in to view your orders."})

                orders = query_rows(
                    """SELECT o.order_id, o.order_date, o.total_amount, o.status AS order_status,
                              p.name AS product_name, p.category, oi.quantity, oi.price,
                              (oi.quantity * oi.price) AS line_total,
                              pay.payment_mode, pay.payment_status, pay.payment_date
                       FROM Orders o
                       JOIN Order_Items oi ON o.order_id = oi.order_id
                       JOIN Product p ON oi.product_id = p.product_id
                       LEFT JOIN Payment pay ON o.order_id = pay.order_id
                       WHERE o.customer_id = :customer_id
                       ORDER BY o.order_id DESC, oi.order_item_id ASC""",
                    {"customer_id": int(user["customer_id"])},
                )
                return self._send_json(200, {"orders": orders})

            cancel_match = _CANCEL_RE.match(pathname)
            if method == "POST" and cancel_match:
                user = self._current_user()
                if not user:
                    return self._send_json(401, {"error": "Please log in first."})
                order_id = int(cancel_match.group(1))

                check = query_rows(
                    "SELECT status FROM Orders WHERE order_id = :order_id AND customer_id = :customer_id",
                    {"order_id": order_id, "customer_id": int(user["customer_id"])},
                )
                if not check:
                    return self._send_json(404, {"error": "Order not found."})
                if check[0].get("status") != "Pending":
                    return self._send_json(400, {"error": "Only Pending orders can be cancelled."})

                exec_plsql(
                    """BEGIN
                         UPDATE Orders SET status = 'Cancelled' WHERE order_id = :order_id;
                         COMMIT;
                       END;
                       /""",
                    {"order_id": order_id},
                )
                return self._send_json(
                    200,
                    {"message": f"Order #{order_id} cancelled and stock restored."},
                )

            # --- Admin ---
            if method == "POST" and pathname == "/api/admin/products":
                body = self._parse_json_body()
                name = str(body.get("name") or "").strip()
                category = str(body.get("category") or "General").strip()
                price = float(body.get("price") or 0)
                stock_quantity = int(body.get("stock_quantity") if body.get("stock_quantity") is not None else -1)
                image_url = str(body.get("image_url") or "").strip() or None

                if not name or price <= 0 or stock_quantity < 0:
                    return self._send_json(
                        400,
                        {"error": "Valid name, positive price, and non-negative stock are required."},
                    )

                out = exec_plsql(
                    """DECLARE
                         v_id NUMBER;
                       BEGIN
                         INSERT INTO Product (name, category, price, stock_quantity, image_url)
                         VALUES (:name, :category, :price, :stock_quantity, :image_url)
                         RETURNING product_id INTO v_id;
                         COMMIT;
                         DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
                       END;
                       /""",
                    {
                        "name": name,
                        "category": category,
                        "price": price,
                        "stock_quantity": stock_quantity,
                        "image_url": image_url,
                    },
                )
                m = re.search(r"__ID__(\d+)", out)
                return self._send_json(201, {"product_id": int(m.group(1)) if m else None})

            restock_match = _RESTOCK_RE.match(pathname)
            if method == "PATCH" and restock_match:
                product_id = int(restock_match.group(1))
                body = self._parse_json_body()
                try:
                    qty = int(body.get("amount"))
                except (TypeError, ValueError):
                    qty = 0
                if qty <= 0:
                    return self._send_json(400, {"error": "Restock amount must be a positive integer."})

                exec_plsql(
                    """BEGIN
                         UPDATE Product SET stock_quantity = stock_quantity + :qty WHERE product_id = :id;
                         COMMIT;
                       END;
                       /""",
                    {"qty": qty, "id": product_id},
                )
                return self._send_json(200, {"ok": True})

            status_match = _STATUS_RE.match(pathname)
            if method == "PATCH" and status_match:
                order_id = int(status_match.group(1))
                body = self._parse_json_body()
                order_status = body.get("order_status") or None
                payment_status = body.get("payment_status") or None

                exec_plsql(
                    """BEGIN
                         IF :order_status IS NOT NULL THEN
                           UPDATE Orders SET status = :order_status WHERE order_id = :id;
                         END IF;
                         IF :payment_status IS NOT NULL THEN
                           UPDATE Payment SET payment_status = :payment_status WHERE order_id = :id;
                         END IF;
                         COMMIT;
                       END;
                       /""",
                    {
                        "order_status": order_status,
                        "payment_status": payment_status,
                        "id": order_id,
                    },
                )
                return self._send_json(200, {"ok": True})

            if method == "GET" and pathname == "/api/admin/dashboard":
                with ThreadPoolExecutor(max_workers=5) as pool:
                    f_summary = pool.submit(query_rows, "SELECT * FROM order_summary ORDER BY order_id DESC")
                    f_low = pool.submit(query_rows, "SELECT * FROM low_stock_products")
                    f_sales = pool.submit(
                        query_rows,
                        """SELECT p.product_id, p.name, p.category,
                                  NVL(SUM(oi.quantity), 0) AS units_sold,
                                  NVL(SUM(oi.quantity * oi.price), 0) AS sales_amount
                           FROM Product p
                           JOIN Order_Items oi ON p.product_id = oi.product_id
                           JOIN Orders o ON oi.order_id = o.order_id
                           WHERE o.status <> 'Cancelled'
                           GROUP BY p.product_id, p.name, p.category
                           ORDER BY sales_amount DESC""",
                    )
                    f_elec = pool.submit(
                        query_rows,
                        """SELECT c.customer_id, c.name, c.email
                           FROM Customer c
                           WHERE EXISTS (
                               SELECT 1 FROM Orders o
                               JOIN Order_Items oi ON o.order_id = oi.order_id
                               JOIN Product p ON oi.product_id = p.product_id
                               WHERE o.customer_id = c.customer_id
                                 AND p.category = 'Electronics'
                                 AND o.status <> 'Cancelled'
                           )
                           ORDER BY c.customer_id""",
                    )
                    f_kpi = pool.submit(
                        query_rows,
                        """SELECT
                             (SELECT COUNT(*) FROM Customer) AS total_customers,
                             (SELECT COUNT(*) FROM Product) AS total_products,
                             (SELECT COUNT(*) FROM Orders) AS total_orders,
                             (SELECT NVL(SUM(total_amount), 0) FROM Orders WHERE status <> 'Cancelled') AS total_revenue,
                             (SELECT COUNT(*) FROM low_stock_products) AS low_stock_count
                           FROM dual""",
                    )

                    kpi_rows = f_kpi.result()
                    payload = {
                        "kpis": kpi_rows[0] if kpi_rows else {},
                        "order_summary": f_summary.result(),
                        "low_stock_products": f_low.result(),
                        "sales_by_product": f_sales.result(),
                        "electronics_buyers": f_elec.result(),
                    }
                return self._send_json(200, payload)

            return self._send_json(404, {"error": "API endpoint not found"})
        except ValueError as exc:
            return self._send_json(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            return self._send_json(400, {"error": friendly_oracle_error(exc)})


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), ShoppingHandler)
    print(f"Online Shopping Management System (Python Backend) running at http://localhost:{PORT}")
    print("Zero Node.js • Zero XAMPP • Zero PHP • Pure Python stdlib -> Oracle 11g XE (sqlplus)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
