"""Runs only inside the isolated namespace. Output is consumed by run.py."""
import json
import secrets
import sys
import time
import urllib.request
import urllib.error

BASE="http://127.0.0.1:54321"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
def req(path,key,token=None,data=None):
    assert path.startswith("/") and not path.startswith("//")
    headers={"apikey":key,"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    with opener.open(urllib.request.Request(BASE+path,headers=headers,
                     data=None if data is None else json.dumps(data).encode()),timeout=5) as r:
        return json.loads(r.read())
def main():
    d=json.load(sys.stdin);key=d["key"]
    if sys.argv[1]=="health":
        assert req("/auth/v1/health",key)
    elif sys.argv[1]=="signup":
        users={}
        for name in ("a","b","c"):
            payload=req("/auth/v1/signup",key,data={"email":f"{secrets.token_hex(8)}@example.invalid","password":secrets.token_urlsafe(24)})
            users[name]={"id":payload["user"]["id"],"token":payload["access_token"]}
            assert users[name]["token"]
        print(json.dumps(users))
    elif sys.argv[1]=="rls":
        for _ in range(10):
            try:
                assert req("/rest/v1/pf_probe?select=id",key,d["a"]["token"])==[{"id":1}]
                break
            except (urllib.error.HTTPError,AssertionError):
                time.sleep(1)
        else: raise RuntimeError()
        assert req("/rest/v1/pf_probe?select=id",key,d["b"]["token"])==[]
        assert req("/rest/v1/pf_probe?select=id",key)==[]
    else: raise RuntimeError()
if __name__=="__main__":
    try: main()
    except Exception: sys.exit(1)
