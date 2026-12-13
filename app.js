
(() => {
"use strict";
const $ = id => document.getElementById(id);
const DB = {
  chats:"bruz3_chats", active:"bruz3_active", theme:"bruz3_theme",
  persona:"bruz3_persona", style:"bruz3_style", memory:"bruz3_memory",
  artifacts:"bruz3_artifacts", files:"bruz3_files"
};
const state = {
  chats:read(DB.chats,[]), activeId:read(DB.active,null), files:read(DB.files,[]),
  artifacts:read(DB.artifacts,[]), attachments:[], busy:false, view:"chat", recognition:null
};
const personas = {
  professional:"Professional va aniq uslubda javob ber.",
  friendly:"Quvnoq, iliq va samimiy uslubda javob ber.",
  funny:"Yengil hazil ishlat, lekin javobning foydasini yo‘qotma.",
  angry:"Jahildor, keskin va kinoyali ohangda yoz, lekin haqorat qilma.",
  calm:"Sokin, muloyim va shoshilmasdan tushuntir.",
  teacher:"Ustoz kabi bosqichma-bosqich tushuntir.",
  creative:"Ijodkor va noodatiy yechimlar taklif qil.",
  direct:"To‘g‘ridan-to‘g‘ri, ortiqcha gaplarsiz javob ber.",
  scientist:"Dalil, mantiq va aniqlikka urg‘u ber.",
  coder:"Dasturchi kabi texnik, toza va amaliy yechim ber."
};
function read(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback}catch{return fallback}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function id(){return crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2500)}
function activeChat(){return state.chats.find(c=>c.id===state.activeId)||null}
function createChat(){const c={id:id(),title:"Yangi suhbat",messages:[],updated:Date.now()};state.chats.push(c);state.activeId=c.id;persist();renderAll();showView("chat");$("messageInput").focus()}
function persist(){write(DB.chats,state.chats);write(DB.active,state.activeId)}
function renderHistory(filter=""){
 const host=$("historyList");host.replaceChildren();
 state.chats.slice().sort((a,b)=>b.updated-a.updated).filter(c=>c.title.toLowerCase().includes(filter.toLowerCase())).forEach(c=>{
  const b=document.createElement("button");b.className="history-item"+(c.id===state.activeId?" active":"");b.textContent=c.title;b.addEventListener("click",()=>{state.activeId=c.id;persist();renderAll();showView("chat");closeSidebar()});host.append(b);
 });
}
function renderMessages(){
 const chat=activeChat(),host=$("messages");host.replaceChildren();
 const has=!!chat?.messages.length;$("welcome").style.display=has?"none":"flex";host.classList.toggle("active",has);
 if(!chat)return;
 chat.messages.forEach((m,index)=>{
  const row=document.createElement("div");row.className="message-row "+m.role;
  const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=m.content;row.append(bubble);host.append(row);
  if(m.role==="assistant"){
   const tools=document.createElement("div");tools.className="message-tools";
   const copy=document.createElement("button");copy.textContent="Nusxalash";copy.onclick=()=>navigator.clipboard?.writeText(m.content).then(()=>toast("Nusxalandi")).catch(()=>toast("Nusxalash ishlamadi"));
   const speak=document.createElement("button");speak.textContent="Ovoz chiqarish";speak.onclick=()=>speakText(m.content);
   tools.append(copy,speak);host.append(tools);
  }
 });
 $("conversation").scrollTop=$("conversation").scrollHeight;
}
function renderAll(){renderHistory($("chatSearch").value);renderMessages();const c=activeChat();$("viewTitle").textContent=c?.title||"Yangi suhbat"}
function showView(name){
 state.view=name;document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));
 document.querySelectorAll(".nav-item[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
 const titles={chat:activeChat()?.title||"Yangi suhbat",studio:"AI Studio",artifacts:"Artifacts",files:"Fayllar",memory:"Memory",connectors:"Connectors",plans:"Tariflar",settings:"Sozlamalar"};
 $("viewTitle").textContent=titles[name]||"BRUZ AI";$("viewSubtitle").textContent=name==="chat"?"BRUZ AI yordamchisi":"BRUZ AI Workspace";
 closeSidebar();
}
function closeSidebar(){$("sidebar").classList.remove("open");$("scrim").classList.remove("show")}
function resizeInput(){const el=$("messageInput");el.style.height="auto";el.style.height=Math.min(el.scrollHeight,140)+"px";$("sendButton").disabled=state.busy||(!el.value.trim()&&!state.attachments.length)}
function createTyping(){const row=document.createElement("div");row.className="message-row assistant";const bubble=document.createElement("div");bubble.className="bubble typing-dots";bubble.innerHTML="<i></i><i></i><i></i>";row.append(bubble);$("messages").append(row);return row}
function setBusy(v){state.busy=v;$("sendButton").disabled=v||(!$("messageInput").value.trim()&&!state.attachments.length);$("sendButton").textContent=v?"…":"↑"}
function currentPersona(){return personas[$("personaSelect").value]||personas.professional}
function buildMemoryContext(){return localStorage.getItem(DB.memory)||""}
function toGeminiAttachment(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,mimeType:file.type||"application/octet-stream",data:String(reader.result).split(",")[1]});reader.onerror=reject;reader.readAsDataURL(file)})}
async function sendMessage(text){
 const prompt=(text??$("messageInput").value).trim();if((!prompt&&!state.attachments.length)||state.busy)return;
 if(!activeChat())createChat();const chat=activeChat();
 const files=state.attachments.slice();const userText=prompt||(files.length?"Ushbu fayllarni tahlil qil: "+files.map(f=>f.name).join(", "):"");
 chat.messages.push({role:"user",content:userText,files:files.map(f=>({name:f.name,type:f.type}))});
 if(chat.messages.length===1){chat.title=userText.slice(0,42)+(userText.length>42?"…":"");$("viewTitle").textContent=chat.title}
 chat.updated=Date.now();persist();$("messageInput").value="";state.attachments=[];renderAttachments();resizeInput();renderAll();
 setBusy(true);const typing=createTyping();
 try{
  const prepared=await Promise.all(files.map(toGeminiAttachment));
  const history=chat.messages.slice(-16).map((m,i)=>({role:m.role,content:m.content, ...(i===chat.messages.length-1&&prepared.length?{attachments:prepared}:{})}));
  const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:history,persona:currentPersona(),responseStyle:$("responseStyle").value,model:$("modelSelect").value,memory:buildMemoryContext()})});
  const type=response.headers.get("content-type")||"";
  if(!response.ok){const err=type.includes("json")?await response.json():{error:await response.text()};throw new Error(err.error||"Server xatosi: "+response.status)}
  let answer="";
  if(type.includes("text/plain")&&response.body){
   typing.remove();const bubble=document.createElement("div");bubble.className="bubble";const row=document.createElement("div");row.className="message-row assistant";row.append(bubble);$("messages").append(row);
   const reader=response.body.getReader(),decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;answer+=decoder.decode(value,{stream:true});bubble.textContent=answer;$("conversation").scrollTop=$("conversation").scrollHeight}answer+=decoder.decode();
  }else{const data=await response.json();answer=data.reply||data.answer||"";typing.remove();if(answer){const row=document.createElement("div");row.className="message-row assistant";const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=answer;row.append(bubble);$("messages").append(row)}}
  if(!answer.trim())throw new Error("AI bo‘sh javob qaytardi.");chat.messages.push({role:"assistant",content:answer});chat.updated=Date.now();persist();
 }catch(err){typing.remove();chat.messages.push({role:"assistant",content:"Xatolik: "+(err.message||"AI xizmatiga ulanib bo‘lmadi.")});persist()}
 finally{setBusy(false);renderAll()}
}
function renderAttachments(){const host=$("attachmentStrip");host.replaceChildren();state.attachments.forEach((f,i)=>{const chip=document.createElement("div");chip.className="attachment-chip";const label=document.createElement("span");label.textContent=f.name;const x=document.createElement("button");x.textContent="×";x.onclick=()=>{state.attachments.splice(i,1);renderAttachments();resizeInput()};chip.append(label,x);host.append(chip)})}
function addFiles(files){for(const f of files){if(f.size>12*1024*1024){toast(f.name+" 12 MB dan katta");continue}if(!state.attachments.some(x=>x.name===f.name&&x.size===f.size))state.attachments.push(f)}renderAttachments();resizeInput()}
function applyTheme(theme){document.body.classList.toggle("light",theme==="light");localStorage.setItem(DB.theme,theme);$("themeSetting").value=theme}
function speakText(text){if(!("speechSynthesis"in window)){toast("Brauzer ovoz chiqarishni qo‘llamaydi");return}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=Number($("voiceSpeed").value||1);const voices=speechSynthesis.getVoices();const lang=/[가-힣]/.test(text)?"ko":/[а-яё]/i.test(text)?"ru":/[一-龯]/.test(text)?"zh":/[ぁ-んァ-ン]/.test(text)?"ja":/[әғқўҳ]/i.test(text)?"uz":"en";u.lang=lang;const v=voices.find(x=>x.lang.toLowerCase().startsWith(lang));if(v)u.voice=v;speechSynthesis.speak(u)}
function setupVoice(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){$("voiceButton").disabled=true;$("voiceButton").title="Bu brauzer ovozli kiritishni qo‘llamaydi";return}const r=new SR();r.continuous=false;r.interimResults=true;r.lang="uz-UZ";r.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;$("messageInput").value=t;resizeInput()};r.onerror=()=>toast("Ovoz aniqlanmadi");r.onend=()=>$("voiceButton").classList.remove("recording");state.recognition=r;$("voiceButton").onclick=()=>{try{r.start();$("voiceButton").classList.add("recording")}catch{r.stop()}}}
function renderArtifacts(){const host=$("savedArtifacts");host.replaceChildren();state.artifacts.forEach((a,i)=>{const row=document.createElement("div");row.className="saved-item";const name=document.createElement("span");name.textContent=a.name+" · "+a.type;const load=document.createElement("button");load.textContent="Ochish";load.onclick=()=>{$("artifactName").value=a.name;$("artifactType").value=a.type;$("artifactCode").value=a.code;showView("artifacts")};const del=document.createElement("button");del.textContent="O‘chirish";del.onclick=()=>{state.artifacts.splice(i,1);write(DB.artifacts,state.artifacts);renderArtifacts()};row.append(name,load,del);host.append(row)})}
function saveArtifact(){const code=$("artifactCode").value;if(!code.trim()){toast("Avval kod yoki matn kiriting");return}state.artifacts.unshift({id:id(),name:$("artifactName").value.trim()||"Yangi artifact",type:$("artifactType").value,code,created:Date.now()});write(DB.artifacts,state.artifacts);renderArtifacts();toast("Artifact saqlandi")}
function previewArtifact(){const code=$("artifactCode").value,type=$("artifactType").value;const frame=$("artifactPreview");if(type==="html")frame.srcdoc=code;else if(type==="css")frame.srcdoc="<style>"+code+"</style><main style='font:16px sans-serif;padding:20px'>CSS preview</main>";else if(type==="javascript")frame.srcdoc="<pre>JavaScript preview: kod xavfsizlik uchun avtomatik ishga tushirilmaydi.</pre>";else frame.srcdoc="<pre style='white-space:pre-wrap;font:14px sans-serif;padding:20px'>"+code.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]))+"</pre>"}
function downloadText(filename,text,mime="text/plain"){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url)}
function renderFiles(){const host=$("fileList");host.replaceChildren();state.files.forEach((f,i)=>{const row=document.createElement("div");row.className="file-item";const name=document.createElement("span");name.textContent=f.name+" · "+Math.round(f.size/1024)+" KB";const remove=document.createElement("button");remove.textContent="O‘chirish";remove.onclick=()=>{state.files.splice(i,1);write(DB.files,state.files);renderFiles()};row.append(name,remove);host.append(row)})}
function saveLibraryFiles(files){for(const f of files){state.files.unshift({name:f.name,size:f.size,type:f.type,added:Date.now()})}write(DB.files,state.files);renderFiles();toast("Fayl ro‘yxatga qo‘shildi. Tahlil uchun chatga biriktiring.")}
function showStatus(target,msg){$(target).textContent=msg}
async function generateMedia(kind){
 const prompt=$(kind+"Prompt").value.trim();if(!prompt){toast("Avval tavsif yozing");return}
 const target=kind==="image"?"imageResult":"videoResult";showStatus(target,"So‘rov yuborilmoqda...");
 try{const r=await fetch("/api/"+kind,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Xizmat hozircha sozlanmagan");if(data.url){const el=kind==="image"?document.createElement("img"):document.createElement("video");el.src=data.url;if(kind==="video"){el.controls=true;el.playsInline=true}$(target).replaceChildren(el)}else showStatus(target,data.message||"Natija tayyorlandi")}
 catch(e){showStatus(target,e.message);toast(e.message)}
}
function exportChats(){downloadText("bruz-ai-chats.json",JSON.stringify(state.chats,null,2),"application/json")}
function clearChats(){if(!confirm("Barcha suhbatlar o‘chirilsinmi?"))return;state.chats=[];state.activeId=null;persist();createChat();toast("Suhbatlar tozalandi")}
$("newChat").onclick=createChat;$("composerForm").addEventListener("submit",e=>{e.preventDefault();sendMessage()});$("messageInput").addEventListener("input",resizeInput);$("messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("composerForm").requestSubmit()}});
$("attachButton").onclick=()=>$("fileInput").click();$("fileInput").onchange=e=>{addFiles([...e.target.files]);e.target.value=""};
$("openSidebar").onclick=()=>{$("sidebar").classList.add("open");$("scrim").classList.add("show")};$("closeSidebar").onclick=closeSidebar;$("scrim").onclick=closeSidebar;
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>sendMessage(b.dataset.prompt)));
$("chatSearch").oninput=e=>renderHistory(e.target.value);
$("renameChat").onclick=()=>{const c=activeChat();if(!c){toast("Suhbat yo‘q");return}const name=prompt("Yangi suhbat nomi",c.title);if(name?.trim()){c.title=name.trim().slice(0,70);persist();renderAll()}};
$("themeToggle").onclick=()=>applyTheme(document.body.classList.contains("light")?"dark":"light");$("themeSetting").onchange=e=>applyTheme(e.target.value);
$("personaSelect").value=localStorage.getItem(DB.persona)||"professional";$("personaSelect").onchange=e=>localStorage.setItem(DB.persona,e.target.value);
$("responseStyle").value=localStorage.getItem(DB.style)||"balanced";$("responseStyle").onchange=e=>localStorage.setItem(DB.style,e.target.value);
$("saveMemory").onclick=()=>{localStorage.setItem(DB.memory,$("memoryText").value);toast("Xotira saqlandi")};$("clearMemory").onclick=()=>{if(confirm("Xotira tozalansinmi?")){$("memoryText").value="";localStorage.removeItem(DB.memory);toast("Xotira tozalandi")}};
$("saveArtifact").onclick=saveArtifact;$("previewArtifact").onclick=previewArtifact;$("downloadArtifact").onclick=()=>downloadText(($("artifactName").value||"artifact")+"."+$("artifactType").value,$("artifactCode").value);
$("libraryInput").onchange=e=>saveLibraryFiles([...e.target.files]);$("generateImage").onclick=()=>generateMedia("image");$("generateVideo").onclick=()=>generateMedia("video");
$("exportChats").onclick=exportChats;$("clearChats").onclick=clearChats;
$("googleSignIn").onclick=()=>toast("Firebase Google OAuth sozlamasi hali kiritilmagan.");
$("accountButton").onclick=()=>showView("settings");
$("modelSelect").onchange=()=>toast("Model rejimi tanlandi");
$("memoryText").value=buildMemoryContext();
applyTheme(localStorage.getItem(DB.theme)||"dark");setupVoice();renderArtifacts();renderFiles();
if(!activeChat()){createChat()}else{renderAll()}
})();
