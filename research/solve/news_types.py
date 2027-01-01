# What kind of event is a headline about? Word rules against small models. ASHNEE news corpus, first sentence(s) only; negatives AG News.
import pandas as pd,re,numpy as np,json; from sklearn.linear_model import LogisticRegression; from sklearn.feature_extraction.text import HashingVectorizer; from sklearn.model_selection import StratifiedKFold; from sklearn.metrics import f1_score
M={'Hurricanes_Tornado_Storm_Blizzard':'storm','Road Crash':'accident','Train collisions':'accident','Air crash':'accident','Shipwreck':'accident','Mine Collapses':'accident','Floods':'flood','Fire':'fire','Gas explosion':'blast','Armed Conflict':'conflict','Military Exercise':'other','Protest_Online Condemnation':'protest','Strike':'protest','Riot':'protest','Disease Outbreaks':'disease','Mass Poisoning':'disease','Earthquakes':'quake','Mudslides':'landslide','Volcano Eruption':'volcano','Droughts':'drought','Famine':'drought'}
d=pd.read_csv('../data/g2/ashnee/ashnee.csv'); d['y']=d.event_type.map(M).fillna('other'); d['h']=d.text.str.replace(r'\s+',' ',regex=True).str.slice(0,220)
R=[('quake',r"earthquake|\bquake|tremors?\b|seismic|magnitude \d|richter|aftershock|tsunami"),('volcano',r"volcan|erupt(s|ed|ion)\b|lava|ash plume"),('landslide',r"landslide|mudslide|mud ?flow|rockslide|avalanche|land slip"),('flood',r"flood|inundat|dam (burst|breach|collapse)|river burst|flash.?flood|deluge|waterlogg"),('storm',r"cyclone|hurricane|typhoon|tornado|\bstorm|blizzard|hailstorm|gale\b"),('drought',r"drought|famine|crop failure|water shortage"),('blast',r"\bblast|explosion|exploded?\b|\bied\b|car bomb|suicide bomb|detonat"),('conflict',r"air ?strike|missile|shelling|militants?|insurgen|gunmen|troops|ceasefire|\bwar\b|rebels?\b|drone strike|clashes|terror|soldiers? (killed|dead)|killed in (an )?attack|invasion|artillery"),('fire',r"wildfire|bushfire|\bfires?\b|blaze|inferno|gutted"),('accident',r"crash|collision|collided|derail|capsiz|sank\b|sinking|shipwreck|ferry|overturn|plunged|pile-?up|mine collapse|building collapse|trapped miners"),('disease',r"outbreak|epidemic|pandemic|cholera|ebola|dengue|measles|polio|mpox|\bflu\b|virus|infections?\b|poison(ed|ing)|malaria"),('protest',r"protest|demonstrat|rally\b|riot|strike action|on strike|\bstrike\b|strikers|sit-in|walkout|march(ed|ers)\b|unrest|shutdown strike|picket")]
C=[(k,re.compile(p,re.I)) for k,p in R]
def rule(t):
    s=[(len(p.findall(t)),-i,k) for i,(k,p) in enumerate(C)]; s=[x for x in s if x[0]]; return max(s)[2] if s else 'other'
y=d.y.values; r=np.array([rule(t) for t in d.h]); L=sorted(set(y)); f=lambda p:f1_score(y,p,labels=L,average='macro',zero_division=0)
print('n',len(y),'rules: right',round((r==y).mean(),3),'macro F1',round(f(r),3))
V=HashingVectorizer(n_features=1<<14,ngram_range=(1,2),alternate_sign=False,norm='l2',lowercase=True); X=V.transform(d.h); import scipy.sparse as sp; O=sp.csr_matrix((r[:,None]==np.array([k for k,_ in R]+['other'])[None,:]).astype(float)*.8)
for nm,Z in (('model',X),('model + rules',sp.hstack([X,O]).tocsr())):
    for c in (5,30):
        P=np.empty(len(y),object)
        for tr,te in StratifiedKFold(5,shuffle=True,random_state=1).split(X,y): P[te]=LogisticRegression(C=c,max_iter=2000,class_weight='balanced').fit(Z[tr],y[tr]).predict(Z[te])
        print(nm,c,'right',round((P==y).mean(),3),'macro F1',round(f(P),3))
print({k:(round(f1_score(y==k,r==k),2),int((y==k).sum())) for k in L})
b=d[(r!=y)]; print(b.sample(14,random_state=2).apply(lambda x:(x.y,rule(x.h),x.h[:110]),axis=1).tolist())
