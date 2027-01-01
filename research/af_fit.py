import numpy as np, pickle, json, sys
from scipy.optimize import minimize
from scipy.special import gammaln
D=pickle.load(open('out/af.pkl','rb')); R=[q for q in D['R'] if not q['after'] and q['m']>=5.45]
Y0=lambda y:(np.datetime64(f'{y}-01-01')-np.datetime64('2000-01-01')).astype(int)
t=np.array([q['t'] for q in R]); M=np.array([q['m'] for q in R]); Z=np.array([q['z'] for q in R]); LA=np.array([q['la'] for q in R]); LO=np.array([q['lo'] for q in R]); BG=np.nan_to_num(np.array([q['bg'] for q in R]),nan=0.0)
fit=(t>=0)&(t<Y0(2013)); val=(t>=Y0(2013))&(t<Y0(2017)); test=(t>=Y0(2017))&(t<=D['tmax']-37.5)
print('fit',fit.sum(),'val',val.sum(),'test',test.sum(),' M6+:',(fit&(M>=5.95)).sum(),(val&(M>=5.95)).sum(),(test&(M>=5.95)).sum())
EDG=np.array([0.02,0.1,0.3,1,3,7,15,30.])
tc=np.maximum(0.02,10**(M/2-5.25))      # catalogue complete above M5 only after this time
lo_=np.maximum(EDG[:-1][None],tc[:,None]); hi_=EDG[1:][None]*np.ones((len(M),1)); ok=hi_>lo_; lo_=np.where(ok,lo_,hi_)
N=np.zeros((len(R),len(EDG)-1))
for i,q in enumerate(R):
    k=q['am']>=4.95; dt=q['dt'][k]
    for b in range(N.shape[1]): N[i,b]=((dt>lo_[i,b])&(dt<=hi_[i,b])).sum()
n=N.sum(1)
KN=np.array([0,35,70,150,300,700.])
def G(a,b,p,c): return ((b+c)**(1-p)-(a+c)**(1-p))/(1-p) if abs(p-1)>1e-6 else np.log((b+c)/(a+c))
def unpack(x,dep): return dict(A=x[0],al=x[1],p=x[2],c=np.exp(x[3]),r=np.exp(x[4]),dz=np.r_[0,x[5:10]] if dep else np.zeros(6))
def prod(P,M,Z): return 10**(P['A']+P['al']*(M-6)+np.interp(Z,KN,P['dz']))
def lnb(N,E,r): # joint NB over bins (common random productivity), r may be an array
    En=E.sum(1); nn=N.sum(1)
    return gammaln(r+nn)-gammaln(r)+r*np.log(r/(r+En))+ (N*np.log(np.maximum(E,1e-300)/(r+En)[:,None])).sum(1)-gammaln(N+1).sum(1)
def nll(x,idx,dep):
    P=unpack(x,dep); 
    if not(0.5<P['p']<2 and P['r']<50): return 1e9
    E=prod(P,M[idx],Z[idx])[:,None]*G(lo_[idx],hi_[idx],P['p'],P['c'])+BG[idx][:,None]*(hi_[idx]-lo_[idx])
    v=-lnb(N[idx],E,P['r']).sum(); 
    return v+(((x[5:10])/2)**2).sum() if dep else v
def fitm(dep):
    x=np.r_[-0.5,1.0,1.05,np.log(.02),np.log(.6),np.zeros(5) if dep else []]
    for _ in range(3): x=minimize(nll,x,args=(fit,dep),method='Nelder-Mead' if _<2 else 'Powell',options=dict(maxiter=4000,maxfev=4000,xatol=1e-3,fatol=1e-2)).x
    return unpack(x,dep),nll(x,fit,dep)
P1,l1=fitm(False); P2,l2=fitm(True)
print('global      ',{k:np.round(v,3) for k,v in P1.items()},'nll',round(l1,1)); print('with depth  ',{k:np.round(v,3) for k,v in P2.items()},'nll',round(l2,1))
am=np.concatenate([q['am'][(q['am']>=4.95)&(q['dt']>0.3)] for q,f in zip(R,fit) if f]); b=np.log10(np.e)/(am.mean()-4.95); print('b of aftershocks M5+ (fit years): %.3f from %d'%(b,len(am)))
pickle.dump(dict(P1=P1,P2=P2,b=b),open('out/af_par.pkl','wb'))
