import { getTodayISO } from './dateUtils.js';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type Product,
  type ProductCategory,
  type ProductUnit,
} from './types.js';
import { hasDuplicateSku, productFormSchema } from './validation.js';

const CSV_HEADERS = [
  'name',
  'sku',
  'category',
  'quantity',
  'unit',
  'costPrice',
  'sellingPrice',
  'minStockThreshold',
  'isPerishable',
  'expiryDate',
  'lastSaleDate',
] as const;

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE attacks)
 * by prefixing potentially executable leading characters with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = FORMULA_TRIGGER_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportProductsToCsv(products: Product[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')];
  for (const p of products) {
    const row = [
      p.name,
      p.sku,
      p.category,
      p.quantity,
      p.unit,
      p.costPrice,
      p.sellingPrice,
      p.minStockThreshold,
      p.isPerishable ? 'true' : 'false',
      p.expiryDate ?? '',
      p.lastSaleDate ?? '',
    ].map(sanitizeCsvCell);
    lines.push(row.join(','));
  }
  return lines.join('\r\n');
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface CsvRowPreview {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  product?: Product;
  rawName: string;
  rawSku: string;
}

export interface CsvImportPreview {
  totalRows: number;
  validRows: CsvRowPreview[];
  invalidRows: CsvRowPreview[];
  headerError?: string;
}

const MAX_CSV_BYTES = 512 * 1024;
const MAX_CSV_ROWS = 500;

export function parseAndValidateCsvImport(
  csvText: string,
  existingProducts: Product[],
  referenceDate: string = getTodayISO(),
): CsvImportPreview {
  if (csvText.length > MAX_CSV_BYTES) {
    return {
      totalRows: 0,
      validRows: [],
      invalidRows: [],
      headerError: 'CSV file exceeds 512 KB limit.',
    };
  }

  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      invalidRows: [],
      headerError: 'CSV must include a header row and at least one product row.',
    };
  }

  if (lines.length - 1 > MAX_CSV_ROWS) {
    return {
      totalRows: 0,
      validRows: [],
      invalidRows: [],
      headerError: `CSV exceeds maximum of ${MAX_CSV_ROWS} rows per import.`,
    };
  }

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const requiredCols = ['name', 'sku', 'category', 'quantity', 'unit', 'costprice', 'sellingprice'];
  const missingCols = requiredCols.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    return {
      totalRows: 0,
      validRows: [],
      invalidRows: [],
      headerError: `Missing required columns: ${missingCols.join(', ')}`,
    };
  }

  const colIndex = (name: string) => headers.indexOf(name.toLowerCase());
  const seenSkus = new Set<string>();
  const validRows: CsvRowPreview[] = [];
  const invalidRows: CsvRowPreview[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]!);
    const get = (col: string) => {
      const idx = colIndex(col);
      return idx >= 0 ? (cells[idx] ?? '').trim() : '';
    };

    const rawName = get('name').replace(/^'/, '');
    const rawSku = get('sku').replace(/^'/, '');
    const rawCategory = get('category') as ProductCategory;
    const rawUnit = (get('unit') || 'pcs') as ProductUnit;
    const quantity = Number(get('quantity'));
    const costPrice = Number(get('costPrice'));
    const sellingPrice = Number(get('sellingPrice'));
    const minStockThreshold = get('minStockThreshold') !== '' ? Number(get('minStockThreshold')) : 5;
    const perishableStr = get('isPerishable').toLowerCase();
    const rawExpiry = get('expiryDate');
    const rawLastSale = get('lastSaleDate');

    const isPerishable =
      perishableStr === 'true' ||
      perishableStr === 'yes' ||
      perishableStr === '1' ||
      (perishableStr === '' && rawExpiry !== '');

    const errors: string[] = [];
    if (!PRODUCT_CATEGORIES.includes(rawCategory)) {
      errors.push(`Unsupported category "${rawCategory}"`);
    }
    if (!PRODUCT_UNITS.includes(rawUnit)) {
      errors.push(`Unsupported unit "${rawUnit}"`);
    }

    const normalizedSku = rawSku.toLowerCase();
    if (hasDuplicateSku(existingProducts, rawSku) || seenSkus.has(normalizedSku)) {
      errors.push(`Duplicate SKU "${rawSku}"`);
    }

    const parsed = productFormSchema.safeParse({
      name: rawName,
      sku: rawSku,
      category: PRODUCT_CATEGORIES.includes(rawCategory) ? rawCategory : 'Groceries',
      quantity,
      unit: PRODUCT_UNITS.includes(rawUnit) ? rawUnit : 'pcs',
      costPrice,
      sellingPrice,
      minStockThreshold,
      isPerishable,
      expiryDate: isPerishable ? rawExpiry || null : null,
    });

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(issue.message);
      }
    }

    if (errors.length > 0 || !parsed.success) {
      invalidRows.push({
        rowNumber: i + 1,
        valid: false,
        errors,
        rawName,
        rawSku,
      });
    } else {
      seenSkus.add(normalizedSku);
      const validLastSale =
        rawLastSale && /^\d{4}-\d{2}-\d{2}$/.test(rawLastSale) ? rawLastSale : null;

      const id = `imp-${Date.now()}-${i}`;
      validRows.push({
        rowNumber: i + 1,
        valid: true,
        errors: [],
        rawName: parsed.data.name,
        rawSku: parsed.data.sku,
        product: {
          id,
          ...parsed.data,
          lastSaleDate: validLastSale,
          salesHistory: [],
          batches: [
            {
              id: `${id}-b1`,
              productId: id,
              quantity: parsed.data.quantity,
              purchaseDate: referenceDate,
              expiryDate: parsed.data.isPerishable ? parsed.data.expiryDate : null,
              costPrice: parsed.data.costPrice,
              sellingPrice: parsed.data.sellingPrice,
            },
          ],
          createdAt: referenceDate,
          isDemo: false,
        },
      });
    }
  }

  return {
    totalRows: lines.length - 1,
    validRows,
    invalidRows,
  };
}
