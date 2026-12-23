
const MODEL_ID_F16 = "SmolLM2-360M-Instruct-q4f16_1-MLC";

const MODEL_ID_F32 = "SmolLM2-360M-Instruct-q4f32_1-MLC";

let engine = null;
let isLoading = false;
let isGenerating = false;

let conversation = [
  {
    role: "system",
    content: "You are ExplainIt AI, a helpful general-purpose assistant. Explain things clearly, help with questions and coding, and be honest when you are unsure."
  }
];

const messageInput = document.getElementById("messageInput");
const messages = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const chatHistory = document.getElementById("chatHistory");

// Create AI controls in the existing top bar.
const topbar = document.querySelector(".topbar-right");

if (topbar) {
  topbar.innerHTML = `
    <span class="status" id="aiStatus">AI NOT LOADED</span>
    <button class="topbar-button" id="loadAIButton">
      Load Local AI
    </button>
  `;
}

const aiStatus = document.getElementById("aiStatus");
const loadAIButton = document.getElementById("loadAIButton");

const style = document.createElement("style");

style.textContent = `
  .status.loading::before {
    background: #a68cff;
    box-shadow: 0 0 12px #a68cff;
  }

  .status.ready::before {
    background: #65e5a2;
    box-shadow: 0 0 12px #65e5a2;
  }

  .status.error::before {
    background: #ff7272;
    box-shadow: 0 0 12px #ff7272;
  }

  #loadAIButton:disabled {
    opacity: .65;
    cursor: wait;
  }
`;

document.head.appendChild(style);

function setStatus(text, state = "") {
  aiStatus.textContent = text;
  aiStatus.className = "status " + state;
}

function addMessage(role, text) {
  const isUser = role === "user";

  const row = document.createElement("div");
  row.className = isUser ? "message user" : "message";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = isUser ? "U" : "✦";

  const content = document.createElement("div");
  content.className = "message-content";

  const name = document.createElement("span");
  name.className = "message-name";
  name.textContent = isUser ? "You" : "ExplainIt AI";

  const textElement = document.createElement("div");
  textElement.textContent = text;
  textElement.style.whiteSpace = "pre-wrap";

  content.append(name, textElement);
  row.append(avatar, content);
  messages.appendChild(row);

  const area = document.getElementById("chatArea");
  area.scrollTop = area.scrollHeight;

  return textElement;
}

// Load the local AI model.
async function loadAI() {
  if (engine || isLoading) return;

  if (!navigator.gpu) {
    setStatus("WEBGPU UNAVAILABLE", "error");
    return;
  }

  isLoading = true;
  loadAIButton.disabled = true;
  loadAIButton.textContent = "Loading AI...";

  setStatus("STARTING AI...", "loading");

  try {
    const adapter = await navigator.gpu.requestAdapter();

if (!adapter) {
  throw new Error("No compatible GPU adapter found.");
}

const selectedModelId = adapter.features.has("shader-f16")
  ? MODEL_ID_F16
  : MODEL_ID_F32;
    const webllm = await import(
      "https://esm.run/@mlc-ai/web-llm"
    );

    engine = await webllm.CreateMLCEngine(
      selectedModelId,
      {
        initProgressCallback: (progress) => {
          setStatus("DOWNLOADING MODEL...", "loading");
          console.log(progress.text);
          aiStatus.title = progress.text || "";
        }
      }
    );

    setStatus("LOCAL AI READY", "ready");

    loadAIButton.textContent = "AI Ready";
    welcome.style.display = "none";

    addMessage(
      "assistant",
      "Hello! I'm ExplainIt AI. I'm ready to help. What would you like to explore?"
    );

  } catch (error) {
    console.error("AI loading failed:", error);

    engine = null;
    setStatus("AI LOAD FAILED", "error");

    loadAIButton.disabled = false;
    loadAIButton.textContent = "Try Again";

    addMessage(
      "assistant",
      "I couldn't load the AI model. Please check the browser console for more information."
    );

  } finally {
    isLoading = false;
  }
}

loadAIButton.addEventListener("click", loadAI);

// Send a question to the AI.
async function sendMessage(text) {
  const message = text.trim();

  if (!message || isGenerating) return;

  if (!engine) {
    addMessage(
      "assistant",
      "Please load the local AI model first."
    );
    return;
  }

  welcome.style.display = "none";

  addMessage("user", message);

  conversation.push({
    role: "user",
    content: message
  });

  const answerElement = addMessage(
    "assistant",
    "Thinking..."
  );

  const historyItem = document.createElement("div");
  historyItem.className = "history-item";
  historyItem.textContent = message;
  chatHistory.prepend(historyItem);

  isGenerating = true;
  setStatus("AI THINKING...", "loading");

  try {
    const response = await engine.chat.completions.create({
      messages: conversation,
      temperature: 0.7,
      max_tokens: 400
    });

    const answer =
      response.choices[0]?.message?.content ||
      "I couldn't generate a response.";

    answerElement.textContent = answer;

    conversation.push({
      role: "assistant",
      content: answer
    });

    setStatus("LOCAL AI READY", "ready");

  } catch (error) {
    console.error("AI response failed:", error);

    answerElement.textContent =
      "Something went wrong while generating your response.";

    conversation.pop();

    setStatus("RESPONSE FAILED", "error");

  } finally {
    isGenerating = false;
  }
}

// Intercept the existing send button.
document.addEventListener("click", (event) => {
  if (event.target.closest("#sendButton")) {
    event.preventDefault();
    event.stopImmediatePropagation();
    sendMessage(messageInput.value);
  }
}, true);

// Handle Enter to send.
document.addEventListener("keydown", (event) => {
  if (
    event.target === messageInput &&
    event.key === "Enter" &&
    !event.shiftKey
  ) {
    event.preventDefault();
    event.stopImmediatePropagation();
    sendMessage(messageInput.value);
  }
}, true);

// Handle suggested questions.
document.addEventListener("click", (event) => {
  const suggestion = event.target.closest(".suggestion");

  if (suggestion) {
    event.preventDefault();
    event.stopImmediatePropagation();
    sendMessage(suggestion.dataset.prompt);
  }
}, true);

// Reset the AI conversation.
document.getElementById("newChat").addEventListener("click", () => {
  conversation = [
    {
      role: "system",
      content: "You are ExplainIt AI, a helpful general-purpose assistant. Explain things clearly, help with questions and coding, and be honest when you are unsure."
    }
  ];
});
