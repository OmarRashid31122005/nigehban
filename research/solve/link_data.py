import re,random,json,csv,hashlib; random.seed(5); L='../data/g2/links/'
import urllib.request
MULTI=set('co.uk org.uk ac.uk gov.uk com.pk org.pk edu.pk gov.pk net.pk gop.pk com.au net.au org.au com.br com.cn com.tr com.mx co.in net.in org.in gov.in co.jp co.kr co.za co.nz com.sg com.my com.ph com.vn com.tw com.hk com.ar com.co com.pe com.sa com.eg com.ng com.bd com.np com.lk co.id or.id go.id ac.id co.th in.th com.ua co.il com.qa com.kw com.bh com.om ae.org uk.com us.com eu.com ru.com sa.com za.com br.com cn.com de.com in.net'.split())
FREE=set('vercel.app netlify.app pages.dev workers.dev web.app firebaseapp.com github.io gitlab.io blogspot.com weebly.com wixsite.com 000webhostapp.com webflow.io herokuapp.com glitch.me repl.co replit.app onrender.com surge.sh r2.dev azurewebsites.net windows.net cloudfront.net amazonaws.com appspot.com square.site godaddysites.com myshopify.com wordpress.com tumblr.com duckdns.org ngrok.io ngrok-free.app trycloudflare.com ipfs.io dweb.link webadorsite.com sites.google.com docs.google.com forms.gle framer.app framer.website typedream.app notion.site carrd.co mystrikingly.com my.id is-a.dev eu.org no-ip.org ddns.net hopto.org zapto.org sytes.net'.split())
def host(u): 
    u=u.strip().lower(); u=re.sub(r'^[a-z]+://','',u); return re.split(r'[/?#]',u)[0].split('@')[-1].split(':')[0].strip('.')
def reg(h):
    p=h.split('.'); 
    for n in (4,3,2):
        if '.'.join(p[-n:]) in FREE and len(p)>n: return '.'.join(p[-n-1:])
    if 'blogspot' in p: i=p.index('blogspot'); return '.'.join(p[max(0,i-1):])
    n=3 if '.'.join(p[-2:]) in MULTI else 2; return '.'.join(p[-n:])
def side(h): return int(hashlib.md5(reg(h).encode()).hexdigest(),16)%5
if __name__=='__main__':
    bad=[x.strip() for f in ('phishing-domains-ACTIVE1.txt','phishing-domains-ACTIVE2.txt') for x in open(L+f,encoding='utf8',errors='replace')]; links=[x.strip() for x in open(L+'phishing-links-ACTIVE1.txt',encoding='utf8',errors='replace')]
    top=[x.strip() for x in open([L+f for f in __import__('os').listdir(L) if f.startswith('zer0h')][0],errors='replace')]; T=[]
    for i,l in enumerate(csv.reader(open([L+f for f in __import__('os').listdir(L) if 'malicious' in f][0],encoding='utf8',errors='replace'))):
        if len(l)==2 and l[1]=='good': T.append(l[0])
    import glob; C=[]
    for f in glob.glob('../data/g2/testlists/lists/*.csv'):
        for x in csv.reader(open(f,encoding='utf8',errors='replace')):
            if x and x[0].startswith('http'): C.append(x[0])
    phish=set(host(x) for x in links)|set(host(x) for x in bad); topreg=set(reg(x) for x in top[:100000])
    print('phishing domains',len(bad),'links',len(links),'good urls',len(T),'test lists',len(set(C)),'free hosting share',round(sum(1 for x in bad if reg(x)!='.'.join(x.split('.')[-2:]) and any(x.endswith('.'+f) for f in FREE))/len(bad),2))
    rows=[(x,1,'domain') for x in random.sample(bad,150000)]+[(x,1,'link') for x in links]+[(x,0,'top') for x in random.sample(top,170000)]+[(x,0,'url') for x in random.sample(T,120000)]+[(x,0,'list') for x in set(C)]
    rows=[r for r in rows if r[1]==1 or host(r[0]) not in phish]; rows=[r for r in rows if not(r[1]==1 and reg(host(r[0])) in topreg and not any(host(r[0]).endswith('.'+f) for f in FREE))]; json.dump(rows,open('out/links.json','w')); print(len(rows)); import collections; print(collections.Counter(r[2] for r in rows))
