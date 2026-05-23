const STORAGE_KEY = "tarjetas-pwa-v1";
const $ = (selector) => document.querySelector(selector);

const initialState = {
  cards: [
    { id: "azteca", name: "Azteca", debt: 0, limit: 12000, cutDay: 24, payDay: 24, minimumPayment: 0, noInterestPayment: 0 },
    { id: "liverpool", name: "Liverpool", debt: 354, limit: 23000, cutDay: 13, payDay: 13, minimumPayment: 354, noInterestPayment: 354 },
    { id: "dptenis", name: "Dptenis", debt: 0, limit: 6000, cutDay: 30, payDay: 30, minimumPayment: 0, noInterestPayment: 0 },
    { id: "suburbia", name: "Suburbia", debt: 668.27, limit: 31500, cutDay: 23, payDay: 23, minimumPayment: 668.27, noInterestPayment: 668.27 },
    { id: "falabella", name: "Falabella", debt: 354.95, limit: 36500, cutDay: 10, payDay: 10, minimumPayment: 354.95, noInterestPayment: 354.95 },
    { id: "didi", name: "Didi", debt: 6980.13, limit: 60000, cutDay: 22, payDay: 7, minimumPayment: 750, noInterestPayment: 6611.39 },
    { id: "rappi", name: "Rappi", debt: 4766.55, limit: 73000, cutDay: 30, payDay: 19, minimumPayment: 4766.55, noInterestPayment: 4766.55 }
  ],
  movements: []
};

let state = load();
let deferredInstallPrompt = null;

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return structuredClone(initialState);
    const parsed = JSON.parse(saved);
    return { cards: parsed.cards || structuredClone(initialState.cards), movements: parsed.movements || [] };
  } catch {
    return structuredClone(initialState);
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function money(value) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(value || 0));
}

function todayText() {
  return new Date().toISOString().slice(0, 10);
}

function cardById(id) {
  return state.cards.find((card) => card.id === id);
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function dateForDay(day, base) {
  return new Date(base.getFullYear(), base.getMonth(), Math.min(Number(day), daysInMonth(base.getFullYear(), base.getMonth())));
}

function addMonths(date, months) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dueDate(card, base = new Date()) {
  const today = startOfDay(base);
  const monthBase = new Date(base.getFullYear(), base.getMonth(), 1);
  const cutDay = Number(card.cutDay);
  const payDay = Number(card.payDay);
  const cutThisMonth = dateForDay(cutDay, monthBase);
  const payThisMonth = dateForDay(payDay, monthBase);

  if (payDay <= cutDay) {
    return today >= startOfDay(cutThisMonth) ? dateForDay(payDay, addMonths(monthBase, 1)) : payThisMonth;
  }

  return today > startOfDay(payThisMonth) ? dateForDay(payDay, addMonths(monthBase, 1)) : payThisMonth;
}

function daysToPay(card) {
  return Math.ceil((startOfDay(dueDate(card)) - startOfDay(new Date())) / 86400000);
}

function statusFor(card) {
  if (Number(card.debt || 0) <= 0) return { text: "Al corriente", className: "ok", days: 999 };
  const days = daysToPay(card);
  if (days < 0) return { text: "Vencido", className: "late", days };
  if (days <= 5) return { text: days === 0 ? "Paga hoy" : "Faltan " + days + " dias", className: "due", days };
  return { text: "En tiempo", className: "", days };
}

function formatDate(date) {
  return date.toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

function render() {
  renderSummary();
  renderCards();
  renderSelectors();
  renderHistory();
  save();
}

function renderSummary() {
  const totalDebt = state.cards.reduce((sum, card) => sum + Number(card.debt || 0), 0);
  const totalLimit = state.cards.reduce((sum, card) => sum + Number(card.limit || 0), 0);
  const withDebt = state.cards.filter((card) => Number(card.debt || 0) > 0);
  const next = withDebt.slice().sort((a, b) => statusFor(a).days - statusFor(b).days)[0];
  const ok = state.cards.filter((card) => Number(card.debt || 0) <= 0).length;

  $("#totalDebt").textContent = money(totalDebt);
  $("#availableCredit").textContent = money(Math.max(0, totalLimit - totalDebt));
  $("#okCards").textContent = String(ok);
  $("#nextPayment").textContent = next ? next.name + " " + formatDate(dueDate(next)) : "Sin pagos";
}

function renderCards() {
  $("#cards").innerHTML = state.cards.map((card) => {
    const status = statusFor(card);
    const available = Math.max(0, Number(card.limit || 0) - Number(card.debt || 0));
    return `
      <article class="card">
        <div class="row">
          <div>
            <h3>${card.name}</h3>
            <p class="muted">Corte dia ${card.cutDay} - Pago ${formatDate(dueDate(card))}</p>
          </div>
          <span class="status ${status.className}">${status.text}</span>
        </div>
        <div>
          <p class="muted">Debo</p>
          <div class="debt ${card.debt <= 0 ? "ok" : ""}">${money(card.debt)}</div>
        </div>
        <div class="mini">
          <div class="box"><span class="muted">Pago minimo</span><strong>${money(card.minimumPayment)}</strong></div>
          <div class="box"><span class="muted">No generar intereses</span><strong>${money(card.noInterestPayment)}</strong></div>
          <div class="box"><span class="muted">Disponible</span><strong>${money(available)}</strong></div>
          <div class="box"><span class="muted">Limite</span><strong>${money(card.limit)}</strong></div>
        </div>
        <button class="secondary" type="button" data-edit="${card.id}">Editar tarjeta</button>
      </article>
    `;
  }).join("");
}

function renderSelectors() {
  const options = state.cards.map((card) => `<option value="${card.id}">${card.name}</option>`).join("");
  $("#expenseForm").elements.cardId.innerHTML = options;
  $("#paymentForm").elements.cardId.innerHTML = options;
}

function renderHistory() {
  const items = state.movements.slice().reverse();
  if (!items.length) {
    $("#history").innerHTML = '<div class="empty">Todavia no hay movimientos.</div>';
    return;
  }

  $("#history").innerHTML = items.map((item) => {
    const card = cardById(item.cardId);
    const isPayment = item.type === "pago";
    return `
      <div class="movement ${item.type}">
        <div class="muted">${item.date}</div>
        <div>
          <strong>${item.concept}</strong>
          <p class="muted">${isPayment ? "Pago" : "Gasto"} - ${card ? card.name : "Tarjeta eliminada"}</p>
        </div>
        <strong class="${isPayment ? "ok" : "debt"}">${isPayment ? "+" : "-"}${money(item.amount)}</strong>
      </div>
    `;
  }).join("");
}

function openCard(card = {}) {
  $("#cardTitle").textContent = card.id ? "Editar tarjeta" : "Agregar tarjeta";
  $("#deleteCardBtn").style.visibility = card.id ? "visible" : "hidden";
  const form = $("#cardForm").elements;
  form.id.value = card.id || "";
  form.name.value = card.name || "";
  form.debt.value = card.debt || 0;
  form.limit.value = card.limit || 0;
  form.cutDay.value = card.cutDay || 1;
  form.payDay.value = card.payDay || 1;
  form.minimumPayment.value = card.minimumPayment || 0;
  form.noInterestPayment.value = card.noInterestPayment || 0;
  $("#cardDialog").showModal();
}

function fillSuggestedPayment() {
  const form = $("#paymentForm").elements;
  const card = cardById(form.cardId.value);
  if (!card) return;
  if (form.type.value === "minimum") form.amount.value = Number(card.minimumPayment || 0).toFixed(2);
  if (form.type.value === "noInterest") form.amount.value = Number(card.noInterestPayment || card.debt || 0).toFixed(2);
}

function calendarDate(date) {
  return date.getFullYear() + String(date.getMonth() + 1).padStart(2, "0") + String(date.getDate()).padStart(2, "0");
}

function escapeIcs(text) {
  return String(text || "").replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
}

function paymentDateForMonth(card, monthBase) {
  const payBase = Number(card.payDay) <= Number(card.cutDay) ? addMonths(monthBase, 1) : monthBase;
  return dateForDay(card.payDay, payBase);
}

function exportCalendar() {
  const cardsWithDebt = state.cards.filter((card) => Number(card.debt || 0) > 0);
  if (!cardsWithDebt.length) {
    alert("No hay tarjetas con deuda para exportar.");
    return;
  }

  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mis Tarjetas//PWA//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];

  cardsWithDebt.forEach((card) => {
    for (let i = 0; i < 12; i += 1) {
      const monthBase = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const date = paymentDateForMonth(card, monthBase);
      const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
      const amount = money(card.noInterestPayment || card.debt);
      const minimum = money(card.minimumPayment || 0);
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + card.id + "-" + calendarDate(date) + "@mis-tarjetas",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + calendarDate(date),
        "DTEND;VALUE=DATE:" + calendarDate(end),
        "SUMMARY:" + escapeIcs("Pagar " + card.name + " - " + amount),
        "DESCRIPTION:" + escapeIcs("Pago para no generar intereses: " + amount + "\nPago minimo: " + minimum),
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + escapeIcs("Pagar " + card.name + " en 3 dias"),
        "TRIGGER:-P3D",
        "END:VALARM",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + escapeIcs("Hoy vence " + card.name),
        "TRIGGER:PT9H",
        "END:VALARM",
        "END:VEVENT"
      );
    }
  });

  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "recordatorios-tarjetas.ics";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function setupInstall() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    $("#installBtn").hidden = false;
  });

  $("#installBtn").addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    $("#installBtn").hidden = true;
  });
}

function setup() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("active", item === button));
      document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.dataset.panel === button.dataset.view));
    });
  });

  $("#expenseForm").elements.date.value = todayText();
  $("#paymentForm").elements.date.value = todayText();
  $("#paymentForm").elements.type.addEventListener("change", fillSuggestedPayment);
  $("#paymentForm").elements.cardId.addEventListener("change", fillSuggestedPayment);
  $("#addCardBtn").addEventListener("click", () => openCard());
  $("#calendarBtn").addEventListener("click", exportCalendar);

  $("#cards").addEventListener("click", (event) => {
    const id = event.target.dataset.edit;
    if (id) openCard(cardById(id));
  });

  $("#expenseForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target.elements;
    const card = cardById(form.cardId.value);
    const amount = Number(form.amount.value || 0);
    if (!card || amount <= 0) return;

    card.debt = Number(card.debt || 0) + amount;
    card.noInterestPayment = Number(card.noInterestPayment || 0) + amount;
    card.minimumPayment = Math.max(Number(card.minimumPayment || 0), Math.round(card.debt * 0.1 * 100) / 100);
    state.movements.push({ id: crypto.randomUUID(), type: "gasto", date: form.date.value || todayText(), cardId: card.id, concept: form.concept.value.trim(), amount });
    event.target.reset();
    form.date.value = todayText();
    render();
  });

  $("#paymentForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target.elements;
    const card = cardById(form.cardId.value);
    const amount = Number(form.amount.value || 0);
    if (!card || amount <= 0) return;

    card.debt = Math.max(0, Number(card.debt || 0) - amount);
    card.noInterestPayment = Math.max(0, Number(card.noInterestPayment || 0) - amount);
    card.minimumPayment = Math.max(0, Number(card.minimumPayment || 0) - amount);
    state.movements.push({ id: crypto.randomUUID(), type: "pago", date: form.date.value || todayText(), cardId: card.id, concept: form.concept.value.trim() || "Pago a tarjeta", amount });
    event.target.reset();
    form.date.value = todayText();
    render();
  });

  $("#cardForm").addEventListener("submit", (event) => {
    if (event.submitter && event.submitter.value === "cancel") return;
    event.preventDefault();
    const form = event.target.elements;
    const card = {
      id: form.id.value || crypto.randomUUID(),
      name: form.name.value.trim(),
      debt: Number(form.debt.value || 0),
      limit: Number(form.limit.value || 0),
      cutDay: Number(form.cutDay.value || 1),
      payDay: Number(form.payDay.value || 1),
      minimumPayment: Number(form.minimumPayment.value || 0),
      noInterestPayment: Number(form.noInterestPayment.value || 0)
    };
    const index = state.cards.findIndex((item) => item.id === card.id);
    if (index >= 0) state.cards[index] = card;
    else state.cards.push(card);
    $("#cardDialog").close();
    render();
  });

  $("#deleteCardBtn").addEventListener("click", () => {
    const id = $("#cardForm").elements.id.value;
    state.cards = state.cards.filter((card) => card.id !== id);
    $("#cardDialog").close();
    render();
  });

  $("#resetBtn").addEventListener("click", () => {
    if (!confirm("Restaurar los datos iniciales?")) return;
    state = structuredClone(initialState);
    render();
  });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

setupInstall();
setup();
render();
fillSuggestedPayment();
