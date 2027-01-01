import pandas as pd,numpy as np,json,re,pickle,sys
from scipy.spatial import cKDTree
from scipy.special import erf
from sklearn.metrics import roc_auc_score,average_precision_score
ev=pd.read_pickle('out/loss.pkl'); ev=ev[~((ev.tsu)&(ev.tot>1.5*np.maximum(ev.deaths,1))&(ev.tot>50))].reset_index(drop=True)
C=pd.read_csv('out/cities_all.csv',keep_default_na=False); C=C[~C.fc.isin(['PPLX','PPLH','PPLQ','PPLW'])].sort_values('pop',ascending=False).reset_index(drop=True); print('places',len(C))
xyz=lambda la,lo: np.c_[np.cos(np.radians(la))*np.cos(np.radians(lo)),np.cos(np.radians(la))*np.sin(np.radians(lo)),np.sin(np.radians(la))]*6371
X=xyz(C.lat.values,C.lon.values); T=cKDTree(X)
# same de-duplication rule as the app
cnt=C['pop'].values.astype(float).copy(); done=np.zeros(len(C),bool)
for i in range(len(C)):
    if C['pop'][i]<300000: break
    if done[i]: continue
    r=np.sqrt(C['pop'][i]/10000/np.pi)
    for j in T.query_ball_point(X[i],r):
        if j!=i and not done[j] and C.cc[j]==C.cc[i] and C['pop'][j]<C['pop'][i]/5: cnt[j]=0; done[j]=True
nat={x['c']:x['pop'] for x in json.load(open('../server/data/countries.json'))}
s15=C.assign(k=np.where(C['pop']>=15000,cnt,0)).groupby('cc').k.sum(); s1=pd.Series(cnt).groupby(C.cc).sum()
sc15=C.cc.map(lambda c: np.clip(nat.get(c,0)/max(s15.get(c,1),1),1,6)).values; sc1=C.cc.map(lambda c: np.clip(nat.get(c,0)/max(s1.get(c,1),1),1,6)).values
print('rural factor from towns 1000+:',{c:round(float(nat[c]/s1[c]),2) for c in('PK','IN','ID','IR','US','JP','HT','NP','AF','CN','TR')},' from 15000+:',{c:round(float(nat[c]/s15[c]),2) for c in('PK','IN','IR','JP','NP','AF')})
th={};x=open('data/pypi/pager/esi_utils_pager-1.1.19/src/esi_utils_pager/data/fatality.xml').read()
for m in re.finditer(r'<model ccode="(\w+)" theta="([\d.]+)" fform="lognormal" beta="([\d.]+)"[^>]*?gnormvalue="([\d.]+)"',x): th[m[1]]=(float(m[2]),float(m[3]),float(m[4]))
print(len(th),'countries',{k:th[k] for k in('PK','IR','JP','US','ID','CN','HT') if k in th})
TH=np.array([th.get(c,(16,.15,1.8))[0] for c in C.cc]); BE=np.array([th.get(c,(16,.15,1.8))[1] for c in C.cc])
Phi=lambda v: .5*(1+erf(v/np.sqrt(2)))
def I(m,d,z,near=0):
    r=np.hypot(d,max(1,z)); rm=-.209+2.042*np.exp(m-5); v=2.085+1.428*m-1.402*np.log(np.sqrt(r*r+rm*rm)); v=np.where(r>50,v+.078*np.log(r/50),v); return v+near/(1+(r/60)**2)
q=xyz(ev.latitude.values,ev.longitude.values); rad=np.minimum(400,30*10**(.38*(ev.mag.values-5))); NB=T.query_ball_point(q,rad)
NBS=[np.array(k,int) for k in NB]; DS=[2*6371*np.arcsin(np.minimum(1,np.linalg.norm(X[k]-q[i],axis=1)/12742)) if len(k) else np.zeros(0) for i,k in enumerate(NBS)]
gh=np.polynomial.hermite_e.hermegauss(9); gw=gh[1]/gh[1].sum()
def run(minpop=15000,scale=None,sig=0,near=0,vs=0):
    D=np.zeros(len(ev)); use=C['pop'].values>=minpop; ex=np.zeros((len(ev),3)); mx=np.zeros(len(ev))
    for i in range(len(ev)):
        k=NBS[i]; 
        if not len(k): continue
        u=use[k]; k=k[u]; 
        if not len(k): continue
        v=I(ev.mag.values[i],DS[i][u],ev.depth.values[i],near)+vs; p=cnt[k]*(scale[k] if scale is not None else 1); mx[i]=v.max()
        for j,t in enumerate((4.5,5.5,6.5)): ex[i,j]=p[v>=t].sum()
        rate=0
        for a,w in(zip(gh[0],gw) if sig else((0,1),)): s=np.clip(v+a*sig,1,10); rate=rate+w*np.where(s>=4.5,Phi(np.log(np.maximum(s,1)/TH[k])/BE[k]),0)
        D[i]=(p*rate).sum()
    return D,ex,mx
if __name__=='__main__':
    yr=pd.to_datetime(ev.time,utc=True,format='ISO8601').dt.year.values; tr=yr<=2011; dth=ev.deaths.values
    def show(nm,s,ix):
        o=[]
        for t in(1,10,100): y=dth[ix]>=t; o.append(f'{roc_auc_score(y,s[ix]):.3f}/{average_precision_score(y,s[ix]):.3f}')
        k=ix&(dth>=10); l=np.log10(np.maximum(s,.01))-np.log10(np.maximum(dth,1)); print(f'  {nm:46s} AUC/AP for >=1,>=10,>=100 deaths: '+' '.join(o)+(f'   log10 error at 10+ deaths: bias {l[k].mean():+.2f} rms {np.sqrt((l[k]**2).mean()):.2f}' if s.max()>100 else ''))
    print('train 2000-2011',tr.sum(),'deadly',(dth[tr]>0).sum(),(dth[tr]>=10).sum(),(dth[tr]>=100).sum()); M=ev.mag.values
    show('magnitude alone',M,tr); D0,e0,m0=run(15000)
    sev=np.clip((M-4.5)*9,0,30)+np.where(m0>=4,np.clip((m0-4)*9,0,36),0)+np.where(e0[:,1]>0,np.clip((np.log10(np.maximum(e0[:,1],1))-4)*9,0,22),0); show('v2.0 severity score',sev,tr)
    show('PAGER rates, cities 15k, median shaking',D0,tr)
    for mp,sc,nm in((15000,sc15,'cities 15k x rural factor'),(1000,None,'towns 1k'),(1000,sc1,'towns 1k x rural factor'),(0,sc1,'all places x rural factor')):
        for sig in(0,.7): show(f'{nm}, spread {sig}',run(mp,sc,sig)[0],tr)
    for sig in(.5,.7,.9):
        for near in(0,.7,1.2): show(f'towns 1k x rural, spread {sig}, near-field +{near}',run(1000,sc1,sig,near)[0],tr)
