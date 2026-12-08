CREATE DATABASE IF NOT EXISTS legacy_inventory_sync;
USE legacy_inventory_sync;

CREATE TABLE IF NOT EXISTS products (
  sku VARCHAR(50) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_batches (
  batch_id INT AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255),
  total_rows INT,
  imported_unchanged INT,
  corrected_and_imported INT,
  merged INT,
  rejected INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT,
  `row_number` INT,
  raw_sku VARCHAR(100),
  raw_qty VARCHAR(100),
  final_sku VARCHAR(50),
  outcome ENUM('IMPORTED_UNCHANGED', 'CORRECTED_AND_IMPORTED', 'MERGED', 'REJECTED') NOT NULL,
  merged_into_sku VARCHAR(50) NULL,
  reason TEXT,
  resolved BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (batch_id) REFERENCES import_batches(batch_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  order_id INT AUTO_INCREMENT PRIMARY KEY,
  buyer_name VARCHAR(100),
  sku VARCHAR(50),
  quantity INT NOT NULL,
  status ENUM('CONFIRMED', 'FAILED_OUT_OF_STOCK') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sku) REFERENCES products(sku) ON DELETE RESTRICT
);
