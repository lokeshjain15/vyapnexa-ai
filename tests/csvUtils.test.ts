import { describe, expect, it } from 'vitest';
import {
  exportProductsToCsv,
  parseAndValidateCsvImport,
  sanitizeCsvCell,
} from '../src/domain/csvUtils';
import type { Product } from '../src/domain/types';

describe('CSV Import Validation & Export Security', () => {
  const sampleExisting: Product[] = [
    {
      id: 'ex-1',
      name: 'Existing Rice',
      sku: 'GRC-RICE-1',
      category: 'Groceries',
      quantity: 10,
      unit: 'packs',
      costPrice: 100,
      sellingPrice: 130,
      minStockThreshold: 4,
      isPerishable: false,
      expiryDate: null,
      lastSaleDate: null,
      salesHistory: [],
      createdAt: '2026-11-01',
    },
  ];

  it('neutralizes formula injection characters on CSV export', () => {
    expect(sanitizeCsvCell('=cmd|calc!A0')).toBe("'=cmd|calc!A0");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    const dangerous: Product = {
      ...sampleExisting[0]!,
      name: '=HYPERLINK("http://evil.example","Click")',
      sku: '+1+1',
    };
    const csv = exportProductsToCsv([dangerous]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+1+1");
  });

  it('validates CSV rows and rejects duplicates, negative quantities, and invalid categories', () => {
    const csvInput = [
      'name,sku,category,quantity,unit,costPrice,sellingPrice,minStockThreshold,isPerishable,expiryDate',
      'Fresh Poha,GRC-POHA-1,Groceries,12,packs,40,55,4,false,',
      'Dup Item,GRC-RICE-1,Groceries,5,packs,40,55,4,false,',
      'Bad Qty,GRC-BAD-1,Groceries,-3,packs,40,55,4,false,',
      'Bad Cat,GRC-CAT-1,UnknownCat,5,packs,40,55,4,false,',
    ].join('\n');

    const preview = parseAndValidateCsvImport(csvInput, sampleExisting, '2026-11-29');
    expect(preview.totalRows).toBe(4);
    expect(preview.validRows).toHaveLength(1);
    expect(preview.validRows[0]?.product?.sku).toBe('GRC-POHA-1');
    expect(preview.invalidRows).toHaveLength(3);
  });
});
