#!/usr/bin/env python3
"""Builds public/geo/* from public-domain sources (AWS terrarium tiles, NASA Blue Marble, Natural Earth).
usage: build-geo.py <raw-dir>   (raw-dir holds t/*.png, bm.jpg, ne_10m_*.json, roads.json)"""
import sys, json, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
RAW=sys.argv[1]; OUT='public/geo/'
Z=7;L0,L1,B0,B1=-125.5,-101.5,35.3,49.4
W,H=240.0,192.0
n=2**Z
merc=lambda lat:math.asinh(math.tan(math.radians(lat)))
M0,M1=merc(B0),merc(B1)
def P(lon,lat): return ((lon-L0)/(L1-L0)*W,(M1-merc(lat))/(M1-M0)*H)
tx=lambda lon:(lon+180)/360*n
ty=lambda m:(1-m/math.pi)/2*n
xs=range(int(tx(L0)),int(tx(L1))+1);ys=range(int(ty(M1)),int(ty(M0))+1)
mos=np.zeros((len(ys)*256,len(xs)*256),np.float32)
for j,y in enumerate(ys):
  for i,x in enumerate(xs):
    a=np.asarray(Image.open(f'{RAW}/t/{x}_{y}.png').convert('RGB')).astype(np.float32)
    mos[j*256:j*256+256,i*256:i*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
def sample(w,h):
  X=(tx(L0)+(np.arange(w)+.5)/w*(tx(L1)-tx(L0))-xs[0])*256-.5
  Y=(ty(M1)+(np.arange(h)+.5)/h*(ty(M0)-ty(M1))-ys[0])*256-.5
  yy,xx=np.meshgrid(Y,X,indexing='ij')
  return nd.map_coordinates(nd.gaussian_filter(mos,.6),[yy,xx],order=1,mode='nearest')
HW,HH=1200,960
ht=sample(HW,HH)
load=lambda f:json.load(open(f'{RAW}/{f}.json'))['features']
def lines(g):
  if not g: return []
  t=g['type']
  if t=='LineString': return [g['coordinates']]
  if t=='MultiLineString': return g['coordinates']
  if t=='Polygon': return g['coordinates'][:1]
  if t=='MultiPolygon': return [p[0] for p in g['coordinates']]
  return []
def clip(co,close=False):
  """project; split where it leaves bbox"""
  out=[];cur=[]
  for c in co:
    lon,lat=c[0],c[1]
    if close: lat=min(max(lat,B0-1),B1+1)
    if close or (L0-.3<lon<L1+.3 and B0-.3<lat<B1+.3):
      p=P(lon,lat); cur.append(p)
    else:
      if len(cur)>1: out.append(cur)
      cur=[]
  if len(cur)>1: out.append(cur)
  return out
def simp(p,e):
  if len(p)<3: return p
  a=np.array(p);d=a[-1]-a[0];L=np.hypot(*d)
  v=a-a[0]
  dist=np.abs(v[:,0]*d[1]-v[:,1]*d[0])/L if L>1e-9 else np.hypot(v[:,0],v[:,1])
  i=int(dist.argmax())
  if dist[i]<e: return [p[0],p[-1]]
  return simp(p[:i+1],e)[:-1]+simp(p[i:],e)
rnd=lambda p:[[round(x,2),round(y,2)] for x,y in p]
inb=lambda p:any(0<=x<=W and 0<=y<=H for x,y in p)
rivers=[]
for f,mx in (('ne_10m_rivers_lake_centerlines',8),('ne_10m_rivers_north_america',10)):
  for q in load(f):
    pr=q['properties'];sr=pr.get('scalerank') or 9
    if sr>mx or 'Canal' in (pr.get('featurecla') or ''): continue
    for l in lines(q['geometry']):
      for s in clip(l):
        s=simp(s,.05)
        if inb(s): rivers.append(dict(n=pr.get('name') or '',r=int(sr),p=rnd(s)))
lakes=[]
for f in ('ne_10m_lakes','ne_10m_lakes_north_america'):
  for q in load(f):
    pr=q['properties']
    for l in lines(q['geometry']):
      if not all(L0-1<c[0]<L1+1 and B0-1<c[1]<B1+1 for c in l): continue
      s=simp(clip(l,True)[0],.04)
      if len(s)>3 and inb(s): lakes.append(dict(n=pr.get('name') or '',p=rnd(s)))
roads=[]
for q in load('roads'):
  pr=q['properties']
  if pr.get('sov_a3')!='USA' : continue
  lvl=pr.get('level'); sr=pr.get('scalerank',9)
  if not(lvl=='Interstate' or (lvl=='Federal' and sr<=7)): continue
  for l in lines(q['geometry']):
    for s in clip(l):
      s=simp(s,.06)
      if inb(s): roads.append(dict(n=str(pr.get('name') or ''),k=0 if lvl=='Interstate' else 1,p=rnd(s)))
states=[]
for q in load('ne_10m_admin_1_states_provinces_lines'):
  if (q['properties'].get('adm0_a3') or q['properties'].get('ADM0_A3'))!='USA' : continue
  for l in lines(q['geometry']):
    for s in clip(l):
      s=simp(s,.05)
      if inb(s): states.append(rnd(s))
json.dump(dict(W=W,H=H,rivers=rivers,lakes=lakes,roads=roads,states=states),open(OUT+'geo.json','w'),separators=(',',':'))
print('rivers',len(rivers),'lakes',len(lakes),'roads',len(roads),'states',len(states))
# water mask
S=4
def mask(polys,w,h,wd=0):
  im=Image.new('L',(w*S if not wd else w,h*S if not wd else h),0);d=ImageDraw.Draw(im)
  kx=im.size[0]/W;ky=im.size[1]/H
  for p in polys:
    q=[(x*kx,y*ky) for x,y in p]
    (d.line(q,fill=255,width=wd) if wd else d.polygon(q,fill=255))
  return np.asarray(im.resize((w,h),Image.BOX if not wd else 0))
lab,_=nd.label(ht<=1.0)
ids=set(np.unique(lab[:,0]))-{0}
ocean=np.isin(lab,list(ids))
# Puget Sound / SF Bay: near-sea-level blobs touching or close to the ocean
lab2,k=nd.label(nd.binary_dilation(ht<=1.0,iterations=2)); ids2=set(np.unique(lab2[ocean]))-{0}
ocean=(np.isin(lab2,list(ids2))&(ht<=1.0))
bm=Image.open(f'{RAW}/bm.jpg').convert('RGB')
b=np.asarray(bm.resize((HW,HH),Image.LANCZOS)).astype(np.float32)
lk=mask([l['p'] for l in lakes],HW,HH)>127
wat=ocean|lk
sd=nd.distance_transform_edt(~wat)-nd.distance_transform_edt(wat)
Image.fromarray(np.clip(128+sd*8,0,255).astype(np.uint8)).save(OUT+'shore.png',optimize=True) # <128 = water
np.clip(ht+500,0,65535).astype('<u2').tofile(OUT+'height.bin')
# nav
NW,NH=480,384
h2=sample(NW,NH); 
hp=nd.zoom(ht,(NH/HH,NW/HW),order=1)
gy,gx=np.gradient(h2); slope=np.hypot(gx,gy)
rough=nd.maximum_filter(h2,5)-nd.minimum_filter(h2,5)
c=np.asarray(bm.resize((NW,NH),Image.LANCZOS)).astype(np.float32)
lum=c.mean(-1); green=(c[...,1]>=c[...,0]*1.02)&(lum<75)
nav=np.full((NH,NW),2,np.uint8)
lon=L0+(np.arange(NW)+.5)/NW*(L1-L0); lon=np.broadcast_to(lon,(NH,NW))
desert=(c[...,0]>c[...,1]*1.1)&(lum>70)
nav[desert]=3; nav[green]=4
nav[(rough>550)&(nav!=4)]=5
nav[rough>1100]=6
nav[(rough>1500)&(h2>2300)]=7
wm=nd.zoom(ocean.astype(np.float32),(NH/HH,NW/HW),order=1)>.5
lm=nd.zoom(lk.astype(np.float32),(NH/HH,NW/HW),order=1)>.5
nav[lm]=1; nav[wm]=0
rv=mask([r['p'] for r in rivers if r['r']<=7],NW,NH,1)>0
rd=mask([r['p'] for r in roads],NW,NH,2)>0
nav=nav|(rv.astype(np.uint8)*16)|(rd.astype(np.uint8)*32)
nav.tofile(OUT+'nav.bin')
print({i:int(((nav&15)==i).sum()) for i in range(8)},'h',ht.min(),ht.max())
# graded colour: lift, warm, keep detail; fill water with neutral so shader owns it
im=np.asarray(bm).astype(np.float32)/255
im=np.clip((im*1.75)**.86,0,1)
g=im.mean(-1,keepdims=True); im=np.clip(g+(im-g)*1.22,0,1)
im=im*np.array([1.02,1.0,.95])
Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).save(OUT+'color.jpg',quality=84,progressive=True)
# debug view
pal=np.array([[20,40,90],[60,120,200],[150,170,90],[210,180,120],[40,100,50],[150,130,90],[120,110,110],[250,250,250]],np.uint8)
d=pal[nav&15].copy(); d[(nav&16)>0]=[40,140,255]; d[(nav&32)>0]=[230,60,40]
Image.fromarray(d).resize((960,768),0).save(RAW+'/nav.png')
print('SLC',P(-111.89,40.76),'SEA',P(-122.33,47.61))
