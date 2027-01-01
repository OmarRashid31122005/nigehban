import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { parse, understand, language } from '../public/js/intent.js'; import { loadModel } from '../public/js/nlu.js'; import { placesIn } from '../server/geo.js';
// [sentence, intent, place or null]
export const CASES = `What is happening right now?|brief|
what's going on in the world|brief|
kya ho raha hai duniya mein|brief|
top incidents|brief|
give me a summary of today|brief|
دنیا میں کیا ہو رہا ہے|brief|
Is Karachi safe right now?|place|Karachi
karachi mein halat kaise hain|place|Karachi
check lahore|place|Lahore
kya islamabad mehfooz hai|place|Islamabad
any danger in Tokyo|place|Tokyo
کیا کوئٹہ محفوظ ہے|place|Quetta
is my home safe|place|
weather in Dubai|weather|Dubai
Karachi ka mausam kaisa hai|weather|Karachi
will it rain in London tomorrow|weather|London
کراچی میں موسم کیسا ہے|weather|Karachi
aaj lahore mein kitni garmi hai|weather|Lahore
lahore ki air quality|air|Lahore
what is the AQI in Delhi|air|Delhi
لاہور میں سموگ|air|Lahore
latest earthquake|quakes|
earthquakes near Japan above 5|quakes|Japan
quetta mein zalzala aya kya|quakes|Quetta
کیا آج زلزلہ آیا|quakes|
show earthquakes in Turkey|quakes|Turkey
who was affected by the quake|impact|
how many people felt the earthquake impact in Quetta|impact|Quetta
zalzale se kitne log mutasir huay|impact|
What if M7.5 hits Quetta?|scenario|Quetta
what if a magnitude 8 earthquake hits Istanbul|scenario|Istanbul
agar karachi mein 7 ka zalzala aaye to kya hoga|scenario|Karachi
اگر کوئٹہ میں 7 شدت کا زلزلہ آئے|scenario|Quetta
simulate magnitude 6.5 in San Francisco|scenario|San Francisco
aftershock chances|aftershock|
will there be aftershocks in Quetta|aftershock|Quetta
how accurate are your forecasts|accuracy|
kitni sahi hoti hai forecast|accuracy|
b-value of Hindu Kush|seismicity|Hindu Kush
earthquake history of Quetta|seismicity|Quetta
earthquake risk in San Francisco|seismicity|San Francisco
news about Iran|news|Iran
pakistan ki khabrein|news|Pakistan
latest headlines|news|
پاکستان کی خبریں|news|Pakistan
Where is GPS being jammed?|gps|
gps interference map|gps|
gps kahan kharab hai|gps|
any dark ships|sea|
ships that stopped transmitting|sea|
mashkook jahaz dikhao|sea|
any aircraft circling|circling|
When can I see the ISS from Lahore?|passes|Lahore
iss karachi se kab nazar aaye ga|passes|Karachi
who is in space|space|
space weather|space|
next rocket launch|launches|
dollar ka rate|markets|
gold price today|markets|
bitcoin price|markets|
ڈالر کتنے کا ہے|markets|
newest cyber threats|cyber|
internet cables of Pakistan|cables|Pakistan
Tell me about Pakistan|country|Pakistan
country profile of Egypt|country|Egypt
turkey ke bare mein batao|country|Turkey
distance between Karachi and Dubai|distance|Karachi
how far is Lahore from London|distance|Lahore
karachi se islamabad kitna door hai|distance|Karachi
check website neduet.edu.pk|recon|
track flight PK301|find|
where is flight PIA301|find|
show me Singapore|goto|Singapore
karachi dikhao|goto|Karachi
take me to New York|goto|New York City
کراچی دکھاؤ|goto|Karachi
turn on rain radar|layers|
switch off satellites|layers|
barish wala radar on karo|layers|
ships hatao|layers|
nuclear plants on karo|layers|
show ships near Singapore|showLayer|Singapore
show nuclear plants|showLayer|
open the 3D globe|mode|
2d map|mode|
satellite map|basemap|
clear the map|preset|
sab band karo|preset|
aviation mode|preset|
replay last week|replay|
pichle hafte ka replay chalao|replay|
save Karachi as my home|addPlace|Karachi
Lahore ko mera ghar save karo|addPlace|Lahore
remove my home|removePlace|
show my places|myPlaces|
alert me if an earthquake above 5 hits near Quetta|addRule|Quetta
Quetta ke qareeb 5 se bara zalzala aaye to mujhe batana|addRule|Quetta
notify me about news mentioning floods|addRule|
tell me when there is a disaster in Bangladesh|addRule|Bangladesh
my alerts|rules|
delete all alerts|clearRules|
make a report for Pakistan|report|Pakistan
رپورٹ بناؤ|report|
export earthquakes csv|export|
share this view|share|
emergency number|emergency|
help|help|
tum kya kya kar sakte ho|help|
salam|hello|
thank you|thanks|
any floods in Bangladesh|disasters|Bangladesh
cyclone kahan hai|disasters|
anything serious going on in Asia tonight?|brief|Asia
koi khaas khabar hai kya|news|
is it safe to travel to Beirut|place|Beirut
mere ghar ke halat batao|place|
kal Multan mein barish hogi|weather|Multan
how hot is it in Jeddah|weather|Jeddah
is the air in Beijing bad today|air|Beijing
did the ground just shake in Chile|quakes|Chile
aaj kitne zalzale aaye|quakes|
Tokyo mein agar 8 magnitude ka zalzala aa jaye|scenario|Tokyo
which cities felt the Quetta earthquake|impact|Quetta
can I trust your predictions|accuracy|
jang ki khabrein sunao|news|
what are people saying about Ukraine|news|Ukraine
is there GPS spoofing near Cyprus|gps|Cyprus
which ships turned off their transponder|sea|
space station kab dikhega Peshawar se|passes|Peshawar
euro to pkr|markets|
sona kitne ka hai|markets|
how is the stock market doing|markets|
is google.com certificate ok|recon|
Faisalabad se Multan ka fasla|distance|Faisalabad
zoom in on Manila|goto|Manila
Murree le chalo|goto|Murree
hide the aircraft|layers|
jahaz band karo|layers|
satellite wala layer lagao|layers|
switch to globe view|mode|
make the map darker please|basemap|
add my office in Lahore|addPlace|Lahore
warn me if there is a cyclone near Karachi|addRule|Karachi
agar Karachi mein toofan aaye to mujhe khabar dena|addRule|Karachi
mere alerts dikhao|rules|
print a briefing pdf|report|
download the ships data|export|
ambulance number|emergency|
how do you work|help|
are there wildfires in Australia|disasters|Australia
لاہور سے کراچی کا فاصلہ|distance|Lahore
پشاور میں خطرہ ہے کیا|place|Peshawar
زلزلوں کی تازہ خبر|news|
سونے کی قیمت|markets|
what did I miss today|brief|
duniya ke halat batao|brief|
sab se bara masla kia hai abhi|brief|
should I be worried about Dhaka|place|Dhaka
Hyderabad mein sab theek hai|place|Hyderabad
do I need an umbrella in Manchester|weather|Manchester
Sialkot ki hawa saaf hai|air|Sialkot
strongest quake this week|quakes|
Nepal mein zalzala|quakes|Nepal
suppose a 7.8 strikes Kathmandu|scenario|Kathmandu
how big could the aftershocks be|aftershock|
do your forecasts actually work|accuracy|
read me the news on Sudan|news|Sudan
jamming near the Baltic|gps|Baltic Sea
suspicious vessels please|sea|
when will the space station fly over Karachi|passes|Karachi
is there a solar storm|space|
usd rate|markets|
petrol price|markets|
how long is it from Doha to Karachi|distance|Doha
fly to Cairo|goto|Cairo
Naran dikhao|goto|Naran
enable wind|layers|
satellites band karo|layers|
show all flights|showLayer|
go back to 2D|mode|
street map|basemap|
remember this place as school|addPlace|
let me know if a plane squawks emergency|addRule|
Karachi mein zalzala aaye to alert lagao|addRule|Karachi
stop all my alerts|clearRules|
create a sitrep|report|
copy link|share|
any volcano erupting|disasters|
what are you able to do|help|
کوئٹہ کا زلزلہ کتنے لوگ متاثر|impact|Quetta
اسلام آباد دکھاؤ|goto|Islamabad`.split('\n').map(l => l.split('|'));
test(`understands ${CASES.length} everyday requests in English, Roman Urdu and Urdu`, () => {
  const bad = CASES.filter(([s, i, p]) => { const r = parse(s), q = placesIn(s)[0]?.name || ''; return r.intent !== i || q !== (p || ''); }).map(([s, i, p]) => `${s} -> ${parse(s).intent}/${placesIn(s)[0]?.name || ''} (wanted ${i}/${p || ''})`);
  assert.deepEqual(bad, []);
});
test('numbers and language', () => {
  assert.equal(parse('alert me if an earthquake above 5.5 hits within 300 km of Quetta').args.mag, 5.5); assert.equal(parse('alert me if an earthquake above 5.5 hits within 300 km of Quetta').args.km, 300);
  assert.equal(parse('What if M7.5 hits Quetta?').args.mag, 7.5); assert.equal(parse('اگر کوئٹہ میں ۷ شدت کا زلزلہ آئے').args.mag, 7); assert.equal(parse('Quetta ke qareeb 5 se bara zalzala aaye to batana').args.mag, 5);
  assert.equal(parse('کراچی میں موسم کیسا ہے').lang, 'ur'); assert.equal(parse('karachi mein mausam kaisa hai').lang, 'ru'); assert.equal(parse('weather in karachi').lang, 'en');
});

const bin = readFileSync(new URL('../public/data/nlu.bin', import.meta.url)), nlu = loadModel(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), set = f => readFileSync(new URL(f, import.meta.url), 'utf8').trim().split('\n').map(l => l.split('|'));
test('every Solve tool can be asked for in plain words', () => { const S = set('./sentences-3.txt'), ok = S.filter(([q, i]) => understand(q, nlu).intent === i).length; assert.ok(ok / S.length >= 0.97, `${ok}/${S.length}`); });
test('rules and model together: at least 90% on both frozen sets of new sentences', () => { // sentences-2 was written after the model was finished
  for (const f of ['./sentences-1.txt', './sentences-2.txt']) { const S = set(f), ok = S.filter(([s, i]) => understand(s, nlu).intent === i).length; assert.ok(ok / S.length >= 0.9, `${f}: ${ok}/${S.length}`); }
  const ok = CASES.filter(([s, i]) => understand(s, nlu).intent === i).length; assert.ok(ok / CASES.length > 0.98, `${ok}/${CASES.length}`);
});
test('misspelled places are found, ordinary words are not turned into cities', () => {
  for (const [s, p] of [['islmabad me barish', 'Islamabad'], ['peshwar ka mosam', 'Peshawar'], ['karchi', 'Karachi'], ['kuch tehraan ke bare me', 'Tehran'], ['hunza le chalo', 'Hunza']]) assert.equal(placesIn(s)[0]?.name, p); for (const s of ['what should i wear today', 'mujhe bohat neend aa rahi hai', 'play some music please', 'kya haal hai bhai']) assert.deepEqual(placesIn(s), []);
});
test('learns the wording a user picked', () => { const t = 'zara dunya pe nazar to daalo', L = [[nlu.features(t), 'brief', t]]; assert.equal(understand('zara dunya pe nazar daalo to', nlu, L).intent, 'brief'); assert.notEqual(understand('karachi ka mausam', nlu, L).intent, 'brief'); });
test('alerts about daily life are not confused with disaster alerts', () => { for (const [s, o] of [['karachi me aqi kharab ho to khabar dena', 'Air quality'], ['tell me when heavy rain is coming to Lahore', 'Rain'], ['multan mein bohat garmi ho to mujhe batana', 'Heat and cold']]) { const r = understand(s, nlu); assert.equal(r.intent, 'addRule', s); assert.equal(r.args.only, o, s); } assert.equal(understand('alert me if a quake above 5 hits near Quetta', nlu).args.type, 'quake'); });

test('tells Roman Urdu from English', () => {
  for (const s of ['taza khabrein sunao', 'gps jamming wali layer dikhao', 'quetta me zalzala', 'mausam', 'globe dikhao', 'link copy kar do', 'yar lahore ka mosam kesa hai aj', 'bhai zara chk krna karachi ka scene']) assert.equal(language(s), 'ru', s);
  for (const s of ['karachi weather', 'latest quakes', 'tell me about iran', 'show ships near karachi', 'is peshawar safe', 'what is happening in turkey']) assert.equal(language(s), 'en', s); assert.equal(language('کراچی کا موسم'), 'ur');
});
test('a word is a place only when the sentence uses it as one', () => {
  const n = s => placesIn(s)[0]?.name; for (const s of ['taza khabrein sunao', 'what a nice day', 'sari dunya ka haal', 'kaam ho gaya hai', 'is the weather calm today', 'باتھ روم میں روشنی بند کرو', 'میں اس گانے کو پسند کرتا ہوں']) assert.equal(n(s), undefined, s);
  for (const [s, p] of [['weather in nice', 'Nice'], ['hyderabad me barish', 'Hyderabad'], ['earthquakes in california', 'California'], ['bay of bengal me toofan', 'Bay of Bengal'], ['ٹوکیو میں زلزلہ', 'Tokyo'], ['شکاگو کا موسم', 'Chicago'], ['ملیر میں بارش', 'Malir, Karachi'], ['اسلام اباد کا موسم', 'Islamabad'], ['abotabad', 'Abbottabad']]) assert.equal(n(s), p, s);
  assert.equal(placesIn('hyderabad me barish')[0].cc, 'PK'); assert.equal(placesIn('weather in hyderabad today')[0].cc, 'IN');
});
test('everyday phrases that were misread before', () => { for (const [s, i] of [['2+2 kitna hota hai', 'math'], ['what is 12 * 7', 'math'], ['take me to the red sea', 'goto'], ['Multan mein garmi zyada ho to batana', 'addRule'], ['news about Turkey', 'news'], ['ping me if there is a quake over 6 in turkey', 'addRule'], ['fog near Sheikhupura tonight', 'weather'], ['what is new in china', 'news'], ['track PK-300', 'find'], ['call me on 0300-1234567', 'unknown']]) assert.equal(understand(s, nlu).intent, i, s); assert.equal(placesIn('abotabad safe hai')[0]?.name, 'Abbottabad'); });

test('an alert request gets the right kind of alert', () => { for (const [s, k] of [['Quetta ke qareeb 5 se bara zalzala aaye to mujhe batana', 'quake'], ['jab bhi lahore me zalzala aye mujhe message karna', 'quake'], ['alert me about earthquakes above 6 in Japan', 'quake'], ['notify me about any cyclone near Gwadar', 'disaster'], ['let me know when news mentions NED', 'news'], ['send me a notification for hijacked planes', 'emergency'], ["tell me when there's shaking near my home", 'shaking'], ['alert me if anything serious happens near Karachi', 'incident'], ['Karachi me aqi kharab ho to batana', 'check']]) { const r = understand(s, nlu); assert.equal(r.intent, 'addRule', s); assert.equal(r.args.type, k, s); }
  for (const s of ['alert me in three hours', 'remind me to buy milk', 'mujhe teen ghante me khabardar karo']) assert.notEqual(understand(s, nlu).intent, 'addRule', s); });
