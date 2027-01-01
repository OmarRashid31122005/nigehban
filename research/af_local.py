exec(open('./af_fit.py').read().split("def fitm(dep)")[0])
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
late=fit&(t>=Y0(2003))
base=-lnb(N[late],(prod(P2,M,Z)[:,None]*Gt+BG[:,None]*(hi_-lo_))[late],P2['r']).sum(); print('no local, 2003-2012:',round(base,1))
best=None
for kern in('gauss','power'):
  for h in(60,100,150,250,400,700):
    for hz in(.5,1.5):
        S,T=local(h,hz,.4,kern)
        for r0 in(.3,1,3):
            for r_ in(.35,.45,.55):
                mloc=(r0+S)/(r0+T); E=mloc[:,None]*prod(P2,M,Z)[:,None]*Gt+BG[:,None]*(hi_-lo_); v=-lnb(N[late],E[late],r_).sum()
                if best is None or v<best[0]: best=(v,kern,h,hz,r0,r_)
  print(kern,best)
