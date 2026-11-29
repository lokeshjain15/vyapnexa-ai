import type { Dispatch, SetStateAction } from 'react';
import {
  addStockBatch,
  applyDamagedOrExpiredWriteOff,
  applyFefoSale,
} from '../domain/batchEngine';
import type { AppStateV2, CampaignRecord, Product } from '../domain/types';
import type { BusinessStore } from '../domain/saasTypes';
import { saasApi } from '../services/saasApi';
import type { ProductFormValues } from '../components/inventory/ProductFormModal';
import type { StockActionPayload } from '../components/inventory/StockActionModal';
import type { CloudMutationResult } from './useCloudMutation';

interface UseInventoryActionsParams {
  isDemoMode: boolean;
  referenceDate: string;
  activeStore: BusinessStore | null;
  demoState: AppStateV2;
  setDemoState: Dispatch<SetStateAction<AppStateV2>>;
  products: Product[];
  setCloudProducts: Dispatch<SetStateAction<Product[]>>;
  setCloudMovements: Dispatch<SetStateAction<AppStateV2['movements']>>;
  setCloudCampaigns: Dispatch<SetStateAction<CampaignRecord[]>>;
  cloudMutate: <T>(
    fn: () => Promise<T>,
    onSuccess: (result: T) => void,
    successMsg: string,
    errorMsg: string,
  ) => Promise<CloudMutationResult<T>>;
  announce: (msg: string) => void;
}

/**
 * Encapsulates inventory CRUD, FEFO stock actions, CSV import, and campaign persistence
 * across both isolated Demo Mode and MongoDB-backed Cloud Mode.
 */
export function useInventoryActions({
  isDemoMode,
  referenceDate,
  activeStore,
  demoState,
  setDemoState,
  products,
  setCloudProducts,
  setCloudMovements,
  setCloudCampaigns,
  cloudMutate,
  announce,
}: UseInventoryActionsParams) {
  const handleAddProduct = async (values: ProductFormValues) => {
    if (isDemoMode) {
      const id = `prod-${Date.now()}`;
      const newProduct: Product = {
        id,
        ...values,
        lastSaleDate: null,
        salesHistory: [],
        batches: [
          {
            id: `${id}-b1`,
            productId: id,
            quantity: values.quantity,
            purchaseDate: referenceDate,
            expiryDate: values.isPerishable ? values.expiryDate : null,
            costPrice: values.costPrice,
            sellingPrice: values.sellingPrice,
            supplier: values.supplier,
          },
        ],
        createdAt: referenceDate,
        isDemo: false,
      };
      setDemoState((prev) => ({
        ...prev,
        products: [newProduct, ...prev.products],
        movements: [
          {
            id: `mov-${Date.now()}`,
            timestamp: new Date().toISOString(),
            date: referenceDate,
            productId: id,
            productName: values.name,
            batchId: `${id}-b1`,
            movementType: 'STOCK_RECEIVED',
            quantityDelta: values.quantity,
            unit: values.unit,
            reason: 'Initial stock added',
            costImpact: Math.round(values.quantity * values.costPrice * 100) / 100,
          },
          ...prev.movements,
        ],
      }));
      announce(`Added ${values.name} to demo inventory.`);
      return;
    }

    await cloudMutate(
      () =>
        saasApi.mutateInventory<{ product: Product; movement: AppStateV2['movements'][number] }>(
          activeStore!.storeId,
          { action: 'create-product', product: values },
        ),
      (res) => {
        setCloudProducts((prev) => [res.product, ...prev]);
        setCloudMovements((prev) => [res.movement, ...prev]);
      },
      `Added ${values.name} to cloud inventory.`,
      `Failed to add ${values.name}.`,
    );
  };

  const handleEditProduct = async (productId: string, values: ProductFormValues) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? {
                ...p,
                ...values,
                batches:
                  p.batches.length <= 1
                    ? [
                        {
                          id: p.batches[0]?.id ?? `${p.id}-b1`,
                          productId: p.id,
                          quantity: values.quantity,
                          purchaseDate: p.batches[0]?.purchaseDate ?? p.createdAt,
                          expiryDate: values.isPerishable ? values.expiryDate : null,
                          costPrice: values.costPrice,
                          sellingPrice: values.sellingPrice,
                          supplier: values.supplier,
                        },
                      ]
                    : p.batches,
              }
            : p,
        ),
      }));
      announce(`Updated ${values.name}.`);
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateInventory<{ product: Product }>(activeStore!.storeId, {
          action: 'update-product',
          productId,
          product: values,
        }),
      (res) => setCloudProducts((prev) => prev.map((p) => (p.id === productId ? res.product : p))),
      `Updated ${values.name}.`,
      `Failed to update ${values.name}.`,
    );
  };

  const handleDeleteProduct = async (productId: string) => {
    const target = products.find((p) => p.id === productId);
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      if (target) announce(`Deleted ${target.name} from inventory.`);
      return;
    }
    await cloudMutate(
      () => saasApi.mutateInventory(activeStore!.storeId, { action: 'delete-product', productId }),
      () => setCloudProducts((prev) => prev.filter((p) => p.id !== productId)),
      target ? `Deleted ${target.name} from cloud inventory.` : 'Product deleted.',
      'Failed to delete product.',
    );
  };

  const handleStockAction = async (payload: StockActionPayload) => {
    if (isDemoMode) {
      const target = demoState.products.find((p) => p.id === payload.productId);
      if (!target) return;
      const result =
        payload.mode === 'restock'
          ? addStockBatch(target, payload.qty, payload.date, {
              expiryDate: payload.expiryDate,
              supplier: payload.supplier,
              reason: payload.reason,
            })
          : payload.mode === 'sale'
            ? applyFefoSale(target, payload.qty, payload.date, {
                isClearance: payload.isClearance,
                reason: payload.reason,
                referenceDate,
              })
            : applyDamagedOrExpiredWriteOff(
                target,
                payload.qty,
                payload.date,
                payload.mode === 'expired_writeoff' ? 'EXPIRED_WRITEOFF' : 'DAMAGED',
                payload.reason,
              );
      if (result.error) {
        announce(result.error);
        return;
      }
      setDemoState((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === target.id ? result.product : p)),
        movements: [...result.movements, ...prev.movements],
      }));
      announce('Stock updated.');
      return;
    }

    await cloudMutate(
      () =>
        saasApi.mutateInventory<{ product: Product; movements: AppStateV2['movements'] }>(
          activeStore!.storeId,
          { action: 'stock-action', ...payload },
        ),
      (res) => {
        setCloudProducts((prev) => prev.map((p) => (p.id === payload.productId ? res.product : p)));
        setCloudMovements((prev) => [...res.movements, ...prev]);
      },
      'Stock mutation saved to MongoDB.',
      'Failed to save stock update.',
    );
  };

  const handleImportProducts = async (imported: Product[]) => {
    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, products: [...imported, ...prev.products] }));
      announce(`Imported ${imported.length} products.`);
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateInventory<{ importedCount: number; products: Product[] }>(
          activeStore!.storeId,
          { action: 'import-csv', products: imported },
        ),
      (res) => setCloudProducts((prev) => [...res.products, ...prev]),
      `Imported ${imported.length} products to MongoDB.`,
      'Failed to import products.',
    );
  };

  const handleSaveCampaign = async (campaign: CampaignRecord) => {
    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, campaigns: [campaign, ...prev.campaigns] }));
      return;
    }
    await cloudMutate(
      () => saasApi.mutateInventory(activeStore!.storeId, { action: 'save-campaign', campaign }),
      () => setCloudCampaigns((prev) => [campaign, ...prev]),
      'Saved promotional campaign to MongoDB.',
      'Failed to save promotional campaign.',
    );
  };

  return {
    handleAddProduct,
    handleEditProduct,
    handleDeleteProduct,
    handleStockAction,
    handleImportProducts,
    handleSaveCampaign,
  };
}
