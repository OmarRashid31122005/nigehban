from hz2 import *
import json
a=q[q.yr<2013]; b=q[q.yr>=2013]; Y=happened(b); n=11; lam=lambda P:-np.log(1-np.clip(P,0,1-1e-9)); P=forecast(a,n,'fixed',50,0,False,.01); O=hist(n,80); Q={L:1-np.exp(-(.8*lam(P[L])+.2*O[L]*n)) for L in TB}
past=happened(a); base={L:np.clip(1-np.exp(-(-np.log(1-np.clip(past[L],0,.999)))*n/13),.002,.998) for L in TB}
print('ONE-TIME TEST 2013 to 2023,',len(C),'cities of 100,000 or more')
for L,nm in ((5.5,'strong (VI) or more'),(6.5,'very strong (VII) or more')):
    y=Y[L]; print(nm,'happened',round(y.sum(),1)); 
    for k,p in (('same everywhere',np.full(len(C),y.mean())),('only what happened before',base[L]),('smoothed, recent quakes',P[L]),('chosen: recent + older large',Q[L])): 
        o=np.argsort(-p); print(f'   {k:32s} log score {score(p,y):.4f}  expected {p.sum():.1f}  share of shaken cities in the top 10% {y[o[:len(C)//10]].sum()/y.sum():.2f}')
    p=Q[L]; e=[0,.01,.03,.1,.2,.35,.5,.7,.9,1.01]; print('   reliability',[(round(p[m].mean(),3),round(y[m].mean(),3),int(m.sum())) for m in ((p>=u)&(p<v) for u,v in zip(e,e[1:])) if m.sum()>4])
# final numbers for some known cities, 50 years, with everything up to 2023
F=forecast(q,50,'fixed',50,0,False,.01); O50=hist(50,80); G={L:1-np.exp(-(.8*lam(F[L])+.2*O50[L]*50)) for L in TB}
for nm in ('Karachi','Quetta','Islamabad','Lahore','Peshawar','Muzaffarābād','Istanbul','Tokyo','Los Angeles','Kathmandu','London','Berlin','Santiago','Delhi','Jakarta','Tehrān','Lima','New York City','Paris','Gilgit','Gwadar','Rome','Athens','Manila','Mexico City','San Francisco','Dhaka'):
    for i,c in enumerate(C):
        if c[0]==nm: print(f'{nm:16s} VI+ in 50 years {100*G[5.5][i]:5.1f}%   VII+ {100*G[6.5][i]:5.1f}%'); break
