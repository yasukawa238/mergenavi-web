// Private Broadcast contract only. Never trust a role in the payload.
// Separate publisher ACLs per topic are required before connecting real clients.
export function peer(client,id,role,onPacket,onFault){
  const roles=['monitor','car','ped'];
  if(!roles.includes(role)||!/^[a-z0-9]{12,48}$/.test(id))throw Error('room');
  let closed=false;
  const active=new Set();
  const channels={};
  function fail(){
    if(closed)return;
    closed=true;
    active.clear();
    onFault('通信異常');
  }
  for(const source of roles){
    if(role!=='monitor'&&source!=='monitor'&&source!==role)continue;
    const ch=client.channel('ped:'+id+':'+source,{config:{private:true,broadcast:{ack:true,self:false}}});
    channels[source]=ch;
    ch.on('broadcast',{event:'measurement'},({payload})=>{
      if(closed||source===role)return;
      if(active.size!==Object.keys(channels).length||payload?.room!==id||payload?.source!==source)return fail();
      onPacket(source,payload.data);
    });
    ch.subscribe(status=>{if(status==='SUBSCRIBED')active.add(source);else fail()});
  }
  return {
    ready:()=>!closed&&active.size===Object.keys(channels).length,
    async send(data){
      if(closed||active.size!==Object.keys(channels).length)return fail();
      try{
        const status=await channels[role].send({type:'broadcast',event:'measurement',payload:{room:id,source:role,data}});
        if(status!=='ok')fail();
      }catch{fail()}
    },
    async close(){
      closed=true;
      await Promise.all(Object.values(channels).map(ch=>client.removeChannel(ch)));
    }
  };
}
