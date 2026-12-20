import type { OnlineOrder, PlatformCredentialConfig } from '../types/abms';

export interface PlatformTestResult {
  ok: boolean;
  message: string;
}

export interface PlatformSyncResult {
  ok: boolean;
  orders: OnlineOrder[];
  message: string;
}

export async function testDarazConnection(
  config: PlatformCredentialConfig,
): Promise<PlatformTestResult> {
  const { appKey, appSecret, accessToken } = config.fields;
  if (!config.storeName.trim() || !appKey?.trim() || !appSecret?.trim() || !accessToken?.trim()) {
    return { ok: false, message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Replace with signed server-side Daraz Open Platform request
  // Endpoint: https://api.daraz.pk/rest/seller/get (requires HMAC-SHA256 signature with App Secret)
  return {
    ok: false,
    message:
      'Daraz credentials saved & masked. Live server signature verification requires deploying the /api/daraz proxy with your App Secret.',
  };
}

export async function syncDarazOrders(
  config: PlatformCredentialConfig,
): Promise<PlatformSyncResult> {
  const { appKey, appSecret, accessToken } = config.fields;
  if (!config.storeName.trim() || !appKey?.trim() || !appSecret?.trim() || !accessToken?.trim()) {
    return { ok: false, orders: [], message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Call Daraz /orders/get API via backend proxy using appKey, appSecret, and accessToken
  return {
    ok: false,
    orders: [],
    message:
      'No orders fetched: connect Daraz Open Platform backend endpoint to pull real orders (no fake orders generated).',
  };
}
