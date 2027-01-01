import csv,json,math; T='../data/g2/tidy/data/2020/2020-05-12/'; L=[]
km=lambda a,b,c,d: 111.2*math.hypot(a-c,((b-d+540)%360-180)*math.cos(math.radians(a)))
for r in csv.DictReader(open(T+'volcano.csv')): y=r['last_eruption_year']; L.append([r['volcano_name'],r['primary_volcano_type'].rstrip('?').replace('(es)','').replace('(s)',''),None if y=='Unknown' else int(y),r['country'],round(float(r['latitude']),3),round(float(r['longitude']),3),int(r['elevation'])])
E={}
for r in csv.DictReader(open(T+'eruptions.csv')):
    y=r['start_year']; o=E.setdefault(r['volcano_number'],[r['volcano_name'],round(float(r['latitude']),3),round(float(r['longitude']),3),None])
    if r['eruption_category']=='Confirmed Eruption' and y not in('','NA') and (o[3] is None or int(y)>o[3]): o[3]=int(y)
P=[(r['Volcano Name'],r['Country'],float(r['Latitude']),float(r['Longitude']),int(float(r['Elev'] or 0)),r['Type'],r['Status']) for r in csv.DictReader(open('out/volcano_db.csv')) if r['Latitude']]
near=lambda la,lo,d: next((x for x in L if abs(x[4]-la)<.2 and km(la,lo,x[4],x[5])<d),None); a=b=0
for o in E.values():
    x=near(o[1],o[2],6)
    if x: 
        if o[3] is not None and (x[2] is None or o[3]>x[2]): x[2]=o[3]
        continue
    p=min(P,key=lambda p:km(o[1],o[2],p[2],p[3])); L.append([o[0],'Stratovolcano' if o[0]=='Taftan' else p[5] if km(o[1],o[2],p[2],p[3])<10 else 'Volcano',o[3],p[1] if km(o[1],o[2],p[2],p[3])<60 else '',o[1],o[2],p[4] if km(o[1],o[2],p[2],p[3])<10 else 0]); a+=1
for p in P:
    if p[6] in('Pleistocene','Pleistocene-Fumarol') or near(p[2],p[3],12) or any(x[0].lower()[:6]==p[0].lower()[:6] and p[0]!='Unnamed' and km(p[2],p[3],x[4],x[5])<150 for x in L): continue
    L.append([p[0],p[5],None,p[1],round(p[2],3),round(p[3],3),p[4]]); b+=1
json.dump(dict(about='Volcanoes active in the last 10,000 years: Smithsonian Institution Global Volcanism Program, Volcanoes of the World (2020 list, completed with an older list). Name, type, last known eruption, country, latitude, longitude, height m.',v=L),open('../../server/data/volcanoes.json','w'),ensure_ascii=False,separators=(',',':')); print(len(L),'added from eruptions',a,'from older list',b,[x for x in L if 24<x[4]<37 and 55<x[5]<75])
