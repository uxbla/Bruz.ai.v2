"use strict";

/* BRUZ AI V2 - APP.JS */

const $ = id => document.getElementById(id);
const STORE = "bruz_v2_messages";
const SETTINGS = "bruz_v2_settings";
const MEMORY = "bruz_v2_memory";

const modelNames = {
  fast: "Tez",
  standard: "Standart",
  pro: "Kuchli",
  max: "Eng kuchli"
};

function readJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

let messages = readJSON(STORE, []);
let settings = readJSON(SETTINGS, {
  model: "fast",
  thinking: "low",
  persona: "angry",
  language: "auto",
  theme: "dark",
  enterSend: true,
  saveHistory: true,
  autoMemory: true,
  voiceReply: false,
  voiceSpeed: "1"
});

let files = [];
let busy = false;
let currentPage = "chat";

function on(id, event, callback) {
  const element = $(id);
  if (element) element.addEventListener(event, callback);
  return element;
}

function value(id, fallback = "") {
  return $(id)?.value ?? fallback;
}

function checked(id, fallback = false) {
  return $(id)?.checked ?? fallback;
}

function toast(message) {
  const el = $("toast");
  if (!el) return;

  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 2600);
}

function saveSettings() {
  localStorage.setItem(SETTINGS, JSON.stringify(settings));
}

function saveMessages() {
  if (settings.saveHistory) {
    localStorage.setItem(STORE, JSON.stringify(messages.slice(-100)));
  } else {
    localStorage.removeItem(STORE);
  }
}

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function safeMarkdown(text) {
  if (!window.marked || !window.DOMPurify) {
    return escapeHTML(text).replace(/\n/g, "<br>");
  }

  return window.DOMPurify.sanitize(
    window.marked.parse(String(text))
  );
}

/* CHAT */

function renderMessages() {
  const root = $("messages");
  if (!root) return;

  const welcome = $("welcome");
  if (welcome) {
    welcome.style.display = messages.length ? "none" : "flex";
  }

  root.innerHTML = "";

  messages.forEach(item => {
    const article = document.createElement("article");
    article.className = "message " + item.role;

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    bubble.innerHTML = item.role === "assistant"
      ? safeMarkdown(item.text)
      : escapeHTML(item.text || "").replace(/\n/g, "<br>");

    if (item.files?.length) {
      const fileList = document.createElement("div");
      fileList.className = "message-meta";
      fileList.textContent = item.files
        .map(file => file.name)
        .join(" · ");
      article.appendChild(fileList);
    }

    article.appendChild(bubble);

    const meta = document.createElement("div");
    meta.className = "message-meta";
    meta.textContent = item.role === "user" ? "Siz" : "BRUZ AI";
    article.appendChild(meta);

    if (item.role === "assistant") {
      const actions = document.createElement("div");
      actions.className = "message-actions";

      const copy = document.createElement("button");
      copy.textContent = "Nusxalash";

      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(item.text);
          toast("Javob nusxalandi");
        } catch {
          toast("Nusxalash amalga oshmadi");
        }
      };

      actions.appendChild(copy);
      article.appendChild(actions);
    }

    root.appendChild(article);
  });

  const chat = $("chat");
  if (chat) chat.scrollTop = chat.scrollHeight;

  renderHistory();
}

function renderHistory() {
  const root = $("historyList");
  if (!root) return;

  root.innerHTML = "";

  const userMessages = messages.filter(
    item => item.role === "user"
  );

  if (!userMessages.length) {
    root.innerHTML =
      '<div class="history-empty">Hozircha chat yo‘q</div>';
    return;
  }

  userMessages.slice(-12).reverse().forEach(item => {
    const button = document.createElement("button");
    button.className = "history-item";
    button.textContent = item.text || "Biriktirilgan fayl";

    button.onclick = () => {
      $("chat")?.scrollTo({ top: 0, behavior: "smooth" });
    };

    root.appendChild(button);
  });
}

function updateSendButton() {
  const button = $("sendButton");
  if (!button) return;

  button.disabled = busy ||
    (!value("messageInput").trim() && files.length === 0);
}

function setPage(page) {
  currentPage = page;

  document.querySelectorAll(".page").forEach(el => {
    el.classList.remove("active");
  });

  $("page-" + page)?.classList.add("active");

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  const headings = {
    chat: "Yangi suhbat",
    studio: "Media studiyasi",
    memory: "Xotira",
    connectors: "Connectors",
    settings: "Sozlamalar"
  };

  if ($("pageHeading")) {
    $("pageHeading").textContent = headings[page] || "BRUZ AI";
  }

  $("sidebar")?.classList.remove("open");
}

/* MODEL */

function setModel(model) {
  if (!modelNames[model]) model = "fast";

  settings.model = model;
  saveSettings();

  if ($("modelLabel")) {
    $("modelLabel").textContent = modelNames[model];
  }

  document.querySelectorAll(".model-option").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.model === model
    );
  });

  if ($("defaultModel")) {
    $("defaultModel").value = model;
  }
}

function setThinking(thinking) {
  settings.thinking = thinking;
  saveSettings();

  if ($("thinkingSelect")) {
    $("thinkingSelect").value = thinking;
  }

  if ($("defaultThinking")) {
    $("defaultThinking").value = thinking;
  }

  if ($("thinkingLabel")) {
    $("thinkingLabel").textContent = thinking.toUpperCase();
  }
}

/* THEME AND SETTINGS */

function applyTheme(theme) {
  settings.theme = theme;

  document.body.classList.toggle(
    "light",
    theme === "light"
  );

  document.querySelectorAll(".theme-card").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.theme === theme
    );
  });

  saveSettings();
}

function applySettings() {
  const fields = {
    languageSelect: settings.language,
    defaultModel: settings.model,
    defaultThinking: settings.thinking,
    thinkingSelect: settings.thinking,
    voiceSpeed: settings.voiceSpeed
  };

  Object.entries(fields).forEach(([id, val]) => {
    if ($(id)) $(id).value = val;
  });

  const toggles = {
    enterSend: settings.enterSend,
    saveHistory: settings.saveHistory,
    autoMemory: settings.autoMemory,
    voiceReply: settings.voiceReply
  };

  Object.entries(toggles).forEach(([id, val]) => {
    if ($(id)) $(id).checked = val;
  });

  setModel(settings.model);
  setThinking(settings.thinking);
  applyTheme(settings.theme);

  document.querySelectorAll(".persona-card").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.persona === settings.persona
    );
  });
}

function setSettingPanel(name) {
  document.querySelectorAll(".settings-tab").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.setting === name
    );
  });

  document.querySelectorAll(".setting-panel").forEach(panel => {
    panel.classList.toggle(
      "active",
      panel.id === "setting-" + name
    );
  });
}

/* ATTACHMENTS */

function addFiles(fileList) {
  const incoming = Array.from(fileList || []);

  const accepted = incoming.filter(file => {
    const type = file.type || "";

    const valid =
      type.startsWith("image/") ||
      type.startsWith("video/") ||
      type.startsWith("audio/") ||
      [
        "application/pdf",
        "text/plain",
        "text/markdown",
        "text/csv",
        "application/json"
      ].includes(type);

    if (!valid) {
      toast(file.name + " qo‘llab-quvvatlanmaydi");
      return false;
    }

    if (file.size > 18 * 1024 * 1024) {
      toast(file.name + " 18 MB dan katta");
      return false;
    }

    return true;
  });

  files = [...files, ...accepted].slice(0, 5);

  renderFilePreview();
  updateSendButton();
}

function renderFilePreview() {
  const root = $("attachmentPreview");
  if (!root) return;

  root.innerHTML = "";

  files.forEach((file, index) => {
    const item = document.createElement("div");
    item.className = "preview-item";
    item.textContent = file.name;

    const remove = document.createElement("button");
    remove.textContent = "×";

    remove.onclick = () => {
      files.splice(index, 1);
      renderFilePreview();
      updateSendButton();
    };

    item.appendChild(remove);
    root.appendChild(item);
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve({
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        data: String(reader.result).split(",")[1]
      });
    };

    reader.onerror = () => {
      reject(new Error(file.name + " o‘qilmadi"));
    };

    reader.readAsDataURL(file);
  });
}

/* MEMORY */

function getMemory() {
  return localStorage.getItem(MEMORY) || "";
}

function rememberCommand(text) {
  if (!settings.autoMemory) return false;

  const match = text.match(
    /^(eslab qol|xotiraga saqla)\s*:\s*(.+)$/i
  );

  if (!match) return false;

  const updated = (
    getMemory() + "\n" + match[2]
  ).trim().slice(-5000);

  localStorage.setItem(MEMORY, updated);

  if ($("memoryText")) {
    $("memoryText").value = updated;
  }

  messages.push({
    role: "assistant",
    text: "Ma’lumot ushbu qurilmadagi BRUZ AI xotirasiga saqlandi."
  });

  saveMessages();
  renderMessages();

  return true;
}

/* SEND MESSAGE */

async function sendMessage(event) {
  event?.preventDefault();

  if (busy) return;

  const text = value("messageInput").trim();

  if (!text && !files.length) return;

  if (text && rememberCommand(text)) {
    $("messageInput").value = "";
    updateSendButton();
    return;
  }

  busy = true;

  const currentFiles = [...files];

  const userMessage = {
    role: "user",
    text,
    files: currentFiles.map(file => ({
      name: file.name
    }))
  };

  messages.push(userMessage);

  $("messageInput").value = "";
  $("messageInput").style.height = "auto";

  files = [];
  renderFilePreview();
  updateSendButton();

  saveMessages();
  renderMessages();

  const typing = document.createElement("article");
  typing.className = "message assistant";
  typing.innerHTML =
    '<div class="typing"><span></span><span></span><span></span></div>';

  $("messages")?.appendChild(typing);

  try {
    const attachments = await Promise.all(
      currentFiles.map(fileToBase64)
    );

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: messages.slice(-20).map(item => ({
          role: item.role,
          content: item.text,
          attachments: item === userMessage
            ? attachments
            : []
        })),

        persona: settings.persona,
        model: settings.model,
        thinking: settings.thinking,
        language: settings.language,
        memory: getMemory()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Server bilan bog‘lanishda xatolik"
      );
    }

    const reply = data.reply || "Javob bo‘sh qaytdi.";

    messages.push({
      role: "assistant",
      text: reply
    });

    if (settings.voiceReply) {
      speak(reply);
    }

  } catch (error) {
    messages.push({
      role: "assistant",
      text: "Xatolik: " + error.message
    });

  } finally {
    typing.remove();

    busy = false;

    saveMessages();
    renderMessages();
    updateSendButton();
  }
}

/* VOICE */

function speak(text) {
  if (!("speechSynthesis" in window)) {
    toast("Ovozli javob brauzerda mavjud emas");
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.rate = Number(settings.voiceSpeed) || 1;

  utterance.lang =
    settings.language === "ru" ? "ru-RU" :
    settings.language === "ko" ? "ko-KR" :
    settings.language === "en" ? "en-US" :
    "uz-UZ";

  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function setupVoice() {
  const Speech =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  on("voiceButton", "click", () => {
    if (!Speech) {
      toast("Ovozli kiritish brauzeringizda mavjud emas");
      return;
    }

    const recognition = new Speech();

    recognition.lang =
      settings.language === "ru" ? "ru-RU" :
      settings.language === "ko" ? "ko-KR" :
      settings.language === "en" ? "en-US" :
      "uz-UZ";

    recognition.interimResults = false;

    recognition.onresult = event => {
      const input = $("messageInput");
      if (!input) return;

      input.value += event.results[0][0].transcript;
      updateSendButton();
    };

    recognition.onerror = () => {
      toast("Mikrofonga ruxsat berilmadi");
    };

    try {
      recognition.start();
      toast("Tinglayapman...");
    } catch {
      toast("Mikrofon hozir band");
    }
  });
}

/* CONNECTORS */

function setupConnectorFilters() {
  let activeFilter = "all";

  function filter() {
    const query = value("connectorSearch")
      .toLowerCase()
      .trim();

    document.querySelectorAll(".connector-card").forEach(card => {
      const categoryMatch =
        activeFilter === "all" ||
        card.dataset.category === activeFilter;

      const nameMatch =
        (card.dataset.name || "")
          .toLowerCase()
          .includes(query);

      card.style.display =
        categoryMatch && nameMatch ? "" : "none";
    });
  }

  document.querySelectorAll(".connector-filter").forEach(button => {
    button.onclick = () => {
      activeFilter = button.dataset.filter;

      document.querySelectorAll(".connector-filter").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      filter();
    };
  });

  on("connectorSearch", "input", filter);

  document.querySelectorAll(".connector-action").forEach(button => {
    button.onclick = () => {
      toast(
        button.dataset.connector +
        ": haqiqiy ulanish uchun API/OAuth sozlamasi kerak."
      );
    };
  });
}

/* CHAT HISTORY */

function exportChats() {
  const blob = new Blob(
    [JSON.stringify(messages, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "bruz-chat-history.json";
  link.click();

  URL.revokeObjectURL(url);
  toast("Chat tarixi eksport qilindi");
}

function clearChats() {
  if (!confirm("Barcha chat tarixini tozalaysizmi?")) return;

  messages = [];

  saveMessages();
  renderMessages();

  toast("Chat tarixi tozalandi");
}

function clearMemory() {
  if (!confirm("Saqlangan xotirani tozalaysizmi?")) return;

  localStorage.removeItem(MEMORY);

  if ($("memoryText")) {
    $("memoryText").value = "";
  }

  toast("Xotira tozalandi");
}

/* MEDIA STUDIO */

function setupStudio() {
  on("generateImage", "click", async () => {
    const prompt = value("imagePrompt").trim();

    if (!prompt) {
      toast("Rasm tavsifini yozing");
      return;
    }

    const button = $("generateImage");
    button.disabled = true;
    button.textContent = "Tayyorlanmoqda...";

    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ prompt })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Rasm yaratilmadi");
      }

      const result = $("imageResult");
      result.innerHTML = "";

      const image = document.createElement("img");
      image.src = data.image;
      image.alt = "BRUZ AI yaratgan rasm";

      result.appendChild(image);

    } catch (error) {
      toast(error.message);

    } finally {
      button.disabled = false;
      button.textContent = "Rasm yaratish";
    }
  });

  on("generateVideo", "click", async () => {
    const prompt = value("videoPrompt").trim();

    if (!prompt) {
      toast("Video tavsifini yozing");
      return;
    }

    const button = $("generateVideo");
    button.disabled = true;
    button.textContent = "Tayyorlanmoqda...";

    try {
      const response = await fetch("/api/video", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ prompt })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Video yaratilmadi");
      }

      const result = $("videoResult");
      result.innerHTML = "";

      const video = document.createElement("video");
      video.controls = true;
      video.src = data.video;

      result.appendChild(video);

    } catch (error) {
      toast(error.message);

    } finally {
      button.disabled = false;
      button.textContent = "Video yaratish";
    }
  });
}

/* SHEETS */

function openSheet(name) {
  $("overlay")?.classList.add("open");
  $(name + "Sheet")?.classList.add("open");
}

function closeSheets() {
  $("overlay")?.classList.remove("open");

  document.querySelectorAll(".bottom-sheet").forEach(sheet => {
    sheet.classList.remove("open");
  });
}

/* MAIN SETUP */

function setup() {
  applySettings();
  renderMessages();
  setupVoice();
  setupConnectorFilters();
  setupStudio();

  document.querySelectorAll("[data-page]").forEach(button => {
    button.onclick = () => setPage(button.dataset.page);
  });

  document.querySelectorAll(".settings-tab").forEach(button => {
    button.onclick = () => setSettingPanel(button.dataset.setting);
  });

  document.querySelectorAll(".persona-card").forEach(button => {
    button.onclick = () => {
      settings.persona = button.dataset.persona;
      saveSettings();

      document.querySelectorAll(".persona-card").forEach(card => {
        card.classList.toggle("selected", card === button);
      });

      toast("Xarakter o‘zgartirildi");
    };
  });

  document.querySelectorAll(".theme-card").forEach(button => {
    button.onclick = () => applyTheme(button.dataset.theme);
  });

  on("composerForm", "submit", sendMessage);

  on("messageInput", "input", () => {
    const input = $("messageInput");

    input.style.height = "auto";
    input.style.height =
      Math.min(input.scrollHeight, 145) + "px";

    updateSendButton();
  });

  on("messageInput", "keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      settings.enterSend
    ) {
      event.preventDefault();
      sendMessage(event);
    }
  });

  on("newChat", "click", () => {
    messages = [];

    saveMessages();
    renderMessages();
    setPage("chat");

    toast("Yangi chat ochildi");
  });

  on("attachButton", "click", () => openSheet("attach"));
  on("modelOpen", "click", () => openSheet("model"));

  on("cameraPick", "click", () => {
    closeSheets();
    $("cameraInput")?.click();
  });

  on("imagePick", "click", () => {
    closeSheets();
    $("imageInput")?.click();
  });

  on("filePick", "click", () => {
    closeSheets();
    $("fileInput")?.click();
  });

  ["cameraInput", "imageInput", "fileInput"].forEach(id => {
    on(id, "change", event => {
      addFiles(event.target.files);
      event.target.value = "";
    });
  });

  on("overlay", "click", closeSheets);

  document.querySelectorAll("[data-close]").forEach(button => {
    button.onclick = closeSheets;
  });

  document.querySelectorAll(".model-option").forEach(button => {
    button.onclick = () => {
      setModel(button.dataset.model);
      closeSheets();
    };
  });

  on("thinkingSelect", "change", event => {
    setThinking(event.target.value);
  });

  on("defaultModel", "change", event => {
    setModel(event.target.value);
  });

  on("defaultThinking", "change", event => {
    setThinking(event.target.value);
  });

  on("languageSelect", "change", event => {
    settings.language = event.target.value;
    saveSettings();
  });

  on("enterSend", "change", event => {
    settings.enterSend = event.target.checked;
    saveSettings();
  });

  on("saveHistory", "change", event => {
    settings.saveHistory = event.target.checked;
    saveSettings();

    if (!settings.saveHistory) {
      localStorage.removeItem(STORE);
    } else {
      saveMessages();
    }
  });

  on("autoMemory", "change", event => {
    settings.autoMemory = event.target.checked;
    saveSettings();
  });

  on("voiceReply", "change", event => {
    settings.voiceReply = event.target.checked;
    saveSettings();
  });

  on("voiceSpeed", "change", event => {
    settings.voiceSpeed = event.target.value;
    saveSettings();
  });

  on("themeToggle", "click", () => {
    applyTheme(settings.theme === "dark" ? "light" : "dark");
  });

  on("quickSettings", "click", () => {
    setPage("settings");
    setSettingPanel("general");
  });

  on("menuToggle", "click", () => {
    $("sidebar")?.classList.toggle("open");
  });

  on("sidebarClose", "click", () => {
    $("sidebar")?.classList.remove("open");
  });

  on("profileMenu", "click", () => {
    toast("Profil sozlamalari keyingi bosqichda");
  });

  on("clearChat", "click", clearChats);
  on("exportChats", "click", exportChats);
  on("clearMemory", "click", clearMemory);
  on("clearMemoryPage", "click", clearMemory);

  on("saveMemory", "click", () => {
    const text = value("memoryText").slice(0, 5000);

    localStorage.setItem(MEMORY, text);
    toast("Xotira saqlandi");
  });

  if ($("memoryText")) {
    $("memoryText").value = getMemory();
  }

  on("notificationPermission", "click", async () => {
    if (!("Notification" in window)) {
      toast("Bildirishnomalar qo‘llanmaydi");
      return;
    }

    const permission = await Notification.requestPermission();

    toast("Bildirishnoma holati: " + permission);
  });

  document.querySelectorAll(".suggestion").forEach(button => {
    button.onclick = () => {
      const input = $("messageInput");
      if (!input) return;

      input.value = button.dataset.prompt || "";
      updateSendButton();
      input.focus();
    };
  });

  updateSendButton();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setup);
} else {
  setup();
      }
