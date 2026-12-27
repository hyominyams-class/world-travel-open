import os,subprocess,sys
from capture import command
os.environ['ARCHITECTURE_SESSION']='architecture-capture'
command('open','http://localhost:5173/scenarios')
try:
 for weather in ['rain','night']:
  subprocess.run([sys.executable,'tools/architecture/capture.py','--base-url','http://localhost:5173','--lighting','C','--weather',weather,'--output','output/playwright/architecture-b4'],check=True)
 subprocess.run([sys.executable,'tools/architecture/capture.py','--base-url','http://localhost:5173','--lighting','C','--quality','high','--weather','clear','--output','output/playwright/architecture-b4-high'],check=True)
 subprocess.run([sys.executable,'tools/architecture/capture_district_details.py'],check=True)
finally:command('close')
