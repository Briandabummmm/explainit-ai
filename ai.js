const SUPABASE_URL = "https://qgsoynxdscohsqkkmplk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_jmHOv1UFilYfSaeaMGS68g_aXZCehPy";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
const MODEL_ID_F16 = "SmolLM2-360M-Instruct-q4f16_1-MLC";

const MODEL_ID_F32 = "SmolLM2-360M-Instruct-q4f32_1-MLC";

let engine = null;
let isLoading = false;
let isGenerating = false;
let generationController = null;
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
const sendButton = document.getElementById("sendButton");
const stopButton = document.getElementById("stopButton");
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
    messageInput.disabled = false;
    sendButton.disabled = false;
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
stopButton.addEventListener("click", stopGenerating);
/* =================================
   EXPLAINIT AI — BUILT-IN CALCULATOR
================================= */

function getMathExpression(input) {
  let text = input.toLowerCase().trim();

  text = text.replace(
    /^(what is|what's|calculate|compute|evaluate|solve|work out)\s+/i,
    ""
  );

  text = text.replace(/[?=]+$/, "").trim();

  text = text
    .replace(/multiplied by/g, "*")
    .replace(/divided by/g, "/")
    .replace(/\btimes\b/g, "*")
    .replace(/\bplus\b/g, "+")
    .replace(/\bminus\b/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/");

  text = text.replace(
    /(\d|\))\s*x\s*(?=\d|\()/g,
    "$1*"
  );

  if (!/[+\-*/]/.test(text)) return null;

  if (!/^[\d\s.+\-*/()]+$/.test(text)) {
    return null;
  }

  return text;
}

function calculateExpression(expression) {
  const tokens = expression.match(
    /\d+(?:\.\d+)?|[()+\-*/]/g
  );

  if (
    !tokens ||
    tokens.join("") !== expression.replace(/\s+/g, "")
  ) {
    throw new Error("Invalid calculation.");
  }

  let position = 0;

  function parsePrimary() {
    const token = tokens[position];

    if (token === "+" || token === "-") {
      position++;
      const value = parsePrimary();
      return token === "-" ? -value : value;
    }

    if (token === "(") {
      position++;

      const value = parseExpression();

      if (tokens[position] !== ")") {
        throw new Error("Missing closing parenthesis.");
      }

      position++;
      return value;
    }

    if (token && /^\d+(?:\.\d+)?$/.test(token)) {
      position++;
      return Number(token);
    }

    throw new Error("Invalid expression.");
  }

  function parseTerm() {
    let value = parsePrimary();

    while (
      tokens[position] === "*" ||
      tokens[position] === "/"
    ) {
      const operator = tokens[position++];
      const right = parsePrimary();

      if (operator === "*") {
        value *= right;
      } else {
        if (right === 0) {
          throw new Error("Division by zero is not allowed.");
        }

        value /= right;
      }
    }

    return value;
  }

  function parseExpression() {
    let value = parseTerm();

    while (
      tokens[position] === "+" ||
      tokens[position] === "-"
    ) {
      const operator = tokens[position++];
      const right = parseTerm();

      if (operator === "+") {
        value += right;
      } else {
        value -= right;
      }
    }

    return value;
  }

  const result = parseExpression();

  if (position !== tokens.length || !Number.isFinite(result)) {
    throw new Error("Invalid calculation.");
  }

  return Number(result.toPrecision(12)).toString();
}

function tryCalculate(message) {
  const expression = getMathExpression(message);

  if (expression === null) return null;

  try {
    const answer = calculateExpression(expression);
    return expression + " = " + answer;
  } catch (error) {
    return "Calculator: " + error.message;
  }
}

// Send a question to the AI.
async function sendMessage(text) {
  const message = text.trim();

  if (!message || isGenerating) return;
  
  const calculation = tryCalculate(message);

  if (calculation !== null) {
    welcome.style.display = "none";

    addMessage("user", message);
    addMessage("assistant", calculation);

    const historyItem = document.createElement("div");
    historyItem.className = "history-item";
    historyItem.textContent = message;
    chatHistory.prepend(historyItem);

    messageInput.value = "";
    return;
  }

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
   stopButton.hidden = false;
    sendButton.hidden = true;
  try {
  generationController = new AbortController();

const response = await engine.chat.completions.create({
  messages: conversation,
  temperature: 0.7,
  max_tokens: 400,
  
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
    stopButton.hidden = true;
    sendButton.hidden = false;
  }
}
function stopGenerating() {
  if (!isGenerating || !engine) return;

  engine.interruptGenerate();
  setStatus("GENERATION STOPPED", "ready");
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

// Skip the optional account welcome screen.
document.getElementById("skipAuth").addEventListener("click", () => {
  document.getElementById("authScreen").style.display = "none";
});
// Account screen navigation
const authWelcome = document.querySelector(".auth-card");
const signupForm = document.getElementById("signupForm");
const loginForm = document.getElementById("loginForm");

function showWelcome() {
  authWelcome.querySelectorAll(
    ":scope > *:not(#signupForm):not(#loginForm)"
  ).forEach(element => {
    element.style.display = "";
  });

  signupForm.style.display = "none";
  loginForm.style.display = "none";
}

function showAccountForm(form) {
  authWelcome.querySelectorAll(
    ":scope > *:not(#signupForm):not(#loginForm)"
  ).forEach(element => {
    element.style.display = "none";
  });

  signupForm.style.display = "none";
  loginForm.style.display = "none";

  form.style.display = "block";
}

document.getElementById("showSignup").addEventListener("click", () => {
  showAccountForm(signupForm);
});

document.getElementById("showLogin").addEventListener("click", () => {
  showAccountForm(loginForm);
});

document.getElementById("backFromSignup").addEventListener("click", showWelcome);
document.getElementById("backFromLogin").addEventListener("click", showWelcome);

// CREATE ACCOUNT
document.getElementById("signupSubmit").addEventListener("click", async () => {
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;
  const message = document.getElementById("signupMessage");

  message.textContent = "Creating your account...";

  const { data, error } = await supabaseClient.auth.signUp({
  email: email,
  password: password,
  options: {
    emailRedirectTo: "https://briandabummmm.github.io/explainit-ai/"
  }
});
  if (error) {
    message.textContent = error.message;
    return;
  }

  message.textContent = "Account created! Check your email to confirm your account.";
});

// LOG IN
document.getElementById("loginSubmit").addEventListener("click", async () => {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const message = document.getElementById("loginMessage");

  if (!email || !password) {
    message.textContent = "Please enter your email and password.";
    return;
  }

  message.textContent = "Logging in...";

  const { data, error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    message.textContent = error.message;
    return;
  }

  document.getElementById("authScreen").style.display = "none";
});
