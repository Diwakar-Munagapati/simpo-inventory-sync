const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.resolve(__dirname, '..', 'sample_data');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'legacy_inventory_500.csv');

const CATEGORIES = [
  'Fasteners',
  'Power Tools',
  'Plumbing',
  'Electrical',
  'Hand Tools',
  'Safety Gear',
  'Bearings & Motion',
  'Adhesives & Sealants'
];

const ITEM_ADJECTIVES = [
  'Hex', 'Stainless', 'Heavy-Duty', 'Galvanized', 'Brass',
  'Carbon Steel', 'Insulated', 'Precision', 'Industrial', 'Zinc-Plated'
];

const ITEM_NOUNS = [
  'Flange Bolt', 'Lock Nut', 'Socket Wrench', 'Ball Bearing', 'Ball Valve',
  'Toggle Clamp', 'Crimping Tool', 'Conduit Elbow', 'Torque Driver', 'Anchor Sleeve',
  'Check Valve', 'Terminal Block', 'Thrust Washer', 'Pipe Coupling', 'Drill Chuck'
];

const SIZES = ['M6', 'M8', 'M10', 'M12', '1/4"', '3/8"', '1/2"', '3/4"', '10mm', '25mm'];

const WORD_QUANTITIES = [
  'zero', 'one', 'two', 'three', 'four', 'five',
  'six', 'seven', 'eight', 'nine', 'ten',
  'twelve', 'fifteen', 'twenty', 'twenty-five', 'thirty'
];

const UNIT_SUFFIXES = ['pcs', 'units', 'ea', 'boxes', 'PCS'];
const BAD_QUANTITIES = ['TBD', 'broken', 'N/A', 'unknown', 'pending', 'out-of-count', ''];

function csvEscape(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildItemName(index) {
  const adj = ITEM_ADJECTIVES[index % ITEM_ADJECTIVES.length];
  const noun = ITEM_NOUNS[(index * 3) % ITEM_NOUNS.length];
  const size = SIZES[(index * 7) % SIZES.length];
  return `${adj} ${noun} ${size}`;
}

function generateRows() {
  const cleanRows = [];
  const messyRows = [];
  const duplicateRows = [];
  const rejectedRows = [];

  // Leading-zero distinct SKU pairs to prove VARCHAR preservation (never parseInt)
  cleanRows.push({
    sku: '00124',
    name: 'Stainless Hex Flange Bolt M8x30',
    category: 'Fasteners',
    stock: '18'
  });
  cleanRows.push({
    sku: '124',
    name: 'Heavy-Duty Toggle Clamp 3/8"',
    category: 'Hand Tools',
    stock: '42'
  });
  cleanRows.push({
    sku: '00208',
    name: 'Precision Ball Bearing 10mm',
    category: 'Bearings & Motion',
    stock: '65'
  });
  cleanRows.push({
    sku: '208',
    name: 'Brass Ball Valve 1/2"',
    category: 'Plumbing',
    stock: '27'
  });

  // Remaining 296 clean rows (total 300 clean rows)
  for (let i = 1; i <= 296; i++) {
    const sku = `HW-${1000 + i}`;
    const stock = ((i * 13 + 7) % 120); // includes 0 occasionally
    cleanRows.push({
      sku,
      name: buildItemName(i),
      category: CATEGORIES[i % CATEGORIES.length],
      stock: String(stock)
    });
  }

  // 80 messy-but-fixable rows
  for (let i = 1; i <= 80; i++) {
    const baseSku = `HW-${2000 + i}`;
    const name = buildItemName(300 + i);
    const baseCategory = CATEGORIES[(i + 2) % CATEGORIES.length];
    let sku = baseSku;
    let category = baseCategory;
    let stock;

    const mode = i % 5;
    if (mode === 0) {
      // Quantity with unit suffix + extra spaces
      const qty = (i % 25) + 1;
      const unit = UNIT_SUFFIXES[i % UNIT_SUFFIXES.length];
      stock = ` ${qty} ${unit} `;
    } else if (mode === 1) {
      // Word quantity
      stock = WORD_QUANTITIES[i % WORD_QUANTITIES.length];
    } else if (mode === 2) {
      // Extra spaces around SKU and quantity
      sku = `  ${baseSku} `;
      stock = ` ${(i % 30) + 2} `;
    } else if (mode === 3) {
      // Blank category -> defaults to General Hardware
      category = i % 2 === 0 ? '' : '   ';
      stock = String((i % 40) + 1);
    } else {
      // Both messy SKU spacing + unit suffix + blank category
      sku = ` ${baseSku}  `;
      category = '';
      stock = `${(i % 18) + 3} pcs`;
    }

    messyRows.push({ sku, name, category, stock });
  }

  // Build pool of valid primary SKUs to duplicate (exclude 00124 and 124 so demo numbers stay predictable,
  // or keep 00208/208 separate; duplicate HW-1001..HW-1070)
  for (let i = 1; i <= 70; i++) {
    const targetSku = `HW-${1000 + i}`;
    const name = buildItemName(i);
    const category = CATEGORIES[i % CATEGORIES.length];
    let sku = targetSku;
    let stock;

    if (i % 4 === 0) {
      // Duplicate row that ALSO has messy quantity ("5 pcs", "ten", etc.)
      stock = `${(i % 12) + 2} pcs`;
    } else if (i % 4 === 1) {
      // Duplicate row with leading/trailing spaces on SKU
      sku = ` ${targetSku} `;
      stock = String((i % 15) + 1);
    } else if (i % 4 === 2) {
      // Duplicate row with word quantity
      stock = i % 2 === 0 ? 'five' : 'ten';
    } else {
      // Clean duplicate row
      stock = String((i % 20) + 1);
    }

    duplicateRows.push({ sku, name, category, stock });
  }

  // 50 bad/rejected rows
  for (let i = 1; i <= 50; i++) {
    const mode = i % 3;
    if (mode === 0) {
      // Missing / blank SKU
      rejectedRows.push({
        sku: i % 2 === 0 ? '' : '   ',
        name: buildItemName(500 + i),
        category: CATEGORIES[i % CATEGORIES.length],
        stock: String((i % 10) + 1)
      });
    } else if (mode === 1) {
      // Negative stock
      rejectedRows.push({
        sku: `HW-BAD-${900 + i}`,
        name: buildItemName(500 + i),
        category: CATEGORIES[i % CATEGORIES.length],
        stock: `-${(i % 15) + 1}`
      });
    } else {
      // Unparseable quantity
      rejectedRows.push({
        sku: `HW-BAD-${900 + i}`,
        name: buildItemName(500 + i),
        category: CATEGORIES[i % CATEGORIES.length],
        stock: BAD_QUANTITIES[i % BAD_QUANTITIES.length]
      });
    }
  }

  // Combine in an order where all 300 clean + 80 messy primary rows appear BEFORE the 70 duplicates,
  // while sprinkling rejected rows throughout so the CSV looks realistically messy.
  const firstWave = [];
  const rejectedFirst = rejectedRows.slice(0, 25);
  const rejectedSecond = rejectedRows.slice(25);

  // Interleave clean, messy, and first half of rejected rows deterministically
  let ci = 0;
  let mi = 0;
  let ri = 0;
  while (ci < cleanRows.length || mi < messyRows.length || ri < rejectedFirst.length) {
    for (let k = 0; k < 4 && ci < cleanRows.length; k++) firstWave.push(cleanRows[ci++]);
    if (mi < messyRows.length) firstWave.push(messyRows[mi++]);
    if (ri < rejectedFirst.length && (ci + mi) % 15 === 0) firstWave.push(rejectedFirst[ri++]);
  }
  while (ri < rejectedFirst.length) firstWave.push(rejectedFirst[ri++]);

  // Second wave: duplicates + remaining rejected rows interleaved
  const secondWave = [];
  let di = 0;
  let r2i = 0;
  while (di < duplicateRows.length || r2i < rejectedSecond.length) {
    for (let k = 0; k < 3 && di < duplicateRows.length; k++) secondWave.push(duplicateRows[di++]);
    if (r2i < rejectedSecond.length) secondWave.push(rejectedSecond[r2i++]);
  }

  const allRows = [...firstWave, ...secondWave];
  if (allRows.length !== 500) {
    throw new Error(`Expected 500 rows, generated ${allRows.length}`);
  }

  return allRows;
}

function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const rows = generateRows();
  const header = 'sku,name,category,stock';
  const lines = rows.map((row) =>
    [
      csvEscape(row.sku),
      csvEscape(row.name),
      csvEscape(row.category),
      csvEscape(row.stock)
    ].join(',')
  );

  fs.writeFileSync(OUTPUT_FILE, [header, ...lines].join('\n') + '\n', 'utf8');
  console.log(`Generated ${rows.length} rows at ${OUTPUT_FILE}`);
}

main();
