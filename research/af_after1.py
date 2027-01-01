import sys; sys.path.insert(0,'.'); from af_lib import *; from sklearn.metrics import roc_auc_score
d=pickle.load(open('out/af_deploy.pkl','rb')); P,b,K,h,hz=d['P'],d['b'],d['K'],d['h'],d['hz']; Q=[q for q in D['R'] if q['after'] and q['m']>=5.45]; tq=np.array([q['t'] for q in Q]); rad=lambda M: np.maximum(40,2*10**(-2.44+0.59*M)); Gt=G(lo_,hi_,P['p'],P['c']); Eo=(pr(P)[:,None]*Gt).sum(1); rr=rdis(P); no=np.maximum(0,n-bgE); w0=1/(1+Eo/rr); f=np.zeros(len(Q))
for i,q in enumerate(Q):
    j=np.where(t<q['t']-30.01)[0]; dd=hav(q['la'],q['lo'],LA[j],LO[j]); k=dd<2500; j=j[k]; dd=dd[k]; w=1/(1+(dd/h)**2)**1.5*np.exp(-(np.log((q['z']+20)/(Z[j]+20)))**2/(2*hz*hz))*w0[j]; f[i]=(P['ur']+(w*no[j]).sum())/(P['ur']+(w*Eo[j]).sum())*10**(np.interp(q['z'],KN,P['dz'])+P['A'])
def E(i,a,b_): # expected M5+ from own and older sequences between a and b_ days
    q=Q[i]; return f[i]*(10**(P['al']*(q['m']-6))*G(a,b_,P['p'],P['c'])+(10**(P['al']*(q['pm']-6))*np.minimum(1,rad(q['m'])/rad(q['pm']))**.75*G(q['pdt']+a,q['pdt']+b_,P['p'],P['c'])*(1+10*q['pdt'])**-K).sum())
val2=(tq>=Y0(2013))&(tq<Y0(2017)); ix=np.where(val2)[0]
for t0 in(0,1,3):
    y=np.array([((Q[i]['am']>=4.95)&(Q[i]['dt']>t0)&(Q[i]['dt']<=t0+7)).any() for i in ix]).astype(float); n0=np.array([((Q[i]['am']>=4.95)&(Q[i]['dt']>.05)&(Q[i]['dt']<=t0)).sum() for i in ix]); e=np.array([E(i,t0,t0+7) for i in ix]); 
    for r_ in(1.5,):
        for nm,(k,rn) in (('no update',(1,r_)),('update with aftershocks seen',((r_+n0)/(r_+np.array([E(i,.05,t0) if t0 else 0 for i in ix])),r_+n0))):
            mu=e*k; p=np.clip(1-(rn/(rn+mu))**rn,1e-4,.9999); print(t0,nm,'Brier %.4f logloss %.4f AUC %.3f mean %.3f seen %.3f'%(((p-y)**2).mean(),-(y*np.log(p)+(1-y)*np.log(1-p)).mean(),roc_auc_score(y,p),p.mean(),y.mean()))
