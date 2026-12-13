(() => {
"use strict";

const $ = id => document.getElementById(id);

const DB = {
 chats:"bruz3_chats",
 active:"bruz3_active",
 theme:"bruz3_theme",
 persona:"bruz3_persona",
 style:"bruz3_style",
 memory:"bruz3_memory",
 artifacts:"bruz3_artifacts",
 files:"bruz3_files"
};

const state = {
 chats:read(DB.chats,[]),
 activeId:read(DB.active,null),
 files:read(DB.files,[]),
 artifacts:read(DB.artifacts,[]),
 attachments:[],
 busy:false,
 view:"chat"
};

function read(key,fallback) {
 try {
  return JSON.parse(localStorage.getItem(key)) ?? fallback;
 } catch {
  return fallback;
 }
}

function write(key,value) {
 localStorage.setItem(key,JSON.stringify(value));
}

function uid() {
 return crypto.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
}

function toast(message) {
 const el=$("toast");
 if(!el)return;
 el.textContent=message;
 el.classList.add("show");
 clearTimeout(toast.timer);
 toast.timer=setTimeout(()=>el.classList.remove("show"),2500);
}

function activeChat() {
 return state.chats.find(c=>c.id===state.activeId)||null;
}

function persist() {
 write(DB.chats,state.chats);
 write(DB.active,state.activeId);
}

function createChat() {
 const chat={
  id:uid(),
  title:"Yangi suhbat",
  messages:[],
  updated:Date.now()
 };
 state.chats.push(chat);
 state.activeId=chat.id;
 persist();
 renderAll();
 showView("chat");
 $("messageInput")?.focus();
}

function renderHistory(filter="") {
 const host=$("historyList");
 if(!host)return;
 host.replaceChildren();

 state.chats
 .slice()
 .sort((a,b)=>b.updated-a.updated)
 .filter(c=>c.title.toLowerCase().includes(filter.toLowerCase()))
 .forEach(chat=>{
  const button=document.createElement("button");
  button.className="history-item"+(chat.id===state.activeId?" active":"");
  button.textContent=chat.title;

  button.onclick=()=>{
   state.activeId=chat.id;
   persist();
   renderAll();
   showView("chat");
  };

  host.append(button);
 });
}

function renderMarkdown(text) {
 if($("markdownSetting")?.checked===false) {
  const plain=document.createElement("div");
  plain.textContent=text;
  return plain;
 }

 const box=document.createElement("div");
 box.className="markdown-content";

 if(window.marked?.parse) {
  box.innerHTML=window.marked.parse(text,{
   breaks:true,
   gfm:true
  });
 } else {
  box.textContent=text;
 }

 return box;
}

function renderMessages() {
 const chat=activeChat();
 const host=$("messages");
 if(!host)return;

 host.replaceChildren();

 const has=!!chat?.messages.length;

 if($("welcome")) {
  $("welcome").style.display=has?"none":"flex";
 }

 host.classList.toggle("active",has);

 if(!chat)return;

 chat.messages.forEach(message=>{
  const row=document.createElement("div");
  row.className="message-row "+message.role;

  const bubble=document.createElement("div");
  bubble.className="bubble";

  if(message.role==="assistant") {
   bubble.append(renderMarkdown(message.content));
  } else {
   bubble.textContent=message.content;
  }

  row.append(bubble);
  host.append(row);

  if(message.role==="assistant") {
   const tools=document.createElement("div");
   tools.className="message-tools";

   const copy=document.createElement("button");
   copy.textContent="Nusxalash";
   copy.onclick=async()=>{
    try {
     await navigator.clipboard.writeText(message.content);
     toast("Nusxalandi");
    } catch {
     toast("Nusxalash ishlamadi");
    }
   };

   const speak=document.createElement("button");
   speak.textContent="Ovoz chiqarish";
   speak.onclick=()=>speakText(message.content);

   tools.append(copy,speak);
   host.append(tools);
  }
 });

 $("conversation").scrollTop=$("conversation").scrollHeight;
}

function renderAll() {
 renderHistory($("chatSearch")?.value||"");
 renderMessages();

 const chat=activeChat();
 if($("viewTitle")) {
  $("viewTitle").textContent=chat?.title||"Yangi suhbat";
 }
}

function showView(name) {
 state.view=name;

 document.querySelectorAll(".view").forEach(view=>{
  view.classList.toggle("active",view.id==="view-"+name);
 });

 document.querySelectorAll(".nav-item[data-view]").forEach(button=>{
  button.classList.toggle("active",button.dataset.view===name);
 });

 const titles={
  chat:activeChat()?.title||"Yangi suhbat",
  studio:"AI Studio",
  artifacts:"Artifacts",
  files:"Fayllar",
  memory:"Xotira",
  connectors:"Connectors",
  plans:"Tariflar",
  settings:"Sozlamalar"
 };

 $("viewTitle").textContent=titles[name]||"BRUZ AI";
 $("viewSubtitle").textContent=name==="chat"
  ?"BRUZ AI yordamchisi"
  :"BRUZ AI Workspace";

 closeSidebar();
}

function closeSidebar() {
 $("sidebar")?.classList.remove("open");
 $("scrim")?.classList.remove("show");
}

function resizeInput() {
 const input=$("messageInput");
 if(!input)return;

 input.style.height="auto";
 input.style.height=Math.min(input.scrollHeight,140)+"px";

 $("sendButton").disabled=
  state.busy||
  (!input.value.trim()&&!state.attachments.length);
}

function setBusy(value) {
 state.busy=value;

 $("sendButton").disabled=
  value||
  (!$("messageInput").value.trim()&&!state.attachments.length);

 $("sendButton").textContent=value?"…":"↑";
}

function currentPersona() {
 const names={
  professional:"Professional va aniq",
  friendly:"Quvnoq va samimiy",
  funny:"Kulgili va hazilkash",
  angry:"Jahildor, lekin haqoratsiz",
  calm:"Sokin va muloyim",
  teacher:"Ustoz kabi tushuntir",
  creative:"Ijodkor",
  direct:"To‘g‘ridan-to‘g‘ri",
  scientist:"Ilmiy va mantiqiy",
  coder:"Professional dasturchi"
 };

 return names[$("personaSelect").value]||names.professional;
}

function buildMemoryContext() {
 return localStorage.getItem(DB.memory)||"";
}

function toAttachment(file) {
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();

  reader.onload=()=>{
   resolve({
    name:file.name,
    mimeType:file.type||"application/octet-stream",
    data:String(reader.result).split(",")[1]
   });
  };

  reader.onerror=()=>reject(new Error(file.name+" o‘qilmadi"));
  reader.readAsDataURL(file);
 });
}

async function sendMessage(text) {
 const prompt=(text??$("messageInput").value).trim();

 if((!prompt&&!state.attachments.length)||state.busy)return;

 if(!activeChat())createChat();

 const chat=activeChat();
 const files=state.attachments.slice();

 const userText=prompt||"Biriktirilgan fayllarni tahlil qil.";

 chat.messages.push({
  role:"user",
  content:userText,
  files:files.map(f=>({name:f.name,type:f.type}))
 });

 if(chat.messages.length===1) {
  chat.title=userText.slice(0,42);
 }

 chat.updated=Date.now();
 persist();

 $("messageInput").value="";
 state.attachments=[];
 renderAttachments();
 resizeInput();
 renderAll();

 setBusy(true);

 const typing=createTyping();

 try {
  const prepared=await Promise.all(files.map(toAttachment));

  const history=chat.messages.slice(-16).map((m,i)=>({
   role:m.role,
   content:m.content,
   ...(i===chat.messages.length-1&&prepared.length
    ?{attachments:prepared}:{})
  }));

  const response=await fetch("/api/chat",{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({
    messages:history,
    persona:currentPersona(),
    responseStyle:$("responseStyle").value,
    model:$("modelSelect").value,
    memory:buildMemoryContext(),
    replyLanguage:$("replyLanguage")?.value||"auto",
    temperature:Number($("temperatureSetting")?.value||0.8)
   })
  });

  const data=await response.json();

  if(!response.ok) {
   throw new Error(data.error||"Server xatosi: "+response.status);
  }

  const answer=data.reply||data.answer||"";

  if(!answer.trim()) {
   throw new Error("AI bo‘sh javob qaytardi.");
  }

  chat.messages.push({
   role:"assistant",
   content:answer
  });

  chat.updated=Date.now();
  persist();

  if($("autoMemory")?.checked) {
   updateMemoryFromChat(userText,answer);
  }

 } catch(error) {
  chat.messages.push({
   role:"assistant",
   content:"Xatolik: "+error.message
  });
  persist();

 } finally {
  typing.remove();
  setBusy(false);
  renderAll();
 }
}

function createTyping() {
 const row=document.createElement("div");
 row.className="message-row assistant";

 const bubble=document.createElement("div");
 bubble.className="bubble typing-dots";
 bubble.innerHTML="<i></i><i></i><i></i>";

 row.append(bubble);
 $("messages").append(row);

 return row;
}

function renderAttachments() {
 const host=$("attachmentStrip");
 if(!host)return;

 host.replaceChildren();

 state.attachments.forEach((file,index)=>{
  const chip=document.createElement("div");
  chip.className="attachment-chip";

  const label=document.createElement("span");
  label.textContent=file.name;

  const remove=document.createElement("button");
  remove.textContent="×";

  remove.onclick=()=>{
   state.attachments.splice(index,1);
   renderAttachments();
   resizeInput();
  };

  chip.append(label,remove);
  host.append(chip);
 });
}

function addFiles(files) {
 for(const file of files) {
  if(file.size>12*1024*1024) {
   toast(file.name+" 12 MB dan katta");
   continue;
  }

  if(!state.attachments.some(f=>f.name===file.name&&f.size===file.size)) {
   state.attachments.push(file);
  }
 }

 renderAttachments();
 resizeInput();
}

function applyTheme(theme) {
 document.body.classList.toggle("light",theme==="light");
 localStorage.setItem(DB.theme,theme);

 if($("themeSetting")) {
  $("themeSetting").value=theme;
 }
}

function speakText(text) {
 if(!("speechSynthesis" in window)) {
  toast("Ovoz chiqarish qo‘llanmaydi");
  return;
 }

 speechSynthesis.cancel();

 const utterance=new SpeechSynthesisUtterance(text);
 utterance.rate=Number($("voiceSpeed")?.value||1);

 speechSynthesis.speak(utterance);
}

function setupVoice() {
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;

 if(!SR) {
  $("voiceButton").disabled=true;
  return;
 }

 const recognition=new SR();
 recognition.lang="uz-UZ";
 recognition.continuous=false;
 recognition.interimResults=true;

 recognition.onresult=event=>{
  let text="";

  for(let i=event.resultIndex;i<event.results.length;i++) {
   text+=event.results[i][0].transcript;
  }

  $("messageInput").value=text;
  resizeInput();
 };

 recognition.onerror=()=>toast("Ovoz aniqlanmadi");

 $("voiceButton").onclick=()=>{
  try {
   recognition.start();
  } catch {
   recognition.stop();
  }
 };
}

function updateMemoryFromChat(user,answer) {
 const text=(user+" "+answer).toLowerCase();

 const patterns=[
  /eslab qol[: ]+(.+)/i,
  /mening ismim[: ]+(.+)/i,
  /men yoqtiradigan[^.]+/i,
  /mening maqsadim[^.]+/i
 ];

 for(const pattern of patterns) {
  const match=text.match(pattern);

  if(match) {
   const memory=buildMemoryContext();
   const item=match[1]||match[0];

   if(!memory.includes(item)) {
    localStorage.setItem(DB.memory,
     (memory+"\n"+item).trim()
    );

    if($("memoryText")) {
     $("memoryText").value=buildMemoryContext();
    }
   }
  }
 }
}

function renderArtifacts() {
 const host=$("savedArtifacts");
 if(!host)return;

 host.replaceChildren();

 state.artifacts.forEach((artifact,index)=>{
  const row=document.createElement("div");
  row.className="saved-item";

  const name=document.createElement("span");
  name.textContent=artifact.name+" · "+artifact.type;

  const load=document.createElement("button");
  load.textContent="Ochish";
  load.onclick=()=>{
   $("artifactName").value=artifact.name;
   $("artifactType").value=artifact.type;
   $("artifactCode").value=artifact.code;
   showView("artifacts");
  };

  const remove=document.createElement("button");
  remove.textContent="O‘chirish";
  remove.onclick=()=>{
   state.artifacts.splice(index,1);
   write(DB.artifacts,state.artifacts);
   renderArtifacts();
  };

  row.append(name,load,remove);
  host.append(row);
 });
}

function saveArtifact() {
 const code=$("artifactCode").value;

 if(!code.trim()) {
  toast("Kod kiriting");
  return;
 }

 state.artifacts.unshift({
  id:uid(),
  name:$("artifactName").value.trim()||"Yangi artifact",
  type:$("artifactType").value,
  code,
  created:Date.now()
 });

 write(DB.artifacts,state.artifacts);
 renderArtifacts();
 toast("Saqlandi");
}

function previewArtifact() {
 const code=$("artifactCode").value;
 const type=$("artifactType").value;
 const frame=$("artifactPreview");

 if(type==="html") {
  frame.srcdoc=code;
 } else if(type==="css") {
  frame.srcdoc="<style>"+code+"</style><main>CSS preview</main>";
 } else {
  frame.srcdoc="<pre>"+code.replace(/[&<>]/g,c=>({
   "&":"&amp;","<":"&lt;",">":"&gt;"
  }[c]))+"</pre>";
 }
}

function downloadText(name,text,mime="text/plain") {
 const url=URL.createObjectURL(new Blob([text],{type:mime}));
 const link=document.createElement("a");

 link.href=url;
 link.download=name;
 link.click();

 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function renderFiles() {
 const host=$("fileList");
 if(!host)return;

 host.replaceChildren();

 state.files.forEach((file,index)=>{
  const row=document.createElement("div");
  row.className="file-item";

  const name=document.createElement("span");
  name.textContent=file.name+" · "+Math.round(file.size/1024)+" KB";

  const remove=document.createElement("button");
  remove.textContent="O‘chirish";

  remove.onclick=()=>{
   state.files.splice(index,1);
   write(DB.files,state.files);
   renderFiles();
  };

  row.append(name,remove);
  host.append(row);
 });
}

function saveLibraryFiles(files) {
 files.forEach(file=>{
  state.files.unshift({
   name:file.name,
   size:file.size,
   type:file.type,
   added:Date.now()
  });
 });

 write(DB.files,state.files);
 renderFiles();
 toast("Fayllar ro‘yxatga qo‘shildi");
}

async function generateMedia(kind) {
 const prompt=$(kind+"Prompt").value.trim();

 if(!prompt) {
  toast("Tavsif yozing");
  return;
 }

 const target=$(kind==="image"?"imageResult":"videoResult");
 target.textContent="Yaratilmoqda...";

 try {
  const response=await fetch("/api/"+kind,{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({prompt})
  });

  const data=await response.json();

  if(!response.ok) {
   throw new Error(data.error||"Xizmat xatosi");
  }

  if(data.url) {
   const media=document.createElement(kind==="image"?"img":"video");
   media.src=data.url;

   if(kind==="video") {
    media.controls=true;
    media.playsInline=true;
   }

   target.replaceChildren(media);
  } else {
   target.textContent=data.message||"Natija tayyor.";
  }

 } catch(error) {
  target.textContent=error.message;
 }
}

function exportChats() {
 downloadText(
  "bruz-ai-chats.json",
  JSON.stringify(state.chats,null,2),
  "application/json"
 );
}

function clearChats() {
 if(!confirm("Barcha suhbatlar o‘chirilsinmi?"))return;

 state.chats=[];
 state.activeId=null;
 persist();
 createChat();
}

function setup() {

 $("newChat").onclick=createChat;

 $("composerForm").onsubmit=event=>{
  event.preventDefault();
  sendMessage();
 };

 $("messageInput").oninput=resizeInput;

 $("messageInput").onkeydown=event=>{
  if(event.key==="Enter"&&!event.shiftKey&&$("enterSend")?.checked!==false) {
   event.preventDefault();
   $("composerForm").requestSubmit();
  }
 };

 $("attachButton").onclick=()=>$("fileInput").click();

 $("imageAttachButton").onclick=()=>$("imageInput").click();
 $("videoAttachButton").onclick=()=>$("videoInput").click();
 $("documentAttachButton").onclick=()=>$("documentInput").click();

 ["fileInput","imageInput","videoInput","documentInput"].forEach(id=>{
  $(id).onchange=event=>{
   addFiles([...event.target.files]);
   event.target.value="";
  };
 });

 $("openSidebar").onclick=()=>{
  $("sidebar").classList.add("open");
  $("scrim").classList.add("show");
 };

 $("closeSidebar").onclick=closeSidebar;
 $("scrim").onclick=closeSidebar;

 document.querySelectorAll("[data-view]").forEach(button=>{
  button.onclick=()=>showView(button.dataset.view);
 });

 document.querySelectorAll("[data-prompt]").forEach(button=>{
  button.onclick=()=>sendMessage(button.dataset.prompt);
 });

 $("chatSearch").oninput=event=>renderHistory(event.target.value);

 $("themeToggle").onclick=()=>applyTheme(
  document.body.classList.contains("light")?"dark":"light"
 );

 $("themeSetting").onchange=event=>applyTheme(event.target.value);

 $("personaSelect").value=localStorage.getItem(DB.persona)||"professional";
 $("personaSelect").onchange=event=>localStorage.setItem(DB.persona,event.target.value);

 $("responseStyle").value=localStorage.getItem(DB.style)||"balanced";
 $("responseStyle").onchange=event=>localStorage.setItem(DB.style,event.target.value);

 $("saveMemory").onclick=()=>{
  localStorage.setItem(DB.memory,$("memoryText").value);
  toast("Xotira saqlandi");
 };

 $("clearMemory").onclick=()=>{
  if(confirm("Xotira tozalansinmi?")) {
   localStorage.removeItem(DB.memory);
   $("memoryText").value="";
  }
 };

 $("saveArtifact").onclick=saveArtifact;
 $("previewArtifact").onclick=previewArtifact;

 $("downloadArtifact").onclick=()=>downloadText(
  ($("artifactName").value||"artifact")+"."+$("artifactType").value,
  $("artifactCode").value
 );

 $("libraryInput").onchange=event=>saveLibraryFiles([...event.target.files]);

 $("generateImage").onclick=()=>generateMedia("image");
 $("generateVideo").onclick=()=>generateMedia("video");

 $("exportChats").onclick=exportChats;
 $("clearChats").onclick=clearChats;

 $("googleSignIn").onclick=()=>toast("Google OAuth hali sozlanmagan.");

 $("accountButton").onclick=()=>showView("settings");

 $("memoryText").value=buildMemoryContext();

 $("languageSelect").onchange=event=>{
  localStorage.setItem("bruz_language",event.target.value);
  toast("Til tanlandi. To‘liq tarjima alohida ulanadi.");
 };

 $("clearLocalData").onclick=()=>{
  if(confirm("Mahalliy sozlamalar va xotira tozalansinmi?")) {
   localStorage.removeItem(DB.memory);
   localStorage.removeItem(DB.style);
   $("memoryText").value="";
   toast("Mahalliy xotira tozalandi");
  }
 };

 applyTheme(localStorage.getItem(DB.theme)||"dark");
 setupVoice();
 renderArtifacts();
 renderFiles();

 if(!activeChat())createChat();
 else renderAll();
}

setup();

})();
