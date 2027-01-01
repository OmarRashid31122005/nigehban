import sys; sys.argv=['x','0.7']; sys.path.insert(0,'.'); from loss_final import *; import loss_final as LF
LF.XX=XX[:,:6]; F6=FEAT[:6]; rng=np.random.default_rng(0)
sev=np.clip((M-4.5)*9,0,30)+np.where(mx>=4,np.clip((mx-4)*9,0,36),0)+np.where(e[:,1]>0,np.clip((np.log10(np.maximum(e[:,1],1))-4)*9,0,22),0)
res={}
print('FINAL FORM, fit 2000-2011, test 2012-2020')
for t in(1,10,100):
    w=fit(np.where(tr)[0],t); p=np.clip(1/(1+np.exp(-(LF.XX[te]@w[1:]+w[0]))),1e-6,1-1e-6); y=(dth[te]>=t).astype(int); I=rng.integers(0,len(y),(500,len(y)))
    a=[roc_auc_score(y[i],p[i]) for i in I if y[i].sum()]; print(t,'AUC %.3f [%.3f,%.3f] AP %.3f logloss %.1f forecast %.1f seen %d'%(roc_auc_score(y,p),*np.percentile(a,[2.5,97.5]),average_precision_score(y,p),-(y*np.log(p)+(1-y)*np.log(1-p)).sum(),p.sum(),y.sum()),' v2.0 score AUC %.3f AP %.3f'%(roc_auc_score(y,sev[te]),average_precision_score(y,sev[te])))
    res[t]=dict(auc=float(roc_auc_score(y,p)),auc_old=float(roc_auc_score(y,sev[te])),ap=float(average_precision_score(y,p)),ap_old=float(average_precision_score(y,sev[te])),forecast=float(p.sum()),seen=int(y.sum()))
    if t==10: rel=[[lo,hi,int(s.sum()),float(p[s].mean()),float(y[s].mean())] for lo,hi in((0,.01),(.01,.05),(.05,.15),(.15,.4),(.4,1.01)) for s in[(p>=lo)&(p<hi)]]; print(rel); res['rel']=rel
W={t:fit(np.arange(len(M)),t) for t in(1,10,100)}
print('all years',{t:np.round(w,3).tolist() for t,w in W.items()})
s10=75+11*(LF.XX@W[10][1:]+W[10][0]); 
for lo,hi in((-999,0),(0,25),(25,50),(50,75),(75,999)): s=(s10>=lo)&(s10<hi); print('severity',lo,hi,'n',s.sum(),'share with 10+ deaths %.4f'%(dth[s]>=10).mean(),'with any %.3f'%(dth[s]>=1).mean())
v={k:round(float(np.clip(np.log10(Phi(np.log(8/a)/b)+1e-6),-5,-1)+5),2) for k,(a,b,_) in th.items()}
json.dump(dict(features=F6,deep=.7,w={str(t):[round(float(x),4) for x in w] for t,w in W.items()},weak=v,default=round(float(np.clip(np.log10(Phi(np.log(8/16)/.15)+1e-6),-5,-1)+5),2)),open('out/risk.json','w')); json.dump(res,open('out/risk_test.json','w'))
print({k:v.get(k) for k in('PK','IN','IR','JP','US','CL','TR','NP','ID','AF','HT','GB')},len(json.dumps(v)))
pickle.dump(dict(XX=LF.XX,ev=ev.id.values,M=M,Z=Z,la=ev.latitude.values,lo=ev.longitude.values,W=W),open('out/risk_check.pkl','wb'))
