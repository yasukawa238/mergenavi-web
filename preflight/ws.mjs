// Only loopback; secrets supplied through protected stdin, never argv or output.
import { readFileSync } from 'node:fs';
const {key,token} = JSON.parse(readFileSync(0,'utf8'));
const u = new URL('ws://127.0.0.1:54321/realtime/v1/websocket');
u.searchParams.set('apikey',key); u.searchParams.set('vsn','1.0.0');
if(typeof WebSocket==='undefined'){console.log('NO_WS');process.exit(1)}
const ws = new WebSocket(u);
const timer = setTimeout(()=>process.exit(1),10000);
let joined = false;
ws.addEventListener('error',()=>console.log('SOCKET_ERROR'));ws.addEventListener('open',()=>console.log('OPEN'));
ws.addEventListener('open',()=>ws.send(JSON.stringify({topic:'realtime:pf-smoke',event:'phx_join',payload:{config:{broadcast:{ack:true,self:true},presence:{key:''},postgres_changes:[],private:true},access_token:token},ref:'1'})));
ws.addEventListener('message',ev=>{
  try {
    const m=JSON.parse(ev.data);
    if(m.event==='phx_reply')console.log(m.payload.status==='ok'?'ACK':'DENIED');
    if(m.event==='phx_reply'&&m.ref==='1'&&m.payload.status==='ok'){
      joined=true;
      ws.send(JSON.stringify({topic:'realtime:pf-smoke',event:'broadcast',payload:{type:'broadcast',event:'probe',payload:{synthetic:true}},ref:'2'}));
    }
    if(joined&&m.event==='broadcast'&&m.payload.event==='probe'&&m.payload.payload.synthetic===true){clearTimeout(timer);ws.close();process.exit(0);}
  }catch{process.exit(1);}
});
ws.addEventListener('error',()=>process.exit(1));
ws.addEventListener('close',()=>process.exit(1));
