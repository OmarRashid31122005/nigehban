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

par=pickle.load(open('out/af_par.pkl','rb')); P2=par['P2']; b=par['b']
r=np.pi/180
def hav(a,b_,A,B):
    x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b_)*r/2)**2; return 12742*np.arcsin(np.sqrt(np.minimum(1,x)))
Gt=G(lo_,hi_,P2['p'],P2['c']); Eown=(prod(P2,M,Z)[:,None]*Gt).sum(1); bgE=(BG[:,None]*(hi_-lo_)).sum(1)
nown=np.maximum(0,n-bgE)
order=np.argsort(t); D2=[]
for i in range(len(t)):
    j=np.where(t<t[i]-30.01)[0]; d=hav(LA[i],LO[i],LA[j],LO[j]); k=d<2500; D2.append((j[k],d[k]))
def local(h,hz,r_,kern='gauss'):
    w0=1/(1+Eown/r_); S=np.zeros(len(t)); T=np.zeros(len(t))
    for i,(j,d) in enumerate(D2):
        w=(np.exp(-d**2/(2*h*h)) if kern=='gauss' else 1/(1+(d/h)**2)**1.5)*np.exp(-(np.log((Z[i]+20)/(Z[j]+20)))**2/(2*hz*hz))*w0[j]; S[i]=(w*nown[j]).sum(); T[i]=(w*Eown[j]).sum()
    return S,T
def score(idx,h,hz,r0,r_,kern):
    S,T=local(h,hz,r_,kern); mloc=(r0+S)/(r0+T); E=mloc[:,None]*prod(P2,M,Z)[:,None]*Gt+BG[:,None]*(hi_-lo_)
    return -lnb(N[idx],E[idx],r_).sum(),mloc

import warnings; warnings.filterwarnings('ignore')
lbg=np.log10(BG+3e-4)+2.0-1.18*(M-6)*.0   # background rate of M5+ in the zone (log10)
ZL=np.log10(np.pi*np.maximum(40,2*10**(-2.44+.59*M))**2)
dens=np.log10((BG+2e-4)/10**ZL)+7.0        # background per area, about 0 on average
print('dens mean',dens[fit].mean(),dens[fit].std())
trn=(t>=Y0(2002))
def EP(x): # -> dict
    return dict(A=x[0],al=x[1],p=x[2],c=np.exp(x[3]),r0=x[4],r1=x[5],g=x[6],dz=np.r_[0,x[7:12]],ur=np.exp(x[12]))
def pr(P): return 10**(P['A']+P['al']*(M-6)+np.interp(Z,KN,P['dz'])+P['g']*dens)
def rdis(P,M=M): return np.exp(P['r0']+P['r1']*(M-6))
W=None
def loclearn(P,h,hz):
    Gt=G(lo_,hi_,P['p'],P['c']); Eo=(pr(P)[:,None]*Gt).sum(1); rr=rdis(P); no=np.maximum(0,n-bgE); S=np.zeros(len(t));T=np.zeros(len(t)); w0=1/(1+Eo/rr)
    for i,(j,d) in enumerate(D2):
        w=1/(1+(d/h)**2)**1.5*np.exp(-(np.log((Z[i]+20)/(Z[j]+20)))**2/(2*hz*hz))*w0[j]; S[i]=(w*no[j]).sum(); T[i]=(w*Eo[j]).sum()
    return S,T
def nllj(x,idx,S,T):
    P=EP(x)
    if not(.6<P['p']<1.6 and P['c']<1): return 1e9
    ml=(P['ur']+S)/(P['ur']+T); E=(pr(P)*ml)[idx][:,None]*G(lo_[idx],hi_[idx],P['p'],P['c'])+BG[idx][:,None]*(hi_[idx]-lo_[idx])
    return -lnb(N[idx],E,rdis(P)[idx]).sum()+((x[7:12]/2)**2).sum()
def fitj(idx,h,hz,it=3,x=None):
    if x is None: x=np.r_[-.735,.905,1.0,np.log(.058),np.log(.38),0,.1,P2['dz'][1:],np.log(1.2)]
    for _ in range(it):
        S,T=loclearn(EP(x),h,hz); x=minimize(nllj,x,args=(idx,S,T),method='Powell',options=dict(maxiter=30,ftol=1e-6)).x
    S,T=loclearn(EP(x),h,hz); return x,nllj(x,idx,S,T),S,T

_,h,hz,x0=pickle.load(open('out/af_joint.pkl','rb'))
def EP(x): return dict(A=x[0],al=x[1],p=x[2],c=np.exp(x[3]),r0=x[4],r1=x[5],g=0.0,dz=np.r_[0,x[6:11]],ur=np.exp(x[11]),cm=x[12],kb=1/(1+np.exp(-x[13])))
def cM(P,m): return np.minimum(3,P['c']*10**(P['cm']*(m-6)))
def pr(P): return 10**(P['A']+P['al']*(M-6)+np.interp(Z,KN,P['dz']))
def loclearn(P,h,hz):
    Gt=G(lo_,hi_,P['p'],cM(P,M)[:,None]); Eo=(pr(P)[:,None]*Gt).sum(1); rr=rdis(P); no=np.maximum(0,n-P['kb']*bgE); S=np.zeros(len(t));T=np.zeros(len(t)); w0=1/(1+Eo/rr)
    for i,(j,d) in enumerate(D2):
        w=1/(1+(d/h)**2)**1.5*np.exp(-(np.log((Z[i]+20)/(Z[j]+20)))**2/(2*hz*hz))*w0[j]; S[i]=(w*no[j]).sum(); T[i]=(w*Eo[j]).sum()
    return S,T
def nllj(x,idx,S,T):
    P=EP(x)
    if not(.6<P['p']<1.9 and P['c']<2 and abs(P['cm'])<1): return 1e9
    ml=(P['ur']+S)/(P['ur']+T); E=(pr(P)*ml)[idx][:,None]*G(lo_[idx],hi_[idx],P['p'],cM(P,M)[idx][:,None])+P['kb']*BG[idx][:,None]*(hi_[idx]-lo_[idx])
    return -lnb(N[idx],E,rdis(P)[idx]).sum()+((x[6:11]/2)**2).sum()+(x[13]/3)**2/2
def fitj(idx,h,hz,it=4,x=None):
    if x is None: x=np.r_[x0[:6],x0[7:12],x0[12],0.1,1.5]
    for _ in range(it):
        S,T=loclearn(EP(x),h,hz); x=minimize(nllj,x,args=(idx,S,T),method='Powell',options=dict(maxiter=40,ftol=1e-7)).x
    S,T=loclearn(EP(x),h,hz); return x,nllj(x,idx,S,T),S,T
