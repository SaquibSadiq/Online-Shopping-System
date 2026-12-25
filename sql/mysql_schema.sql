-- ============================================================================
-- Online Shopping Management System - MySQL (InnoDB) Schema (from PDF)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS online_shopping;
USE online_shopping;

DROP VIEW IF EXISTS order_summary;
DROP VIEW IF EXISTS low_stock_products;
DROP PROCEDURE IF EXISTS place_order;
DROP PROCEDURE IF EXISTS get_customer_orders;
DROP TABLE IF EXISTS Payment;
DROP TABLE IF EXISTS Order_Items;
DROP TABLE IF EXISTS Orders;
DROP TABLE IF EXISTS Product;
DROP TABLE IF EXISTS Customer;

CREATE TABLE Customer (
    customer_id INT PRIMARY KEY AUTO_INCREMENT,
    name        VARCHAR(50) NOT NULL,
    email       VARCHAR(60) NOT NULL UNIQUE,
    phone       VARCHAR(15),
    address     VARCHAR(100),
    password    VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE Product (
    product_id     INT PRIMARY KEY AUTO_INCREMENT,
    name           VARCHAR(60) NOT NULL,
    category       VARCHAR(30),
    price          DECIMAL(10,2) NOT NULL CHECK (price > 0),
    stock_quantity INT NOT NULL CHECK (stock_quantity >= 0),
    image_url      VARCHAR(500)
) ENGINE=InnoDB;

CREATE TABLE Orders (
    order_id     INT PRIMARY KEY AUTO_INCREMENT,
    customer_id  INT NOT NULL,
    order_date   DATE NOT NULL,
    total_amount DECIMAL(10,2) NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'Pending'
                 CHECK (status IN ('Pending','Shipped','Delivered','Cancelled')),
    FOREIGN KEY (customer_id) REFERENCES Customer(customer_id)
) ENGINE=InnoDB;

CREATE TABLE Order_Items (
    order_item_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id      INT NOT NULL,
    product_id    INT NOT NULL,
    quantity      INT NOT NULL CHECK (quantity > 0),
    price         DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES Orders(order_id),
    FOREIGN KEY (product_id) REFERENCES Product(product_id)
) ENGINE=InnoDB;

CREATE TABLE Payment (
    payment_id     INT PRIMARY KEY AUTO_INCREMENT,
    order_id       INT NOT NULL UNIQUE,
    payment_mode   VARCHAR(20) NOT NULL
                   CHECK (payment_mode IN ('UPI','Credit Card','Debit Card','Net Banking','Cash on Delivery')),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
                   CHECK (payment_status IN ('Pending','Paid','Failed')),
    payment_date   DATE,
    FOREIGN KEY (order_id) REFERENCES Orders(order_id)
) ENGINE=InnoDB;

CREATE VIEW order_summary AS
SELECT o.order_id, c.name AS customer_name, o.order_date,
       p.name AS product_name, oi.quantity, oi.price,
       (oi.quantity * oi.price) AS line_total,
       o.status AS order_status, pay.payment_mode, pay.payment_status
FROM Orders o
JOIN Customer c ON o.customer_id = c.customer_id
JOIN Order_Items oi ON o.order_id = oi.order_id
JOIN Product p ON oi.product_id = p.product_id
LEFT JOIN Payment pay ON o.order_id = pay.order_id;

CREATE VIEW low_stock_products AS
SELECT product_id, name, category, price, stock_quantity
FROM Product
WHERE stock_quantity <= 5
ORDER BY stock_quantity ASC;

DELIMITER //

CREATE TRIGGER check_stock
BEFORE INSERT ON Order_Items
FOR EACH ROW
BEGIN
    DECLARE available INT;
    SELECT stock_quantity INTO available FROM Product WHERE product_id = NEW.product_id;
    IF NEW.quantity > available THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not enough stock available';
    END IF;
END //

CREATE TRIGGER reduce_stock
AFTER INSERT ON Order_Items
FOR EACH ROW
BEGIN
    UPDATE Product
    SET stock_quantity = stock_quantity - NEW.quantity
    WHERE product_id = NEW.product_id;
END //

CREATE TRIGGER restore_stock
AFTER UPDATE ON Orders
FOR EACH ROW
BEGIN
    IF NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled' THEN
        UPDATE Product p
        JOIN Order_Items oi ON p.product_id = oi.product_id
        SET p.stock_quantity = p.stock_quantity + oi.quantity
        WHERE oi.order_id = NEW.order_id;
    END IF;
END //

CREATE PROCEDURE place_order(
    IN p_customer_id INT,
    IN p_product_id INT,
    IN p_quantity INT,
    IN p_payment_mode VARCHAR(20)
)
BEGIN
    DECLARE v_price DECIMAL(10,2);
    DECLARE v_order_id INT;
    DECLARE v_pay_status VARCHAR(20);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    SELECT price INTO v_price FROM Product WHERE product_id = p_product_id;

    INSERT INTO Orders (customer_id, order_date, total_amount, status)
    VALUES (p_customer_id, CURDATE(), v_price * p_quantity, 'Pending');
    SET v_order_id = LAST_INSERT_ID();

    INSERT INTO Order_Items (order_id, product_id, quantity, price)
    VALUES (v_order_id, p_product_id, p_quantity, v_price);

    SET v_pay_status = IF(p_payment_mode = 'Cash on Delivery', 'Pending', 'Paid');
    INSERT INTO Payment (order_id, payment_mode, payment_status, payment_date)
    VALUES (v_order_id, p_payment_mode, v_pay_status, CURDATE());

    COMMIT;
END //

CREATE PROCEDURE get_customer_orders(IN p_customer_id INT)
BEGIN
    SELECT o.order_id, o.order_date, o.total_amount, o.status AS order_status,
           p.name AS product_name, oi.quantity, oi.price,
           (oi.quantity * oi.price) AS line_total,
           pay.payment_mode, pay.payment_status
    FROM Orders o
    JOIN Order_Items oi ON o.order_id = oi.order_id
    JOIN Product p ON oi.product_id = p.product_id
    LEFT JOIN Payment pay ON o.order_id = pay.order_id
    WHERE o.customer_id = p_customer_id
    ORDER BY o.order_id DESC;
END //

DELIMITER ;
