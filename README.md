# TechSolutions – Asistente POO Inteligente v2.0

**Caso de Estudio: Programación III – UDI**  
**Autor:** John William Ruiz Zapata  
**Stack:** Node.js · Express.js · NLP.js · Claude API

---

## 📁 Estructura del Proyecto

```
techsolutions/
├── server.js              ← Backend: Node.js + Express + NLP.js
├── package.json
├── .env.example           ← Plantilla de variables de entorno
├── data/                  ← Carpeta creada automáticamente (persistencia ML)
│   ├── conversations.json ← Historial de conversaciones almacenadas
│   ├── feedback.json      ← Retroalimentación del usuario
│   └── nlp-model.nlp      ← Modelo NLP entrenado (persistido en disco)
└── public/                ← Frontend estático servido por Express
    ├── index.html
    ├── script.js
    └── styles.css
```

---

## 🚀 Instrucciones de Instalación y Ejecución

### Requisitos
- **Node.js** v18 o superior
- **npm** v9 o superior
- Clave de API de Anthropic (opcional; sin ella funciona en modo NLP local)

### Paso 1 – Clonar / descomprimir el proyecto
```bash
cd techsolutions
```

### Paso 2 – Instalar dependencias
```bash
npm install
```

### Paso 3 – Configurar variables de entorno
```bash
cp .env.example .env
# Editar .env y agregar tu ANTHROPIC_API_KEY
```

### Paso 4 – Iniciar el servidor
```bash
# Producción
npm start

# Desarrollo (con recarga automática)
npm run dev
```

### Paso 5 – Abrir en el navegador
```
http://localhost:3000
```

> **Primera ejecución:** el servidor entrenará el modelo NLP automáticamente (puede tomar 10-20 segundos). Las siguientes ejecuciones cargarán el modelo desde disco (`data/nlp-model.nlp`).

---

## 🔌 Endpoints de la API REST (Express.js)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/chat` | Enviar mensaje al chatbot |
| `POST` | `/api/feedback` | Registrar retroalimentación (👍/👎) |
| `GET`  | `/api/stats` | Estadísticas del sistema de aprendizaje |
| `GET`  | `/api/health` | Verificación de salud del servidor |

### Ejemplo: POST /api/chat
```json
// Request
{ "message": "¿Qué es la herencia en POO?", "history": [] }

// Response
{
  "text": "La **herencia** permite que una clase...",
  "source": "nlp",
  "intent": "poo.herencia",
  "confidence": 0.94
}
```

### Ejemplo: POST /api/feedback
```json
// Request
{ "userMessage": "¿Qué es la herencia?", "intent": "poo.herencia", "rating": "positive" }

// Response
{ "success": true, "message": "¡Gracias! Tu retroalimentación mejora el asistente 🧠" }
```

---

## ✅ Evaluación de Requisitos Técnicos

### 1. ✅ Backend con Node.js y Express.js
**Se cumple completamente.**

El archivo `server.js` implementa un servidor HTTP completo usando **Express.js** como framework:
- `express()` crea la aplicación
- `app.use(express.static(...))` sirve el frontend
- `app.post("/api/chat", ...)` maneja mensajes del chatbot
- `app.post("/api/feedback", ...)` gestiona retroalimentación
- `app.get("/api/stats", ...)` expone métricas de aprendizaje
- `app.listen(PORT, ...)` arranca el servidor en el puerto configurado

El frontend ya no llama directamente a la API de Claude; en su lugar usa `fetch("/api/chat")` para comunicarse con el backend Express.

```javascript
// server.js – línea representativa
const app = express();
app.post("/api/chat", async (req, res) => { ... });
app.listen(PORT, () => { ... });
```

---

### 2. ✅ Frontend HTML adaptado para comunicarse con el backend
**Se cumple completamente.**

El archivo `public/script.js` fue refactorizado para:
- Eliminar las llamadas directas a la API de Claude desde el navegador
- Usar `fetch("/api/chat", {...})` para comunicarse con el backend Express
- Mostrar el estado de conexión al servidor (no a Claude directamente)
- Incluir botones de retroalimentación que llaman a `POST /api/feedback`

El `index.html` mantiene toda la interfaz original y agrega:
- Panel de estadísticas de aprendizaje en el sidebar
- Badges de fuente (NLP.js / Claude AI) en cada respuesta

---

### 3. ✅ Biblioteca de chatbot integrada: NLP.js (node-nlp)
**Se cumple completamente.**

Se integra **NLP.js** (`node-nlp` v4) como framework de chatbot/NLP:

```javascript
const { NlpManager } = require("node-nlp");
const nlpManager = new NlpManager({ languages: ["es"] });
```

Funciones que usa el chatbot NLP:
- **`nlpManager.addDocument(lang, utterance, intent)`** – agrega frases de entrenamiento
- **`nlpManager.train()`** – entrena el modelo de clasificación
- **`nlpManager.process(lang, text)`** – clasifica la intención del usuario
- **`nlpManager.save(path)`** / **`nlpManager.load(path)`** – persiste el modelo en disco

El chatbot NLP maneja 10 intenciones (`poo.definicion`, `poo.herencia`, `poo.polimorfismo`, etc.) y responde automáticamente cuando la confianza supera el 60%. Para preguntas más complejas o ambiguas, delega a la API de Claude.

---

### 4. ✅ Mecanismo de mejora continua basado en Machine Learning
**Se cumple con tres componentes:**

**a) Almacenamiento de conversaciones** (`data/conversations.json`):
- Cada interacción se guarda con: timestamp, pregunta, respuesta, fuente, intent y confianza
- Persiste entre reinicios del servidor
- Máximo 500 registros (rotación automática)

**b) Retroalimentación del usuario** (`data/feedback.json`):
- Botones 👍/👎 en cada respuesta del bot
- La retroalimentación se almacena con la pregunta e intención asociada
- Endpoint dedicado: `POST /api/feedback`

**c) Re-entrenamiento incremental** (`data/nlp-model.nlp`):
- Cuando el usuario da 👍, el par (pregunta → intención) se agrega al modelo NLP
- Se llama a `nlpManager.train()` para re-entrenar el modelo
- El modelo actualizado se persiste en disco con `nlpManager.save()`
- En el próximo reinicio, el modelo cargado ya incluye el nuevo conocimiento

```javascript
// Ciclo de mejora continua (server.js)
async function processFeedback(userMessage, intent, rating) {
  if (rating === "positive") {
    nlpManager.addDocument("es", userMessage, intent); // Nuevo ejemplo
    await nlpManager.train();                           // Re-entrenamiento
    await nlpManager.save(NLP_MODEL_FILE);              // Persistencia
  }
}
```

Este mecanismo implementa un ciclo real de **aprendizaje supervisado incremental**: cada retroalimentación positiva expande el conjunto de entrenamiento y mejora la precisión del clasificador con el tiempo.

---

## 🔄 Flujo de Decisión del Chatbot

```
Usuario escribe pregunta
        ↓
Frontend → POST /api/chat (Express)
        ↓
NLP.js clasifica la intención
        ↓
¿Confianza ≥ 60%?
   Sí → Respuesta local (NLP.js)    → Badge "NLP.js Local"
   No → Llamada a Claude API        → Badge "Claude AI"
        ↓
Guardar conversación en disco
        ↓
Respuesta → Frontend
        ↓
Usuario da 👍/👎 → POST /api/feedback
        ↓ (si es 👍)
Re-entrenamiento NLP + guardado del modelo
```
