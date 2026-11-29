import type { Dispatch, SetStateAction } from 'react';
import { addStockBatch, applyFefoSale } from '../domain/batchEngine';
import type { AppStateV2, Product } from '../domain/types';
import type {
  BusinessStore,
  Customer,
  ExpenseCategory,
  ExpenseRecord,
  PaymentMethod,
  PurchaseOrder,
  SalesOrder,
  Supplier,
} from '../domain/saasTypes';
import type { createDemoCommerceData } from '../data/demoCommerceData';

type DemoCommerceState = ReturnType<typeof createDemoCommerceData>;
import { saasApi } from '../services/saasApi';
import type { CloudMutationResult } from './useCloudMutation';

interface UseCommerceActionsParams {
  isDemoMode: boolean;
  referenceDate: string;
  activeStore: BusinessStore | null;
  demoState: AppStateV2;
  setDemoState: Dispatch<SetStateAction<AppStateV2>>;
  demoCommerce: DemoCommerceState;
  setDemoCommerce: Dispatch<SetStateAction<DemoCommerceState>>;
  setCloudProducts: Dispatch<SetStateAction<Product[]>>;
  setCloudMovements: Dispatch<SetStateAction<AppStateV2['movements']>>;
  setCloudSuppliers: Dispatch<SetStateAction<Supplier[]>>;
  setCloudCustomers: Dispatch<SetStateAction<Customer[]>>;
  setCloudPurchaseOrders: Dispatch<SetStateAction<PurchaseOrder[]>>;
  setCloudSalesOrders: Dispatch<SetStateAction<SalesOrder[]>>;
  setCloudExpenses: Dispatch<SetStateAction<ExpenseRecord[]>>;
  cloudMutate: <T>(
    fn: () => Promise<T>,
    onSuccess: (result: T) => void,
    successMsg: string,
    errorMsg: string,
  ) => Promise<CloudMutationResult<T>>;
  announce: (msg: string) => void;
}

/**
 * Encapsulates supplier, customer, purchase order, sales order, refund, and expense
 * workflows across both isolated Demo Mode and MongoDB-backed Cloud Mode.
 */
export function useCommerceActions({
  isDemoMode,
  referenceDate,
  activeStore,
  demoState,
  setDemoState,
  demoCommerce,
  setDemoCommerce,
  setCloudProducts,
  setCloudMovements,
  setCloudSuppliers,
  setCloudCustomers,
  setCloudPurchaseOrders,
  setCloudSalesOrders,
  setCloudExpenses,
  cloudMutate,
  announce,
}: UseCommerceActionsParams) {
  const handleUpsertSupplier = async (
    data: Omit<Supplier, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      if (existingId) {
        setDemoCommerce((prev) => ({
          ...prev,
          suppliers: prev.suppliers.map((s) => (s.id === existingId ? { ...s, ...data, updatedAt: now } : s)),
        }));
      } else {
        const sup: Supplier = {
          id: `demo-sup-${Date.now()}`,
          storeId: 'demo',
          ownerUid: 'demo',
          ...data,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        setDemoCommerce((prev) => ({ ...prev, suppliers: [sup, ...prev.suppliers] }));
      }
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateCommerce<{ supplier: Supplier }>(activeStore!.storeId, {
          action: 'upsert-supplier',
          id: existingId,
          supplier: data,
        }),
      (res) =>
        setCloudSuppliers((prev) =>
          existingId ? prev.map((s) => (s.id === existingId ? res.supplier : s)) : [res.supplier, ...prev],
        ),
      existingId ? 'Supplier updated.' : 'Supplier added.',
      'Failed to save supplier.',
    );
  };

  const handleArchiveSupplier = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, archived: true } : s)),
      }));
      return;
    }
    await cloudMutate(
      () => saasApi.mutateCommerce(activeStore!.storeId, { action: 'archive-supplier', id }),
      () => setCloudSuppliers((prev) => prev.filter((s) => s.id !== id)),
      'Supplier archived.',
      'Failed to archive supplier.',
    );
  };

  const handleUpsertCustomer = async (
    data: Omit<Customer, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      if (existingId) {
        setDemoCommerce((prev) => ({
          ...prev,
          customers: prev.customers.map((c) => (c.id === existingId ? { ...c, ...data, updatedAt: now } : c)),
        }));
      } else {
        const cust: Customer = {
          id: `demo-cust-${Date.now()}`,
          storeId: 'demo',
          ownerUid: 'demo',
          ...data,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        setDemoCommerce((prev) => ({ ...prev, customers: [cust, ...prev.customers] }));
      }
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateCommerce<{ customer: Customer }>(activeStore!.storeId, {
          action: 'upsert-customer',
          id: existingId,
          customer: data,
        }),
      (res) =>
        setCloudCustomers((prev) =>
          existingId ? prev.map((c) => (c.id === existingId ? res.customer : c)) : [res.customer, ...prev],
        ),
      existingId ? 'Customer updated.' : 'Customer added.',
      'Failed to save customer.',
    );
  };

  const handleArchiveCustomer = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, archived: true } : c)),
      }));
      return;
    }
    await cloudMutate(
      () => saasApi.mutateCommerce(activeStore!.storeId, { action: 'archive-customer', id }),
      () => setCloudCustomers((prev) => prev.filter((c) => c.id !== id)),
      'Customer archived.',
      'Failed to archive customer.',
    );
  };

  const handleCreatePo = async (payload: {
    supplierId: string;
    expectedDeliveryDate: string;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    status: 'Draft' | 'Ordered';
    items: Array<{ productId: string; orderedQty: number; unitCost: number; expiryDate: string | null }>;
  }) => {
    if (isDemoMode) {
      const sup = demoCommerce.suppliers.find((s) => s.id === payload.supplierId);
      const now = new Date().toISOString();
      const poItems = payload.items.map((i) => {
        const p = demoState.products.find((pr) => pr.id === i.productId)!;
        return { ...i, productName: p.name, sku: p.sku, receivedQty: 0 };
      });
      const total = poItems.reduce((a, i) => a + i.orderedQty * i.unitCost, 0);
      const po: PurchaseOrder = {
        id: `demo-po-${Date.now()}`,
        poNumber: `PO-DEMO-${Date.now().toString().slice(-4)}`,
        storeId: 'demo',
        ownerUid: 'demo',
        supplierId: payload.supplierId,
        supplierName: sup?.name ?? 'Supplier',
        status: payload.status,
        items: poItems,
        subtotal: total,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: total,
        paidAmount: payload.paidAmount,
        outstandingAmount: Math.max(0, total - payload.paidAmount),
        expectedDeliveryDate: payload.expectedDeliveryDate,
        notes: payload.notes,
        receiptKeys: [],
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, purchaseOrders: [po, ...prev.purchaseOrders] }));
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateCommerce<{ purchaseOrder: PurchaseOrder }>(activeStore!.storeId, {
          action: 'create-po',
          po: payload,
        }),
      (res) => {
        setCloudPurchaseOrders((prev) => [res.purchaseOrder, ...prev]);
        announce(`Created ${res.purchaseOrder.poNumber}.`);
      },
      '',
      'Failed to create purchase order.',
    );
  };

  const handleReceivePo = async (payload: {
    poId: string;
    idempotencyKey: string;
    receipts: Array<{ productId: string; receivedQty: number; expiryDate: string | null }>;
  }) => {
    if (isDemoMode) {
      const po = demoCommerce.purchaseOrders.find((p) => p.id === payload.poId);
      if (!po) return;
      for (const rec of payload.receipts) {
        const prod = demoState.products.find((p) => p.id === rec.productId);
        if (!prod) continue;
        const res = addStockBatch(prod, rec.receivedQty, referenceDate, {
          expiryDate: rec.expiryDate,
          supplier: po.supplierName,
          reason: `PO Receipt ${po.poNumber}`,
        });
        if (!res.error) {
          setDemoState((prev) => ({
            ...prev,
            products: prev.products.map((p) => (p.id === prod.id ? res.product : p)),
            movements: [...res.movements, ...prev.movements],
          }));
        }
      }
      setDemoCommerce((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === po.id
            ? {
                ...p,
                status: 'Received',
                items: p.items.map((it) => {
                  const rec = payload.receipts.find((r) => r.productId === it.productId);
                  return rec ? { ...it, receivedQty: it.receivedQty + rec.receivedQty } : it;
                }),
              }
            : p,
        ),
      }));
      announce('Received stock into inventory.');
      return;
    }
    await cloudMutate(
      async () => {
        await saasApi.mutateCommerce(activeStore!.storeId, { action: 'receive-po', ...payload });
        const [inv, comm] = await Promise.all([
          saasApi.getInventory(activeStore!.storeId),
          saasApi.getCommerce(activeStore!.storeId),
        ]);
        return { inv, comm };
      },
      ({ inv, comm }) => {
        setCloudProducts(inv.products);
        setCloudMovements(inv.movements);
        setCloudPurchaseOrders(comm.purchaseOrders);
      },
      'Stock received and batches updated.',
      'Failed to receive purchase order.',
    );
  };

  const handleUpdatePoStatus = async (poId: string, status: 'Ordered' | 'Cancelled') => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) => (p.id === poId ? { ...p, status } : p)),
      }));
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateCommerce<{ purchaseOrder: PurchaseOrder }>(activeStore!.storeId, {
          action: 'update-po-status',
          poId,
          status,
        }),
      (res) =>
        setCloudPurchaseOrders((prev) => prev.map((p) => (p.id === poId ? res.purchaseOrder : p))),
      `Purchase order status updated to ${status}.`,
      'Failed to update purchase order status.',
    );
  };

  const handleCreateSo = async (payload: {
    customerId: string | null;
    customerName: string;
    paymentMethod: PaymentMethod;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    completeImmediately: boolean;
    idempotencyKey: string;
    items: Array<{ productId: string; quantity: number; discountPct: number }>;
  }) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      let subtotal = 0;
      let totalCost = 0;
      const soItems = payload.items.map((i) => {
        const p = demoState.products.find((pr) => pr.id === i.productId)!;
        const unit = p.sellingPrice * (1 - i.discountPct / 100);
        const lineTotal = Math.round(unit * i.quantity * 100) / 100;
        subtotal += lineTotal;
        totalCost += p.costPrice * i.quantity;
        const fefo = applyFefoSale(p, i.quantity, referenceDate, { referenceDate });
        if (fefo.error) throw new Error(`${p.name}: ${fefo.error}`);
        setDemoState((prev) => ({
          ...prev,
          products: prev.products.map((pr) => (pr.id === p.id ? fefo.product : pr)),
          movements: [...fefo.movements, ...prev.movements],
        }));
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity: i.quantity,
          unitPrice: p.sellingPrice,
          discountPct: i.discountPct,
          costPrice: p.costPrice,
          lineTotal,
        };
      });
      const totalAmount = Math.max(0, subtotal - payload.discountAmount);
      const so: SalesOrder = {
        id: `demo-so-${Date.now()}`,
        invoiceNumber: `INV-DEMO-${Date.now().toString().slice(-4)}`,
        storeId: 'demo',
        ownerUid: 'demo',
        customerId: payload.customerId,
        customerName: payload.customerName,
        status: 'Completed',
        paymentMethod: payload.paymentMethod,
        items: soItems,
        subtotal,
        discountAmount: payload.discountAmount,
        taxAmount: 0,
        totalAmount,
        totalCost,
        grossProfit: Math.round((totalAmount - totalCost) * 100) / 100,
        paidAmount: payload.paidAmount,
        outstandingAmount: Math.max(0, totalAmount - payload.paidAmount),
        notes: payload.notes,
        completionIdempotencyKey: payload.idempotencyKey,
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, salesOrders: [so, ...prev.salesOrders] }));
      announce(`Completed ${so.invoiceNumber}.`);
      return;
    }

    await cloudMutate(
      async () => {
        const res = await saasApi.mutateCommerce<{ salesOrder: SalesOrder }>(activeStore!.storeId, {
          action: 'create-so',
          so: payload,
        });
        const inv = await saasApi.getInventory(activeStore!.storeId);
        return { salesOrder: res.salesOrder, inv };
      },
      ({ salesOrder, inv }) => {
        setCloudProducts(inv.products);
        setCloudMovements(inv.movements);
        setCloudSalesOrders((prev) => [salesOrder, ...prev]);
        announce(`Completed ${salesOrder.invoiceNumber}.`);
      },
      '',
      'Failed to create sales order.',
    );
  };

  const handleRefundSo = async (soId: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        salesOrders: prev.salesOrders.map((o) => (o.id === soId ? { ...o, status: 'Refunded' } : o)),
      }));
      return;
    }
    await cloudMutate(
      async () => {
        await saasApi.mutateCommerce(activeStore!.storeId, { action: 'refund-so', soId });
        const [inv, comm] = await Promise.all([
          saasApi.getInventory(activeStore!.storeId),
          saasApi.getCommerce(activeStore!.storeId),
        ]);
        return { inv, comm };
      },
      ({ inv, comm }) => {
        setCloudProducts(inv.products);
        setCloudMovements(inv.movements);
        setCloudSalesOrders(comm.salesOrders);
      },
      'Order refunded and inventory restored.',
      'Failed to process refund.',
    );
  };

  const handleUpsertExpense = async (
    data: { category: ExpenseCategory; amount: number; date: string; description: string },
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      const exp: ExpenseRecord = {
        id: existingId ?? `demo-exp-${Date.now()}`,
        storeId: 'demo',
        ownerUid: 'demo',
        ...data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }));
      return;
    }
    await cloudMutate(
      () =>
        saasApi.mutateCommerce<{ expense: ExpenseRecord }>(activeStore!.storeId, {
          action: 'upsert-expense',
          id: existingId,
          expense: data,
        }),
      (res) =>
        setCloudExpenses((prev) =>
          existingId ? prev.map((e) => (e.id === existingId ? res.expense : e)) : [res.expense, ...prev],
        ),
      existingId ? 'Expense updated.' : 'Expense recorded.',
      'Failed to save expense.',
    );
  };

  const handleArchiveExpense = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
      }));
      return;
    }
    await cloudMutate(
      () => saasApi.mutateCommerce(activeStore!.storeId, { action: 'archive-expense', id }),
      () => setCloudExpenses((prev) => prev.filter((e) => e.id !== id)),
      'Expense archived.',
      'Failed to archive expense.',
    );
  };

  return {
    handleUpsertSupplier,
    handleArchiveSupplier,
    handleUpsertCustomer,
    handleArchiveCustomer,
    handleCreatePo,
    handleReceivePo,
    handleUpdatePoStatus,
    handleCreateSo,
    handleRefundSo,
    handleUpsertExpense,
    handleArchiveExpense,
  };
}
