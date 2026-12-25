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

-- Sample Products (18 items with verified web imagery)
INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('AirPods Max Studio Silver', 'Audio', 5499.00, 14, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods-max-silver/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('True Wireless Earbuds Pro', 'Audio', 2499.00, 22, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Echo Studio Smart Speaker', 'Audio', 3799.00, 5, 'https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('MacBook Pro 14 Space Grey', 'Electronics', 89999.00, 6, 'https://cdn.dummyjson.com/product-images/laptops/apple-macbook-pro-14-inch-space-grey/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Zenbook Pro Dual Screen', 'Electronics', 74999.00, 3, 'https://cdn.dummyjson.com/product-images/laptops/asus-zenbook-pro-dual-screen-laptop/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('iPad Mini Starlight Edition', 'Electronics', 42999.00, 9, 'https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021-starlight/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Galaxy Tab S8+ AMOLED', 'Electronics', 51999.00, 4, 'https://cdn.dummyjson.com/product-images/tablets/samsung-galaxy-tab-s8-plus-grey/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Multi-Coil Mag Charger Pad', 'Electronics', 1899.00, 18, 'https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpower-wireless-charger/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Air Jordan 1 Retro Red', 'Footwear', 8999.00, 11, 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-air-jordan-1-red-and-black/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Nike Pro Turf Sneakers', 'Footwear', 4499.00, 7, 'https://cdn.dummyjson.com/product-images/mens-shoes/nike-baseball-cleats/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Heavyweight Flannel Overshirt', 'Apparel', 1699.00, 15, 'https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Cyber Tech Graphic Tee', 'Apparel', 999.00, 4, 'https://cdn.dummyjson.com/product-images/mens-shirts/gigabyte-aorus-men-tshirt/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Chronograph Leather Watch', 'Accessories', 3499.00, 10, 'https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Automatic Steel Timepiece', 'Accessories', 12499.00, 3, 'https://cdn.dummyjson.com/product-images/mens-watches/longines-master-collection/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Matte Noir Shades', 'Accessories', 1199.00, 20, 'https://cdn.dummyjson.com/product-images/sunglasses/black-sun-glasses/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Retro Aviator Frames', 'Accessories', 1499.00, 12, 'https://cdn.dummyjson.com/product-images/sunglasses/classic-sun-glasses/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Anodized Thermal Tumbler', 'Home & Kitchen', 799.00, 25, 'https://cdn.dummyjson.com/product-images/kitchen-accessories/black-aluminium-cup/thumbnail.webp');

INSERT INTO Product (name, category, price, stock_quantity, image_url)
VALUES ('Brutalist Ceramic Planter', 'Home & Kitchen', 899.00, 8, 'https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/thumbnail.webp');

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
