-- Base PostgreSQL FICTIVE : boutique en ligne, exactement 24 tables.
-- Aucune donnee reelle : tous les e-mails et hotes sont en example.test.
--
-- Tables (24) :
--  1 customers          2 addresses          3 categories        4 products
--  5 product_categories 6 suppliers          7 warehouses        8 inventory
--  9 orders            10 order_items       11 payments         12 shipments
-- 13 shipment_items    14 carts             15 cart_items       16 reviews
-- 17 coupons           18 order_coupons     19 wishlists        20 wishlist_items
-- 21 returns           22 return_items      23 price_history    24 staff
--
-- Verification finale (a lancer a la main) :
--   SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';  -- doit donner 24

BEGIN;

CREATE TABLE staff (
  id          serial PRIMARY KEY,
  full_name   text NOT NULL,
  email       text NOT NULL UNIQUE,
  role        text NOT NULL,
  manager_id  integer REFERENCES staff(id)
);

CREATE TABLE customers (
  id          serial PRIMARY KEY,
  full_name   text NOT NULL,
  email       text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE addresses (
  id          serial PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers(id),
  line1       text NOT NULL,
  city        text NOT NULL,
  postal_code text NOT NULL,
  country     text NOT NULL DEFAULT 'FR',
  is_billing  boolean NOT NULL DEFAULT false
);

CREATE TABLE categories (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  parent_id   integer REFERENCES categories(id)
);

CREATE TABLE suppliers (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  contact_email text NOT NULL
);

CREATE TABLE products (
  id          serial PRIMARY KEY,
  supplier_id integer NOT NULL REFERENCES suppliers(id),
  sku         text NOT NULL UNIQUE,
  name        text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0)
);

CREATE TABLE product_categories (
  product_id  integer NOT NULL REFERENCES products(id),
  category_id integer NOT NULL REFERENCES categories(id),
  PRIMARY KEY (product_id, category_id)
);

CREATE TABLE warehouses (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  city        text NOT NULL,
  manager_id  integer REFERENCES staff(id)
);

CREATE TABLE inventory (
  warehouse_id integer NOT NULL REFERENCES warehouses(id),
  product_id   integer NOT NULL REFERENCES products(id),
  quantity     integer NOT NULL DEFAULT 0,
  PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE orders (
  id               serial PRIMARY KEY,
  customer_id      integer NOT NULL REFERENCES customers(id),
  billing_address_id  integer REFERENCES addresses(id),
  shipping_address_id integer REFERENCES addresses(id),
  status           text NOT NULL DEFAULT 'new',
  placed_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  id          serial PRIMARY KEY,
  order_id    integer NOT NULL REFERENCES orders(id),
  product_id  integer NOT NULL REFERENCES products(id),
  quantity    integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL
);

CREATE TABLE payments (
  id          serial PRIMARY KEY,
  order_id    integer NOT NULL REFERENCES orders(id),
  method      text NOT NULL,
  amount_cents integer NOT NULL,
  paid_at     timestamptz
);

CREATE TABLE shipments (
  id           serial PRIMARY KEY,
  order_id     integer NOT NULL REFERENCES orders(id),
  warehouse_id integer NOT NULL REFERENCES warehouses(id),
  carrier      text NOT NULL,
  shipped_at   timestamptz
);

CREATE TABLE shipment_items (
  shipment_id   integer NOT NULL REFERENCES shipments(id),
  order_item_id integer NOT NULL REFERENCES order_items(id),
  quantity      integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (shipment_id, order_item_id)
);

CREATE TABLE carts (
  id          serial PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cart_items (
  cart_id     integer NOT NULL REFERENCES carts(id),
  product_id  integer NOT NULL REFERENCES products(id),
  quantity    integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (cart_id, product_id)
);

CREATE TABLE reviews (
  id          serial PRIMARY KEY,
  product_id  integer NOT NULL REFERENCES products(id),
  customer_id integer NOT NULL REFERENCES customers(id),
  rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        text
);

CREATE TABLE coupons (
  id          serial PRIMARY KEY,
  code        text NOT NULL UNIQUE,
  percent_off integer NOT NULL CHECK (percent_off BETWEEN 1 AND 100)
);

CREATE TABLE order_coupons (
  order_id    integer NOT NULL REFERENCES orders(id),
  coupon_id   integer NOT NULL REFERENCES coupons(id),
  PRIMARY KEY (order_id, coupon_id)
);

CREATE TABLE wishlists (
  id          serial PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers(id),
  name        text NOT NULL
);

CREATE TABLE wishlist_items (
  wishlist_id integer NOT NULL REFERENCES wishlists(id),
  product_id  integer NOT NULL REFERENCES products(id),
  PRIMARY KEY (wishlist_id, product_id)
);

CREATE TABLE returns (
  id          serial PRIMARY KEY,
  order_id    integer NOT NULL REFERENCES orders(id),
  handled_by  integer REFERENCES staff(id),
  reason      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE return_items (
  return_id     integer NOT NULL REFERENCES returns(id),
  order_item_id integer NOT NULL REFERENCES order_items(id),
  quantity      integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (return_id, order_item_id)
);

CREATE TABLE price_history (
  id          serial PRIMARY KEY,
  product_id  integer NOT NULL REFERENCES products(id),
  changed_by  integer REFERENCES staff(id),
  old_price_cents integer NOT NULL,
  new_price_cents integer NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);

-- Donnees fictives ---------------------------------------------------------

INSERT INTO staff (full_name, email, role, manager_id) VALUES
  ('Alice Exemple', 'alice@example.test', 'manager', NULL),
  ('Bruno Exemple', 'bruno@example.test', 'support', 1),
  ('Chloe Exemple', 'chloe@example.test', 'logistique', 1);

INSERT INTO customers (full_name, email) VALUES
  ('Client Un',     'client1@example.test'),
  ('Client Deux',   'client2@example.test'),
  ('Client Trois',  'client3@example.test'),
  ('Client Quatre', 'client4@example.test');

INSERT INTO addresses (customer_id, line1, city, postal_code, is_billing) VALUES
  (1, '1 rue de l''Exemple', 'Villeexemple', '00001', true),
  (2, '2 rue de l''Exemple', 'Villeexemple', '00002', true),
  (3, '3 rue de l''Exemple', 'Bourgtest',    '00003', true),
  (4, '4 rue de l''Exemple', 'Bourgtest',    '00004', true);

INSERT INTO categories (name, parent_id) VALUES
  ('Maison', NULL), ('Cuisine', 1), ('Jardin', 1), ('Loisirs', NULL);

INSERT INTO suppliers (name, contact_email) VALUES
  ('Fournisseur A', 'a@example.test'),
  ('Fournisseur B', 'b@example.test');

INSERT INTO products (supplier_id, sku, name, price_cents) VALUES
  (1, 'SKU-001', 'Poele antiadhesive', 2490),
  (1, 'SKU-002', 'Set de couteaux',    5990),
  (2, 'SKU-003', 'Arrosoir 10 L',      1290),
  (2, 'SKU-004', 'Jeu de societe',     3490);

INSERT INTO product_categories VALUES (1,2),(2,2),(3,3),(4,4);

INSERT INTO warehouses (name, city, manager_id) VALUES
  ('Entrepot Nord', 'Villeexemple', 3),
  ('Entrepot Sud',  'Bourgtest',    3);

INSERT INTO inventory VALUES (1,1,40),(1,2,15),(2,3,60),(2,4,25);

INSERT INTO orders (customer_id, billing_address_id, shipping_address_id, status) VALUES
  (1, 1, 1, 'shipped'),
  (2, 2, 2, 'paid'),
  (3, 3, 3, 'returned');

INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents) VALUES
  (1, 1, 1, 2490),
  (1, 3, 2, 1290),
  (2, 4, 1, 3490),
  (3, 2, 1, 5990);

INSERT INTO payments (order_id, method, amount_cents, paid_at) VALUES
  (1, 'card', 5070, now()),
  (2, 'card', 3490, now()),
  (3, 'card', 5990, now());

INSERT INTO shipments (order_id, warehouse_id, carrier, shipped_at) VALUES
  (1, 1, 'Transporteur Test', now()),
  (3, 1, 'Transporteur Test', now());

INSERT INTO shipment_items VALUES (1,1,1),(1,2,2),(2,4,1);

INSERT INTO carts (customer_id) VALUES (4);
INSERT INTO cart_items VALUES (1,1,1),(1,4,2);

INSERT INTO reviews (product_id, customer_id, rating, body) VALUES
  (1, 1, 5, 'Tres bien'),
  (3, 1, 4, 'Solide'),
  (4, 2, 3, 'Correct');

INSERT INTO coupons (code, percent_off) VALUES ('BIENVENUE10', 10), ('HIVER20', 20);
INSERT INTO order_coupons VALUES (2, 1);

INSERT INTO wishlists (customer_id, name) VALUES (2, 'Cadeaux'), (4, 'Envies');
INSERT INTO wishlist_items VALUES (1,2),(1,4),(2,3);

INSERT INTO returns (order_id, handled_by, reason) VALUES (3, 2, 'Ne convient pas');
INSERT INTO return_items VALUES (1,4,1);

INSERT INTO price_history (product_id, changed_by, old_price_cents, new_price_cents) VALUES
  (1, 1, 2290, 2490),
  (2, 1, 6490, 5990);

COMMIT;

-- SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';  -- 24
