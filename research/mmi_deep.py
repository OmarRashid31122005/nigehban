import numpy as np
z=np.load('out/mmi.npz'); M,Z,d,o,a=[z[k] for k in('M','Z','d','o','a')]; n=len(M); tr=np.arange(n)<n//2 # events are in time order
e=o-a; f=lambda Z: np.clip((Z-25)/20,0,1)*np.clip((350-Z)/150,0,1)
print('first half in time',tr.sum(),'deep',(f(Z[tr])>.5).sum(),' second half',(~tr).sum(),'deep',(f(Z[~tr])>.5).sum())
x=f(Z[tr]); c=e[tr]-e[tr][x==0].mean(); A=(x*c).sum()/(x*x).sum(); print('amplitude from first half: %.2f'%A)
for nm,k in(('first',tr),('second',~tr)):
    for lab,p in(('before',a),('after',a+A*f(Z))): r=(o-p)[k]; s=f(Z[k])>.5; print(nm,lab,'rms %.3f'%np.sqrt((r**2).mean()),'deep mean error %+.2f'%r[s].mean(),'shallow %+.2f'%r[~s].mean(),'corr %.3f'%np.corrcoef(o[k],p[k])[0,1])
x=f(Z); c=e-e[x==0].mean(); A=(x*c).sum()/(x*x).sum(); print('all data amplitude %.2f'%A)
for amp in(0,.5,.7,.9): print('Tanimbar 2023 (M7.6, 105 km deep), 5-300 km: ShakeMap [7.8 7.74 7.65 7.31 6.41 4.74], ours with +',amp,np.round(np.array([6.42,6.41,6.35,6.17,5.72,5.0])+amp*f(105.),2))
