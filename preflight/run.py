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
BRANCH = "refs/heads/ci/ephemeral-supabase-run-20261216-06"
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
def main():
    global ROOT
    try:
        runner_gate()
        require(not os.getenv("DOCKER_HOST") and docker("context","show")=="default")
        require(docker("context","inspect","default","--format","{{.Endpoints.docker.Host}}")=="unix:///var/run/docker.sock")
        with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
            ROOT=Path(tmp)
            pins=prep()
            pin=pins["supabase/postgres:17.12.0.006"]
            probe(pin,False)
            probe(pin,True)
        print("STANDARD_DOCKER_PROBE PASS")
        return 0
    except Exception:
        import traceback
        print("GATE_LINES",*[f.lineno for f in traceback.extract_tb(sys.exc_info()[2]) if f.filename==__file__])
        print("STANDARD_DOCKER_PROBE FAIL")
        return 1

if __name__=="__main__":
    sys.exit(main())
