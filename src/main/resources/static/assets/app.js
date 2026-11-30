const state = {
  token: sessionStorage.getItem("tickethub_token") || "",
  user: null,
  events: [],
  reservations: [],
  users: [],
  activeView: "dashboard"
};

const $ = (id) => document.getElementById(id);
const roleOf = () => String(state.user?.role || "").toUpperCase();
const isAdmin = () => roleOf() === "ADMIN";
const isOrganizer = () => roleOf() === "ORGANIZER";
const isCustomer = () => roleOf() === "CUSTOMER";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function showMessage(elementId, message, type = "") {
  const element = $(elementId);
  element.textContent = message;
  element.className = `message ${type}`.trim();
  element.classList.remove("hidden");
}

function clearMessage(elementId) {
  const element = $(elementId);
  element.textContent = "";
  element.className = "message hidden";
}

function logout(message = "") {
  state.token = "";
  state.user = null;
  state.events = [];
  state.reservations = [];
  state.users = [];
  sessionStorage.removeItem("tickethub_token");
  $("workspace").classList.add("hidden");
  $("auth-view").classList.remove("hidden");
  $("logout-button").classList.add("hidden");
  $("connection-status").textContent = "Not signed in";
  clearMessage("app-message");
  if (message) showMessage("auth-message", message, "error");
}

async function api(path, { method = "GET", body, token = state.token } = {}) {
  const headers = {
    "Content-Type": "application/json",
    "ngrok-skip-browser-warning": "true"
  };
  if (token) headers.Authorization = "Bearer " + token;

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (_) {
    // The response is not JSON.
  }

  if (!response.ok) {
    if (response.status === 401 && token === state.token &&
        state.token && !path.startsWith("/api/auth/")) {
      logout("Session expired or token rejected. Please sign in again.");
    }
    const error = new Error((data && data.message) || text || ("HTTP " + response.status));
    error.status = response.status;
    throw error;
  }
  return data;
}

function money(value) {
  const number = Number(value || 0);
  return "LKR " + number.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function dateText(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function setAuthTab(tab) {
  const login = tab === "login";
  $("login-form").classList.toggle("hidden", !login);
  $("register-form").classList.toggle("hidden", login);
  $("show-login").classList.toggle("active", login);
  $("show-register").classList.toggle("active", !login);
  clearMessage("auth-message");
}

function applyRoleVisibility() {
  document.querySelectorAll(".customer-only").forEach((element) => {
    element.classList.toggle("hidden", !isCustomer());
  });
  document.querySelectorAll(".organizer-only").forEach((element) => {
    element.classList.toggle("hidden", !(isOrganizer() || isAdmin()));
  });
  document.querySelectorAll(".admin-only").forEach((element) => {
    element.classList.toggle("hidden", !isAdmin());
  });
}

async function signIn(username, password) {
  clearMessage("auth-message");
  const result = await api("/api/auth/login", {
    method: "POST",
    token: "",
    body: { username, password }
  });
  state.token = result.token;
  sessionStorage.setItem("tickethub_token", state.token);
  await loadCurrentUser();
  $("auth-view").classList.add("hidden");
  $("workspace").classList.remove("hidden");
  $("logout-button").classList.remove("hidden");
  $("connection-status").textContent = "Signed in";
  applyRoleVisibility();
  await refreshData();
  navigate("dashboard");
}

async function loadCurrentUser() {
  state.user = await api("/api/auth/me");
  $("sidebar-name").textContent = state.user.fullName || state.user.username;
  $("sidebar-role").textContent = String(state.user.role || "").toUpperCase();
  $("user-avatar").textContent = (state.user.fullName || state.user.username || "U")
    .trim().charAt(0).toUpperCase();
  $("welcome-heading").textContent = `Welcome, ${state.user.fullName || state.user.username}`;
}

async function refreshData() {
  const jobs = [api("/api/events")];
  if (isCustomer()) jobs.push(api("/api/reservations/my"));
  if (isAdmin() || isOrganizer()) jobs.push(api("/api/reservations"));
  if (isAdmin()) jobs.push(api("/api/admin/users"));

  const results = await Promise.all(jobs);
  state.events = results[0] || [];
  let index = 1;
  if (isCustomer()) state.reservations = results[index++] || [];
  else if (isAdmin() || isOrganizer()) state.reservations = results[index++] || [];
  if (isAdmin()) state.users = results[index++] || [];

  renderDashboard();
  renderEvents();
  if (isCustomer()) renderMyBookings();
  if (isAdmin() || isOrganizer()) renderAllReservations();
  if (isAdmin()) renderUsers();
}

function navigate(view) {
  const target = $("view-" + view);
  if (!target) return;
  state.activeView = view;
  document.querySelectorAll(".content-view").forEach((section) => section.classList.add("hidden"));
  target.classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  clearMessage("app-message");
  if (view === "statistics" && isAdmin()) loadStatistics();
}

function renderDashboard() {
  const eventCount = state.events.length;
  const reservationCount = state.reservations.length;
  const confirmed = state.reservations.filter((item) => item.status === "CONFIRMED").length;
  const cards = isAdmin()
    ? [["Events", eventCount], ["Users", state.users.length], ["Reservations", reservationCount], ["Confirmed", confirmed]]
    : isOrganizer()
      ? [["My events", state.events.filter((event) => event.organizer === state.user.username).length],
         ["Reservations", reservationCount], ["Confirmed", confirmed], ["Events", eventCount]]
      : [["Available events", eventCount], ["My bookings", reservationCount],
         ["Confirmed", confirmed], ["Seats booked", state.reservations.filter((r) => r.status === "CONFIRMED").reduce((sum, r) => sum + Number(r.seats || 0), 0)]];
  $("dashboard-stats").innerHTML = cards.map(([label, value]) =>
    `<div class="stat-card"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div></div>`
  ).join("");
  $("dashboard-events").innerHTML = state.events.slice(0, 4).map((event) => eventCard(event, false)).join("")
    || emptyState("No events are available yet.");
}

function eventCard(event, showActions = true) {
  const canManage = isAdmin() || (isOrganizer() && event.organizer === state.user.username);
  const canDelete = isAdmin();
  const actions = [];
  if (isCustomer()) {
    actions.push(`<button class="button button-primary" data-book="${escapeHtml(event.id)}" ${Number(event.availableSeats) < 1 ? "disabled" : ""}>Book seats</button>`);
  }
  if (showActions && canManage) {
    actions.push(`<button class="button button-outline" data-edit-event="${escapeHtml(event.id)}">Edit</button>`);
  }
  if (showActions && canDelete) {
    actions.push(`<button class="button button-danger" data-delete-event="${escapeHtml(event.id)}">Delete</button>`);
  }
  return `<article class="event-card">
    <div class="event-card-top"><div><h3>${escapeHtml(event.name)}</h3><span class="tiny muted">${escapeHtml(event.venue)}</span></div><span class="pill">${Number(event.availableSeats)} seats left</span></div>
    <p class="event-description">${escapeHtml(event.description || "No description provided.")}</p>
    <div class="event-meta"><span>◷ ${escapeHtml(dateText(event.eventDate))}</span><span>♙ ${escapeHtml(event.organizer || "Unknown organizer")}</span><span>▦ ${Number(event.totalSeats)} total seats</span></div>
    <div class="event-card-footer"><span class="price">${escapeHtml(money(event.ticketPrice))}</span><div class="list-actions">${actions.join("")}</div></div>
  </article>`;
}

function renderEvents() {
  const term = ($("event-search")?.value || "").trim().toLowerCase();
  const filtered = state.events.filter((event) =>
    [event.name, event.venue, event.description, event.organizer]
      .some((value) => String(value || "").toLowerCase().includes(term))
  );
  $("event-count").textContent = `${filtered.length} event(s)`;
  $("events-list").innerHTML = filtered.map((event) => eventCard(event, true)).join("")
    || emptyState("No matching events found.");
}

function eventById(id) {
  return state.events.find((event) => event.id === id);
}

async function startBooking(eventId) {
  const event = eventById(eventId);
  if (!event) return;
  const seatsText = window.prompt(`How many seats would you like to reserve? (1–10)\\nAvailable: ${event.availableSeats}`, "1");
  if (seatsText === null) return;
  const seats = Number(seatsText);
  if (!Number.isInteger(seats) || seats < 1 || seats > 10) {
    showMessage("app-message", "Please enter a whole number from 1 to 10.", "error");
    return;
  }
  try {
    await api("/api/reservations", { method: "POST", body: { eventId, seats } });
    showMessage("app-message", "Reservation created successfully.", "success");
    await refreshData();
    navigate("bookings");
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

function eventFormReset() {
  $("event-form").reset();
  $("event-id").value = "";
  $("event-form-title").textContent = "Create event";
  $("event-form").classList.add("hidden");
}

function openEventForm(event = null) {
  $("event-form").classList.remove("hidden");
  $("event-form-title").textContent = event ? "Edit event" : "Create event";
  $("event-id").value = event?.id || "";
  $("event-name").value = event?.name || "";
  $("event-venue").value = event?.venue || "";
  $("event-date").value = event?.eventDate ? String(event.eventDate).slice(0, 16) : "";
  $("event-seats").value = event?.totalSeats ?? "";
  $("event-price").value = event?.ticketPrice ?? "";
  $("event-description").value = event?.description || "";
  $("event-form").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function saveEvent(event) {
  event.preventDefault();
  const id = $("event-id").value;
  const body = {
    name: $("event-name").value.trim(),
    description: $("event-description").value.trim(),
    venue: $("event-venue").value.trim(),
    eventDate: $("event-date").value,
    totalSeats: Number($("event-seats").value),
    ticketPrice: Number($("event-price").value)
  };
  try {
    await api(id ? `/api/events/${encodeURIComponent(id)}` : "/api/events", {
      method: id ? "PUT" : "POST",
      body
    });
    eventFormReset();
    showMessage("app-message", id ? "Event updated successfully." : "Event created successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

async function deleteEvent(id) {
  if (!window.confirm("Delete this event? Events with reservations cannot be deleted.")) return;
  try {
    await api(`/api/events/${encodeURIComponent(id)}`, { method: "DELETE" });
    showMessage("app-message", "Event deleted successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

function reservationEventName(reservation) {
  return eventById(reservation.eventId)?.name || `Event ${reservation.eventId}`;
}

function renderMyBookings() {
  $("my-bookings-list").innerHTML = state.reservations.map((reservation) => {
    const event = eventById(reservation.eventId);
    const isConfirmed = reservation.status === "CONFIRMED";
    return `<article class="list-card">
      <div class="list-main"><h3>${escapeHtml(reservationEventName(reservation))}</h3>
        <p>Code: ${escapeHtml(reservation.reservationCode)} · ${Number(reservation.seats)} seat(s)</p>
        <p>Amount: ${escapeHtml(money(reservation.amount))} · Status: <strong>${escapeHtml(reservation.status)}</strong></p>
        <p>${event ? escapeHtml(event.venue) + " · " + escapeHtml(dateText(event.eventDate)) : ""}</p>
      </div>
      <div class="list-actions">${isConfirmed ? `<form class="inline-edit" data-update-reservation="${escapeHtml(reservation.id)}"><input aria-label="New seat count" type="number" min="1" max="10" value="${Number(reservation.seats)}" required><button class="button button-outline" type="submit">Update seats</button></form><button class="button button-danger" data-cancel-reservation="${escapeHtml(reservation.id)}">Cancel</button>` : `<span class="pill">Cancelled</span>`}</div>
    </article>`;
  }).join("") || emptyState("You have no reservations yet.");
}

function renderAllReservations() {
  $("all-reservations-list").innerHTML = state.reservations.map((reservation) => {
    const adminActions = isAdmin() && reservation.status === "CONFIRMED"
      ? `<form class="inline-edit" data-update-reservation="${escapeHtml(reservation.id)}"><input aria-label="New seat count" type="number" min="1" max="10" value="${Number(reservation.seats)}" required><button class="button button-outline" type="submit">Update seats</button></form><button class="button button-danger" data-cancel-reservation="${escapeHtml(reservation.id)}">Cancel</button>`
      : "";
    return `<article class="list-card"><div class="list-main"><h3>${escapeHtml(reservationEventName(reservation))}</h3>
      <p>Reservation: ${escapeHtml(reservation.reservationCode)}</p>
      <p>${Number(reservation.seats)} seat(s) · ${escapeHtml(money(reservation.amount))} · ${escapeHtml(reservation.status)}</p>
      </div><div class="list-actions">${adminActions || `<span class="pill">${escapeHtml(reservation.status)}</span>`}</div></article>`;
  }).join("") || emptyState("There are no reservations for the available events.");
}

async function updateReservation(id, form) {
  const seats = Number(new FormData(form).values().next().value);
  if (!Number.isInteger(seats) || seats < 1 || seats > 10) {
    showMessage("app-message", "Seat count must be between 1 and 10.", "error");
    return;
  }
  try {
    await api(`/api/reservations/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { seats }
    });
    showMessage("app-message", "Reservation updated successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

async function cancelReservation(id) {
  if (!window.confirm("Cancel this reservation?")) return;
  try {
    await api(`/api/reservations/${encodeURIComponent(id)}`, { method: "DELETE" });
    showMessage("app-message", "Reservation cancelled successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

function renderUsers() {
  $("users-list").innerHTML = state.users.map((user) =>
    `<article class="list-card"><div class="list-main"><h3>${escapeHtml(user.fullName)}</h3><p>@${escapeHtml(user.username)} · ${escapeHtml(user.role)}</p></div>
    <div class="list-actions"><form class="inline-edit" data-update-user="${escapeHtml(user.id)}">
      <input name="fullName" aria-label="Full name" value="${escapeHtml(user.fullName)}" required>
      <select name="role" aria-label="Role"><option value="CUSTOMER" ${user.role === "CUSTOMER" ? "selected" : ""}>CUSTOMER</option><option value="ORGANIZER" ${user.role === "ORGANIZER" ? "selected" : ""}>ORGANIZER</option><option value="ADMIN" ${user.role === "ADMIN" ? "selected" : ""}>ADMIN</option></select>
      <button class="button button-outline" type="submit">Save</button>
    </form><button class="button button-danger" data-delete-user="${escapeHtml(user.id)}">Delete</button></div></article>`
  ).join("") || emptyState("No users found.");
}

async function updateUser(id, form) {
  const values = new FormData(form);
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { fullName: values.get("fullName"), role: values.get("role") }
    });
    showMessage("app-message", "User updated successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

async function deleteUser(id) {
  if (!window.confirm("Delete this user? The server will prevent deletion of your own account or a user with confirmed reservations.")) return;
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
    showMessage("app-message", "User deleted successfully.", "success");
    await refreshData();
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

async function loadStatistics() {
  try {
    const stats = await api("/api/admin/stats");
    const items = [
      ["Total users", stats.users],
      ["Total events", stats.events],
      ["Tickets sold", stats.ticketsSold],
      ["Revenue", money(stats.revenue)]
    ];
    $("statistics-content").innerHTML = items.map(([label, value]) =>
      `<div class="stat-card"><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div></div>`
    ).join("");
  } catch (error) {
    showMessage("app-message", error.message, "error");
  }
}

function emptyState(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

document.addEventListener("DOMContentLoaded", async () => {
  $("show-login").addEventListener("click", () => setAuthTab("login"));
  $("show-register").addEventListener("click", () => setAuthTab("register"));

  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await signIn($("login-username").value.trim(), $("login-password").value);
    } catch (error) {
      showMessage("auth-message", error.message, "error");
    }
  });

  $("register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const body = {
        username: $("register-username").value.trim(),
        password: $("register-password").value,
        fullName: $("register-full-name").value.trim(),
        role: "CUSTOMER"
      };
      await api("/api/auth/register", { method: "POST", token: "", body });
      showMessage("auth-message", "Account created. You can now sign in.", "success");
      $("login-username").value = body.username;
      setAuthTab("login");
      showMessage("auth-message", "Account created. Please sign in.", "success");
    } catch (error) {
      showMessage("auth-message", error.message, "error");
    }
  });

  document.querySelectorAll("[data-demo]").forEach((button) => {
    button.addEventListener("click", () => {
      const demo = button.dataset.demo;
      $("login-username").value = demo;
      $("login-password").value = demo === "admin" ? "admin123" : "organizer123";
      setAuthTab("login");
    });
  });

  $("logout-button").addEventListener("click", () => logout());
  $("event-search").addEventListener("input", renderEvents);
  $("new-event-button").addEventListener("click", () => openEventForm());
  $("close-event-form").addEventListener("click", eventFormReset);
  $("event-form").addEventListener("submit", saveEvent);

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => navigate(button.dataset.view));
  });
  document.querySelectorAll("[data-go]").forEach((button) => {
    button.addEventListener("click", () => navigate(button.dataset.go));
  });

  document.addEventListener("click", async (event) => {
    const book = event.target.closest("[data-book]");
    const editEvent = event.target.closest("[data-edit-event]");
    const removeEvent = event.target.closest("[data-delete-event]");
    const cancel = event.target.closest("[data-cancel-reservation]");
    const removeUser = event.target.closest("[data-delete-user]");

    if (book) await startBooking(book.dataset.book);
    if (editEvent) openEventForm(eventById(editEvent.dataset.editEvent));
    if (removeEvent) await deleteEvent(removeEvent.dataset.deleteEvent);
    if (cancel) await cancelReservation(cancel.dataset.cancelReservation);
    if (removeUser) await deleteUser(removeUser.dataset.deleteUser);
  });

  document.addEventListener("submit", async (event) => {
    const reservationForm = event.target.closest("[data-update-reservation]");
    const userForm = event.target.closest("[data-update-user]");
    if (reservationForm) {
      event.preventDefault();
      await updateReservation(reservationForm.dataset.updateReservation, reservationForm);
    }
    if (userForm) {
      event.preventDefault();
      await updateUser(userForm.dataset.updateUser, userForm);
    }
  });

  if (state.token) {
    try {
      await loadCurrentUser();
      $("auth-view").classList.add("hidden");
      $("workspace").classList.remove("hidden");
      $("logout-button").classList.remove("hidden");
      $("connection-status").textContent = "Signed in";
      applyRoleVisibility();
      await refreshData();
      navigate("dashboard");
    } catch (error) {
      logout("Please sign in again.");
    }
  }
});
