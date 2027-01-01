import re
F={ # each one is also the reason shown to the person
'secret':r"(send|share|tell|provide|reply|enter|confirm|verify|submit|give|bhej|bhaij|bta|bata|dein|den\b|send kar|darj|فراہم|بھیج|بتا|شیئر|درج).{0,40}\b(pin|otp|password|passcode|cvv|mpin|code|cnic|card number|account number|پن|او ٹی پی|کوڈ|پاس ورڈ|شناختی)|\b(pin|otp|password|passcode|cvv|mpin|code|پن|او ٹی پی|کوڈ|پاس ورڈ).{0,40}(send|share|bhej|bhaij|bta|bata|dein|den\b|reply|درج|بھیج|بتا|شیئر)",
'warns':r"(do ?n.?t|do not|never|kabhi|kisi ko|kisi k sath|hargiz|مت|نہ|کسی کو).{0,30}(share|bata|bta|dein|den\b|disclose|tell|give|شیئر|بتائ)|(share|bata|bta).{0,12}(na kar|mat|nahi)",
'link':r"urltok",
'call':r"(call|contact|whatsapp|whats app|watsapp|rabta|raabta|rabita|dial|text|msg|رابطہ|کال|واٹس).{0,40}(phonetok|num6)|(phonetok).{0,25}(call|contact|whatsapp|rabta|raabta|par|pe|پر)",
'fee':r"(fee|fees|charges?|duty|advance|deposit|registration|processing|token|tax|فیس|ایڈوانس|ٹیکس|چارجز).{0,50}(pay|send|bhej|jama|ada|transfer|easypaisa|jazzcash|karwa|ادا|بھیج|جمع)|(pay|send|bhej|jama|ada|ادا|جمع|بھیج).{0,40}(fee|fees|charges?|duty|advance|deposit|فیس|ایڈوانس)",
'prize':r"\b(won|winner|prize|lottery|lucky|inaam|inam|mubarak|congratulations?|congrats|gift|jeet[ai]?|jeeto|reward|bonus|free)\b|مبارک|انعام|جیت|لاٹری|قرعہ|مفت",
'threat':r"(block|suspend|band (ho|kar)|deactivat|disconnect|expire|legal action|arrest|warrant|\bpolice\b|\bfir\b|cancel|warna|within|foran|fori|immediate|urgent|last (chance|date|day)|akhri|abhi|asap|final notice|overdue|restricted|unusual|suspicious|locked|penalty|jurmana)|فوری|بند ہو|بلاک|ورنہ|گرفتار|آخری|جرمانہ|ابھی",
'easy':r"(guarantee|work from home|daily (income|earning|profit)|no interview|no experience|double|invest|profit|returns?\b|part.?time|ghar bait|rozana|earn|kama[iy]|loan approved|crypto|bitcoin|trading|visa|overseas|salary)|کمائ|گھر بیٹھ|منافع|سرمایہ|قرض|ویزا|تنخواہ",
'person':r"\b(mum|mom|dad|beta|jaan|jan|ammi|abbu|bhai|yaar|yar|dost|uncle|aunty|boss|sir)\b.{0,90}(send|bhej|transfer|paise|paisay|money|moneytok|hazar|urgent|borrow|udhar)|(new number|number badal|naya number|phone (toot|kho|gum)|نیا نمبر).{0,60}",
'aid':r"\b(bisp|benazir|ehsaas|ehsas|8171|nadra|fbr|fia|pta|government|govt|scheme|imdad|hukumat|relief|customs?|irs|hmrc|tax refund|stimulus)\b|بے نظیر|بینظیر|احساس|نادرا|امداد|حکومت|ایف بی آر|کسٹم",
'money':r"moneytok"}
C={k:re.compile(v) for k,v in F.items()}; K=list(F)
def flags(n,raw): # n is the cleaned text; short codes such as 8171 only survive in the raw one
    r=raw.lower(); return [1 if (C[k].search(n) or (k in('aid',) and C[k].search(r))) else 0 for k in K]
