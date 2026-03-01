import { appStore } from '../store/appStore';

export const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const token = appStore.getAdminToken();

  const headers = {
    ...options.headers,
    'Content-Type': 'application/json',
  };

  if (token) {
    (headers as Record<string, string>)['x-admin-token'] = token;
  }

  return fetch(url, {
    ...options,
    headers,
  });
};
