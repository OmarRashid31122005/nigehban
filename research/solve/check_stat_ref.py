import numpy as np,json; from scipy import stats; rng=np.random.default_rng(3); o=dict(g=[],q=[],s=[],e=[])
for a in (.3,1.2,4,30,150):
    for x in (.05,.8,3,28,160): o['g'].append([a,x,float(stats.gamma.cdf(x,a))])
for p in (1e-5,.01,.3,.5,.9,.9999): o['q'].append([p,float(stats.norm.ppf(p))])
for _ in range(20):
    k=rng.uniform(.5,6); h=np.round(rng.gamma(k,30,34),1); h[rng.random(34)<.1]=0; v=float(np.round(rng.gamma(k,30),1)); w=h[h>.1]; A=np.log(w.mean())-np.log(w).mean(); al=(1+np.sqrt(1+4*A/3))/(4*A); z=(h<=.1).mean(); o['s'].append([h.tolist(),v,float(stats.norm.ppf(z+(1-z)*stats.gamma.cdf(v,al,scale=w.mean()/al)))])
x=stats.gumbel_r.rvs(50,20,size=4000,random_state=1); o['e']=[x.tolist(),float(stats.gumbel_r.ppf(.99,50,20))]; json.dump(o,open('out/stat_ref.json','w'))
