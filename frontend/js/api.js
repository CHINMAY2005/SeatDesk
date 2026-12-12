const API_BASE = (
  (window.SEATDESK_CONFIG && window.SEATDESK_CONFIG.API_BASE) ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function buildTripsUrl(origin, destination, maxFare) {
  const queryParts = [];
  if (origin) {
    queryParts.push(`origin=${encodeURIComponent(origin)}`);
  }
  if (destination) {
    queryParts.push(`destination=${encodeURIComponent(destination)}`);
  }
  if (maxFare) {
    queryParts.push(`max_fare=${encodeURIComponent(maxFare)}`);
  }
  const queryString = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  return `${API_BASE}/trips${queryString}`;
}

function fetchTrips(origin, destination, maxFare) {
  return fetch(buildTripsUrl(origin, destination, maxFare)).then((res) => res.json());
}

function loginUser(email, password) {
  return fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  }).then((res) => res.json().then((data) => ({ status: res.status, data })));
}

function fetchMe(token) {
  return fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((res) => res.json().then((data) => ({ status: res.status, data })));
}

function createBooking(tripId, seats, token) {
  return fetch(`${API_BASE}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ trip_id: tripId, seats }),
  }).then((res) => res.json().then((data) => ({ status: res.status, data })));
}

function fetchAiTripSearch(query) {
  return fetch(`${API_BASE}/ai/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  }).then((res) => res.json().then((data) => ({ status: res.status, data })));
}

function fetchAdvisorySearch(query, topK = 3) {
  const url = `${API_BASE}/advisories/search?q=${encodeURIComponent(query)}&top_k=${encodeURIComponent(String(topK))}`;
  return fetch(url).then((res) => res.json().then((data) => ({ status: res.status, data })));
}
