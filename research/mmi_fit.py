import sys; sys.path.insert(0,'.'); from loss_model import *
from scipy.optimize import minimize
import glob
O=ev[(ev.obsmmi>=3)].copy(); ii=O.index.values; print('events with an observed maximum intensity:',len(O)); Mo=O.mag.values; Zo=O.depth.fillna(10).values; ob=O.obsmmi.values
near=np.array([DS[i][C['pop'].values[NBS[i]]>=1000].min() if (C['pop'].values[NBS[i]]>=1000).any() else 999 for i in ii]); ok=near<200; print('with a town within 200 km',ok.sum())
def Ih(m,d,z): r=np.hypot(d,np.maximum(1,z)); rm=-.209+2.042*np.exp(m-5); v=2.085+1.428*m-1.402*np.log(np.sqrt(r*r+rm*rm)); return np.where(r>50,v+.078*np.log(np.maximum(r,50)/50),v)
# rupture version, averaged over unknown strike and position (Monte Carlo)
rng=np.random.default_rng(0)
def Ir(m,d,z,n=160):
    A=10**(-3.49+.91*m); W=min(np.sqrt(A),20/np.sin(np.radians(50))); Lr=A/W; dip=np.radians(rng.uniform(30,90,n)); st=rng.uniform(0,np.pi,n); fl=rng.uniform(0,1,n); fw=rng.uniform(.2,.8,n)
    s=np.linspace(0,1,25)[:,None,None]; w=np.linspace(0,1,9)[None,:,None]; al=(s-fl)*Lr; dn=(w-fw)*W; zz=np.maximum(.5,z+dn*np.sin(dip)); hx=dn*np.cos(dip); x=al*np.cos(st)-hx*np.sin(st); y=al*np.sin(st)+hx*np.cos(st)
    out=[]
    for dd in np.atleast_1d(d):
        R=np.sqrt(((x-dd)**2+y**2+zz**2)).min((0,1)); out.append((3.95+.913*m-1.107*np.log(np.sqrt(R*R+(1+.813*np.exp(m-5))**2))).mean())
    return np.array(out)
a=Ih(Mo[ok],near[ok],Zo[ok]); b_=np.array([Ir(m,d,z)[0] for m,d,z in zip(Mo[ok],near[ok],Zo[ok])]); o=ob[ok]
for nm,p in(('v2.0 hypocentral',a),('rupture, random strike',b_),('mean of both',(a+b_)/2)):
    e=o-p; print(f'{nm:26s} observed max minus model: mean {e.mean():+.2f} sd {e.std():.2f} corr {np.corrcoef(o,p)[0,1]:.3f}',' by size',[(lo,round(e[(Mo[ok]>=lo)&(Mo[ok]<lo+.7)].mean(),2),int(((Mo[ok]>=lo)&(Mo[ok]<lo+.7)).sum())) for lo in(5,5.7,6.4,7.1)],' by depth',[(f'{lo}-{hi}',round(e[(Zo[ok]>=lo)&(Zo[ok]<hi)].mean(),2),int(((Zo[ok]>=lo)&(Zo[ok]<hi)).sum())) for lo,hi in((0,15),(15,35),(35,70),(70,150),(150,700))])
print('ShakeMap check')
def hv(a,b,A,B):
    r=np.pi/180;x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b)*r/2)**2;return 12742*np.arcsin(np.sqrt(x))
for f in glob.glob('data/pypi/pager/esi_utils_pager-*/notebooks/*grid.xml')+glob.glob('data/pypi/pager/esi_utils_pager-*/test/data/northridge_grid.xml'):
    s=open(f).read(); h=s[:4000]; e=dict(re.findall(r'(\w+)="([^"]*)"',re.search(r'<event [^>]*>',h).group(0))); fld=re.findall(r'<grid_field index="(\d+)" name="(\w+)"',h); ix={n:int(i)-1 for i,n in fld}; d=np.array(s.split('<grid_data>')[1].split('</grid_data>')[0].split(),float).reshape(-1,len(fld)); m,z=float(e['magnitude']),float(e['depth']); D=hv(float(e['lat']),float(e['lon']),d[:,ix['LAT']],d[:,ix['LON']]); mm=d[:,ix['MMI']]
    dd=np.array([5,17,37,75,150,300]); sm=[mm[(D>=lo)&(D<hi)].mean() for lo,hi in((0,10),(10,25),(25,50),(50,100),(100,200),(200,400))]; print(e.get('event_description'),m,z,'\n  ShakeMap',np.round(sm,2),'\n  v2.0    ',np.round(Ih(m,dd,z),2),'\n  rupture ',np.round(Ir(m,dd,z,400),2))
np.savez('out/mmi.npz',M=Mo[ok],Z=Zo[ok],d=near[ok],o=o,a=a,b=b_)
