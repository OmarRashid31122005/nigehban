import sys; sys.path.insert(0,'.'); from af_lib import *; import json,struct,pandas as pd
d=pickle.load(open('out/af_deploy.pkl','rb')); P,b,K,h,hz=d['P'],d['b'],d['K'],d['h'],d['hz']
Gt=G(lo_,hi_,P['p'],P['c']); Eo=(pr(P)[:,None]*Gt).sum(1); rr=rdis(P); no=np.maximum(0,n-bgE); w0=1/(1+Eo/rr); keep=t<=D['tmax']-31
A=np.c_[LA,LO,Z,no*w0,Eo*w0][keep].astype('<f4')
c=pd.read_csv('data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',usecols=['time','latitude','longitude','depth','mag','type']); c=c[(c.type=='earthquake')&(c.mag>=4.95)]; tt=(pd.to_datetime(c.time,utc=True,format='ISO8601')-pd.Timestamp('2000-01-01',tz='UTC')).dt.total_seconds().values/86400; o=np.argsort(tt); c=c.iloc[o]; tt=tt[o]
Q=np.c_[np.round(c.latitude*100),np.round(c.longitude*100),np.floor(tt),np.round(c.mag*10)*100+np.minimum(99,np.round(c.depth.fillna(10)/8))].astype('<i2')
hd=json.dumps(dict(A=round(P['A'],4),al=round(P['al'],4),p=round(P['p'],4),c=round(P['c'],4),r0=round(P['r0'],4),r1=round(P['r1'],4),z=[0,35,70,150,300,700],dz=[round(float(v),4) for v in P['dz']],b=round(float(b),4),K=round(float(K),3),h=h,hz=hz,ur=round(float(P['ur']),4),sequences=len(A),quakes=len(Q),from_='2000-01-01',days=int(D['tmax']))).encode(); hd+=b' '*((4-len(hd)%4)%4)
open('../server/data/quakes.bin','wb').write(np.uint32(len(hd)).tobytes()+hd+A.tobytes()+Q.tobytes()); print(hd.decode(),len(A),len(Q)); print(Q[:3],A[:3])
# reference values so the JavaScript version can be checked against this one
S,T=loclearn(P,h,hz); ref=[]
rng=np.random.default_rng(4)
for i in rng.choice(np.where((t>8000)&(M>=5.95))[0],25,replace=False):
    q=R[i]; dd=hav(LA[i],LO[i],A[:,0],A[:,1]); w=1/(1+(dd/h)**2)**1.5*np.exp(-(np.log((Z[i]+20)/(A[:,2]+20)))**2/(2*hz*hz))*(dd<2500); ml=(P['ur']+(w*A[:,3]).sum())/(P['ur']+(w*A[:,4]).sum())
    mu=10**(P['A']+P['al']*(M[i]-6)+np.interp(Z[i],KN,P['dz']))*ml; r_=np.exp(P['r0']+P['r1']*(M[i]-6)); bg=float(BG[i]); o=[]
    for t0 in(0,1):
        a=min(tc[i],t0); n0=int(((q['am']>=4.95)&(q['dt']>a)&(q['dt']<=t0)).sum()); E0=G(a,t0,P['p'],P['c']) if t0>a else 0
        for mm in(5,6): f=10**(-b*(mm-5)); e=(r_+n0)/(r_+mu*E0)*mu*G(t0,t0+7,P['p'],P['c'])*(1+10*t0)**-K*f; o.append(round(float(1-np.exp(-bg*7*f)*((r_+n0)/(r_+n0+e))**(r_+n0)),6))
    ref.append(dict(mag=float(M[i]),depth=float(Z[i]),lat=float(LA[i]),lon=float(LO[i]),bg=bg,n1=int(((q['am']>=4.95)&(q['dt']>min(tc[i],1))&(q['dt']<=1)).sum()),local=round(float(ml),6),p=o))
json.dump(ref,open('../tests/aftershock-reference.json','w')); print(ref[0])
