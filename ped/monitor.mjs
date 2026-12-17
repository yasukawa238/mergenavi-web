import {peer} from './room.mjs';

// Keep the authenticated subscription while switching runs in the same room.
// Detach the old measurement synchronously. No data is queued between runs.
export function monitorRoom(client,room,accept){
  let active=null,closed=false;
  const channel=peer(client,room,'monitor',
    (role,data)=>data?.kind==='join'&&accept
      ?accept(role,data,reply=>channel.send(reply)):active?.receive(role,data),
    reason=>{closed=true;active?.fault(reason)});
  return {
    bind(receive,fault){
      if(closed||active)throw Error('通信状態を確認してください');
      const binding={receive,fault};
      active=binding;
      return {
        ready:()=>active===binding&&channel.ready(),
        send:packet=>channel.send(packet),
        async close(){if(active===binding)active=null}
      };
    },
    close(){closed=true;active=null;return channel.close()}
  };
}

export function monitor(client,room,session,changed,now=Date.now,shared=null){
  const id=session.runId;
  let live=true,announced=false;
  const current=()=>live&&session.phase==='RUNNING';
  function fault(reason){
    if(!current())return;
    session.abort(reason);
    changed();
  }
  const receive=(role,data)=>{
    if(!current()||!announced)return;
    if(data?.runId!==id){
      session.ignored++;
      changed();
      return;
    }
    if(data.kind!=='fix'||!['car','ped'].includes(role))return fault('受信形式異常');
    session.receive(role,data.sample,now(),data.clockMs);
    changed();
  };
  const link=shared?shared.bind(receive,fault):peer(client,room,'monitor',receive,fault);
  return {
    async open(){
      for(let i=0;current()&&!link.ready()&&i<100;i++)await new Promise(done=>setTimeout(done,50));
      if(!current())return;
      if(!link.ready())return fault('接続期限超過');
      announced=true;
      await link.send({kind:'config',runId:id,c:session.cfg,routes:session.routes,start:session.start});
    },
    tick(){
      if(!current())return;
      session.tick(now());
      changed();
    },
    close(){
      live=false;
      if(shared&&announced&&link.ready())link.send({kind:"end",runId:id});
      return link.close();
    }
  };
}
