
"use strict";

const $ = id => document.getElementById(id);
const STORE = "bruz_v2_messages";
const SETTINGS = "bruz_v2_settings";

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

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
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
  return DOMPurify.sanitize(marked.parse(text));
}

function renderMessages() {
  const root = $("messages");
  $("welcome").style.display = messages.length ? "none" : "flex";
  root.innerHTML = "";

  messages.forEach(item => {
    const article = document.createElement("article");
    article.className = "message " + item.role;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = item.role === "assistant"
      ? safeMarkdown(item.text)
      : escapeHTML(item.text).replace(/\n/g, "<br>");

    if (item.files?.length) {
      const list = document.createElement("div");
      list.className = "message-meta";
      list.textContent = item.files.map(file => file.name).join(" · ");
      article.appendChild(list);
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

  $("chat").scrollTop = $("chat").scrollHeight;
  renderHistory();
}

function renderHistory() {
  const root = $("historyList");
  root.innerHTML = "";

  const userMessages = messages.filter(item => item.role === "user");
  if (!userMessages.length) {
    root.innerHTML = '<div class="history-empty">Hozircha chat yo‘q</div>';
    return;
  }

  userMessages.slice(-12).reverse().forEach(item => {
    const button = document.createElement("button");
    button.className = "history-item";
    button.textContent = item.text || "Biriktirilgan fayl";
    button.onclick = () => {
      $("chat").scrollTop = 0;
    };
    root.appendChild(button);
  });
}

function setPage(page) {
  currentPage = page;
  document.querySelectorAll(".page").forEach(el => el.classList.remove("active"));
  $("page-" + page)?.classList.add("active");

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const headings = {
    chat: "Yangi suhbat",
    studio: "Media studiyasi",
    memory: "Xotira",
    connectors: "Connectors",
    settings: "Sozlamalar"
  };

  $("pageHeading").textContent = headings[page] || "BRUZ AI";
  $("sidebar").classList.remove("open");
}

function setSettingPanel(name) {
  document.querySelectorAll(".settings-tab").forEach(button => {
    button.classList.toggle("active", button.dataset.setting === name);
  });
  document.querySelectorAll(".setting-panel").forEach(panel => {
    panel.classList.toggle("active", panel.id === "setting-" + name);
  });
}

function openSheet(name) {
  $("overlay").classList.add("open");
  $(name + "Sheet").classList.add("open");
}

function closeSheets() {
  $("overlay").classList.remove("open");
  document.querySelectorAll(".bottom-sheet").forEach(sheet => {
    sheet.classList.remove("open");
  });
}

function setModel(model) {
  settings.model = model;
  saveSettings();
  $("modelLabel").textContent = modelNames[model] || "Tez";

  document.querySelectorAll(".model-option").forEach(button => {
    button.classList.toggle("selected", button.dataset.model === model);
  });

  $("defaultModel").value = model;
}

function applyTheme(theme) {
  settings.theme = theme;
  document.body.classList.toggle("light", theme === "light");
  document.querySelectorAll(".theme-card").forEach(button => {
    button.classList.toggle("selected", button.dataset.theme === theme);
  });
  saveSettings();
}

function applySettings() {
  $("personaSelect").value = settings.persona;
  $("languageSelect").value = settings.language;
  $("defaultModel").value = settings.model;
  $("defaultThinking").value = settings.thinking;
  $("thinkingSelect").value = settings.thinking;
  $("enterSend").checked = settings.enterSend;
  $("saveHistory").checked = settings.saveHistory;
  $("autoMemory").checked = settings.autoMemory;
  $("voiceReply").checked = settings.voiceReply;
  $("voiceSpeed").value = settings.voiceSpeed;

  $("thinkingLabel").textContent = settings.thinking.toUpperCase();
  setModel(settings.model);
  applyTheme(settings.theme);

  document.querySelectorAll(".persona-card").forEach(button => {
    button.classList.toggle("selected", button.dataset.persona === settings.persona);
  });
}

function updateSendButton() {
  $("sendButton").disabled = busy ||
    (!$("messageInput").value.trim() && files.length === 0);
}

function addFiles(fileList) {
  const incoming = Array.from(fileList || []);
  const accepted = incoming.filter(file => {
    const type = file.type || "";
    const valid = type.startsWith("image/") ||
      type.startsWith("video/") ||
      type.startsWith("audio/") ||
      ["application/pdf", "text/plain", "text/markdown",
       "text/csv", "application/json"].includes(type);

    if (!valid) toast(file.name + " qo‘llab-quvvatlanmaydi");
    if (file.size > 18 * 1024 * 1024) {
      toast(file.name + " 18 MB dan katta");
      return false;
    }
    return valid;
  });

  files = [...files, ...accepted].slice(0, 5);
  renderFilePreview();
  updateSendButton();
}

function renderFilePreview() {
  const root = $("attachmentPreview");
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
    reader.onload = () => resolve({
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      data: String(reader.result).split(",")[1]
    });
    reader.onerror = () => reject(new Error(file.name + " o‘qilmadi"));
    reader.readAsDataURL(file);
  });
}

function getMemory() {
  return localStorage.getItem("bruz_v2_memory") || "";
}

function rememberCommand(text) {
  if (!settings.autoMemory) return false;

  const match = text.match(/^(eslab qol|xotiraga saqla)\s*:\s*(.+)$/i);
  if (!match) return false;

  const updated = (getMemory() + "\n" + match[2]).trim().slice(-5000);
  localStorage.setItem("bruz_v2_memory", updated);
  $("memoryText").value = updated;

  messages.push({
    role: "assistant",
    text: "Tushundim. Ma’lumotni ushbu qurilmadagi xotiraga saqladim."
  });

  saveMessages();
  renderMessages();
  return true;
}

async function sendMessage(event) {
  event?.preventDefault();
  if (busy) return;

  const text = $("messageInput").value.trim();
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
    files: currentFiles.map(file => ({ name: file.name }))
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
  typing.innerHTML = '<div class="typing"><span></span><span></span><span></span></div>';
  $("messages").appendChild(typing);

  try {
    const attachments = await Promise.all(currentFiles.map(fileToBase64));

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: messages.slice(-20).map(item => ({
          role: item.role,
          content: item.text,
          attachments: item === userMessage ? attachments : []
        })),
        persona: settings.persona,
        model: settings.model,
        thinking: settings.thinking,
        language: settings.language,
        memory: getMemory()
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Server xatosi");

    const reply = data.reply || "Javob bo‘sh qaytdi.";
    messages.push({ role: "assistant", text: reply });
    if (settings.voiceReply) speak(reply);
  } catch (error) {
    messages.push({ role: "assistant", text: "Xatolik: " + error.message });
  } finally {
    typing.remove();
    busy = false;
    saveMessages();
    renderMessages();
    updateSendButton();
  }
}

function speak(text) {
  if (!("speechSynthesis" in window)) {
    toast("Ovozli javob brauzerda mavjud emas");
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Number(settings.voiceSpeed) || 1;
  utterance.lang = settings.language === "uz" ? "uz-UZ" : "en-US";
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function setupVoice() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  $("voiceButton").onclick = () => {
    if (!Speech) {
      toast("Ovozli kiritish brauzeringizda mavjud emas");
      return;
    }

    const recognition = new Speech();
    recognition.lang = settings.language === "ru" ? "ru-RU" :
      settings.language === "ko" ? "ko-KR" : "uz-UZ";
    recognition.interimResults = false;

    recognition.onresult = event => {
      $("messageInput").value += event.results[0][0].transcript;
      updateSendButton();
    };
    recognition.onerror = () => toast("Mikrofonga ruxsat berilmadi");

    try {
      recognition.start();
      toast("Tinglayapman...");
    } catch {
      toast("Mikrofon hozir band");
    }
  };
}

function setupConnectorFilters() {
  let activeFilter = "all";

  function filter() {
    const query = $("connectorSearch").value.toLowerCase().trim();

    document.querySelectorAll(".connector-card").forEach(card => {
      const categoryMatch = activeFilter === "all" ||
        card.dataset.category === activeFilter;
      const nameMatch = card.dataset.name.includes(query);
      card.style.display = categoryMatch && nameMatch ? "" : "none";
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

  $("connectorSearch").oninput = filter;

  document.querySelectorAll(".connector-action").forEach(button => {
    button.onclick = () => {
      toast(button.dataset.connector +
        ": haqiqiy ulanish uchun OAuth/API sozlamasi kerak.");
    };
  });
}

function exportChats() {
  const blob = new Blob([JSON.stringify(messages, null, 2)], {
    type: "application/json"
  });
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
  localStorage.removeItem("bruz_v2_memory");
  $("memoryText").value = "";
  toast("Xotira tozalandi");
}

function setupStudio() {
  $("generateImage").onclick = async () => {
    const prompt = $("imagePrompt").value.trim();
    if (!prompt) return toast("Rasm tavsifini yozing");

    $("generateImage").disabled = true;
    $("generateImage").textContent = "Tayyorlanmoqda...";

    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Rasm yaratilmadi");

      $("imageResult").innerHTML = "";
      const image = document.createElement("img");
      image.src = data.image;
      image.alt = "BRUZ AI yaratgan rasm";
      $("imageResult").appendChild(image);
    } catch (error) {
      toast(error.message);
    } finally {
      $("generateImage").disabled = false;
      $("generateImage").textContent = "Rasm yaratish";
    }
  };

  $("generateVideo").onclick = async () => {
    const prompt = $("videoPrompt").value.trim();
    if (!prompt) return toast("Video tavsifini yozing");

    $("generateVideo").disabled = true;
    $("generateVideo").textContent = "Tayyorlanmoqda...";

    try {
      const response = await fetch("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Video yaratilmadi");

      $("videoResult").innerHTML = "";
      const video = document.createElement("video");
      video.controls = true;
      video.src = data.video;
      $("videoResult").appendChild(video);
    } catch (error) {
      toast(error.message);
    } finally {
      $("generateVideo").disabled = false;
      $("generateVideo").textContent = "Video yaratish";
    }
  };
}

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

  $("composerForm").onsubmit = sendMessage;
  $("messageInput").oninput = () => {
    $("messageInput").style.height = "auto";
    $("messageInput").style.height =
      Math.min($("messageInput").scrollHeight, 145) + "px";
    updateSendButton();
  };

  $("messageInput").onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey && settings.enterSend) {
      event.preventDefault();
      sendMessage(event);
    }
  };

  $("newChat").onclick = () => {
    messages = [];
    saveMessages();
    renderMessages();
    setPage("chat");
    toast("Yangi chat ochildi");
  };

  $("attachButton").onclick = () => openSheet("attach");
  $("modelOpen").onclick = () => openSheet("model");
  $("cameraPick").onclick = () => { closeSheets(); $("cameraInput").click(); };
  $("imagePick").onclick = () => { closeSheets(); $("imageInput").click(); };
  $("filePick").onclick = () => { closeSheets(); $("fileInput").click(); };

  ["cameraInput", "imageInput", "fileInput"].forEach(id => {
    $(id).onchange = event => {
      addFiles(event.target.files);
      event.target.value = "";
    };
  });

  $("overlay").onclick = closeSheets;
  document.querySelectorAll("[data-close]").forEach(button => {
    button.onclick = closeSheets;
  });

  document.querySelectorAll(".model-option").forEach(button => {
    button.onclick = () => {
      setModel(button.dataset.model);
      closeSheets();
    };
  });

  $("thinkingSelect").onchange = event => {
    settings.thinking = event.target.value;
    $("thinkingLabel").textContent = settings.thinking.toUpperCase();
    $("defaultThinking").value = settings.thinking;
    saveSettings();
  };

  $("defaultModel").onchange = event => setModel(event.target.value);
  $("defaultThinking").onchange = event => {
    settings.thinking = event.target.value;
    $("thinkingSelect").value = settings.thinking;
    $("thinkingLabel").textContent = settings.thinking.toUpperCase();
    saveSettings();
  };

  $("personaSelect").onchange = event => {
    settings.persona = event.target.value;
    saveSettings();
  };
  $("languageSelect").onchange = event => {
    settings.language = event.target.value;
    saveSettings();
  };

  $("enterSend").onchange = event => {
    settings.enterSend = event.target.checked;
    saveSettings();
  };
  $("saveHistory").onchange = event => {
    settings.saveHistory = event.target.checked;
    saveSettings();
    if (!settings.saveHistory) localStorage.removeItem(STORE);
    else saveMessages();
  };
  $("autoMemory").onchange = event => {
    settings.autoMemory = event.target.checked;
    saveSettings();
  };
  $("voiceReply").onchange = event => {
    settings.voiceReply = event.target.checked;
    saveSettings();
  };
  $("voiceSpeed").onchange = event => {
    settings.voiceSpeed = event.target.value;
    saveSettings();
  };

  $("themeToggle").onclick = () => {
    applyTheme(settings.theme === "dark" ? "light" : "dark");
  };
  $("quickSettings").onclick = () => {
    setPage("settings");
    setSettingPanel("general");
  };

  $("menuToggle").onclick = () => $("sidebar").classList.toggle("open");
  $("sidebarClose").onclick = () => $("sidebar").classList.remove("open");
  $("profileMenu").onclick = () => toast("Profil sozlamalari keyingi bosqichda");

  $("clearChat").onclick = clearChats;
  $("exportChats").onclick = exportChats;
  $("clearMemory").onclick = clearMemory;
  $("clearMemoryPage").onclick = clearMemory;

  $("saveMemory").onclick = () => {
    localStorage.setItem("bruz_v2_memory", $("memoryText").value.slice(0, 5000));
    toast("Xotira saqlandi");
  };

  $("memoryText").value = getMemory();

  $("notificationPermission").onclick = async () => {
    if (!("Notification" in window)) return toast("Bildirishnomalar qo‘llanmaydi");
    const permission = await Notification.requestPermission();
    toast("Bildirishnoma holati: " + permission);
  };

  document.querySelectorAll(".suggestion").forEach(button => {
    button.onclick = () => {
      $("messageInput").value = button.dataset.prompt;
      updateSendButton();
      $("messageInput").focus();
    };
  });

  updateSendButton();
}

setup();
