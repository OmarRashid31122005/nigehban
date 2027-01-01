import json,numpy as np,re
from train import *
T=json.load(open('texts.json')); RU=re.compile(r"\b(hai|hain|kya|kia|kaisa|kaise|kaisi|mein|main|me|dikhao|batao|karo|kahan|kab|kitna|kitne|kitni|abhi|aaj|aj|kal|ki|ke|ka|ko|se|mera|mere|meri|mujhe|hua|raha|rahi|do|konsa|konse|koi|sab|tumhari|kyun)\b",re.I)
rom=np.array([bool(RU.search(t)) and not re.search('[\u0600-\u06ff]',t) and len(set(RU.findall(t.lower())))>=1 for t in T]); print('roman-looking',rom.sum())
for n in('nokel','full'):
    X,y,src=load(n); base=~np.char.endswith(src.astype(str),'-test')&(src!='held'); own=np.isin(src,['seed','typo','case'])
    hr=(src=='held')&rom
    # hide every Roman Urdu sentence of ours; can Urdu script teach Roman Urdu?
    t2=base&~(own&rom)&(src!='rcom'); m=SGDClassifier(loss='log_loss',alpha=3e-6,max_iter=12,class_weight='balanced',random_state=0).fit(X[t2],y[t2]); p=m.predict(X)
    s=own&rom&base&(src!='typo'); print(n,'trained with NO Roman Urdu: Roman held-out',round(np.mean(p[hr]==y[hr]),3),'n',hr.sum(),' Roman seed sentences',round(np.mean(p[s]==y[s]),3),'n',s.sum(),' weather/news/quakes only',round(np.mean(p[s&np.isin(y,['weather','news','quakes','markets'])]==y[s&np.isin(y,['weather','news','quakes','markets'])]),3))
X,y,src=load('full'); tr=~np.char.endswith(src.astype(str),'-test')&(src!='held')
for a in(1e-6,3e-6,1e-5,3e-5):
    m=SGDClassifier(loss='log_loss',alpha=a,max_iter=15,class_weight='balanced',random_state=0,average=True,n_jobs=2).fit(X[tr],y[tr]); evalm(m.decision_function(X),m.classes_,y,src,f'alpha {a}')
