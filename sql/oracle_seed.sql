SET DEFINE OFF;
-- ============================================================================
-- Online Shopping Management System - Oracle Seed Data
-- ============================================================================

-- Sample Customers (including Rahul Sharma from PDF example)
INSERT INTO Customer (name, email, phone, address, password)
VALUES ('Rahul Sharma', 'rahul@example.com', '9876543210', 'MG Road, Bengaluru', 'rahul123');

INSERT INTO Customer (name, email, phone, address, password)
VALUES ('Aisha Khan', 'aisha@example.com', '9845012345', 'Indiranagar, Bengaluru', 'aisha123');

INSERT INTO Customer (name, email, phone, address, password)
VALUES ('Vikram Patel', 'vikram@example.com', '9900112233', 'Koramangala, Bengaluru', 'vikram123');

-- Sample Products (18 items; product imagery is mapped client-side to match ER/schema)
INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('AirPods Max Studio Silver', 'Audio', 5499.00, 14);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('True Wireless Earbuds Pro', 'Audio', 2499.00, 22);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Echo Studio Smart Speaker', 'Audio', 3799.00, 5);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('MacBook Pro 14 Space Grey', 'Electronics', 89999.00, 6);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Zenbook Pro Dual Screen', 'Electronics', 74999.00, 3);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('iPad Mini Starlight Edition', 'Electronics', 42999.00, 9);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Galaxy Tab S8+ AMOLED', 'Electronics', 51999.00, 4);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Multi-Coil Mag Charger Pad', 'Electronics', 1899.00, 18);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Air Jordan 1 Retro Red', 'Footwear', 8999.00, 11);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Nike Pro Turf Sneakers', 'Footwear', 4499.00, 7);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Heavyweight Flannel Overshirt', 'Apparel', 1699.00, 15);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Cyber Tech Graphic Tee', 'Apparel', 999.00, 4);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Chronograph Leather Watch', 'Accessories', 3499.00, 10);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Automatic Steel Timepiece', 'Accessories', 12499.00, 3);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Matte Noir Shades', 'Accessories', 1199.00, 20);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Retro Aviator Frames', 'Accessories', 1499.00, 12);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Anodized Thermal Tumbler', 'Home & Kitchen', 799.00, 25);

INSERT INTO Product (name, category, price, stock_quantity)
VALUES ('Brutalist Ceramic Planter', 'Home & Kitchen', 899.00, 8);

COMMIT;

-- Sample Orders via place_order stored procedure
DECLARE
    v_oid NUMBER;
BEGIN
    place_order(1, 1, 2, 'UPI', v_oid);
    place_order(1, 9, 1, 'Credit Card', v_oid);
    place_order(2, 4, 1, 'Net Banking', v_oid);
    place_order(3, 17, 3, 'Cash on Delivery', v_oid);
END;
/
