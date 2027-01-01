import re,numpy as np,json
from hz import med
P=np.load('out/people.npy'); TOP=83.6; NY,NX=P.shape
def at(la,lo): r=np.round((TOP-(la-.05))*10).astype(int); k=np.round((lo-.05+180)*10).astype(int)%NX; return r,k
off={'us7000j36j':[0,0,42057,1570340,156666,79110,35907,0,0,0],'us6000jllz':[0,0,10851891,239201537,22835195,13482204,6353548,1927782,746078,0]}
t=open('../data/pypi/pager/esi_utils_pager-1.1.19/notebooks/us7000j36j_grid.xml').read(); f=re.findall(r'<grid_field index="(\d+)" name="(\w+)"',t); s=re.search(r'<grid_specification ([^>]*)>',t).group(1); print(s[:300]); a=np.array(t[t.index('<grid_data>')+11:t.index('</grid_data>')].split(),float).reshape(-1,len(f)); c={n:int(i)-1 for i,n in f}; lo,la,m=a[:,c['LON']],a[:,c['LAT']],a[:,c['MMI']]
# people per ShakeMap cell = people grid cell shared over the ShakeMap points in it
r,k=at(la,lo); idx=r*NX+k; n=np.bincount(idx,minlength=NX*NY); pp=P.ravel()[idx]/np.maximum(n[idx],1); full=0.1/abs(np.diff(np.unique(lo))[0]); pp=P.ravel()[idx]/(full*full)
print('official      ',off['us7000j36j']); print('our people, their shaking',[int(pp[(m>=i-.5)&(m<i+.5)].sum()) for i in range(1,11)])
yy,xx=np.mgrid[0:NY,0:NX]; LA=TOP-yy/10+.05; LO=xx/10-180+.05
C=json.load(open('../../server/data/cities.json')); cl=np.array([[x[2],x[3],x[4]] for x in C],float)
def km(a,b,la,lo): x=np.sin(np.radians(la-a)/2)**2+np.cos(np.radians(a))*np.cos(np.radians(la))*np.sin(np.radians(lo-b)/2)**2; return 12742*np.arcsin(np.sqrt(x))
for e,(M,z,a0,b0) in {'us7000j36j':(7.6,105,-7.0586,130.009),'us6000jllz':(7.8,10,37.2256,37.0143)}.items():
    D=km(a0,b0,LA,LO); v=np.clip(med(M,D,z),1,10); dc=km(a0,b0,cl[:,0],cl[:,1]); vc=np.clip(med(M,dc,z),1,10); cum=lambda q:[int(sum(q[i:])) for i in range(5,8)]
    ours=[P[(v>=i-.5)&(v<i+.5)].sum() for i in range(1,11)]; city=[cl[(vc>=i-.5)&(vc<i+.5),2].sum() for i in range(1,11)]; print(e,'people at VI+, VII+, VIII+: official',cum(off[e]),'| new grid + our shaking',cum(ours),'| old city list',cum(city))
