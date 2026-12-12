const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, app: "Tuzzi TEG" }));

const CLUBS = [
  ["Argentina", ["River","Boca","Independiente","San Lorenzo","Racing"]],
  ["España", ["Barcelona","Sevilla","Real Madrid","Atlético de Madrid"]],
  ["Italia", ["Milan","Inter de Milán","Juventus","Napoli","Roma"]],
  ["Inglaterra", ["Manchester City","Manchester United","Liverpool","Chelsea","Arsenal","Tottenham"]],
  ["Alemania", ["Bayern Múnich","Borussia Dortmund"]],
  ["Francia", ["PSG","Marsella"]]
].flatMap(([country,names]) => names.map(name => ({ id: name, name, country })));

const rooms = new Map();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from({length:5},()=>alphabet[Math.floor(Math.random()*alphabet.length)]).join("");
const shuffle = a => [...a].sort(()=>Math.random()-.5);

// Preguntas locales iniciales. El servicio queda separado para poder ampliar el banco
// o conectar un proveedor propio sin exponer claves privadas en el navegador.
const BANK = {
  "River": [
    ["¿En qué año se fundó River Plate?",["1901"],["1901","1904","1910","1899"],0],
    ["¿En qué barrio porteño está el estadio Monumental?",["Núñez"],["Núñez","La Boca","Palermo","Caballito"],0],
    ["¿Cómo se conoce popularmente al estadio de River?",["Monumental"],["Monumental","Bombonera","Cilindro","Libertadores"],0]
  ],
  "Boca": [
    ["¿En qué año se fundó Boca Juniors?",["1905"],["1905","1901","1910","1899"],0],
    ["¿En qué barrio de Buenos Aires se encuentra La Bombonera?",["La Boca"],["La Boca","Núñez","Belgrano","San Telmo"],0],
    ["¿Qué colores identifican tradicionalmente a Boca?",["Azul y oro"],["Azul y oro","Rojo y blanco","Azul y rojo","Verde y blanco"],0]
  ],
  "Barcelona": [
    ["¿En qué ciudad juega como local el FC Barcelona?",["Barcelona"],["Barcelona","Madrid","Sevilla","Zaragoza"],0],
    ["¿Cómo se conoce al estadio del Barcelona desde 2025?",["Spotify Camp Nou"],["Spotify Camp Nou","Santiago Bernabéu","Metropolitano","Mestalla"],0]
  ],
  "Real Madrid": [
    ["¿Cómo se llama el estadio del Real Madrid?",["Santiago Bernabéu"],["Santiago Bernabéu","Camp Nou","San Siro","Wanda Metropolitano"],0]
  ],
  "Liverpool": [
    ["¿Cómo se llama el estadio del Liverpool?",["Anfield"],["Anfield","Old Trafford","Emirates","Etihad"],0]
  ],
  "Milan": [
    ["¿Qué estadio comparte AC Milan con Inter?",["San Siro"],["San Siro","Allianz Arena","Olimpico","Maradona"],0]
  ]
};
const fallback = [
  (club)=>[`¿De qué país es el club ${club.name}?`,[club.country],[club.country, ...shuffle(["Portugal","Países Bajos","Brasil","Bélgica"]).slice(0,3)],0],
  (club)=>[`¿En qué país compite ${club.name}?`,[club.country],[club.country, ...shuffle(["Portugal","Países Bajos","Brasil","Bélgica"]).slice(0,3)],0]
];
function normalizeAnswer(value) {
  return String(value ?? "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9 ]/g, "").replace(/\\s+/g, " ");
}
function questionFor(club, proximity=false) {
  if (proximity) {
    // Pregunta numérica neutral con objetivo compartido, basada en un dato fijo del club.
    const vals = {"River":1901,"Boca":1905,"Barcelona":1899,"Real Madrid":1902,"Liverpool":1892,"Milan":1899};
    const n = vals[club.name] || (1900 + (club.name.length*7)%25);
    return { kind:"proximity", prompt:`¿En qué año se fundó ${club.name}?`, answer:n };
  }
  const entries = BANK[club.name] || [];
  const entry = entries.length ? entries[Math.floor(Math.random()*entries.length)] : fallback[Math.floor(Math.random()*fallback.length)](club);
  return { kind:"quiz", prompt:entry[0], answers:entry[1], options:entry[2], correct:entry[3] };
}
function publicRoom(r) {
  return { code:r.code, phase:r.phase, players:r.players.map(p=>p?{name:p.name,ready:p.ready}:null),
    turn:r.turn, scores:r.scores, owners:r.owners, specials:r.specials, turnCounts:r.turnCounts,
    startAt:r.startAt, endAt:r.endAt, question:r.question ? {
      id:r.question.id, club:r.question.club, kind:r.question.kind, prompt:r.question.prompt,
      asker:r.question.asker, deadline:r.question.deadline, options:r.question.kind==="quiz"?r.question.options:undefined,
      answered:r.question.kind==="proximity"?r.question.answers.map(v=>v!==undefined):undefined
    }:null, log:r.log };
}
function emitRoom(r) { io.to(r.code).emit("state", publicRoom(r)); }
function finishQuestion(r, message, winner=null, points=0) {
  const q=r.question; if(!q) return;
  if (winner) { r.owners[q.club] = winner; r.scores[winner] += points; }
  r.log=message; r.turn = q.asker===0?1:0; r.question=null; emitRoom(r);
}
function beginGame(r) {
  r.phase="countdown"; r.startAt=Date.now()+15000; r.endAt=r.startAt+20*60*1000;
  r.turn=0; r.owners={}; r.scores=[0,0]; r.turnCounts=[0,0];
  r.specials=[shuffle(CLUBS.map(c=>c.id)).slice(0,3),[]];
  r.specials[1]=shuffle(CLUBS.map(c=>c.id).filter(x=>!r.specials[0].includes(x))).slice(0,3);
  r.log="¡Que empiece el partido!";
  emitRoom(r);
  setTimeout(()=>{ if(r.phase==="countdown"){r.phase="playing";emitRoom(r);} },15000);
}
io.on("connection", socket => {
  socket.on("create", ({name}, cb=()=>{}) => {
    if(!name?.trim()) return cb({error:"Ingresá un nombre."});
    let code; do {code=makeCode()} while(rooms.has(code));
    const r={code,phase:"lobby",players:[{id:socket.id,name:name.trim().slice(0,18),ready:false},null],
      scores:[0,0],owners:{},specials:[[],[]],turn:0,turnCounts:[0,0],question:null,log:"Esperando al segundo jugador."};
    rooms.set(code,r); socket.join(code); socket.data.code=code; socket.data.player=0;
    cb({code}); emitRoom(r);
  });
  socket.on("join", ({code,name}, cb=()=>{}) => {
    const r=rooms.get(String(code||"").toUpperCase());
    if(!r) return cb({error:"No encontramos esa sala."});
    if(!name?.trim()) return cb({error:"Ingresá un nombre."});
    if(r.players[0]?.id===socket.id) return cb({error:"Ya sos el creador de esta sala."});
    if(r.players[1] && r.players[1].id!==socket.id) return cb({error:"La sala ya está completa."});
    if(r.phase!=="lobby" && !r.players[1]) return cb({error:"La partida ya comenzó."});
    r.players[1]={id:socket.id,name:name.trim().slice(0,18),ready:false};
    socket.join(r.code); socket.data.code=r.code; socket.data.player=1;
    cb({code:r.code}); emitRoom(r);
  });
  socket.on("setReady", ready => {
    const r=rooms.get(socket.data.code), p=socket.data.player;
    if(!r || r.phase!=="lobby" || p==null || !r.players[p]) return;
    r.players[p].ready=!!ready; emitRoom(r);
    if(r.players.every(Boolean) && r.players.every(x=>x.ready)) beginGame(r);
  });
  socket.on("attack", clubId => {
    const r=rooms.get(socket.data.code), p=socket.data.player;
    if(!r || r.phase!=="playing" || r.question || p!==r.turn || Date.now()>=r.endAt) return;
    const club=CLUBS.find(c=>c.id===clubId);
    if(!club || r.owners[clubId]===p) return;
    const disputed=Object.prototype.hasOwnProperty.call(r.owners,clubId);
    const q=questionFor(club,disputed);
    r.question={...q,id:crypto.randomUUID(),club:clubId,asker:p,deadline:Date.now()+60000,answers:{},disputed};
    emitRoom(r);
  });
  socket.on("answer", payload => {
    const r=rooms.get(socket.data.code), p=socket.data.player, q=r?.question;
    if(!q || Date.now()>q.deadline || p==null) return;
    if(q.kind==="quiz") {
      if(p!==q.asker) return;
      const raw=normalizeAnswer(payload?.value);
      const correct=q.answers.some(a=>raw===normalizeAnswer(a));
      const viaOptions=!!payload?.viaOptions;
      const special=r.specials[p].includes(q.club);
      const points=correct?(special?(viaOptions?4:8):(viaOptions?2:4)):0;
      finishQuestion(r,correct?`${r.players[p].name} conquistó ${q.club} (+${points}).`:`Respuesta incorrecta: ${q.answers[0]}.`,correct?p:null,points);
    } else {
      if(q.answers[p]!==undefined) return;
      const v=Number(payload?.value); if(!Number.isFinite(v)) return;
      q.answers[p]=v;
      io.to(r.code).emit("answerStatus",{answered:q.answers.map(x=>x!==undefined)});
      if(q.answers[0]!==undefined && q.answers[1]!==undefined) resolveProximity(r);
    }
  });
  socket.on("disconnect",()=>{
    const r=rooms.get(socket.data.code); if(!r)return;
    const p=socket.data.player;
    if(r.phase==="lobby" && p!=null){r.players[p]=null;emitRoom(r);}
    else if(r.phase==="playing"){r.phase="finished";r.log="Un jugador se desconectó.";emitRoom(r);}
  });
});
function resolveProximity(r) {
  const q=r.question, target=q.answer;
  const d0=Math.abs(q.answers[0]-target),d1=Math.abs(q.answers[1]-target);
  const defender=r.owners[q.club], winner=d0===d1?defender:(d0<d1?0:1);
  const special=r.specials[winner]?.includes(q.club);
  const pts=winner==null?0:(special?8:4);
  finishQuestion(r,d0===d1?"Empate: el defensor conserva el territorio.":`${r.players[winner].name} ganó la disputa (+${pts}).`,winner,pts);
}
setInterval(()=>{
  for(const r of rooms.values()){
    if(r.phase==="playing" && Date.now()>=r.endAt){r.phase="finished";r.question=null;r.log="Se terminó el tiempo.";emitRoom(r);}
    else if(r.question && Date.now()>=r.question.deadline){
      if(r.question.kind==="quiz") finishQuestion(r,"Se terminó el tiempo para responder.");
      else resolveProximity(r);
    }
  }
},500);
const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`Tuzzi TEG escuchando en ${PORT}`));
