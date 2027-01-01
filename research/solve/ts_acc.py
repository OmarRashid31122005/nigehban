import json,numpy as np,sys
def rep(f,show=0):
    d=json.load(open(f)); a=np.array([[x[0],x[1] or 0,x[2] or 0,x[3] or np.nan,x[4],np.nan if x[5] is None else x[5],x[6]] for x in d],float); n=len(a); ok=np.isfinite(a[:,5]); a=a[ok]; e=(a[:,5]-a[:,4])*60
    print(f.split('/')[-1],'arrivals',n,'reached',ok.sum())
    for nm,m in [('all',np.ones(len(a),bool)),('tide gauges',a[:,2]==2),('deep-ocean gauges',a[:,2]==3),('tide gauges since 1995',(a[:,2]==2)&(a[:,6]>=1995)),('under 1 h',a[:,4]<1),('1-3 h',(a[:,4]>=1)&(a[:,4]<3)),('3-8 h',(a[:,4]>=3)&(a[:,4]<8)),('over 8 h',a[:,4]>=8)]:
        x=e[m]; 
        if len(x)<5: continue
        rel=np.abs(x)/(a[m][:,4]*60); print(f'   {nm:24s} n={len(x):5d} median diff {np.median(x):6.1f} min  median abs {np.median(np.abs(x)):5.1f} min  within 10 min {100*np.mean(np.abs(x)<=10):3.0f}%  within 20 {100*np.mean(np.abs(x)<=20):3.0f}%  within 10% of time {100*np.mean(rel<=.1):3.0f}%')
    return a,e
for f in sys.argv[1:]: rep(f)
