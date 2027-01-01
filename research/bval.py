import numpy as np
rng=np.random.default_rng(1); L=np.log10(np.e)
def mcx(x,add): v,c=np.unique(np.round(x*10).astype(int),return_counts=True); return v[c.argmax()]/10+add
def aki(x,add): mc=mcx(x,add); u=x[x>mc-.05]; return L/(u.mean()-(mc-.05)) if len(u)>=30 else np.nan
def bpos(x,dmin,add=None):
    if add is not None: x=x[x>mcx(x,add)-.05]
    e=np.diff(x); e=e[e>dmin-.05]; return L/(e.mean()-(dmin-.05)) if len(e)>=30 else np.nan
def cat(kind,b,n=5000):
    x=rng.exponential(L/b,n)+2.0
    if kind=='steady': k=rng.random(n)<1/(1+np.exp(-(x-3.0)/.12)); return np.round(x[k],1)
    tm=np.sort(10**rng.uniform(-3,1.5,n)); mc=np.maximum(3.0,3.25-np.log10(tm)); s=x[rng.random(n)<1/(1+np.exp(-(x-mc)/.12))]; 
    if kind=='after M7': return np.round(s,1)
    a=cat('steady',b,6000); return np.r_[a[:len(a)//2],np.round(s,1),a[len(a)//2:]]
E={'Aki, max curvature +0.2 (v2.0)':lambda x:aki(x,.2),'Aki +0.4':lambda x:aki(x,.4),'b-positive 0.2':lambda x:bpos(x,.2),'b-positive 0.4':lambda x:bpos(x,.4),'b-positive 0.2 above Mc':lambda x:bpos(x,.2,.0),'b-positive 0.2 above Mc+0.2':lambda x:bpos(x,.2,.2),'b-positive 0.3 above Mc+0.1':lambda x:bpos(x,.3,.1)}
for n,f in E.items():
    o=[]; tot=[]
    for k in('steady','after M7','10 years with an M7 inside'):
        for b in(.8,1.,1.2): v=np.array([f(cat(k,b)) for _ in range(150)]); er=np.sqrt(np.nanmean((v-b)**2)); tot.append(er); o.append(f'{np.nanmean(v):.2f}±{np.nanstd(v):.2f}')
    print(f'{n:32s} steady {o[0:3]} after M7 {o[3:6]} mixed {o[6:9]}  mean error {np.mean(tot):.3f}')
