// Understands everyday requests in English, Roman Urdu and Urdu without any AI service.
// parse(text)            rules only: { intent, lang, args }
// understand(text, nlu)  rules plus the small on-device model (nlu.js). On 159 new sentences the rules alone chose the
//                        right action 57% of the time, together 92% (docs/ALGORITHMS.md).
import { language } from './langid.js';
export { language };
export const LAYER_WORDS = [
  ['airGlobal', /global (flights?|aircraft|planes?)|all (the )?(flights?|planes?|aircraft)( in the world)?|poori dunya ke jahaz/], ['mil', /military|fauji|فوجی/],
  ['gps', /gps|jamming|jam\b|جی پی ایس/], ['sea', /dark (ships?|vessels?)|unusual ships?|suspicious (ships?|vessels?)|مشکوک/],
  ['ships', /ships?|vessels?|boats?|jahaz (sea|samundar)|bahri jahaz|samundri jahaz|بحری/], ['cables', /cables?|undersea|کیبل/], ['air', /aircraft|planes?|flights?|hawai jahaz|\bjahaz\b|tayyar[ae]|طیار|پرواز/],
  ['sats', /satellites?|starlink|سیٹلائٹ/], ['launches', /launch(es)?|rockets?|راکٹ/], ['quakes', /earth ?quakes?|quakes?|zalzal[aeoy]+|زلزل/],
  ['fires', /wild ?fires?|fires?|aag\b|آگ/], ['events', /volcano(es)?|natural events?|storms?|toofan|طوفان/], ['gdacs', /disasters?|disaster alerts?|floods?|sailab|آفت|سیلاب/],
  ['rain', /\brain|radar|barish|بارش/], ['wind', /winds?\b|hawa\b|ہوا/], ['night', /day.?night|night line|terminator|din raat/], ['news', /news|khabr\w*|خبر/], ['cyber', /cyber|botnet|hack/],
  ['cams', /cams?|cameras?/], ['nuclear', /nuclear|reactors?|atomi|ایٹمی/], ['power', /power (plants?|stations?)|bijli ghar|بجلی گھر/], ['ports', /\b(sea ?)?ports?\b|bandargah|بندرگاہ/], ['incidents', /incidents?/], ['places', /my places|meri jagah/], ['impact', /overlay|shaking zones?/],
];
const layersIn = s => { const out = []; let t = s; for (const [id, re] of LAYER_WORDS) if (re.test(t)) { out.push(id); t = t.replace(re, ' '); } return out; };
const number = (re, s) => { const m = s.match(re); return m ? parseFloat(m[1] ?? m[2]) : undefined; };
const DIG = s => s.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const HOME = [['Home', /\b(my )?(home|ghar)\b|گھر/], ['Office', /\b(my )?(office|daftar)\b|دفتر/], ['School', /\bmy (school|university|uni)\b/]];

// The Solve tools: one narrow word rule each. The small model covers all other ways of asking.
const M = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const TOOL = [
  ['t_connect', /\b(telegram|discord|slack|webhooks?)\b(?!.{0,24}(says?|said|keh|likha|claim))|ٹیلی ?گرام|(warnings?|alerts?|alarms?).{0,24}calendar|calendar.{0,24}(warnings?|alerts?|alarms?)/], ['t_developer', /\bapi\b|\brss\b|\bembed\b|\bwidget\b|developer/],
  ['t_guide', /(saa?np|snake|dog|kutt\w*|scorpion|bichu|animal|monkey).{0,24}(kaat|\bbit\b|bite|stung|sting)|gas ?(leak|ki boo|ki bu)|smell gas|swallowed|zehr (pi|kha)|poison(ed|ing)|drown|doob (gay|gai|raha)|haddi toot|broken (bone|leg|arm)|emergency (bag|kit)|sticking out|کتے نے|گیس کی بو|زہر|ڈوب گ|ہڈی ٹوٹ|first aid|ibtidai tibbi|\bcpr\b|not breathing|stopped breathing|saa?ns nahi|khoon (nahi|bahut|beh)|bleeding|chok(ing|ed)|current lag|electric shock|heat ?stroke|\bjal (gay[aie]|gai)|behosh|unconscious|سانپ|خون نہیں رک|بے ہوش|کرنٹ لگ|جل گ|(what (should|do|to) (i|we)?.{0,8}do|kya kar(na|un|ein|en)).{0,40}(earthquake|quake|flood|fire|cyclone|z[ae]l?z[aei]l|sailab|toofan)|(earthquake|quake|flood|fire|cyclone|z[ae]l?z[aei]l\w*|sailab|\baag\b|toofan|زلزل\S*|سیلاب|آگ|طوفان).{0,30}(what (should|do|to) (i|we)?.{0,6}do|kya kar(na|un|ein|en)|کیا کر(نا|وں|یں))/],
  ['t_scam', /\bscams?\b|phish|\bfraud|dhok[ae]|(message|sms|msg|link|text|call|email|پیغام|میسج|لنک).{0,34}(asli|naqli|fake|genuine|fraud|اصلی|فراڈ|جعلی|دھوک)|(fake|real).{0,14}(sms|message|link|call)|(check|look at|open|click).{0,16}(this |the |is )?(link|sms|message)\b|(link|sms|message).{0,20}(click|check it)|فراڈ|دھوک[اہے]|(won|jeeta).{0,24}(rupees|rs\b|prize|lottery|inaam)/],
  ['t_rumour', /rumou?r|\bafwah|افواہ|fact.?check|debunk|is (it|this|that) (true|right|real)\b|true or false|(sach|jhoot\w*) (hai|khabar)|khabar (sach|jhoot)|سچ|kya waqai|forwarded that|(aunt|uncle|people|log|whatsapp|facebook).{0,24}(says?|said|saying|keh rahe).{0,40}(quake|zal|flood|sailab|cyclone|toofan|dam|blast|dhamaka|war)/],
  ['t_moon', /\b(new moon|crescent|hilal|moon ?sight\w*|ramadan|ramzan|shawwal|muharram|rabi ul|zil ?hajj?)\b|\beid\b.{0,20}(moon|chand|kab|when)|(when|kab).{0,16}\beid\b|\bchand (kab|nazar|dikh|ho gaya|ki)|(عید|رمضان|شوال|محرم).{0,14}(چاند|کب)|چاند (کب|نظر|ہو)|چاند نظر/], ['t_prayer', /\b(namaz|nimaz|salah|salat|prayers?|fajr|zuhr|zohar|dhuhr|maghrib|isha|iftar\w*|sehri|suhoor|azan|adhan|qibla\w*|kibla|jumma? time)\b|\basr\b|نماز|فجر|ظہر|عصر|مغرب کا|عشاء|افطار|سحری|قبلہ|اذان/],
  ['t_tonight', /star ?gaz|night sky|meteor|shooting stars?|eclipse|grahan|گرہن|constellation|(planets?|mars|venus|jupiter|saturn|mercury).{0,24}(tonight|visible|\bup\b|see)|sayyar[ae]|sitar[ae]\b|milky way|ستارے|سیارے/], ['t_tsunami', /tsunami|\bsunami|سونامی/], ['t_drone', /\bdrones?\b(?!.{0,8}(strike|attack|hamla))|ڈرون(?!.{0,4}حمل)|quadcopter|\buav\b|\bmavic\b|\bdji\b/],
  ['t_shadow', /\bshadows?\b|\bsay[ae]\b|سائے|sun(’s|'s)? (position|angle|direction)|when was this (photo|picture|video|image)|(photo|picture|video|selfie).{0,20}\b(taken|filmed)\b/], ['t_satellite', /before and after|\bthen and now\b|(satellite|space).{0,40}(compare|changed?|before|old|years|since)|compare.{0,20}satellite|(has|did).{0,30}changed?\b|changed since|pehle aur (ab|baad)|پہلے اور (بعد|اب)|night ?lights/],
  ['t_spray', /\bspray|pesticide|herbicide|insecticide|chirk|سپرے|اسپرے/], ['t_field', /\bndvi\b|crop health|fasal ki (haa?lat|sehat)|(my|mera|mere|meri).{0,12}(field|farm|khet|fasal|crop).{0,30}(satellite|space|weak|health|kamzor)|satellite.{0,20}(khet|fasal|field|farm|crop)|(weak|kamzor).{0,20}(field|farm|khet|fasal)|(کھیت|فصل).{0,20}سیٹلائٹ|سیٹلائٹ.{0,20}(کھیت|فصل)/],
  ['t_cropweather', /\b(rust|blight|mildew|jhulsa|kungi)\b|کنگی|جھلساؤ|growing degree|(crop|wheat|potato\w*|tomato\w*|cotton|rice|mango\w*|fasal|gandum|aa?loo|sarson|tama?tar|فصل|گندم|آلو).{0,34}(bimari|disease|\bpala\b|frost|kohra|kharab|damage|kill|پال|بیماری)|frost.{0,30}(crop|potato|wheat|tomato|mango|field|fasal)/],
  ['t_cattle', /\b(cows?|cattle|buffalo\w*|livestock|goats?|bhains\w*|gaay|gay(e|on)|maweshi\w*|janwar\w*|dairy)\b|\bmilk\b.{0,20}(down|drop|less|heat)|(doodh).{0,14}(kam|ghat)|گائے|بھینس|مویشی|جانور/], ['t_water', /irrigat|abpashi|آبپاشی|tube ?well|ٹیوب ?ویل|next watering|(wheat|cotton|rice|maize|crop|field|lawn|garden|sugarcane|orchard|trees).{0,24}(need|give|want).{0,8}water|water(ing)? (my|the) (wheat|cotton|rice|maize|crop|field|lawn|garden|trees|plants)|(gandum|kapa?s|chaa?wal|dhaan|makk?ai|ganna|aa?loo|pyaa?z|fasal|khet|bagh|kinn?ow|گندم|کپاس|چاول|مکئی|گنے|فصل).{0,20}(pani|paani|پانی)|(agla|pehla) paa?ni/],
  ['t_solar', /\bsolar\b(?! (storm|flare|eclipse|wind|system.{0,12}planet))|سولر|photovolt|\d ?kw\b.{0,20}(panel|system)|\bpanels?\b.{0,20}(roof|chhat|kw|units|bill)|chhat par panel/], ['t_backup', /\bups\b|inverter|\bbatter(y|ies)\b|load ?shedding|لوڈ ?شیڈنگ|بیٹری|انورٹر/],
  ['t_heatwork', /\bwbgt\b|heat stress|work.?rest|rest breaks|(too hot|garmi|heat|dhoop|گرمی).{0,40}(\bwork|labou?r|mazdoor|training|cricket|football|practice|\bkaam\b|کام|مزدور)|(mazdoor|labou?r\w*|workers?|crew|cricket|football|practice|\bkaam\b|مزدور\S*).{0,40}(garmi|\bheat\b|\bhot\b|گرمی|dhoop)/], ['t_window', /(best|good|right|dry|acha) (day|time|days|din|waqt).{0,12}\b(to|for|ke liye)\b.{0,30}(concrete|slab|paint|plaster|roof|wash|laundry|picnic|barbecue|bbq|harvest|event|party|run|crane)|\b(lenter|lanter|concrete|slab)\b|لینٹر|\bpaint\b|kap[r]?[r]?ay?.{0,12}(sukh|sookh|dho)|barbecue|(when|kab).{0,20}(harvest|katai|wash (my )?clothes)/],
  ['t_airport', /\bmetar\b|\btaf\b|(flights?|parwaz\w*|پرواز\S*).{0,30}(delay|\blate\b|cancel|تاخیر|لیٹ)|(delay|late).{0,16}flights?|(airport|hawai adda|ایئرپورٹ).{0,30}(weather|mausam|\bfog|dhund|موسم|دھند|delay|visibility)|visibility at .{2,24}airport/], ['t_overhead', /(plane|aircraft|helicopter|jet|jahaz|flight|جہاز|ہیلی).{0,34}(just (went|flew)|overhead|(above|over) (me|us|my|our)|upar se|ghar ke upar|گھر کے اوپر)|(above|over) (me|us|my (house|home|head)).{0,30}(plane|aircraft|helicopter|jet)|(ghar|sar) ke upar|upar se.{0,14}jahaz|گھر کے اوپر/],
  ['t_boat', /\b(high |low )?tides?\b|wave height|how (rough|calm|high).{0,16}(sea|water|waves)|\blehr\w*|sea conditions|(go|going|take|jana|jayein|ja sakt\w+).{0,24}(to sea|fishing|sailing|samandar|\bboat\b)|(boat|kashti).{0,24}(out|safe|le ja)|samandar.{0,18}(kaisa|jana|ja |halat|shikar|mausam)|machh?li\w*.{0,14}(pakar|shikar)|مچھلی.{0,8}(پکڑ|شکار)|لہریں|سمندر.{0,10}(جا|کیسا)|مد و جزر/],
  ['t_ships', /(ships?|vessels?|jahaz|جہاز).{0,30}(waiting|anchored|\bdoing\b|khar[ae]|at port|queue|congest)|\b(port|harbou?r|bandargah|بندرگاہ).{0,30}(congest|queue|busy|traffic|rush|jahaz|جہاز)|fishing (boats?|vessels?|fleet)|illegal fishing|loiter(ing)?.{0,24}(strait|sea|coast|port)/],
  ['t_internet', /\b(internet|wi-?fi|mobile data)\b.{0,24}(down|cut|shut|outage|\bout\b|blocked|band|bandh|slow|nahi|working|off)|(shutdown|outage|blackout).{0,16}internet|\bnet\b.{0,20}(bandh?|nahi chal|kyun nahi)|انٹرنیٹ.{0,14}(بند|نہیں)|\bis \w+ offline\b/], ['t_tuned', /\becmwf\b|\bgfs\b|weather (models?|apps?)\b|(which|best|most accurate|whose|kaunsi|kaunsa).{0,24}(forecast|weather model|peshgoi|\bmodel\b)|(forecast|peshgoi).{0,14}(best|most accurate)/],
  ['t_signals', /\bbreaking\b|developing stor|phail rahi|\bviral\b|early (signals?|warnings?)|emerging (events?|stor)|پھیل رہی|بریکنگ/], ['t_sites', /\b(my|our|all|meri|mere|hamari|hamare|tamam|sab|these)\b.{0,16}(branch\w*|suppliers?|warehouses?|stores|offices|sites|factories|dukan\w*|employees|staff|camps|schools|locations)\b|supply chain|list of (offices|places|sites|branches)|برانچ|شاخیں/],
  ['t_evidence', new RegExp(`\\b(insurance|court|bima)\\b.{0,40}(claim|proof|weather|mausam|saboot|record)|(weather|rain) (proof|evidence)|\\b(us din|that day)\\b|اس دن|(rain|wind|hail\\w*|storm|barish|hawa|toofan|weather|mausam|quake|zalzala|snow).{0,50}\\b\\d{1,2}(st|nd|rd|th)? ${M},? (19|20)\\d\\d|\\b\\d{1,2}(st|nd|rd|th)? ${M},? (19|20)\\d\\d.{0,40}(rain|wind|hail|storm|barish|hawa|toofan|weather|mausam|quake|zalzala)|(how much|how strong|prove).{0,30}(did|was|it hail|rained|fell)`)],
  ['t_date', new RegExp(`(usually|normally|typically|on average|aam tor par|عام طور پر).{0,60}|(chance|odds) of rain.{0,20}\\b(\\d{1,2} ${M}|${M} \\d{1,2})|average (weather|temperature|rain\\w*)|(wedding|marry|shaa?di|event|match).{0,30}\\b(\\d{1,2}(st|nd|rd|th)? ${M}|${M} \\d{1,2})`)],
  ['t_trip', /motorway|\bm-?[1-9]\b.{0,20}(to|fog|smog|dhund|road)|road ?trip|driv(e|ing) (from|to|down|up)|by (road|car|bus)\b|\bse\b.{2,30}\b(gaa?ri|safar|raste|rasta|driv\w*)|raste (par|mein|ka)|\broad\b.{0,16}(from|to) |موٹروے|راستہ|راستے|سے .{2,18} کا سفر/], ['t_country', /travel(l?ing)? (advice|advisory|warning|ban|alert)|advise against|\btourists?\b|\bembassy\b|government.{0,24}travel|safar.{0,12}mana|(ghoomne|ghumne) (jana|ja)|سفر.{0,16}(ہدایات|پابندی)/],
  ['t_people', /population (within|around|near|density|of (this|the) area|in (this|the) area)|\babaa?di\b|آبادی|(how many|number of) (people|residents|inhabitants).{0,16}(live|within|around|near|in a)|kitne log (rehte|rahte|hain$)|کتنے لوگ (رہتے|ہیں)/],
  ['t_drought', /\bdrought|khushk ?saa?li|خشک سالی|drier than|how dry|rain\w* (deficit|shortage)|(barish|rain\w*|بارش).{0,24}(less than|kam hui|kam hai|below|compared|than usual|than normal|کم)|sookha (par|hai)/], ['t_outside', /\buv\b|sun ?burn|\bdengue|ڈینگی|(kids?|children|bach\w*|baby|son|daughter|asthma\w*|بچ\S*).{0,30}(outside|outdoors|indoors|bahar|park|باہر)|(healthy|sehat).{0,24}(outside|walk|bahar)|(outside|bahar|walk).{0,24}(healthy|sehat)/],
  ['t_risk', /(buy|build|purchase|invest|kharid\w*|banaa?n?\w*|lena|lun|خرید\S*|بنان\S*|لین\S*).{0,34}(house|home\b|\bland\b|\bplot|property|flat\b|apartment|\bghar\b|zamee?n|makaa?n|گھر|زمین|پلاٹ|مکان)|(house|\bland\b|\bplot|property|apartment|\bghar\b|zamee?n|makaa?n|گھر|زمین|پلاٹ|مکان).{0,28}(buy|build|kharid|banaa?n|\blena\b|\blun\b|خرید|بنان|لین)|(hazard|property|disaster) (risk|report|profile|map)|next \d+ years|\d+ (saal|سال) (mein|me|میں)/],
];
const LINKY = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(xyz|top|online|site|shop|club|live|click|link|vip|cc|icu|buzz|info|net|com|pk|in|co|org)\b)/i;
export function toolRule(s, raw) { if (/space ?station|\biss\b|starlink/.test(s) || /(link|map|view).{0,16}(whatsapp|share|copy|bhej)/.test(s) && !/asli|fake|scam|fraud/.test(s)) return null; // a pasted message with a link, or one that asks for a PIN, is checked as a scam
  if (raw.split(/\s+/).length > 6 && LINKY.test(raw) && !/^(check|scan|is|look ?up|whois|recon)\b/i.test(raw.trim())) return 't_scam'; if (raw.length > 90 && /\b(pin|otp|cnic|account|prize|inaam|lottery|blocked|verify|bisp|8171)\b/i.test(raw)) return 't_scam'; if (LINKY.test(raw) && /scam|fraud|fake|safe|asli|dhok|phish/i.test(s)) return 't_scam';
  return TOOL.find(([, re]) => re.test(s))?.[0] || null;
}

export function parse(raw) {
  const lang = language(raw), s = DIG(raw).toLowerCase().replace(/[?؟!۔]/g, ' ').replace(/\s+/g, ' ').trim(), a = {};
  const R = (intent, args = {}) => ({ intent, lang, args: { ...a, ...args }, text: raw });
  const mag = number(/\b(?:m|mag(?:nitude)?)\s*(?:of )?\s*(\d(?:\.\d+)?)|(\d\.\d+|\b\d\b)\s*(?:magnitude|richter|شدت|shiddat|ka zalzala|کا زلزلہ|se (?:zyada|upar|bar[ae])|\+)/, s) ?? number(/\ba (\d\.\d)\b/, s) ?? number(/(?:above|over|than|at least|stronger than|شدت)\s*(\d(?:\.\d+)?)(?!\d*\s*km)/, s); if (mag != null && mag <= 10) a.mag = mag;
  const kmv = number(/(\d+(?:\.\d+)?)\s*(?:km|kilomet\w*|کلومیٹر)/, s); if (kmv) a.km = kmv;
  const depth = number(/depth (?:of )?(\d+)|(\d+)\s*km deep/, s); if (depth) a.depth = depth;
  const own = HOME.find(([, re]) => re.test(s)); if (own) a.saved = own[0];
  const quake = /quake|zalzal|tremor|seismic|زلزل/.test(s);

  if (/^(hi|hello|hey|salam|assalam\S*( o alaikum)?|aoa|السلام علیکم|سلام)\b.{0,12}$/.test(s) || /^(السلام|سلام)/.test(s)) return R('hello');
  if (/^(thanks?|thank you|shukriya|شکریہ|jazak\w*)/.test(s)) return R('thanks');
  if (/^(help|madad|مدد)$|what (can you|are you able to) do|kya kya kar|kia kar sak|kya kar sak|how (do|can) i use|how do you work|(teach|show) me how to use|kaise use|kaise istemal|kaise kaam kart|commands|کیا کر سکتے/.test(s)) return R('help');
  const sum = s.replace(/,/g, '').match(/(?:^|\s)(\(*-?\d[\d\s().]*(?:[-+*x×÷/^][\s(]*-?\d[\d\s().]*)+)(?=\s|$|=)/); if (sum && !/\d\s*-\s*\d+\s*-|^0\d{2,}|\d{6,}\s*-|-\s*\d{6,}/.test(sum[1].trim())) return R('math', { sum: sum[1].trim() });
  if (/^(stop|chup|quiet|be quiet|خاموش|stop (talking|speaking))$/.test(s)) return R('quiet');
  if (/emergency (number|contact|helpline)|ambulance|helpline|rescue number|madad ka number|ہیلپ لائن|ایمرجنسی نمبر/.test(s)) return R('emergency');

  // rules and saved places (before anything that merely mentions a quake or a place)
  if (/(delete|remove|clear|stop|hatao|band karo|khatam).{0,20}(alerts?|rules?)\b/.test(s)) return R('clearRules');
  if (/(show|list|my|meri|mere|kaun|dikhao).{0,14}(alerts?|rules?|notifications?)\b.{0,12}$/.test(s) && !/(alert me|when|if|jab|agar|disaster)/.test(s)) return R('rules');
  if (/alert me|notify me|(ping|message|text) me (if|when)|\b(ho|aye|aaye|aae|jaye|jae|barhe|badhe|gire|pare|pade) (to|tou|toh) (mujhe |mujhay )?(bata|btana|khabar|inform|alert|message)|tell me (when|if)|let me know|warn me|remind me (if|when)|mujhe (batana|bata dena|alert|khabar)|khabar (dena|kar)|alert (laga|set|bana|create)|(set|create|add|make) (an? )?(alert|rule)|اطلاع|خبردار|الرٹ لگا/.test(s)) {
    const t = alertType(s, raw); if (t) return R('addRule', t); // "alert me in three hours" is a timer, not a hazard alert
  }
  if (/(save|add|set|mark|remember|yaad|mehfooz|محفوظ).{0,40}(place|home|ghar|office|location|jagah|گھر|جگہ)|(ghar|office|home).{0,12}(save|add|set|laga)|گھر.{0,30}محفوظ/.test(s)) { const m = raw.match(/\b(?:as|named|called|naam)\s+["“']?([\p{L} ]{2,30})["”']?/iu); return R('addPlace', { name: a.saved || (m ? m[1].trim() : undefined) }); }
  if (/(remove|delete|hatao).{0,30}(place|home|ghar|office)/.test(s)) return R('removePlace', { name: a.saved });
  if (/^(my places|show my places|meri jag\S+.*|list places)$/.test(s)) return R('myPlaces');

  const tool = toolRule(s, raw); if (tool) return { ...R(tool), sure: true };

  // what-if and impact
  if (/what if|agar|scenario|simulate|hypothetical|suppose|اگر/.test(s) && (quake || a.mag || /\d(\.\d)? (strikes|hits)/.test(s))) return R('scenario');
  if (/after ?shock|baad ke jhatk|(aur|mazeed|dobara|phir|baad me).{0,14}jhatk|(more|further) (shaking|tremors|shocks)|another (big|strong) one|مزید جھٹک|آفٹر شاک/.test(s)) return R('aftershock');
  if (/trust (you|the|this)|(can|should) i (trust|believe)|bharosa|how (accurate|reliable|good).{0,30}(forecast|prediction|you|model)|track record|brier|been wrong|kitn[ai] (sahi|durust|accurate)|forecast (score|accuracy|ledger)|calibrat|forecasts?.{0,12}(work|right|correct)|(درست|صحیح).{0,20}پیش ?گوئی|پیش ?گوئی.{0,20}(درست|صحیح)/.test(s)) return R('accuracy');
  if (quake && /affect|impact|\bfelt\b|which cities|who|exposed|damage|kitne log|kis kis|people|nuqsan|asar|متاثر|نقصان/.test(s)) return R('impact');
  if (/b.?value|seismicity|gutenberg|catalog|zalzalon ki history|earthquake history|seismic (history|risk|hazard)|quake risk|risk of (an )?earthquake/.test(s)) return R('seismicity');

  // map control
  if (/^(please )?(take me|fly|zoom( in)?|go|move|jump) (over )?(to|on|into)\b/.test(s) && !/2 ?d|3 ?d|globe|flat|time|website|next|page/.test(s)) return { ...R('goto', { ids: [], on: true }), sure: true };
  if (/\b3 ?d\b|globe|تھری ڈی/.test(s) && !/what|how/.test(s)) return R('mode', { mode: '3d' });
  if (/\b2 ?d\b|flat map|ٹو ڈی/.test(s)) return R('mode', { mode: '2d' });
  if (/replay|time ?slider|rewind|play back|playback|pichl[ae] (hafte|week)|last week.{0,10}(play|show on)|ری پلے/.test(s)) return R('replay', { off: /stop|band|close|off/.test(s) });
  const base = /satellite (map|view|imagery|basemap)|sat(ellite)? map|imagery/.test(s) ? 'sat' : /hybrid/.test(s) ? 'hybrid' : /street|sarak/.test(s) ? 'streets' : /terrain|pahar/.test(s) ? 'terrain' : /dark(er)? (map|mode|basemap)|map.{0,8}dark/.test(s) ? 'dark' : null;
  if (base && !/ship|vessel/.test(s)) return R('basemap', { base });
  if (/^(reset|clear)( the)? (map|view|layers|everything)|sab (hatao|band|saaf)|سب (بند|ہٹا)/.test(s)) return R('preset', { name: 'Clear' });
  const pre = s.match(/\b(essentials|aviation|space|hazards|maritime|intel|weather|infrastructure|everything) (preset|mode|view|layers)/); if (pre) return R('preset', { name: pre[1][0].toUpperCase() + pre[1].slice(1) });
  const on = /\b(turn on|switch on|enable|activate|chalao|on karo|lagao|add layer|show layer)\b|آن کر|چلا/.test(s), off = /\b(turn off|switch off|disable|hide|band karo|band kar|hatao|off karo|remove layer|stop showing)\b|بند کر|ہٹا/.test(s);
  if (on || off) { const ids = layersIn(s); if (ids.length) return R('layers', { ids, on: !off }); }
  if (/share|copy (the )?link|send (this|the) (view|map|link)|link (do|copy)|لنک/.test(s)) return R('share');
  if (/report|sitrep|briefing (document|pdf)|رپورٹ/.test(s)) return R('report');
  if (/export|download.{0,12}(data|csv|geojson)|csv|geojson/.test(s)) return R('export', { ids: layersIn(s) });

  // questions about data
  if (/gps|jamming|spoofing|جی پی ایس/.test(s)) return R('gps');
  if (/dark (ship|vessel)|(ship|vessel|jahaz).{0,30}(transponder|signal|ais).{0,10}(off|band)?|turned off their|stopped transmitting|ais (gap|off)|suspicious (ship|vessel)|unusual ship|shadow fleet|rendezvous|mashkook|مشکوک/.test(s)) return R('sea');
  if (/circling|loitering|chakkar|holding pattern/.test(s)) return R('circling');
  if (/\biss\b|space station|(satellite|starlink).{0,20}(pass|overhead|see|visible|nazar)|when.{0,25}(pass over|see the)|خلائی اسٹیشن/.test(s)) return R('passes');
  if (/astronaut|people in space|who is in space|space weather|solar (storm|flare)|geomagnetic|aurora|kp index|khala|خلا/.test(s)) return R('space');
  if (/launch|rocket|falcon ?9|starship|راکٹ/.test(s)) return R('launches');
  const dom = s.match(/\b((?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|io|pk|co|info|me|uk|in|ai|app|dev|xyz)(?:\.[a-z]{2})?|\d{1,3}(?:\.\d{1,3}){3})\b/); if (dom) return R('recon', { target: dom[1] });
  if (/\b(dollar|usd|pkr|rupee|euro|bitcoin|btc|ethereum|crypto|gold|sona|silver|oil|stock|market|nasdaq|kse|psx|forex|exchange rate|petrol)\b|ڈالر|سونا|سونے/.test(s)) return R('markets');
  if (/cyber|botnet|vulnerabilit|\bcve\b|hack|malware/.test(s)) return R('cyber');
  if (/cable/.test(s)) return R('cables');
  if (/how far|how long is it from|distance|fasla|kitn[ai] door|kitna dur|فاصلہ|کتنا دور/.test(s)) return R('distance');
  if (/air quality|\baqi\b|\bair in\b|breathe|saans l|masks?\b|dhuan|hawa (saaf|kharab|kaisi)|pollution|smog|aloodgi|آلودگی|سموگ/.test(s)) return R('air');
  if (/weather|mausam|mosam|temperature|garmi|sardi|barish|forecast|\brain(y|ing)?\b|humid|\b(hot|cold|sunny|cloudy|windy|snow(ing)?|umbrella|thand|dhoop|fog(gy)?|dhund|kohra|loo chal|heat ?wave|hail)\b|دھند|لو چل|موسم|بارش|درجہ حرارت|گرمی|سردی/.test(s) && !/space|safe|mehfooz/.test(s)) return R('weather');
  if (/\bnews\b|headline|people (are )?saying|latest (on|from|about)\b|what('?s| is) new (in|from|about)\b|khabr|khabar|خبر/.test(s)) { const m = raw.match(/(?:about|on|regarding|for|latest from|new in)\s+(.{2,60})$/i); return R('news', m ? { q: m[1].replace(/[?.!]+$/, '') } : {}); }
  if (/(duniya|world|dunya).{0,12}(halat|haalat)|big picture|crisis|needs? (my )?attention|what should i be worried about|اہم باتیں|خطرناک صورتحال/.test(s)) return R('brief');
  if (/(cancel|postpone|go ahead with).{0,16}(trip|travel|visit)|(trip|travel) to\b/.test(s)) return R('place');
  if (/safe\b|safety|worried|sab theek|mehfooz|danger|khatr|risk|threat|\bcheck\b|halat|haalat|محفوظ|خطر|حالات/.test(s)) return R('place');
  if (quake || /ground.{0,10}shak|just shake|felt a shake|zameen hil|jhatk/.test(s)) return R('quakes', { last: /last|latest|recent|aakhri|abhi|آخری/.test(s) });
  if (/did i miss|masla|happening|going on|brief|summary|summari|update|situation|kya ho raha|kia ho raha|kya chal raha|khaas|important|top (incidents|events|threats)|biggest|worst|most serious|incidents?$|کیا ہو رہا|خلاصہ|صورتحال/.test(s)) return R('brief');
  if (/flood|cyclone|hurricane|typhoon|volcano|wildfire|disaster|storm|sailab|toofan|سیلاب|طوفان/.test(s)) return R('disasters');
  if (/^(tell me about|about|country profile|profile of|info on)\b|ke bare? me|ke baare|کے بارے/.test(s)) return R('country');
  const f = raw.match(/\b(?:find|track|locate|follow|where is|where's|dhoondo|kahan hai)\s+(?:the\s+)?(?:flight|ship|vessel|satellite|plane|aircraft)?\s*([\w .-]{2,40})/i);
  if (f && (/flight|ship|vessel|satellite|plane|aircraft/i.test(raw) || /\b[A-Z]{2,3}\s?\d{2,4}\b/.test(raw))) return R('find', { q: f[1].trim() });
  if (/\b(show|go|take|fly|zoom|open|dikhao|dikha|jao|chalo|le chalo|le jao|kholo|dekhna)\b|دکھا|لے چلو|جاؤ/.test(s)) { const ids = layersIn(s); return R(ids.length ? 'showLayer' : 'goto', { ids, on: true }); }
  return R('unknown');
}

const sentence = raw => DIG(raw).toLowerCase().replace(/[?؟!۔]/g, ' ').replace(/\s+/g, ' ').trim();
const alertType = (s, raw) => {
  const kw = raw.match(/(?:mention(?:s|ing)?|about|containing|word)\s+["“']?([^"”']{2,40})["”']?\s*$/i), quake = /quake|z[ae]?l?z[aei]?l|bhonchal|tremor|زلزل/.test(s);
  const only = quake ? null : /aqi|air quality|smog|pollut|aloodgi|dhuan|hawa (kharab|gandi)|آلودگی|سموگ/.test(s) ? 'Air quality' : /\brain|barish|baarish|بارش/.test(s) ? 'Rain' : /\bheat|\bhot\b|garmi|\bcold\b|sardi|thand|temperature|گرمی|سردی/.test(s) ? 'Heat and cold' : /\bwind|aandhi|andhi|tez hawa|آندھی/.test(s) ? 'Wind' : /river|dary?a|دریا/.test(s) ? 'River flow' : null;
  if (only) return { type: 'check', only };
  const type = /news|headline|khabar|خبر/.test(s) && kw && !quake ? 'news' : /emergency|squawk|hijack/.test(s) ? 'emergency' : /shak(e|ing)|feel|mehsoos/.test(s) ? 'shaking' : quake ? 'quake' : /disaster|flood|cyclone|storm|sailab|toofan|سیلاب|طوفان|آفت/.test(s) ? 'disaster' : /incident|anything|something|serious|danger|hazard|threat|khatr|kuch|happens?|masla|crisis|severity|alert (laga|set|bana)|(set|create|add|make) (an? )?(alert|rule)|خطر|کچھ/.test(s) && !/\b(at|in|every|after) (\w+ ){0,2}(am|pm|a m|p m|o'?clock|hours?|minutes?|seconds?|morning|evening|night)\b|گھنٹ|منٹ|بجے/.test(s) ? 'incident' : null;
  if (!type) return null;
  return { type, ...(kw && type === 'news' ? { keyword: kw[1].trim() } : {}) };
};
// The model names the action; this finds the details that action needs. null = details missing, so do not act on the guess.
function details(intent, raw) {
  const s = sentence(raw), ids = layersIn(s), saved = HOME.find(([, re]) => re.test(s))?.[0], off = /\b(off|hide|remove|disable|stop|hata\w*|band|nikal\w*)\b|بند|ہٹا/.test(s);
  switch (intent) {
    case 'addRule': return alertType(s, raw);
    case 'addPlace': { const m = raw.match(/\b(?:as|named|called|naam)\s+["“']?([\p{L} ]{2,30})["”']?/iu); return { name: saved || (m ? m[1].trim() : undefined) }; }
    case 'removePlace': return { name: saved };
    case 'layers': return ids.length ? { ids, on: !off } : null;
    case 'showLayer': return ids.length ? { ids, on: true } : null;
    case 'goto': return { ids: [], on: true };
    case 'export': return { ids };
    case 'mode': return { mode: /3 ?d|globe|gol|گلوب|تھری/.test(s) ? '3d' : '2d' };
    case 'replay': return { off };
    case 'basemap': { const base = /sat|imagery/.test(s) ? 'sat' : /hybrid/.test(s) ? 'hybrid' : /street|sarak/.test(s) ? 'streets' : /terrain|pahar/.test(s) ? 'terrain' : /dark|black|kala|raat/.test(s) ? 'dark' : null; return base && { base }; }
    case 'preset': { const m = s.match(/essentials|aviation|space|hazards|maritime|intel|weather|infrastructure/); return { name: m ? m[0][0].toUpperCase() + m[0].slice(1) : 'Clear' }; }
    case 'find': { const m = raw.match(/\b([A-Z][A-Z0-9]{1,2}[ -]?\d{2,4}[A-Z]?)\b/i) || raw.match(/\b(?:find|track|locate|follow|where is|where's|dhoondo)\s+(?:the\s+)?(?:flight|ship|vessel|satellite|plane|aircraft)?\s*([\w .-]{2,40})/i); return m && { q: m[1].trim() }; }
    case 'news': { const m = raw.match(/(?:about|on|regarding|for)\s+(.{2,60})$/i); return m ? { q: m[1].replace(/[?.!]+$/, '') } : {}; }
    case 'quakes': return { last: /last|latest|recent|aakhri|abhi|آخری/.test(s) };
    case 'recon': return null; // needs a real address, which the rules already look for
    default: return {};
  }
}
export const SURE = new Set(['math', 'help', 'emergency', 'share', 'aftershock', 'accuracy', 'clearRules', 'rules', 'basemap', 'mode', 'launches', 'export', 'report', 'distance', 'addRule']); // rules for these are narrow, so they outweigh a doubtful model
// Rules and model vote. A rule adds a bonus to its action (3 when it is a narrow rule, 1 when it is loose); below the floor the
// answer is "not sure" and the best guesses become buttons. Bonus and floor were chosen on 921 sentences the model had not seen.
const VOTE = { sure: 3, rule: 1, floor: -3.5, close: 1.2 };
export function understand(raw, nlu, learned = [], V = VOTE) {
  const r = parse(raw); if (!nlu) return r;
  const own = recall(raw, nlu, learned); if (own) { const d = own === r.intent ? {} : details(own, raw); if (d) return { ...r, intent: own, args: { ...r.args, ...d }, learned: true }; }
  const c = nlu.classify(raw), guesses = c.all.filter(g => g.intent !== 'unknown').slice(0, 4).map(g => g.intent); if (['recon', 'math'].includes(r.intent) || !c.all.length) return { ...r, guesses };
  const low = c.all.at(-1).v - 1, score = new Map(c.all.map(g => [g.intent, g.v])); if (r.intent !== 'unknown') score.set(r.intent, (score.get(r.intent) ?? low) + (r.sure || SURE.has(r.intent) ? V.sure : V.rule));
  const list = [...score].sort((a, b) => b[1] - a[1]), [pick, best] = list[0], other = list.slice(1).filter(([n, v]) => n !== 'unknown' && best - v < V.close && v > V.floor).map(x => x[0]).slice(0, 2);
  if (pick === r.intent) return { ...r, guesses, other }; if (pick === 'unknown' || best < V.floor) return { intent: 'unknown', args: r.args, guesses };
  const d = details(pick, raw); if (d) return { ...r, sure: false, intent: pick, args: { ...(r.args.saved ? { saved: r.args.saved } : {}), ...keep(r.args), ...d }, guesses, other };
  return { ...r, guesses };
}
const keep = a => Object.fromEntries(['mag', 'km', 'depth'].filter(k => a[k] != null).map(k => [k, a[k]]));
// The assistant learns a user's own phrases: when they pick what they meant, the sentence is kept on this device and
// matched by overlap of its features (nearest neighbour, 80% overlap), so the same wording works next time.
export function recall(raw, nlu, learned) {
  if (!learned.length) return null; const f = new Set(nlu.features(raw)); let best = 0, hit = null;
  for (const [ff, intent] of learned) { let n = 0; for (const x of ff) if (f.has(x)) n++; const s = n / (f.size + ff.length - n); if (s > best) { best = s; hit = intent; } }
  return best >= 0.8 ? hit : null;
}
