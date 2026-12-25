<?php
/**
 * Online Shopping Management System — Pure PHP REST API Controller.
 *
 * Works identically on:
 *   - Oracle 11g XE (default, DB_DRIVER=oracle)
 *   - MySQL InnoDB  (DB_DRIVER=mysql)
 *
 * Serves all 13 /api/* endpoints consumed by public/app.js.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function send_json(int $status, array $payload): never {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    if (strlen($raw) > 1024 * 1024) {
        send_json(400, ['error' => 'Request body too large']);
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        send_json(400, ['error' => 'Invalid JSON payload']);
    }
    return $decoded;
}

/* =========================================================================
 * Lightweight File-Backed Bearer Token Store (safe for concurrent requests)
 * ========================================================================= */

function session_store_path(): string {
    return sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'osms_php_sessions.json';
}

function session_mutate(callable $fn): mixed {
    $path = session_store_path();
    $fh = fopen($path, 'c+');
    if ($fh === false) {
        throw new RuntimeException('Unable to open session store');
    }
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh) ?: '{}';
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        $data = [];
    }
    $result = $fn($data);
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($data));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    return $result;
}

function bearer_token(): string {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($auth === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        $auth = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (str_starts_with($auth, 'Bearer ')) {
        return trim(substr($auth, 7));
    }
    return '';
}

function create_session(array $user): string {
    $token = bin2hex(random_bytes(24));
    session_mutate(static function (array &$data) use ($token, $user): void {
        $data[$token] = $user;
    });
    return $token;
}

function current_user(): ?array {
    $token = bearer_token();
    if ($token === '') {
        return null;
    }
    return session_mutate(static function (array &$data) use ($token): ?array {
        return $data[$token] ?? null;
    });
}

function delete_session(string $token): void {
    if ($token === '') {
        return;
    }
    session_mutate(static function (array &$data) use ($token): void {
        unset($data[$token]);
    });
}

/* =========================================================================
 * Route Dispatch
 * ========================================================================= */

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$pathname = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$driver = osms_db_driver();

try {
    // --- Health ---
    if ($method === 'GET' && $pathname === '/api/health') {
        if ($driver === 'mysql') {
            $rows = mysql_query_rows('SELECT 1 AS ok');
            send_json(200, [
                'status' => 'ok',
                'backend' => 'PHP ' . PHP_VERSION,
                'database' => 'MySQL (InnoDB)',
                'check' => $rows[0] ?? null,
            ]);
        }
        $rows = oracle_query_rows('SELECT 1 AS ok FROM dual');
        send_json(200, [
            'status' => 'ok',
            'backend' => 'PHP ' . PHP_VERSION,
            'database' => 'Oracle 11g XE',
            'check' => $rows[0] ?? null,
        ]);
    }

    // --- Auth: Register ---
    if ($method === 'POST' && $pathname === '/api/auth/register') {
        $b = read_json_body();
        $name = trim((string)($b['name'] ?? ''));
        $email = strtolower(trim((string)($b['email'] ?? '')));
        $phone = trim((string)($b['phone'] ?? ''));
        $address = trim((string)($b['address'] ?? ''));
        $password = (string)($b['password'] ?? '');

        if ($name === '' || $email === '' || $password === '') {
            send_json(400, ['error' => 'Name, email, and password are required.']);
        }

        if ($driver === 'mysql') {
            $existing = mysql_query_rows('SELECT customer_id FROM Customer WHERE LOWER(email) = LOWER(:email)', ['email' => $email]);
            if (!empty($existing)) {
                send_json(409, ['error' => 'An account with this email already exists.']);
            }
            $pdo = mysql_pdo();
            $stmt = $pdo->prepare('INSERT INTO Customer (name, email, phone, address, password) VALUES (:name, :email, :phone, :address, :password)');
            $stmt->execute(['name' => $name, 'email' => $email, 'phone' => $phone, 'address' => $address, 'password' => $password]);
            $id = (int)$pdo->lastInsertId();
        } else {
            $existing = oracle_query_rows('SELECT customer_id FROM Customer WHERE LOWER(email) = LOWER(:email)', ['email' => $email]);
            if (!empty($existing)) {
                send_json(409, ['error' => 'An account with this email already exists.']);
            }
            $out = oracle_exec_plsql(
                "DECLARE
                   v_id NUMBER;
                 BEGIN
                   INSERT INTO Customer (name, email, phone, address, password)
                   VALUES (:name, :email, :phone, :address, :password)
                   RETURNING customer_id INTO v_id;
                   COMMIT;
                   DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
                 END;
                 /",
                ['name' => $name, 'email' => $email, 'phone' => $phone, 'address' => $address, 'password' => $password]
            );
            $id = preg_match('/__ID__(\d+)/', $out, $m) ? (int)$m[1] : null;
        }

        $user = [
            'customer_id' => $id,
            'name' => $name,
            'email' => $email,
            'phone' => $phone,
            'address' => $address,
        ];
        send_json(201, ['token' => create_session($user), 'user' => $user]);
    }

    // --- Auth: Login ---
    if ($method === 'POST' && $pathname === '/api/auth/login') {
        $b = read_json_body();
        $email = trim((string)($b['email'] ?? ''));
        $password = (string)($b['password'] ?? '');
        if ($email === '' || $password === '') {
            send_json(400, ['error' => 'Email and password are required.']);
        }
        $sql = 'SELECT customer_id, name, email, phone, address
                FROM Customer
                WHERE LOWER(email) = LOWER(:email) AND password = :password';
        $rows = $driver === 'mysql'
            ? mysql_query_rows($sql, ['email' => $email, 'password' => $password])
            : oracle_query_rows($sql, ['email' => $email, 'password' => $password]);

        if (empty($rows)) {
            send_json(401, ['error' => 'Invalid email or password.']);
        }
        $user = $rows[0];
        send_json(200, ['token' => create_session($user), 'user' => $user]);
    }

    // --- Auth: Logout ---
    if ($method === 'POST' && $pathname === '/api/auth/logout') {
        delete_session(bearer_token());
        send_json(200, ['ok' => true]);
    }

    // --- Auth: Me ---
    if ($method === 'GET' && $pathname === '/api/auth/me') {
        $user = current_user();
        if ($user === null) {
            send_json(401, ['error' => 'Not authenticated']);
        }
        send_json(200, ['user' => $user]);
    }

    // --- Products ---
    if ($method === 'GET' && $pathname === '/api/products') {
        $category = trim((string)($_GET['category'] ?? ''));
        $q = strtolower(trim((string)($_GET['q'] ?? '')));
        $inStockOnly = strtolower((string)($_GET['inStockOnly'] ?? '')) === 'true';

        $conditions = [];
        $binds = [];
        if ($category !== '' && $category !== 'All') {
            $conditions[] = 'category = :category';
            $binds['category'] = $category;
        }
        if ($q !== '') {
            $conditions[] = '(LOWER(name) LIKE :q OR LOWER(category) LIKE :q)';
            $binds['q'] = "%$q%";
        }
        if ($inStockOnly) {
            $conditions[] = 'stock_quantity > 0';
        }
        $where = !empty($conditions) ? 'WHERE ' . implode(' AND ', $conditions) : '';
        $prodSql = "SELECT product_id, name, category, price, stock_quantity, image_url FROM Product $where ORDER BY product_id ASC";
        $catSql = 'SELECT DISTINCT category FROM Product WHERE category IS NOT NULL ORDER BY category ASC';

        if ($driver === 'mysql') {
            $products = mysql_query_rows($prodSql, $binds);
            $cats = mysql_query_rows($catSql);
        } else {
            $products = oracle_query_rows($prodSql, $binds);
            $cats = oracle_query_rows($catSql);
        }
        send_json(200, [
            'products' => $products,
            'categories' => array_map(static fn(array $r) => $r['category'], $cats),
        ]);
    }

    // --- Place Order ---
    if ($method === 'POST' && $pathname === '/api/orders') {
        $user = current_user();
        if ($user === null) {
            send_json(401, ['error' => 'Please log in to place an order.']);
        }
        $b = read_json_body();
        $items = $b['items'] ?? null;
        $paymentMode = trim((string)($b['payment_mode'] ?? ''));
        if (!is_array($items) || count($items) === 0) {
            send_json(400, ['error' => 'At least one item is required.']);
        }
        if ($paymentMode === '') {
            send_json(400, ['error' => 'Payment mode is required.']);
        }

        if ($driver === 'mysql') {
            $pdo = mysql_pdo();
            if (count($items) === 1) {
                $item = $items[0];
                $stmt = $pdo->prepare('CALL place_order(:cid, :pid, :qty, :mode, @v_oid)');
                $stmt->execute([
                    'cid' => (int)$user['customer_id'],
                    'pid' => (int)$item['product_id'],
                    'qty' => (int)$item['quantity'],
                    'mode' => $paymentMode,
                ]);
                $oidRow = $pdo->query('SELECT @v_oid AS order_id')->fetch();
                send_json(201, [
                    'order_id' => isset($oidRow['order_id']) ? (int)$oidRow['order_id'] : null,
                    'message' => 'Order placed via place_order stored procedure!',
                ]);
            }
            $pdo->beginTransaction();
            try {
                $pdo->prepare("INSERT INTO Orders (customer_id, order_date, total_amount, status) VALUES (:cid, CURDATE(), 0, 'Pending')")
                    ->execute(['cid' => (int)$user['customer_id']]);
                $oid = (int)$pdo->lastInsertId();
                $total = 0.0;
                foreach ($items as $item) {
                    $pid = (int)$item['product_id'];
                    $qty = (int)$item['quantity'];
                    $priceStmt = $pdo->prepare('SELECT price FROM Product WHERE product_id = :pid');
                    $priceStmt->execute(['pid' => $pid]);
                    $price = (float)$priceStmt->fetchColumn();
                    $total += $price * $qty;
                    $pdo->prepare('INSERT INTO Order_Items (order_id, product_id, quantity, price) VALUES (:oid, :pid, :qty, :price)')
                        ->execute(['oid' => $oid, 'pid' => $pid, 'qty' => $qty, 'price' => $price]);
                }
                $pdo->prepare('UPDATE Orders SET total_amount = :total WHERE order_id = :oid')
                    ->execute(['total' => $total, 'oid' => $oid]);
                $payStatus = $paymentMode === 'Cash on Delivery' ? 'Pending' : 'Paid';
                $pdo->prepare('INSERT INTO Payment (order_id, payment_mode, payment_status, payment_date) VALUES (:oid, :mode, :status, CURDATE())')
                    ->execute(['oid' => $oid, 'mode' => $paymentMode, 'status' => $payStatus]);
                $pdo->commit();
                send_json(201, ['order_id' => $oid, 'message' => 'Multi-item order placed atomically!']);
            } catch (Throwable $e) {
                $pdo->rollBack();
                throw $e;
            }
        }

        // Oracle 11g XE path
        if (count($items) === 1) {
            $item = $items[0];
            $out = oracle_exec_plsql(
                "DECLARE
                   v_oid NUMBER;
                 BEGIN
                   place_order(:customer_id, :product_id, :quantity, :payment_mode, v_oid);
                   DBMS_OUTPUT.PUT_LINE('__OID__' || v_oid);
                 END;
                 /",
                [
                    'customer_id' => (int)$user['customer_id'],
                    'product_id' => (int)$item['product_id'],
                    'quantity' => (int)$item['quantity'],
                    'payment_mode' => $paymentMode,
                ]
            );
            $oid = preg_match('/__OID__(\d+)/', $out, $m) ? (int)$m[1] : null;
            send_json(201, ['order_id' => $oid, 'message' => 'Order placed via place_order stored procedure!']);
        }

        $blocks = [];
        foreach ($items as $item) {
            $pidLit = sql_literal((int)$item['product_id']);
            $qtyLit = sql_literal((int)$item['quantity']);
            $blocks[] = "
              SELECT price INTO v_price FROM Product WHERE product_id = $pidLit;
              v_total := v_total + (v_price * $qtyLit);
              INSERT INTO Order_Items (order_id, product_id, quantity, price)
              VALUES (v_oid, $pidLit, $qtyLit, v_price);";
        }
        $itemBlocks = implode("\n", $blocks);

        $out = oracle_exec_plsql(
            "DECLARE
               v_oid        NUMBER;
               v_price      NUMBER(10, 2);
               v_total      NUMBER(10, 2) := 0;
               v_pay_status VARCHAR2(20);
             BEGIN
               INSERT INTO Orders (customer_id, order_date, total_amount, status)
               VALUES (:customer_id, SYSDATE, 0, 'Pending')
               RETURNING order_id INTO v_oid;

               $itemBlocks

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
             /",
            ['customer_id' => (int)$user['customer_id'], 'payment_mode' => $paymentMode]
        );
        $oid = preg_match('/__OID__(\d+)/', $out, $m) ? (int)$m[1] : null;
        send_json(201, ['order_id' => $oid, 'message' => 'Multi-item order placed atomically!']);
    }

    // --- My Orders ---
    if ($method === 'GET' && $pathname === '/api/orders/my') {
        $user = current_user();
        if ($user === null) {
            send_json(401, ['error' => 'Please log in to view your orders.']);
        }
        $sql = 'SELECT o.order_id, o.order_date, o.total_amount, o.status AS order_status,
                       p.name AS product_name, p.category, oi.quantity, oi.price,
                       (oi.quantity * oi.price) AS line_total,
                       pay.payment_mode, pay.payment_status, pay.payment_date
                FROM Orders o
                JOIN Order_Items oi ON o.order_id = oi.order_id
                JOIN Product p ON oi.product_id = p.product_id
                LEFT JOIN Payment pay ON o.order_id = pay.order_id
                WHERE o.customer_id = :customer_id
                ORDER BY o.order_id DESC, oi.order_item_id ASC';
        $orders = $driver === 'mysql'
            ? mysql_query_rows($sql, ['customer_id' => (int)$user['customer_id']])
            : oracle_query_rows($sql, ['customer_id' => (int)$user['customer_id']]);
        send_json(200, ['orders' => $orders]);
    }

    // --- Cancel Order ---
    if ($method === 'POST' && preg_match('#^/api/orders/(\d+)/cancel$#', $pathname, $m)) {
        $user = current_user();
        if ($user === null) {
            send_json(401, ['error' => 'Please log in first.']);
        }
        $orderId = (int)$m[1];
        $checkSql = 'SELECT status FROM Orders WHERE order_id = :order_id AND customer_id = :customer_id';
        $check = $driver === 'mysql'
            ? mysql_query_rows($checkSql, ['order_id' => $orderId, 'customer_id' => (int)$user['customer_id']])
            : oracle_query_rows($checkSql, ['order_id' => $orderId, 'customer_id' => (int)$user['customer_id']]);

        if (empty($check)) {
            send_json(404, ['error' => 'Order not found.']);
        }
        if (($check[0]['status'] ?? '') !== 'Pending') {
            send_json(400, ['error' => 'Only Pending orders can be cancelled.']);
        }

        if ($driver === 'mysql') {
            mysql_pdo()->prepare("UPDATE Orders SET status = 'Cancelled' WHERE order_id = :order_id")
                ->execute(['order_id' => $orderId]);
        } else {
            oracle_exec_plsql(
                "BEGIN
                   UPDATE Orders SET status = 'Cancelled' WHERE order_id = :order_id;
                   COMMIT;
                 END;
                 /",
                ['order_id' => $orderId]
            );
        }
        send_json(200, ['message' => "Order #$orderId cancelled and stock restored."]);
    }

    // --- Admin: Add Product ---
    if ($method === 'POST' && $pathname === '/api/admin/products') {
        $b = read_json_body();
        $name = trim((string)($b['name'] ?? ''));
        $category = trim((string)($b['category'] ?? 'General'));
        $price = (float)($b['price'] ?? 0);
        $stock = isset($b['stock_quantity']) ? (int)$b['stock_quantity'] : -1;
        $imageUrl = trim((string)($b['image_url'] ?? ''));
        $imageUrl = $imageUrl !== '' ? $imageUrl : null;

        if ($name === '' || $price <= 0 || $stock < 0) {
            send_json(400, ['error' => 'Valid name, positive price, and non-negative stock are required.']);
        }

        if ($driver === 'mysql') {
            $pdo = mysql_pdo();
            $pdo->prepare('INSERT INTO Product (name, category, price, stock_quantity, image_url) VALUES (:name, :category, :price, :stock, :img)')
                ->execute(['name' => $name, 'category' => $category, 'price' => $price, 'stock' => $stock, 'img' => $imageUrl]);
            send_json(201, ['product_id' => (int)$pdo->lastInsertId()]);
        }

        $out = oracle_exec_plsql(
            "DECLARE
               v_id NUMBER;
             BEGIN
               INSERT INTO Product (name, category, price, stock_quantity, image_url)
               VALUES (:name, :category, :price, :stock_quantity, :image_url)
               RETURNING product_id INTO v_id;
               COMMIT;
               DBMS_OUTPUT.PUT_LINE('__ID__' || v_id);
             END;
             /",
            ['name' => $name, 'category' => $category, 'price' => $price, 'stock_quantity' => $stock, 'image_url' => $imageUrl]
        );
        $pid = preg_match('/__ID__(\d+)/', $out, $m) ? (int)$m[1] : null;
        send_json(201, ['product_id' => $pid]);
    }

    // --- Admin: Restock Product ---
    if ($method === 'PATCH' && preg_match('#^/api/admin/products/(\d+)/restock$#', $pathname, $m)) {
        $productId = (int)$m[1];
        $b = read_json_body();
        $qty = isset($b['amount']) ? (int)$b['amount'] : 0;
        if ($qty <= 0) {
            send_json(400, ['error' => 'Restock amount must be a positive integer.']);
        }
        if ($driver === 'mysql') {
            mysql_pdo()->prepare('UPDATE Product SET stock_quantity = stock_quantity + :qty WHERE product_id = :id')
                ->execute(['qty' => $qty, 'id' => $productId]);
        } else {
            oracle_exec_plsql(
                "BEGIN
                   UPDATE Product SET stock_quantity = stock_quantity + :qty WHERE product_id = :id;
                   COMMIT;
                 END;
                 /",
                ['qty' => $qty, 'id' => $productId]
            );
        }
        send_json(200, ['ok' => true]);
    }

    // --- Admin: Update Order / Payment Status ---
    if ($method === 'PATCH' && preg_match('#^/api/admin/orders/(\d+)/status$#', $pathname, $m)) {
        $orderId = (int)$m[1];
        $b = read_json_body();
        $orderStatus = trim((string)($b['order_status'] ?? '')) ?: null;
        $paymentStatus = trim((string)($b['payment_status'] ?? '')) ?: null;

        if ($driver === 'mysql') {
            $pdo = mysql_pdo();
            if ($orderStatus !== null) {
                $pdo->prepare('UPDATE Orders SET status = :s WHERE order_id = :id')
                    ->execute(['s' => $orderStatus, 'id' => $orderId]);
            }
            if ($paymentStatus !== null) {
                $pdo->prepare('UPDATE Payment SET payment_status = :s WHERE order_id = :id')
                    ->execute(['s' => $paymentStatus, 'id' => $orderId]);
            }
        } else {
            oracle_exec_plsql(
                "BEGIN
                   IF :order_status IS NOT NULL THEN
                     UPDATE Orders SET status = :order_status WHERE order_id = :id;
                   END IF;
                   IF :payment_status IS NOT NULL THEN
                     UPDATE Payment SET payment_status = :payment_status WHERE order_id = :id;
                   END IF;
                   COMMIT;
                 END;
                 /",
                ['order_status' => $orderStatus, 'payment_status' => $paymentStatus, 'id' => $orderId]
            );
        }
        send_json(200, ['ok' => true]);
    }

    // --- Admin: Dashboard ---
    if ($method === 'GET' && $pathname === '/api/admin/dashboard') {
        $salesSql = "SELECT p.product_id, p.name, p.category,
                            COALESCE(SUM(oi.quantity), 0) AS units_sold,
                            COALESCE(SUM(oi.quantity * oi.price), 0) AS sales_amount
                     FROM Product p
                     JOIN Order_Items oi ON p.product_id = oi.product_id
                     JOIN Orders o ON oi.order_id = o.order_id
                     WHERE o.status <> 'Cancelled'
                     GROUP BY p.product_id, p.name, p.category
                     ORDER BY sales_amount DESC";
        $elecSql = "SELECT c.customer_id, c.name, c.email
                    FROM Customer c
                    WHERE EXISTS (
                        SELECT 1 FROM Orders o
                        JOIN Order_Items oi ON o.order_id = oi.order_id
                        JOIN Product p ON oi.product_id = p.product_id
                        WHERE o.customer_id = c.customer_id
                          AND p.category = 'Electronics'
                          AND o.status <> 'Cancelled'
                    )
                    ORDER BY c.customer_id";

        if ($driver === 'mysql') {
            $kpiSql = "SELECT
                         (SELECT COUNT(*) FROM Customer) AS total_customers,
                         (SELECT COUNT(*) FROM Product) AS total_products,
                         (SELECT COUNT(*) FROM Orders) AS total_orders,
                         (SELECT COALESCE(SUM(total_amount), 0) FROM Orders WHERE status <> 'Cancelled') AS total_revenue,
                         (SELECT COUNT(*) FROM low_stock_products) AS low_stock_count";
            $orderSummary = mysql_query_rows('SELECT * FROM order_summary ORDER BY order_id DESC');
            $lowStock = mysql_query_rows('SELECT * FROM low_stock_products');
            $salesByProduct = mysql_query_rows($salesSql);
            $electronicsBuyers = mysql_query_rows($elecSql);
            $kpiRows = mysql_query_rows($kpiSql);
        } else {
            $kpiSql = "SELECT
                         (SELECT COUNT(*) FROM Customer) AS total_customers,
                         (SELECT COUNT(*) FROM Product) AS total_products,
                         (SELECT COUNT(*) FROM Orders) AS total_orders,
                         (SELECT NVL(SUM(total_amount), 0) FROM Orders WHERE status <> 'Cancelled') AS total_revenue,
                         (SELECT COUNT(*) FROM low_stock_products) AS low_stock_count
                       FROM dual";
            $orderSummary = oracle_query_rows('SELECT * FROM order_summary ORDER BY order_id DESC');
            $lowStock = oracle_query_rows('SELECT * FROM low_stock_products');
            $salesByProduct = oracle_query_rows($salesSql);
            $electronicsBuyers = oracle_query_rows($elecSql);
            $kpiRows = oracle_query_rows($kpiSql);
        }

        send_json(200, [
            'kpis' => $kpiRows[0] ?? [],
            'order_summary' => $orderSummary,
            'low_stock_products' => $lowStock,
            'sales_by_product' => $salesByProduct,
            'electronics_buyers' => $electronicsBuyers,
        ]);
    }

    send_json(404, ['error' => 'API endpoint not found']);
} catch (Throwable $err) {
    send_json(400, ['error' => friendly_db_error($err)]);
}
