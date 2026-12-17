import {peer} from './room.mjs';

// One subscription generation per measurement. Identifiers are never restored.
export function monitor(client,room,session,changed,now=Date.now){
  const id=session.runId;
  let live=true,announced=false;
  const current=()=>live&&session.phase==='RUNNING';
  function fault(reason){
    if(!current())return;
    session.abort(reason);
    changed();
  }
  const link=peer(client,room,'monitor',(role,data)=>{
    if(!current()||!announced)return;
    if(data?.runId!==id){
      session.ignored++;
      changed();
      return;
    }
    if(data.kind!=='fix'||!['car','ped'].includes(role))return fault('受信形式異常');
    session.receive(role,data.sample,now(),data.clockMs);
    changed();
  },fault);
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
      return link.close();
    }
  };
}
