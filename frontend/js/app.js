const TOKEN_KEY = "seatdesk_token";

const authControlsEl = document.getElementById("auth-controls");
const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const showRegisterBtn = document.getElementById("show-register-btn");
const landingOverviewEl = document.getElementById("landing-overview");
const landingRegisterBtn = document.getElementById("landing-register-btn");
const registerPanelEl = document.getElementById("register-panel");
const closeRegisterBtn = document.getElementById("close-register-btn");
const registerForm = document.getElementById("register-form");
const regNameInput = document.getElementById("reg-name");
const regEmailInput = document.getElementById("reg-email");
const regPasswordInput = document.getElementById("reg-password");
const registerMessageEl = document.getElementById("register-message");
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

const roleDashboardEl = document.getElementById("role-dashboard");
const dashboardTitleEl = document.getElementById("dashboard-title");
const roleBadgeEl = document.getElementById("role-badge");
const dashboardMessageEl = document.getElementById("dashboard-message");

const passengerPanelEl = document.getElementById("passenger-panel");
const passengerBookingsEl = document.getElementById("passenger-bookings");

const conductorPanelEl = document.getElementById("conductor-panel");
const boardingBookingIdInput = document.getElementById("boarding-booking-id");
const markBoardedBtn = document.getElementById("mark-boarded-btn");
const markCompletedBtn = document.getElementById("mark-completed-btn");
const timetableForm = document.getElementById("timetable-form");
const timetableRouteInput = document.getElementById("timetable-route-id");
const timetableOpAInput = document.getElementById("timetable-op-a");
const timetableOpBInput = document.getElementById("timetable-op-b");
const timetableResultsEl = document.getElementById("timetable-results");

const operatorPanelEl = document.getElementById("operator-panel");
const operatorStatsEl = document.getElementById("operator-stats");
const releaseHoldsBtn = document.getElementById("release-holds-btn");
const operatorStatusFilter = document.getElementById("operator-status-filter");
const operatorBookingsEl = document.getElementById("operator-bookings");

let currentUser = null;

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

function createActionButton(text, className, action, bookingId) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = text;
  btn.setAttribute("data-action", action);
  btn.setAttribute("data-booking-id", String(bookingId));
  return btn;
}

function renderBookingCards(container, items, role) {
  container.replaceChildren();
  if (!items || items.length === 0) {
    container.appendChild(createParagraph("No bookings found for this view."));
    return;
  }

  for (const booking of items) {
    const card = document.createElement("article");
    card.className = "booking-card";

    const heading = document.createElement("h4");
    heading.textContent = `Booking #${booking.id} · ${booking.status.toUpperCase()}`;
    card.appendChild(heading);

    card.appendChild(createParagraph(`Trip #${booking.trip_id} | Passenger #${booking.passenger_id}`));
    card.appendChild(createParagraph(`${booking.seats} seat(s) | INR ${booking.amount_inr}`));
    card.appendChild(createParagraph(`Created: ${booking.created_at}`));

    const actions = document.createElement("div");
    actions.className = "btn-row";

    if (role === "passenger") {
      if (booking.status === "held") {
        actions.appendChild(createActionButton("Pay", "btn-success", "pay", booking.id));
      }
      if (booking.status === "held" || booking.status === "confirmed") {
        actions.appendChild(createActionButton("Cancel", "btn-secondary", "cancel", booking.id));
      }
    } else if (role === "operator") {
      if (booking.status === "confirmed") {
        actions.appendChild(createActionButton("Mark Boarded", "btn-success", "boarded", booking.id));
      } else if (booking.status === "boarded") {
        actions.appendChild(createActionButton("Mark Completed", "btn-secondary", "completed", booking.id));
      }
    }

    if (actions.children.length > 0) {
      card.appendChild(actions);
    }
    container.appendChild(card);
  }
}

function renderPassengerDashboard(token, preserveMessage = false) {
  dashboardTitleEl.textContent = "Passenger Dashboard — My Bookings";
  passengerPanelEl.classList.remove("hidden");

  fetchBookings(token, "", 1, 20)
    .then(({ status, data }) => {
      if (status !== 200 || !Array.isArray(data.items)) {
        dashboardMessageEl.textContent = (data && data.detail) || "Could not load your bookings";
        return;
      }
      if (!preserveMessage) {
        dashboardMessageEl.textContent = `Showing ${data.items.length} of ${data.total} booking(s)`;
      }
      renderBookingCards(passengerBookingsEl, data.items, "passenger");
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });
}

function renderConductorDashboard() {
  dashboardTitleEl.textContent = "Conductor Dashboard — Boarding Desk";
  conductorPanelEl.classList.remove("hidden");
  dashboardMessageEl.textContent = "Enter a booking ID to mark passengers boarded or completed.";
}

function createStatCard(label, value) {
  const card = document.createElement("div");
  card.className = "stat-card";
  const heading = document.createElement("h3");
  heading.textContent = label;
  card.appendChild(heading);
  card.appendChild(createParagraph(value));
  return card;
}

function renderOperatorDashboard(token, preserveMessage = false) {
  dashboardTitleEl.textContent = "Operator Desk — Operations Overview";
  operatorPanelEl.classList.remove("hidden");
  const statusFilter = operatorStatusFilter.value;

  fetchOperatorSummary(token)
    .then(({ status, data }) => {
      operatorStatsEl.replaceChildren();
      if (status !== 200) {
        dashboardMessageEl.textContent = (data && data.detail) || "Could not load operator summary";
        return;
      }
      operatorStatsEl.appendChild(createStatCard("Net Revenue", `INR ${data.revenue_inr}`));
      operatorStatsEl.appendChild(
        createStatCard("Busiest Route", `${data.busiest_route} (${data.busiest_route_seats} seats)`)
      );
      const statusSummary = Object.entries(data.bookings_by_status || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | ");
      operatorStatsEl.appendChild(createStatCard("Bookings by Status", statusSummary || "None"));
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });

  fetchBookings(token, statusFilter, 1, 20)
    .then(({ status, data }) => {
      if (status !== 200 || !Array.isArray(data.items)) {
        return;
      }
      if (!preserveMessage) {
        dashboardMessageEl.textContent = `Loaded ${data.items.length} of ${data.total} booking(s)`;
      }
      renderBookingCards(operatorBookingsEl, data.items, "operator");
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });
}

function refreshRoleDashboard(preserveMessage = false) {
  const token = localStorage.getItem(TOKEN_KEY);
  passengerPanelEl.classList.add("hidden");
  conductorPanelEl.classList.add("hidden");
  operatorPanelEl.classList.add("hidden");

  if (!token || !currentUser) {
    roleDashboardEl.classList.add("hidden");
    return;
  }

  roleBadgeEl.textContent = currentUser.role;
  roleDashboardEl.classList.remove("hidden");

  if (currentUser.role === "passenger") {
    renderPassengerDashboard(token, preserveMessage);
  } else if (currentUser.role === "conductor") {
    renderConductorDashboard();
  } else if (currentUser.role === "operator") {
    renderOperatorDashboard(token, preserveMessage);
  }
}

function showLoggedOutState() {
  currentUser = null;
  userSessionEl.classList.add("hidden");
  userInfoEl.textContent = "";
  authControlsEl.classList.remove("hidden");
  landingOverviewEl.classList.remove("hidden");
  roleDashboardEl.classList.add("hidden");
  dashboardMessageEl.textContent = "";
}

function showLoggedInState(label) {
  authControlsEl.classList.add("hidden");
  landingOverviewEl.classList.add("hidden");
  registerPanelEl.classList.add("hidden");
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
        currentUser = data;
        showLoggedInState(`${data.full_name} (${data.role}) · ${data.email}`);
        refreshRoleDashboard();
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

function openRegisterPanel() {
  registerMessageEl.textContent = "";
  registerPanelEl.classList.remove("hidden");
  regNameInput.focus();
}

showRegisterBtn.addEventListener("click", openRegisterPanel);
landingRegisterBtn.addEventListener("click", openRegisterPanel);

closeRegisterBtn.addEventListener("click", () => {
  registerPanelEl.classList.add("hidden");
  registerMessageEl.textContent = "";
});

registerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fullName = regNameInput.value.trim();
  const email = regEmailInput.value.trim();
  const password = regPasswordInput.value;

  if (!fullName || !email) {
    registerMessageEl.textContent = "Full name and email are required";
    return;
  }
  if (password.length < 8) {
    registerMessageEl.textContent = "Password must be at least 8 characters";
    return;
  }

  registerUser(fullName, email, password)
    .then(({ status, data }) => {
      if (status === 201 && data.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token);
        regNameInput.value = "";
        regEmailInput.value = "";
        regPasswordInput.value = "";
        registerMessageEl.textContent = "";
        registerPanelEl.classList.add("hidden");
        messageEl.textContent = `Logged in as ${email}`;
        syncAuthSession();
      } else if (typeof data.detail === "string") {
        registerMessageEl.textContent = data.detail;
      } else if (Array.isArray(data.detail) && data.detail.length > 0) {
        registerMessageEl.textContent = data.detail.map((err) => err.msg).join("; ");
      } else {
        registerMessageEl.textContent = "Could not create account";
      }
    })
    .catch(() => {
      registerMessageEl.textContent = "Could not reach SeatDesk";
    });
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
        refreshRoleDashboard();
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

roleDashboardEl.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) {
    return;
  }
  const action = target.getAttribute("data-action");
  const bookingId = Number(target.getAttribute("data-booking-id"));
  const token = localStorage.getItem(TOKEN_KEY);
  if (!action || !bookingId || !token) {
    return;
  }

  if (action === "pay") {
    payBooking(bookingId, token)
      .then(({ status, data }) => {
        if (status === 200) {
          dashboardMessageEl.textContent = `Booking #${data.id} confirmed (INR ${data.amount_inr})`;
          refreshRoleDashboard(true);
          loadTrips(false);
        } else if (typeof data.detail === "string") {
          dashboardMessageEl.textContent = data.detail;
        }
      })
      .catch(() => {
        dashboardMessageEl.textContent = "Could not reach SeatDesk";
      });
  } else if (action === "cancel") {
    cancelBooking(bookingId, token)
      .then(({ status, data }) => {
        if (status === 200) {
          dashboardMessageEl.textContent = `Booking #${data.id} cancelled (refund: INR ${data.refund_inr})`;
          refreshRoleDashboard(true);
          loadTrips(false);
        } else if (typeof data.detail === "string") {
          dashboardMessageEl.textContent = data.detail;
        }
      })
      .catch(() => {
        dashboardMessageEl.textContent = "Could not reach SeatDesk";
      });
  } else if (action === "boarded" || action === "completed") {
    updateBookingStatus(bookingId, action, token)
      .then(({ status, data }) => {
        if (status === 200) {
          dashboardMessageEl.textContent = `Booking #${data.id} moved to ${data.status}`;
          refreshRoleDashboard(true);
        } else if (typeof data.detail === "string") {
          dashboardMessageEl.textContent = data.detail;
        }
      })
      .catch(() => {
        dashboardMessageEl.textContent = "Could not reach SeatDesk";
      });
  }
});

function handleConductorStatusUpdate(newStatus) {
  const token = localStorage.getItem(TOKEN_KEY);
  const bookingId = boardingBookingIdInput.value.trim();
  if (!token) {
    return;
  }
  if (!isPositiveWholeNumber(bookingId)) {
    dashboardMessageEl.textContent = "Booking ID must be a positive whole number";
    return;
  }

  updateBookingStatus(Number(bookingId), newStatus, token)
    .then(({ status, data }) => {
      if (status === 200) {
        dashboardMessageEl.textContent = `Booking #${data.id} updated to ${data.status}`;
      } else if (typeof data.detail === "string") {
        dashboardMessageEl.textContent = data.detail;
      }
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });
}

markBoardedBtn.addEventListener("click", () => handleConductorStatusUpdate("boarded"));
markCompletedBtn.addEventListener("click", () => handleConductorStatusUpdate("completed"));

timetableForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const routeId = timetableRouteInput.value.trim();
  const opA = timetableOpAInput.value.trim();
  const opB = timetableOpBInput.value.trim();
  timetableResultsEl.replaceChildren();

  if (!isPositiveWholeNumber(routeId)) {
    dashboardMessageEl.textContent = "Route ID must be a positive whole number";
    return;
  }

  fetchTimetable(Number(routeId), opA, opB)
    .then(({ status, data }) => {
      if (status !== 200 || !Array.isArray(data)) {
        dashboardMessageEl.textContent = (data && data.detail) || "Could not load timetable";
        return;
      }
      dashboardMessageEl.textContent = `Route #${routeId}: ${data.length} upcoming departure(s)`;
      for (const item of data) {
        const card = document.createElement("div");
        card.className = "assistant-card";
        const heading = document.createElement("h4");
        heading.textContent = `Trip #${item.trip_id} — ${item.operator}`;
        card.appendChild(heading);
        card.appendChild(createParagraph(`Departure: ${item.departure_at}`));
        timetableResultsEl.appendChild(card);
      }
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });
});

releaseHoldsBtn.addEventListener("click", () => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) {
    return;
  }

  releaseStaleHolds(token)
    .then(({ status, data }) => {
      if (status === 200) {
        const idsText = data.booking_ids.length ? data.booking_ids.join(", ") : "none";
        dashboardMessageEl.textContent = `Released ${data.released} stale hold(s): ${idsText}`;
        refreshRoleDashboard(true);
        loadTrips(false);
      } else if (typeof data.detail === "string") {
        dashboardMessageEl.textContent = data.detail;
      }
    })
    .catch(() => {
      dashboardMessageEl.textContent = "Could not reach SeatDesk";
    });
});

operatorStatusFilter.addEventListener("change", () => {
  refreshRoleDashboard();
});
