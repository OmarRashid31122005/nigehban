import numpy as np,pandas as pd
from scipy.stats import nbinom,poisson
d=pd.read_csv('data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',usecols=['time','latitude','longitude','mag','type']); d=d[d.type=='earthquake']; t=((pd.to_datetime(d.time,utc=True,format='ISO8601')-pd.Timestamp('2000-01-01',tz='UTC')).dt.total_seconds()/86400).values; o=np.argsort(t); t=t[o]; la=d.latitude.values[o]; lo=d.longitude.values[o]; m=d.mag.values[o]
r=np.pi/180
def hav(a,b,A,B): x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b)*r/2)**2; return 12742*np.arcsin(np.sqrt(np.minimum(1,x)))
rng=np.random.default_rng(0); rows=[]
for _ in range(500):
    k=rng.integers(len(t)); w=hav(la[k],lo[k],la,lo)<300; tt=t[w]
    for T in rng.uniform(3700,8700,6):
        past=np.histogram(tt,np.arange(T-30-3600,T-29.9,30))[0]; 
        if past.sum()<50: continue
        now=((tt>T-30)&(tt<=T)).sum(); nxt=((tt>T)&(tt<=T+30)).sum(); mu,v=past.mean(),past.var(ddof=1)
        pp=1-poisson.cdf(now-1,mu); 
        if v>mu*1.001: R=mu*mu/(v-mu); nb=1-nbinom.cdf(now-1,R,R/(R+mu)); 
        else: nb=pp
        # NB fitted by maximum likelihood on the past months
        L=np.logspace(-1.5,2,40); ll=[nbinom.logpmf(past,q,q/(q+mu)).sum() for q in L]; q=L[int(np.argmax(ll))]; ml=1-nbinom.cdf(now-1,q,q/(q+mu)); em=((past>=now).sum()+1)/(len(past)+1)
        rows.append((pp,nb,ml,em,now,mu))
R=np.array(rows); print('region-months',len(R))
for i,n in enumerate(('Poisson','negative binomial, moments (v2.0)','negative binomial, max likelihood','share of past months this active')): print(f'{n:40s} flagged at 1%: {100*(R[:,i]<.01).mean():.2f}%  at 5%: {100*(R[:,i]<.05).mean():.2f}%   when a burst >5x usual happened, flagged at 1%: {100*(R[(R[:,4]>5*R[:,5])&(R[:,4]>=5),i]<.01).mean():.0f}% of {((R[:,4]>5*R[:,5])&(R[:,4]>=5)).sum()}')
# ---- b-value estimators on simulated catalogues with a known b, incl. missing small aftershocks after a big quake
def aki(x,dm=.1):
    k=np.round(x/dm).astype(int); v,c=np.unique(k,return_counts=True); mc=v[c.argmax()]*dm+.2; u=x[np.round(x/dm)>=round(mc/dm)]; return np.log10(np.e)/(u.mean()-(mc-dm/2)) if len(u)>=30 else np.nan
def bpos(x,dm=.1,dmin=.2): # van der Elst 2021: only positive magnitude differences between successive events
    e=np.diff(x); e=e[e>=dmin-1e-6]; return 1/(dm*np.log(10))*np.arctanh(0)*0+np.log10(np.e)/(e.mean()-(dmin-dm/2)) if len(e)>=30 else np.nan
for case in('steady, detection falls off smoothly','after an M7: small quakes missed at first'):
    for btrue in(.8,1.0,1.2):
        A=[];B=[]
        for _ in range(300):
            n=6000; x=rng.exponential(np.log10(np.e)/btrue,n)+2.0
            if case[0]=='s': keep=rng.random(n)<1/(1+np.exp(-(x-3.0)/.12)); s=x[keep]
            else: tm=np.sort(10**rng.uniform(-3,1.5,n)); mc=np.maximum(3.0,7/2-.25-np.log10(tm)); keep=rng.random(n)<1/(1+np.exp(-(x-mc)/.12)); s=x[keep]
            s=np.round(s,1); A.append(aki(s)); B.append(bpos(s))
        A,B=np.array(A),np.array(B); print(f'{case:44s} true b {btrue}: Aki + max curvature {np.nanmean(A):.2f} (error {np.sqrt(np.nanmean((A-btrue)**2)):.3f})   b-positive {np.nanmean(B):.2f} (error {np.sqrt(np.nanmean((B-btrue)**2)):.3f})')
