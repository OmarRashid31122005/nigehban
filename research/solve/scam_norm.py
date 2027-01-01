import re
URL=re.compile(r'(?:https?://|www\.)\S+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|xyz|top|online|site|shop|club|live|app|dev|link|click|co|io|me|ly|gl|in|pk|uk|us|ru|cn|tk|ml|ga|cf|gq|vip|cc|biz|store|gd|pw|icu|buzz|cyou|support|help|page|web|cloud|gov|edu)\b(?:/\S*)?',re.I)
def norm(t):
    t=t.lower().replace('’',"'"); t=re.sub(r'<\s*url\s*>',' urltok ',t); t=re.sub(r'<\s*phone_number\s*>',' phonetok ',t); t=re.sub(r'<\s*(date_time|named_entity|email[^>]*|location|person|[a-z_]+)\s*>',' ',t)
    t=re.sub(r'\S+@\S+\.\S+',' mailtok ',t); t=URL.sub(' urltok ',t); t=re.sub(r'\+?\d[\d\s().-]{7,}\d',' phonetok ',t); t=re.sub(r'(?:rs\.?|pkr|usd|eur|gbp|inr|aed|sar|[$£€₹])\s*\d[\d,.]*|\d[\d,.]*\s*(?:rs|pkr|rupees|rupay|rupy|dollars?|euros?|pounds?|lakh|crore|lac)\b',' moneytok ',t); t=re.sub(r'\d+',lambda m:' num%d '%min(6,len(m.group())),t); return re.sub(r'\s+',' ',re.sub(r"[^\w'\u0600-\u06ff]+",' ',t)).strip()
def key(t): return re.sub(r'\b(?:num\d|urltok|phonetok|moneytok|mailtok)\b|[\W\d_]+',' ',t).split()
