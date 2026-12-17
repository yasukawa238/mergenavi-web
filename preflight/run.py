"""Runner-only, synthetic fixture. No hosted Supabase URL or credentials."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import subprocess as sp
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = Path(__file__).resolve().parent
BRANCH = "refs/heads/ci/ephemeral-supabase-run-20261218-28"
BASE = "4e91ee0c4e924265e103634c60c2c0de076b3b3c"
REPO = "yasukawa238/mergenavi-web"
URL = "https://github.com/supabase/cli/releases/download/v3.6.0/supabase_3.6.0_linux_amd64.tar.gz"
SHA256 = "cbba6a39960ff3b4ca8c8052c0ae41dd150d15f0fa50fe1d86e29e2e96890327"
NS = "pf-" + secrets.token_hex(6)
STATE = {f"PF{i:02}": "NOT_RUN" for i in range(1, 7)}

class GateError(Exception):
    pass

def require(condition):
    if not condition:
        raise GateError()

def run(args, *, input=None, timeout=60, cwd=None, check=True):
    p = sp.run([str(x) for x in args], input=input, stdout=sp.PIPE,
               stderr=sp.PIPE, timeout=timeout, cwd=cwd)
    if check:
        if p.returncode:
            for hint in ["does not exist","permission denied","password authentication failed","not found","already exists","connection to server","no such file","must be","syntax error","is not running"]:
                if hint in p.stderr.decode(errors="ignore").lower():print("DOCKER_HINT",hint)
        require(p.returncode == 0)
    return p

def out(args, **kw):
    return run(args, **kw).stdout.decode().strip()

def report(pid, result):
    STATE[pid] = result

def runner_gate():
    env = os.environ
    for k,v in {"GITHUB_ACTIONS":"true","GITHUB_REPOSITORY":REPO,
                "GITHUB_EVENT_NAME":"push","GITHUB_REF":BRANCH,"GITHUB_RUN_ATTEMPT":"1",
                "RUNNER_ENVIRONMENT":"github-hosted","RUNNER_OS":"Linux",
                "RUNNER_ARCH":"X64","GITHUB_ACTOR":"yasukawa238"}.items():
        require(env.get(k)==v)
    event=json.loads(Path(env["GITHUB_EVENT_PATH"]).read_text())
    require(event["repository"]["visibility"]=="public")
    require(all(event.get(k) is False for k in ("created","deleted","forced")))
    require(event["before"]==BASE and event["after"]!=BASE)
    require(event["ref"]==BRANCH and event["after"]==env["GITHUB_SHA"])
    require(re.fullmatch(r"[0-9a-f]{40}",env["GITHUB_SHA"]))
    require(out(["git","rev-parse","HEAD"])==env["GITHUB_SHA"])
    require(out(["git","status","--porcelain"])=="")
    require("VERSION_ID=\"24.04\"" in Path("/etc/os-release").read_text())
    for cmd in ("sudo","docker","dockerd","ip","curl","tar","ss","node","python3"):
        require(shutil.which(cmd) is not None)
    require(shutil.disk_usage(os.environ["RUNNER_TEMP"]).free >= 9*1024**3)
    require(run(["sudo","-n","true"]).returncode==0)
    require(out(["docker","version","--format","{{.Server.Version}}"]))
    print("SOURCE_SHA",env["GITHUB_SHA"],flush=True)

def prep():
    archive=ROOT/"cli.tar.gz"
    run(["curl","--fail","--silent","--show-error","--location","--proto","=https","--proto-redir","=https",
         "--max-time","90","--output",archive,URL],timeout=100)
    require(hashlib.sha256(archive.read_bytes()).hexdigest()==SHA256)
    # Extract only the expected executable, no other archive paths.
    import tarfile
    with tarfile.open(archive,"r:gz") as t:
        members=[m for m in t.getmembers() if m.name in ("supabase","./supabase") and m.isfile()]
        require(len(members)==1)
        with t.extractfile(members[0]) as src, (ROOT/"supabase-cli").open("wb") as dst:
            shutil.copyfileobj(src,dst)
    (ROOT/"supabase-cli").chmod(0o755)
    archive.unlink()
    images=[s for s in (HERE/"images.txt").read_text().splitlines() if s and not s.startswith("#")]
    pins={}
    for image in images:
        require(re.fullmatch(r"(?:supabase|library|postgrest)/[a-z0-9-]+:[A-Za-z0-9._-]+",image))
        run(["docker","pull","--platform","linux/amd64",image],timeout=135)
        data=json.loads(out(["docker","image","inspect",image]))[0]
        digests=data.get("RepoDigests",[])
        require(data["Os"]=="linux" and data["Architecture"]=="amd64")
        require(re.fullmatch(r"sha256:[0-9a-f]{64}",data["Id"]))
        require(any(re.fullmatch(r"[A-Za-z0-9./_-]+@sha256:[0-9a-f]{64}",d) for d in digests))
        pins[image]=data["Id"]
        # Public upstream image identity only, never credentials/config.
        print("IMAGE",image,data["Id"],*digests,flush=True)
    return pins

def docker(*args):
    p=run(["docker",*args],check=False)
    if p.returncode:
        for marker in ["cgroup","permission denied","operation not permitted","not supported","mount","unknown flag","no space","not found","oci runtime","apparmor","invalid argument"]:
            if marker in p.stderr.decode(errors="ignore").lower(): print("DOCKER_HINT",marker)
        raise GateError()
    return p.stdout.decode().strip()

def probe(pin,fail):
    label="pf.run="+secrets.token_hex(16)
    def ids():
        return docker("ps","-aq","--no-trunc","--filter","label="+label).split()
    require(not ids())
    try:
        cid=docker("create","--network=none","--pull=never","--label",label,
                   "--read-only","--cap-drop=ALL","--security-opt=no-new-privileges",
                   "--entrypoint","/bin/bash",pin,"-c","exit 42" if fail else "sleep 60")
        require(re.fullmatch("[a-f0-9]{64}",cid) and ids()==[cid])
        docker("start",cid)
        if fail:
            require(docker("wait",cid)=="42")
        else:
            data=json.loads(docker("inspect",cid))[0]
            require(data["Image"]==pin and data["HostConfig"]["NetworkMode"]=="none")
            require(not data["HostConfig"]["PortBindings"] and not data["HostConfig"]["Binds"])
            pid=data["State"]["Pid"]
            require(pid>1 and data["State"]["Running"])
            ns=["sudo","-n","nsenter","-t",str(pid),"-n","--"]
            require([i["ifname"] for i in json.loads(out(ns+["ip","-j","link"]))]==["lo"])
            for family in ["-4","-6"]:
                require(not out(ns+["ip",family,"route","show","default"]))
            run(ns+["python3","-c",PROBE],timeout=10)
            docker("exec",cid,"bash","-ec","command -v getent; command -v timeout; if timeout 4 getent hosts pf-synthetic.invalid; then exit 1; fi")
    finally:
        for item in ids():
            require(re.fullmatch("[a-f0-9]{64}",item))
            docker("rm","-fv",item)
        require(not ids())
        print("PROBE_REMOVED",fail)

PROBE="""import socket
for family,addr in [(socket.AF_INET,('192.0.2.1',443)),(socket.AF_INET6,('2001:db8::1',443,0,0))]:
 s=socket.socket(family);s.settimeout(1)
 try: s.connect(addr)
 except OSError: pass
 else: raise SystemExit(1)
 finally: s.close()
s=socket.socket();s.bind(('127.0.0.1',0));s.listen();c=socket.create_connection(s.getsockname(),1);a,_=s.accept();c.close();a.close();s.close()
"""
def nsrun(args,**kw):
    return run(NSARGS+["env","-i","HOME="+str(ROOT),"PATH=/usr/bin:/bin:/usr/sbin:/sbin","SUPABASE_TELEMETRY_DISABLED=true",*args],cwd=ROOT,**kw)
def nsout(args,**kw):
    return nsrun(args,**kw).stdout.decode().strip()

PACKETS="""
import socket,time
p=socket.socket(socket.AF_PACKET,socket.SOCK_RAW,socket.htons(3))
p.setblocking(False)
for af,host in [(socket.AF_INET,'192.0.2.1'),(socket.AF_INET6,'2001:db8::1')]:
 for port in [53,80,443,5432]:
  with socket.socket(af,socket.SOCK_DGRAM if port==53 else socket.SOCK_STREAM) as s:
   s.settimeout(.5)
   try:
    if port==53:s.sendto(b'probe',(host,port))
    else:s.connect((host,port))
   except OSError as e:
    assert e.errno in (101,113,99)
   else:raise SystemExit(1)
time.sleep(.2)
try:p.recv(65535)
except BlockingIOError:pass
else:raise SystemExit(1)
"""

def launch(label,name,pin,env,cmd,net):
    args=["create","--pull=never","--network="+net,"--label",label,"--log-driver=none","--security-opt=no-new-privileges"]
    for k in env: args+=["-e",k]
    if name=="REALTIME":args[args.index("--log-driver=none")]="--log-driver=local"
    result=sp.run(["docker",*args,pin,*cmd],env={**os.environ,**env},stdout=sp.PIPE,stderr=sp.PIPE)
    cid=result.stdout.decode().strip()
    require(result.returncode==0 and re.fullmatch("[a-f0-9]{64}",cid))
    item=json.loads(docker("inspect",cid))[0]
    require(item["Image"]==pin and item["HostConfig"]["NetworkMode"]==net)
    require(not item["HostConfig"]["PortBindings"] and not item["HostConfig"]["Binds"])
    require(all(m["Type"]=="volume" for m in item["Mounts"]))
    volumes.update(m["Name"] for m in item["Mounts"])
    docker("start",cid)
    print("STEP_PF",name,flush=True)
    return cid

def sql(q):
    return run(["docker","exec","-i",db,"psql","-U","supabase_admin","-d","postgres","-v","ON_ERROR_STOP=1"],input=q.encode())

def ready(cmd,tries=45):
    for _ in range(tries):
        if cmd():return
        time.sleep(1)
    raise GateError()

def stack(label,pins):
    global db
    pg,kong,rest,auth,rt=pins.values()
    pw=secrets.token_hex(24)
    jwt=secrets.token_hex(32)
    host="127.0.0.1"
    base="http://127.0.0.1:54321"
    db=launch(label,"DB",pg,dict(POSTGRES_PASSWORD=pw,POSTGRES_DB="postgres",JWT_SECRET=jwt,JWT_EXP="3600"),["postgres","-c","listen_addresses=127.0.0.1","-c","wal_level=logical"],NET)
    ready(lambda:run(["docker","exec",db,"pg_isready","-h",host,"-U","postgres"],check=False).returncode==0)
    for role,opts in [("anon","nologin"),("authenticated","nologin"),("service_role","nologin bypassrls"),("authenticator","login noinherit"),("supabase_admin","login superuser"),("supabase_auth_admin","login createrole")]:
        sql(f"do $$ begin if not exists(select from pg_roles where rolname='{role}') then create role {role} {opts}; end if; end $$;")
    sql(f"""grant anon,authenticated,service_role to authenticator;
create schema if not exists auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path to auth;
grant usage on schema auth to anon,authenticated;
alter role authenticator password '{pw}';
alter role supabase_auth_admin password '{pw}';
alter role supabase_admin password '{pw}';
create schema if not exists _realtime authorization supabase_admin;
create schema if not exists realtime authorization supabase_admin;""")
    print("STEP_PF DB_READY",flush=True)
    launch(label,"AUTH",auth,dict(GOTRUE_API_HOST=host,GOTRUE_API_PORT="9999",API_EXTERNAL_URL=base,GOTRUE_DB_DRIVER="postgres",GOTRUE_DB_DATABASE_URL=f"postgres://supabase_auth_admin:{pw}@{host}:5432/postgres?sslmode=disable",GOTRUE_SITE_URL=base,GOTRUE_JWT_SECRET=jwt,GOTRUE_JWT_AUD="authenticated",GOTRUE_JWT_DEFAULT_GROUP_NAME="authenticated",GOTRUE_EXTERNAL_EMAIL_ENABLED="true",GOTRUE_MAILER_AUTOCONFIRM="true"),[],NET)
    launch(label,"REST",rest,dict(PGRST_DB_URI=f"postgres://authenticator:{pw}@{host}:5432/postgres?sslmode=disable",PGRST_DB_SCHEMAS="public",PGRST_DB_ANON_ROLE="anon",PGRST_JWT_SECRET=jwt,PGRST_SERVER_HOST=host),[],NET)
    rt_id=launch(label,"REALTIME",rt,dict(PORT="4000",DB_HOST=host,DB_PORT="5432",DB_USER="supabase_admin",DB_PASSWORD=pw,DB_NAME="postgres",DB_AFTER_CONNECT_QUERY="SET search_path TO _realtime",DB_ENC_KEY=secrets.token_hex(8),API_JWT_SECRET=jwt,SECRET_KEY_BASE=secrets.token_hex(64),ERL_AFLAGS="-proto_dist inet_tcp",DNS_NODES="''",RLIMIT_NOFILE="10000",APP_NAME="realtime",SEED_SELF_HOST="true",RUN_JANITOR="false",SELF_HOST_TENANT_NAME="realtime-dev",DB_IP_VERSION="ipv4",METRICS_JWT_SECRET=secrets.token_hex(32)),[],NET)
    config={"_format_version":"2.1","services":[]}
    for prefix,port,suffix in [("auth",9999,"/"),("rest",3000,"/"),("realtime",4000,"/socket/")]:
        svc=dict(name=prefix,url=f"http://{host}:{port}{suffix}",routes=[dict(name=prefix,paths=[f"/{prefix}/v1/"],strip_path=True)])
        if prefix=="realtime":svc["url"]="http://realtime-dev.localhost:4000/socket/"
        config["services"].append(svc)
    launch(label,"KONG",kong,dict(KONG_DNS_HOSTSFILE="/tmp/hosts",KONG_DATABASE="off",KONG_DECLARATIVE_CONFIG="/tmp/pf.json",KONG_PROXY_LISTEN=host+":54321",KONG_ADMIN_LISTEN="off",KONG_DNS_ORDER="LAST,A,CNAME",PFCONFIG=json.dumps(config)),["sh","-ec",'echo "127.0.0.1 realtime-dev.localhost" >/tmp/hosts; printf "%s" "$PFCONFIG" >/tmp/pf.json; exec /docker-entrypoint.sh kong docker-start'],NET)
    import base64,hmac
    enc=lambda x:base64.urlsafe_b64encode(x).rstrip(b"=")
    body=enc(b'{"alg":"HS256","typ":"JWT"}')+b'.'+enc(json.dumps(dict(role="anon",iss="supabase",exp=int(time.time())+900)).encode())
    key=(body+b'.'+enc(hmac.digest(jwt.encode(),body,"sha256"))).decode()
    ready(lambda:nsrun(["python3",str(HERE/"smoke.py"),"health"],input=json.dumps({"key":key}).encode(),check=False).returncode==0)
    print("STEP_PF AUTH_READY")
    def rt_ready():
        require(docker("inspect","--format","{{.State.Running}}",rt_id)=="true")
        health=nsrun(["curl","-fsS","--max-time","2","-H","Host: realtime-dev.localhost","-K","-","http://127.0.0.1:4000/api/tenants/realtime-dev/health"],input=('header = "Authorization: Bearer '+key+'"\n').encode(),check=False)
        return health.returncode==0 and run(["docker","exec",db,"psql","-U","supabase_admin","-d","postgres","-Atc","select to_regclass('realtime.messages')"],check=False).stdout.strip()==b"realtime.messages"
    try:ready(rt_ready)
    except Exception:
        raw=run(["docker","logs","--tail","250",rt_id],check=False)
        for msg in ["password authentication failed","not found","does not exist","permission denied","invalid","migration","tenant","econnrefused","connection refused","timeout","encryption","seed","failed","cannot","unable","not available","enoent","nxdomain","killed","badarg","not set","not defined","not running","ssl","rlimit","error"]:
            if msg in (raw.stdout+raw.stderr).decode(errors="ignore").lower():print("DOCKER_HINT",msg)
        raise
    print("STEP_PF REALTIME_READY")
    require(len(docker("ps","-q","--filter","label="+label).split())==6)
    return key
def auth_rls(key):
    payload=nsout(["python3",str(HERE/"smoke.py"),"signup"],input=json.dumps({"key":key}).encode())
    identities=json.loads(payload)
    user=identities["a"]["id"]
    require(re.fullmatch(r"[0-9a-f-]{36}",user))
    import uuid
    require(str(uuid.UUID(user))==user)
    peer=str(uuid.UUID(identities["b"]["id"]))
    require(len({user,peer,identities["c"]["id"]})==3)
    walker=str(uuid.UUID(identities["c"]["id"]))
    sql=f"""create table public.pf_probe(id integer primary key, owner uuid not null);
alter table public.pf_probe enable row level security;
revoke all on public.pf_probe from public, anon, authenticated;
grant select on public.pf_probe to anon, authenticated;
create policy pf_read on public.pf_probe for select to authenticated using ((select auth.uid())=owner);
insert into public.pf_probe values(1,'{user}');
create policy pf_topic_read on realtime.messages for select to authenticated using ((select auth.uid())='{user}'::uuid and realtime.topic()='pf-smoke' and extension='broadcast');
create policy pf_topic_write on realtime.messages for insert to authenticated with check ((select auth.uid())='{user}'::uuid and realtime.topic()='pf-smoke' and extension='broadcast');
create policy peer_read on realtime.messages for select to authenticated using ((select auth.uid()) in ('{user}'::uuid,'{peer}'::uuid) and realtime.topic()='peer-test' and extension='broadcast');
create policy peer_write on realtime.messages for insert to authenticated with check ((select auth.uid()) in ('{user}'::uuid,'{peer}'::uuid) and realtime.topic()='peer-test' and extension='broadcast');
create policy ped_read on realtime.messages for select to authenticated using (
 extension='broadcast' and (
 ((select auth.uid())='{user}'::uuid and realtime.topic() in ('ped:synthetic001:monitor','ped:synthetic001:car','ped:synthetic001:ped')) or
 ((select auth.uid())='{peer}'::uuid and realtime.topic() in ('ped:synthetic001:monitor','ped:synthetic001:car')) or
 ((select auth.uid())='{walker}'::uuid and realtime.topic() in ('ped:synthetic001:monitor','ped:synthetic001:ped'))));
create policy ped_write on realtime.messages for insert to authenticated with check (
 extension='broadcast' and realtime.topic()=case (select auth.uid())
 when '{user}'::uuid then 'ped:synthetic001:monitor'
 when '{peer}'::uuid then 'ped:synthetic001:car'
 when '{walker}'::uuid then 'ped:synthetic001:ped' end);
notify pgrst, 'reload schema';"""
    require(re.fullmatch(r"[0-9a-f]{12,64}",db))
    run(["docker","exec","-i",db,"psql","-U","supabase_admin","-d","postgres","-v","ON_ERROR_STOP=1"],
          input=sql.encode())
    nsrun(["python3",str(HERE/"smoke.py"),"rls"],input=json.dumps({"key":key,**identities}).encode())
    time.sleep(4)
    for attempt in range(2):
        smoke=nsrun([shutil.which("node"),str(HERE/"ws.mjs")],input=json.dumps({"key":key,"token":identities["a"]["token"]}).encode(),timeout=15,check=False)
        for event in smoke.stdout.split():
            if event in (b"NO_WS",b"OPEN",b"SOCKET_ERROR",b"ACK",b"DENIED"):print("SMOKE",event.decode())
        if smoke.returncode==0:break
        time.sleep(3)
    require(smoke.returncode==0)
    time.sleep(3)
    app=Path(os.environ["RUNNER_TEMP"])/"ped-sdk"/"app.mjs"
    result=nsrun([shutil.which("node"),str(app)],input=json.dumps({"key":key,**identities}).encode(),timeout=45,check=False)
    for item in result.stdout.decode().splitlines():
        if re.fullmatch(r"JOIN|CONFIG|RESULT|INVALID|DISCONNECT|TRACE[0-9]{1,3}",item):print("APP",item)
    require(result.returncode==0 and result.stdout.split()==b"JOIN CONFIG RESULT INVALID DISCONNECT".split())

    time.sleep(4)
    result=nsrun(["/usr/bin/sudo","-n","-u",out(["id","-un"]),"env","HOME="+os.environ["HOME"],shutil.which("node"),str(app.with_name("browser.mjs"))],input=json.dumps({"key":key,**identities}).encode(),timeout=50,check=False)
    for item in result.stdout.decode().splitlines():
        if re.fullmatch(r"BROWSER|QRJOIN|GPSUI|NEWID|REPLAY|CLEANLOG|SOCKET|SOCKETERR|CSP|WSFAIL|NETFAIL|CONSOLE|OK|FRAME|STALE|CHANNEL|SETUP|EXPIRED|RUNNING|IDLE|ERR|PAGEERROR|TRACE[0-9]{1,3}",item):print("UI",item)
    require(result.returncode==0 and result.stdout.split()==b"BROWSER QRJOIN GPSUI NEWID REPLAY CLEANLOG".split())
    time.sleep(4)
    result=nsrun([shutil.which("node"),str(HERE/"peer.mjs")],input=json.dumps({"key":key,**identities}).encode(),timeout=65,check=False)
    for line in result.stdout.decode().splitlines():
        if re.fullmatch(r"TRACE[0-9]{1,3}|EXCESS|REJECTED|RESTRICTED",line):print("CHECK",line)
        if line in ("JOIN","DENIED","DUPLEX","OFFLINE","REJOIN","FRESH","FAULTS","ABRUPT","LATCH","RECOVER","REORDER","PEDACL","PEDWRITE","PEDCONFIG","PEDDATA"):print("PEER",line)
    require(result.returncode==0 and result.stdout.split()==b"JOIN DENIED DUPLEX OFFLINE REJOIN FRESH FAULTS ABRUPT LATCH RECOVER REORDER PEDACL PEDWRITE PEDCONFIG PEDDATA".split())

def main():
    global ROOT,NET,NSARGS,volumes
    phase="PF01"
    label="pf.run="+secrets.token_hex(16)
    volumes=set()
    anchor=None
    tested=False
    tmp=None
    def ids():
        return docker("ps","-aq","--no-trunc","--filter","label="+label).split()
    try:
        runner_gate()
        require(not os.getenv("DOCKER_HOST") and docker("context","show")=="default")
        require(docker("context","inspect","default","--format","{{.Endpoints.docker.Host}}")=="unix:///var/run/docker.sock")
        require(not ids())
        tmp=tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"])
        ROOT=Path(tmp.name)
        pins=prep()
        pg=next(iter(pins.values()))
        anchor=docker("create","--network=none","--pull=never","--label",label,"--cap-drop=ALL","--read-only","--entrypoint","/bin/sleep",pg,"1100")
        require(ids()==[anchor])
        docker("start",anchor)
        data=json.loads(docker("inspect",anchor))[0]
        volumes.update(m["Name"] for m in data["Mounts"] if m["Type"]=="volume")
        pid=data["State"]["Pid"]
        require(pid>1 and data["HostConfig"]["NetworkMode"]=="none")
        NET="container:"+anchor
        NSARGS=["sudo","-n","nsenter","-t",str(pid),"-n","--"]
        require([i["ifname"] for i in json.loads(nsout(["ip","-j","link"]))]==["lo"])
        require("3.6.0" in nsout([str(ROOT/"supabase-cli"),"--version"]))
        print("CLI_VERSION 3.6.0",docker("version","--format","{{.Server.Version}}"))
        report(phase,"PASS")
        phase="PF02"
        nsrun(["python3","-c",PACKETS])
        nsrun(["python3","-c",PROBE])
        probe(pg,False)
        report(phase,"PASS")
        phase="PF06"
        probe(pg,True)
        tested=False
        phase="PF03"
        stack(label,pins)
        phase="PF06"
        class PlannedStop(Exception):pass
        try:
            raise PlannedStop()
        except PlannedStop:
            for item in ids():
                if item!=anchor:docker("rm","-fv",item)
            require(ids()==[anchor] and not nsout(["ss","-H","-ltn"]))
            anchor_vols={m["Name"] for m in data["Mounts"] if m["Type"]=="volume"}
            require(not (volumes-anchor_vols).intersection(docker("volume","ls","-q").split()))
            print("STEP_PF ABORT_CLEAN")
        phase="PF03"
        key=stack(label,pins)
        report(phase,"PASS")
        phase="PF04"
        auth_rls(key)
        tested=True
        report(phase,"PASS")
    except Exception:
        import traceback
        print("GATE_LINES",*[f.lineno for f in traceback.extract_tb(sys.exc_info()[2]) if f.filename==__file__])
        report(phase,"FAIL")
    finally:
        try:
            if anchor:
                for item in ids():
                    if item!=anchor:docker("rm","-fv",item)
                require(ids()==[anchor])
                print("STEP_PF SERVICES_REMOVED")
                closed=not nsout(["ss","-H","-ltn"])
                docker("rm","-fv",anchor)
                require(closed and not ids() and not volumes.intersection(docker("volume","ls","-q").split()))
            if tmp:
                require(ROOT.parent==Path(os.environ["RUNNER_TEMP"]) and ROOT.name.startswith("tmp") and not ROOT.is_symlink())
                run(["sudo","-n","rm","-rf","--",ROOT])
                tmp.cleanup()
            print("STEP_PF CLEAN")
            if tested:report("PF06","PASS")
        except Exception:
            import traceback
            print("GATE_LINES",*[f.lineno for f in traceback.extract_tb(sys.exc_info()[2]) if f.filename==__file__])
            for item in ids():docker("rm","-fv",item)
            report("PF06","FAIL")
        for k,v in STATE.items():print(k,v)
    return 1 if any(v!="PASS" for v in STATE.values()) else 0
if __name__=="__main__":
    sys.exit(main())
