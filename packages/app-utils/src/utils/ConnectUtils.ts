import type { dh } from '@deephaven/jsapi-types';

/**
 * Get the base URL of the API
 * @param apiUrl API URL
 * @returns URL for the base of the API
 */
export function getBaseUrl(apiUrl: string): URL {
  return new URL(apiUrl, `${window.location}`);
}

/**
 * Get the Envoy prefix header value
 * @returns Envoy prefix header value
 */
export function getEnvoyPrefix(): string | null {
  const searchParams = new URLSearchParams(window.location.search);
  return searchParams.get('envoyPrefix');
}

export function getConnectOptions(): dh.ConnectOptions {
  const envoyPrefix = getEnvoyPrefix();
  // Proxies that downgrade to HTTP/1.1 (such as tunnels) break fetch streams
  // on https, so allow forcing websockets.
  const useWebsockets =
    new URLSearchParams(window.location.search).get('useWebsockets') === 'true';
  return {
    headers: envoyPrefix != null ? { 'envoy-prefix': envoyPrefix } : {},
    ...(useWebsockets ? { useWebsockets } : {}),
  };
}
