import { API_ENDPOINTS } from "../config/api";
import { useAuthStore } from "../store/authStore";

function authHeaders(extra = {}) {
  const token = useAuthStore.getState().token;
  const headers = { ...extra };
  if (token && token !== "cookie-auth" && token !== "mock-jwt-token") {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function handleJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

// ── ML Services ───────────────────────────────────────────────
export async function fetchHeatmap(subdivision = "") {
  const q = subdivision && subdivision !== "All Areas" ? `?subdivision=${encodeURIComponent(subdivision)}` : "";
  const res = await fetch(`${API_ENDPOINTS.ML}/heatmap${q}`);
  return handleJson(res);
}

export async function fetchWards(search = "") {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  const res = await fetch(`${API_ENDPOINTS.ML}/wards${q}`);
  return handleJson(res);
}

export async function predictWardRisk(wardName) {
  const res = await fetch(`${API_ENDPOINTS.ML}/high-risk-areas`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ward_name: wardName }),
  });
  return handleJson(res);
}

export async function fetchPriorityAllocation(limit = 15) {
  const res = await fetch(`${API_ENDPOINTS.ML}/priority-allocation?limit=${limit}`);
  return handleJson(res);
}

export async function optimizeRoute(origin, stops) {
  const res = await fetch(`${API_ENDPOINTS.ML}/optimize-route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin, stops }),
  });
  return handleJson(res);
}

// ── Worker Services ───────────────────────────────────────────
export async function fetchAvailableWorkers() {
  const res = await fetch(`${API_ENDPOINTS.WORKERS}/available`);
  return handleJson(res);
}

export async function updateWorkerAvailability(isAvailable) {
  const res = await fetch(`${API_ENDPOINTS.WORKERS}/me/availability`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ is_available: isAvailable }),
  });
  return handleJson(res);
}

export async function updateWorkerLocation(lat, lng) {
  const res = await fetch(`${API_ENDPOINTS.WORKERS}/me/location`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ lat, lng }),
  });
  return handleJson(res);
}

// ── Official Admin Services ───────────────────────────────────
export async function fetchOfficialAnalytics() {
  const res = await fetch(`${API_ENDPOINTS.OFFICIALS}/analytics`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleJson(res);
}

export async function fetchAllCustomers() {
  const res = await fetch(`${API_ENDPOINTS.CUSTOMERS}/`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleJson(res);
}

export async function fetchAllWorkers() {
  const res = await fetch(`${API_ENDPOINTS.WORKERS}/`, {
    headers: authHeaders(),
    credentials: "include",
  });
  return handleJson(res);
}

export async function updateUserStatus(role, userId, isActive) {
  const res = await fetch(`${API_ENDPOINTS.OFFICIALS}/users/${role}/${userId}/status`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ is_active: isActive }),
  });
  return handleJson(res);
}

export async function assignBookingToWorker(bookingId, workerId) {
  const res = await fetch(`${API_ENDPOINTS.OFFICIALS}/bookings/${bookingId}/assign`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ worker_id: workerId }),
  });
  return handleJson(res);
}

// ── Geocoding Helpers (Mapbox if token present, else Nominatim) ──
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

export async function geocodeAddress(query) {
  if (!query || query.trim().length < 3) return [];
  if (MAPBOX_TOKEN && MAPBOX_TOKEN !== "dummy_token_to_prevent_crash_in_dev") {
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?proximity=77.5946,12.9716&country=IN&limit=5&access_token=${MAPBOX_TOKEN}`;
    const res = await fetch(url);
    const data = await res.json();
    return (data.features || []).map((f) => ({
      label: f.place_name,
      lat: f.center[1],
      lng: f.center[0],
      ward: f.context?.find((c) => c.id.startsWith("neighborhood") || c.id.startsWith("locality"))?.text || "",
    }));
  }
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + ", Bengaluru")}&format=json&addressdetails=1&limit=5`;
  const res = await fetch(url, { headers: { "Accept-Language": "en" } });
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map((item) => {
    const addr = item.address || {};
    return {
      label: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      ward: addr.suburb || addr.quarter || addr.neighbourhood || addr.city_district || "",
    };
  });
}

export async function reverseGeocodeCoords(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`;
  const res = await fetch(url, { headers: { "Accept-Language": "en" } });
  const data = await res.json();
  const addr = data.address || {};
  const ward =
    addr.suburb ||
    addr.quarter ||
    addr.neighbourhood ||
    addr.city_district ||
    addr.county ||
    addr.city ||
    "Bengaluru";
  return {
    address: data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    ward,
  };
}
