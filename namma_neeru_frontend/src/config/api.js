export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, "") || "http://127.0.0.1:8000";

export const API_ENDPOINTS = {
  AUTH: `${API_BASE_URL}/api/auth`,
  ML: `${API_BASE_URL}/api/ml`,
  BOOKINGS: `${API_BASE_URL}/bookings`,
  CUSTOMERS: `${API_BASE_URL}/api/customers`,
  WORKERS: `${API_BASE_URL}/api/workers`,
  OFFICIALS: `${API_BASE_URL}/api/officials`,
};
