"use strict";

const scheduler = document.getElementById("studio-scheduler");
// Only pass through the fixed public screen selector, never codes or query data.
if (window.location.hash === "#reschedule") {
  scheduler.src = "https://1000faces.site/visit/hamzat#reschedule";
}
window.addEventListener("message", (event) => {
  if (event.origin !== "https://1000faces.site" || event.source !== scheduler.contentWindow) return;
  const data = event.data;
  if (data?.type !== "hamzat-studio-visit:size" ||
      !Number.isSafeInteger(data.height) || data.height < 1 || data.height > 16000) return;
  scheduler.style.height = `${data.height + 2}px`;
});

// Virtual visits run only in the portfolio page. The embedded scheduler keeps its
// existing API. No booking details or codes pass through the frame or its URL.
if (location.origin === "https://hamzat.xyz" && /^\/visit\/?$/.test(location.pathname) &&
    window.top === window && document.getElementById("visit-modes")) {
  startVirtualVisits();
}

async function startVirtualVisits() {
  const get = id => document.getElementById(id);
  const modes = get("visit-modes");
  const virtual = get("virtual");
  const heading = get("virtual-title");
  const notice = get("visit-notice");
  const guest = get("guest");
  const lookup = get("lookup");
  const moveLink = location.hash === "#virtual-reschedule";
  const endpoint = "https://1000faces.site/api/hamzat/virtual";
  const et = (options) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...options });
  const fullDay = et({ dateStyle: "full" });
  const shortDay = et({ weekday: "long", month: "long", day: "numeric" });
  const clock = et({ hour: "numeric", minute: "2-digit" });
  const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" });
  const timeRange = s => clock.format(Date.parse(s.startAt)) + " – " + clock.format(Date.parse(s.endAt)) + " ET";
  const describe = s => fullDay.format(Date.parse(s.startAt)) + ", " + timeRange(s);
  const validTime = s => typeof s?.startAt === "string" && typeof s.endAt === "string" &&
    Date.parse(s.endAt) - Date.parse(s.startAt) === 3600000 && s.timeZone === "America/New_York";
  const validList = data => typeof data?.bookingsPaused === "boolean" && Array.isArray(data.slots) &&
    data.slots.every(s => validTime(s) && typeof s.id === "string");
  const validMove = data => validList(data) && validTime(data.current) && Number.isSafeInteger(data.revision);
  const cleanCode = value => value?.replace(/\s/g, "").toLowerCase();
  const validCode = code => /^[0-9a-f]{32}$/.test(code);
  const unavailable = "Virtual scheduling is temporarily unavailable. Please try again later.";
  let openings, change, selected, requestId, code, busy = false;
  let timer, attempts = 0, receiptVersion = 0;

  async function api(method, body, reschedule = false) {
    const response = await fetch(endpoint + (reschedule ? "/reschedule" : ""), {
      method, mode: "cors", credentials: "omit", redirect: "error", cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15000) : undefined,
      headers: { "X-Hamzat-Entry": "/visit/", ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw Object.assign(new Error("Visit request failed"), { status: response.status });
    return response.json();
  }

  function mode(online) {
    scheduler.hidden = online;
    virtual.hidden = !online;
    get("online").setAttribute("aria-pressed", String(online));
    get("in-person").setAttribute("aria-pressed", String(!online));
  }

  function screen(id, title, focus = true) {
    clearTimeout(timer);
    receiptVersion++;
    notice.textContent = "";
    for (const key of ["choose", "guest", "review", "lookup", "receipt"]) get(key).hidden = id !== key;
    get("move-virtual").hidden = id !== "choose" || Boolean(change);
    get("back").hidden = id === "receipt" || (id === "choose" && !change);
    get("back").textContent = id === "lookup" || id === "choose" ? "Back to virtual visits" : "Choose another time";
    get("selected").hidden = !["guest", "review", "receipt"].includes(id);
    if (!get("selected").hidden) get("selected").textContent = describe(selected);
    heading.textContent = title;
    if (focus && !virtual.hidden) heading.focus();
  }

  function button(label, click) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = click;
    return b;
  }

  function choose(focus = true) {
    const source = change || openings;
    screen("choose", change ? "Choose a new time" : "Schedule a virtual visit", focus);
    const current = get("current-visit");
    current.hidden = !change;
    if (change) current.textContent = "Current visit · " + describe(change.current);
    const slots = source.bookingsPaused ? [] : source.slots;
    get("choose").querySelector(".virtual-calendar").hidden = !slots.length;
    get("choose").querySelector(".visit-hint").hidden = !slots.length;
    if (!slots.length) {
      notice.textContent = source.bookingsPaused ? unavailable : "There are no available times right now.";
      return;
    }
    const dates = new Map();
    for (const slot of slots) {
      const key = dayKey.format(Date.parse(slot.startAt));
      if (!dates.has(key)) dates.set(key, []);
      dates.get(key).push(slot);
    }
    const months = [...new Set([...dates.keys()].map(key => key.slice(0, 7)))].sort();
    function showMonth(index) {
      const key = months[index];
      const [year, month] = key.split("-").map(Number);
      const first = Date.UTC(year, month - 1, 1, 12);
      get("month").textContent = et({ month: "long", year: "numeric" }).format(first);
      get("previous").disabled = !index;
      get("next").disabled = index === months.length - 1;
      get("previous").onclick = () => showMonth(index - 1);
      get("next").onclick = () => showMonth(index + 1);
      const grid = get("days");
      grid.replaceChildren();
      let active;
      function selectDay(day, available, el) {
        if (active) active.setAttribute("aria-pressed", "false");
        active = el;
        el.setAttribute("aria-pressed", "true");
        get("day").textContent = shortDay.format(day);
        get("times").replaceChildren(...available.map(slot => button(timeRange(slot), () => {
          selected = slot;
          if (change) review();
          else screen("guest", "Your details");
        })));
      }
      for (let day = first; new Date(day).getUTCMonth() === month - 1; day += 86400000) {
        const stamp = day;
        const available = dates.get(dayKey.format(stamp));
        const el = button(String(new Date(stamp).getUTCDate()), () => selectDay(stamp, available, el));
        if (stamp === first) el.style.gridColumnStart = String(new Date(stamp).getUTCDay() + 1);
        el.setAttribute("aria-label", fullDay.format(stamp));
        el.setAttribute("aria-pressed", "false");
        el.disabled = !available;
        grid.append(el);
        if (!active && available) selectDay(stamp, available, el);
      }
    }
    showMonth(0);
  }

  function review() {
    screen("review", change ? "Review new time" : "Review your visit");
    get("review-guest").textContent = change ? "Current visit · " + describe(change.current) :
      guest.elements.name.value.trim() + " · " + guest.elements.email.value.trim();
    get("reserve").textContent = change ? "Confirm new time" : "Reserve virtual visit";
    get("edit").hidden = Boolean(change);
  }

  // Six checks cover a full five-minute studio processing cycle.
  const statusDelays = [2500, 25000, 40000, 60000, 90000, 110000];
  function receipt(state) {
    const ready = state === "ready";
    heading.textContent = ready ? (change ? "Visit rescheduled" : "Visit confirmed") : "Time reserved";
    get("meet-status").textContent = ready
      ? "Your virtual visit is confirmed. Check your email for your Google Meet link."
      : state === "pending"
        ? "Your Google Meet link is being prepared. We’ll email your confirmation when it’s ready. You don’t need to book again."
        : "Your time is reserved, but the Google Meet link needs attention. Please contact him@hamzat.xyz. You don’t need to book again.";
    if (state === "pending" && attempts < statusDelays.length) {
      const version = receiptVersion;
      timer = setTimeout(async () => {
        let data;
        try { data = await api("POST", { code }, true); } catch { /* Stay reserved on timeout. */ }
        if (version !== receiptVersion) return;
        if (validMove(data)) {
          selected = data.current;
          get("selected").textContent = describe(selected);
          receipt(data.state);
        } else receipt("pending");
      }, statusDelays[attempts++]);
    }
  }

  function lock(value) {
    busy = value;
    modes.inert = virtual.inert = value;
    virtual.setAttribute("aria-busy", String(value));
  }

  async function findVisit() {
    if (busy) return;
    const entered = cleanCode(lookup.elements.code.value);
    if (!validCode(entered)) {
      notice.textContent = "Please enter your complete private code.";
      return;
    }
    lock(true);
    try {
      const result = await api("POST", { code: entered }, true);
      if (!validMove(result)) throw new Error();
      code = entered;
      change = result;
      lock(false);
      choose();
    } catch (error) {
      notice.textContent = [400, 404].includes(error.status) ? "This code is unavailable or expired." : unavailable;
    } finally { lock(false); }
  }

  async function reserve() {
    if (busy || !selected || get("review").hidden) return;
    lock(true);
    const slot = { sessionId: selected.id, startAt: selected.startAt, endAt: selected.endAt, minutes: 60 };
    try {
      const { booking } = change
        ? await api("PATCH", { ...slot, code, revision: change.revision }, true)
        : await api("POST", { ...slot, requestId, name: guest.elements.name.value.trim(),
            email: guest.elements.email.value.trim(), website: guest.elements.website.value });
      const privateCode = change ? code : cleanCode(booking?.rescheduleCode);
      if (!validCode(privateCode) || !validTime(booking) || booking.startAt !== selected.startAt) throw new Error();
      code = privateCode;
      selected = booking;
      guest.reset();
      get("private-code").textContent = code.match(/.{4}/g).join(" ");
      attempts = 0;
      lock(false);
      screen("receipt", "Time reserved", false);
      receipt(booking.state);
      heading.focus();
    } catch (error) {
      if (error.status === 409 && change) {
        lookup.elements.code.value = code;
        lock(false);
        screen("lookup", "Check your current visit");
        notice.textContent = "The schedule changed. Check your current time before choosing another.";
      } else if (error.status === 409) {
        try {
          const latest = await api("GET");
          if (!validList(latest)) throw new Error();
          openings = latest;
          lock(false);
          choose();
          notice.textContent = "This time is no longer available. Please choose another.";
        } catch { notice.textContent = unavailable; }
      } else if (error.status === 400) {
        notice.textContent = "Check your details and time, then try again.";
      } else {
        // An interrupted request may have succeeded. Retry only this exact booking.
        get("edit").hidden = get("back").hidden = true;
        notice.textContent = change ? "We couldn’t verify your change. Retry to check your current time."
          : "We couldn’t verify your reservation. Retry the same request or check your email.";
        get("reserve").textContent = "Retry";
      }
    } finally { lock(false); }
  }

  get("in-person").onclick = () => mode(false);
  get("online").onclick = () => mode(true);
  get("move-virtual").onclick = () => screen("lookup", "Reschedule a virtual visit");
  get("move-again").onclick = () => {
    lookup.elements.code.value = code;
    screen("lookup", "Reschedule a virtual visit");
    void findVisit();
  };
  lookup.onsubmit = event => { event.preventDefault(); void findVisit(); };
  guest.onsubmit = event => {
    event.preventDefault();
    if (!guest.elements.name.value.trim()) {
      notice.textContent = "Please enter your name.";
      return;
    }
    requestId = crypto.randomUUID();
    review();
  };
  get("reserve").onclick = reserve;
  get("edit").onclick = () => screen("guest", "Your details");
  get("print").onclick = () => window.print();
  get("back").onclick = () => {
    if (!get("lookup").hidden || !get("choose").hidden) {
      change = undefined;
      code = undefined;
      lookup.reset();
    }
    if (openings) choose();
    else mode(false);
  };

  // A same-tab email link can change only the fragment. Load its own
  // scheduler from the start, preserving any in-flight booking or receipt.
  window.addEventListener("hashchange", () => {
    if (busy || !get("receipt").hidden || !get("review").hidden || !get("guest").hidden) return;
    if (["#virtual-reschedule", "#reschedule", ""].includes(location.hash)) location.reload();
  });

  if (moveLink) {
    modes.hidden = false;
    mode(true);
    screen("lookup", "Reschedule a virtual visit", false);
  }
  try {
    const data = await api("GET");
    if (!validList(data)) return;
    openings = data;
    if (!moveLink) {
      choose(false);
      modes.hidden = false;
    }
  } catch {
    // No configured Meet integration. Keep the original scheduler fully usable.
    if (moveLink) notice.textContent = unavailable;
  }
}
