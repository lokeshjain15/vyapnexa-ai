import { useEffect, useState } from 'react';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type Product,
  type ProductCategory,
  type ProductUnit,
} from '../../domain/types';
import { hasDuplicateSku, productFormSchema } from '../../domain/validation';
import { Modal } from '../ui/Modal';

export interface ProductFormValues {
  name: string;
  sku: string;
  category: ProductCategory;
  quantity: number;
  unit: ProductUnit;
  costPrice: number;
  sellingPrice: number;
  minStockThreshold: number;
  isPerishable: boolean;
  expiryDate: string | null;
  supplier?: string;
}

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  existingProducts: Product[];
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => void;
}

export function ProductFormModal({
  open,
  editingProduct,
  existingProducts,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Groceries');
  const [quantity, setQuantity] = useState('10');
  const [unit, setUnit] = useState<ProductUnit>('pcs');
  const [costPrice, setCostPrice] = useState('50');
  const [sellingPrice, setSellingPrice] = useState('70');
  const [minStockThreshold, setMinStockThreshold] = useState('5');
  const [isPerishable, setIsPerishable] = useState(true);
  const [expiryDate, setExpiryDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setSku(editingProduct.sku);
      setCategory(editingProduct.category);
      setQuantity(String(editingProduct.quantity));
      setUnit(editingProduct.unit);
      setCostPrice(String(editingProduct.costPrice));
      setSellingPrice(String(editingProduct.sellingPrice));
      setMinStockThreshold(String(editingProduct.minStockThreshold));
      setIsPerishable(editingProduct.isPerishable);
      setExpiryDate(editingProduct.expiryDate ?? '');
    } else {
      setName('');
      setSku('');
      setCategory('Groceries');
      setQuantity('10');
      setUnit('pcs');
      setCostPrice('50');
      setSellingPrice('70');
      setMinStockThreshold('5');
      setIsPerishable(false);
      setExpiryDate('');
    }
    setErrors({});
  }, [open, editingProduct]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = {
      name,
      sku,
      category,
      quantity: Number(quantity),
      unit,
      costPrice: Number(costPrice),
      sellingPrice: Number(sellingPrice),
      minStockThreshold: Number(minStockThreshold),
      isPerishable,
      expiryDate: isPerishable ? expiryDate || null : null,
    };

    const nextErrors: Record<string, string> = {};
    if (hasDuplicateSku(existingProducts, sku, editingProduct?.id)) {
      nextErrors.sku = 'Another product already uses this SKU.';
    }

    const parsed = productFormSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
    }

    if (Object.keys(nextErrors).length > 0 || !parsed.success) {
      setErrors(nextErrors);
      return;
    }

    onSubmit(parsed.data);
  };

  return (
    <Modal
      open={open}
      title={editingProduct ? `Edit ${editingProduct.name}` : 'Add New Product'}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-name" className="block text-sm font-medium text-slate-800">
              Product Name *
            </label>
            <input
              id="prod-name"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'prod-name-err' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g., Organic Milk 500ml"
            />
            {errors.name && (
              <p id="prod-name-err" className="mt-1 text-xs font-medium text-rose-700">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="prod-sku" className="block text-sm font-medium text-slate-800">
              SKU Code *
            </label>
            <input
              id="prod-sku"
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
              aria-invalid={Boolean(errors.sku)}
              aria-describedby={errors.sku ? 'prod-sku-err' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              placeholder="e.g., DRY-MLK-500"
            />
            {errors.sku && (
              <p id="prod-sku-err" className="mt-1 text-xs font-medium text-rose-700">
                {errors.sku}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="prod-category" className="block text-sm font-medium text-slate-800">
              Category
            </label>
            <select
              id="prod-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="prod-qty" className="block text-sm font-medium text-slate-800">
                Quantity *
              </label>
              <input
                id="prod-qty"
                type="number"
                min="0"
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                aria-invalid={Boolean(errors.quantity)}
                aria-describedby={errors.quantity ? 'prod-qty-err' : undefined}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.quantity && (
                <p id="prod-qty-err" className="mt-1 text-xs font-medium text-rose-700">
                  {errors.quantity}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prod-unit" className="block text-sm font-medium text-slate-800">
                Unit
              </label>
              <select
                id="prod-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {PRODUCT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prod-cost" className="block text-sm font-medium text-slate-800">
              Cost Price *
            </label>
            <input
              id="prod-cost"
              type="number"
              min="0.01"
              step="any"
              required
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              aria-invalid={Boolean(errors.costPrice)}
              aria-describedby={errors.costPrice ? 'prod-cost-err' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.costPrice && (
              <p id="prod-cost-err" className="mt-1 text-xs font-medium text-rose-700">
                {errors.costPrice}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="prod-price" className="block text-sm font-medium text-slate-800">
              Selling Price *
            </label>
            <input
              id="prod-price"
              type="number"
              min="0.01"
              step="any"
              required
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              aria-invalid={Boolean(errors.sellingPrice)}
              aria-describedby={errors.sellingPrice ? 'prod-price-err' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.sellingPrice && (
              <p id="prod-price-err" className="mt-1 text-xs font-medium text-rose-700">
                {errors.sellingPrice}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="prod-min" className="block text-sm font-medium text-slate-800">
              Minimum Stock Threshold *
            </label>
            <input
              id="prod-min"
              type="number"
              min="0"
              step="any"
              required
              value={minStockThreshold}
              onChange={(e) => setMinStockThreshold(e.target.value)}
              aria-invalid={Boolean(errors.minStockThreshold)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={isPerishable}
                onChange={(e) => {
                  setIsPerishable(e.target.checked);
                  if (!e.target.checked) setExpiryDate('');
                }}
                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
              />
              Perishable product (tracks expiry date)
            </label>
          </div>
        </div>

        {isPerishable && (
          <div>
            <label htmlFor="prod-expiry" className="block text-sm font-medium text-slate-800">
              Expiry Date *
            </label>
            <input
              id="prod-expiry"
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              aria-invalid={Boolean(errors.expiryDate)}
              aria-describedby={errors.expiryDate ? 'prod-expiry-err' : undefined}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm sm:max-w-xs"
            />
            {errors.expiryDate && (
              <p id="prod-expiry-err" className="mt-1 text-xs font-medium text-rose-700">
                {errors.expiryDate}
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            {editingProduct ? 'Save Changes' : 'Add Product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
