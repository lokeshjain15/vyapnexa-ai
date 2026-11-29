import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, XCircle } from 'lucide-react';
import {
  parseAndValidateCsvImport,
  type CsvImportPreview,
} from '../../domain/csvUtils';
import type { Product } from '../../domain/types';
import { Modal } from '../ui/Modal';

interface CsvImportModalProps {
  open: boolean;
  existingProducts: Product[];
  onClose: () => void;
  onImportProducts: (products: Product[]) => void;
}

const SAMPLE_CSV = `name,sku,category,quantity,unit,costPrice,sellingPrice,minStockThreshold,isPerishable,expiryDate
Organic Poha (1kg),GRC-PHA-1KG,Groceries,16,packs,48,68,6,false,
Fresh Curd Cup (200g),DRY-CRD-200,Dairy & Bakery,12,boxes,22,32,5,true,2026-12-03`;

export function CsvImportModal({
  open,
  existingProducts,
  onClose,
  onImportProducts,
}: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<CsvImportPreview | null>(null);

  const handleValidate = (text: string) => {
    setCsvText(text);
    if (!text.trim()) {
      setPreview(null);
      return;
    }
    setPreview(parseAndValidateCsvImport(text, existingProducts));
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleValidate(text);
  };

  const handleConfirmImport = () => {
    if (!preview || preview.validRows.length === 0) return;
    const toImport = preview.validRows
      .map((r) => r.product)
      .filter((p): p is Product => Boolean(p));
    onImportProducts(toImport);
    setCsvText('');
    setPreview(null);
    onClose();
  };

  return (
    <Modal open={open} title="Import Inventory from CSV" onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          Upload or paste CSV rows. Every row is validated against product schemas and checked for duplicate SKUs before importing.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-800/30 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Choose CSV File</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => handleValidate(SAMPLE_CSV)}
            className="text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline"
          >
            Load sample CSV template
          </button>
        </div>

        <div>
          <label htmlFor="csv-paste-area" className="block text-xs font-medium text-slate-700">
            Or paste CSV content directly
          </label>
          <textarea
            id="csv-paste-area"
            rows={5}
            value={csvText}
            onChange={(e) => handleValidate(e.target.value)}
            placeholder="name,sku,category,quantity,unit,costPrice,sellingPrice,minStockThreshold,isPerishable,expiryDate"
            className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 font-mono text-xs"
          />
        </div>

        {preview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            {preview.headerError ? (
              <p className="font-semibold text-rose-700">{preview.headerError}</p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-4 font-semibold">
                  <span className="inline-flex items-center gap-1 text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {preview.validRows.length} valid row(s)
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-700">
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    {preview.invalidRows.length} invalid row(s)
                  </span>
                </div>

                {preview.invalidRows.length > 0 && (
                  <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-900">
                    {preview.invalidRows.map((row) => (
                      <li key={row.rowNumber}>
                        Row {row.rowNumber} ({row.rawSku || 'no SKU'}): {row.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview || preview.validRows.length === 0}
            onClick={handleConfirmImport}
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import {preview?.validRows.length ?? 0} Valid Product(s)
          </button>
        </div>
      </div>
    </Modal>
  );
}
