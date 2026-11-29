
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NEXUS AI</title>
<style>
*{box-sizing:border-box}
body{
 margin:0;background:#080d18;color:white;
 font-family:Arial,sans-serif;
}
header{
 padding:20px;text-align:center;
 background:#101a2b;border-bottom:1px solid #263c59;
}
header h1{color:#38bdf8;letter-spacing:4px;margin:5px}
header p{color:#91a5bd;margin:5px}
main{max-width:650px;margin:auto;padding:20px}
.card{
 background:#111c30;border:1px solid #263c59;
 border-radius:18px;padding:20px;margin-top:25px;
}
input{
 width:100%;padding:15px;margin-top:12px;
 border:1px solid #29415f;border-radius:10px;
 background:#081323;color:white;font-size:16px;
}
button{
 width:100%;padding:15px;margin-top:12px;
 border:0;border-radius:10px;
 background:#168eea;color:white;
 font-weight:bold;font-size:16px;cursor:pointer;
}
button:hover{background:#0874c9}
#chat{
 height:55vh;min-height:300px;max-height:550px;
 overflow-y:auto;padding:12px;
 background:#091323;border-radius:12px;
}
.message{
 max-width:85%;padding:12px 15px;
 margin:10px 0;border-radius:14px;
 overflow-wrap:anywhere;
}
.user{
 margin-left:auto;background:#075985;
}
.admin{
 background:#24354d;
}
.sender{font-size:11px;color:#a8c9e8;margin-bottom:5px}
.bottom{display:flex;gap:8px}
.bottom input{flex:1;min-width:0}
.bottom button{width:65px;flex-shrink:0}
#logout{background:#26364d}
small{display:block;text-align:center;color:#71849e;margin-top:20px}
</style>
</head>
<body>

<header>
 <h1>✦ NEXUS AI</h1>
 <p>Votre assistant IA créé par Victor !!!</p>
</header>

<main>

<section class="card" id="welcome">
 <h2>Bienvenue 👋</h2>
 <p>Choisissez votre pseudo pour commencer.</p>
 <input id="pseudo" maxlength="20" placeholder="Votre pseudo">
 <button onclick="startChat()">Commencer à discuter</button>
</section>

<section class="card" id="messenger" hidden>
 <h2>Discussion</h2>
 <p id="userLabel"></p>

 <div id="chat" aria-live="polite"></div>

 <div class="bottom">
  <input id="message" maxlength="2000"
  placeholder="Écrivez votre message...">
  <button onclick="sendMessage()">➤</button>
 </div>

 <button id="logout" onclick="logout()">Se déconnecter</button>
</section>

<small>NEXUS AI · Créé par Victor !!!</small>

</main>

<script>
const STORAGE_USER = "nexus_pseudo";
const STORAGE_MESSAGES = "nexus_messages";

let pseudo = "";
let messages = [];

function loadMessages(){
 try{
  messages=JSON.parse(localStorage.getItem(STORAGE_MESSAGES))||[];
 }catch(e){
  messages=[];
 }
}

function saveMessages(){
 localStorage.setItem(STORAGE_MESSAGES,JSON.stringify(messages));
}

function startChat(){
 const value=document.getElementById("pseudo").value.trim();

 if(!value){
  alert("Veuillez entrer un pseudo !");
  return;
 }

 pseudo=value;
 localStorage.setItem(STORAGE_USER,pseudo);
 openMessenger();
}

function openMessenger(){
 document.getElementById("welcome").hidden=true;
 document.getElementById("messenger").hidden=false;
 document.getElementById("userLabel").textContent="Connecté : "+pseudo;
 displayMessages();
}

function sendMessage(){
 const input=document.getElementById("message");
 const value=input.value.trim();

 if(!value)return;

 messages.push({
  id:Date.now(),
  pseudo:pseudo,
  message:value,
  date:new Date().toISOString(),
  type:"user"
 });

 saveMessages();
 input.value="";
 displayMessages();
}

function displayMessages(){
 const chat=document.getElementById("chat");
 chat.replaceChildren();

 messages.forEach(msg=>{
  const div=document.createElement("div");
  div.className="message "+(msg.type==="admin"?"admin":"user");

  const sender=document.createElement("div");
  sender.className="sender";
  sender.textContent=msg.type==="admin"?"NEXUS AI":msg.pseudo;

  const content=document.createElement("div");
  content.textContent=msg.message;

  div.append(sender,content);
  chat.appendChild(div);
 });

 chat.scrollTop=chat.scrollHeight;
}

function logout(){
 localStorage.removeItem(STORAGE_USER);
 pseudo="";
 document.getElementById("messenger").hidden=true;
 document.getElementById("welcome").hidden=false;
 document.getElementById("pseudo").value="";
}

document.getElementById("message").addEventListener("keydown",e=>{
 if(e.key==="Enter")sendMessage();
});

loadMessages();

const savedUser=localStorage.getItem(STORAGE_USER);

if(savedUser){
 pseudo=savedUser;
 openMessenger();
}
</script>

</body>
</html>
  
