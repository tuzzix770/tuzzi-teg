const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
app.use(express.static('public'));
const rooms = new Map();
const SECTORS = [1,2,3,4,5,6,7,8,9];
const ROUND_SECONDS = 20;
const TEAMS = [
{id:'aldosivi',name:'Aldosivi',primary:'#087a42',secondary:'#f4d52e',pattern:'stripes'},
{id:'argentinos',name:'Argentinos Juniors',primary:'#d71920',secondary:'#ffffff',pattern:'stripes'},
{id:'atletico-tucuman',name:'Atlético Tucumán',primary:'#ffffff',secondary:'#1686c7',pattern:'stripes'},
{id:'banfield',name:'Banfield',primary:'#08783d',secondary:'#ffffff',pattern:'stripes'},
{id:'barracas',name:'Barracas Central',primary:'#d71920',secondary:'#ffffff',pattern:'stripes'},
{id:'belgrano',name:'Belgrano',primary:'#77c8ec',secondary:'#ffffff',pattern:'stripes'},
{id:'boca',name:'Boca Juniors',primary:'#063b83',secondary:'#f4d21f',pattern:'band'},
{id:'central-cordoba',name:'Central Córdoba',primary:'#111111',secondary:'#ffffff',pattern:'stripes'},
{id:'defensa',name:'Defensa y Justicia',primary:'#f4d21f',secondary:'#08783d',pattern:'stripes'},
{id:'riestra',name:'Deportivo Riestra',primary:'#171717',secondary:'#6540a0',pattern:'band'},
{id:'estudiantes',name:'Estudiantes (LP)',primary:'#d71920',secondary:'#ffffff',pattern:'stripes'},
{id:'estudiantes-rc',name:'Estudiantes (RC)',primary:'#ffffff',secondary:'#1686c7',pattern:'stripes'},
{id:'gimnasia-lp',name:'Gimnasia (LP)',primary:'#ffffff',secondary:'#1686c7',pattern:'stripes'},
{id:'gimnasia-mza',name:'Gimnasia (Mendoza)',primary:'#ffffff',secondary:'#1686c7',pattern:'stripes'},
{id:'huracan',name:'Huracán',primary:'#ffffff',secondary:'#d71920',pattern:'band'},
{id:'independiente',name:'Independiente',primary:'#d71920',secondary:'#ffffff',pattern:'solid'},
{id:'ind-rivadavia',name:'Independiente Rivadavia',primary:'#063b83',secondary:'#ffffff',pattern:'stripes'},
{id:'instituto',name:'Instituto',primary:'#d71920',secondary:'#ffffff',pattern:'stripes'},
{id:'lanus',name:'Lanús',primary:'#7c1d35',secondary:'#f4d21f',pattern:'solid'},
{id:'newells',name:'Newell’s Old Boys',primary:'#d71920',secondary:'#111111',pattern:'halves'},
{id:'platense',name:'Platense',primary:'#ffffff',secondary:'#111111',pattern:'stripes'},
{id:'racing',name:'Racing Club',primary:'#75c9ed',secondary:'#ffffff',pattern:'stripes'},
{id:'river',name:'River Plate',primary:'#ffffff',secondary:'#d71920',pattern:'sash'},
{id:'rosario-central',name:'Rosario Central',primary:'#0876c5',secondary:'#f4d21f',pattern:'stripes'},
{id:'san-lorenzo',name:'San Lorenzo',primary:'#063b83',secondary:'#d71920',pattern:'stripes'},
{id:'sarmiento',name:'Sarmiento',primary:'#08783d',secondary:'#ffffff',pattern:'stripes'},
{id:'talleres',name:'Talleres',primary:'#063b83',secondary:'#ffffff',pattern:'stripes'},
{id:'tigre',name:'Tigre',primary:'#063b83',secondary:'#d71920',pattern:'stripes'},
{id:'union',name:'Unión',primary:'#d71920',secondary:'#ffffff',pattern:'stripes'},
{id:'velez',name:'Vélez Sarsfield',primary:'#ffffff',secondary:'#063b83',pattern:'solid'}
];
const makeCode = () => crypto.randomBytes(3).toString('hex').toUpperCase();
function roles(r) { const shooter = r.shotIndex % 2 === 0 ? 0 : 1; return { shooter, keeper: 1 - shooter }; }
function state(r) {
  const {shooter, keeper} = roles(r);
  return { code:r.code, players:r.players.map(p=>p?{name:p.name,connected:p.connected,team:p.team||null}:null), teams:TEAMS, teamSelections:r.players.map(p=>p?.team?.id||null), scores:r.scores, shots:r.shots, shotIndex:r.shotIndex, shooter, keeper, submitted:r.choices.map(Boolean), phase:r.phase, last:r.last, winner:r.winner, deadline:r.deadline, roundSeconds:ROUND_SECONDS, suddenDeath:r.shotIndex>=10 };
}
function broadcast(r) { io.to(r.code).emit('state', state(r)); }
function clearClock(r) { if(r.timer) clearTimeout(r.timer); r.timer=null; }
function beginClock(r) {
  clearClock(r); r.deadline=Date.now()+ROUND_SECONDS*1000;
  r.timer=setTimeout(()=>{
    if(r.phase!=='playing') return;
    // If a player runs out of time, make a deterministic neutral choice for that role.
    for(let i=0;i<2;i++) if(!r.choices[i]) r.choices[i]=SECTORS[Math.floor(Math.random()*SECTORS.length)];
    finishShot(r, true);
  }, ROUND_SECONDS*1000);
}
function finishShot(r, timedOut=false) {
  clearClock(r);
  const {shooter,keeper}=roles(r); const kick=r.choices[shooter]; const dive=r.choices[keeper];
  const goal=kick!==dive; if(goal) r.scores[shooter]++;
  r.shots.push({shooter,keeper,kick,dive,goal,timedOut});
  r.last={shooter,keeper,kick,dive,goal,timedOut}; r.choices=[null,null]; r.shotIndex++;
  // Five kicks each, then sudden death in paired kicks until the score differs after both have kicked.
  if(r.shotIndex>=10 && r.shotIndex%2===0 && r.scores[0]!==r.scores[1]) {
    r.phase='finished'; r.winner=r.scores[0]>r.scores[1]?r.players[0].name:r.players[1].name; r.deadline=null;
  } else { r.phase='playing'; beginClock(r); }
  broadcast(r);
}
io.on('connection', socket=>{
  socket.on('createRoom', payload=>{
    let code; do{code=makeCode()}while(rooms.has(code));
    const room={code,players:[{id:socket.id,name:String(payload?.name||'Jugador 1').trim().slice(0,20),connected:true},null],scores:[0,0],shots:[],shotIndex:0,choices:[null,null],phase:'waiting',last:null,winner:null,deadline:null,timer:null};
    rooms.set(code,room); socket.join(code); socket.data.room=code; socket.data.playerIndex=0; socket.emit('assigned',{index:0}); socket.emit('created',{code}); broadcast(room);
  });
  socket.on('joinRoom', payload=>{
    const code=String(payload?.code||'').trim().toUpperCase(); const room=rooms.get(code);
    if(!room) return socket.emit('errorMessage','No existe esa sala. Revisá el código.');
    if(room.players[1]) return socket.emit('errorMessage','La sala ya está completa.');
    room.players[1]={id:socket.id,name:String(payload?.name||'Jugador 2').trim().slice(0,20),connected:true}; socket.join(code); socket.data.room=code; socket.data.playerIndex=1; socket.emit('assigned',{index:1}); room.phase='teamSelect'; broadcast(room);
  });
  socket.on('chooseTeam', payload=>{
    const room=rooms.get(socket.data.room); const i=socket.data.playerIndex;
    const team=TEAMS.find(t=>t.id===String(payload?.teamId||''));
    if(!room||room.phase!=='teamSelect'||!room.players[i]||!team) return;
    if(room.players.some((p,idx)=>idx!==i&&p?.team?.id===team.id)) return socket.emit('errorMessage','Ese equipo ya fue elegido por tu rival. Elegí otro.');
    room.players[i].team={id:team.id,name:team.name,primary:team.primary,secondary:team.secondary,pattern:team.pattern};
    if(room.players[0]?.team&&room.players[1]?.team){room.phase='playing';beginClock(room);}
    broadcast(room);
  });
  socket.on('choose', payload=>{
    const room=rooms.get(socket.data.room); const i=socket.data.playerIndex; const sector=Number(payload?.sector);
    if(!room||room.phase!=='playing'||!Number.isInteger(sector)||!SECTORS.includes(sector)||!room.players[i]||room.choices[i]!==null) return;
    room.choices[i]=sector;
    if(room.choices[0]!==null&&room.choices[1]!==null) finishShot(room); else broadcast(room);
  });
  socket.on('disconnect',()=>{
    const room=rooms.get(socket.data.room); if(!room)return; const i=socket.data.playerIndex;
    if(room.players[i]) room.players[i].connected=false; broadcast(room);
    if(room.phase==='waiting'){clearClock(room);rooms.delete(room.code);}
  });
});
server.listen(PORT,()=>console.log(`Penales multiplayer escuchando en ${PORT}`));
