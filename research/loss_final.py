# Final loss model: monotone (non-negative) logistic so more people, stronger shaking or weaker buildings can only raise the score.
import sys; sys.path.insert(0,'.'); import loss_model as LM; from loss_model import *
from scipy.optimize import minimize
AMP=float(sys.argv[1]) if len(sys.argv)>1 else .7; _I=LM.I
LM.I=lambda m,d,z,near=0: np.clip(_I(m,d,z,near)+AMP*np.clip((z-25)/20,0,1)*np.clip((350-z)/150,0,1)*np.clip((320-np.hypot(d,max(1,z)))/170,0,1),1,10)
yr=pd.to_datetime(ev.time,utc=True,format='ISO8601').dt.year.values; tr=yr<=2011; te=yr>=2012; dth=ev.deaths.values; M=ev.mag.values; Z=ev.depth.fillna(10).values
D,_,_=LM.run(15000,sc15,.7); _,e,mx=LM.run(15000,None,0); k1=T.query(q)[1]
use=C['pop'].values>=15000; T15=cKDTree(X[use]); near15=np.where(use)[0][T15.query(q)[1]]; vul=np.log10(Phi(np.log(8/TH[near15])/BE[near15])+1e-6)
L=lambda v,a: np.log10(np.maximum(v,0)+a)
FEAT=['size','shaking','felt people','strong-shaking people','very strong people','building weakness','expected loss']
XX=np.c_[M-5,np.maximum(mx,3)-3,L(e[:,0],1000)-3,L(e[:,1],1000)-3,L(e[:,2],1000)-3,np.clip(vul,-5,-1)+5,L(D,.01)+2]
def fit(ix,t,l2=1.0,pos=True):
    y=(dth[ix]>=t).astype(float); A=XX[ix]
    def f(w): s=A@w[1:]+w[0]; p=1/(1+np.exp(-s)); return np.logaddexp(0,s).sum()-(y*s).sum()+l2*(w[1:]**2).sum()/2, np.r_[(p-y).sum(),A.T@(p-y)+l2*w[1:]]
    return minimize(f,np.r_[-7,np.full(A.shape[1],.3)],jac=True,method='L-BFGS-B',bounds=[(None,None)]+[(0 if pos else None,None)]*A.shape[1],options=dict(maxiter=2000)).x
if __name__=='__main__':
    print('deep-shaking correction',AMP)
    from sklearn.model_selection import StratifiedKFold
    idx=np.where(tr)[0]
    for t in(1,10,100):
        y=(dth[idx]>=t).astype(int); p=np.zeros(len(idx))
        for a,b_ in StratifiedKFold(5,shuffle=True,random_state=0).split(idx,y): w=fit(idx[a],t); p[b_]=1/(1+np.exp(-(XX[idx[b_]]@w[1:]+w[0])))
        p=np.clip(p,1e-6,1-1e-6); print(f'train CV >= {t}: logloss {-(y*np.log(p)+(1-y)*np.log(1-p)).sum():.1f} AUC {roc_auc_score(y,p):.3f} AP {average_precision_score(y,p):.3f}  weights',dict(zip(FEAT,np.round(fit(idx,t)[1:],2))))
