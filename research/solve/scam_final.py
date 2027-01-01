from scam_model import *; from scam_flags import flags,K; import pickle
def FL(T): return sp.csr_matrix(np.array([flags(t,t) for t in T],float)*.6)
def XF(T): return sp.hstack([mat(T),FL(T)]).tocsr()
m=LogisticRegression(C=3,max_iter=600,solver='liblinear').fit(XF([x[0] for x in tr]),y,sample_weight=wt)
def show(D,nm):
    a=m.decision_function(XF([x[0] for x in D])); b=np.array([x[1] for x in D]); lang=np.array([x[3] for x in D]); src=np.array([x[2] for x in D])
    print(nm,f'found {100*(a[b==1]>=0).mean():.1f}%, false alarms {100*(a[b==0]>=0).mean():.1f}%, AUC {roc_auc_score(b,a):.3f}, F1 {f1_score(b,a>=0):.3f}, "very likely" (>=2.5): found {100*(a[b==1]>=2.5).mean():.0f}% false {100*(a[b==0]>=2.5).mean():.1f}%')
    for l in sorted(set(lang)): k=lang==l; print(f'     {l:11s} found {100*(a[k&(b==1)]>=0).mean():.0f}% of {int((k&(b==1)).sum())}, false alarms {100*(a[k&(b==0)]>=0).mean():.0f}% of {int((k&(b==0)).sum())}')
    return a
print('--- ONE-TIME TEST: messages by other authors'); a=show(PH,'hard set')
bad=sorted([(z,x[1],x[0][:95]) for z,x in zip(a,PH) if (z>=0)!=(x[1]==1)]); print('missed scams',sum(1 for z,l,t in bad if l==1)); [print('  ',round(z,1),t) for z,l,t in bad if l==1][:0]
for z,l,t in [b for b in bad if b[1]==1][:14]: print('   miss',round(z,1),t)
for z,l,t in [b for b in bad if b[1]==0][-10:]: print('   false',round(z,1),t)
show(PE,'Pakistan test')
