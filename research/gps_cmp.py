# Real aircraft positions over Switzerland, simulated jammers and simulated faulty transponders. One poll every 6.25 minutes, one hour of memory (as in the app).
import pandas as pd,numpy as np,json
d=pd.read_pickle('out/air_switzerland.pkl'); t=(pd.to_datetime(d.timestamp).astype('datetime64[ms]').astype('int64')/1000).values; t=t-t.min(); la,lo=d.latitude.values,d.longitude.values; ac=pd.factorize(d.icao24)[0]; alt=d.altitude.fillna(0).values
K=np.cos(np.radians(46.8))*111.2; X=(lo-8.2)*K; Y=(la-46.8)*111.2; NA=ac.max()+1; P=375.0
snap=[]
for q in np.arange(0,t.max()-10,P):
    w=np.where((t>=q)&(t<q+10)&(alt>1000))[0]; u,ix=np.unique(ac[w],return_index=True); snap.append(w[ix])
print('polls',len(snap),'aircraft per poll',np.mean([len(s) for s in snap]))
RAD=np.array([15,25,40,60,90,130.])
def cells(x,y,a,b): # v2.0 rule, sticky bad per aircraft and cell
    k1=np.floor(46.8+y/111.2); k2=np.floor((8.2+x/K)/1.5); hit=[]
    for c in {(i,j) for i,j in zip(k1,k2)}:
        m=(k1==c[0])&(k2==c[1]); bad=len(set(a[m&b])); n=len(set(a[m]))
        if n<5: continue
        k=max(0,bad-1); pct=100*k/n; p=k/n; z=1.96; D=1+z*z/n; low=max(0,(p+z*z/(2*n)-z*np.sqrt(p*(1-p)/n+z*z/(4*n*n)))/D)*100
        if pct>10 and low>=5: hit.append((pct,(c[1]*1.5+.75-8.2)*K,(c[0]+.5-46.8)*111.2))
    return max(hit) if hit else None
def scan(x,y,a,b,own=True,q=.75,k=2.0,pr=.04):
    ua,ai=np.unique(a,return_inverse=True); nb=np.bincount(ai,b,minlength=len(ua)); n=np.bincount(ai,minlength=len(ua)); C=np.where(b)[0]
    if len(C)<2: return (0,0,0,0,0)
    cx=np.unique(np.round(np.c_[x[C],y[C]]/6)*6,axis=0); d2=(cx[:,None,0]-x)**2+(cx[:,None,1]-y)**2; best=(0,0,0,0,0)
    for r in RAD:
        I=(d2<r*r).astype(float); M=np.zeros((len(ua),len(x))); M[ai,np.arange(len(x))]=1
        ni=I@M.T; bi=(I*b)@M.T; no=n-ni; bo=nb-bi; p0=np.clip((bo+pr*k)/(no+k),.01,.97) if own else np.full_like(ni,pr)
        f=np.divide(bi,ni,out=np.zeros_like(bi),where=ni>0); llr=np.where(ni>0,f*np.log(q/p0)+(1-f)*np.log((1-q)/(1-p0)),0); s=llr.sum(1); j=s.argmax()
        if s[j]>best[0]: best=(s[j],cx[j,0],cx[j,1],r,int((ni[j]>0).sum()))
    return best
def world(rng,jam=None,chronic=.03,glitch=.004,power=.85):
    i0=rng.integers(0,len(snap)-10); ch=rng.random(NA)<chronic; xs,ys,as_,bs=[],[],[],[]
    for s in snap[i0:i0+10]:
        x,y,a=X[s],Y[s],ac[s]; b=ch[a]&(rng.random(len(a))<.95)|(rng.random(len(a))<glitch)
        if jam: dd=np.hypot(x-jam[0],y-jam[1]); b=b|((dd<jam[2])&(rng.random(len(a))<power))
        xs.append(x);ys.append(y);as_.append(a);bs.append(b)
    return map(np.concatenate,(xs,ys,as_,bs))
if __name__=='__main__':
    for chronic in(.03,.08):
        rng=np.random.default_rng(5); N=1500; fa=0; s1=[];s2=[]
        for _ in range(N):
            x,y,a,b=world(rng,chronic=chronic); 
            if len(x)<20: continue
            fa+=cells(x,y,a,b) is not None; s1.append(scan(x,y,a,b)[0]); s2.append(scan(x,y,a,b,own=False)[0])
        s1,s2=np.array(s1),np.array(s2); th=np.quantile(s1,.998); th2=np.quantile(s2,.998); print(f'chronic faulty {chronic}: v2.0 false alarm in {fa/len(s1):.4f} of quiet hours; scan 99.8% threshold own-baseline {th:.1f}, plain {th2:.1f}; max {s1.max():.1f}')
        for R in(20,35,60,100):
            res=[];n=0
            for _ in range(300):
                j=(rng.uniform(-110,110),rng.uniform(-60,60),R); x,y,a,b=world(rng,j,chronic=chronic); inside=len(set(a[np.hypot(x-j[0],y-j[1])<R]))
                if inside<4: continue
                n+=1; c=cells(x,y,a,b); s=scan(x,y,a,b); s0=scan(x,y,a,b,own=False); res.append((c is not None,np.hypot(c[1]-j[0],c[2]-j[1]) if c else np.nan,s[0]>max(th,9),np.hypot(s[1]-j[0],s[2]-j[1]) if s[0]>9 else np.nan,s0[0]>th2))
            r=np.array(res,float); print(f'  jammer radius {R:3d} km (n={n}): v2.0 found {r[:,0].mean():.2f} place error {np.nanmedian(r[:,1]):.0f} km | new scan found {r[:,2].mean():.2f} place error {np.nanmedian(r[:,3]):.0f} km | scan without own baseline {r[:,4].mean():.2f}')
