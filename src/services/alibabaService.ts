import type { OnlineOrder, PlatformCredentialConfig } from '../types/abms';
import type { PlatformSyncResult, PlatformTestResult } from './darazService';

export async function testAlibabaConnection(
  config: PlatformCredentialConfig,
): Promise<PlatformTestResult> {
  const { appKey, appSecret, accessToken } = config.fields;
  if (!config.storeName.trim() || !appKey?.trim() || !appSecret?.trim() || !accessToken?.trim()) {
    return { ok: false, message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Verify Alibaba Open Platform seller token via signed request to gw.open.1688.com / openapi.alibaba.com
  return {
    ok: false,
    message:
      'Alibaba credentials saved & masked. Connect Alibaba Open Platform Order API proxy to test live session.',
  };
}

export async function syncAlibabaOrders(
  config: PlatformCredentialConfig,
): Promise<PlatformSyncResult> {
  const { appKey, appSecret, accessToken } = config.fields;
  if (!config.storeName.trim() || !appKey?.trim() || !appSecret?.trim() || !accessToken?.trim()) {
    return { ok: false, orders: [], message: 'Pehle API Key lagao, manual parho' };
  }

  // TODO: Fetch Alibaba Trade Orders using Order API via server proxy
  return {
    ok: false,
    orders: [],
    message:
      'No orders fetched: connect Alibaba Open Platform Order API proxy to pull real orders.',
  };
}
