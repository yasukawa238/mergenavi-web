import {xy,newTrack,add,estimate,difference,validSample,check,separation} from './core.mjs';
const roles=['car','ped'];
export class Session {
  constructor({c,routes},now) {
    if(!Number.isFinite(now)||separation(routes.car,routes.ped)<10||
      !['age','accuracy','cross','ref','walk'].every(k=>Number.isFinite(c[k])&&c[k]>0)||
      !Number.isFinite(c.offset)||Math.abs(c.offset*10-Math.round(c.offset*10))>1e-8||
      !Number.isFinite(c.tol)||c.tol<0) throw Error('設定不正');
    this.cfg={...c};
    this.routes=structuredClone(routes);
    this.start=this.now=now;
    this.tracks={car:newTrack(),ped:newTrack()};
    this.phase='RUNNING';
    this.log={RAW:[],CALC:[],EVENT:[{now,event:'START'}],SUMMARY:[]};
  }
  abort(reason){
    if(this.phase!=='RUNNING')return;
    this.phase='STOP';
    this.reason=reason;
    this.log.EVENT.push({now:this.now,event:'ABORT',reason});
    this.log.SUMMARY.push({valid:false,reason});
  }
  tick(now){
    if(this.phase!=='RUNNING')return;
    if(!Number.isFinite(now)||now<this.now)return this.abort('時計異常');
    this.now=now;
    for(const r of roles){
      if(now-(this.tracks[r].last?.t??this.start)>this.cfg.age*1000)
        return this.abort('更新停止 '+r);
    }
    return true;
  }
  receive(r,p,now,clockMs){
    if(!this.tick(now))return;
    if(!roles.includes(r)||!validSample(p)||!p.id.trim())return this.abort('不正データ');
    const tr=this.tracks[r],route=this.routes[r],prev=tr.last;
    this.log.RAW.push({...p,r,now,clockMs});
    if(!Number.isFinite(clockMs)||Math.abs(clockMs)>500||p.t<this.start||p.t>now+500)
      return this.abort('時計差');
    if(this.tracks[r==='car'?'ped':'car'].id===p.id)return this.abort('端末重複');
    const issue=check(p,route,this.cfg,now);
    if(issue)return this.abort(issue);
    if(prev){
      const dt=(p.t-prev.t)/1000;
      if(dt<0.15||dt>this.cfg.age||p.seq!==prev.seq+1)return this.abort('欠測・順序異常');
    }
    const before=tr.finish;
    if(!add(tr,p,route,this.cfg,now,r))return this.abort(tr.issue||'受信異常');
    if(prev&&Math.hypot(xy(p,prev).x,xy(p,prev).y)>(r==='car'?12:4)*(p.t-prev.t)/1000)
      return this.abort('位置飛び');
    if(!tr.finish&&tr.last.d<=0)return this.abort('通過不明');
    if(!before&&tr.finish)this.log.EVENT.push({event:'ARRIVAL',r,...tr.finish});
    const info=roles.map(k=>estimate(this.tracks[k],now,this.cfg,k));
    const result=difference(...info,this.cfg.offset);
    this.log.CALC.push({now,r,d:tr.last.d,car:info[0].t,ped:info[1].t,...result});
    if(result?.actual){
      this.phase='COMPLETE';
      this.log.SUMMARY.push({valid:true,...result,within:Math.abs(result.error)<=this.cfg.tol+1e-9});
    }
  }
}
