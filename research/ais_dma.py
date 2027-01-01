import pickle,io,numpy as np
class U(pickle.Unpickler): # only plain numpy arrays may be created
    def find_class(s,m,n):
        if (m,n) in (('numpy.core.multiarray','_reconstruct'),('numpy','ndarray'),('numpy','dtype'),('numpy.core.multiarray','scalar'),('numpy._core.multiarray','_reconstruct')): 
            import numpy._core.multiarray as ma; return {'_reconstruct':ma._reconstruct,'ndarray':np.ndarray,'dtype':np.dtype,'scalar':ma.scalar}[n]
        raise pickle.UnpicklingError(m+'.'+n)
rows=[]; tid=0
for part in('train','valid','test'):
    L=U(open(f'data/gh/TrAISformer/data/ct_dma/ct_dma_{part}.pkl','rb')).load(); print(part,len(L),L[0].keys(),L[0]['traj'].shape,L[0]['traj'][:2])
    for v in L: a=np.asarray(v['traj'],float); rows.append(np.c_[np.full(len(a),tid),a[:,:6]]); tid+=1
A=np.concatenate(rows); print(A.shape); print('min',A.min(0)); print('max',A.max(0)); dt=np.concatenate([np.diff(r[:,5]) for r in rows]); print('dt quantiles',np.quantile(dt,[.01,.5,.9,.99])); np.save('out/dma.npy',A)
b=(A[:,5]//600).astype(int); u,n=np.unique(b,return_counts=True); print('ships at once: mean',n.mean(),'p10,p50,p90',np.quantile(n,[.1,.5,.9]),'days',(u.max()-u.min())/144)
import numpy as np; h=np.bincount(((u-u.min())//144),weights=n); print('per day',h.astype(int))
