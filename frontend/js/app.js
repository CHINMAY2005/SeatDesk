const TOKEN_KEY = "seatdesk_token";

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const userSessionEl = document.getElementById("user-session");
const userInfoEl = document.getElementById("user-info");
const logoutBtn = document.getElementById("logout-btn");

const searchForm = document.getElementById("search-form");
const originInput = document.getElementById("origin");
const destinationInput = document.getElementById("destination");
const maxFareInput = document.getElementById("max-fare");

const messageEl = document.getElementById("message");
const tripListEl = document.getElementById("trip-list");

const aiSearchForm = document.getElementById("ai-search-form");
const aiQueryInput = document.getElementById("ai-query");
const aiMessageEl = document.getElementById("ai-message");
const aiResultsEl = document.getElementById("ai-results");

const advisoryForm = document.getElementById("advisory-form");
const advisoryQueryInput = document.getElementById("advisory-query");
const advisoryMessageEl = document.getElementById("advisory-message");
const advisoryResultsEl = document.getElementById("advisory-results");

function isPositiveWholeNumber(value) {
  return /^\d+$/.test(value) && Number(value) > 0;
}

function createParagraph(text) {
  const p = document.createElement("p");
  p.textContent = text;
  return p;
}

function renderTrips(items) {
  tripListEl.replaceChildren();

  if (!items || items.length === 0) {
    const emptyEl = document.createElement("p");
    emptyEl.className = "empty";
    emptyEl.textContent = "No trips found";
    tripListEl.appendChild(emptyEl);
    return;
  }

  for (const trip of items) {
    const card = document.createElement("article");
    card.className = "trip-card";

    const title = document.createElement("h3");
    title.textContent = `${trip.origin} to ${trip.destination}`;
    card.appendChild(title);

    card.appendChild(createParagraph(`${trip.operator} - ${trip.bus_type}`));
    card.appendChild(createParagraph(trip.departure_at));
    card.appendChild(createParagraph(`INR ${trip.fare_inr}`));
    card.appendChild(createParagraph(`${trip.seats_left} seats left`));

    const bookBtn = document.createElement("button");
    bookBtn.type = "button";
    bookBtn.className = "book-btn";
    bookBtn.setAttribute("data-trip-id", String(trip.id));
    bookBtn.textContent = "Book 1 Seat";
    card.appendChild(bookBtn);

    tripListEl.appendChild(card);
  }
}

function loadTrips(updateMessage) {
  const origin = originInput.value.trim();
  const destination = destinationInput.value.trim();
  const maxFare = maxFareInput.value.trim();

  if (maxFare !== "" && !isPositiveWholeNumber(maxFare)) {
    messageEl.textContent = "Max fare must be a positive whole number";
    return;
  }

  fetchTrips(origin, destination, maxFare)
    .then((data) => {
      if (!Array.isArray(data.items)) {
        if (updateMessage && typeof data.detail === "string") {
          messageEl.textContent = data.detail;
        }
        return;
      }
      renderTrips(data.items);
      if (updateMessage) {
        messageEl.textContent = `${data.total} trips found`;
      }
    })
    .catch(() => {
      messageEl.textContent = "Could not reach SeatDesk";
    });
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  loadTrips(true);
});

function showLoggedOutState() {
  userSessionEl.classList.add("hidden");
  userInfoEl.textContent = "";
  loginForm.classList.remove("hidden");
}

function showLoggedInState(label) {
  loginForm.classList.add("hidden");
  userInfoEl.textContent = label;
  userSessionEl.classList.remove("hidden");
}

function syncAuthSession() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    showLoggedOutState();
    return;
  }

  fetchMe(token)
    .then(({ status, data }) => {
      if (status === 200 && data && data.email) {
        showLoggedInState(`${data.full_name} (${data.role}) · ${data.email}`);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        showLoggedOutState();
      }
    })
    .catch(() => {
      showLoggedInState("Signed in");
    });
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  loginUser(email, password)
    .then(({ status, data }) => {
      if (status === 200 && data.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token);
        passwordInput.value = "";
        messageEl.textContent = `Logged in as ${email}`;
        syncAuthSession();
      } else if (typeof data.detail === "string") {
        messageEl.textContent = data.detail;
      }
    })
    .catch(() => {
      messageEl.textContent = "Could not reach SeatDesk";
    });
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  showLoggedOutState();
  messageEl.textContent = "Logged out";
});

tripListEl.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element) || !target.classList.contains("book-btn")) {
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    messageEl.textContent = "Please log in first";
    return;
  }

  const tripId = Number(target.getAttribute("data-trip-id"));
  createBooking(tripId, 1, token)
    .then(({ status, data }) => {
      if (status === 201) {
        messageEl.textContent = `Seat held: booking #${data.id}, INR ${data.amount_inr}`;
        loadTrips(false);
      } else if (typeof data.detail === "string") {
        messageEl.textContent = data.detail;
      }
    })
    .catch(() => {
      messageEl.textContent = "Could not reach SeatDesk";
    });
});

aiSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = aiQueryInput.value.trim();
  aiResultsEl.replaceChildren();

  fetchAiTripSearch(query)
    .then(({ status, data }) => {
      if (status !== 200) {
        aiMessageEl.textContent = typeof data.detail === "string" ? data.detail : "Assistant could not parse request";
        return;
      }
      const p = data.parsed || {};
      aiMessageEl.textContent = `Parsed: origin=${p.origin ?? "any"}, destination=${p.destination ?? "any"}, max_fare=${p.max_fare_inr ?? "any"}, bus_type=${p.bus_type ?? "any"} (${data.total} matches)`;
      for (const trip of data.trips || []) {
        const card = document.createElement("div");
        card.className = "assistant-card";
        const heading = document.createElement("h4");
        heading.textContent = `#${trip.id} ${trip.origin} to ${trip.destination}`;
        card.appendChild(heading);
        card.appendChild(createParagraph(`${trip.operator} - ${trip.bus_type} | ${trip.departure_at} | INR ${trip.fare_inr} (${trip.seats_left} left)`));
        aiResultsEl.appendChild(card);
      }
    })
    .catch(() => {
      aiMessageEl.textContent = "Could not reach SeatDesk";
    });
});

advisoryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = advisoryQueryInput.value.trim();
  advisoryResultsEl.replaceChildren();

  fetchAdvisorySearch(query, 3)
    .then(({ status, data }) => {
      if (status !== 200 || !Array.isArray(data)) {
        advisoryMessageEl.textContent = data && typeof data.detail === "string" ? data.detail : "Enter at least 3 characters";
        return;
      }
      advisoryMessageEl.textContent = `Top ${data.length} matching advisories`;
      for (const item of data) {
        const card = document.createElement("div");
        card.className = "assistant-card";
        const heading = document.createElement("h4");
        heading.textContent = `${item.id}. ${item.title}`;
        card.appendChild(heading);
        card.appendChild(createParagraph(`Similarity score: ${item.score}`));
        advisoryResultsEl.appendChild(card);
      }
    })
    .catch(() => {
      advisoryMessageEl.textContent = "Could not reach SeatDesk";
    });
});

document.addEventListener("DOMContentLoaded", () => {
  syncAuthSession();
  loadTrips(true);
});
