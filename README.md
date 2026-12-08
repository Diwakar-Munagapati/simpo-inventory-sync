# Legacy Inventory Sync & Order Portal

Full-stack Forward Deployed Engineering (FDE) solution that ingests messy 500-row legacy hardware supplier CSVs into MySQL, preserves leading-zero `VARCHAR` SKUs (`"00124"` vs `"124"`), provides a warehouse exception reconciliation queue, and prevents last-unit overselling under concurrent B2B orders.

---

## Engineering & AI Log

### 1. Tools Used
- **Runtime & Backend:** Node.js, Express, `mysql2/promise`, `multer`, `csv-parse`, `dotenv`, `cors`
- **Database:** MySQL 8+ (`VARCHAR(50)` primary keys, InnoDB row-level locking, `CHECK (stock >= 0)`)
- **Frontend:** React 18, Vite, Tailwind CSS, Lucide React icons
- **Testing & Dev Orchestration:** Built-in `node:test` & `node:assert/strict`, `concurrently`
- **AI Assistance:** Antigravity coding assistant for scaffolding, test generation, and edge-case verification

### 2. AI Contributions
- Scaffolded the monorepo layout (`scripts/`, `server/`, `client/`, `tests/`), MySQL `schema.sql`, and Express API endpoints.
- Generated the deterministic 500-row dirty supplier CSV generator (`scripts/generateMessyCsv.js`) spanning clean rows, unit-suffixed/word quantities, duplicate SKUs, leading-zero SKU pairs, and unparseable/negative rows.
- Built the dark-mode React dashboard (`client/src/App.jsx`) with animated KPI counters, exception resolution workflow, and one-click last-unit concurrency simulator.
- Generated the `node:test` integration test suite verifying 500-row reconciliation, SKU separation, and `Promise.all` order locking.

### 3. Rejected Code (Why `parseInt(sku)` Was Discarded)
Early normalization drafts attempted to sanitize numeric-looking SKUs by parsing them as integers before storing or deduplicating:

```js
// REJECTED: Collapses distinct SKUs "00124" and "124" into the same key!
function normalizeLegacySku(rawSku) {
  const trimmed = String(rawSku ?? '').trim();
  const numeric = parseInt(trimmed, 10);
  return Number.isNaN(numeric) ? trimmed : String(numeric);
}
```

**Why it was rejected:**
In hardware supplier catalogs, `"00124"` (e.g., *Stainless Hex Flange Bolt M8x30*) and `"124"` (e.g., *Heavy-Duty Toggle Clamp 3/8"*) are completely different physical parts. Using `parseInt("00124", 10)` silently strips leading zeros, turning `"00124"` into `"124"`, which would corrupt inventory by falsely merging two unrelated products and misrouting customer orders. Instead, `products.sku` is strictly `VARCHAR(50)` and `server/index.js` only applies `.trim()` without any numeric coercion.

### 4. Design Decision: Pessimistic Row Locking (`SELECT ... FOR UPDATE`) vs Optimistic Locking
To prevent overselling the final unit when two buyers order simultaneously, `POST /api/orders` uses **pessimistic row-level locking** inside an InnoDB transaction:

```sql
SELECT sku, name, stock FROM products WHERE sku = ? FOR UPDATE;
```

**Trade-off analysis:**
- **Why pessimistic (`SELECT ... FOR UPDATE`):** On hot SKUs (such as the last remaining unit), optimistic locking (`UPDATE products SET stock = stock - ? WHERE sku = ? AND stock >= ?` or version columns) forces the losing request to retry or manually infer failure from `affectedRows === 0`. With `SELECT ... FOR UPDATE`, InnoDB serializes concurrent transactions targeting the *same* SKU row while allowing orders for *other* SKUs to proceed in parallel without blocking. The first transaction commits `201 CONFIRMED` and decrements stock to `0`; the second transaction immediately sees `stock = 0`, logs `FAILED_OUT_OF_STOCK`, and returns `409 Conflict` deterministically with zero retry loops.
- **Guardrail:** Keep lock hold times minimal (single-row lookup, single update/insert, immediate commit) and use `pool.getConnection()` with `try/finally { conn.release(); }` so connections never leak on rollback.

### 5. Hardest Bug: Duplicate-With-Messy-Qty Double-Counting & Concurrency Verification
**Bug:**
When a duplicate SKU row appeared later in the CSV AND also had messy formatting (for example, row #389 having `sku = "HW-1004"` and `stock = "6 pcs"`), a naive classifier incremented *both* `corrected_and_imported` (because it cleaned `"6 pcs"`) and `merged` (because `"HW-1004"` already existed). That pushed the reconciliation sum above 500 (`300 + 81 + 70 + 50 = 501`), breaking the `500 / 500 Balanced` audit invariant.

**Fix & Verification:**
1. Enforced a single mutually exclusive outcome per CSV row in `POST /api/import`: if `seenSkus.has(finalSku)` is true (after verifying the SKU is non-blank and the quantity is valid), the row is classified **strictly** as `MERGED` and any quantity/whitespace cleanup is appended to `import_logs.reason` instead of incrementing `corrected_and_imported`.
2. Verified both invariants in `tests/inventory.test.js`:
   - `imported_unchanged + corrected_and_imported + merged + rejected === 500` (exact counts `300 + 80 + 70 + 50 = 500`) and `500` rows written to `import_logs`.
   - `Promise.all` concurrent orders against `stock = 1` on SKU `"00124"` consistently produce `[201, 409]` and `final_stock === 0`.

---

## Folder Structure

```text
simpo-inventory-sync/
├── README.md
├── schema.sql
├── .env.example
├── .gitignore
├── package.json              # Root scripts using concurrently
├── scripts/
│   └── generateMessyCsv.js   # Generates 500-row messy supplier CSV
├── sample_data/
│   └── legacy_inventory_500.csv
├── server/
│   ├── package.json          # express, mysql2, cors, dotenv, multer, csv-parse
│   ├── db.js                 # mysql2/promise connection pool
│   └── index.js              # Express API on port 5000
├── tests/
│   └── inventory.test.js     # Built-in node:test + assert suite
└── client/
    ├── package.json          # React + Vite + Tailwind CSS + Lucide icons
    ├── index.html
    ├── vite.config.js        # Proxies /api -> http://localhost:5000
    ├── tailwind.config.js
    ├── postcss.config.js
    └── src/
        ├── main.jsx
        ├── index.css
        └── App.jsx
```

---

## Setup & Running Locally

### 1. Install Dependencies
From inside `simpo-inventory-sync/`:

```bash
npm run install:all
```

*(Or install individually: `npm install`, `npm --prefix server install`, `npm --prefix client install`.)*

### 2. Configure MySQL & Environment
1. Start MySQL and load the schema:
   ```bash
   mysql -u root -p < schema.sql
   ```
   if Error pops up try:
   ```bash
   Get-Content schema.sql | mysql -u root -p
   ```
3. Copy `.env.example` to `.env` and fill in your MySQL credentials:
   ```bash
   cp .env.example .env
   ```
   ```env
   PORT=5000
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=legacy_inventory_sync
   ```

### 3. Generate the 500-Row Messy Supplier CSV
```bash
npm run generate-csv
```
This writes `sample_data/legacy_inventory_500.csv` with 500 data rows (`300` clean, `80` messy-fixable, `70` duplicate SKUs, `50` rejected rows) including `"00124"` and `"124"`.

### 4. Run the Full-Stack App (API + Vite Frontend)
```bash
npm run dev
```
- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000

### 5. Run Automated Tests
```bash
npm test
```
Runs `node --test tests/inventory.test.js` against your MySQL instance configured in `.env`.

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Verifies MySQL pool connectivity |
| `POST` | `/api/import` | Imports uploaded CSV (`file` field) or `sample_data/legacy_inventory_500.csv` inside a transaction |
| `GET` | `/api/dashboard` | Returns live `products`, latest `import_batches` stats, exception queue rows, and recent `orders` |
| `PATCH` | `/api/exceptions/:id/resolve` | Marks an exception row in `import_logs` as `resolved = TRUE` |
| `POST` | `/api/orders` | Atomically places an order using `SELECT stock ... FOR UPDATE` (`201` or `409`) |
| `POST` | `/api/simulate-race` | Sets SKU `"00124"` to `stock = 1` and fires two simultaneous `POST /api/orders` requests via `Promise.all` |
