import type { OnlineOrder, PlatformCredentialConfig } from '../types/abms';
import type { PlatformSyncResult, PlatformTestResult } from './darazService';

export async function testShopifyConnection(
  config: PlatformCredentialConfig,
): Promise<PlatformTestResult> {
  const { clientId, clientSecret } = config.fields;
  if (!config.storeName.trim() || !clientId?.trim() || !clientSecret?.trim()) {
    return { ok: false, message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Call Shopify Admin API https://{storeName}/admin/api/2025-01/shop.json via server proxy
  return {
    ok: false,
    message:
      'Shopify store & keys saved & masked. Configure your Shopify Admin API token/proxy to verify live store access.',
  };
}

export async function syncShopifyOrders(
  config: PlatformCredentialConfig,
): Promise<PlatformSyncResult> {
  const { clientId, clientSecret } = config.fields;
  if (!config.storeName.trim() || !clientId?.trim() || !clientSecret?.trim()) {
    return { ok: false, orders: [], message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Fetch orders from https://{storeName}/admin/api/2025-01/orders.json?status=any
  return {
    ok: false,
    orders: [],
    message:
      'No orders fetched: connect Shopify Admin API backend proxy to pull real orders.',
  };
}
