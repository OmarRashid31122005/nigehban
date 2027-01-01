import json,re,numpy as np,random; from link_data import host,reg,side,FREE; import scipy.sparse as sp; from sklearn.linear_model import LogisticRegression; from sklearn.metrics import roc_auc_score
N=1<<15
def h(s):
    x=2166136261
    for c in s: x^=ord(c)&0xffff; x=(x*16777619)&0xffffffff
    return x%N
BR='paypal amazon apple icloud microsoft office outlook netflix facebook meta instagram whatsapp google gmail ebay dhl fedex ups usps chase wellsfargo bankofamerica citi hsbc barclays santander coinbase binance metamask trezor ledger steam roblox telegram linkedin adobe dropbox docusign att verizon hbl ubl mcb meezan easypaisa jazzcash nadra bisp sadapay nayapay daraz alfalah allied telenor zong ufone jazz tcs'.split(); WORDS='login signin sign verify verification secure security account update confirm support service customer help billing payment wallet bank unlock recover appeal case webmail mail portal auth password bonus gift prize free claim reward win lucky track delivery parcel customs refund tax invoice kyc airdrop'.split()
def feats(u):
    u=u.strip().lower(); u=re.sub(r'^[a-z]+://','',u); H=host(u); H=H[4:] if H.startswith('www.') else H; R=reg(H); path=u[len(host(u)):] if u.startswith(host(u)) else ''; free=any(H.endswith('.'+f) for f in FREE) or 'blogspot.' in H; f=set(); lab=H.split('.'); sub=H[:-len(R)].strip('.') if H!=R else ''; core=R.split('.')[0]
    q='^'+core+'$'; f.update(h('c'+q[i:i+n]) for n in (3,4) for i in range(len(q)-n+1))
    if sub: q='^'+sub[-40:]+'$'; f.update(h('s'+q[i:i+n]) for n in (3,4) for i in range(len(q)-n+1))
    f.update(h('w'+t) for t in re.split(r'[.\-_\d]+',H) if len(t)>2); f.add(h('t'+lab[-1])); f.add(h('t2'+'.'.join(lab[-2:])))
    F=[]; add=lambda k,v: F.append(k) if v else None
    add('ip',re.fullmatch(r'[\d.]+',H)); add('puny','xn--' in H); add('subs',len(sub.split('.'))>=2 and sub); add('sub1',bool(sub)); add('long',len(H)>30); add('long2',len(H)>50); add('hy1',H.count('-')>=1); add('hy2',H.count('-')>=2); add('hy4',H.count('-')>=4); d=sum(c.isdigit() for c in core); add('dig',d>=2); add('digs',d>=5); add('free',free); v=sum(c in 'aeiou' for c in core); add('novow',len(core)>6 and v/len(core)<.2); add('short',len(core)<=4)
    b=[x for x in BR if len(x)>3 and x in H]; add('brand',b and not any(core==x for x in b)); w=[x for x in WORDS if x in H]; add('word',w); add('word2',len(w)>=2); add('brandword',b and w and not any(core==x for x in b)); wp=[x for x in WORDS+BR if len(x)>3 and x in path]; add('pword',wp); add('at','@' in path); add('deep',path.count('/')>=5); add('php',re.search(r'\.(php|html?)\b',path)); add('hexq',re.search(r'[0-9a-f]{20,}',path)); add('haspath',len(path)>1)
    return f,F
KEYS=['ip','puny','subs','sub1','long','long2','hy1','hy2','hy4','dig','digs','free','novow','short','brand','word','word2','brandword','pword','at','deep','php','hexq','haspath']; KI={k:i for i,k in enumerate(KEYS)}
def mat(U):
    r,c,v=[],[],[]
    for i,u in enumerate(U):
        f,F=feats(u); z=1/np.sqrt(len(f) or 1); r+=[i]*len(f); c+=list(f); v+=[z]*len(f); r+=[i]*len(F); c+=[N+KI[k] for k in F]; v+=[.4]*len(F)
    return sp.csr_matrix((v,(r,c)),shape=(len(U),N+len(KEYS)))
if __name__=='__main__':
    R=json.load(open('out/links.json')); random.seed(2); random.shuffle(R); tr=[x for x in R if side(host(x[0]))]; te=[x for x in R if not side(host(x[0]))]; print(len(tr),len(te)); X=mat([x[0] for x in tr]); y=np.array([x[1] for x in tr]); w=np.array([{'domain':1,'link':1.2,'top':1,'url':1,'list':2}[x[2]] for x in tr]); X2=mat([x[0] for x in te]); y2=np.array([x[1] for x in te]); s2=np.array([x[2] for x in te]); fr=np.array([('free' in feats(x[0])[1]) for x in te])
    op=[l.strip() for l in open('../data/g2/public_feed/feed.txt') if l.strip()]; XO=mat(op); ow=np.array(['free' in feats(x)[1] for x in op])
    for C in (1,4):
        m=LogisticRegression(C=C,max_iter=500,solver='liblinear').fit(X,y,sample_weight=w); a=m.decision_function(X2); t1=np.quantile(a[y2==0],.99); t5=np.quantile(a[y2==0],.95); ao=m.decision_function(XO); print(f'C{C} AUC {roc_auc_score(y2,a):.3f}; at 1% false alarms finds domains {100*(a[s2=="domain"]>=t1).mean():.0f}% links {100*(a[s2=="link"]>=t1).mean():.0f}% (own domains only {100*(a[(y2==1)&~fr]>=t1).mean():.0f}%), OpenPhish now {100*(ao>=t1).mean():.0f}% (own domain {100*(ao[~ow]>=t1).mean():.0f}% of {(~ow).sum()}); at 5%: domains {100*(a[s2=="domain"]>=t5).mean():.0f}% own {100*(a[(y2==1)&~fr]>=t5).mean():.0f}%; thresholds {t1:.2f} {t5:.2f}; false by source at t1',{k:round(100*(a[s2==k]>=t1).mean(),1) for k in ('top','url','list')}); print('   ',{k:round(v*.4,2) for k,v in zip(KEYS,m.coef_[0][N:])})
