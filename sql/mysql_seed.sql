-- ============================================================================
-- Online Shopping Management System - MySQL (InnoDB) Seed Data
-- ============================================================================
USE online_shopping;

INSERT INTO Customer (name, email, phone, address, password) VALUES
('Rahul Sharma', 'rahul@example.com', '9876543210', 'MG Road, Bengaluru', 'rahul123'),
('Aisha Khan', 'aisha@example.com', '9845012345', 'Indiranagar, Bengaluru', 'aisha123'),
('Vikram Patel', 'vikram@example.com', '9900112233', 'Koramangala, Bengaluru', 'vikram123');

INSERT INTO Product (name, category, price, stock_quantity, image_url) VALUES
('AirPods Max Studio Silver', 'Audio', 5499.00, 14, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/thumbnail.webp'),
('True Wireless Earbuds Pro', 'Audio', 2499.00, 22, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/thumbnail.webp'),
('Echo Studio Smart Speaker', 'Audio', 3799.00, 5, 'https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/thumbnail.webp'),
('MacBook Pro 14 Space Grey', 'Electronics', 89999.00, 6, 'https://cdn.dummyjson.com/product-images/laptops/apple-macbook-pro-14-inch-space-grey/thumbnail.webp'),
('Zenbook Pro Dual Screen', 'Electronics', 74999.00, 3, 'https://cdn.dummyjson.com/product-images/laptops/asus-zenbook-pro-dual-screen-laptop/thumbnail.webp'),
('iPad Mini Starlight Edition', 'Electronics', 42999.00, 9, 'https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021-starlight/thumbnail.webp'),
('Galaxy Tab S8+ AMOLED', 'Electronics', 51999.00, 4, 'https://cdn.dummyjson.com/product-images/tablets/samsung-galaxy-tab-s8-plus-grey/thumbnail.webp'),
('Multi-Coil Mag Charger Pad', 'Electronics', 1899.00, 18, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpower-wireless-charger/thumbnail.webp'),
('Air Jordan 1 Retro Red', 'Footwear', 8999.00, 11, 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-air-jordan-1-red-and-black/thumbnail.webp'),
('Nike Pro Turf Sneakers', 'Footwear', 4499.00, 7, 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-baseball-cleats/thumbnail.webp'),
('Heavyweight Flannel Overshirt', 'Apparel', 1699.00, 15, 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/thumbnail.webp'),
('Cyber Tech Graphic Tee', 'Apparel', 999.00, 4, 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/thumbnail.webp'),
('Chronograph Leather Watch', 'Accessories', 3499.00, 10, 'https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/thumbnail.webp'),
('Automatic Steel Timepiece', 'Accessories', 12499.00, 3, 'https://cdn.dummyjson.com/product-images/mens-watches/longines-master-collection/thumbnail.webp'),
('Matte Noir Shades', 'Accessories', 1199.00, 20, 'https://cdn.dummyjson.com/product-images/sunglasses/black-sun-glasses/thumbnail.webp'),
('Retro Aviator Frames', 'Accessories', 1499.00, 12, 'https://cdn.dummyjson.com/product-images/sunglasses/classic-sun-glasses/thumbnail.webp'),
('Anodized Thermal Tumbler', 'Home & Kitchen', 799.00, 25, 'https://cdn.dummyjson.com/product-images/kitchen-accessories/black-aluminium-cup/thumbnail.webp'),
('Brutalist Ceramic Planter', 'Home & Kitchen', 899.00, 8, 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/thumbnail.webp');

CALL place_order(1, 1, 2, 'UPI');
CALL place_order(1, 9, 1, 'Credit Card');
CALL place_order(2, 4, 1, 'Net Banking');
CALL place_order(3, 17, 3, 'Cash on Delivery');
