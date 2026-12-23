import { API_ENDPOINTS } from "../config/api";
import { useAuthStore } from "../store/authStore";

const BOOKINGS_URL = API_ENDPOINTS.BOOKINGS;

function authHeaders(extra = {}) {
  const token = useAuthStore.getState().token;
  const headers = { ...extra };
  if (token && token !== "cookie-auth" && token !== "mock-jwt-token") {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

export const createBooking = async (bookingData) => {
  const res = await fetch(BOOKINGS_URL, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify(bookingData),
  });
  return handleResponse(res);
};

export const getMyBookings = async () => {
  const res = await fetch(`${BOOKINGS_URL}/my`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const getAllBookings = async () => {
  const res = await fetch(BOOKINGS_URL, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const getPendingBookings = async () => {
  const res = await fetch(`${BOOKINGS_URL}/pending`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const getAssignedBookings = async () => {
  const res = await fetch(`${BOOKINGS_URL}/assigned`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const getWorkerHistory = async () => {
  const res = await fetch(`${BOOKINGS_URL}/worker-history`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const acceptBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/accept`, {
    method: "PUT",
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const rejectBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/reject`, {
    method: "PUT",
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const completeBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/complete`, {
    method: "PUT",
    headers: authHeaders(),
    credentials: "include",
  });
  return handleResponse(res);
};

export const submitBookingFeedback = async (bookingId, rating, comment) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/feedback`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ rating, comment }),
  });
  return handleResponse(res);
};
