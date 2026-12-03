"""Store finished videos in Nextcloud and get a link to embed them (Moodle, Quarto, HTML).

Usage (always with python3 -I):
  python3 -I nextcloud.py login [--server URL]
  python3 -I nextcloud.py check
  python3 -I nextcloud.py upload VIDEO.mp4 --dir KURS/SLUG [--expire YYYY-MM-DD] [--no-share] [--note storyboard.md]

- login: one-time. Starts Nextcloud's Login Flow v2: the browser opens, the lecturer signs in and grants access,
  Nextcloud issues an app password. It goes straight into the macOS keychain (service thws-video-nextcloud) and is
  never printed. Server and login name go to ~/.config/thws-video/nextcloud.json, together with the base folder
  ("folder", default Lehrvideos). Revoke any time in Nextcloud under Settings > Security.
- check: tests the connection and shows the quota.
- upload: creates <folder>/<--dir>/ if needed, uploads the file (same name overwrites), then creates a read-only
  public link, or reuses the existing one, and prints the direct link. It ends in /download/<file>.mp4, so Moodle
  shows its video player for it; in HTML or Quarto use it as <video data-external="1" src=...> (data-external stops self-contained builds from embedding the MP4). --expire sets an end date for a new
  link, --note appends the links to a file (e.g. the storyboard).

The app password opens the whole Nextcloud account; this script only ever touches <folder>. Never put the config
or links with tokens into a public repo. Needs only the Python standard library and macOS `security`.
"""
import base64, json, mimetypes, pathlib, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

CONF = pathlib.Path.home() / ".config/thws-video/nextcloud.json"
SERVICE = "thws-video-nextcloud"
UA = "Claude video-builder"
DEFAULT_SERVER = "https://cloud.thws.de"
OCS = {"OCS-APIRequest": "true", "Accept": "application/json"}


def arg(flag, default=None):
    if flag in sys.argv:
        i = sys.argv.index(flag); v = sys.argv[i + 1]; del sys.argv[i:i + 2]; return v
    return default


def flag(name):
    if name in sys.argv:
        sys.argv.remove(name); return True
    return False


def call(method, url, data=None, headers=None, auth=None, ok=()):
    """HTTP request; 2xx and the codes in ok are returned as (status, body), anything else ends the script."""
    h = {"User-Agent": UA, **(headers or {})}
    if auth:
        h["Authorization"] = "Basic " + base64.b64encode(f"{auth[0]}:{auth[1]}".encode()).decode()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=data, method=method, headers=h), timeout=900) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        body = e.read()
        if e.code in ok:
            return e.code, body
        sys.exit(f"{method} {url.split('?')[0]} -> HTTP {e.code}: {body[:400].decode(errors='replace')}")


def q(path):
    return urllib.parse.quote(path)


def creds():
    if not CONF.exists():
        sys.exit("not signed in yet: run  python3 -I nextcloud.py login")
    c = json.loads(CONF.read_text())
    pw = subprocess.run(["security", "find-generic-password", "-s", SERVICE, "-a", c["user"], "-w"],
                        capture_output=True, text=True)
    if pw.returncode:
        sys.exit("app password not found in the keychain: run  python3 -I nextcloud.py login")
    c.setdefault("folder", "Lehrvideos")
    return c, (c["user"], pw.stdout.strip())


def dav(c, path=""):
    return f"{c['server']}/remote.php/dav/files/{q(c['user'])}/{q(path.lstrip('/'))}"


def login():
    server = arg("--server", DEFAULT_SERVER).rstrip("/")
    _, body = call("POST", server + "/index.php/login/v2")
    flow = json.loads(body)
    print("Browser opens: sign in to Nextcloud and grant access. Waiting up to 15 minutes ...", flush=True)
    subprocess.run(["open", flow["login"]])
    token = urllib.parse.urlencode({"token": flow["poll"]["token"]}).encode()
    deadline = time.time() + 900
    while True:
        time.sleep(3)
        st, body = call("POST", flow["poll"]["endpoint"], data=token, ok=(404,))
        if st == 200:
            break
        if time.time() > deadline:
            sys.exit("timed out, nothing stored")
    res = json.loads(body)
    user, pw = res["loginName"], res["appPassword"]
    # via stdin, so the password never shows up in the process list
    cmd = f'add-generic-password -U -s {SERVICE} -a "{user}" -l "Nextcloud ({UA})" -w "{pw}"\n'
    p = subprocess.run(["security", "-i"], input=cmd, capture_output=True, text=True)
    check = subprocess.run(["security", "find-generic-password", "-s", SERVICE, "-a", user], capture_output=True)
    if p.returncode or check.returncode:
        sys.exit("could not store the app password in the keychain")
    conf = json.loads(CONF.read_text()) if CONF.exists() else {}
    conf.update(server=res["server"].rstrip("/"), user=user)
    conf.setdefault("folder", "Lehrvideos")
    CONF.parent.mkdir(parents=True, exist_ok=True)
    CONF.write_text(json.dumps(conf, indent=2) + "\n")
    print(f"signed in as {user}; app password in keychain ({SERVICE}); config {CONF}")


def check():
    c, auth = creds()
    body = ('<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:quota-used-bytes/>'
            '<d:quota-available-bytes/></d:prop></d:propfind>').encode()
    _, res = call("PROPFIND", dav(c), data=body, headers={"Depth": "0", "Content-Type": "application/xml"}, auth=auth)
    ns = {"d": "DAV:"}
    root = ET.fromstring(res)
    used = int(root.findtext(".//d:quota-used-bytes", "0", ns) or 0)
    avail = int(root.findtext(".//d:quota-available-bytes", "-1", ns) or -1)
    free = f"{avail / 1e9:.1f} GB free" if avail >= 0 else "no quota"
    st, _ = call("PROPFIND", dav(c, c["folder"]), headers={"Depth": "0"}, auth=auth, ok=(404,))
    print(f"{c['server']} as {c['user']}: {used / 1e9:.2f} GB used, {free}; "
          f"folder '{c['folder']}' {'exists' if st == 207 else 'will be created on first upload'}")


def share(c, auth, remote, expire):
    api = c["server"] + "/ocs/v2.php/apps/files_sharing/api/v1/shares"
    st, body = call("GET", api + "?" + urllib.parse.urlencode({"path": remote, "reshares": "false"}),
                    headers=OCS, auth=auth, ok=(404,))
    existing = json.loads(body)["ocs"]["data"] if st == 200 else []
    link = next((s for s in existing if int(s.get("share_type", -1)) == 3), None)
    if link:
        return link, False
    form = {"path": remote, "shareType": 3, "permissions": 1}
    if expire:
        form["expireDate"] = expire
    st, body = call("POST", api, data=urllib.parse.urlencode(form).encode(),
                    headers={**OCS, "Content-Type": "application/x-www-form-urlencoded"}, auth=auth, ok=(400, 403, 404))
    j = json.loads(body)["ocs"]
    if st != 200:
        sys.exit(f"public link refused ({st}): {j['meta'].get('message')}")
    return j["data"], True


def upload():
    sub = arg("--dir", "")
    expire = arg("--expire")
    note = arg("--note")
    no_share = flag("--no-share")
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src = pathlib.Path(sys.argv[2])
    c, auth = creds()
    cur = ""
    for part in [p for p in f"{c['folder']}/{sub}".split("/") if p]:
        cur += "/" + part
        call("MKCOL", dav(c, cur), auth=auth, ok=(405,))  # 405 = exists
    remote = f"{cur}/{src.name}"
    size = src.stat().st_size
    ctype = mimetypes.guess_type(src.name)[0] or "application/octet-stream"
    t0 = time.time()
    with open(src, "rb") as f:
        call("PUT", dav(c, remote), data=f, headers={"Content-Length": str(size), "Content-Type": ctype}, auth=auth)
    print(f"uploaded {size / 1e6:.1f} MB in {time.time() - t0:.0f} s -> {remote}")
    if no_share:
        return
    link, new = share(c, auth, remote, expire)
    url = link["url"]
    direct = f"{url}/download/{q(src.name)}"
    exp = link.get("expiration") or "none"
    print(f"{'new' if new else 'existing'} public link (read-only, expires: {exp})")
    print(f"  share page : {url}")
    print(f"  direct link: {direct}")
    print(f'  HTML/Quarto: <video data-external="1" controls preload="metadata" style="width:100%" src="{direct}"></video>')
    if note:
        with open(note, "a") as f:
            f.write(f"\nNextcloud: `{remote}` · Link {url} · direkt {direct} · Ablauf {exp}\n")
        print(f"links appended to {note}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"login": login, "check": check, "upload": upload}.get(cmd, lambda: sys.exit(__doc__))()
