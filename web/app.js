const app = document.querySelector("#app");
const toastElement = document.querySelector("#toast");
const today = new Date();
const dateValue = (date = today) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const plusDays = (date, count) => { const next = new Date(date); next.setDate(next.getDate() + count); return next; };
const h = (value = "") => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const formatStationName = (value = "") => String(value ?? "").trim()
  .toLocaleLowerCase("en-IN")
  .replace(/(^|[\s/'-])([a-z])/g, (_, boundary, letter) => `${boundary}${letter.toLocaleUpperCase("en-IN")}`)
  .replace(/\b(Ksr|Smvt|Mgr|Csmt|Cst|Ltt|Ddu)\b/g, (abbr) => abbr.toLocaleUpperCase("en-IN"));
const money = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value)) : "Fare unavailable";
const formatDuration = (minutes) => Number.isFinite(Number(minutes)) ? `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m` : "Duration unavailable";
const displayDate = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`)) : "";
const days = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };
const serviceInfo = [
  ["🍽️", "Food & catering", "Pantry and onboard vending depend on the train. IRCTC eCatering offers seat delivery at participating stations.", "Train and station dependent", "https://www.ecatering.irctc.co.in/", "Open IRCTC eCatering"],
  ["🧹", "Coach cleaning & toilets", "On-board housekeeping operates on designated trains. Contact the coach attendant or report an issue through RailMadad.", "Train dependent", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["💧", "Water & coach amenities", "Water and coach amenities vary by train and stop. Ask the onboard attendant or report an issue to RailMadad.", "Train and stop dependent", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["🔌", "Charging & electrical", "Charging sockets are available only where fitted. Contact onboard staff if a socket is faulty.", "Coach dependent", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["🛏️", "Bedroll & linen", "Railway guidance lists bedrolls for eligible AC First, AC 2-Tier, and AC 3-Tier passengers.", "Class and train dependent", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["🩺", "Medical assistance", "Contact the TTE or train staff for onboard first-aid help. For urgent assistance, call 139.", "Onboard staff and first aid", "tel:139", "Call 139"],
  ["🛡️", "Security / RPF", "For immediate safety concerns, contact railway security through RailMadad or call 139.", "Emergency support", "tel:139", "Call 139"],
  ["♿", "Accessibility & wheelchair", "Wheelchair and battery-vehicle support is mainly available at participating stations. Availability varies locally.", "Station dependent", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["🧑‍✈️", "TTE / coach attendant", "Contact the TTE, train superintendent, guard, or coach attendant for onboard assistance.", "Crew varies by train", "https://railmadad.indianrailways.gov.in/", "Open RailMadad"],
  ["🏢", "Station facilities", "Waiting rooms, cloak rooms, and other facilities vary by station. Check with station staff for current access and charges.", "Station dependent", "https://www.indianrail.gov.in/", "Railway enquiry"],
];

const state = {
  view: "search",
  from: null,
  to: null,
  fromText: "",
  toText: "",
  date: dateValue(plusDays(today, 1)),
  quota: "GN",
  match: "station",
  trains: [],
  searched: false,
  loading: false,
  error: "",
  errorCode: "",
  sort: "departure",
  suggestions: { from: [], to: [] },
  stationLookup: {
    from: { loading: false, error: "" },
    to: { loading: false, error: "" },
  },
  selectedClass: {},
  availability: {},
  detail: null,
  detailLoading: false,
  detailError: "",
  liveTrain: "",
  liveDate: dateValue(),
  journeyTrain: "",
  journeyDate: dateValue(),
  journey: null,
  journeyLoading: false,
  journeyError: "",
  authUser: null,
  authReady: false,
  authOpen: false,
  authMode: "signin",
  authNotice: "",
  authBusy: false,
};
let supabaseClient = null;
const suggestionTimers = { from: null, to: null };
const suggestionRequests = { from: 0, to: 0 };

async function api(params) {
  const response = await fetch(`/api/railcore?${new URLSearchParams(params)}`, { headers: { Accept: "application/json" } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const error = new Error(body.error?.message || body.message || "Railway data could not be loaded. Please try again.");
    error.code = body.error?.code || body.code || "API_ERROR";
    error.status = response.status;
    throw error;
  }
  return body;
}

function iconTrain() {
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" stroke="currentColor" stroke-width="1.7"/><path d="M4 11h16M8 7h.01M16 7h.01M8 15h8M8 22l2-3m6 3-2-3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
}

function logo() {
  return `<span class="brand-mark">${iconTrain()}</span><span>track<em>line</em></span>`;
}

function shell(content) {
  const nav = [["search", "Find trains"], ["journey", "My journey"], ["formation", "Coach formation"], ["live", "Live status"], ["services", "Onboard services"]];
  return `<div class="app-shell rail-app">
    <header class="topbar"><div class="topbar-inner"><a class="brand" href="#" data-view="search" aria-label="Trackline home">${logo()}</a>
      <button class="mobile-menu" type="button" aria-label="Toggle menu" data-menu>☰</button>
      <nav class="main-nav" aria-label="Main navigation">${nav.map(([view, label]) => `<button class="nav-button ${state.view === view ? "active" : ""}" data-view="${view}" type="button">${label}</button>`).join("")}<button class="account-button" type="button" data-auth-open>${state.authUser ? `<span class="account-avatar">${h((state.authUser.email || "U").slice(0, 1).toUpperCase())}</span><span>${h(state.authUser.email || "Account")}</span>` : "Sign in"}</button></nav>
    </div></header>
    <main class="main">${content}</main>
    <footer class="footer"><strong>Trackline</strong> · Railway information by RailCore, an independent data provider. Confirm important travel details with official railway sources. Ticket booking is handled by IRCTC.</footer>
  </div>${renderAuthDialog()}`;
}

function renderAuthDialog() {
  if (!state.authOpen) return "";
  const configured = Boolean(supabaseClient);
  const mode = state.authMode;
  const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : mode === "update" ? "Choose a new password" : state.authUser ? "Your account" : "Welcome back";
  return `<div class="auth-backdrop" data-auth-backdrop><section class="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button class="auth-close" type="button" aria-label="Close" data-auth-close>×</button><div class="eyebrow">Trackline account</div><h2 id="auth-title">${title}</h2>
    ${state.authUser ? `<div class="auth-account-info"><span class="account-avatar">${h((state.authUser.email || "U").slice(0, 1).toUpperCase())}</span><strong>${h(state.authUser.email || "Signed in")}</strong><small>Authenticated with Supabase</small><button class="primary-button" type="button" data-auth-signout ${state.authBusy ? "disabled" : ""}>${state.authBusy ? "Signing out…" : "Sign out"}</button></div>` : !configured ? `<div class="auth-config-message"><strong>Authentication setup needed</strong><p>Add <code>SUPABASE_URL</code> and <code>SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code>, rebuild the site, and restart the local server.</p></div>` : `<p class="auth-intro">Sign in to Trackline or create an account with your email.</p>
      <form class="auth-form" id="auth-form">${mode !== "update" ? `<label for="auth-email">Email</label><input id="auth-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required />` : ""}${mode === "signup" ? `<label for="auth-name">Name <span>(optional)</span></label><input id="auth-name" name="name" autocomplete="name" placeholder="Your name" />` : ""}${mode !== "reset" ? `<label for="auth-password">${mode === "update" ? "New password" : "Password"}</label><input id="auth-password" name="password" type="password" minlength="8" autocomplete="${mode === "signup" || mode === "update" ? "new-password" : "current-password"}" required />` : ""}<button class="primary-button" type="submit" ${state.authBusy ? "disabled" : ""}>${state.authBusy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : mode === "update" ? "Save new password" : "Sign in"}</button></form>
      ${mode === "signin" ? `<div class="auth-switch"><button type="button" data-auth-mode="reset">Forgot password?</button><button type="button" data-auth-mode="signup">Create an account</button></div>` : mode !== "update" ? `<div class="auth-switch"><button type="button" data-auth-mode="signin">Back to sign in</button></div>` : ""}`}
    ${state.authNotice ? `<p class="auth-notice" role="status">${h(state.authNotice)}</p>` : ""}
    <small class="auth-footnote">Your account is managed by Supabase. Train search remains available without signing in.</small>
  </section></div>`;
}

async function initializeSupabaseAuth() {
  const config = window.TRACKLINE_SUPABASE_CONFIG || {};
  if (!config.url || !config.publishableKey) return;
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabaseClient = createClient(config.url, config.publishableKey);
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    state.authUser = data.session?.user || null;
    state.authReady = true;
    supabaseClient.auth.onAuthStateChange((event, session) => {
      state.authUser = session?.user || null;
      state.authNotice = "";
      if (event === "PASSWORD_RECOVERY") { state.authMode = "update"; state.authOpen = true; }
      render();
    });
  } catch (error) {
    console.error("Supabase authentication could not initialize", error);
    state.authNotice = "Authentication could not connect. Check your Supabase URL, publishable key, and network connection.";
  }
  render();
}

async function submitAuth(form) {
  if (!supabaseClient) return;
  const values = new FormData(form);
  const email = String(values.get("email") || "").trim();
  const password = String(values.get("password") || "");
  state.authBusy = true;
  state.authNotice = "";
  render();
  try {
    if (state.authMode === "signup") {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: String(values.get("name") || "").trim() },
        },
      });
      if (error) throw error;
      if (!data.session) state.authNotice = "Check your email for the confirmation link, then come back to sign in.";
      else { state.authNotice = "Account created."; state.authOpen = false; }
    } else if (state.authMode === "reset") {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) throw error;
      state.authNotice = "If the address is registered, Supabase will send a password reset link.";
    } else if (state.authMode === "update") {
      const { error } = await supabaseClient.auth.updateUser({ password });
      if (error) throw error;
      state.authNotice = "Password updated.";
      state.authOpen = false;
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      state.authNotice = "Signed in.";
      state.authOpen = false;
    }
  } catch (error) {
    state.authNotice = error.message || "Authentication failed. Please try again.";
  } finally {
    state.authBusy = false;
    render();
  }
}

async function signOut() {
  if (!supabaseClient) return;
  state.authBusy = true;
  render();
  const { error } = await supabaseClient.auth.signOut();
  state.authBusy = false;
  state.authNotice = error ? error.message : "You are signed out.";
  render();
}

function stationField(label, field) {
  const chosen = state[field];
  const suggestions = state.suggestions[field] || [];
  const lookup = state.stationLookup[field];
  const hint = chosen
    ? `${h(formatStationName(chosen.display_name || chosen.station_name))} · ${h(chosen.station_code)}`
    : lookup.error
      ? "Station lookup needs setup"
      : lookup.loading
        ? "Searching stations…"
        : "Type at least 2 characters, then choose a station";
  return `<div class="field station-field"><label for="${field}">${label}</label><input id="${field}" name="${field}" value="${h(state[`${field}Text`] || formatStationName(chosen?.display_name || chosen?.station_name || ""))}" autocomplete="off" placeholder="Type station or city" required aria-describedby="${field}-help" />
    <small class="field-hint ${lookup.error ? "field-hint-error" : ""}" id="${field}-help" aria-live="polite">${hint}</small>
    <div class="station-suggestions" id="${field}-suggestions" role="listbox" aria-label="${label} suggestions">${suggestions.map((station, index) => `<button type="button" class="station-suggestion" role="option" data-station-choice="${field}" data-station-index="${index}"><strong>${h(formatStationName(station.display_name || station.station_name))}</strong><small>${h(station.station_code)}${station.city ? ` · ${h(formatStationName(station.city))}` : ""}</small></button>`).join("")}</div></div>`;
}

function renderSearchForm() {
  return `<form class="booking-card rail-search-card" id="search-form">
    <div class="booking-heading"><div><div class="eyebrow">Live railway data</div><h2>Find trains for your journey</h2></div><div class="schedule-tools"><label class="match-toggle"><input type="checkbox" id="city-match" ${state.match === "city" ? "checked" : ""}/> Include nearby city stations</label><button class="swap-button" type="button" data-swap>Swap route ↔</button></div></div>
    <div class="search-grid">${stationField("From station", "from")}${stationField("To station", "to")}
      <div class="field"><label for="journey-date">Journey date</label><input id="journey-date" name="date" type="date" min="${dateValue()}" value="${h(state.date)}" required /></div>
      <div class="field"><label for="quota">Quota</label><select id="quota" name="quota"><option value="GN" ${state.quota === "GN" ? "selected" : ""}>General</option><option value="TQ" ${state.quota === "TQ" ? "selected" : ""}>Tatkal</option></select></div>
      <button class="search-button" type="submit" ${state.loading ? "disabled" : ""}>${state.loading ? "Searching…" : "Search live trains →"}</button>
    </div>
  </form>`;
}

function summaryFor(train, classCode) {
  return (train.availability_summary || []).find((item) => item.class_code === classCode) || null;
}

function sortedTrains() {
  const trains = [...state.trains];
  if (state.sort === "duration") return trains.sort((a, b) => (a.duration_minutes || Infinity) - (b.duration_minutes || Infinity));
  if (state.sort === "fare") return trains.sort((a, b) => (summaryFor(a, state.selectedClass[a.train_number] || a.classes?.[0])?.fare ?? Infinity) - (summaryFor(b, state.selectedClass[b.train_number] || b.classes?.[0])?.fare ?? Infinity));
  return trains.sort((a, b) => (a.departure_time || "").localeCompare(b.departure_time || ""));
}

function classSelect(train) {
  const classes = train.classes || [];
  const selected = state.selectedClass[train.train_number] || classes[0] || "";
  return `<label class="class-picker">Class <select data-class-for="${h(train.train_number)}">${classes.map((code) => `<option value="${h(code)}" ${code === selected ? "selected" : ""}>${h(code)}</option>`).join("")}</select></label>`;
}

function availabilityMarkup(train) {
  const chosenClass = state.selectedClass[train.train_number] || train.classes?.[0] || "";
  const live = state.availability[`${train.train_number}:${chosenClass}`];
  const summary = summaryFor(train, chosenClass);
  const data = live?.classes?.[0] || summary;
  if (!data) return `<div class="rail-availability"><strong>Availability not provided</strong><small>Check seats for current information.</small></div>`;
  const status = data.availability_text || data.text || data.status || "Status unavailable";
  const fare = data.total_fare ?? data.fare;
  const updated = data.last_updated_at ? new Date(data.last_updated_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "Update time unavailable";
  const fresh = Boolean(live);
  return `<div class="rail-availability"><strong>${h(status)}</strong>${fare != null ? `<span>${money(fare)}</span>` : ""}<small>${fresh ? "Refreshed just now" : `Provider summary · ${h(updated)}`}</small></div>`;
}

function trainCard(train) {
  const trainNumber = String(train.train_number || "");
  const runningDays = (train.running_days || []).map((day) => days[day] || day).join(" · ") || "Running days unavailable";
  const status = state.availability[`${trainNumber}:${state.selectedClass[trainNumber] || train.classes?.[0] || ""}`];
  return `<article class="train-card rail-train-card">
    <div class="train-name"><span class="train-icon">${iconTrain()}</span><span><strong>${h(train.extended_train_name || train.train_name || "Train")}</strong><small>${h(trainNumber)} · ${h(train.train_type || "Train")}</small></span></div>
    <div class="route-times"><div class="station"><strong>${h(train.departure_time || "—")}</strong><small>${h(train.from_station_name || train.from_station_code || "Origin")}</small></div><span class="journey-line"></span><div class="station"><strong>${h(train.arrival_time || "—")}</strong><small>${h(train.to_station_name || train.to_station_code || "Destination")}</small></div></div>
    <div class="duration">${h(formatDuration(train.duration_minutes))}<small>${train.distance_km != null ? `${h(train.distance_km)} km` : "Scheduled segment"}</small>${classSelect(train)}</div>
    ${availabilityMarkup(train)}
    <div class="fare-select"><button class="outline-button" type="button" data-check-seats="${h(trainNumber)}">${status ? "Refresh seats" : "Check seats"}</button><button class="text-button" type="button" data-journey-train="${h(trainNumber)}">Plan journey</button><button class="text-button" type="button" data-train-detail="schedule" data-train="${h(trainNumber)}">Schedule</button><button class="text-button" type="button" data-train-detail="coach" data-train="${h(trainNumber)}">Formation</button><a class="text-button" href="https://www.irctc.co.in/nget/train-search" target="_blank" rel="noreferrer">Book on IRCTC ↗</a><small>Runs ${h(runningDays)}</small></div>
  </article>`;
}

function renderResults() {
  if (!state.searched) return `<section class="live-intro"><span class="eyebrow">Plan with current data</span><h1>Indian railway journeys, without the made-up timetable.</h1><p>Search real trains by station and date. See scheduled times, class availability, fares, full routes, and coach order where the provider has data.</p><div class="live-chips"><span>Live API search</span><span>Actual train numbers</span><span>Coach formation</span></div></section>`;
  if (state.loading) return `<div class="empty-state rail-state"><span class="spinner" aria-hidden="true"></span><strong>Searching railway data…</strong><p>Getting trains for ${h(state.from?.display_name)} to ${h(state.to?.display_name)} on ${h(displayDate(state.date))}.</p></div>`;
  if (state.errorCode === "NO_TRAINS_FOUND") return renderNoTrains();
  if (state.error) return `<div class="empty-state rail-state error-state"><strong>Railway data could not be loaded</strong><p>${h(state.error)}</p><button type="button" class="outline-button" data-retry-search>Try again</button></div>`;
  if (!state.trains.length) return renderNoTrains();
  return `<section class="results-section"><div class="section-top"><div><div class="eyebrow">${h(displayDate(state.date))} · ${h(state.quota === "GN" ? "General" : "Tatkal")} quota</div><h2>${h(state.from?.display_name)} → ${h(state.to?.display_name)}</h2><p>${state.trains.length} trains · Source: RailCore journey search</p></div><div class="results-tools"><label for="result-sort">Sort by</label><select id="result-sort"><option value="departure" ${state.sort === "departure" ? "selected" : ""}>Departure</option><option value="duration" ${state.sort === "duration" ? "selected" : ""}>Journey time</option><option value="fare" ${state.sort === "fare" ? "selected" : ""}>Fare</option></select></div></div>
    <div class="rail-result-note">Availability summaries can be older than the search. Use <strong>Check seats</strong> to request a fresh figure.</div><div class="train-list">${sortedTrains().map(trainCard).join("")}</div></section>`;
}

function renderNoTrains() {
  const from = formatStationName(state.from?.display_name || state.from?.station_name || state.from?.station_code || "origin");
  const to = formatStationName(state.to?.display_name || state.to?.station_name || state.to?.station_code || "destination");
  const details = state.errorCode === "NO_TRAINS_FOUND" || !state.error
    ? `No trains were found from ${from} to ${to} on ${displayDate(state.date)}.`
    : state.error;
  return `<div class="empty-state rail-state"><strong>No trains found</strong><p>${h(details)}</p>${state.match === "city" ? `<p>Try another date or choose different stations.</p>` : `<p>Try searching nearby stations in these cities.</p><button type="button" class="outline-button" data-search-nearby>Search nearby city stations</button>`}</div>`;
}

function renderSearch() {
  return `<section class="rail-hero"><div class="hero-copy"><div class="eyebrow">Trackline rail search</div><h1>Real train data for your next journey.</h1><p>Search routes, inspect seat availability, check live running status, and view train coach formation.</p></div><div class="hero-art" aria-hidden="true"><div class="hero-sun"></div><div class="hero-orbit"></div><svg class="hero-train" viewBox="0 0 330 130" fill="none"><path d="M16 91h272a17 17 0 0 0 17-17V50c0-18-13-32-31-32H98c-23 0-43 10-57 27L16 64v27Z" fill="#fff"/><path d="M97 28h54v34H72l25-34Zm65 0h51v34h-51V28Zm62 0h42c10 0 19 7 22 17l6 17h-70V28Z" fill="#bad2ff"/><path d="M16 73h289v17a17 17 0 0 1-17 17H33a17 17 0 0 1-17-17V73Z" fill="#dce9ff"/><path d="M27 73h273" stroke="#4c78d4" stroke-width="5"/><circle cx="80" cy="108" r="12" fill="#244d9b"/><circle cx="254" cy="108" r="12" fill="#244d9b"/></svg><div class="hero-line"></div></div></section>
    ${renderSearchForm()}${renderResults()}${renderTrainDetails()}`;
}

function renderFormation() {
  const detail = state.detail?.kind === "coach" ? state.detail.data : null;
  const items = detail?.coach_position || detail?.vehicles || detail?.coaches || detail?.formation_items || [];
  const formation = detail?.formation || items.map((item) => item.coach_name || item.label || item.coach_label || item.coach_number || item.type).filter(Boolean).join(" — ");
  return `<section class="page-title"><div class="eyebrow">Rake details</div><h1>Train coach formation</h1><p>Look up a train to see its coach order from the front, classes, and available rake details.</p></section>
    <form class="panel rail-lookup-form" id="formation-form"><div class="field"><label for="formation-number">Train number</label><input id="formation-number" name="train" inputmode="numeric" pattern="[A-Za-z0-9]{4,6}" placeholder="For example, 12656" value="${h(state.detail?.train || "")}" required /></div><button class="primary-button" type="submit" ${state.detailLoading ? "disabled" : ""}>${state.detailLoading ? "Loading…" : "Get coach formation"}</button></form>
    ${state.detailError ? `<div class="empty-state error-state"><strong>Formation lookup failed</strong><p>${h(state.detailError)}</p></div>` : ""}
    ${detail ? `<section class="panel formation-panel"><div class="section-top"><div><div class="eyebrow">${h(detail.train_type || "Train")} · ${h(detail.train_number)}</div><h2>${h(detail.train_name || "Coach formation")}</h2><p>${h(detail.source_station?.name || "Origin")} → ${h(detail.destination_station?.name || "Destination")}</p></div><span class="formation-count">${h(detail.total_coaches ?? items.length)} coaches</span></div><div class="formation-string"><strong>Order from front</strong><p>${h(formation || "Coach order not provided by the API")}</p></div><div class="class-summary">${(detail.class_summary || []).map((item) => `<span><strong>${h(item.coaches)}</strong> ${h(item.class_name || item.class_code)}</span>`).join("")}</div><div class="coach-list">${items.map((item, index) => `<article class="coach-item"><span class="coach-position">${h(item.position_from_engine ?? item.sequence ?? index + 1)}</span><strong>${h(item.coach_name || item.label || item.coach_label || item.coach_number || item.type || "Coach")}</strong><span>${h(item.class_name || item.class_code || item.coach_type || "Vehicle")}</span>${item.locomotive_end ? `<small>${h(item.locomotive_end)}</small>` : ""}</article>`).join("")}</div><small class="source-note">Rake ${h(detail.rake_type || "")} · composition ${h(detail.composition_basis || "provider data")}${detail.push_pull ? " · push-pull" : ""}</small></section>` : `<div class="empty-state rail-state"><strong>Enter a train number to view its formation</strong><p>Coach-position information is shown only when the provider has a current composition for that train.</p></div>`}`;
}

function renderLive() {
  const live = state.detail?.kind === "live" ? state.detail.data : null;
  const stops = live?.stations || live?.stops || [];
  return `<section class="page-title"><div class="eyebrow">Live running information</div><h1>Live train status</h1><p>Check the train’s current position, delay, and reported station times.</p></section>
    <form class="panel rail-lookup-form" id="live-form"><div class="field"><label for="live-number">Train number</label><input id="live-number" name="train" inputmode="numeric" pattern="[A-Za-z0-9]{4,6}" placeholder="For example, 12951" value="${h(state.liveTrain)}" required /></div><div class="field"><label for="live-date">Run date</label><input id="live-date" name="date" type="date" value="${h(state.liveDate)}" required /></div><button class="primary-button" type="submit" ${state.detailLoading ? "disabled" : ""}>${state.detailLoading ? "Checking…" : "Check live status"}</button></form>
    ${state.detailError ? `<div class="empty-state error-state"><strong>Live status could not be loaded</strong><p>${h(state.detailError)}</p></div>` : ""}
    ${live ? `<section class="panel live-panel"><div class="eyebrow">${h(live.train_number)} · ${h(live.journey_date || "")}</div><h2>${h(live.train_name || "Train status")}</h2><p class="live-status-text">${h(live.status_text || live.status || "Status returned")}</p><div class="live-metrics"><div><small>Current station</small><strong>${h(live.current_station_name || "Not reported")}</strong></div><div><small>Delay</small><strong>${live.delay_minutes != null ? `${h(live.delay_minutes)} min` : "Not reported"}</strong></div><div><small>Expected destination</small><strong>${h(live.eta_destination_at || "Not reported")}</strong></div><div><small>Next stop</small><strong>${h(live.next_stop?.station_name || live.next_stop?.name || "Not reported")}</strong></div><div><small>Last report</small><strong>${h(live.meta?.freshness?.retrieved_at || "Time not provided")}</strong></div></div><div class="route-table">${stops.map((stop) => `<div class="route-row"><strong>${h(stop.station_code || "")}</strong><span>${h(stop.station_name || "Station")}</span><span>${h(stop.actual_arrival || stop.expected_arrival || stop.arrival_time || "—")}</span><span>${h(stop.actual_departure || stop.expected_departure || stop.departure_time || "—")}</span><small>${stop.delay_minutes != null ? `${h(stop.delay_minutes)} min` : ""}</small></div>`).join("")}</div><small class="source-note">Live information may change. Confirm with railway displays and announcements.</small></section>` : ""}`;
}

function renderJourney() {
  const journey = state.journey;
  const schedule = journey?.schedule || {};
  const live = journey?.live || {};
  const stops = schedule.stops || schedule.route || schedule.stations || [];
  const currentCode = String(live.current_station_code || live.current_station?.station_code || "").toUpperCase();
  const currentIndex = stops.findIndex((stop) => String(stop.station_code || stop.code || "").toUpperCase() === currentCode);
  const progress = Number(live.progress_percent);
  const hasProgress = Number.isFinite(progress) && progress >= 0;
  return `<section class="page-title"><div class="eyebrow">Journey explorer · passenger support</div><h1>My train journey</h1><p>Follow the reported train position, explore scheduled stops, and reach official passenger support.</p></section>
    <form class="panel rail-lookup-form journey-form" id="journey-form"><div class="field"><label for="journey-number">Train number</label><input id="journey-number" name="train" inputmode="numeric" pattern="[A-Za-z0-9]{4,6}" placeholder="For example, 12951" value="${h(state.journeyTrain)}" required /></div><div class="field"><label for="journey-date">Journey date</label><input id="journey-date" name="date" type="date" value="${h(state.journeyDate)}" required /></div><button class="primary-button" type="submit" ${state.journeyLoading ? "disabled" : ""}>${state.journeyLoading ? "Loading journey…" : "Open my journey"}</button></form>
    ${state.journeyError ? `<div class="empty-state error-state"><strong>Journey data could not be loaded</strong><p>${h(state.journeyError)}</p></div>` : ""}
    ${state.journeyLoading ? `<div class="empty-state rail-state"><span class="spinner" aria-hidden="true"></span><strong>Loading schedule and live status…</strong><p>Live position is available only when RailCore has a current report for this train and date.</p></div>` : ""}
    ${journey ? `<section class="journey-dashboard">
      <article class="panel journey-overview"><div class="section-top"><div><div class="eyebrow">${h(schedule.train_number || state.journeyTrain)} · ${h(displayDate(state.journeyDate))}</div><h2>${h(schedule.train_name || live.train_name || "Train journey")}</h2><p>${h(schedule.source_station?.name || schedule.source_station_name || stops[0]?.station_name || "Origin")} → ${h(schedule.destination_station?.name || schedule.destination_station_name || stops.at(-1)?.station_name || "Destination")}</p></div><button type="button" class="outline-button" data-share-journey>Share journey</button></div>
        ${live.status_text || live.status ? `<p class="live-status-text">${h(live.status_text || live.status)}</p>` : `<p class="journey-data-note">${journey.liveError ? `Live status unavailable: ${h(journey.liveError)}. ` : "Live train position is not available for this journey right now. "}The route below is the published schedule.</p>`}
        <div class="journey-metrics"><div><small>Current station</small><strong>${h(live.current_station_name || "Not reported")}</strong></div><div><small>Delay</small><strong>${live.delay_minutes != null ? `${h(live.delay_minutes)} min` : "Not reported"}</strong></div><div><small>Next stop</small><strong>${h(live.next_stop?.station_name || live.next_stop?.name || "Not reported")}</strong></div><div><small>Destination ETA</small><strong>${h(live.eta_destination_at || "Not reported")}</strong></div></div>
        ${hasProgress ? `<div class="journey-progress"><div><strong>Reported route progress</strong><span>${Math.round(Math.min(100, progress))}%</span></div><progress max="100" value="${Math.min(100, progress)}">${Math.min(100, progress)}%</progress></div>` : ""}
        <small class="source-note">${live.meta?.freshness?.retrieved_at ? `Live report retrieved ${h(live.meta.freshness.retrieved_at)}.` : "Live report time not provided."} Railway status can change; confirm with station displays and announcements.</small>
      </article>
      <article class="panel journey-stops"><div class="section-top"><div><div class="eyebrow">Journey timeline</div><h2>Stops along your route</h2><p>${stops.length ? `${stops.length} scheduled stops from the train schedule` : "Stop details are not available from the provider"}</p></div></div>
        ${stops.length ? `<ol class="journey-timeline">${stops.map((stop, index) => {
          const code = String(stop.station_code || stop.code || "").toUpperCase();
          const isCurrent = Boolean(currentCode && code === currentCode);
          const phase = currentIndex >= 0 ? (index < currentIndex ? "visited" : index === currentIndex ? "current" : "upcoming") : "scheduled";
          return `<li class="journey-stop ${phase}"><span class="journey-stop-marker" aria-hidden="true"></span><div class="journey-stop-copy"><strong>${h(stop.station_name || stop.name || "Station")}${isCurrent ? `<span class="current-badge">Current</span>` : ""}</strong><small>${h(code)}${stop.halt_minutes != null ? ` · ${h(stop.halt_minutes)} min halt` : ""}</small></div><div class="journey-stop-times"><span>Arr ${h(stop.actual_arrival || stop.expected_arrival || stop.arrival_time || "—")}</span><span>Dep ${h(stop.actual_departure || stop.expected_departure || stop.departure_time || "—")}</span></div></li>`;
        }).join("")}</ol>` : `<div class="journey-data-note">The provider did not return scheduled stops for this train.</div>`}
      </article>
      <article class="panel safety-panel"><div class="eyebrow">Passenger safety</div><h2>Help is one tap away</h2><p>For an urgent security or medical concern, contact railway support directly. This website does not dispatch emergency services.</p><div class="safety-actions"><a href="tel:139" class="primary-button">Call railway helpline 139</a><a href="tel:112" class="outline-button">Call emergency 112</a><a href="https://railmadad.indianrailways.gov.in/" target="_blank" rel="noreferrer" class="outline-button">Open RailMadad ↗</a></div><div class="safety-note"><strong>Share with someone you trust</strong><span>Share the train, travel date, and reported current station using your device’s share sheet. No passenger or seat details are included.</span><button type="button" class="text-button" data-share-journey>Share journey details</button></div><small class="source-note">Officer assignments and coach-level security coverage are not provided here. Use official railway channels for verified assistance.</small></article>
    </section>` : ""}`;
}

function renderServices() {
  return `<section class="page-title"><div class="eyebrow">Passenger support</div><h1>On-board services</h1><p>Common onboard and station services, with official contact channels where available.</p></section>
    <div class="service-alert"><strong>Urgent medical or security issue?</strong><span>Call RailMadad at 139 or contact the TTE / train staff immediately.</span><a href="tel:139" class="primary-button">Call 139</a></div>
    <div class="service-grid">${serviceInfo.map(([icon, title, description, availability, link, label]) => `<article class="service-card"><div class="service-card-top"><span class="service-icon" aria-hidden="true">${icon}</span><span class="service-group">${h(availability)}</span></div><h2>${h(title)}</h2><p>${h(description)}</p><a class="service-action" href="${h(link)}" ${link.startsWith("http") ? 'target="_blank" rel="noreferrer"' : ""}>${h(label)} ↗</a></article>`).join("")}</div>
    <p class="service-disclaimer">Service availability varies by train, coach, and station. Food orders and urgent reports use the linked railway channels; this website does not dispatch staff or issue tickets.</p>`;
}

function renderTrainDetails() {
  if (!state.detail || !["schedule", "coach"].includes(state.detail.kind)) return "";
  const data = state.detail.data;
  const stops = data.stops || data.route || [];
  const items = state.detail.kind === "coach" ? (data.coach_position || data.vehicles || data.coaches || []) : stops;
  return `<section class="panel inline-detail" id="train-detail"><div class="section-top"><div><div class="eyebrow">${state.detail.kind === "coach" ? "Coach formation" : "Train schedule"} · ${h(data.train_number || state.detail.train)}</div><h2>${h(data.train_name || data.extended_train_name || "Train details")}</h2><p>${h(data.source_station?.name || data.source_station_name || data.source_station_code || "Origin")} → ${h(data.destination_station?.name || data.destination_station_name || data.destination_station_code || "Destination")}</p></div><button class="text-button" type="button" data-close-detail>Close</button></div>
    ${state.detail.kind === "coach" ? `<div class="formation-string"><strong>Coach order from front</strong><p>${h(data.formation || items.map((item) => item.coach_name || item.label || item.coach_label || item.coach_number || item.type).filter(Boolean).join(" — ") || "Not provided")}</p></div><div class="class-summary">${(data.class_summary || []).map((item) => `<span><strong>${h(item.coaches)}</strong> ${h(item.class_name || item.class_code)}</span>`).join("")}</div><div class="coach-list">${items.map((item, index) => `<article class="coach-item"><span class="coach-position">${h(item.position_from_engine ?? item.sequence ?? index + 1)}</span><strong>${h(item.coach_name || item.label || item.coach_label || item.coach_number || item.type || "Coach")}</strong><span>${h(item.class_name || item.class_code || item.coach_type || "Vehicle")}</span></article>`).join("")}</div>` : `<div class="route-table">${items.map((stop) => `<div class="route-row"><strong>${h(stop.station_code || "")}</strong><span>${h(stop.station_name || "Station")}</span><span>${h(stop.arrival_time || "—")}</span><span>${h(stop.departure_time || "—")}</span><small>${h(stop.halt_minutes != null ? `${stop.halt_minutes} min` : "")}</small></div>`).join("")}</div>`}
    <small class="source-note">RailCore data · confirm important details through official railway sources.</small></section>`;
}

function render() {
  const content = state.view === "journey" ? renderJourney() : state.view === "formation" ? renderFormation() : state.view === "live" ? renderLive() : state.view === "services" ? renderServices() : renderSearch();
  app.innerHTML = shell(content);
}

function showToast(message) {
  toastElement.textContent = message;
  toastElement.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toastElement.classList.remove("show"), 3000);
}

function setFieldText(field, value) {
  state[`${field}Text`] = value;
  if (state[field]?.display_name !== value) state[field] = null;
}

async function lookupStations(field, query) {
  const requestId = ++suggestionRequests[field];
  const normalizedQuery = query.trim();
  const target = document.querySelector(`#${field}-suggestions`);
  const hint = document.querySelector(`#${field}-help`);
  state.stationLookup[field] = { loading: false, error: "" };
  if (query.trim().length < 2) {
    state.suggestions[field] = [];
    target?.replaceChildren();
    if (hint) { hint.textContent = "Type at least 2 characters, then choose a station"; hint.classList.remove("field-hint-error"); }
    return;
  }
  state.stationLookup[field].loading = true;
  if (target) target.innerHTML = `<div class="station-lookup-message" role="status">Searching stations…</div>`;
  if (hint) { hint.textContent = "Searching stations…"; hint.classList.remove("field-hint-error"); }
  try {
    const result = await api({ action: "stations", q: normalizedQuery, limit: "7" });
    if (requestId !== suggestionRequests[field] || document.querySelector(`#${field}`)?.value.trim() !== normalizedQuery) return;
    state.suggestions[field] = result.data?.results || [];
    state.stationLookup[field] = { loading: false, error: "" };
    if (!target) return;
    target.innerHTML = state.suggestions[field].map((station, index) => `<button type="button" class="station-suggestion" role="option" data-station-choice="${field}" data-station-index="${index}"><strong>${h(formatStationName(station.display_name || station.station_name))}</strong><small>${h(station.station_code)}${station.city ? ` · ${h(formatStationName(station.city))}` : ""}</small></button>`).join("") || `<div class="station-lookup-message" role="status">No stations matched “${h(normalizedQuery)}”. Try a station name, city, or station code.</div>`;
    if (hint) hint.textContent = state.suggestions[field].length ? "Choose a station from the suggestions" : "No matching stations";
  } catch (error) {
    if (requestId !== suggestionRequests[field] || document.querySelector(`#${field}`)?.value.trim() !== normalizedQuery) return;
    state.suggestions[field] = [];
    const message = error.code === "RAILCORE_NOT_CONFIGURED"
      ? window.location.hostname.endsWith(".vercel.app")
        ? "Railway data is not configured. Add RAILCORE_KEY in Vercel → Project Settings → Environment Variables, then redeploy."
        : "No RailCore key is configured. Set RAILCORE_KEY in .env.local, then restart npm run dev."
      : error.message || "Station lookup is temporarily unavailable. Try again.";
    state.stationLookup[field] = { loading: false, error: message };
    if (target) target.innerHTML = `<div class="station-lookup-error" role="alert">${h(message)}</div>`;
    if (hint) {
      hint.textContent = error.code === "RAILCORE_NOT_CONFIGURED" ? "Station lookup needs setup" : "Station search unavailable";
      hint.classList.add("field-hint-error");
    }
  }
}

async function submitSearch() {
  state.loading = true;
  state.error = "";
  state.errorCode = "";
  state.searched = true;
  state.trains = [];
  state.detail = null;
  render();
  try {
    const result = await api({ action: "search", from: state.from.station_code, to: state.to.station_code, date: state.date, quota: state.quota, match: state.match });
    state.trains = result.data?.trains || [];
    state.loading = false;
  } catch (error) {
    state.loading = false;
    state.error = error.message;
    state.errorCode = error.code || "";
  }
  render();
}

async function loadTrainDetail(kind, trainNumber) {
  state.detailLoading = true;
  state.detailError = "";
  state.detail = null;
  state.view = "search";
  render();
  try {
    const result = await api({ action: kind, train: trainNumber });
    state.detail = { kind, train: trainNumber, data: result.data || {} };
  } catch (error) {
    state.detailError = error.message;
    showToast(error.message);
  } finally {
    state.detailLoading = false;
    render();
    document.querySelector("#train-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function refreshAvailability(train) {
  const classCode = state.selectedClass[train.train_number] || train.classes?.[0];
  if (!classCode) return showToast("No class data was returned for this train.");
  const key = `${train.train_number}:${classCode}`;
  showToast(`Checking ${classCode} availability…`);
  try {
    const result = await api({ action: "availability", train: train.train_number, from: train.from_station_code, to: train.to_station_code, date: state.date, class: classCode, quota: state.quota });
    state.availability[key] = result.data?.classes?.[0] ? { classes: [result.data.classes[0]] } : result.data;
    render();
  } catch (error) {
    showToast(error.message);
  }
}

async function submitFormation(trainNumber) {
  if (!/^[A-Z0-9]{4,6}$/i.test(trainNumber)) return showToast("Enter a valid 4–6 character train number.");
  state.detailLoading = true;
  state.detailError = "";
  state.detail = null;
  render();
  try {
    const result = await api({ action: "coach", train: trainNumber.toUpperCase() });
    state.detail = { kind: "coach", train: trainNumber.toUpperCase(), data: result.data || {} };
  } catch (error) { state.detailError = error.message; }
  state.detailLoading = false;
  render();
}

async function submitLive(trainNumber, date) {
  if (!/^[A-Z0-9]{4,6}$/i.test(trainNumber)) return showToast("Enter a valid 4–6 character train number.");
  state.detailLoading = true;
  state.detailError = "";
  state.detail = null;
  state.liveTrain = trainNumber.toUpperCase();
  state.liveDate = date;
  render();
  try {
    const result = await api({ action: "live", train: state.liveTrain, date });
    state.detail = { kind: "live", train: state.liveTrain, data: result.data || {} };
  } catch (error) { state.detailError = error.message; }
  state.detailLoading = false;
  render();
}

async function submitJourney(trainNumber, date) {
  if (!/^[A-Z0-9]{4,6}$/i.test(trainNumber)) return showToast("Enter a valid 4–6 character train number.");
  state.journeyTrain = trainNumber.toUpperCase();
  state.journeyDate = date;
  state.journeyLoading = true;
  state.journeyError = "";
  state.journey = null;
  render();
  const results = await Promise.allSettled([
    api({ action: "schedule", train: state.journeyTrain }),
    api({ action: "live", train: state.journeyTrain, date }),
  ]);
  const [scheduleResult, liveResult] = results;
  if (scheduleResult.status === "rejected") {
    state.journeyError = scheduleResult.reason?.message || "The train schedule could not be loaded.";
  } else {
    state.journey = {
      schedule: scheduleResult.value.data || {},
      live: liveResult.status === "fulfilled" ? (liveResult.value.data || {}) : {},
      liveError: liveResult.status === "rejected" ? liveResult.reason?.message : "",
    };
    if (state.journey.liveError) showToast("Schedule loaded; live running status is unavailable.");
  }
  state.journeyLoading = false;
  render();
}

app.addEventListener("click", (event) => {
  const nav = event.target.closest("[data-view]");
  if (nav) { state.view = nav.dataset.view; state.detailError = ""; render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (event.target.closest("[data-menu]")) { document.querySelector(".main-nav")?.classList.toggle("open"); return; }
  if (event.target.closest("[data-auth-open]")) { state.authMode = "signin"; state.authNotice = ""; state.authOpen = true; render(); return; }
  if (event.target.closest("[data-auth-close]") || event.target.matches("[data-auth-backdrop]")) { state.authOpen = false; render(); return; }
  const authMode = event.target.closest("[data-auth-mode]");
  if (authMode) { state.authMode = authMode.dataset.authMode; state.authNotice = ""; render(); return; }
  if (event.target.closest("[data-auth-signout]")) { signOut(); return; }
  const stationButton = event.target.closest("[data-station-choice]");
  if (stationButton) {
    const field = stationButton.dataset.stationChoice;
    const station = state.suggestions[field]?.[Number(stationButton.dataset.stationIndex)];
    if (station) { state[field] = station; state[`${field}Text`] = formatStationName(station.display_name || station.station_name); state.suggestions[field] = []; render(); document.querySelector(`#${field}`)?.focus(); }
    return;
  }
  const detailsButton = event.target.closest("[data-train-detail]");
  if (detailsButton) { loadTrainDetail(detailsButton.dataset.trainDetail, detailsButton.dataset.train); return; }
  const journeyButton = event.target.closest("[data-journey-train]");
  if (journeyButton) { state.journeyTrain = journeyButton.dataset.journeyTrain; state.journeyDate = state.date; state.journey = null; state.journeyError = ""; state.view = "journey"; render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const seatButton = event.target.closest("[data-check-seats]");
  if (seatButton) { const train = state.trains.find((item) => item.train_number === seatButton.dataset.checkSeats); if (train) refreshAvailability(train); return; }
  if (event.target.closest("[data-close-detail]")) { state.detail = null; render(); return; }
  if (event.target.closest("[data-share-journey]")) {
    const schedule = state.journey?.schedule || {};
    const live = state.journey?.live || {};
    const text = [`Train ${state.journeyTrain}${schedule.train_name ? ` · ${schedule.train_name}` : ""}`, `Journey date: ${displayDate(state.journeyDate)}`, `Current station: ${live.current_station_name || "Not reported"}`, "Trackline journey information"].join("\n");
    if (navigator.share) navigator.share({ title: "My train journey", text }).catch(() => {});
    else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => showToast("Journey details copied. You can share them with a trusted contact."), () => showToast("Could not copy journey details on this device."));
    else showToast("Sharing is not supported by this browser.");
    return;
  }
  if (event.target.closest("[data-retry-search]")) { submitSearch(); }
  if (event.target.closest("[data-search-nearby]")) { state.match = "city"; state.error = ""; state.errorCode = ""; submitSearch(); return; }
  if (event.target.closest("[data-swap]")) {
    [state.from, state.to] = [state.to, state.from];
    [state.fromText, state.toText] = [state.toText, state.fromText];
    [state.suggestions.from, state.suggestions.to] = [[], []];
    render();
  }
});

app.addEventListener("input", (event) => {
  const field = event.target.id;
  if (field === "from" || field === "to") {
    setFieldText(field, event.target.value);
    clearTimeout(suggestionTimers[field]);
    suggestionRequests[field]++;
    state.suggestions[field] = [];
    state.stationLookup[field] = { loading: false, error: "" };
    document.querySelector(`#${field}-suggestions`)?.replaceChildren();
    const hint = document.querySelector(`#${field}-help`);
    if (hint) { hint.textContent = "Type at least 2 characters, then choose a station"; hint.classList.remove("field-hint-error"); }
    const query = event.target.value;
    suggestionTimers[field] = setTimeout(() => lookupStations(field, query), 300);
  }
});

app.addEventListener("change", (event) => {
  if (event.target.id === "result-sort") { state.sort = event.target.value; render(); }
  if (event.target.id === "city-match") { state.match = event.target.checked ? "city" : "station"; }
  if (event.target.id === "quota") { state.quota = event.target.value; }
  if (event.target.id === "journey-date") { state.date = event.target.value; }
  if (event.target.dataset.classFor) { state.selectedClass[event.target.dataset.classFor] = event.target.value; render(); }
});

app.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.id === "search-form") {
    const data = new FormData(form);
    state.date = String(data.get("date"));
    state.quota = String(data.get("quota"));
    state.match = document.querySelector("#city-match")?.checked ? "city" : "station";
    if (!state.from || !state.to) return showToast("Choose both stations from the suggestions.");
    if (state.from.station_code === state.to.station_code) return showToast("Choose two different stations.");
    submitSearch();
  } else if (form.id === "formation-form") {
    submitFormation(String(new FormData(form).get("train") || "").trim());
  } else if (form.id === "live-form") {
    const data = new FormData(form);
    submitLive(String(data.get("train") || "").trim(), String(data.get("date") || dateValue()));
  } else if (form.id === "journey-form") {
    const data = new FormData(form);
    submitJourney(String(data.get("train") || "").trim(), String(data.get("date") || dateValue()));
  } else if (form.id === "auth-form") {
    submitAuth(form);
  }
});

render();
initializeSupabaseAuth();
