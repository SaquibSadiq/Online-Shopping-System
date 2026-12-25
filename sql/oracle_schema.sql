-- ============================================================================
-- Online Shopping Management System - Oracle 11g XE Schema
-- ============================================================================

-- Clean up existing objects if re-running
BEGIN EXECUTE IMMEDIATE 'DROP VIEW order_summary'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP VIEW low_stock_products'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP PROCEDURE place_order'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP PROCEDURE get_customer_orders'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE Payment CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE Order_Items CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE Orders CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE Product CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE Customer CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP SEQUENCE seq_customer'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP SEQUENCE seq_product'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP SEQUENCE seq_orders'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP SEQUENCE seq_order_items'; EXCEPTION WHEN OTHERS THEN NULL; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP SEQUENCE seq_payment'; EXCEPTION WHEN OTHERS THEN NULL; END;
/

-- Sequences for auto-increment primary keys
CREATE SEQUENCE seq_customer START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE seq_product START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE seq_orders START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE seq_order_items START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE seq_payment START WITH 1 INCREMENT BY 1 NOCACHE;

-- 1. Customer Table
CREATE TABLE Customer (
    customer_id NUMBER PRIMARY KEY,
    name        VARCHAR2(50) NOT NULL,
    email       VARCHAR2(60) NOT NULL UNIQUE,
    phone       VARCHAR2(15),
    address     VARCHAR2(100),
    password    VARCHAR2(100) NOT NULL
);

CREATE OR REPLACE TRIGGER trg_customer_bi
BEFORE INSERT ON Customer
FOR EACH ROW
WHEN (NEW.customer_id IS NULL)
BEGIN
    SELECT seq_customer.NEXTVAL INTO :NEW.customer_id FROM dual;
END;
/

-- 2. Product Table
CREATE TABLE Product (
    product_id     NUMBER PRIMARY KEY,
    name           VARCHAR2(60) NOT NULL,
    category       VARCHAR2(30),
    price          NUMBER(10, 2) NOT NULL CHECK (price > 0),
    stock_quantity NUMBER NOT NULL CHECK (stock_quantity >= 0),
    image_url      VARCHAR2(500)
);

CREATE OR REPLACE TRIGGER trg_product_bi
BEFORE INSERT ON Product
FOR EACH ROW
WHEN (NEW.product_id IS NULL)
BEGIN
    SELECT seq_product.NEXTVAL INTO :NEW.product_id FROM dual;
END;
/

-- 3. Orders Table
CREATE TABLE Orders (
    order_id     NUMBER PRIMARY KEY,
    customer_id  NUMBER NOT NULL,
    order_date   DATE NOT NULL,
    total_amount NUMBER(10, 2) NOT NULL,
    status       VARCHAR2(20) DEFAULT 'Pending' NOT NULL
                 CHECK (status IN ('Pending', 'Shipped', 'Delivered', 'Cancelled')),
    CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
);

CREATE OR REPLACE TRIGGER trg_orders_bi
BEFORE INSERT ON Orders
FOR EACH ROW
WHEN (NEW.order_id IS NULL)
BEGIN
    SELECT seq_orders.NEXTVAL INTO :NEW.order_id FROM dual;
END;
/

-- 4. Order_Items Table
CREATE TABLE Order_Items (
    order_item_id NUMBER PRIMARY KEY,
    order_id      NUMBER NOT NULL,
    product_id    NUMBER NOT NULL,
    quantity      NUMBER NOT NULL CHECK (quantity > 0),
    price         NUMBER(10, 2) NOT NULL,
    CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES Orders(order_id),
    CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES Product(product_id)
);

CREATE OR REPLACE TRIGGER trg_order_items_bi
BEFORE INSERT ON Order_Items
FOR EACH ROW
WHEN (NEW.order_item_id IS NULL)
BEGIN
    SELECT seq_order_items.NEXTVAL INTO :NEW.order_item_id FROM dual;
END;
/

-- 5. Payment Table (1:1 with Orders via UNIQUE order_id)
CREATE TABLE Payment (
    payment_id     NUMBER PRIMARY KEY,
    order_id       NUMBER NOT NULL UNIQUE,
    payment_mode   VARCHAR2(20) NOT NULL
                   CHECK (payment_mode IN ('UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Cash on Delivery')),
    payment_status VARCHAR2(20) DEFAULT 'Pending' NOT NULL
                   CHECK (payment_status IN ('Pending', 'Paid', 'Failed')),
    payment_date   DATE,
    CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES Orders(order_id)
);

CREATE OR REPLACE TRIGGER trg_payment_bi
BEFORE INSERT ON Payment
FOR EACH ROW
WHEN (NEW.payment_id IS NULL)
BEGIN
    SELECT seq_payment.NEXTVAL INTO :NEW.payment_id FROM dual;
END;
/

-- ============================================================================
-- Triggers: Stock Validation, Deduction & Cancellation Restoration
-- ============================================================================

-- Trigger 1: Validate stock before inserting order item
CREATE OR REPLACE TRIGGER check_stock
BEFORE INSERT ON Order_Items
FOR EACH ROW
DECLARE
    v_available NUMBER;
BEGIN
    SELECT stock_quantity INTO v_available
    FROM Product
    WHERE product_id = :NEW.product_id
    FOR UPDATE;

    IF :NEW.quantity > v_available THEN
        RAISE_APPLICATION_ERROR(-20001, 'Not enough stock available');
    END IF;
END;
/

-- Trigger 2: Deduct ordered quantity immediately after inserting order item
CREATE OR REPLACE TRIGGER reduce_stock
AFTER INSERT ON Order_Items
FOR EACH ROW
BEGIN
    UPDATE Product
    SET stock_quantity = stock_quantity - :NEW.quantity
    WHERE product_id = :NEW.product_id;
END;
/

-- Trigger 3: Restore inventory when an order is cancelled
CREATE OR REPLACE TRIGGER restore_stock
AFTER UPDATE OF status ON Orders
FOR EACH ROW
WHEN (NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled')
BEGIN
    FOR item IN (
        SELECT product_id, quantity
        FROM Order_Items
        WHERE order_id = :NEW.order_id
    ) LOOP
        UPDATE Product
        SET stock_quantity = stock_quantity + item.quantity
        WHERE product_id = item.product_id;
    END LOOP;
END;
/

-- ============================================================================
-- Views: Reporting & Low-Stock Alerts
-- ============================================================================

CREATE OR REPLACE VIEW order_summary AS
SELECT
    o.order_id,
    o.customer_id,
    c.name AS customer_name,
    o.order_date,
    o.status AS order_status,
    o.total_amount,
    p.product_id,
    p.name AS product_name,
    oi.quantity,
    oi.price,
    (oi.quantity * oi.price) AS line_total,
    pay.payment_mode,
    pay.payment_status,
    pay.payment_date
FROM Orders o
JOIN Customer c ON o.customer_id = c.customer_id
JOIN Order_Items oi ON o.order_id = oi.order_id
JOIN Product p ON oi.product_id = p.product_id
LEFT JOIN Payment pay ON o.order_id = pay.order_id;

CREATE OR REPLACE VIEW low_stock_products AS
SELECT
    product_id,
    name,
    category,
    price,
    stock_quantity
FROM Product
WHERE stock_quantity <= 5
ORDER BY stock_quantity ASC, product_id ASC;

-- ============================================================================
-- Stored Procedures: Transactional Checkout & Customer Orders
-- ============================================================================

CREATE OR REPLACE PROCEDURE place_order (
    p_customer_id  IN  NUMBER,
    p_product_id   IN  NUMBER,
    p_quantity     IN  NUMBER,
    p_payment_mode IN  VARCHAR2,
    p_order_id     OUT NUMBER
) AS
    v_price        NUMBER(10, 2);
    v_total        NUMBER(10, 2);
    v_pay_status   VARCHAR2(20);
BEGIN
    SELECT price INTO v_price
    FROM Product
    WHERE product_id = p_product_id;

    v_total := v_price * p_quantity;

    INSERT INTO Orders (customer_id, order_date, total_amount, status)
    VALUES (p_customer_id, SYSDATE, v_total, 'Pending')
    RETURNING order_id INTO p_order_id;

    -- Fires check_stock (BEFORE INSERT) and reduce_stock (AFTER INSERT)
    INSERT INTO Order_Items (order_id, product_id, quantity, price)
    VALUES (p_order_id, p_product_id, p_quantity, v_price);

    IF p_payment_mode = 'Cash on Delivery' THEN
        v_pay_status := 'Pending';
    ELSE
        v_pay_status := 'Paid';
    END IF;

    INSERT INTO Payment (order_id, payment_mode, payment_status, payment_date)
    VALUES (p_order_id, p_payment_mode, v_pay_status, SYSDATE);

    COMMIT;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        RAISE;
END;
/

CREATE OR REPLACE PROCEDURE get_customer_orders (
    p_customer_id IN  NUMBER,
    p_cursor      OUT SYS_REFCURSOR
) AS
BEGIN
    OPEN p_cursor FOR
        SELECT
            o.order_id,
            o.order_date,
            o.total_amount,
            o.status AS order_status,
            p.name AS product_name,
            p.category,
            oi.quantity,
            oi.price,
            (oi.quantity * oi.price) AS line_total,
            pay.payment_mode,
            pay.payment_status,
            pay.payment_date
        FROM Orders o
        JOIN Order_Items oi ON o.order_id = oi.order_id
        JOIN Product p ON oi.product_id = p.product_id
        LEFT JOIN Payment pay ON o.order_id = pay.order_id
        WHERE o.customer_id = p_customer_id
        ORDER BY o.order_id DESC, oi.order_item_id ASC;
END;
/
