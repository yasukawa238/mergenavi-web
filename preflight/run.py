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
BRANCH = "refs/heads/ci/ephemeral-supabase-run-20261216-05"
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

def nsrun(args, **kw):
    return run(["sudo","-n","ip","netns","exec",NS,"env","-i",
                "PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
                "HOME="+str(ROOT/"home"),"DOCKER_HOST=unix://"+str(ROOT/"docker.sock"),
                "SUPABASE_TELEMETRY_DISABLED=true",*args],cwd=ROOT,**kw)

def nsout(args,**kw):
    return nsrun(args,**kw).stdout.decode().strip()

def dk(*args, **kw):
    return nsout(["docker",*args],**kw)

def check_routes():
    for family in ("-4","-6"):
        require(not nsout(["ip",family,"route","show","default"]))
        require(not nsout(["ip",family,"route","show","table","all"]).splitlines()
                or all("default" not in x for x in nsout(["ip",family,"route","show","table","all"]).splitlines()))
    links=json.loads(nsout(["ip","-d","-j","link","show"]))
    require(all(x["ifname"]=="lo" or x.get("linkinfo",{}).get("info_kind") in ("bridge","veth") for x in links))
    # All physical network interfaces remain outside the isolated namespace.
    host_names={x["ifname"] for x in json.loads(out(["ip","-d","-j","link","show"]))}
    require(not (({x["ifname"] for x in links}-{"lo"}) & host_names))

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

def isolated_daemon(pins):
    global daemon, ns_created
    run(["sudo","-n","ip","netns","add",NS])
    ns_created=True
    run(["sudo","-n","ip","netns","exec",NS,"ip","link","set","lo","up"])
    check_routes()
    nsrun(["ip","link","add","pfbridge0","type","bridge"])
    nsrun(["ip","addr","add","172.31.250.1/24","dev","pfbridge0"])
    nsrun(["ip","link","set","pfbridge0","up"])
    (ROOT/"daemon.json").write_text(json.dumps({"features":{"containerd-snapshotter":False},"storage-driver":"overlay2","exec-opts":["native.cgroupdriver=cgroupfs"]}))
    print("CGROUP_V2",Path("/sys/fs/cgroup/cgroup.controllers").exists(),flush=True)
    daemon=sp.Popen(["sudo","-n","ip","netns","exec",NS,"env","-i",
                     "PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
                     "HOME="+str(ROOT/"home"),"unshare","--mount","--propagation","private",
                     "sh","-ec",'for d in /run/docker /run/containerd; do if test -d "$d"; then mount -t tmpfs tmpfs "$d"; fi; done; exec dockerd "$@"',"pf",
                     "--host=unix://"+str(ROOT/"docker.sock"),
                     "--data-root="+str(ROOT/"docker-data"),"--exec-root="+str(ROOT/"docker-exec"),
                     "--pidfile="+str(ROOT/"dockerd.pid"),"--bridge=pfbridge0",
                     "--config-file="+str(ROOT/"daemon.json"),"--ipv6=false","--ip=127.0.0.1",
                     "--userland-proxy=false"],stdout=sp.DEVNULL,stderr=open(ROOT/"daemon.log","wb"))
    for _ in range(30):
        if daemon.poll() is not None:
            log=(ROOT/"daemon.log").read_text(errors="replace").lower().strip().split("\n")[-1]
            for label in ["permission denied","address already in use","too long","invalid","failed to start containerd","bridge","iptables","apparmor","operation not permitted","no such file","timeout","network controller","storage driver","already exists","unknown flag","no space","context deadline exceeded","metadata","containerd","bolt","database","plugin","pid file","failed to dial","failed to create","failed to initialize","failed to load","failed to connect","default bridge","error while opening","network","libnetwork","socket","address","overlay","client","proxy","containerd.sock","grpc","snapshotter","conflict","mount","failed to start daemon","device or resource busy","error starting","file exists","cannot","unable","lock","cluster","buildkit","sandbox","runtime","cgroup","registry","controller","failed to open","devices cgroup","not mounted","isn't mounted","mountpoint","cgroup v2","cgroup2","memory cgroup","failed to find","devices controller","cgroup mount","mount path","cgroup driver","failed to mount","cgroup namespace"]:
                if label in log: print("DAEMON_HINT",label)
            raise GateError()
        if nsrun(["docker","info"],check=False,timeout=5).returncode==0:
            break
        time.sleep(1)
    else:
        raise GateError()
    require(dk("ps","-aq")=="")
    require(dk("volume","ls","-q")=="")
    check_routes()
    # Transfer only reviewed official images; no container runs in the outer daemon.
    p=sp.Popen(["docker","save",*pins],stdout=sp.PIPE,stderr=sp.DEVNULL)
    try:
        q=sp.run(["sudo","-n","ip","netns","exec",NS,"env","-i",
                "PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
                "DOCKER_HOST=unix://"+str(ROOT/"docker.sock"),"docker","load"],
                 stdin=p.stdout,stdout=sp.DEVNULL,stderr=sp.DEVNULL,timeout=210)
        require(q.returncode==0 and p.wait(timeout=20)==0)
    finally:
        p.stdout.close()
        if p.poll() is None:
            p.kill();p.wait()
    for image,pin in pins.items():
        require(dk("image","inspect","--format","{{.Id}}",image)==pin)
    version=nsout([str(ROOT/"supabase-cli"),"--version"])
    require("3.6.0" in version)
    for cmd,flag in [("start","--exclude"),("status","--output"),("stop","--no-backup")]:
        require(flag in nsout([str(ROOT/"supabase-cli"),cmd,"--help"]))
    print("CLI_VERSION 3.6.0",flush=True)

def network_probe(pins):
    check_routes()
    # No route to synthetic TEST-NET destinations; IPv6 is equally checked.
    code="""import socket
for family,addr in [(socket.AF_INET,('192.0.2.1',443)),(socket.AF_INET6,('2001:db8::1',443,0,0))]:
 s=socket.socket(family);s.settimeout(1)
 try: s.connect(addr)
 except OSError: pass
 else: raise SystemExit(1)
 finally: s.close()
s=socket.socket();s.bind(('127.0.0.1',0));s.listen();c=socket.create_connection(s.getsockname(),1);a,_=s.accept();c.close();a.close();s.close()
"""
    nsrun(["python3","-c",code])
    # Positive shell execution and blocked TCP/DNS probes in a container
    # on the isolated daemon's bridge, using the already loaded image ID.
    script="set -eu; command -v timeout >/dev/null; command -v getent >/dev/null; ! timeout 3 bash -c 'echo x >/dev/tcp/192.0.2.1/443'; ! timeout 3 bash -c 'echo x >/dev/tcp/2001:db8::1/443'; ! timeout 3 getent hosts pf-synthetic.invalid"
    nsrun(["docker","run","--rm","--pull=never","--network=bridge","--entrypoint","/bin/bash",
           pins["supabase/postgres:17.12.0.006"],"-c",script],timeout=25)
    check_routes()

def remove_resources():
    # Only the disconnected private daemon can be reached by dk().
    ids=dk("ps","-aq").split()
    if ids: dk("rm","-f",*ids)
    vs=dk("volume","ls","-q").split()
    if vs: dk("volume","rm",*vs)
    require(not dk("ps","-aq") and not dk("volume","ls","-q"))

def failure_cleanup_probe(pins):
    # Deliberate failure with inert container and empty volume, no app/schema.
    name="pf-cleanup-probe"
    dk("volume","create",name)
    dk("create","--pull=never","--name",name,"--network=none",
       "--entrypoint","/bin/true",pins["supabase/postgres:17.12.0.006"])
    try:
        raise GateError()
    except GateError:
        remove_resources()
    require(not dk("ps","-aq") and not dk("volume","ls","-q"))

def setup_stack(pins):
    (ROOT/"supabase").mkdir()
    shutil.copyfile(HERE/"config.toml",ROOT/"supabase"/"config.toml")
    exclude="storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor"
    helptext=nsout([str(ROOT/"supabase-cli"),"start","--help"])
    require(all(k in helptext for k in exclude.split(",")))
    nsrun([str(ROOT/"supabase-cli"),"start","--exclude",exclude],timeout=330)
    check_routes()
    ids=dk("ps","-q").splitlines()
    require(len(ids)==5)
    for item in json.loads(dk("inspect",*ids)):
        require(item["Image"] in pins.values())
        for bindings in item["NetworkSettings"]["Ports"].values():
            for bind in bindings or []:
                require(bind["HostIp"] in ("127.0.0.1","::1"))
    status=json.loads(nsout([str(ROOT/"supabase-cli"),"status","--output","json"]))
    require(status.get("API_URL")=="http://127.0.0.1:54321")
    key=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    require(isinstance(key,str) and len(key)>20)
    # All API requests run inside the network namespace; no proxy or redirect.
    nsrun(["python3",str(HERE/"smoke.py"),"health"],input=json.dumps({"key":key}).encode())
    return key

def auth_rls(key):
    payload=nsout(["python3",str(HERE/"smoke.py"),"signup"],input=json.dumps({"key":key}).encode())
    identities=json.loads(payload)
    user=identities["a"]["id"]
    require(re.fullmatch(r"[0-9a-f-]{36}",user))
    import uuid
    require(str(uuid.UUID(user))==user)
    sql=f"""create table public.pf_probe(id integer primary key, owner uuid not null);
alter table public.pf_probe enable row level security;
revoke all on public.pf_probe from public, anon, authenticated;
grant select on public.pf_probe to anon, authenticated;
create policy pf_read on public.pf_probe for select to authenticated using ((select auth.uid())=owner);
insert into public.pf_probe values(1,'{user}');
create policy pf_topic_read on realtime.messages for select to authenticated using ((select auth.uid())='{user}'::uuid and realtime.topic()='pf-smoke' and extension='broadcast');
create policy pf_topic_write on realtime.messages for insert to authenticated with check ((select auth.uid())='{user}'::uuid and realtime.topic()='pf-smoke' and extension='broadcast');
notify pgrst, 'reload schema';"""
    db=dk("ps","--filter","name=^/supabase_db_synthetic_pf$","--format","{{.ID}}")
    require(re.fullmatch(r"[0-9a-f]{12,64}",db))
    nsrun(["docker","exec","-i",db,"psql","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],
          input=sql.encode())
    nsrun(["python3",str(HERE/"smoke.py"),"rls"],input=json.dumps({"key":key,**identities}).encode())
    nsrun([shutil.which("node"),str(HERE/"ws.mjs")],input=json.dumps({"key":key,"token":identities["a"]["token"]}).encode(),timeout=15)

def cleanup():
    if not ns_created:
        return False
    clean=False
    try:
        if daemon and daemon.poll() is None:
            # Normal stop then inspect; failure path still removes only resources
            # in this daemon, not the runner's original Docker daemon.
            nsrun([str(ROOT/"supabase-cli"),"stop","--no-backup"],timeout=45,check=False)
            remove_resources()
            clean=True
            listening=nsout(["ss","-H","-ltn"])
            clean=clean and not re.search(r":5432[0123]\b",listening)
    except Exception:
        clean=False
    finally:
        try:
            # Terminate only the namespaces' own daemon and processes.
            pids=out(["sudo","-n","ip","netns","pids",NS]).split()
            for pid in pids:
                if pid.isdecimal(): run(["sudo","-n","kill","-TERM",pid],check=False)
            time.sleep(2)
            for pid in out(["sudo","-n","ip","netns","pids",NS]).split():
                if pid.isdecimal(): run(["sudo","-n","kill","-KILL",pid],check=False)
            run(["sudo","-n","ip","netns","delete",NS])
            clean=clean and NS not in out(["ip","netns","list"])
        except Exception:
            clean=False
    return clean

def main():
    global ROOT, daemon, ns_created
    daemon=None; ns_created=False; ROOT=None; failure_cleanup_ok=False
    phase="PF01"
    try:
        runner_gate()
        ROOT=Path(tempfile.mkdtemp(prefix="pf-",dir="/tmp"))
        (ROOT/"home").mkdir(mode=0o700)
        pins=prep()
        isolated_daemon(pins)
        report(phase,"PASS")
        phase="PF02";network_probe(pins);report(phase,"PASS")
        phase="PF06";failure_cleanup_probe(pins);failure_cleanup_ok=True
        phase="PF03";key=setup_stack(pins);report(phase,"PASS")
        phase="PF04";auth_rls(key);report(phase,"PASS")
        # Logs are restricted by construction: no subprocess output is echoed.
        # Full workflow-level log review remains external evidence.
        report("PF05","NOT_RUN")
    except (Exception,KeyboardInterrupt):
        import traceback
        print("GATE_LINES",*[f.lineno for f in traceback.extract_tb(sys.exc_info()[2]) if f.filename==__file__],flush=True)
        report(phase,"BLOCKED" if phase=="PF01" and ROOT is None else "FAIL")
    finally:
        removed=cleanup() if ns_created else False
        if ROOT:
            try:
                require(ROOT.parent==Path("/tmp") and re.fullmatch("pf-[a-z0-9_]{8}",ROOT.name))
                run(["sudo","-n","rm","-rf","--",ROOT])
                removed=removed and not ROOT.exists()
            except Exception:
                removed=False
        if ns_created: report("PF06","PASS" if removed and failure_cleanup_ok else "FAIL" if not removed else "NOT_RUN")
        print("NORMAL_CLEANUP", "confirmed" if removed else "unconfirmed",flush=True)
        for p,result in STATE.items():
            print(p,result,flush=True)
    return 0 if all(x=="PASS" for x in STATE.values()) else 1

if __name__=="__main__":
    signal.signal(signal.SIGTERM,lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))
    sys.exit(main())
