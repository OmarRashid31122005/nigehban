from hz2 import *
import struct
M=q[q.main]; old=H; T0=q.yr.max()-q.yr.min(); print('main',len(M),'old',len(old),'years',T0)
rec=lambda d: np.column_stack([np.round(d.latitude*100),np.round(d.longitude*100),np.round(np.clip(d.depth,5,300))]).astype('<i2').tobytes()
per=1/(gr()[MB>=7].sum())/100.
open('out/hazard.bin','wb').write(struct.pack('<IIff',len(M),len(old),float(T0),float(per))+rec(M)+rec(old)); import os; print(os.path.getsize('out/hazard.bin'))
lam=lambda P:-np.log(1-np.clip(P,0,1-1e-9)); M1=forecast(q,50,'fixed',50,0,True,.01); O=hist(50,80); P={L:1-np.exp(-(.8*1.5*lam(M1[L])+.2*O[L]*50)) for L in TB}
rng=np.random.default_rng(2); i=np.r_[rng.choice(len(C),150,replace=False),[k for k,c in enumerate(C) if c[0] in ('Karachi','Quetta','Tokyo','İstanbul','Istanbul','San Francisco','Kathmandu','London','Jakarta','Muzaffarābād','Peshawar','Islamabad','Lahore','Santiago','Los Angeles')]]
json.dump([[C[k][0],C[k][2],C[k][3],round(float(P[5.5][k]),4),round(float(P[6.5][k]),4)] for k in i],open('out/hazard_ref.json','w'))
for r in json.load(open('out/hazard_ref.json'))[150:]: print(r)
