# Final structure: c grows with size, background weight free, parents superposed. Fit on 2002-2012, check 2013-2016.
import sys
exec(open('./af_joint.py').read().split("if __name__=='__main__'")[0])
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
if __name__=='__main__':
    x,v,S,T=fitj(fit&trn,h,hz); P=EP(x); print(round(v,1),{k:np.round(a,3) for k,a in P.items()}); pickle.dump((h,hz,x),open('out/af_final_fit.pkl','wb'))
    ml=(P['ur']+S)/(P['ur']+T); mu=pr(P)*ml; rr=rdis(P); c=cM(P,M); nb0=lambda e,r_,ex: 1-np.exp(-ex)*(r_/(r_+e))**r_
    for nm,ix in(('2002-2012',fit&trn),('2013-2016',val)):
        for lo,hi in((5.45,5.95),(5.95,6.95),(6.95,9.9),(5.95,9.9)):
            s=ix&(M>=lo)&(M<hi); o=[]
            for t0 in(0,1,3):
                a=np.minimum(tc,t0); n0=np.array([((q['am']>=4.95)&(q['dt']>a[i])&(q['dt']<=t0)).sum() for i,q in enumerate(R)]); E0=np.where(t0>a,G(a,max(t0,1e-9),P['p'],c),0)
                p=nb0((rr+n0)/(rr+mu*E0)*mu*G(t0,t0+7,P['p'],c),rr+n0,P['kb']*BG*7); y=np.array([((q['am']>=4.95)&(q['dt']>t0)&(q['dt']<=t0+7)).any() for q in R]); o.append(f'{p[s].mean():.3f}/{y[s].mean():.3f} Brier {((p[s]-y[s])**2).mean():.4f}')
            print(nm,lo,s.sum(),o)
