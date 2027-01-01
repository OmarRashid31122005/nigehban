# What is this ship doing? Step 1: every labelled track (Global Fishing Watch, CC BY 4.0) at one point per 5 minutes, features from the past only.
import numpy as np, glob, os, pickle
R=6371.; rows=[]; G=[]; src=[]
def feats(t,la,lo,sp,co):
    n=len(t); F=np.full((n,17),np.nan,np.float32); x=np.radians(lo)*np.cos(np.radians(la.mean()))*R; y=np.radians(la)*R; cs,sn=np.cos(np.radians(co)),np.sin(np.radians(co)); dc=np.abs((np.diff(co,prepend=co[0])+180)%360-180)
    step=np.hypot(np.diff(x,prepend=x[0]),np.diff(y,prepend=y[0])); a1=np.searchsorted(t,t-3600); a3=np.searchsorted(t,t-10800); cS=np.r_[0,np.cumsum(sp)]; cQ=np.r_[0,np.cumsum(sp*sp)]; cC=np.r_[0,np.cumsum(cs)]; cN=np.r_[0,np.cumsum(sn)]; cD=np.r_[0,np.cumsum(step)]; cT=np.r_[0,np.cumsum(dc)]; slow=((sp>.7)&(sp<6)).astype(float); cW=np.r_[0,np.cumsum(slow)]; stop=(sp<=.7).astype(float); cX=np.r_[0,np.cumsum(stop)]
    i=np.arange(n)
    for k,a in ((0,a1),(1,a3)):
        m=i-a+1; ms=(cS[i+1]-cS[a])/m; F[:,0+k]=ms; F[:,2+k]=np.sqrt(np.maximum(0,(cQ[i+1]-cQ[a])/m-ms*ms)); F[:,4+k]=np.hypot(cC[i+1]-cC[a],cN[i+1]-cN[a])/m; path=cD[i+1]-cD[a+1]; net=np.hypot(x[i]-x[a],y[i]-y[a]); F[:,6+k]=np.where(path>.3,net/np.maximum(path,.3),1); F[:,8+k]=(cT[i+1]-cT[a+1])/np.maximum(1,m-1); F[:,10+k]=(cW[i+1]-cW[a])/m; F[:,12+k]=(cX[i+1]-cX[a])/m
    F[:,14]=sp; F[:,15]=i-a1+1; F[:,16]=(t-t[a3])/3600; return F
for f in sorted(glob.glob('../data/g2/training-data/data/labeled/*.npz')):
    d=np.load(f)['x']; nm=os.path.basename(f).split('.')[0]; s=nm.split('_')[0]; gear=next((g for g in ('Drifting_longlines','Fixed_gear','Pole_and_line','Purse_seines','Trawlers','Trollers') if g in nm),'Unknown')
    for m in np.unique(d['mmsi']):
        x=d[d['mmsi']==m]; o=np.argsort(x['timestamp'],kind='stable'); x=x[o]; t=x['timestamp']; b=(t//300).astype(np.int64); u,i=np.unique(b,return_index=True); x=x[i]; t=x['timestamp']; ok=np.isfinite(x['lat'])&np.isfinite(x['speed'])&np.isfinite(x['course'])&(np.abs(x['lat'])<80); x=x[ok]; t=t[ok]
        if len(t)<12: continue
        cut=np.r_[0,np.where(np.diff(t)>5400)[0]+1,len(t)] # a gap of 90 minutes starts a new track
        for a,e in zip(cut,cut[1:]):
            if e-a<8: continue
            z=x[a:e]; F=feats(t[a:e],z['lat'],z['lon'],np.clip(z['speed'],0,40),z['course']); y=(z['is_fishing']>.5).astype(int); k=(F[:,15]>=5)&(F[:,16]>=.75); rows.append(np.c_[F[k],y[k],t[a:e][k],z['lat'][k],z['lon'][k],z['distance_from_shore'][k]/1000]); G+= [m]*k.sum(); src+=[(s,gear)]*k.sum()
A=np.vstack(rows).astype(np.float64); print(A.shape,'ships',len(set(G)),'fishing share',A[:,17].mean()); pickle.dump((A,np.array(G),np.array([a for a,b in src]),np.array([b for a,b in src])),open('out/fish.pkl','wb'))
