"""Manage only this checkout's initialized Convex local backend, with loopback binding."""
import json,os,signal,subprocess,sys,time
from pathlib import Path
from urllib.request import urlopen
ROOT=Path(__file__).resolve().parent.parent
BACKUP=ROOT/'backup'
CONFIG=BACKUP/'convex-local-runtime.json'
PID=BACKUP/'convex.pid'
def matching():
 result=[]
 for p in Path('/proc').glob('[0-9]*/comm'):
  try:
   if p.read_text().strip()=='convex-local-ba' and p.parent.joinpath('cwd').resolve()==ROOT:
    result.append(p.parent)
  except OSError: pass
 return result
def capture():
 matches=matching()
 if len(matches)!=1:raise SystemExit('Start this project with convex dev, then capture the one local backend.')
 p=matches[0];args=p.joinpath('cmdline').read_bytes().decode().strip('\0').split('\0');args[0]=str(p.joinpath('exe').resolve())
 if '--interface' not in args:args+=['--interface','127.0.0.1']
 else:args[args.index('--interface')+1]='127.0.0.1'
 BACKUP.mkdir(exist_ok=True,mode=0o700)
 CONFIG.write_text(json.dumps({'argv':args,'cwd':str(ROOT)},indent=2));CONFIG.chmod(0o600)
 print('Captured local configuration privately.')
def start():
 if matching():print('Local Convex is already running.');return
 if not CONFIG.exists():raise SystemExit('Initialize and capture the local deployment first; see README.')
 cfg=json.loads(CONFIG.read_text())
 if Path(cfg['cwd'])!=ROOT:raise SystemExit('Configuration belongs to another checkout.')
 with open(BACKUP/'convex.log','ab',buffering=0) as log:
  os.chmod(BACKUP/'convex.log',0o600)
  proc=subprocess.Popen(cfg['argv'],cwd=ROOT,stdout=log,stderr=log,start_new_session=True)
 PID.write_text(str(proc.pid));PID.chmod(0o600)
 for _ in range(40):
  if proc.poll() is not None:raise SystemExit('Convex exited. See private backup/convex.log.')
  try:
   with urlopen('http://127.0.0.1:3210/version',timeout=1) as r:
    if r.status==200:print('Local Convex ready.');return
  except OSError:pass
  time.sleep(.5)
 raise SystemExit('Convex health did not confirm startup; inspect private log.')
def stop():
 if not PID.exists():raise SystemExit('No managed local PID; stop the original convex dev process from its terminal.')
 pid=int(PID.read_text())
 if Path('/proc')/str(pid) in matching():
  os.kill(pid,signal.SIGTERM)
  for _ in range(40):
   if Path('/proc')/str(pid) not in matching():break
   time.sleep(.25)
 else:print('Managed local Convex is already stopped.')
 PID.unlink(missing_ok=True)
 print('Local backend stopped; data retained.')
if __name__=='__main__':{'capture':capture,'start':start,'stop':stop}[sys.argv[1]]()
