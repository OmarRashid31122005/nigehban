import json,numpy as np,glob
def load(f):
    d=json.load(open(f)); return np.array([[x[0],x[1] or 0,x[2] or 0,x[3] or np.nan,x[4],np.nan if x[5] is None else x[5],x[6]] for x in d],float)
base=load('out/ts_pred_10_0_o2.json'); ok=np.isfinite(base[:,5]); ev=base[:,0]; half=(ev%2==0)
def score(p,m): e=(p[m]-base[m][:,4])*60; r=np.abs(p[m]-base[m][:,4])/np.maximum(base[m][:,4],.5); return f'median diff {np.median(e):6.1f}  median abs {np.median(np.abs(e)):5.1f} min  within 10 min {100*np.mean(np.abs(e)<=10):3.0f}%  10% of time {100*np.mean(r<=.1):3.0f}%'
# plain baseline: straight line at the speed of a 4 km deep ocean
plain=base[:,3]/713
for nm,p in [('straight line, 713 km/h',plain)]+[(f.split('_',2)[2],load(f)[:,5]) for f in sorted(glob.glob('out/ts_pred_*_o2.json'))]:
    m=ok&np.isfinite(p)&half
    best=None
    for s in np.arange(1.0,1.061,.005):
        for d in (0,2,4,6,8):
            q=p*s+d/60; v=np.median(np.abs(q[m]-base[m][:,4])/np.maximum(base[m][:,4],.5)**.5)
            if best is None or v<best[0]: best=(v,s,d)
    q=p*best[1]+best[2]/60; print(nm); print('   choose half raw  ',score(p,m)); print(f'   slower x{best[1]:.3f} +{best[2]} min'); print('   other half       ',score(q,ok&np.isfinite(p)&~half)); 
    t=ok&np.isfinite(p)&~half&(base[:,2]==3); print('   deep-ocean gauges',score(q,t),'n',t.sum())
    for a,b in [(0,1),(1,3),(3,8),(8,40)]:
        t=ok&np.isfinite(p)&~half&(base[:,4]>=a)&(base[:,4]<b); print(f'     {a}-{b} h',score(q,t),'n',t.sum())
