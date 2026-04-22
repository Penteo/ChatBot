/**
 * ============================================================
 * TechSolutions – Asistente POO Inteligente
 * Archivo: server.js
 *
 * Descripción:
 *   Servidor backend principal. Implementa:
 *   - Express.js como framework HTTP
 *   - node-nlp (NLP.js) como biblioteca de chatbot/NLP
 *   - Integración con la API de Claude (Anthropic) para respuestas avanzadas
 *   - Mecanismo de mejora continua: almacenamiento de conversaciones,
 *     retroalimentación del usuario y entrenamiento incremental del modelo NLP
 *
 * Caso de Estudio: Programación III – UDI
 * Autor: John William Ruiz Zapata
 * ============================================================
 */

"use strict";

/* ══════════════════════════════════════════════════════════
   1. DEPENDENCIAS
══════════════════════════════════════════════════════════ */
const express    = require("express");
const cors       = require("cors");
const bodyParser = require("body-parser");
const path       = require("path");
const fs         = require("fs");
const fetch      = require("node-fetch");

// NLP.js – biblioteca de chatbot/NLP local
// Proporciona: clasificación de intenciones, gestión de entidades y respuestas
const { NlpManager } = require("node-nlp");

/* ══════════════════════════════════════════════════════════
   2. CONFIGURACIÓN
══════════════════════════════════════════════════════════ */
const PORT       = process.env.PORT || 3000;
const API_URL    = "https://api.anthropic.com/v1/messages";
const API_MODEL  = "claude-sonnet-4-20250514";
const API_KEY    = process.env.ANTHROPIC_API_KEY || "";

// Rutas de archivos para persistencia del aprendizaje
const DATA_DIR        = path.join(__dirname, "data");
const CONVERSATIONS_FILE = path.join(DATA_DIR, "conversations.json");
const FEEDBACK_FILE      = path.join(DATA_DIR, "feedback.json");
const NLP_MODEL_FILE     = path.join(DATA_DIR, "nlp-model.nlp");

// Crear directorio de datos si no existe
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/* ══════════════════════════════════════════════════════════
   3. INICIALIZACIÓN DE NLP.js (BIBLIOTECA DE CHATBOT)
   node-nlp actúa como el framework de chatbot local:
   - Clasifica la intención del usuario
   - Mantiene un modelo entrenado sobre temas de POO
   - Se re-entrena automáticamente con retroalimentación positiva
══════════════════════════════════════════════════════════ */

/**
 * Instancia del gestor NLP de node-nlp.
 * Configurado para español (es) y sin logs verbosos.
 */
const nlpManager = new NlpManager({
  languages: ["es"],
  forceNER: true,
  nlu: { log: false },
});

/**
 * Corpus de entrenamiento base para el chatbot NLP.
 * Define intenciones (intents) y frases de ejemplo para cada una.
 * El modelo aprende a reconocer estas intenciones desde texto libre.
 */
const TRAINING_CORPUS = [
  // ── Intención: definición de POO ────────────────────────
  {
    intent: "poo.definicion",
    utterances: [
      "qué es la programación orientada a objetos",
      "qué es poo",
      "explícame la poo",
      "principios de la poo",
      "paradigma orientado a objetos",
      "para qué sirve la poo",
      "qué significa poo",
    ],
    answer: "poo.definicion",
  },
  // ── Intención: clase vs objeto ───────────────────────────
  {
    intent: "poo.clase_objeto",
    utterances: [
      "diferencia entre clase y objeto",
      "qué es una clase",
      "qué es un objeto en poo",
      "clase versus objeto",
      "instancia de clase",
      "cómo se define una clase",
    ],
    answer: "poo.clase_objeto",
  },
  // ── Intención: encapsulación ─────────────────────────────
  {
    intent: "poo.encapsulacion",
    utterances: [
      "qué es la encapsulación",
      "cómo funciona la encapsulación",
      "getters y setters",
      "atributos privados",
      "ocultar datos en poo",
      "modificadores de acceso",
    ],
    answer: "poo.encapsulacion",
  },
  // ── Intención: herencia ──────────────────────────────────
  {
    intent: "poo.herencia",
    utterances: [
      "qué es la herencia en poo",
      "cómo funciona la herencia",
      "clase padre e hija",
      "extends en java",
      "subclase y superclase",
      "reutilización de código con herencia",
    ],
    answer: "poo.herencia",
  },
  // ── Intención: polimorfismo ──────────────────────────────
  {
    intent: "poo.polimorfismo",
    utterances: [
      "qué es el polimorfismo",
      "cómo se usa el polimorfismo",
      "override en java",
      "sobrescritura de métodos",
      "muchas formas en poo",
      "polimorfismo en tiempo de ejecución",
    ],
    answer: "poo.polimorfismo",
  },
  // ── Intención: abstracción ───────────────────────────────
  {
    intent: "poo.abstraccion",
    utterances: [
      "qué es la abstracción",
      "clases abstractas",
      "abstract en java",
      "cómo implementar abstracción",
      "diferencia entre abstracta e interfaz",
    ],
    answer: "poo.abstraccion",
  },
  // ── Intención: interfaces ────────────────────────────────
  {
    intent: "poo.interfaces",
    utterances: [
      "qué es una interfaz en poo",
      "para qué sirven las interfaces",
      "implements en java",
      "interfaz vs clase abstracta",
      "contrato en poo",
      "múltiples interfaces",
    ],
    answer: "poo.interfaces",
  },
  // ── Intención: sobrecarga ────────────────────────────────
  {
    intent: "poo.sobrecarga",
    utterances: [
      "diferencia entre sobrecarga y sobrescritura",
      "qué es la sobrecarga de métodos",
      "overload en java",
      "mismo nombre distintos parámetros",
      "firma de método",
    ],
    answer: "poo.sobrecarga",
  },
  // ── Intención: saludo ────────────────────────────────────
  {
    intent: "saludo",
    utterances: [
      "hola",
      "buenos días",
      "buenas tardes",
      "qué tal",
      "hey",
      "cómo estás",
    ],
    answer: "saludo",
  },
  // ── Intención: fuera de contexto ────────────────────────
  {
    intent: "fuera_contexto",
    utterances: [
      "cuál es la capital de colombia",
      "quién ganó el mundial",
      "recomiéndame una película",
      "cuánto es dos más dos",
    ],
    answer: "fuera_contexto",
  },
];

/**
 * Agrega el corpus de entrenamiento al gestor NLP.
 * Cada entrada define: idioma, frase de ejemplo e intención.
 */
function loadTrainingCorpus() {
  for (const entry of TRAINING_CORPUS) {
    for (const utterance of entry.utterances) {
      nlpManager.addDocument("es", utterance, entry.intent);
    }
  }
  console.log(`📚 Corpus base cargado: ${TRAINING_CORPUS.length} intenciones`);
}

/**
 * Entrena o carga el modelo NLP desde disco.
 * Si ya existe un modelo guardado, lo carga para no re-entrenar innecesariamente.
 * Esto es parte del mecanismo de mejora continua: el modelo persiste entre reinicios.
 */
async function initNlpModel() {
  loadTrainingCorpus();

  // Cargar conversaciones retroalimentadas para enriquecer el modelo
  await loadFeedbackIntoModel();

  if (fs.existsSync(NLP_MODEL_FILE)) {
    // Cargar modelo pre-entrenado desde disco
    await nlpManager.load(NLP_MODEL_FILE);
    console.log("✅ Modelo NLP cargado desde disco");
  } else {
    // Entrenar desde cero y guardar
    console.log("🔄 Entrenando modelo NLP por primera vez…");
    await nlpManager.train();
    await nlpManager.save(NLP_MODEL_FILE);
    console.log("✅ Modelo NLP entrenado y guardado");
  }
}

/* ══════════════════════════════════════════════════════════
   4. MECANISMO DE MEJORA CONTINUA (MACHINE LEARNING)
   Implementa un ciclo de aprendizaje:
   a) Almacenamiento de conversaciones → historial auditado
   b) Retroalimentación del usuario (👍/👎) → datos de calidad
   c) Re-entrenamiento incremental → el modelo mejora con el tiempo
══════════════════════════════════════════════════════════ */

/**
 * Carga el archivo de conversaciones almacenadas.
 * @returns {Array} Lista de conversaciones previas
 */
function loadConversations() {
  if (!fs.existsSync(CONVERSATIONS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(CONVERSATIONS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

/**
 * Guarda una conversación completa en el archivo persistente.
 * Cada entrada contiene: timestamp, pregunta, respuesta, fuente y clasificación NLP.
 *
 * @param {Object} entry - Datos de la conversación
 */
function saveConversation(entry) {
  const conversations = loadConversations();
  conversations.push({ ...entry, timestamp: new Date().toISOString() });
  // Mantener máximo 500 conversaciones para evitar archivos enormes
  const trimmed = conversations.slice(-500);
  fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify(trimmed, null, 2));
}

/**
 * Carga el archivo de retroalimentación positiva del usuario.
 * @returns {Array} Lista de entradas con retroalimentación positiva
 */
function loadFeedback() {
  if (!fs.existsSync(FEEDBACK_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(FEEDBACK_FILE, "utf-8"));
  } catch {
    return [];
  }
}

/**
 * Agrega retroalimentación positiva al modelo NLP.
 * Cuando un usuario da 👍 a una respuesta, el par (pregunta, intención)
 * se agrega como nuevo documento de entrenamiento → mejora continua.
 *
 * @param {string} userMessage  - Pregunta original del usuario
 * @param {string} intent       - Intención clasificada (ej. "poo.herencia")
 * @param {string} rating       - "positive" o "negative"
 */
async function processFeedback(userMessage, intent, rating) {
  const feedback = loadFeedback();

  const entry = {
    userMessage,
    intent,
    rating,
    timestamp: new Date().toISOString(),
  };
  feedback.push(entry);
  fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(feedback.slice(-200), null, 2));

  // ── Mejora continua: re-entrenar con retroalimentación positiva ──
  if (rating === "positive" && intent && intent !== "None") {
    console.log(`🧠 Re-entrenando con retroalimentación positiva: "${userMessage}" → ${intent}`);
    // Agregar el nuevo ejemplo al modelo NLP
    nlpManager.addDocument("es", userMessage, intent);
    // Re-entrenar el modelo (incremental)
    await nlpManager.train();
    // Persistir el modelo actualizado en disco
    await nlpManager.save(NLP_MODEL_FILE);
    console.log("✅ Modelo NLP actualizado y guardado");
  }

  return entry;
}

/**
 * Carga las retroalimentaciones positivas previas al modelo NLP
 * antes del entrenamiento inicial. Esto asegura que el conocimiento
 * acumulado no se pierda entre reinicios del servidor.
 */
async function loadFeedbackIntoModel() {
  const feedback = loadFeedback();
  const positive  = feedback.filter(f => f.rating === "positive" && f.intent !== "None");

  if (positive.length > 0) {
    console.log(`🔁 Cargando ${positive.length} ejemplos de retroalimentación positiva al modelo`);
    for (const f of positive) {
      nlpManager.addDocument("es", f.userMessage, f.intent);
    }
  }
}

/* ══════════════════════════════════════════════════════════
   5. LÓGICA DEL CHATBOT
   Flujo de decisión:
   1. Clasificar intención con NLP.js (chatbot local)
   2. Si la confianza es alta → responder con la KB local
   3. Si la confianza es baja → delegar a Claude API
══════════════════════════════════════════════════════════ */

/** Umbral de confianza mínimo para usar la respuesta local del chatbot NLP */
const NLP_CONFIDENCE_THRESHOLD = 0.6;

/** Prompt de sistema para la API de Claude */
const SYSTEM_PROMPT = `Eres el Asistente Inteligente de TechSolutions, una empresa especializada en soporte y soluciones tecnológicas. Tu rol es ayudar a estudiantes y desarrolladores a comprender los conceptos de Programación Orientada a Objetos (POO) de forma clara, precisa y pedagógica.

Contexto académico:
- Materia: Programación III
- Institución: Universidad de Investigación y Desarrollo (UDI), Colombia
- Nivel: Ingeniería de Sistemas

Tus áreas de expertise incluyen:
1. Principios fundamentales de POO: encapsulación, herencia, polimorfismo, abstracción
2. Diferencias entre clases y objetos
3. Interfaces y clases abstractas
4. Sobrecarga y sobrescritura de métodos
5. Patrones de diseño orientados a objetos
6. Implementación de POO en lenguajes como Java y JavaScript

Lineamientos de respuesta:
- Responde siempre en español (Colombia)
- Sé claro, didáctico y usa ejemplos de código cuando sea útil
- Usa bloques de código delimitados por triple backtick con el lenguaje: \`\`\`java o \`\`\`javascript
- Estructura tus respuestas con negrita (**texto**) para los conceptos clave
- Sé conciso pero completo; no escribas respuestas de más de 400 palabras salvo que se pida explícitamente
- Si la pregunta no es sobre POO o tecnología, redirige amablemente hacia los temas del curso`;

/**
 * Respuestas locales del chatbot NLP, indexadas por intención.
 * Cuando el modelo NLP clasifica con alta confianza, usa estas respuestas
 * sin necesitar llamar a la API externa de Claude.
 */
const LOCAL_RESPONSES = {
  "poo.definicion": `**La Programación Orientada a Objetos (POO)** es un paradigma de programación basado en la concepción de **objetos**, que son instancias de **clases**.

Los **cuatro principios fundamentales** de la POO son:

- 🔐 **Encapsulación** – Ocultar los detalles internos y exponer solo lo necesario
- 🧬 **Herencia** – Reutilizar código mediante jerarquías de clases
- 🎭 **Polimorfismo** – Un mismo método con comportamientos distintos según el objeto
- 🎨 **Abstracción** – Modelar solo las características esenciales de un objeto

Estos principios permiten crear código modular, reutilizable y fácil de mantener.`,

  "poo.clase_objeto": `**Clase** y **Objeto** son conceptos fundamentales pero distintos:

| Concepto | Definición | Analogía |
|---|---|---|
| **Clase** | Plantilla o molde que define atributos y métodos | El plano de una casa |
| **Objeto** | Instancia concreta de una clase | Una casa construida |

\`\`\`java
// Clase: define la estructura
class Coche {
    String marca;
    int velocidad;
    void acelerar() { velocidad += 10; }
}
// Objetos: instancias concretas
Coche miCoche = new Coche();
Coche otroCoche = new Coche();
\`\`\`

Cada objeto tiene su **propio estado** pero comparte la **estructura** de la clase.`,

  "poo.encapsulacion": `La **encapsulación** consiste en ocultar los detalles internos y exponer solo lo necesario mediante **métodos públicos**.

\`\`\`java
class CuentaBancaria {
    private double saldo; // Atributo privado

    public double getSaldo() { return saldo; }

    public void setSaldo(double monto) {
        if (monto >= 0) this.saldo = monto;
    }
}
\`\`\`

Los métodos **getter** y **setter** son el mecanismo más común para implementar encapsulación.`,

  "poo.herencia": `La **herencia** permite que una clase **herede propiedades y métodos** de otra, favoreciendo la reutilización del código.

\`\`\`java
class Animal {
    String nombre;
    void comer() { System.out.println(nombre + " está comiendo"); }
}

class Perro extends Animal {
    void ladrar() { System.out.println("¡Guau!"); }
}

Perro perro = new Perro();
perro.nombre = "Rex";
perro.comer();  // Heredado
perro.ladrar(); // Propio
\`\`\`

En Java se usa **extends** para establecer la herencia.`,

  "poo.polimorfismo": `El **polimorfismo** es la capacidad de un objeto de tomar **muchas formas**. Permite que diferentes clases respondan de manera distinta al mismo método.

\`\`\`java
class Figura {
    double calcularArea() { return 0; }
}
class Circulo extends Figura {
    double radio;
    @Override
    double calcularArea() { return Math.PI * radio * radio; }
}
class Rectangulo extends Figura {
    double base, altura;
    @Override
    double calcularArea() { return base * altura; }
}
\`\`\`

Se logra principalmente mediante la **sobrescritura de métodos** (@Override).`,

  "poo.abstraccion": `La **abstracción** consiste en **ocultar los detalles de implementación** y mostrar solo las características esenciales.

\`\`\`java
abstract class Vehiculo {
    String marca;
    abstract void mover();       // Sin implementación
    void apagar() { System.out.println("Apagado"); }
}

class Carro extends Vehiculo {
    @Override
    void mover() { System.out.println("Rueda"); }
}
\`\`\`

Las clases **abstractas no se pueden instanciar directamente**; sirven como contratos para las subclases.`,

  "poo.interfaces": `Una **interfaz** define un **contrato de métodos** que una clase debe implementar.

\`\`\`java
interface Volador {
    void volar();
    default void aterrizar() { System.out.println("Aterrizando..."); }
}

class Pato implements Volador {
    @Override
    public void volar() { System.out.println("El pato vuela"); }
}
\`\`\`

**Diferencia clave:** una clase puede heredar de **una sola** clase, pero implementar **múltiples** interfaces.`,

  "poo.sobrecarga": `Son dos mecanismos distintos del polimorfismo:

| | **Sobrecarga** | **Sobrescritura** |
|---|---|---|
| **Dónde** | Misma clase | Clase hija |
| **Parámetros** | Diferentes | Iguales |
| **Palabra clave** | – | @Override |

\`\`\`java
class Calculadora {
    int sumar(int a, int b) { return a + b; }
    double sumar(double a, double b) { return a + b; } // Sobrecarga
}
class Gato extends Animal {
    @Override
    void sonido() { System.out.println("Miau"); } // Sobrescritura
}
\`\`\``,

  "saludo": `¡Hola! 👋 Soy el **Asistente POO de TechSolutions**. Estoy aquí para ayudarte con todos los conceptos de **Programación Orientada a Objetos**.

Puedes preguntarme sobre:
- 🔐 Encapsulación, 🧬 Herencia, 🎭 Polimorfismo, 🎨 Abstracción
- 📦 Clases y Objetos
- 🔌 Interfaces y clases abstractas
- 🔄 Sobrecarga vs Sobrescritura

¿Por dónde empezamos?`,

  "fuera_contexto": `Esa pregunta está fuera de mi área de especialización. Soy un asistente dedicado exclusivamente a la **Programación Orientada a Objetos (POO)**.

¿Te gustaría que te explique algún concepto de POO? Por ejemplo: encapsulación, herencia, polimorfismo o abstracción.`,
};

/**
 * Obtiene una respuesta del chatbot NLP local o de la API de Claude.
 *
 * Flujo:
 * 1. Procesar la pregunta con NLP.js para clasificar la intención
 * 2. Si la confianza supera el umbral → usar respuesta local
 * 3. Si no → llamar a la API de Claude para respuesta generativa
 *
 * @param {string} userMessage     - Mensaje del usuario
 * @param {Array}  history         - Historial de la conversación
 * @returns {Promise<Object>}      - { text, source, intent, confidence }
 */
async function getChatbotResponse(userMessage, history = []) {
  // ── Paso 1: Clasificar intención con NLP.js ──────────────
  const nlpResult = await nlpManager.process("es", userMessage);
  const { intent, score: confidence } = nlpResult;

  console.log(`🔍 NLP: intent="${intent}" confidence=${confidence?.toFixed(3)}`);

  // ── Paso 2: Alta confianza → respuesta local del chatbot ──
  if (confidence >= NLP_CONFIDENCE_THRESHOLD && LOCAL_RESPONSES[intent]) {
    console.log(`✅ Respondiendo con chatbot NLP local (${intent})`);
    return {
      text: LOCAL_RESPONSES[intent],
      source: "nlp",
      intent,
      confidence,
    };
  }

  // ── Paso 3: Baja confianza → delegar a Claude API ─────────
  console.log(`🌐 Confianza baja (${confidence?.toFixed(3)}), delegando a Claude API`);
  try {
    const messages = [
      ...history,
      { role: "user", content: userMessage },
    ];

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(API_KEY ? { "x-api-key": API_KEY, "anthropic-version": "2023-06-01" } : {}),
      },
      body: JSON.stringify({
        model: API_MODEL,
        max_tokens: 1000,
        system: SYSTEM_PROMPT,
        messages,
      }),
    });

    if (!response.ok) {
      throw new Error(`Claude API error: ${response.status}`);
    }

    const data = await response.json();
    const text = data.content
      .filter(b => b.type === "text")
      .map(b => b.text)
      .join("");

    return { text, source: "claude", intent, confidence };

  } catch (err) {
    console.error("⚠️ Error llamando Claude API:", err.message);
    // Fallback: respuesta genérica
    return {
      text: `No pude procesar tu pregunta en este momento. Por favor, intenta de nuevo o pregunta sobre **encapsulación, herencia, polimorfismo o abstracción**.`,
      source: "error",
      intent,
      confidence,
    };
  }
}

/* ══════════════════════════════════════════════════════════
   6. SERVIDOR EXPRESS
══════════════════════════════════════════════════════════ */
const app = express();

// ── Middlewares ──────────────────────────────────────────
app.use(cors());
app.use(bodyParser.json());
// Servir archivos estáticos del frontend (index.html, script.js, styles.css)
app.use(express.static(path.join(__dirname, "public")));

/* ──────────────────────────────────────────────────────────
   RUTA: POST /api/chat
   Recibe el mensaje del usuario y devuelve la respuesta del chatbot.
────────────────────────────────────────────────────────── */
app.post("/api/chat", async (req, res) => {
  const { message, history = [] } = req.body;

  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "El campo 'message' es requerido" });
  }

  try {
    const result = await getChatbotResponse(message.trim(), history);

    // Guardar la conversación para el historial de mejora continua
    saveConversation({
      userMessage: message.trim(),
      botResponse: result.text,
      source: result.source,
      intent: result.intent,
      confidence: result.confidence,
    });

    res.json(result);
  } catch (err) {
    console.error("Error en /api/chat:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

/* ──────────────────────────────────────────────────────────
   RUTA: POST /api/feedback
   Recibe retroalimentación del usuario (👍/👎) y re-entrena el modelo.
   Este endpoint es el núcleo del mecanismo de mejora continua.
────────────────────────────────────────────────────────── */
app.post("/api/feedback", async (req, res) => {
  const { userMessage, intent, rating } = req.body;

  if (!userMessage || !rating || !["positive", "negative"].includes(rating)) {
    return res.status(400).json({ error: "Datos de retroalimentación inválidos" });
  }

  try {
    const entry = await processFeedback(userMessage, intent, rating);
    res.json({
      success: true,
      message: rating === "positive"
        ? "¡Gracias! Tu retroalimentación mejora el asistente 🧠"
        : "Gracias por el aviso. Seguiremos mejorando.",
      entry,
    });
  } catch (err) {
    console.error("Error en /api/feedback:", err);
    res.status(500).json({ error: "Error al procesar retroalimentación" });
  }
});

/* ──────────────────────────────────────────────────────────
   RUTA: GET /api/stats
   Devuelve estadísticas del sistema de aprendizaje.
────────────────────────────────────────────────────────── */
app.get("/api/stats", (req, res) => {
  const conversations = loadConversations();
  const feedback      = loadFeedback();

  const stats = {
    totalConversations: conversations.length,
    totalFeedback: feedback.length,
    positiveFeedback: feedback.filter(f => f.rating === "positive").length,
    negativeFeedback: feedback.filter(f => f.rating === "negative").length,
    nlpResponses: conversations.filter(c => c.source === "nlp").length,
    claudeResponses: conversations.filter(c => c.source === "claude").length,
    modelFile: fs.existsSync(NLP_MODEL_FILE) ? "Modelo entrenado ✅" : "No entrenado ❌",
  };

  res.json(stats);
});

/* ──────────────────────────────────────────────────────────
   RUTA: GET /api/health
   Verificación de salud del servidor.
────────────────────────────────────────────────────────── */
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

/* ──────────────────────────────────────────────────────────
   Ruta fallback: devolver index.html para SPA
────────────────────────────────────────────────────────── */
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

/* ══════════════════════════════════════════════════════════
   7. ARRANQUE DEL SERVIDOR
══════════════════════════════════════════════════════════ */
async function startServer() {
  try {
    // Inicializar el modelo NLP antes de aceptar peticiones
    await initNlpModel();

    app.listen(PORT, () => {
      console.log("═══════════════════════════════════════");
      console.log("🚀 TechSolutions – Asistente POO");
      console.log(`   Servidor: http://localhost:${PORT}`);
      console.log(`   API Key:  ${API_KEY ? "Configurada ✅" : "No configurada (modo local)"}`);
      console.log("═══════════════════════════════════════");
    });
  } catch (err) {
    console.error("❌ Error al iniciar el servidor:", err);
    process.exit(1);
  }
}

startServer();
