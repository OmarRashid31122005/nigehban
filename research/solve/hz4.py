from hz2 import *
lam=lambda P:-np.log(1-np.clip(P,0,1-1e-9)); folds=[(2000,2007,2007,2013),(2000,2013,2013,2018.5),(2000,2018.5,2018.5,2024),(2006,2013,2013,2024),(2007,2018,2018,2024)]
S={}
for t0,t1,e0,e1 in folds:
    a=q[(q.yr>=t0)&(q.yr<t1)]; b=q[(q.yr>=e0)&(q.yr<e1)]; n=e1-e0; Y=happened(b); A1=forecast(a,n,'fixed',50,0,False,.01); M1=forecast(a,n,'fixed',50,0,True,.01); O=hist(n,80)
    for w in (0,.25,.5,.75,1):
        for h in (.1,.2,.3,.4):
            for L in TB:
                p=1-np.exp(-((1-h)*((1-w)*lam(A1[L])+w*1.5*lam(M1[L]))+h*O[L]*n)); S.setdefault((w,h,L),[]).append((score(p,Y[L]),p.sum()/Y[L].sum()))
for k,v in S.items(): print(k,'mean log score %.4f'%np.mean([x[0] for x in v]),'expected/happened',[round(x[1],2) for x in v])
