-- Create database if needed
IF DB_ID('OnlineStore') IS NULL
BEGIN
    CREATE DATABASE OnlineStore;
END
GO

USE OnlineStore;
GO

-- Drop objects when re-running this script (development convenience)
IF OBJECT_ID('dbo.cart_item', 'U') IS NOT NULL DROP TABLE dbo.cart_item;
IF OBJECT_ID('dbo.cart', 'U') IS NOT NULL DROP TABLE dbo.cart;
IF OBJECT_ID('dbo.order_item', 'U') IS NOT NULL DROP TABLE dbo.order_item;
IF OBJECT_ID('dbo.payment', 'U') IS NOT NULL DROP TABLE dbo.payment;
IF OBJECT_ID('dbo.orders', 'U') IS NOT NULL DROP TABLE dbo.orders;
IF OBJECT_ID('dbo.product', 'U') IS NOT NULL DROP TABLE dbo.product;
IF OBJECT_ID('dbo.category', 'U') IS NOT NULL DROP TABLE dbo.category;
IF OBJECT_ID('dbo.customer', 'U') IS NOT NULL DROP TABLE dbo.customer;
GO

CREATE TABLE dbo.customer (
    customer_id INT IDENTITY(1,1) PRIMARY KEY,
    fname VARCHAR(20) NOT NULL,
    lname VARCHAR(20) NOT NULL,
    email VARCHAR(50) NOT NULL UNIQUE,
    passwordd VARCHAR(200) NOT NULL,
    address NVARCHAR(MAX) NOT NULL,
    phone CHAR(11) NULL
);

CREATE TABLE dbo.category (
    category_id INT IDENTITY(1,1) PRIMARY KEY,
    category_name VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE dbo.product (
    product_id INT IDENTITY(1,1) PRIMARY KEY,
    product_name VARCHAR(50) NOT NULL,
    category_id INT NOT NULL,
    price DECIMAL(10,2) NOT NULL CHECK (price > 0),
    quantity INT NOT NULL,
    CONSTRAINT FK_product_category FOREIGN KEY(category_id) REFERENCES dbo.category(category_id) ON DELETE CASCADE
);

CREATE TABLE dbo.orders (
    order_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    order_date DATE NOT NULL CONSTRAINT DF_orders_order_date DEFAULT (CONVERT(DATE, GETDATE())),
    shipping_add NVARCHAR(MAX) NULL,
    total_amount DECIMAL(10,2) NOT NULL CONSTRAINT DF_orders_total_amount DEFAULT(0),
    CONSTRAINT FK_orders_customer FOREIGN KEY(customer_id) REFERENCES dbo.customer(customer_id) ON DELETE CASCADE
);

CREATE TABLE dbo.order_item (
    order_item_id INT IDENTITY(1,1) PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL CONSTRAINT DF_order_item_unit_price DEFAULT(0),
    subtotal DECIMAL(10,2) NOT NULL CONSTRAINT DF_order_item_subtotal DEFAULT(0),
    CONSTRAINT FK_order_item_order FOREIGN KEY(order_id) REFERENCES dbo.orders(order_id) ON DELETE CASCADE,
    CONSTRAINT FK_order_item_product FOREIGN KEY(product_id) REFERENCES dbo.product(product_id)
);

CREATE TABLE dbo.cart (
    cart_id INT IDENTITY(1,1) PRIMARY KEY,
    customer_id INT NOT NULL,
    total_price DECIMAL(10,2) NOT NULL CONSTRAINT DF_cart_total_price DEFAULT(0),
    CONSTRAINT FK_cart_customer FOREIGN KEY(customer_id) REFERENCES dbo.customer(customer_id) ON DELETE CASCADE
);

CREATE TABLE dbo.cart_item (
    cart_item_id INT IDENTITY(1,1) PRIMARY KEY,
    cart_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL,
    CONSTRAINT FK_cart_item_cart FOREIGN KEY(cart_id) REFERENCES dbo.cart(cart_id) ON DELETE CASCADE,
    CONSTRAINT FK_cart_item_product FOREIGN KEY(product_id) REFERENCES dbo.product(product_id) ON DELETE CASCADE
);

CREATE TABLE dbo.payment (
    payment_id INT IDENTITY(1,1) PRIMARY KEY,
    order_id INT NOT NULL UNIQUE,
    payment_method VARCHAR(10) NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    CONSTRAINT CK_payment_method CHECK (payment_method IN ('cash','visa')),
    CONSTRAINT FK_payment_order FOREIGN KEY(order_id) REFERENCES dbo.orders(order_id)
);
GO

-- Triggers (adapted for SQL Server)
GO
CREATE OR ALTER TRIGGER trg_set_unit_price
ON dbo.order_item
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE oi
    SET unit_price = p.price
    FROM dbo.order_item oi
    JOIN inserted i ON oi.order_item_id = i.order_item_id
    JOIN dbo.product p ON p.product_id = i.product_id;
END
GO

CREATE OR ALTER TRIGGER trg_calc_subtotal
ON dbo.order_item
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE oi
    SET subtotal = oi.quantity * oi.unit_price
    FROM dbo.order_item oi
    JOIN inserted i ON oi.order_item_id = i.order_item_id;
END
GO

CREATE OR ALTER TRIGGER trg_update_order_total_insert
ON dbo.order_item
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE o
    SET total_amount = agg.total_amount
    FROM dbo.orders o
    JOIN (
        SELECT order_id, SUM(subtotal) AS total_amount
        FROM dbo.order_item
        WHERE order_id IN (SELECT DISTINCT order_id FROM inserted)
        GROUP BY order_id
    ) agg ON agg.order_id = o.order_id;
END
GO

CREATE OR ALTER TRIGGER trg_update_order_total_delete
ON dbo.order_item
AFTER DELETE
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE o
    SET total_amount = ISNULL(agg.total_amount, 0)
    FROM dbo.orders o
    LEFT JOIN (
        SELECT order_id, SUM(subtotal) AS total_amount
        FROM dbo.order_item
        WHERE order_id IN (SELECT DISTINCT order_id FROM deleted)
        GROUP BY order_id
    ) agg ON agg.order_id = o.order_id
    WHERE o.order_id IN (SELECT DISTINCT order_id FROM deleted);
END
GO

CREATE OR ALTER TRIGGER trg_reduce_product_quantity
ON dbo.order_item
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE p
    SET quantity = quantity - agg.qty
    FROM dbo.product p
    JOIN (
        SELECT product_id, SUM(quantity) AS qty
        FROM inserted
        GROUP BY product_id
    ) agg ON agg.product_id = p.product_id;
END
GO

CREATE OR ALTER TRIGGER trg_increase_product_quantity
ON dbo.order_item
AFTER DELETE
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE p
    SET quantity = quantity + agg.qty
    FROM dbo.product p
    JOIN (
        SELECT product_id, SUM(quantity) AS qty
        FROM deleted
        GROUP BY product_id
    ) agg ON agg.product_id = p.product_id;
END
GO

CREATE OR ALTER TRIGGER trg_cart_total_after_insert
ON dbo.cart_item
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE c
    SET total_price = agg.total_price
    FROM dbo.cart c
    JOIN (
        SELECT ci.cart_id, SUM(ci.quantity * p.price) AS total_price
        FROM dbo.cart_item ci
        JOIN dbo.product p ON p.product_id = ci.product_id
        WHERE ci.cart_id IN (SELECT DISTINCT cart_id FROM inserted)
        GROUP BY ci.cart_id
    ) agg ON agg.cart_id = c.cart_id;
END
GO

CREATE OR ALTER TRIGGER trg_cart_total_update
ON dbo.cart_item
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE c
    SET total_price = agg.total_price
    FROM dbo.cart c
    JOIN (
        SELECT ci.cart_id, SUM(ci.quantity * p.price) AS total_price
        FROM dbo.cart_item ci
        JOIN dbo.product p ON p.product_id = ci.product_id
        WHERE ci.cart_id IN (
            SELECT DISTINCT cart_id FROM inserted
            UNION
            SELECT DISTINCT cart_id FROM deleted
        )
        GROUP BY ci.cart_id
    ) agg ON agg.cart_id = c.cart_id;
END
GO

CREATE OR ALTER TRIGGER trg_cart_total_delete
ON dbo.cart_item
AFTER DELETE
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE c
    SET total_price = ISNULL(agg.total_price, 0)
    FROM dbo.cart c
    LEFT JOIN (
        SELECT ci.cart_id, SUM(ci.quantity * p.price) AS total_price
        FROM dbo.cart_item ci
        JOIN dbo.product p ON p.product_id = ci.product_id
        WHERE ci.cart_id IN (SELECT DISTINCT cart_id FROM deleted)
        GROUP BY ci.cart_id
    ) agg ON agg.cart_id = c.cart_id
    WHERE c.cart_id IN (SELECT DISTINCT cart_id FROM deleted);
END
GO

-- Seed basic lookup data
IF NOT EXISTS (SELECT 1 FROM dbo.category)
BEGIN
    INSERT INTO dbo.category (category_name) VALUES
    ('Jackets'), ('T-Shirts'), ('Pants');
END

IF NOT EXISTS (SELECT 1 FROM dbo.product)
BEGIN
    INSERT INTO dbo.product (product_name, category_id, price, quantity) VALUES
    ('Black Jacket', 1, 1000, 25),
    ('Black Denim Jacket', 1, 900, 25),
    ('Cargo Pant', 3, 700, 30),
    ('Blue Jean Pant', 3, 600, 30),
    ('Grey SweatPant', 3, 500, 30),
    ('White Basic T-Shirt', 2, 300, 50),
    ('Black Polo T-Shirt', 2, 500, 50),
    ('Long Sleeve Polo Shirt', 2, 800, 30);
END
GO
