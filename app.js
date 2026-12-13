
"use strict";

const $ = id => document.getElementById(id);
const STORE = "bruz_v2_messages";
let messages = JSON.parse(localStorage.getItem(STORE) || "[]");
let files = [];
let selectedModel = localStorage.getItem("bruz_v2_model") || "fast";
let busy = false;

const modelNames = {
  fast: "Tez",
  standard: "Standart",
  pro: "Kuchli",
  max: "Eng kuchli"
};

function save() {
  localStorage.setItem(STORE, JSON.stringify(messages.slice(-100)));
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
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[char]);
}

function safeMarkdown(text) {
  if (!window.marked || !window.DOMPurify) {
    return escapeHTML(text).replace(/\n/g, "<br>");
  }
  return DOMPurify.sanitize(marked.parse(text));
}

function render() {
  const root = $("messages");
  $("welcome").style.display = messages.length ? "none" : "flex";
  root.innerHTML = "";

  messages.forEach((item, index) => {
    const article = document.createElement("article");
    article.className = "message " + item.role;
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = item.role === "assistant"
      ? safeMarkdown(item.text)
      : escapeHTML(item.text).replace(/\n/g, "<br>");

    if (item.files?.length) {
      const list = document.createElement("div");
      list.className = "message-files";
      item.files.forEach(file => {
        const chip = document.createElement("span");
        chip.className = "file-chip";
        chip.textContent = file.name;
        list.appendChild(chip);
      });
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
      copy.onclick = () => {
        navigator.clipboard?.writeText(item.text);
        toast("Javob nusxalandi");
      };
      actions.appendChild(copy);
      article.appendChild(actions);
    }
    root.appendChild(article);
  });

  $("chat").scrollTop = $("chat").scrollHeight;
}

function openSheet(name) {
  $(name + "Overlay").classList.add("open");
  $(name + "Sheet").classList.add("open");
}

function closeSheet(name) {
  $(name + "Overlay").classList.remove("open");
  $(name + "Sheet").classList.remove("open");
}

function setModel(model) {
  selectedModel = model;
  localStorage.setItem("bruz_v2_model", model);
  $("modelLabel").textContent = modelNames[model] || "Tez";
  document.querySelectorAll(".model-option").forEach(button => {
    button.classList.toggle("selected", button.dataset.model === model);
  });
}

function updateSendButton() {
  $("sendButton").disabled = busy ||
    (!$("messageInput").value.trim() && files.length === 0);
}

function addFiles(fileList) {
  const incoming = Array.from(fileList || []);
  const allowed = incoming.filter(file => {
    const type = file.type || "";
    const valid = type.startsWith("image/") ||
      type.startsWith("video/") ||
      type.startsWith("audio/") ||
      ["application/pdf", "text/plain", "text/markdown",
       "text/csv", "application/json"].includes(type);
    if (!valid) toast(file.name + " qo‘llab-quvvatlanmaydi");
    if (file.size > 18 * 1024 * 1024) {
      toast(file.name + " juda katta. 18 MB dan kichik fayl tanlang.");
      return false;
    }
    return valid;
  });
  files = [...files, ...allowed].slice(0, 5);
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

function getPersona() {
  return $("personaSelect").value;
}

function getMemory() {
  return localStorage.getItem("bruz_v2_memory") || "";
}

function rememberFromMessage(text) {
  const match = text.match(/^(eslab qol|xotiraga saqla)\s*:\s*(.+)$/i);
  if (!match) return false;
  const current = getMemory();
  const next = (current + "\n" + match[2]).trim().slice(-5000);
  localStorage.setItem("bruz_v2_memory", next);
  messages.push({
    role: "assistant",
    text: "Tushundim. Bu ma’lumotni ushbu qurilmadagi BRUZ xotirasiga saqladim."
  });
  save();
  render();
  return true;
}

async function sendMessage(event) {
  event?.preventDefault();
  if (busy) return;

  const text = $("messageInput").value.trim();
  if (!text && !files.length) return;

  if (text && rememberFromMessage(text)) {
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
  files = [];
  renderFilePreview();
  updateSendButton();
  save();
  render();

  const typing = document.createElement("article");
  typing.className = "message assistant";
  typing.innerHTML = '<div class="typing"><span></span><span></span><span></span></div>';
  $("messages").appendChild(typing);
  $("chat").scrollTop = $("chat").scrollHeight;

  try {
    const attachments = await Promise.all(currentFiles.map(fileToBase64));
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: messages.slice(-20).map(item => ({
          role: item.role,
          content: item.text,
          attachments: item.role === "user" && item === userMessage ? attachments : []
        })),
        persona: getPersona(),
        model: selectedModel,
        thinking: $("thinkingSelect").value,
        language: $("languageSelect").value,
        memory: getMemory()
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Server xatosi");

    messages.push({ role: "assistant", text: data.reply || "Javob bo‘sh qaytdi." });
  } catch (error) {
    messages.push({
      role: "assistant",
      text: "Xatolik: " + error.message
    });
  } finally {
    typing.remove();
    busy = false;
    save();
    render();
    updateSendButton();
  }
}

function setupVoice() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    $("voiceButton").onclick = () => toast("Ovozli kiritish brauzeringizda mavjud emas");
    return;
  }
  const recognition = new Speech();
  recognition.lang = "uz-UZ";
  recognition.interimResults = false;
  recognition.onresult = event => {
    $("messageInput").value += event.results[0][0].transcript;
    updateSendButton();
  };
  recognition.onerror = () => toast("Mikrofonga ruxsat berilmagan");
  $("voiceButton").onclick = () => {
    try { recognition.start(); toast("Tinglayapman..."); }
    catch { toast("Mikrofon hozir band"); }
  };
}

function setup() {
  render();
  setModel(selectedModel);

  $("composerForm").addEventListener("submit", sendMessage);
  $("messageInput").addEventListener("input", () => {
    const input = $("messageInput");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 145) + "px";
    updateSendButton();
  });
  $("messageInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage(event);
    }
  });

  $("attachButton").onclick = () => openSheet("attach");
  $("modelOpen").onclick = () => openSheet("model");
  $("settingsOpen").onclick = () => openSheet("settings");

  $("cameraPick").onclick = () => { closeSheet("attach"); $("cameraInput").click(); };
  $("imagePick").onclick = () => { closeSheet("attach"); $("imageInput").click(); };
  $("filePick").onclick = () => { closeSheet("attach"); $("fileInput").click(); };

  ["cameraInput", "imageInput", "fileInput"].forEach(id => {
    $(id).addEventListener("change", event => {
      addFiles(event.target.files);
      event.target.value = "";
    });
  });

  document.querySelectorAll("[data-close]").forEach(button => {
    button.onclick = () => closeSheet(button.dataset.close);
  });
  ["attach", "model", "settings"].forEach(name => {
    $(name + "Overlay").onclick = () => closeSheet(name);
  });

  document.querySelectorAll(".model-option").forEach(button => {
    button.onclick = () => {
      setModel(button.dataset.model);
      closeSheet("model");
    };
  });

  $("thinkingSelect").value = localStorage.getItem("bruz_v2_thinking") || "low";
  $("thinkingLabel").textContent = $("thinkingSelect").value.toUpperCase();
  $("thinkingSelect").onchange = event => {
    localStorage.setItem("bruz_v2_thinking", event.target.value);
    $("thinkingLabel").textContent = event.target.value.toUpperCase();
  };

  $("personaSelect").value = localStorage.getItem("bruz_v2_persona") || "calm";
  $("languageSelect").value = localStorage.getItem("bruz_v2_language") || "auto";
  $("themeSelect").value = localStorage.getItem("bruz_v2_theme") || "dark";

  ["personaSelect", "languageSelect", "themeSelect"].forEach(id => {
    $(id).onchange = () => {
      localStorage.setItem("bruz_v2_" + ({
        personaSelect: "persona",
        languageSelect: "language",
        themeSelect: "theme"
      })[id], $(id).value);
      if (id === "themeSelect") document.body.classList.toggle("light", $(id).value === "light");
    };
  });

  document.body.classList.toggle("light", $("themeSelect").value === "light");

  $("newChat").onclick = () => {
    messages = [];
    save();
    render();
    toast("Yangi chat ochildi");
  };

  $("clearChat").onclick = () => {
    if (!confirm("Chat tarixini tozalaysizmi?")) return;
    messages = [];
    save();
    render();
    closeSheet("settings");
    toast("Chat tarixi tozalandi");
  };

  document.querySelectorAll(".suggestion").forEach(button => {
    button.onclick = () => {
      $("messageInput").value = button.dataset.prompt;
      updateSendButton();
      $("messageInput").focus();
    };
  });

  setupVoice();
  updateSendButton();
}

setup();
