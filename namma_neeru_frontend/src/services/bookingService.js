import { API_ENDPOINTS } from "../config/api";

const BOOKINGS_URL = API_ENDPOINTS.BOOKINGS;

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
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(bookingData),
  });
  return handleResponse(res);
};

export const getAllBookings = async () => {
  const res = await fetch(BOOKINGS_URL, {
    credentials: "include",
  });
  return handleResponse(res);
};

export const getPendingBookings = async () => {
  const res = await fetch(`${BOOKINGS_URL}/pending`, {
    credentials: "include",
  });
  return handleResponse(res);
};

export const acceptBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/accept`, {
    method: "PUT",
    credentials: "include",
  });
  return handleResponse(res);
};

export const rejectBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/reject`, {
    method: "PUT",
    credentials: "include",
  });
  return handleResponse(res);
};

export const completeBooking = async (bookingId) => {
  const res = await fetch(`${BOOKINGS_URL}/${bookingId}/complete`, {
    method: "PUT",
    credentials: "include",
  });
  return handleResponse(res);
};
