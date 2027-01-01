# Is this message a scam? Real reported scam texts (IMC 2025, 33,869), labelled SMS (Mishra and Soni 2022), Roman Urdu set (Siddiq 2026), ordinary requests and comments.
import csv,re,json,random,hashlib,numpy as np,openpyxl,collections,sys; csv.field_size_limit(10**8); random.seed(7)
G='../data/g2/'
URL=re.compile(r'(?:https?://|www\.)\S+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|xyz|top|online|site|shop|club|live|app|dev|link|click|co|io|me|ly|gl|in|pk|uk|us|ru|cn|tk|ml|ga|cf|gq|vip|cc|biz|store|gd|pw|icu|buzz|cyou|support|help|page|web|cloud|gov|edu)\b(?:/\S*)?',re.I)
def norm(t):
    t=t.lower().replace('’',"'"); t=re.sub(r'<\s*url\s*>',' urltok ',t); t=re.sub(r'<\s*phone_number\s*>',' phonetok ',t); t=re.sub(r'<\s*(date_time|named_entity|email[^>]*|location|person|[a-z_]+)\s*>',' ',t)
    t=re.sub(r'\S+@\S+\.\S+',' mailtok ',t); t=URL.sub(' urltok ',t); t=re.sub(r'\+?\d[\d\s().-]{7,}\d',' phonetok ',t); t=re.sub(r'(?:rs\.?|pkr|usd|eur|gbp|inr|aed|sar|[$£€₹])\s*\d[\d,.]*|\d[\d,.]*\s*(?:rs|pkr|rupees|rupay|rupy|dollars?|euros?|pounds?|lakh|crore|lac)\b',' moneytok ',t); t=re.sub(r'\d+',lambda m:' num%d '%min(6,len(m.group())),t); return re.sub(r'\s+',' ',re.sub(r"[^\w'\u0600-\u06ff]+",' ',t)).strip()
def key(t): return re.sub(r'\b(?:num\d|urltok|phonetok|moneytok|mailtok)\b|[\W\d_]+',' ',t).split()
def tmpl(t): # near duplicates share a template: compare the set of words
    k=key(norm(t)); return ' '.join(k[:14])
rows=[]
for x in csv.DictReader(open(G+'imc25/dataset/final_dataset_output.csv',encoding='utf8',errors='replace')):
    if x['scam_type'] in ('spam',''): continue
    rows.append((x['text'],1,'imc',x['language'],x['scam_type'],x['time'][:10]))
for x in csv.DictReader(open(G+'mendeley/data/Dataset_5971.csv',encoding='utf8',errors='replace')):
    l=x['LABEL'].lower(); rows.append((x['TEXT'],0 if l=='ham' else 1,'sms-'+l,'English','spam' if l=='spam' else ('others' if l!='ham' else ''),''))
ws=openpyxl.load_workbook(G+'scamsathi/phishing_dataset_1000.xlsx').active
for r in list(ws.iter_rows(values_only=True))[1:]: rows.append((r[1],int(r[2]),'roman','Roman Urdu',str(r[3]),''))
for l in open('../data/gh/massive-x/1.1/data/en-US.jsonl'): d=json.loads(l); rows.append((d['utt'],0,'massive','English','',d['partition']))
for r in json.load(open('../data/gh/oos-eval/data/data_full.json'))['train']: rows.append((r[0],0,'clinc','English','',''))
rc=[re.sub(r',(Positive|Negative|Neutral|Neative).*$','',l,flags=re.I).strip('"\n ') for l in open('../data/gh/Roman-Urdu-Dataset/Dataset/Roman Urdu DataSet.csv',encoding='utf8',errors='replace')]; rows+= [(t,0,'comment','Roman Urdu','','') for t in rc if 12<len(t)<240]
seen=set(); out=[]
for r in rows:
    n=norm(r[0]); 
    if len(n)<8 or (n,r[1]) in seen: continue
    seen.add((n,r[1])); out.append((n,)+r[1:]+(tmpl(r[0]),))
print(len(rows),'->',len(out)); c=collections.Counter((x[2],x[1]) for x in out); print(c); json.dump(out,open('out/scam.json','w'),ensure_ascii=False)
yr=collections.Counter(x[5][:4] for x in out if x[2]=='imc'); print(sorted(yr.items()))
