const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { pool, checkConnection } = require('./db');

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.use(cors());
app.use(express.json());

const DEFAULT_CSV_PATH = path.resolve(__dirname, '..', 'sample_data', 'legacy_inventory_500.csv');

const WORD_TO_NUM = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  'twenty-one': 21,
  'twenty-two': 22,
  'twenty-three': 23,
  'twenty-four': 24,
  'twenty-five': 25,
  'twenty-six': 26,
  'twenty-seven': 27,
  'twenty-eight': 28,
  'twenty-nine': 29,
  thirty: 30,
  forty: 40,
  fifty: 50
};

function parseQuantity(rawQty) {
  const raw = String(rawQty ?? '');
  const trimmed = raw.trim();

  if (!trimmed) {
    return { valid: false, reason: 'Missing or blank quantity' };
  }

  if (/^-\d+$/.test(trimmed)) {
    return { valid: false, reason: `Negative stock (${trimmed}) is not allowed` };
  }

  if (/^\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    const hadWhitespace = raw !== trimmed;
    return {
      valid: true,
      value,
      cleaned: hadWhitespace,
      note: hadWhitespace ? `Trimmed whitespace from quantity "${raw}"` : null
    };
  }

  const unitMatch = trimmed.match(/^(-?\d+)\s*(pcs?|units?|ea|each|boxes?|box|sets?|nos?)\.?$/i);
  if (unitMatch) {
    const value = Number(unitMatch[1]);
    if (value < 0) {
      return { valid: false, reason: `Negative stock (${trimmed}) is not allowed` };
    }
    return {
      valid: true,
      value,
      cleaned: true,
      note: `Extracted numeric stock ${value} from "${trimmed}"`
    };
  }

  const wordKey = trimmed.toLowerCase().replace(/\s+/g, '-');
  if (Object.prototype.hasOwnProperty.call(WORD_TO_NUM, wordKey)) {
    const value = WORD_TO_NUM[wordKey];
    return {
      valid: true,
      value,
      cleaned: true,
      note: `Converted word quantity "${trimmed}" to ${value}`
    };
  }

  return { valid: false, reason: `Unparseable quantity "${trimmed}"` };
}

app.get('/api/health', async (_req, res) => {
  try {
    await checkConnection();
    res.json({
      ok: true,
      database: process.env.DB_NAME || 'legacy_inventory_sync'
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/import', upload.single('file'), async (req, res) => {
  let csvBuffer;
  let filename;

  if (req.file && req.file.buffer) {
    csvBuffer = req.file.buffer;
    filename = req.file.originalname || 'uploaded_inventory.csv';
  } else {
    if (!fs.existsSync(DEFAULT_CSV_PATH)) {
      return res.status(404).json({
        error: `Sample CSV not found at ${DEFAULT_CSV_PATH}. Run "npm run generate-csv" first.`
      });
    }
    csvBuffer = fs.readFileSync(DEFAULT_CSV_PATH);
    filename = path.basename(DEFAULT_CSV_PATH);
  }

  let records;
  try {
    records = parse(csvBuffer, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true
    });
  } catch (err) {
    return res.status(400).json({ error: `Failed to parse CSV: ${err.message}` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const seenSkus = new Set();
    let importedUnchanged = 0;
    let correctedAndImported = 0;
    let merged = 0;
    let rejected = 0;
    const logRows = [];

    for (let idx = 0; idx < records.length; idx++) {
      const row = records[idx];
      const rowNumber = idx + 1;
      const rawSku = String(row.sku ?? '');
      const rawQty = String(row.stock ?? '');
      const rawCategory = String(row.category ?? '');
      const rawName = String(row.name ?? '');

      // Preserve leading zeros by strictly treating SKU as a string (never parseInt/Number)
      const finalSku = rawSku.trim();

      if (!finalSku) {
        rejected++;
        logRows.push({
          row_number: rowNumber,
          raw_sku: rawSku,
          raw_qty: rawQty,
          final_sku: null,
          outcome: 'REJECTED',
          merged_into_sku: null,
          reason: 'Missing or blank SKU'
        });
        continue;
      }

      const qtyResult = parseQuantity(rawQty);
      if (!qtyResult.valid) {
        rejected++;
        logRows.push({
          row_number: rowNumber,
          raw_sku: rawSku,
          raw_qty: rawQty,
          final_sku: finalSku,
          outcome: 'REJECTED',
          merged_into_sku: null,
          reason: qtyResult.reason
        });
        continue;
      }

      const fixNotes = [];
      if (rawSku !== finalSku) {
        fixNotes.push(`Trimmed whitespace from SKU "${rawSku}" -> "${finalSku}"`);
      }
      if (qtyResult.cleaned && qtyResult.note) {
        fixNotes.push(qtyResult.note);
      }

      let finalCategory = rawCategory.trim();
      if (!finalCategory) {
        finalCategory = 'General Hardware';
        fixNotes.push('Blank category defaulted to "General Hardware"');
      }

      const finalName = rawName.trim() || `Hardware Item ${finalSku}`;

      if (seenSkus.has(finalSku)) {
        await conn.query(
          'UPDATE products SET stock = stock + ? WHERE sku = ?',
          [qtyResult.value, finalSku]
        );
        merged++;
        const cleanupSuffix = fixNotes.length > 0 ? ` (${fixNotes.join('; ')})` : '';
        logRows.push({
          row_number: rowNumber,
          raw_sku: rawSku,
          raw_qty: rawQty,
          final_sku: finalSku,
          outcome: 'MERGED',
          merged_into_sku: finalSku,
          reason: `Duplicate SKU merged (+${qtyResult.value} stock added to "${finalSku}")${cleanupSuffix}`
        });
        continue;
      }

      await conn.query(
        `INSERT INTO products (sku, name, category, stock)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           category = VALUES(category),
           stock = VALUES(stock)`,
        [finalSku, finalName, finalCategory, qtyResult.value]
      );
      seenSkus.add(finalSku);

      if (fixNotes.length > 0) {
        correctedAndImported++;
        logRows.push({
          row_number: rowNumber,
          raw_sku: rawSku,
          raw_qty: rawQty,
          final_sku: finalSku,
          outcome: 'CORRECTED_AND_IMPORTED',
          merged_into_sku: null,
          reason: fixNotes.join('; ')
        });
      } else {
        importedUnchanged++;
        logRows.push({
          row_number: rowNumber,
          raw_sku: rawSku,
          raw_qty: rawQty,
          final_sku: finalSku,
          outcome: 'IMPORTED_UNCHANGED',
          merged_into_sku: null,
          reason: 'Clean row imported without modifications'
        });
      }
    }

    const totalRows = records.length;
    const [batchResult] = await conn.query(
      `INSERT INTO import_batches
       (filename, total_rows, imported_unchanged, corrected_and_imported, merged, rejected)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [filename, totalRows, importedUnchanged, correctedAndImported, merged, rejected]
    );
    const batchId = batchResult.insertId;

    if (logRows.length > 0) {
      const logValues = logRows.map((entry) => [
        batchId,
        entry.row_number,
        entry.raw_sku.slice(0, 100),
        entry.raw_qty.slice(0, 100),
        entry.final_sku ? entry.final_sku.slice(0, 50) : null,
        entry.outcome,
        entry.merged_into_sku ? entry.merged_into_sku.slice(0, 50) : null,
        entry.reason,
        false
      ]);

      await conn.query(
        `INSERT INTO import_logs
         (batch_id, \`row_number\`, raw_sku, raw_qty, final_sku, outcome, merged_into_sku, reason, resolved)
         VALUES ?`,
        [logValues]
      );
    }

    await conn.commit();

    res.status(200).json({
      batch_id: batchId,
      filename,
      total_rows: totalRows,
      imported_unchanged: importedUnchanged,
      corrected_and_imported: correctedAndImported,
      merged,
      rejected
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: `Import failed: ${err.message}` });
  } finally {
    conn.release();
  }
});

app.get('/api/dashboard', async (_req, res) => {
  try {
    const [products] = await pool.query(
      'SELECT sku, name, category, stock, updated_at FROM products ORDER BY sku ASC'
    );

    const [batches] = await pool.query(
      `SELECT batch_id, filename, total_rows, imported_unchanged, corrected_and_imported, merged, rejected, created_at
       FROM import_batches
       ORDER BY batch_id DESC
       LIMIT 1`
    );

    const latestBatch = batches[0] || null;
    let exceptions = [];
    if (latestBatch) {
      const [exceptionRows] = await pool.query(
        `SELECT id, batch_id, \`row_number\`, raw_sku, raw_qty, final_sku, outcome, merged_into_sku, reason, resolved
         FROM import_logs
         WHERE batch_id = ? AND outcome != 'IMPORTED_UNCHANGED'
         ORDER BY resolved ASC, \`row_number\` ASC`,
        [latestBatch.batch_id]
      );
      exceptions = exceptionRows;
    }

    const [orders] = await pool.query(
      `SELECT o.order_id, o.buyer_name, o.sku, p.name AS product_name, o.quantity, o.status, o.created_at
       FROM orders o
       LEFT JOIN products p ON p.sku = o.sku
       ORDER BY o.order_id DESC
       LIMIT 100`
    );

    res.json({
      dbConnected: true,
      products,
      latestBatch,
      exceptions,
      orders
    });
  } catch (err) {
    res.status(500).json({ dbConnected: false, error: err.message });
  }
});

app.patch('/api/exceptions/:id/resolve', async (req, res) => {
  const exceptionId = Number(req.params.id);
  if (!Number.isInteger(exceptionId) || exceptionId <= 0) {
    return res.status(400).json({ error: 'Invalid exception ID' });
  }

  try {
    const [result] = await pool.query(
      'UPDATE import_logs SET resolved = TRUE WHERE id = ?',
      [exceptionId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Exception log row not found' });
    }

    const [rows] = await pool.query(
      'SELECT id, batch_id, \`row_number\`, raw_sku, raw_qty, final_sku, outcome, merged_into_sku, reason, resolved FROM import_logs WHERE id = ?',
      [exceptionId]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  const buyerName = String(req.body?.buyer_name || 'B2B Buyer').trim().slice(0, 100);
  const sku = String(req.body?.sku ?? '').trim();
  const quantity = Number(req.body?.quantity);

  if (!sku) {
    return res.status(400).json({ error: 'SKU is required' });
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'Quantity must be a positive integer' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Pessimistic row lock prevents concurrent transactions from reading stale stock
    const [rows] = await conn.query(
      'SELECT sku, name, stock FROM products WHERE sku = ? FOR UPDATE',
      [sku]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: `SKU "${sku}" not found` });
    }

    const product = rows[0];
    if (product.stock >= quantity) {
      const remainingStock = product.stock - quantity;
      await conn.query(
        'UPDATE products SET stock = ? WHERE sku = ?',
        [remainingStock, sku]
      );
      const [orderResult] = await conn.query(
        'INSERT INTO orders (buyer_name, sku, quantity, status) VALUES (?, ?, ?, ?)',
        [buyerName, sku, quantity, 'CONFIRMED']
      );
      await conn.commit();

      return res.status(201).json({
        order_id: orderResult.insertId,
        buyer_name: buyerName,
        sku,
        quantity,
        status: 'CONFIRMED',
        remaining_stock: remainingStock
      });
    }

    const [failedResult] = await conn.query(
      'INSERT INTO orders (buyer_name, sku, quantity, status) VALUES (?, ?, ?, ?)',
      [buyerName, sku, quantity, 'FAILED_OUT_OF_STOCK']
    );
    await conn.commit();

    return res.status(409).json({
      order_id: failedResult.insertId,
      buyer_name: buyerName,
      sku,
      quantity,
      status: 'FAILED_OUT_OF_STOCK',
      available_stock: product.stock,
      error: `Insufficient stock for SKU "${sku}" (requested ${quantity}, available ${product.stock})`
    });
  } catch (err) {
    await conn.rollback();
    return res.status(500).json({ error: `Order failed: ${err.message}` });
  } finally {
    conn.release();
  }
});

app.post('/api/simulate-race', async (req, res) => {
  const targetSku = '00124';
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO products (sku, name, category, stock)
       VALUES (?, 'Stainless Hex Flange Bolt M8x30', 'Fasteners', 1)
       ON DUPLICATE KEY UPDATE stock = 1`,
      [targetSku]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    conn.release();
    return res.status(500).json({ error: `Failed to prime race test SKU: ${err.message}` });
  } finally {
    conn.release();
  }

  const port = req.socket.localPort || Number(process.env.PORT || 5000);
  const orderUrl = `http://127.0.0.1:${port}/api/orders`;

  const placeOrder = async (buyerName) => {
    const response = await fetch(orderUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        buyer_name: buyerName,
        sku: targetSku,
        quantity: 1
      })
    });
    const data = await response.json();
    return { statusCode: response.status, ...data };
  };

  try {
    const results = await Promise.all([
      placeOrder('Buyer Alpha (Race Test)'),
      placeOrder('Buyer Beta (Race Test)')
    ]);

    const [stockRows] = await pool.query('SELECT stock FROM products WHERE sku = ?', [targetSku]);
    const finalStock = stockRows[0]?.stock ?? null;

    res.json({
      sku: targetSku,
      initial_stock: 1,
      final_stock: finalStock,
      results
    });
  } catch (err) {
    res.status(500).json({ error: `Race simulation failed: ${err.message}` });
  }
});

function startServer(port = Number(process.env.PORT || 5000)) {
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      resolve(server);
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 5000);
  startServer(port).then(() => {
    console.log(`Inventory Sync API running on http://localhost:${port}`);
  });
}

module.exports = { app, startServer };
