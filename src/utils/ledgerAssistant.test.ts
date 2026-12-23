import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOrderSuggestions,
  computePartyAnalysis,
  computeSlowPaymentAlerts,
} from './ledgerAssistant';
import { createInitialDatabase } from './seedData';
import type { ABMSDatabase } from '../types/abms';

test('Ledger Assistant Party Analysis & Slow Payment Alerts match Ahmed Traders example', () => {
  const base = createInitialDatabase();
  const refDate = new Date(2026, 11, 22); // 22.12.2026

  const db: ABMSDatabase = {
    ...base,
    parties: [
      {
        id: 'cust_ahmed',
        type: 'customer',
        name: 'Ahmed Traders',
        phone: '03001112233',
        city: 'Karachi',
        openingBalance: 0,
      },
      {
        id: 'cust_fast',
        type: 'customer',
        name: 'Fast Gems',
        phone: '03002223344',
        city: 'Lahore',
        openingBalance: 0,
      },
      {
        id: 'cust_avg',
        type: 'customer',
        name: 'Average Jewelers',
        phone: '03003334455',
        city: 'Multan',
        openingBalance: 0,
      },
    ],
    sales: [
      {
        ...base.sales[0],
        id: 's_ahmed',
        invoiceNo: 'NA-2001',
        date: '07.11.2026', // 45 days before 22.12.2026
        customerName: 'Ahmed Traders',
        grandTotal: 250000,
        subtotal: 250000,
        courierCharges: 0,
        paidAmount: 50000,
        returned: false,
      },
      {
        ...base.sales[0],
        id: 's_fast',
        invoiceNo: 'NA-2002',
        date: '15.12.2026', // 7 days ago
        customerName: 'Fast Gems',
        grandTotal: 100000,
        subtotal: 100000,
        courierCharges: 0,
        paidAmount: 60000,
        returned: false,
      },
      {
        ...base.sales[0],
        id: 's_avg',
        invoiceNo: 'NA-2003',
        date: '01.12.2026', // 21 days ago
        customerName: 'Average Jewelers',
        grandTotal: 80000,
        subtotal: 80000,
        courierCharges: 0,
        paidAmount: 20000,
        returned: false,
      },
    ],
    saleReturns: [],
    customerReceivings: [],
  };

  const analyses = computePartyAnalysis(db, refDate);
  // Sorted highest balance first
  assert.equal(analyses[0].partyName, 'Ahmed Traders');
  assert.equal(analyses[0].totalMallTaken, 250000);
  assert.equal(analyses[0].totalPaymentGiven, 50000);
  assert.equal(analyses[0].balance, 200000);
  assert.equal(analyses[0].daysSinceLastPayment, 45);
  assert.equal(analyses[0].status, 'slow');
  assert.equal(analyses[0].statusTextEn, 'Slow Payment - Mall Zyada, Payment Slow');

  const avgRow = analyses.find((a) => a.partyName === 'Average Jewelers')!;
  assert.equal(avgRow.daysSinceLastPayment, 21);
  assert.equal(avgRow.status, 'average');

  const fastRow = analyses.find((a) => a.partyName === 'Fast Gems')!;
  assert.equal(fastRow.daysSinceLastPayment, 7);
  assert.equal(fastRow.status, 'good');
  assert.equal(fastRow.statusTextEn, 'Fast Payment - Good Party');

  // Slow Payment Alert List ("Slow Payment Wale") ONLY shows > 30 days & Balance > 0
  const alerts = computeSlowPaymentAlerts(analyses);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].partyName, 'Ahmed Traders');
  assert.equal(alerts[0].balance, 200000);
  assert.equal(alerts[0].daysPending, 45);
});

test('Ledger Assistant Smart Order Suggestion matches Item XYZ example and all stock buckets', () => {
  const base = createInitialDatabase();
  const refDate = new Date(2026, 11, 22); // 22.12.2026

  const db: ABMSDatabase = {
    ...base,
    inventory: [
      { ...base.inventory[0], id: 'it_xyz', sku: 'XYZ-01', name: 'Item XYZ', inHand: 20, unit: 'PCS' },
      { ...base.inventory[0], id: 'it_soon', sku: 'SOON-01', name: 'Item Soon', inHand: 45, unit: 'PCS' },
      { ...base.inventory[0], id: 'it_high', sku: 'HIGH-01', name: 'Item High', inHand: 200, unit: 'PCS' },
      { ...base.inventory[0], id: 'it_dead', sku: 'DEAD-01', name: 'Item No Sale', inHand: 15, unit: 'PCS' },
    ],
    sales: [
      {
        ...base.sales[0],
        id: 'sale_30d',
        date: '10.12.2026', // within last 30 days
        returned: false,
        items: [
          {
            itemId: 'it_xyz',
            sku: 'XYZ-01',
            detail: 'Item XYZ',
            qty: 100,
            unit: 'PCS',
            basePricePkr: 100,
            ratePkr: 100,
            amountPkr: 10000,
            costPkrAtSale: 0,
          },
          {
            itemId: 'it_soon',
            sku: 'SOON-01',
            detail: 'Item Soon',
            qty: 90, // 3/day -> 45/3 = 15 days left
            unit: 'PCS',
            basePricePkr: 100,
            ratePkr: 100,
            amountPkr: 9000,
            costPkrAtSale: 0,
          },
          {
            itemId: 'it_high',
            sku: 'HIGH-01',
            detail: 'Item High',
            qty: 60, // 2/day -> 200/2 = 100 days left
            unit: 'PCS',
            basePricePkr: 100,
            ratePkr: 100,
            amountPkr: 6000,
            costPkrAtSale: 0,
          },
        ],
      },
    ],
    cashSales: [],
    saleReturns: [],
  };

  const suggestions = computeOrderSuggestions(db, refDate);
  const xyz = suggestions.find((s) => s.itemId === 'it_xyz')!;
  assert.equal(xyz.last30DaysSaleQty, 100);
  assert.equal(xyz.currentStockQty, 20);
  assert.equal(xyz.daysStockLeft, 6);
  assert.equal(xyz.suggestedOrderQty, 130);
  assert.equal(xyz.status, 'urgent');
  assert.match(xyz.suggestionTextEn, /URGENT - Order Karo/i);
  assert.match(xyz.suggestionTextEn, /130 Order Karo, 45 Din Chalega/i);

  const soon = suggestions.find((s) => s.itemId === 'it_soon')!;
  assert.equal(soon.daysStockLeft, 15);
  assert.equal(soon.status, 'soon');
  assert.match(soon.suggestionTextEn, /Jald Order Karo/i);

  const high = suggestions.find((s) => s.itemId === 'it_high')!;
  assert.equal(high.daysStockLeft, 100);
  assert.equal(high.status, 'high');
  assert.equal(high.suggestionTextEn, 'Order Mat Karo - Stock Zyada Hai');

  const dead = suggestions.find((s) => s.itemId === 'it_dead')!;
  assert.equal(dead.dailyAvgSale, 0);
  assert.equal(dead.status, 'no_sale');
  assert.equal(dead.suggestionTextEn, 'Sale Nahi Hai - Order Mat Karo');
});
