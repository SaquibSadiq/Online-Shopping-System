-- ============================================================================
-- Online Shopping Management System - MySQL (InnoDB) Seed Data
-- ============================================================================
USE online_shopping;

INSERT INTO Customer (name, email, phone, address, password) VALUES
('Rahul Sharma', 'rahul@example.com', '9876543210', 'MG Road, Bengaluru', 'rahul123'),
('Aisha Khan', 'aisha@example.com', '9845012345', 'Indiranagar, Bengaluru', 'aisha123'),
('Vikram Patel', 'vikram@example.com', '9900112233', 'Koramangala, Bengaluru', 'vikram123');

INSERT INTO Product (name, category, price, stock_quantity) VALUES
('AirPods Max Studio Silver', 'Audio', 5499.00, 14),
('True Wireless Earbuds Pro', 'Audio', 2499.00, 22),
('Echo Studio Smart Speaker', 'Audio', 3799.00, 5),
('MacBook Pro 14 Space Grey', 'Electronics', 89999.00, 6),
('Zenbook Pro Dual Screen', 'Electronics', 74999.00, 3),
('iPad Mini Starlight Edition', 'Electronics', 42999.00, 9),
('Galaxy Tab S8+ AMOLED', 'Electronics', 51999.00, 4),
('Multi-Coil Mag Charger Pad', 'Electronics', 1899.00, 18),
('Air Jordan 1 Retro Red', 'Footwear', 8999.00, 11),
('Nike Pro Turf Sneakers', 'Footwear', 4499.00, 7),
('Heavyweight Flannel Overshirt', 'Apparel', 1699.00, 15),
('Cyber Tech Graphic Tee', 'Apparel', 999.00, 4),
('Chronograph Leather Watch', 'Accessories', 3499.00, 10),
('Automatic Steel Timepiece', 'Accessories', 12499.00, 3),
('Matte Noir Shades', 'Accessories', 1199.00, 20),
('Retro Aviator Frames', 'Accessories', 1499.00, 12),
('Anodized Thermal Tumbler', 'Home & Kitchen', 799.00, 25),
('Brutalist Ceramic Planter', 'Home & Kitchen', 899.00, 8);

CALL place_order(1, 1, 2, 'UPI');
CALL place_order(1, 9, 1, 'Credit Card');
CALL place_order(2, 4, 1, 'Net Banking');
CALL place_order(3, 17, 3, 'Cash on Delivery');
