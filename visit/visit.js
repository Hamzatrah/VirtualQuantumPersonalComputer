"use strict";

// Both formats use this calendar. Each server is authoritative for its own
// availability, confirmations and private rescheduling codes.
if (location.origin === "https://hamzat.xyz" && /^\/visit\/?$/.test(location.pathname) &&
    window.top === window && document.getElementById("calendar")) {
  startVisits();
}

function startVisits() {
  const get = id => document.getElementById(id);
  const heading = get("visit-title"), notice = get("visit-notice"), calendar = get("calendar");
  const guest = get("guest"), lookup = get("lookup"), picker = get("length");
  const inPerson = "https://hamzat-visit.hamzatincorporated.workers.dev/api/visits";
  const google = "https://1000faces.site/api/hamzat/virtual";
  const et = options => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...options });
  const fullDay = et({ dateStyle: "full" });
  const shortDay = et({ weekday: "long", month: "long", day: "numeric" });
  const clock = et({ hour: "numeric", minute: "2-digit" });
  const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" });
  const timeRange = s => clock.format(Date.parse(s.startAt)) + " – " + clock.format(Date.parse(s.endAt)) + " ET";
  const describe = s => fullDay.format(Date.parse(s.startAt)) + ", " + timeRange(s);
  const minutesOf = s => (Date.parse(s?.endAt) - Date.parse(s?.startAt)) / 60000;
  const validTime = s => s?.timeZone === "America/New_York" && Number.isInteger(minutesOf(s)) &&
    minutesOf(s) > 0 && minutesOf(s) <= 180;
  const cleanCode = v => v.replace(/[\s-]/g, "").toLowerCase();
  const validCode = v => typeof v === "string" && /^[a-f0-9]{32}$/.test(v);
  const choices = [30, 60, 90, 120];
  const label = n => ({ 60: "1 hour", 90: "1½ hours", 120: "2 hours" })[n] || n + " minutes";
  const moveLink = ["#virtual-reschedule", "#reschedule"].includes(location.hash);
  let online = location.hash === "#virtual-reschedule";
  let physicalMinutes = 60, minutes = 60, options = choices, canMove = true;
  let view, openings, selected, change, code, requestId, activeDay = "";
  let busy = false, serial = 0, pollTimer, receiptVersion = 0, uncertain = false;
  let lastRead = 0, calendarLoading = false, refreshing = false;
  const refreshAfter = 60000, expireAfter = 180000;
  const needsRecheck = () => !get("retry").hidden || Date.now() - lastRead >= expireAfter;
  const unavailable = "We couldn’t check the schedule. Please try again.";
  const hint = () => online ? "We’ll email your private Google Meet link once it’s ready."
    : openings?.guestEmailsEnabled ? "The confirmation email will include the studio address."
    : "The studio address is shared after confirmation.";

  async function api(method, body, reschedule = false) {
    const query = method === "GET" && !online ? "?minutes=" + physicalMinutes : "";
    const response = await fetch((online ? google : inPerson) + (reschedule ? "/reschedule" : "") + query, {
      method, mode: "cors", credentials: "omit", redirect: "error", cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(18000) : undefined,
      headers: { "X-Hamzat-Entry": "/visit/", ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw Object.assign(new Error("Visit request failed"), { status: response.status });
    return response.json();
  }

  function validList(data, expected, moving) {
    if (!Array.isArray(data?.slots) || typeof data.bookingsPaused !== "boolean") return false;
    if (moving && (!validTime(data.current) || !Number.isSafeInteger(data.revision) || data.revision < 0)) return false;
    if (online) {
      if (expected !== 60 || (moving && minutesOf(data.current) !== 60)) return false;
    } else {
      if (!Array.isArray(data.durationOptions) || !data.durationOptions.includes(expected) ||
          data.selectedMinutes !== expected || !data.durationOptions.every(n =>
            choices.includes(n) || (moving && n === minutesOf(data.current)))) return false;
    }
    return data.slots.every(s => typeof s?.id === "string" && validTime(s) && minutesOf(s) === expected);
  }

  function controls() {
    const selecting = view === "choose" && !change;
    get("visit-bar").hidden = !(selecting || view === "lookup");
    get("visit-modes").hidden = get("visit-bar").hidden;
    get("move-visit").hidden = !selecting || (!online && !canMove);
    get("in-person").setAttribute("aria-pressed", String(!online));
    get("online").setAttribute("aria-pressed", String(online));
    get("where").textContent = online ? "Google Meet" : "Milton, MA";
    const adjustable = !online && view === "choose" && options.length > 1;
    picker.hidden = !adjustable;
    picker.disabled = !adjustable || busy;
    picker.value = String(online ? 60 : minutes);
    get("fixed-length").hidden = adjustable || (!online && view === "lookup");
    get("fixed-length").textContent = online ? "60 minutes" : label(minutes);
    get("visit-info").hidden = false;
    get("current-visit").hidden = !change;
    get("current-visit").textContent = change ? "Current visit · " + describe(change.current) : "";
    get("schedule-hint").textContent = hint();
    get("review-hint").textContent = hint();
    get("back").hidden = view === "receipt" || (selecting && !change) || uncertain;
    get("back").textContent = view === "lookup" || view === "choose" ? "Back to Visit" : "Choose another time";
  }

  function screen(id, title, focus = true) {
    clearTimeout(pollTimer);
    receiptVersion++;
    serial++;
    refreshing = false;
    calendarLoading = false;
    calendar.inert = false;
    calendar.setAttribute("aria-busy", "false");
    view = id;
    for (const key of ["choose", "guest", "review", "lookup", "receipt"]) get(key).hidden = key !== id;
    get("selected").hidden = !["guest", "review", "receipt"].includes(id);
    get("selected").textContent = get("selected").hidden ? "" : describe(selected);
    get("retry").hidden = true;
    notice.textContent = "";
    heading.textContent = title;
    controls();
    if (focus) heading.focus();
  }

  function button(text, action) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = action;
    return b;
  }

  function renderCalendar(data) {
    const slots = data.bookingsPaused ? [] : data.slots;
    calendar.hidden = !slots.length;
    if (!slots.length) {
      get("times").replaceChildren();
      get("days").replaceChildren();
      notice.textContent = data.bookingsPaused ? "Scheduling is temporarily paused. Please check back later."
        : "There are no available times for this visit length.";
      return;
    }
    const dates = new Map();
    for (const slot of [...slots].sort((a,b) => Date.parse(a.startAt) - Date.parse(b.startAt))) {
      const key = dayKey.format(Date.parse(slot.startAt));
      if (!dates.has(key)) dates.set(key, []);
      dates.get(key).push(slot);
    }
    const keys = [...dates.keys()];
    const months = [...new Set(keys.map(k => k.slice(0,7)))];
    const month = activeDay.slice(0,7);
    if (!dates.has(activeDay)) activeDay = keys.find(k => k.startsWith(month)) || keys[0];
    function showMonth(index) {
      const stamp = months[index];
      const [year, number] = stamp.split("-").map(Number);
      const first = Date.UTC(year, number-1, 1, 12);
      get("month").textContent = et({ month: "long", year: "numeric" }).format(first);
      get("previous").disabled = index === 0;
      get("next").disabled = index === months.length-1;
      get("previous").onclick = () => { if (index) showMonth(index-1); };
      get("next").onclick = () => { if (index+1 < months.length) showMonth(index+1); };
      const grid = get("days");
      grid.replaceChildren();
      let active;
      const preferred = activeDay.startsWith(stamp) ? activeDay : keys.find(k => k.startsWith(stamp));
      function selectDay(day, available, el) {
        if (!available || calendarLoading || view !== "choose") return;
        if (active) active.setAttribute("aria-pressed", "false");
        active = el;
        activeDay = dayKey.format(day);
        el.setAttribute("aria-pressed", "true");
        get("day").textContent = shortDay.format(day);
        get("times").replaceChildren(...available.map(slot => button(timeRange(slot), () => {
          if (busy || calendarLoading || view !== "choose" || (change || openings) !== data ||
              minutesOf(slot) !== minutes || (online && minutes !== 60)) return;
          if (!change && !online && needsRecheck()) {
            void load(true);
            return;
          }
          selected = slot;
          if (change) review();
          else screen("guest", "Your details");
        })));
      }
      const lead = new Date(first).getUTCDay();
      const count = new Date(Date.UTC(year, number, 0)).getUTCDate();
      for (let n = 1-lead; n <= Math.ceil((lead+count)/7)*7-lead; n++) {
        if (n < 1 || n > count) {
          const blank = document.createElement("i");
          blank.setAttribute("aria-hidden","true");
          blank.disabled = true;
          grid.append(blank);
          continue;
        }
        const day = Date.UTC(year, number-1, n, 12);
        const key = dayKey.format(day), available = dates.get(key);
        const el = button(String(n), () => selectDay(day, available, el));
        el.setAttribute("aria-label", fullDay.format(day));
        el.setAttribute("aria-pressed", "false");
        el.disabled = !available;
        grid.append(el);
        if (key === preferred) selectDay(day, available, el);
      }
    }
    showMonth(months.indexOf(activeDay.slice(0,7)));
  }

  function setChoices(list) {
    if (online) return;
    options = list;
    picker.replaceChildren(...list.map(n => {
      const item = document.createElement("option");
      item.textContent = label(n);
      item.value = String(n);
      return item;
    }));
  }

  async function load(quiet = false) {
    if (view !== "choose" || change || busy || (quiet && (calendarLoading || refreshing))) return;
    const version = ++serial;
    refreshing = true;
    const background = quiet && openings && !calendar.hidden;
    const expected = online ? 60 : physicalMinutes;
    if (!background) {
      openings = null;
      calendarLoading = true;
      calendar.inert = true;
      calendar.setAttribute("aria-busy", "true");
      get("times").replaceChildren();
      get("day").textContent = "Checking times…";
      notice.textContent = calendar.hidden ? "Checking available times…" : "";
      get("retry").hidden = true;
    }
    try {
      let data;
      try {
        data = await api("GET");
      } catch (error) {
        // A transient failure may be retried once for read-only availability.
        if (version !== serial || online || (error.status && error.status < 500)) throw error;
        await new Promise(resolve => setTimeout(resolve, 800));
        if (version !== serial) return;
        data = await api("GET");
      }
      if (version !== serial) return;
      if (!validList(data, expected, false)) throw new Error();
      const same = background && JSON.stringify(data) === JSON.stringify(openings);
      notice.textContent = "";
      get("retry").hidden = true;
      lastRead = Date.now();
      if (same) return;
      openings = data;
      canMove = online || data.reschedulingEnabled === true;
      minutes = expected;
      setChoices(data.durationOptions);
      calendarLoading = false;
      controls();
      renderCalendar(data);
    } catch (error) {
      if (version !== serial) return;
      if (!online && background && (!error.status || error.status >= 500) && Date.now() - lastRead < expireAfter) {
        notice.textContent = "We couldn’t refresh these times. Check again to confirm availability.";
        get("retry").hidden = false;
        return;
      }
      openings = null;
      calendar.hidden = true;
      get("retry").hidden = false;
      notice.textContent = online ? "Virtual scheduling is temporarily unavailable." : unavailable;
    } finally {
      if (version === serial) {
        refreshing = false;
        calendarLoading = false;
        calendar.inert = false;
        calendar.setAttribute("aria-busy", "false");
      }
    }
  }

  function lock(value) {
    busy = value;
    get("visit").inert = value;
    get("visit").setAttribute("aria-busy", String(value));
    get("reserve").disabled = value;
    picker.disabled = value || picker.hidden;
  }

  function clearPrivate() {
    guest.reset();
    lookup.reset();
    selected = change = code = requestId = undefined;
    uncertain = false;
    for (const key of ["private-code", "review-guest", "location", "meet-status"]) get(key).textContent = "";
    get("location").hidden = get("receipt-code").hidden = true;
  }

  function startCalendar(focus = true) {
    clearPrivate();
    openings = null;
    minutes = online ? 60 : physicalMinutes;
    canMove = true;
    setChoices(choices);
    screen("choose", "Schedule a studio visit", focus);
    return load();
  }

  function openLookup(focus = true, entered = "") {
    clearPrivate();
    openings = null;
    minutes = online ? 60 : physicalMinutes;
    lookup.elements.code.value = entered;
    screen("lookup", online ? "Reschedule a virtual visit" : "Reschedule an in-person visit", focus);
  }

  function mode(next) {
    if (busy || change || next === online || !["choose", "lookup"].includes(view)) return;
    online = next;
    if (view === "lookup") openLookup(false);
    else void startCalendar(false);
  }

  async function findVisit(length) {
    if (busy) return;
    const entered = change ? code : cleanCode(lookup.elements.code.value);
    if (!validCode(entered)) {
      notice.textContent = "Please enter your complete private code.";
      return;
    }
    lock(true);
    notice.textContent = "Checking your visit…";
    try {
      const result = await api("POST", { code: entered, ...(!online && length ? { minutes: length } : {}) }, true);
      const expected = online ? 60 : length || result.selectedMinutes;
      if (!validList(result, expected, true)) throw new Error();
      code = entered;
      change = result;
      minutes = expected;
      setChoices(result.durationOptions);
      lock(false);
      screen("choose", "Choose a new time", !length);
      renderCalendar(change);
    } catch (error) {
      picker.value = String(minutes);
      if (error.status === 404 && change) openLookup(true, entered);
      notice.textContent = error.status === 429 ? "Please wait before checking your visit again."
        : [400, 404].includes(error.status) ? "Check your code and visit format. This visit may be unavailable."
        : unavailable;
    } finally { lock(false); }
  }

  function review() {
    screen("review", change ? "Review new time" : "Review your visit");
    get("review-guest").textContent = change ? "" :
      guest.elements.name.value.trim() + " · " + guest.elements.email.value.trim();
    get("reserve").textContent = change ? "Confirm new time" : online ? "Reserve virtual visit" : "Confirm visit";
    get("reserve").hidden = false;
    get("edit").hidden = Boolean(change);
  }

  const statusDelays = [2500, 25000, 40000, 60000, 90000, 110000];
  function meetReceipt(state, attempt = 0) {
    heading.textContent = state === "ready" ? (change ? "Visit rescheduled" : "Visit confirmed") : "Time reserved";
    get("meet-status").textContent = state === "ready"
      ? "Your virtual visit is confirmed. Check your email for your Google Meet link."
      : state === "pending"
        ? "Your Google Meet link is being prepared. We’ll email your confirmation when it’s ready. You don’t need to book again."
        : "Your time is reserved, but the Google Meet link needs attention. Please contact him@hamzat.xyz. You don’t need to book again.";
    if (state !== "pending" || attempt >= statusDelays.length) return;
    const version = receiptVersion;
    pollTimer = setTimeout(async () => {
      if (version !== receiptVersion) return;
      let data;
      try { data = await api("POST", { code }, true); } catch { /* A timeout does not cancel a reservation. */ }
      if (version !== receiptVersion) return;
      if (validList(data, 60, true)) {
        selected = data.current;
        get("selected").textContent = describe(selected);
        meetReceipt(data.state, attempt + 1);
      } else meetReceipt("pending", attempt + 1);
    }, statusDelays[attempt]);
  }

  function showReceipt(booking) {
    selected = booking;
    guest.reset();
    lookup.reset();
    get("review-guest").textContent = "";
    get("receipt-code").hidden = !code;
    get("private-code").textContent = code ? code.match(/.{4}/g).join(" ") : "";
    screen("receipt", change ? "Visit rescheduled" : "Visit confirmed", false);
    get("current-visit").hidden = true;
    if (online) meetReceipt(booking.state);
    else {
      get("location").hidden = !booking.location;
      get("location").textContent = booking.location || "";
      get("meet-status").textContent = booking.confirmationScheduled
        ? "We’ll email your confirmation and the studio address."
        : booking.location ? "Save your visit details below." : "Please contact him@hamzat.xyz for the studio address.";
    }
    heading.focus();
  }

  async function reserve() {
    if (busy || !selected || view !== "review" || get("reserve").hidden ||
        minutesOf(selected) !== minutes || (online && minutes !== 60)) return;
    lock(true);
    notice.textContent = change ? "Updating your visit…" : "Reserving your time…";
    const slot = { sessionId: selected.id, startAt: selected.startAt, endAt: selected.endAt, minutes: online ? 60 : minutes };
    try {
      const result = change
        ? await api("PATCH", { ...slot, code, revision: change.revision }, true)
        : await api("POST", { ...slot, ...(online ? { requestId } : {}), name: guest.elements.name.value.trim(),
            email: guest.elements.email.value.trim(), website: guest.elements.website.value });
      const booking = result?.booking;
      const privateCode = change ? code : booking?.rescheduleCode;
      if ((!online && !result?.ok) || ((online || privateCode) && !validCode(privateCode)) ||
          !validTime(booking) || booking.startAt !== selected.startAt || booking.endAt !== selected.endAt) throw new Error();
      code = privateCode;
      lock(false);
      showReceipt(booking);
    } catch (error) {
      lock(false);
      if (error.status === 429) {
        notice.textContent = "Please wait before trying again.";
      } else if (change && ![400, 403].includes(error.status)) {
        openLookup(true, code);
        notice.textContent = "Please check your current visit before making another change.";
      } else if (error.status === 409 && !uncertain) {
        screen("choose", "Schedule a studio visit");
        const version = serial + 1;
        await load();
        if (version === serial && openings && !calendar.hidden) {
          notice.textContent = "This time is no longer available. Please choose another.";
        }
      } else if ([400, 403].includes(error.status) && !uncertain) {
        notice.textContent = "Check your details and time, then try again.";
      } else {
        uncertain = true;
        get("edit").hidden = get("back").hidden = true;
        // Only the virtual endpoint accepts a unique idempotency key.
        get("reserve").hidden = !online;
        get("reserve").textContent = "Retry";
        notice.textContent = online ? "We couldn’t verify your reservation. Retry the same request or check your email."
          : "We couldn’t verify your reservation. Check your email or contact him@hamzat.xyz before booking again.";
      }
    } finally { lock(false); }
  }

  get("in-person").onclick = () => mode(false);
  get("online").onclick = () => mode(true);
  picker.onchange = () => {
    const n = Number(picker.value);
    if (online || busy || view !== "choose" || !options.includes(n) || minutes === n) {
      picker.value = String(online ? 60 : minutes);
      return;
    }
    if (change) return findVisit(n);
    minutes = physicalMinutes = n;
    return load();
  };
  get("retry").onclick = () => load(true);
  get("move-visit").onclick = () => { if (!busy && view === "choose" && !change) openLookup(); };
  get("move-again").onclick = () => {
    if (busy || !code || view !== "receipt") return;
    openLookup(true, code);
    return findVisit();
  };
  lookup.onsubmit = event => {
    event.preventDefault();
    if (view === "lookup") return findVisit();
  };
  guest.onsubmit = event => {
    event.preventDefault();
    if (busy || view !== "guest" || !selected) return;
    if (!guest.elements.name.value.trim()) {
      notice.textContent = "Please enter your name.";
      return;
    }
    if (online) requestId = crypto.randomUUID();
    review();
  };
  get("reserve").onclick = reserve;
  get("edit").onclick = () => { if (!busy && !change && !uncertain) screen("guest", "Your details"); };
  get("print").onclick = () => window.print();
  get("back").onclick = () => {
    if (busy || uncertain || view === "receipt") return;
    if (view === "lookup" || view === "choose") {
      if (moveLink && location.hash) history.replaceState(null, "", location.pathname);
      return startCalendar();
    }
    screen("choose", change ? "Choose a new time" : "Schedule a studio visit");
    if (change) renderCalendar(change);
    else return load();
  };
  window.addEventListener("hashchange", () => {
    if (busy || !["choose", "lookup"].includes(view)) return;
    if (["#virtual-reschedule", "#reschedule", ""].includes(location.hash)) location.reload();
  });
  const refresh = () => {
    if (!document.hidden && Date.now() - lastRead >= refreshAfter) void load(true);
  };
  // Mobile browsers can suspend timers while the page is in the background.
  const resume = () => {
    if (document.hidden || online) return;
    if (needsRecheck() || Date.now() - lastRead >= refreshAfter) void load(true);
  };
  window.addEventListener("focus", refresh);
  window.addEventListener("online", resume);
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", resume);
  if (typeof window.setInterval === "function") window.setInterval(refresh, refreshAfter);
  if (moveLink) openLookup(false);
  else void startCalendar(false);
}
