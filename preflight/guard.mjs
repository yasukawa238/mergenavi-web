// Fixture only. All timestamps are synthetic monotonic milliseconds.
import assert from 'node:assert/strict'
export class Guard {
  state='SETUP'; last=0; at=null; output=null; pending=[]; online=true
  stop(){this.state='ABORT';this.output=null;this.pending=[];this.at=null;return false}
  disconnect(){this.online=false;this.stop()}
  tick(now){if(this.at!==null && now-this.at>500)this.stop()}
  receive({run,n,t},now){
    this.tick(now)
    if(!this.online||run!=='current'||!Number.isSafeInteger(n)||n<=this.last)return false
    if(!Number.isFinite(t)||t>now||now-t>500||n!==this.last+1||
        (this.at!==null&&t<this.at))return this.stop()
    this.last=n;this.at=t
    if(this.state==='RUNNING'){this.output=n;this.pending=[n]}
    return true
  }
  reset(now){this.tick(now);if(this.online&&this.at!==null&&this.state==='ABORT')this.state='READY'}
  approve(now){this.tick(now);if(this.state==='READY'&&this.at!==null&&this.online)this.state='RUNNING'}
}
export const msg=(n,t=0,run='current')=>({run,n,t})
export function active(){
  const g=new Guard()
  g.receive(msg(1),0);g.state='READY';g.approve(0);g.receive(msg(2),0)
  assert.equal(g.output,2);assert.deepEqual(g.pending,[2]);return g
}
export function stopped(g){
  assert.equal(g.state,'ABORT');assert.equal(g.output,null);assert.deepEqual(g.pending,[])
}
export function tests(){
  const delayed=active();delayed.disconnect();delayed.online=true;assert(!delayed.receive(msg(3,0),501));delayed.reset(501);stopped(delayed);assert(delayed.receive(msg(3,1),501));delayed.reset(501);assert.equal(delayed.state,"READY")
  let g=active();g.tick(500);assert.equal(g.state,'RUNNING');g.tick(501);stopped(g)
  g=active();assert(g.receive(msg(3,100),600)); // prior silence trips latch
  stopped(g)
  g=active();g.receive(msg(3,400),400);assert(!g.receive(msg(4,401),902));stopped(g)
  g=active();assert(!g.receive(msg(4),10));stopped(g)
  g=active();for(const p of [msg(2),msg(1),msg(3,1,'previous')]){
    assert(!g.receive(p,400));assert.equal(g.output,2);assert.equal(g.last,2)
  }
  g.tick(501);stopped(g)
  g=active();assert(g.receive(msg(3,300),300));assert(!g.receive(msg(4,299),310));stopped(g)
  g.reset(320);stopped(g)
  g=active();assert(!g.receive(msg(3,1000),100));stopped(g)
}
