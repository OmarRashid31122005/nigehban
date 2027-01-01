# How often will this place shake strongly? Smoothed seismicity. Chosen on 2000-2006 -> 2007-2012, tested once on 2013-2023.
import pandas as pd, numpy as np, json, sys, time
from scipy.spatial import cKDTree; from scipy.stats import norm
q=pd.read_csv('../data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',low_memory=False); q=q[q.type=='earthquake']; q['t']=pd.to_datetime(q.time,utc=True); q['yr']=q.t.dt.year+(q.t.dt.dayofyear-1)/365.25; q=q[(q.depth<300)&(q.yr<2024)&(q.mag>=5)].sort_values('t').reset_index(drop=True)
def xyz(la,lo): a,b=np.radians(la),np.radians(lo); return np.column_stack([np.cos(a)*np.cos(b),np.cos(a)*np.sin(b),np.sin(a)])*6371.
C=json.load(open('../../server/data/cities.json')); C=[c for c in C if c[4]>=100000]; cx=xyz(np.array([c[2] for c in C]),np.array([c[3] for c in C]))
# main shocks only (Gardner and Knopoff windows): an aftershock does not make a new, independent chance
def decluster(d):
    X=xyz(d.latitude.values,d.longitude.values); t=d.yr.values*365.25; m=d.mag.values; T=cKDTree(X); keep=np.ones(len(d),bool); o=np.argsort(-m,kind='stable')
    for i in o:
        if not keep[i]: continue
        L=10**(.1238*m[i]+.983); W=10**(.032*m[i]+2.7389) if m[i]>=6.5 else 10**(.5409*m[i]-.547)
        j=np.array(T.query_ball_point(X[i],L)); s=(t[j]-t[i]); k=j[(s>=-W*.3)&(s<=W)&(j!=i)&(m[j]<=m[i])]; keep[k]=False
    return keep
q['main']=decluster(q); print('M5+',len(q),'main shocks',q.main.sum())
A=dict(c0=2.085,c1=1.428,c2=-1.402,c4=.078,m1=-.209,m2=2.042,s1=.82,s2=.37,s3=22.9)
def med(M,R,z):
    r=np.hypot(R,np.maximum(z,1)); rm=A['m1']+A['m2']*np.exp(M-5); v=A['c0']+A['c1']*M+A['c2']*np.log(np.sqrt(r*r+rm*rm))+np.where(r>50,A['c4']*np.log(np.maximum(r,50)/50),0); b=.7*np.clip((z-25)/20,0,1)*np.clip((350-z)/150,0,1)*np.clip((320-r)/170,0,1); return v+b
def sig(R,z): return A['s1']+A['s2']/(1+(np.hypot(R,z)/A['s3'])**2)
MB=np.arange(5.05,8.61,.1)
def gr(b=1.0,mc=8.5): # share of each size among M5+, tapered at the top
    f=lambda m: 10**(-b*(m-5))*np.exp(10**(1.5*(5-mc))-10**(1.5*(m-mc))); return f(MB-.05)-f(MB+.05)
W0=gr()
# table: chance that one future M5+ quake at distance R, depth z shakes the city at level L or more
RG=np.r_[np.arange(0,100,5),np.arange(100,1001,20)]; ZG=np.array([5,10,15,25,35,50,75,100,150,200,300.])
def table(L): return np.array([[ (W0*(1-norm.cdf((L-med(MB,r,z))/sig(r,z)))).sum() for r in RG] for z in ZG])
from scipy.interpolate import RegularGridInterpolator
TB={L:RegularGridInterpolator((ZG,RG),table(L),bounds_error=False,fill_value=None) for L in (5.5,6.5)} # VI or more, VII or more (rounded)
def forecast(tr,years,kind,dmin,k,use_main,uniform=.01):
    d=tr[tr.main] if use_main else tr; T0=tr.yr.max()-tr.yr.min(); X=xyz(d.latitude.values,d.longitude.values); T=cKDTree(X); n=len(d)
    bw=np.full(n,dmin) if kind=='fixed' else np.maximum(dmin,T.query(X,k+1)[0][:,-1]); z=np.clip(d.depth.values,5,300)
    qs=(np.arange(6)+.5)/6; az=(np.arange(8)+.5)*np.pi/4; rate={L:np.zeros(len(C)) for L in TB}; near=T.query_ball_point(cx,900)
    for i,j in enumerate(near):
        if not j: continue
        j=np.array(j); D=np.linalg.norm(X[j]-cx[i],axis=1); b=bw[j][:,None,None]; r=b*np.sqrt(1/(1-qs[None,:,None])**2-1) # power-law kernel
        R=np.sqrt(D[:,None,None]**2+r**2-2*D[:,None,None]*r*np.cos(az)[None,None,:]); R=np.minimum(R,1000); zz=np.broadcast_to(z[j][:,None,None],R.shape)
        for L in TB: rate[L][i]=TB[L](np.stack([zz.ravel(),R.ravel()],-1)).reshape(R.shape).mean((1,2)).sum()/T0
    tot=n/T0/5.1e8 # a little everywhere: large quakes do happen where none was recorded
    for L in TB: ring=2*np.pi*np.trapezoid(TB[L](np.stack([np.full(len(RG),10.),RG],-1))*RG,RG); rate[L]=rate[L]*(1-uniform)+uniform*tot*ring
    return {L:1-np.exp(-rate[L]*years) for L in TB}
def happened(te):
    X=xyz(te.latitude.values,te.longitude.values); T=cKDTree(X); out={L:np.zeros(len(C)) for L in TB}; near=T.query_ball_point(cx,900); m=te.mag.values; z=np.clip(te.depth.values,1,300)
    for i,j in enumerate(near):
        if not j: continue
        j=np.array(j); D=np.linalg.norm(X[j]-cx[i],axis=1)
        for L in TB: out[L][i]=1-np.prod(norm.cdf((L-med(m[j],D,z[j]))/sig(D,z[j])))
    return out
def score(P,Y): P=np.clip(P,1e-5,1-1e-5); return -(Y*np.log(P)+(1-Y)*np.log(1-P)).mean()
if __name__=='__main__':
    a=q[q.yr<2007]; b=q[(q.yr>=2007)&(q.yr<2013)]; Y=happened(b); best=None; t=time.time()
    print('level VI: cities shaken in 2007-2012',Y[5.5].sum().round(1),' VII',Y[6.5].sum().round(1)); print('same chance everywhere',{L:round(score(np.full(len(C),Y[L].mean()),Y[L]),4) for L in TB})
    for um in (True,False):
        for kind,dmin,k in [('fixed',15,0),('fixed',30,0),('fixed',50,0),('near',10,2),('near',10,4),('near',20,4),('near',20,8),('near',30,8)]:
            P=forecast(a,6,kind,dmin,k,um); s={L:score(P[L],Y[L]) for L in TB}; print('main' if um else 'all ',kind,dmin,k,{L:(round(s[L],4),'expected',round(P[L].sum(),1)) for L in TB},round(time.time()-t))
