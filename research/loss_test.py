import sys; sys.path.insert(0,'.'); from loss_cmp import *
X=sets['15k all']; rng=np.random.default_rng(0); out={}
print('\nTEST 2012-2020: n',te.sum(),'deadly',(dth[te]>0).sum(),(dth[te]>=10).sum(),(dth[te]>=100).sum())
def lr(X,t,C=.3): return make_pipeline(StandardScaler(),LogisticRegression(C=C,max_iter=800)).fit(X[tr],(dth[tr]>=t).astype(int)).predict_proba(X)[:,1]
for t in(1,10,100):
    y=(dth>=t).astype(int); P={'magnitude only':lr(np.c_[M,np.log(Z+10)],t),'v2.0 severity':lr(sev[:,None],t),'USGS rates on our towns':lr(L(F['15k'][0],.01)[:,None],t),'new model':lr(X,t),'boosting':HistGradientBoostingClassifier(max_depth=3,learning_rate=.04,max_iter=120,min_samples_leaf=40,random_state=0).fit(X[tr],y[tr]).predict_proba(X)[:,1],'forest':RandomForestClassifier(500,min_samples_leaf=8,n_jobs=-1,random_state=0).fit(X[tr],y[tr]).predict_proba(X)[:,1]}
    yy=y[te]; I=rng.integers(0,len(yy),(300,len(yy)))
    print(f'-- at least {t} deaths')
    for k,p in P.items():
        q_=np.clip(p[te],1e-5,1-1e-5); a=[average_precision_score(yy[i],q_[i]) for i in I if yy[i].sum()>1]; ll=-(yy*np.log(q_)+(1-yy)*np.log(1-q_)).sum()
        print(f'  {k:24s} AUC {roc_auc_score(yy,q_):.3f} avg precision {average_precision_score(yy,q_):.3f} [{np.percentile(a,2.5):.2f},{np.percentile(a,97.5):.2f}] logloss {ll:.1f} expected {q_.sum():.1f} seen {yy.sum()}'); out[f'{t}|{k}']=[float(roc_auc_score(yy,q_)),float(average_precision_score(yy,q_)),float(ll),float(q_.sum()),int(yy.sum())]
    p=P['new model'][te]
    if t<100: print('   reliability:',[(f'{lo}-{hi}',int(s.sum()),round(float(p[s].mean()),3),round(float(yy[s].mean()),3)) for lo,hi in((0,.02),(.02,.1),(.1,.3),(.3,.6),(.6,1.01)) for s in[(p>=lo)&(p<hi)] if s.sum()])
    top=np.argsort(-p)[:12]; e2=ev[te].reset_index(drop=True); 
    if t==10: print(e2.loc[top,['time','mag','depth','deaths','place']].assign(p=p[top].round(2)).to_string())
json.dump(out,open('out/loss_test.json','w'))
