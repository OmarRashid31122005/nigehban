import pandas as pd,numpy as np
from collections import defaultdict
def segs(f):
    d=pd.read_pickle(f'out/air_{f}.pkl').sort_values(['icao24','timestamp']); t=pd.to_datetime(d.timestamp).astype('datetime64[ms]').astype('int64')/1000; d=d.assign(t=t).dropna(subset=['latitude','longitude','track','groundspeed']); out=[]
    for _,g in d.groupby('icao24'):
        br=np.where(np.diff(g.t.values)>30)[0]+1
        for s in np.split(np.arange(len(g)),br):
            if len(s)*np.median(np.diff(g.t.values[s])if len(s)>1 else [0])>300: out.append(g.iloc[s][['t','latitude','longitude','groundspeed','track']].values.astype(float))
    return out
KN=1.852/3600
def km(a,b): return np.hypot((a[:,0]-b[:,0])*111.2,(a[:,1]-b[:,1])*111.2*np.cos(np.radians(a[:,0])))
def step(la,lo,gs,tr,dt,w=0.0): # arc with turn rate w (deg/s)
    a=np.radians(tr); ww=np.radians(w); d=gs*KN
    with np.errstate(divide='ignore',invalid='ignore'):
        dn=np.where(np.abs(ww)>1e-4,d/ww*(np.sin(a+ww*dt)-np.sin(a)),d*dt*np.cos(a)); de=np.where(np.abs(ww)>1e-4,-d/ww*(np.cos(a+ww*dt)-np.cos(a)),d*dt*np.sin(a))
    return np.c_[la+dn/111.2,lo+de/(111.2*np.cos(np.radians(la)))]
rng=np.random.default_rng(0)
for f in('quickstart','switzerland'):
    S=segs(f); P=15; rows=defaultdict(list); trn=[]
    for g in S:
        t=g[:,0]; k0=np.arange(t[0]+60,t[-1]-65,20)
        for t0 in k0[::2]:
            i=np.searchsorted(t,t0); j=np.searchsorted(t,t0-P); j2=np.searchsorted(t,t0-2*P); 
            if abs(t[i]-t0)>6 or abs(t[j]-t0+P)>6 or i==j or j==j2: continue
            for h in(5,10,15,30,60):
                q=np.searchsorted(t,t[i]+h); 
                if q<len(t) and abs(t[q]-t[i]-h)<=5: rows[h].append(np.r_[g[i],g[j],g[j2],g[q]])
    print('==',f,'flights',len(S))
    for h,R in rows.items():
        R=np.array(R); a,b,b2,q=R[:,:5],R[:,5:10],R[:,10:15],R[:,15:]; dt=q[:,0]-a[:,0]; tr=q[:,1:3]; w=((a[:,4]-b[:,4]+540)%360-180)/(a[:,0]-b[:,0]); w2=((b[:,4]-b2[:,4]+540)%360-180)/(b[:,0]-b2[:,0]); turning=np.abs(((q[:,4]-a[:,4]+540)%360-180))>8
        acc=(a[:,3]-b[:,3])/(a[:,0]-b[:,0]); wm=np.clip(w,-3.5,3.5); damp=lambda w,tau: w*tau*(1-np.exp(-dt/tau))/dt
        C={'jump (now)':a[:,1:3],'straight line':step(a[:,1],a[:,2],a[:,3],a[:,4],dt),'straight + acceleration':step(a[:,1],a[:,2],a[:,3]+acc*dt/2,a[:,4],dt),'constant turn':step(a[:,1],a[:,2],a[:,3],a[:,4],dt,wm),
           'turn, damped 20 s':step(a[:,1],a[:,2],a[:,3],a[:,4],dt,damp(wm,20)),'turn, damped 40 s':step(a[:,1],a[:,2],a[:,3],a[:,4],dt,damp(wm,40)),'turn if two agree':step(a[:,1],a[:,2],a[:,3],a[:,4],dt,np.where(np.sign(w)*np.sign(w2)>0,np.where(np.abs(w)>.15,wm,0),0)),
           'agree + damped 40 + accel':step(a[:,1],a[:,2],a[:,3]+acc*dt/2,a[:,4],dt,damp(np.where((np.sign(w)*np.sign(w2)>=0)|(np.abs(w)>.6),np.where(np.abs(w)>.1,wm,0),0),40))}
        print(f' {h:2d} s ahead n={len(R)} turning {turning.mean():.2f} | '+' | '.join(f'{k} {km(tr,p).mean()*1000:.0f} m ({km(tr[turning],p[turning]).mean()*1000:.0f} in turns)' for k,p in C.items()))
