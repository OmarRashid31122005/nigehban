from scam_model import *; from scam_flags import flags,K; import csv,openpyxl
# raw text is needed for the flags: rebuild by cleaned text
raw={}; csv.field_size_limit(10**8)
def FL(T): return sp.csr_matrix(np.array([flags(t,raw.get(t,t)) for t in T],float)*.6)
def XF(T): return sp.hstack([mat(T),FL(T)]).tocsr()
T=[x[0] for x in tr]; X=XF(T)
for C in (3,10):
    m=LogisticRegression(C=C,max_iter=600,solver='liblinear').fit(X,y,sample_weight=wt); report(f'with red flags C{C}',lambda T:m.decision_function(XF(T))); print('     flag weights',{k:round(v*.6,2) for k,v in zip(K,m.coef_[0][-len(K):])})
f=FL([x[0] for x in PE]).toarray()>0; b=np.array([x[1] for x in PE]); s=(f[:,[K.index(k) for k in ('secret','link','call','fee','prize','threat','easy','person','aid')]]).sum(1)-3*f[:,K.index('warns')]
for t in (1,2,3): print('flags only, at least',t,'found',round(100*(s[b==1]>=t).mean()),'false',round(100*(s[b==0]>=t).mean()))
a=m.decision_function(XF([x[0] for x in PE])); print('Pakistan false alarms:'); [print('   ',round(z,1),x[0][:110]) for z,x in sorted(zip(a,PE),key=lambda q:-q[0]) if x[1]==0 and z>0][:0]
for z,x in sorted(zip(a,PE),key=lambda q:-q[0]):
    if x[1]==0 and z>0: print('   ',round(z,1),x[0][:120])
