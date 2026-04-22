/**
 * ============================================================
 * TechSolutions – Asistente POO Inteligente v2.0
 * Archivo: public/script.js
 *
 * Descripción:
 *   Lógica del frontend. En esta versión:
 *   - Toda la lógica del chatbot se delega al BACKEND (Express.js)
 *   - Se usa la API REST del servidor: POST /api/chat
 *   - Se implementa retroalimentación del usuario (👍/👎)
 *     que llama a POST /api/feedback para mejorar el modelo NLP
 *   - Las estadísticas de aprendizaje se actualizan en tiempo real
 *
 * Caso de Estudio: Programación III – UDI
 * Autor: John William Ruiz Zapata
 * ============================================================
 */

"use strict";

/* ══════════════════════════════════════════════════════════
   1. CONFIGURACIÓN
══════════════════════════════════════════════════════════ */

/** URL base del backend Express. En producción cambiar al dominio real. */
const BACKEND_URL = window.location.origin;

/** Límite de caracteres en el input del usuario */
const MAX_CHARS = 1000;

/** Máximo de mensajes a enviar como historial de contexto al backend */
const MAX_HISTORY = 10;

/* ══════════════════════════════════════════════════════════
   2. ESTADO DE LA APLICACIÓN
══════════════════════════════════════════════════════════ */

/**
 * Historial de la conversación en formato messages[] de la API.
 * Se envía al backend para mantener el contexto de la conversación.
 */
const conversationHistory = [];

/** Indica si el frontend está esperando respuesta del backend */
let isWaiting = false;

/** Último intent clasificado por el chatbot NLP (para retroalimentación) */
let lastIntent = null;

/** Último mensaje del usuario (para retroalimentación) */
let lastUserMessage = null;

/* ══════════════════════════════════════════════════════════
   3. REFERENCIAS AL DOM
══════════════════════════════════════════════════════════ */
const $ = id => document.getElementById(id);

const DOM = {
  messagesArea   : $("messagesArea"),
  userInput      : $("userInput"),
  sendBtn        : $("sendBtn"),
  charCounter    : $("charCounter"),
  typingHint     : $("typingHint"),
  btnClear       : $("btnClear"),
  statusDot      : $("statusDot"),
  statusLabel    : $("statusLabel"),
  agentStatus    : $("agentStatus"),
  modelBadge     : $("modelBadge"),
  menuToggle     : $("menuToggle"),
  sidebar        : $("sidebar"),
  sidebarOverlay : $("sidebarOverlay"),
  // Estadísticas de aprendizaje continuo
  statConversations : $("statConversations"),
  statPositive      : $("statPositive"),
  statNlp           : $("statNlp"),
  statClaude        : $("statClaude"),
};

/* ══════════════════════════════════════════════════════════
   4. UTILIDADES DE UI
══════════════════════════════════════════════════════════ */

/** Obtiene la hora actual en formato HH:MM */
function getCurrentTime() {
  return new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
}

/** Auto-scroll al último mensaje */
function scrollToBottom() {
  requestAnimationFrame(() => {
    DOM.messagesArea.scrollTop = DOM.messagesArea.scrollHeight;
  });
}

/**
 * Convierte texto con marcado simple (negrita, código) a HTML.
 * Previene XSS escapando caracteres peligrosos antes del procesamiento.
 *
 * @param {string} text - Texto en formato markdown simple
 * @returns {string} HTML sanitizado
 */
function parseMarkdown(text) {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Bloques de código con lenguaje
  html = html.replace(
    /```(\w+)?\n?([\s\S]*?)```/g,
    (_, lang, code) => {
      const label = lang ? `<span class="code-label">${lang}</span>` : "";
      return `<pre>${label}<code>${code.trim()}</code></pre>`;
    }
  );

  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

  // Saltos de línea respetando bloques <pre>
  const parts = html.split(/(<pre>[\s\S]*?<\/pre>)/g);
  html = parts
    .map((part, i) => i % 2 === 0 ? part.replace(/\n/g, "<br>") : part)
    .join("");

  // Tablas simples
  html = html.replace(/((?:\|[^\n]+\|<br>)+)/g, tableBlock => {
    const rows = tableBlock.split("<br>").filter(Boolean);
    const tableRows = rows.map((row, idx) => {
      const cells = row.split("|").filter(c => c.trim())
        .map(c => `<td>${c.trim()}</td>`).join("");
      return idx === 0
        ? `<tr>${cells.replace(/<td>/g, "<th>").replace(/<\/td>/g, "</th>")}</tr>`
        : row.includes("---") ? ""
        : `<tr>${cells}</tr>`;
    }).join("");
    return `<table style="border-collapse:collapse;width:100%;font-size:.82rem;margin:.5rem 0">${tableRows}</table>`;
  });

  // Listas con guión
  html = html.replace(/((?:- .+<br>)+)/g, block => {
    const items = block.split("<br>").filter(Boolean)
      .map(item => `<li>${item.replace(/^- /, "")}</li>`).join("");
    return `<ul>${items}</ul>`;
  });

  return html;
}

/* ══════════════════════════════════════════════════════════
   5. RENDERIZADO DE MENSAJES
══════════════════════════════════════════════════════════ */

/**
 * Renderiza un mensaje en el área de chat.
 *
 * @param {"user"|"bot"|"system"} role
 * @param {string} content
 * @param {boolean} isHtml - Si true, inserta como innerHTML directo
 * @returns {HTMLElement} Burbuja del mensaje
 */
function renderMessage(role, content, isHtml = false) {
  const welcome = DOM.messagesArea.querySelector(".welcome-card");
  if (welcome) welcome.remove();

  const group = document.createElement("div");
  group.classList.add("msg-group", `msg-group--${role}`);

  if (role !== "system") {
    const sender = document.createElement("span");
    sender.classList.add("msg-sender");
    sender.textContent = role === "user" ? "Tú" : "Asistente POO";
    group.appendChild(sender);
  }

  const bubble = document.createElement("div");
  bubble.classList.add("msg-bubble");
  bubble.innerHTML = isHtml ? content : parseMarkdown(content);
  group.appendChild(bubble);

  const time = document.createElement("span");
  time.classList.add("msg-time");
  time.textContent = getCurrentTime();
  group.appendChild(time);

  DOM.messagesArea.appendChild(group);
  scrollToBottom();
  return bubble;
}

/**
 * Agrega botones de retroalimentación (👍/👎) debajo de una respuesta del bot.
 * Cuando el usuario hace clic, se llama a POST /api/feedback en el backend,
 * lo que puede re-entrenar el modelo NLP (mejora continua).
 *
 * @param {HTMLElement} bubble    - Burbuja del mensaje del bot
 * @param {string} userMessage    - Pregunta original del usuario
 * @param {string} intent         - Intención clasificada por NLP.js
 */
function addFeedbackButtons(bubble, userMessage, intent) {
  const feedbackDiv = document.createElement("div");
  feedbackDiv.classList.add("feedback-row");
  feedbackDiv.innerHTML = `
    <span class="feedback-label">¿Fue útil esta respuesta?</span>
    <button class="feedback-btn feedback-btn--positive" aria-label="Respuesta útil" title="Sí, fue útil">👍</button>
    <button class="feedback-btn feedback-btn--negative" aria-label="Respuesta no útil" title="No fue útil">👎</button>
  `;

  const parent = bubble.parentElement;
  parent.appendChild(feedbackDiv);

  // Manejar clic en 👍 o 👎
  feedbackDiv.querySelectorAll(".feedback-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const rating = btn.classList.contains("feedback-btn--positive") ? "positive" : "negative";

      // Deshabilitar botones inmediatamente para evitar doble clic
      feedbackDiv.querySelectorAll(".feedback-btn").forEach(b => b.disabled = true);
      feedbackDiv.querySelector(".feedback-label").textContent = "Enviando…";

      try {
        // Llamar al endpoint de retroalimentación del backend
        const res = await fetch(`${BACKEND_URL}/api/feedback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userMessage, intent, rating }),
        });
        const data = await res.json();

        // Mostrar confirmación al usuario
        feedbackDiv.innerHTML = `<span class="feedback-thanks">${data.message || "¡Gracias por tu retroalimentación!"}</span>`;

        // Actualizar estadísticas de aprendizaje en el sidebar
        loadStats();

      } catch {
        feedbackDiv.innerHTML = `<span class="feedback-thanks">✓ Retroalimentación guardada</span>`;
      }
    });
  });
}

/** Muestra el indicador de "escribiendo..." */
function showTypingIndicator() {
  const group = document.createElement("div");
  group.classList.add("msg-group", "msg-group--bot");
  group.id = "typingGroup";
  group.setAttribute("aria-label", "El asistente está escribiendo");
  group.innerHTML = `
    <div class="typing-indicator">
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    </div>
  `;
  DOM.messagesArea.appendChild(group);
  scrollToBottom();
  return group;
}

/** Elimina el indicador de escritura */
function removeTypingIndicator() {
  const el = document.getElementById("typingGroup");
  if (el) el.remove();
}

/** Muestra la tarjeta de bienvenida */
function renderWelcomeCard() {
  const card = document.createElement("div");
  card.classList.add("welcome-card");
  card.innerHTML = `
    <div class="welcome-card__icon" aria-hidden="true">🤖</div>
    <h1 class="welcome-card__title">Asistente POO TechSolutions</h1>
    <p class="welcome-card__subtitle">
      Hola, soy tu asistente inteligente especializado en
      <strong>Programación Orientada a Objetos</strong>.
      Uso <strong>NLP.js</strong> para respuestas rápidas y <strong>Claude AI</strong>
      para preguntas complejas. Tu retroalimentación mejora mis respuestas con el tiempo.
    </p>
    <div class="welcome-card__chips" aria-label="Temas disponibles">
      <span class="welcome-chip">📦 Encapsulación</span>
      <span class="welcome-chip">🧬 Herencia</span>
      <span class="welcome-chip">🎭 Polimorfismo</span>
      <span class="welcome-chip">🎨 Abstracción</span>
      <span class="welcome-chip">🔌 Interfaces</span>
      <span class="welcome-chip">📐 Clases &amp; Objetos</span>
    </div>
  `;
  DOM.messagesArea.appendChild(card);
}

/* ══════════════════════════════════════════════════════════
   6. COMUNICACIÓN CON EL BACKEND (Express.js)
══════════════════════════════════════════════════════════ */

/**
 * Llama al endpoint POST /api/chat del servidor Express.
 * El backend decide si responde con NLP.js (chatbot local) o Claude API.
 *
 * @param {string} userMessage - Mensaje del usuario
 * @returns {Promise<Object>}  - { text, source, intent, confidence }
 */
async function sendToBackend(userMessage) {
  // Preparar el historial limitado a los últimos N mensajes
  const history = conversationHistory.slice(-MAX_HISTORY);

  const response = await fetch(`${BACKEND_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: userMessage, history }),
  });

  if (!response.ok) {
    throw new Error(`Backend error: ${response.status}`);
  }

  return response.json();
}

/**
 * Verifica la disponibilidad del backend Express.
 * Actualiza el indicador de estado en la UI.
 */
async function checkBackendHealth() {
  setStatus("loading", "Conectando al servidor…");
  try {
    const res = await fetch(`${BACKEND_URL}/api/health`);
    if (res.ok) {
      setStatus("online", "Servidor listo");
      DOM.agentStatus.textContent = "En línea · NLP.js + Claude AI";
    } else {
      setStatus("offline", "Error de servidor");
    }
  } catch {
    setStatus("offline", "Servidor no disponible");
    DOM.agentStatus.textContent = "Sin conexión al backend";
  }
}

/** Actualiza el indicador de estado visual */
function setStatus(state, label) {
  DOM.statusDot.className  = `status-dot ${state}`;
  DOM.statusLabel.textContent = label;
}

/* ══════════════════════════════════════════════════════════
   7. ESTADÍSTICAS DE APRENDIZAJE CONTINUO
   Carga y muestra las métricas del mecanismo de mejora del modelo NLP.
══════════════════════════════════════════════════════════ */

/**
 * Carga las estadísticas de aprendizaje desde GET /api/stats
 * y actualiza el panel del sidebar.
 */
async function loadStats() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/stats`);
    const stats = await res.json();

    DOM.statConversations.textContent = stats.totalConversations ?? "–";
    DOM.statPositive.textContent      = stats.positiveFeedback   ?? "–";
    DOM.statNlp.textContent           = stats.nlpResponses       ?? "–";
    DOM.statClaude.textContent        = stats.claudeResponses    ?? "–";

  } catch {
    // Silencioso: si el backend no está disponible, no actualizar
  }
}

/* ══════════════════════════════════════════════════════════
   8. FLUJO PRINCIPAL – ENVÍO DE MENSAJES
══════════════════════════════════════════════════════════ */

/**
 * Procesa el envío de un mensaje del usuario al backend.
 * Coordina: validación → UI bloqueada → llamada al backend → renderizado → retroalimentación.
 *
 * @param {string} [forcedMessage] - Mensaje forzado (desde botones de sugerencia)
 */
async function handleSend(forcedMessage) {
  const rawInput = forcedMessage ?? DOM.userInput.value;
  const userText = rawInput.trim();

  if (!userText || isWaiting) return;

  // 1. Bloquear UI
  isWaiting = true;
  DOM.userInput.value = "";
  DOM.userInput.style.height = "auto";
  DOM.sendBtn.disabled = true;
  DOM.charCounter.textContent = `0 / ${MAX_CHARS}`;
  DOM.charCounter.className = "char-counter";
  DOM.typingHint.hidden = false;

  // 2. Mostrar mensaje del usuario
  renderMessage("user", userText);

  // 3. Guardar en historial de contexto
  conversationHistory.push({ role: "user", content: userText });
  lastUserMessage = userText;

  // 4. Indicador de escritura
  const typingEl = showTypingIndicator();

  try {
    // 5. Llamar al backend Express (que usa NLP.js o Claude)
    const result = await sendToBackend(userText);

    removeTypingIndicator();

    // 6. Guardar respuesta en historial de contexto
    conversationHistory.push({ role: "assistant", content: result.text });

    // 7. Guardar intent para retroalimentación
    lastIntent = result.intent;

    // 8. Mostrar respuesta con etiqueta de fuente
    const sourceBadge = result.source === "nlp"
      ? `<span class="source-badge source-badge--nlp">NLP.js Local</span>`
      : result.source === "claude"
        ? `<span class="source-badge source-badge--claude">Claude AI</span>`
        : "";

    const bubble = renderMessage("bot", result.text);
    bubble.insertAdjacentHTML("afterend", sourceBadge);

    // 9. Agregar botones de retroalimentación (mejora continua)
    // Estos botones llaman a /api/feedback cuando el usuario los usa
    addFeedbackButtons(bubble, userText, result.intent);

    // 10. Actualizar estadísticas del panel lateral
    loadStats();

    if (result.source === "nlp") {
      console.info(`📦 Respuesta NLP.js: intent="${result.intent}" confidence=${result.confidence?.toFixed(3)}`);
    } else {
      console.info("🌐 Respuesta generada por Claude AI");
    }

  } catch (err) {
    removeTypingIndicator();
    const bubble = renderMessage("bot", `⚠️ Error al comunicarse con el servidor. Verifica que el backend esté corriendo en ${BACKEND_URL}`);
    bubble.classList.add("msg-bubble--error");
    console.error("Error al enviar al backend:", err);
  } finally {
    isWaiting = false;
    DOM.typingHint.hidden = true;
    DOM.userInput.focus();
    updateSendButton();
  }
}

/* ══════════════════════════════════════════════════════════
   9. CONTROLES DE LA INTERFAZ
══════════════════════════════════════════════════════════ */

function updateSendButton() {
  DOM.sendBtn.disabled = DOM.userInput.value.trim().length === 0 || isWaiting;
}

function updateCharCounter() {
  const len = DOM.userInput.value.length;
  DOM.charCounter.textContent = `${len} / ${MAX_CHARS}`;
  DOM.charCounter.className = "char-counter" +
    (len >= MAX_CHARS * 0.9 ? " danger" : len >= MAX_CHARS * 0.75 ? " warning" : "");
}

function autoResizeTextarea() {
  const el = DOM.userInput;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
}

function clearConversation() {
  conversationHistory.length = 0;
  lastIntent = null;
  lastUserMessage = null;
  DOM.messagesArea.innerHTML = "";
  renderWelcomeCard();
  renderMessage("system", "🔄 Conversación reiniciada. ¡Empecemos de nuevo!", false);
}

/* ══════════════════════════════════════════════════════════
   10. SIDEBAR MÓVIL
══════════════════════════════════════════════════════════ */

function openSidebar() {
  DOM.sidebar.classList.add("open");
  DOM.sidebarOverlay.classList.add("active");
  DOM.menuToggle.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
}

function closeSidebar() {
  DOM.sidebar.classList.remove("open");
  DOM.sidebarOverlay.classList.remove("active");
  DOM.menuToggle.setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
}

/* ══════════════════════════════════════════════════════════
   11. REGISTRO DE EVENTOS
══════════════════════════════════════════════════════════ */

function registerEventListeners() {
  DOM.userInput.addEventListener("input", () => {
    autoResizeTextarea();
    updateCharCounter();
    updateSendButton();
  });

  DOM.userInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  DOM.sendBtn.addEventListener("click", () => handleSend());
  DOM.btnClear.addEventListener("click", clearConversation);

  document.querySelectorAll(".suggestion-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const question = btn.dataset.question;
      if (!question || isWaiting) return;
      closeSidebar();
      DOM.userInput.value = question;
      autoResizeTextarea();
      updateCharCounter();
      handleSend(question);
    });
  });

  DOM.menuToggle.addEventListener("click", () => {
    DOM.sidebar.classList.contains("open") ? closeSidebar() : openSidebar();
  });

  DOM.sidebarOverlay.addEventListener("click", closeSidebar);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSidebar(); });
}

/* ══════════════════════════════════════════════════════════
   12. INICIALIZACIÓN
══════════════════════════════════════════════════════════ */

async function init() {
  console.log("🚀 TechSolutions Asistente POO v2.0 – Iniciando…");

  renderWelcomeCard();
  registerEventListeners();
  DOM.userInput.focus();

  // Verificar disponibilidad del backend Express
  await checkBackendHealth();

  // Cargar estadísticas del panel de aprendizaje
  await loadStats();

  // Actualizar estadísticas cada 30 segundos
  setInterval(loadStats, 30000);

  console.log("✅ Frontend listo. Conectado al backend Express.");
}

document.addEventListener("DOMContentLoaded", init);
