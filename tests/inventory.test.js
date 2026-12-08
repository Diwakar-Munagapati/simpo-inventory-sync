const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { startServer } = require('../server/index');
const { pool } = require('../server/db');

describe('Legacy Inventory Sync & Atomic Order Suite', () => {
  let server;
  let baseUrl;

  before(async () => {
    const csvPath = path.resolve(__dirname, '..', 'sample_data', 'legacy_inventory_500.csv');
    if (!fs.existsSync(csvPath)) {
      execFileSync(process.execPath, [path.resolve(__dirname, '..', 'scripts', 'generateMessyCsv.js')], {
        stdio: 'inherit'
      });
    }

    try {
      await pool.query('SELECT 1');
    } catch (err) {
      throw new Error(
        `MySQL is not reachable (${err.message}). Load schema.sql into MySQL and configure .env before running npm test.`
      );
    }

    server = await startServer(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it('reconciles all 500 CSV rows into exact mutually exclusive outcomes', async () => {
    const res = await fetch(`${baseUrl}/api/import`, { method: 'POST' });
    assert.equal(res.status, 200);

    const summary = await res.json();
    assert.equal(summary.total_rows, 500);

    const reconciledTotal =
      summary.imported_unchanged +
      summary.corrected_and_imported +
      summary.merged +
      summary.rejected;

    assert.equal(reconciledTotal, 500);
    assert.equal(summary.imported_unchanged, 300);
    assert.equal(summary.corrected_and_imported, 80);
    assert.equal(summary.merged, 70);
    assert.equal(summary.rejected, 50);

    const [logCountRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM import_logs WHERE batch_id = ?',
      [summary.batch_id]
    );
    assert.equal(Number(logCountRows[0].cnt), 500);
  });

  it('keeps leading-zero SKU "00124" and numeric SKU "124" as separate products rows', async () => {
    const [rows] = await pool.query(
      "SELECT sku, name, stock FROM products WHERE sku IN ('00124', '124') ORDER BY sku ASC"
    );

    assert.equal(rows.length, 2);
    assert.equal(rows[0].sku, '00124');
    assert.equal(rows[1].sku, '124');
    assert.notEqual(rows[0].name, rows[1].name);
  });

  it('prevents overselling the last unit under simultaneous Promise.all orders', async () => {
    await pool.query("UPDATE products SET stock = 1 WHERE sku = '00124'");

    const fireOrder = async (buyerName) => {
      const response = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyer_name: buyerName,
          sku: '00124',
          quantity: 1
        })
      });
      const body = await response.json();
      return { status: response.status, body };
    };

    const [first, second] = await Promise.all([
      fireOrder('Concurrent Buyer A'),
      fireOrder('Concurrent Buyer B')
    ]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const outcomes = [first.body.status, second.body.status].sort();
    assert.deepEqual(outcomes, ['CONFIRMED', 'FAILED_OUT_OF_STOCK']);

    const [stockRows] = await pool.query("SELECT stock FROM products WHERE sku = '00124'");
    assert.equal(stockRows.length, 1);
    assert.equal(stockRows[0].stock, 0);
  });
});
