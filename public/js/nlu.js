// A small language model that runs on the device, offline, in under a millisecond.
// Linear classifier over word, spelling, consonant-frame, letter-group and word-family features, 16,384 hashed features x 84 actions, 8-bit weights.
// Trained on MASSIVE (Amazon, CC BY 4.0: English and Urdu), CLINC150 (CC BY 3.0) and NIGEHBAN's own sentences.
// How it was trained and measured: docs/ALGORITHMS.md
const HASH = 1 << 15;
const UR = { ب: 'b', پ: 'p', ت: 't', ٹ: 't', ط: 't', ۃ: 't', ث: 's', س: 's', ص: 's', ج: 'j', چ: 'c', ح: 'h', ہ: 'h', ھ: '', ه: 'h', خ: 'x', د: 'd', ڈ: 'd', ذ: 'z', ز: 'z', ض: 'z', ظ: 'z', ر: 'r', ڑ: 'r', ژ: 'S', ش: 'S', غ: 'g', ف: 'f', ق: 'k', ک: 'k', ك: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n', ں: 'n' };
export function skeleton(w) { // consonant frame shared by Urdu script and Roman Urdu: زلزلہ, zalzala, zalzla -> zlzl
  let o = '';
  if (/[\u0600-\u06ff]/.test(w)) { for (const ch of w) o += UR[ch] ?? ''; }
  else o = w.replace(/kh/g, 'x').replace(/sh/g, 'S').replace(/ch/g, 'c').replace(/ph/g, 'f').replace(/([gtbdjrk])h/g, '$1').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/c(?=[aou lrtk]|$)/g, 'k').replace(/[aeiouywv]/g, '').replace(/[^a-zS]/g, '');
  o = o[0] + o.slice(1).replace(/h/g, ''); return o === 'undefined' ? '' : o.replace(/(.)\1+/g, '$1');
}
export const phon = w => w.replace(/ph/g, 'f').replace(/q/g, 'k').replace(/(ee|ii|ey|ie)/g, 'i').replace(/(oo|ou|uu)/g, 'u').replace(/(ai|ay|ae|ei)/g, 'e').replace(/w/g, 'v').replace(/(.)\1+/g, '$1').replace(/([aeiou])h$/, '$1').replace(/y$/, 'i').replace(/n$/, 'n');
export function norm(t) {
  return t.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toLowerCase().normalize('NFKC').replace(/[\u064b-\u065f\u0670\u200c\u200d]/g, '').replace(/ئ/g, 'ی').replace(/ؤ/g, 'و').replace(/[أإآ]/g, 'ا').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[’']s\b/g, '').replace(/[^\p{L}\p{N}. ]/gu, ' ').replace(/\.(?!\w)/g, ' ').replace(/\d+(\.\d+)?/g, m => /^\d(\.\d)?$/.test(m) ? ' dig ' : ' num ').replace(/\s+/g, ' ').trim();
}
// Word families: words that mean the same kind of thing, in three languages, so that peas, piyaz and گندم all count as a crop.
const FAM = {
  crop: 'wheat cotton rice maize corn potato potatoes tomato tomatoes onion onions garlic sugarcane mustard barley sorghum millet chickpea chickpeas lentil lentils pea peas bean beans soy soybean sunflower canola tobacco tea vegetable vegetables veggies fruit fruits mango mangoes orange oranges citrus kinnow apple apples grape grapes date dates banana guava peach apricot chilli chillies chili chilies okra spinach cucumber melon watermelon orchard crop crops field fields farm farms farmland lawn garden plants seedlings paddy harvest gandum kapas kappas chawal dhaan makai makki ganna kamad aloo alu tamatar piyaz pyaz lehsan sarson jau bajra jowar chana masoor matar mirch mirchi bhindi palak kheera tarbooz aam kela santra malta seb angoor khajoor bagh fasal faslon khet kheti sabzi sabziyan sabziyon baghat گندم کپاس چاول دھان مکئی گنا گنے کماد آلو ٹماٹر پیاز لہسن سرسوں جو باجرہ جوار چنا مسور مٹر مرچ بھنڈی آم کیلا مالٹا سیب انگور کھجور باغ فصل فصلوں کھیت کھیتی سبزی سبزیاں سبزیوں',
  animal: 'cow cows calf calves cattle buffalo buffaloes bull bulls goat goats sheep lamb lambs camel camels horse horses donkey hen hens chicken chickens poultry livestock herd flock dairy animal animals gaay gai gaye bhains bhainsein bhainson bachra bakri bakra bakriyan bakriyon bhair bherein dumba oont ghora gadha murgi murghi murghiyan murghiyon murgiyan maweshi janwar janwaron گائے گائیں بھینس بھینسیں بھینسوں بکری بکریاں بکریوں بھیڑ بھیڑیں دنبہ اونٹ گھوڑا گدھا مرغی مرغیاں مرغیوں مویشی مویشیوں جانور جانوروں',
  money: 'bank account card pin otp password code cnic payment pay paid fee duty customs refund prize lottery winner reward gift parcel courier delivery sim subscription netflix paypal amazon easypaisa jazzcash wallet invoice crypto investment loan visa transfer bisp ehsaas inaam paise paisay raqam qarza qarz khata lifafa naukri job بینک اکاؤنٹ کارڈ پن کوڈ پاس ورڈ شناختی انعام لاٹری پارسل رقم پیسے قرض سم نوکری ملازمت',
  msg: 'message msg sms text email mail link url website site call caller phone whatsapp qr ad advert offer paigham pegham mesej khat ishtehar پیغام میسج ایس لنک ای میل کال فون ویب اشتہار آفر',
  rumour: 'rumour rumor rumours hoax claim claims claiming posted forwarded forward heard gossip viral afwah afwahein suna padosi people log logon kehte bol keh kaha says said saying افواہ افواہیں سنا لوگ کہتے کہہ بول پڑوسی',
  injury: 'bleeding blood burn burned burnt burns shock bite bitten sting stung choking choke unconscious collapsed fainted fracture broken poison poisoned drowning drowned wound injured electrocuted cpr saans khoon zakhm zakhmi jal jala jhulas behosh hosh dooba doob saanp bichu zehr current karant gala خون زخم زخمی جل جلا بے ہوش سانس سانپ بچھو زہر کرنٹ ڈوب گلے',
  power: 'battery batteries ups inverter generator blackout outage outages loadshedding shedding kwh watt watts ampere amperes ah lithium backup bijli bijlee light lights electricity power batti بیٹری انورٹر بجلی لوڈشیڈنگ یو پی',
  solar: 'solar panel panels photovoltaic pv kilowatt kilowatts kw rooftop سولر پینل پینلز کلوواٹ واٹ',
  sea: 'sea ocean beach coast shore wave waves swell tide tides surf boat boats kayak yacht dinghy sail sailing swim swimming fisherman fishermen fishing samandar samundar sahil lehar lehrein kashti kishti machhera machhere machli nahana hawksbay سمندر ساحل لہر لہریں کشتی مچھیرے مچھلی نہانا جوار',
  ship: 'ship ships vessel vessels tanker tankers trawler trawlers cargo container containers freighter ferry warship warships port ports harbour harbor canal suez anchorage anchored bandargah jahazon بندرگاہ ٹرالر ٹینکر بحری',
  drone: 'drone drones quadcopter quad fpv uav dji mavic aerial ڈرون',
  airport: 'airport airports runway metar taf flight flights landing takeoff pilot airline airside parwaz hawai adda ایئرپورٹ پرواز پروازیں رن فلائٹ',
  aircraft: 'plane planes aircraft airplane jet jets helicopter helicopters chopper jahaz ہیلی کاپٹر طیارہ جہاز',
  over: 'above over overhead crossed circling hovering roof upar oopar ooper guzra guzri asman aasman اوپر گزرا گزری آسمان',
  work: 'worker workers labour labourer labourers labor crew team shift construction site concrete asphalt digging training practice match football cricket marathon soldiers mazdoor mazdooron mazdoori kaam dehari khel khelna مزدور مزدوروں مزدوری کام کھیل کھیلنا مشق',
  chore: 'paint painting plaster roof slab lenter lanter laundry clothes wash washing picnic barbecue bbq party harvest waterproofing cement kapre kapray dhona dhoun sukhana sukhane sookhana chhat dawat لینٹر کپڑے دھونا سکھانا چھت پکنک دعوت پینٹ',
  event: 'wedding marriage engagement ceremony shaadi shadi barat baraat valima walima nikah mehndi birthday festival concert شادی بارات ولیمہ نکاح مہندی',
  month: 'january february march april may june july august september october november december جنوری فروری مارچ اپریل مئی جون جولائی اگست ستمبر اکتوبر نومبر دسمبر',
  usual: 'usually normally typically normal average typical often generally aamtaur mamool amooman عموماً معمول اوسط',
  road: 'road highway motorway drive driving car bus truck route journey trip travel way sadak rasta raste raaste gaari gari safar سڑک راستہ راستے گاڑی موٹروے سفر بس',
  visa: 'visit tourist tourists holiday vacation embassy advisory advice government governments foreign ghoomna ghoomne ghumne sarkari hidayat hidayaat سیاح گھومنے حکومت ہدایات سرکاری',
  many: 'branch branches shop shops store stores warehouse warehouses office offices clinic clinics school schools factory factories depot depots supplier suppliers pump pumps list spreadsheet excel csv addresses sites locations dukan dukanein dukanon daftar daftron shaakh shaakhein shaakhon karkhana schoolon دکان دکانیں دکانوں دفتر دفاتر شاخ شاخیں شاخوں کارخانہ فہرست',
  proof: 'proof prove evidence claim insurance insurer court certificate record records lawyer saboot bima adalat ثبوت بیمہ انشورنس عدالت ریکارڈ',
  people: 'population residents inhabitants living live lives humans abadi aabadi rehte rahte آبادی رہتے باشندے',
  net: 'internet net wifi online offline connectivity network web broadband انٹرنیٹ نیٹ وائی فائی آن لائن',
  model: 'ecmwf gfs icon model models forecast forecasts prediction app apps peshgoi پیش گوئی ماڈل ایپ',
  photo: 'photo photos picture pictures image images video videos selfie footage tasveer tasweer tasveerein تصویر تصویریں ویڈیو',
  sun: 'shadow shadows sun sunlight saya saye suraj dhoop sunset sunrise سایہ سائے سورج دھوپ',
  sky: 'star stars planet planets moon mars venus jupiter saturn mercury orion galaxy telescope constellation meteor meteors eclipse comet doorbeen sitara sitare sayyara sayyare grahan gerhan ستارہ ستارے سیارہ سیارے گرہن دوربین مریخ زہرہ مشتری',
  pray: 'prayer prayers namaz namaaz salah azan adhan fajr zuhr dhuhr asr maghrib isha qibla kaaba makkah mecca mosque iftar iftari sehri suhoor jummah juma masjid نماز اذان فجر ظہر عصر مغرب عشاء قبلہ کعبہ مکہ افطار سحری مسجد',
  hijri: 'ramadan ramzan ramadhan eid shawwal muharram rajab shaban hajj hilal crescent chand rozay roza roze islamic رمضان عید شوال محرم رجب شعبان حج ہلال چاند روزے روزہ',
  chat: 'telegram discord slack teams webhook calendar channel ٹیلی گرام ڈسکارڈ سلیک کیلنڈر',
  dev: 'api json rss geojson openapi embed iframe widget python javascript developer programmers endpoint curl code blog',
  home: 'house home apartment flat plot land property villa colony society neighbourhood neighborhood rent renting buying ghar makaan makan zameen zamin jaidad گھر مکان زمین پلاٹ فلیٹ جائیداد سوسائٹی',
  health: 'asthma asthmatic pregnant baby babies kid kids child children grandma grandmother grandfather elderly jog jogging walk walking cycle cycling outdoors outside indoors mask sunburn uv sunscreen dengue mosquito mosquitoes pollen allergy sair bahar bachon bachay bache dadi nani machar jild حاملہ بچے بچوں دادی نانی باہر سیر ماسک مچھر ڈینگی',
  spray: 'spray spraying sprayed pesticide pesticides herbicide insecticide fungicide weedkiller dawai dawa keeray chhirakna chirkao سپرے اسپرے دوائی کیڑے چھڑکاؤ',
  water: 'water watering irrigate irrigation irrigated tubewell pani paani abpashi sairab پانی آبپاشی ٹیوب ویل',
  sick: 'rust blight mildew fungus frost disease pest pala kohra kungi jhulsa bimari bemari پالا کنگی جھلساؤ بیماری',
  dry: 'drought drier dryness deficit shortage dry sookha khushk khushksali qehat qahat خشک سالی قحط سوکھا',
  space: 'satellite space above ndvi greenness green hari sabz سیٹلائٹ خلا سبز ہری',
  then: 'before after then now old years grown changed ago pehle baad ab saal پہلے بعد اب سال',
  quake: 'earthquake quake quakes earthquakes tremor tremors magnitude aftershock zalzala zalzale zalzaly zilzila bhonchal jhatke زلزلہ زلزلے جھٹکے',
  wave: 'tsunami tsunamis sunami makran subduction سونامی مکران'
};
const FAMILY = new Map(); for (const [k, v] of Object.entries(FAM)) for (const w of v.split(' ')) { const p = phon(norm(w)); if (!FAMILY.has(p)) FAMILY.set(p, []); FAMILY.get(p).push(k); }
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % HASH; }
export function features(t, use = 'WPKBCG') {
  const w = norm(t).split(' ').filter(Boolean).slice(0, 40), out = new Set(), k = w.map(skeleton), p = w.map(phon);
  w.forEach((x, i) => {
    if (use.includes('W')) out.add('w' + x); if (use.includes('P')) out.add('p' + p[i]); if (use.includes('K') && k[i].length > 1) out.add('k' + k[i]);
    if (use.includes('B') && i) { out.add('b' + p[i - 1] + ' ' + p[i]); if (use.includes('K')) out.add('d' + k[i - 1] + ' ' + k[i]); }
    if (use.includes('C')) { const y = '<' + p[i] + '>'; for (const n of [3, 4]) for (let j = 0; j + n <= y.length; j++) out.add('c' + y.slice(j, j + n)); }
  });
  if (use.includes('G')) { const g = [...new Set(p.flatMap(x => FAMILY.get(x) || []))].sort(); g.forEach((a, i) => { out.add('g' + a); for (const b of g.slice(i + 1)) out.add('G' + a + b); }); }
  if (w.length) out.add('f' + p[0]); if (w.length < 3) out.add('short');
  return [...new Set([...out].map(hash))];
}

export function loadModel(buf) { // buf: ArrayBuffer of nlu.bin
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), W = new Int8Array(buf, 4 + n), K = h.classes.length;
  return { classes: h.classes, features: x => features(x).map(i => i % h.dim), classify(text) {
    const f = [...new Set(features(text).map(i => i % h.dim))]; if (!f.length) return { intent: 'unknown', p: 0, all: [] };
    const s = new Float64Array(K), z = h.scale / Math.sqrt(f.length);
    for (const i of f) for (let k = 0, o = i * K; k < K; k++) s[k] += W[o + k];
    const all = h.classes.map((c, k) => { const v = s[k] * z + h.bias[k]; return { intent: c, v, p: 1 / (1 + Math.exp(-v)) }; }).sort((a, b) => b.v - a.v);
    return { ...all[0], margin: all[0].p - all[1].p, all: all.slice(0, 10) };
  } };
}
