/**
 * API Configuration for NH-334 Maintenance Dashboard
 *
 * In development: defaults to '/api' (proxied by Vite to http://localhost:5000)
 * In production (Vercel): configured via VITE_API_BASE_URL (e.g. 'https://nh334-backend.onrender.com/api')
 */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

/**
 * Normalizes an API endpoint to a full target URL
 */
export function getApiUrl(endpoint: string): string {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  // If API_BASE_URL already ends with '/api' and endpoint begins with '/api/', avoid duplicate '/api/api/'
  if (API_BASE_URL.endsWith('/api') && cleanEndpoint.startsWith('/api/')) {
    return `${API_BASE_URL.slice(0, -4)}${cleanEndpoint}`;
  }

  return `${API_BASE_URL}${cleanEndpoint}`;
}
