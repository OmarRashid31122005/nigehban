# Joint physical model: productivity = size x depth x background x local history; spread depends on size; updated by aftershocks seen so far.
exec(open('./af_local.py').read().split("late=fit&")[0])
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
if __name__=='__main__':
    idx=fit&trn; best=None
    for h in(250,500,1000):
        for hz in(.3,.6):
            x,v,S,T=fitj(idx,h,hz); print(h,hz,round(v,1),{k:np.round(a,2) for k,a in EP(x).items()},flush=True)
            if best is None or v<best[0]: best=(v,h,hz,x)
    pickle.dump(best,open('out/af_joint.pkl','wb'))
