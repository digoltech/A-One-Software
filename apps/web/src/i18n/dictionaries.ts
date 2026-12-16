let generatedTranslations: Record<string, { hi: string; gu: string }> | null =
  null;

export async function loadGeneratedTranslations(): Promise<void> {
  if (generatedTranslations) return;
  try {
    const mod = await import("./jsx-translations.json");
    generatedTranslations = (mod.default ?? mod) as Record<
      string,
      { hi: string; gu: string }
    >;
  } catch {
    generatedTranslations = {};
  }
}

export const locales = ["en", "hi", "gu"] as const;
export type Locale = (typeof locales)[number];

export const languageNames: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
};

export function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "hi" || value === "gu";
}

export const translations = {
  "Normal trip": { hi: "सामान्य यात्रा", gu: "સામાન્ય મુસાફરી" },
  "Normal trips": { hi: "सामान्य यात्राएँ", gu: "સામાન્ય મુસાફરીઓ" },
  "Tour package": { hi: "टूर पैकेज", gu: "ટૂર પેકેજ" },
  "Tour packages": { hi: "टूर पैकेज", gu: "ટૂર પેકેજ" },
  "Normal trips & tour packages": {
    hi: "सामान्य यात्राएँ और टूर पैकेज",
    gu: "સામાન્ય મુસાફરીઓ અને ટૂર પેકેજ",
  },
  "Add normal trip or tour package": {
    hi: "सामान्य यात्रा या टूर पैकेज जोड़ें",
    gu: "સામાન્ય મુસાફરી અથવા ટૂર પેકેજ ઉમેરો",
  },
  "Recent updates": { hi: "हाल के अपडेट", gu: "તાજેતરના અપડેટ્સ" },
  "Latest activity across bookings, cancellations, trips, and tours.": {
    hi: "बुकिंग, रद्दीकरण, यात्राओं और टूर पैकेज की नवीनतम गतिविधियाँ।",
    gu: "બુકિંગ, રદ, મુસાફરી અને ટૂર પેકેજની તાજેતરની પ્રવૃત્તિઓ.",
  },
  "View all activity & bookings": {
    hi: "सभी गतिविधि और बुकिंग देखें",
    gu: "બધી પ્રવૃત્તિ અને બુકિંગ જુઓ",
  },
  "View all cancellations": {
    hi: "सभी रद्दीकरण देखें",
    gu: "બધા રદ થયેલા જુઓ",
  },
  "View all normal trips": {
    hi: "सभी सामान्य यात्राएँ देखें",
    gu: "બધી સામાન્ય મુસાફરીઓ જુઓ",
  },
  "View all tour packages": {
    hi: "सभी टूर पैकेज देखें",
    gu: "બધા ટૂર પેકેજ જુઓ",
  },
  "No recent updates found": {
    hi: "कोई हालिया अपडेट नहीं मिला",
    gu: "કોઈ તાજેતરના અપડેટ મળ્યા નથી",
  },
  "Updates will appear here as bookings, cancellations, trips, and tours are created.":
    {
      hi: "जैसे ही बुकिंग, रद्दीकरण, यात्राएँ और टूर बनाए जाएँगे, अपडेट यहाँ दिखाई देंगे।",
      gu: "બુકિંગ, રદ, મુસાફરી અને ટૂર બનશે તેમ અહીં અપડેટ્સ દેખાશે.",
    },
  "All statuses": { hi: "सभी स्थितियाँ", gu: "બધી સ્થિતિઓ" },
  Confirmed: { hi: "पुष्टीकृत", gu: "કન્ફર્મ થયેલ" },
  Cancelled: { hi: "रद्द", gu: "રદ થયેલ" },
  "Past trip": { hi: "पिछली यात्रा", gu: "ભૂતકાળની મુસાફરી" },
  Delayed: { hi: "विलंबित", gu: "વિલંબિત" },
  DELAYED: { hi: "विलंबित", gu: "વિલંબિત" },
  "Trip type": { hi: "यात्रा का प्रकार", gu: "મુસાફરીનો પ્રકાર" },
  "All trip types": { hi: "सभी प्रकार", gu: "બધા પ્રકાર" },
  "Trip or tour package": {
    hi: "यात्रा या टूर पैकेज",
    gu: "મુસાફરી અથવા ટૂર પેકેજ",
  },
  "filter active": { hi: "फ़िल्टर सक्रिय", gu: "ફિલ્ટર સક્રિય" },
  "filters active": { hi: "फ़िल्टर सक्रिय", gu: "ફિલ્ટર્સ સક્રિય" },
  "All normal trips & tour packages": {
    hi: "सभी सामान्य यात्राएँ और टूर पैकेज",
    gu: "બધી સામાન્ય મુસાફરીઓ અને ટૂર પેકેજ",
  },
  "View normal trip": { hi: "सामान्य यात्रा देखें", gu: "સામાન્ય મુસાફરી જુઓ" },
  "View tour package": { hi: "टूर पैकेज देखें", gu: "ટૂર પેકેજ જુઓ" },
  "Price adjustments": { hi: "किराये में बदलाव", gu: "ભાડામાં ફેરફાર" },
  "Set the discount and GST before issuing the ticket": {
    hi: "टिकट जारी करने से पहले छूट और जीएसटी तय करें",
    gu: "ટિકિટ આપતા પહેલાં છૂટ અને જીએસટી નક્કી કરો",
  },
  "Discount type": { hi: "छूट का प्रकार", gu: "છૂટનો પ્રકાર" },
  "No discount": { hi: "कोई छूट नहीं", gu: "કોઈ છૂટ નહીં" },
  "Percentage off": { hi: "प्रतिशत छूट", gu: "ટકાવારી છૂટ" },
  "Amount off": { hi: "राशि की छूट", gu: "રકમની છૂટ" },
  "Set final price": { hi: "अंतिम कीमत तय करें", gu: "અંતિમ કિંમત નક્કી કરો" },
  "Final price (₹)": { hi: "अंतिम कीमत (₹)", gu: "અંતિમ કિંમત (₹)" },
  "No GST for this booking": {
    hi: "इस बुकिंग पर जीएसटी नहीं",
    gu: "આ બુકિંગ પર જીએસટી નહીં",
  },
  "Discounts are unavailable because the agency limit is zero.": {
    hi: "एजेंसी की सीमा शून्य है, इसलिए छूट उपलब्ध नहीं है।",
    gu: "એજન્સીની મર્યાદા શૂન્ય છે, તેથી છૂટ ઉપલબ્ધ નથી.",
  },
  "This price exceeds the agency discount limit. Adjust the discount or final price.":
    {
      hi: "यह कीमत एजेंसी की छूट सीमा से बाहर है। छूट या अंतिम कीमत बदलें।",
      gu: "આ કિંમત એજન્સીની છૂટ મર્યાદાની બહાર છે. છૂટ અથવા અંતિમ કિંમત બદલો.",
    },
  "Final price cannot exceed the original total.": {
    hi: "अंतिम कीमत मूल कुल राशि से अधिक नहीं हो सकती।",
    gu: "અંતિમ કિંમત મૂળ કુલ રકમથી વધુ હોઈ શકતી નથી.",
  },
  "Discount cannot exceed the fare.": {
    hi: "छूट किराये से अधिक नहीं हो सकती।",
    gu: "છૂટ ભાડાથી વધુ હોઈ શકતી નથી.",
  },
  "Fare summary": { hi: "किराये का विवरण", gu: "ભાડાનો સારાંશ" },
  "Final price": { hi: "अंतिम कीमत", gu: "અંતિમ કિંમત" },
  "Record money received now, or collect it later": {
    hi: "अभी मिली राशि दर्ज करें या बाद में लें",
    gu: "હમણાં મળેલી રકમ નોંધો અથવા પછી વસૂલો",
  },
  "A staff member with payment access can record money received later.": {
    hi: "भुगतान की अनुमति वाला कर्मचारी मिली राशि बाद में दर्ज कर सकता है।",
    gu: "ચુકવણીની મંજૂરી ધરાવતો કર્મચારી મળેલી રકમ પછી નોંધાવી શકે છે.",
  },
  "This records a payment made to your team. It does not charge the customer online.":
    {
      hi: "यह आपकी टीम को मिले भुगतान का रिकॉर्ड है। ग्राहक से ऑनलाइन राशि नहीं ली जाती।",
      gu: "આ તમારી ટીમને મળેલી ચુકવણીની નોંધ છે. ગ્રાહક પાસેથી ઑનલાઇન રકમ લેવાતી નથી.",
    },
  "Name pending": { hi: "नाम बाकी है", gu: "નામ બાકી છે" },
  "Details pending": { hi: "विवरण बाकी है", gu: "વિગતો બાકી છે" },
  "Amount in INR": { hi: "राशि रुपये में", gu: "રકમ રૂપિયામાં" },
  "Page not found": { hi: "पृष्ठ नहीं मिला", gu: "પાનું મળ્યું નથી" },
  "The tools behind": {
    hi: "हर यात्रा के पीछे के",
    gu: "દરેક મુસાફરી પાછળનાં",
  },
  "every departure": { hi: "ज़रूरी साधन", gu: "જરૂરી સાધનો" },
  "Start with the workflows your team uses most. Explore the full set whenever you are ready.":
    {
      hi: "अपनी टीम के सबसे अधिक उपयोग वाले कामों से शुरू करें। तैयार होने पर सभी सुविधाएँ देखें।",
      gu: "તમારી ટીમ સૌથી વધુ વાપરે છે તે કામોથી શરૂઆત કરો. તૈયાર હો ત્યારે બધી સુવિધાઓ જુઓ.",
    },
  "Explore feature": { hi: "सुविधा देखें", gu: "સુવિધા જુઓ" },
  "Subscription confirmed. Welcome aboard!": {
    hi: "सदस्यता पक्की हुई। आपका स्वागत है!",
    gu: "સબ્સ્ક્રિપ્શન પુષ્ટિ થયું. આપનું સ્વાગત છે!",
  },
  "We couldn't add you. Please try again.": {
    hi: "हम आपको जोड़ नहीं सके। कृपया फिर प्रयास करें।",
    gu: "અમે તમને ઉમેરી શક્યા નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "Contact support": {
    hi: "सहायता से संपर्क करें",
    gu: "સહાયતા માટે સંપર્ક કરો",
  },
  "Route not found": { hi: "रास्ता नहीं मिला", gu: "માર્ગ મળ્યો નથી" },
  "This stop isn't on the map.": {
    hi: "यह ठिकाना नक्शे पर नहीं है।",
    gu: "આ સ્થાન નકશામાં નથી.",
  },
  "The page may have moved, or the address may be incorrect. Let's get you back to the Traos home page.":
    {
      hi: "यह पृष्ठ दूसरी जगह चला गया हो सकता है या पता गलत हो सकता है। आइए आपको Traos के मुख्य पृष्ठ पर वापस ले चलें।",
      gu: "આ પાનું ખસેડાયું હોઈ શકે છે અથવા સરનામું ખોટું હોઈ શકે છે. ચાલો તમને Traosના મુખ્ય પાનાં પર પાછા લઈ જઈએ.",
    },
  "Back to home": { hi: "मुख्य पृष्ठ पर लौटें", gu: "મુખ્ય પાનાં પર પાછા જાઓ" },
  "Returning home in": {
    hi: "मुख्य पृष्ठ पर वापसी",
    gu: "મુખ્ય પાનાં પર પાછા જશો",
  },
  "Find your way back": {
    hi: "वापसी का रास्ता खोजें",
    gu: "પાછા જવાનો માર્ગ શોધો",
  },
  "Last updated 6 November 2026": {
    hi: "अंतिम अपडेट 6 नवंबर 2026",
    gu: "છેલ્લે અપડેટ 6 નવેમ્બર 2026",
  },
  "DigolTech provides Traos. For questions about how your information is handled, please":
    {
      hi: "डिगोलटेक Traos उपलब्ध कराता है। आपकी जानकारी कैसे संभाली जाती है, इससे जुड़े सवालों के लिए कृपया",
      gu: "ડિગોલટેક Traos પ્રદાન કરે છે. તમારી માહિતી કેવી રીતે સંભાળવામાં આવે છે તે અંગેના પ્રશ્નો માટે કૃપા કરીને",
    },
  "We use service providers for hosting, database storage, transactional email and subscription payments. Messaging providers receive contact details when an agency uses a configured SMS or WhatsApp feature. Authorized agency staff can access information for their agency according to their permissions. Contact us for current provider and data location details.":
    {
      hi: "हम होस्टिंग, डेटाबेस संग्रहण, लेनदेन संबंधी ईमेल और सदस्यता भुगतान के लिए सेवा प्रदाताओं का उपयोग करते हैं। एजेंसी के SMS या WhatsApp सुविधा इस्तेमाल करने पर संदेश प्रदाताओं को संपर्क विवरण मिलते हैं। अधिकृत एजेंसी कर्मचारी अपनी अनुमतियों के अनुसार अपनी एजेंसी की जानकारी देख सकते हैं। मौजूदा प्रदाताओं और डेटा के स्थान की जानकारी के लिए हमसे संपर्क करें।",
      gu: "અમે હોસ્ટિંગ, ડેટાબેઝ સંગ્રહ, વ્યવહાર સંબંધિત ઈમેલ અને સબ્સ્ક્રિપ્શન ચુકવણી માટે સેવા પ્રદાતાઓનો ઉપયોગ કરીએ છીએ. એજન્સી ગોઠવેલી SMS અથવા WhatsApp સુવિધા વાપરે ત્યારે મેસેજિંગ પ્રદાતાઓને સંપર્ક વિગતો મળે છે. અધિકૃત એજન્સી કર્મચારીઓ તેમની પરવાનગી મુજબ પોતાની એજન્સીની માહિતી જોઈ શકે છે. હાલના પ્રદાતાઓ અને ડેટાના સ્થાનની વિગતો માટે અમારો સંપર્ક કરો.",
    },
  "We keep information while it is needed to provide the service, support bookings and accounts, resolve requests, and meet applicable record keeping obligations. Contact us for details about a particular record.":
    {
      hi: "हम जानकारी को सेवा देने, बुकिंग और खातों को संभालने, अनुरोधों का निपटारा करने और लागू रिकॉर्ड रखने के दायित्व पूरे करने के लिए आवश्यक अवधि तक रखते हैं। किसी विशेष रिकॉर्ड के बारे में जानकारी के लिए हमसे संपर्क करें।",
      gu: "સેવા પૂરી પાડવા, બુકિંગ અને ખાતાઓ સંભાળવા, વિનંતીઓ ઉકેલવા અને લાગુ પડતી રેકોર્ડ રાખવાની જવાબદારીઓ પૂરી કરવા જરૂરી હોય ત્યાં સુધી અમે માહિતી રાખીએ છીએ. કોઈ ચોક્કસ રેકોર્ડની વિગતો માટે અમારો સંપર્ક કરો.",
    },
  "You may ask for access, correction, or deletion of personal data, withdraw consent where processing relies on consent, nominate another person to exercise applicable rights, or raise a grievance by":
    {
      hi: "आप व्यक्तिगत डेटा तक पहुँच, सुधार या हटाने का अनुरोध कर सकते हैं, सहमति पर आधारित उपयोग के लिए सहमति वापस ले सकते हैं, लागू अधिकारों के प्रयोग के लिए किसी अन्य व्यक्ति को नामित कर सकते हैं या शिकायत दर्ज कर सकते हैं। इसके लिए",
      gu: "તમે વ્યક્તિગત ડેટાની ઍક્સેસ, સુધારો અથવા કાઢી નાખવાની વિનંતી કરી શકો છો, સંમતિ આધારિત પ્રક્રિયા માટે સંમતિ પાછી ખેંચી શકો છો, લાગુ અધિકારો વાપરવા માટે બીજી વ્યક્તિને નિયુક્ત કરી શકો છો અથવા ફરિયાદ કરી શકો છો. તેના માટે",
    },
  "contacting us": { hi: "हमसे संपर्क करें", gu: "અમારો સંપર્ક કરો" },
  "Cookies and preferences": {
    hi: "कुकीज़ और प्राथमिकताएँ",
    gu: "કૂકીઝ અને પસંદગીઓ",
  },
  "The site uses cookies for account sessions and language selection. It stores display preferences in your browser so your chosen appearance is remembered. You can clear these through your browser settings, though signing in or saved preferences may be affected.":
    {
      hi: "साइट खाते के सत्र और भाषा चुनने के लिए कुकीज़ का उपयोग करती है। चुनी हुई दिखावट याद रखने के लिए प्रदर्शन की प्राथमिकताएँ आपके ब्राउज़र में रखी जाती हैं। आप इन्हें ब्राउज़र सेटिंग से हटा सकते हैं, लेकिन इससे साइन इन या सहेजी गई प्राथमिकताएँ प्रभावित हो सकती हैं।",
      gu: "સાઇટ ખાતાના સત્રો અને ભાષા પસંદગી માટે કૂકીઝ વાપરે છે. તમારી પસંદ કરેલી દેખાવની ગોઠવણ યાદ રહે તે માટે પસંદગીઓ બ્રાઉઝરમાં સંગ્રહિત થાય છે. તમે બ્રાઉઝર સેટિંગ્સમાંથી તેને દૂર કરી શકો છો, પરંતુ તેનાથી સાઇન ઇન અથવા સાચવેલી પસંદગીઓ પર અસર થઈ શકે છે.",
    },
  "Changes to this notice": {
    hi: "इस सूचना में बदलाव",
    gu: "આ સૂચનામાં ફેરફારો",
  },
  "We may update this page when the service or our data practices change. The date at the top shows when this page was last updated.":
    {
      hi: "सेवा या डेटा से जुड़ी हमारी प्रक्रियाएँ बदलने पर हम इस पृष्ठ को अपडेट कर सकते हैं। ऊपर दी गई तारीख इस पृष्ठ के अंतिम अपडेट की है।",
      gu: "સેવા અથવા અમારી ડેટા પ્રક્રિયાઓ બદલાય ત્યારે અમે આ પાનું અપડેટ કરી શકીએ છીએ. ઉપરની તારીખ આ પાનું છેલ્લે ક્યારે અપડેટ થયું તે બતાવે છે.",
    },
  "Mobile number": { hi: "मोबाइल नंबर", gu: "મોબાઇલ નંબર" },
  "Enter a valid name using letters.": {
    hi: "अक्षरों से सही नाम दर्ज करें।",
    gu: "અક્ષરોમાં માન્ય નામ દાખલ કરો.",
  },
  "Enter a valid email address.": {
    hi: "सही ईमेल पता दर्ज करें।",
    gu: "માન્ય ઈમેલ સરનામું દાખલ કરો.",
  },
  "Enter a valid mobile number with 10 to 15 digits.": {
    hi: "10 से 15 अंकों वाला सही मोबाइल नंबर दर्ज करें।",
    gu: "10 થી 15 અંકોનો માન્ય મોબાઇલ નંબર દાખલ કરો.",
  },
  "Enter a subject with 3 to 150 characters.": {
    hi: "3 से 150 अक्षरों का विषय दर्ज करें।",
    gu: "3 થી 150 અક્ષરોનો વિષય દાખલ કરો.",
  },
  "Enter a message with 10 to 5000 characters.": {
    hi: "10 से 5000 अक्षरों का संदेश दर्ज करें।",
    gu: "10 થી 5000 અક્ષરોનો સંદેશ દાખલ કરો.",
  },
  "Add traveller information now or finish the primary contact details before issuing tickets.":
    {
      hi: "यात्री का विवरण अभी जोड़ें या टिकट जारी करने से पहले प्राथमिक संपर्क का विवरण पूरा करें।",
      gu: "મુસાફરની વિગતો હમણાં ઉમેરો અથવા ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કની વિગતો પૂરી કરો.",
    },
  "Add primary traveller details later": {
    hi: "प्राथमिक यात्री का विवरण बाद में जोड़ें",
    gu: "પ્રાથમિક મુસાફરની વિગતો પછી ઉમેરો",
  },
  "The primary contact form will appear before tickets are issued. A valid phone number is required then.":
    {
      hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का फ़ॉर्म दिखाई देगा। तब एक मान्य फ़ोन नंबर आवश्यक होगा।",
      gu: "ટિકિટ જારી થાય તે પહેલાં પ્રાથમિક સંપર્કનું ફોર્મ દેખાશે. ત્યારે માન્ય ફોન નંબર જરૂરી રહેશે.",
    },
  "Complete primary traveller details": {
    hi: "प्राथमिक यात्री का विवरण पूरा करें",
    gu: "પ્રાથમિક મુસાફરની વિગતો પૂરી કરો",
  },
  "Enter the primary contact phone number before issuing tickets. Other fields are optional.":
    {
      hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का फ़ोन नंबर दर्ज करें। अन्य फ़ील्ड वैकल्पिक हैं।",
      gu: "ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કનો ફોન નંબર દાખલ કરો. અન્ય ક્ષેત્રો વૈકલ્પિક છે.",
    },
  "Close primary traveller details": {
    hi: "प्राथमिक यात्री का विवरण बंद करें",
    gu: "પ્રાથમિક મુસાફરની વિગતો બંધ કરો",
  },
  "Back to review": { hi: "समीक्षा पर वापस जाएँ", gu: "સમીક્ષા પર પાછા જાઓ" },
  "Save details & issue tickets": {
    hi: "विवरण सहेजें और टिकट जारी करें",
    gu: "વિગતો સાચવો અને ટિકિટ જારી કરો",
  },
  "Primary contact details will be requested before tickets are issued.": {
    hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का विवरण माँगा जाएगा।",
    gu: "ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કની વિગતો માંગવામાં આવશે.",
  },
  More: { hi: "और", gu: "વધુ" },
  "Select all rows on this page": {
    hi: "इस पृष्ठ की सभी पंक्तियाँ चुनें",
    gu: "આ પાનાની બધી પંક્તિઓ પસંદ કરો",
  },
  "Select row": { hi: "पंक्ति चुनें", gu: "પંક્તિ પસંદ કરો" },
  "Branch team": { hi: "शाखा की टीम", gu: "શાખાની ટીમ" },
  "View the people assigned to this operating location.": {
    hi: "इस संचालन स्थान पर नियुक्त लोगों को देखें।",
    gu: "આ કાર્યસ્થળે સોંપાયેલા લોકોને જુઓ.",
  },
  "View team members": { hi: "टीम के सदस्य देखें", gu: "ટીમના સભ્યો જુઓ" },
  "Edit vehicle": { hi: "वाहन संपादित करें", gu: "વાહન સંપાદિત કરો" },
  "New vehicle": { hi: "नया वाहन", gu: "નવું વાહન" },
  "Trip details": { hi: "यात्रा का विवरण", gu: "મુસાફરીની વિગતો" },
  Pricing: { hi: "मूल्य", gu: "કિંમત" },
  "Start your workspace": {
    hi: "अपना वर्कस्पेस शुरू करें",
    gu: "તમારું વર્કસ્પેસ શરૂ કરો",
  },
  "Talk to sales": { hi: "सेल्स से बात करें", gu: "સેલ્સ સાથે વાત કરો" },
  "Book a demo": { hi: "डेमो बुक करें", gu: "ડેમો બુક કરો" },
  "Start your free month": {
    hi: "अपना निःशुल्क महीना शुरू करें",
    gu: "તમારો મફત મહિનો શરૂ કરો",
  },
  "First month free for new agencies": {
    hi: "नई एजेंसियों के लिए पहला महीना निःशुल्क",
    gu: "નવી એજન્સીઓ માટે પહેલો મહિનો મફત",
  },
  "We reply within one working day.": {
    hi: "हम एक कार्य दिवस के भीतर उत्तर देते हैं।",
    gu: "અમે એક કાર્યદિવસમાં જવાબ આપીએ છીએ.",
  },
  "What do you need help with?": {
    hi: "आपको किस चीज़ में मदद चाहिए?",
    gu: "તમને શેમાં મદદ જોઈએ છે?",
  },
  "Built for the people behind every departure.": {
    hi: "हर यात्रा के पीछे खड़े लोगों के लिए बनाया गया।",
    gu: "દરેક પ્રવાસ પાછળ ઊભા થયેલા લોકો માટે બનાવેલું.",
  },
  "The operating system for bus operators and travel agencies. Built by DigolTech for the teams behind every departure.":
    {
      hi: "बस ऑपरेटरों और ट्रैवल एजेंसियों के लिए ऑपरेटिंग सिस्टम। हर यात्रा के पीछे खड़ी टीमों के लिए डिगोल टेक द्वारा निर्मित।",
      gu: "બસ ઓપરેટરો અને ટ્રાવેલ એજન્સીઓ માટે ઓપરેટિંગ સિસ્ટમ. દરેક પ્રવાસ પાછળ ઊભી ટીમો માટે ડિગોલ ટેક દ્વારા બનાવેલું.",
    },
  "Operations notes for your team.": {
    hi: "आपकी टीम के लिए ऑपरेशन नोट्स।",
    gu: "તમારી ટીમ માટે ઓપરેશન નોંધો.",
  },
  "Product releases and practical ideas for running routes, bookings and branches. Sent only when you opt in.":
    {
      hi: "रूट, बुकिंग और शाखाएँ चलाने के लिए उत्पाद अपडेट और व्यावहारिक विचार। केवल आपके सहमति से भेजे जाते हैं।",
      gu: "રૂટ, બુકિંગ અને શાખાઓ ચલાવવા માટે પ્રોડક્ટ અપડેટ અને ઉપયોગી વિચાર. ફક્ત તમારી સંમતિથી મોકલાય છે.",
    },
  "Include the best email address for a reply, plus how many branches and services you run. For a personal data request, use the dedicated request page linked below.":
    {
      hi: "उत्तर के लिए सबसे अच्छा ईमेल पता दें, साथ ही यह बताएं कि आप कितनी शाखाएँ और सेवाएँ चलाते हैं। व्यक्तिगत डेटा अनुरोध के लिए नीचे दिए गए अनुरोध पृष्ठ का उपयोग करें।",
      gu: "જવાબ માટે સાચો ઈમેલ સરનામો આપો, અને કેટલી શાખાઓ અને સેવાઓ ચલાવો છે તે પણ જણાવો. વ્યક્તિગત ડેટા વિનંતી માટે નીચે આપેલ વિનંતી પાનો વાપરો.",
    },
  Trip: { hi: "यात्रा", gu: "મુસાફરી" },
  Bus: { hi: "बस", gu: "બસ" },
  Route: { hi: "मार्ग", gu: "રસ્તો" },
  Booking: { hi: "बुकिंग", gu: "બુકિંગ" },
  Passenger: { hi: "यात्री", gu: "પ્રવાસી" },
  Driver: { hi: "चालक", gu: "ચાલક" },
  Agency: { hi: "एजेंसी", gu: "એજન્સી" },
  "Select agency": { hi: "एजेंसी चुनें", gu: "એજન્સી પસંદ કરો" },
  Branch: { hi: "शाखा", gu: "શાખા" },
  Agent: { hi: "एजेंट", gu: "એજન્ટ" },
  Page: { hi: "पृष्ठ", gu: "પાનું" },
  "Jump to a workspace page": {
    hi: "कार्यक्षेत्र पृष्ठ पर जाएँ",
    gu: "કાર્યસ્થળ પાના પર જાઓ",
  },
  "Open workspace page": {
    hi: "कार्यक्षेत्र पृष्ठ खोलें",
    gu: "કાર્યસ્થળ પાનું ખોલો",
  },
  "Searching records…": {
    hi: "रिकॉर्ड खोजे जा रहे हैं…",
    gu: "રેકોર્ડ શોધી રહ્યા છીએ…",
  },
  "No matching records": {
    hi: "कोई मेल खाता रिकॉर्ड नहीं",
    gu: "કોઈ મેળ ખાતો રેકોર્ડ નથી",
  },
  "Search bookings, passengers, trips, buses, routes…": {
    hi: "बुकिंग, यात्री, यात्राएँ, बस, मार्ग खोजें…",
    gu: "બુકિંગ, પ્રવાસી, મુસાફરી, બસ, રસ્તા શોધો…",
  },
  "No bookings, passengers, trips, buses or routes match your search.": {
    hi: "आपकी खोज से कोई बुकिंग, यात्री, यात्रा, बस या मार्ग मेल नहीं खाता।",
    gu: "તમારી શોધ સાથે કોઈ બુકિંગ, પ્રવાસી, મુસાફરી, બસ અથવા રસ્તો મેળ ખાતું નથી.",
  },
  OVERVIEW: { hi: "अवलोकन", gu: "અવલોકન" },
  OPERATIONS: { hi: "संचालन", gu: "કામગીરી" },
  FLEET: { hi: "वाहन बेड़ा", gu: "વાહન ફ્લીટ" },
  PEOPLE: { hi: "लोग", gu: "લોકો" },
  ORGANISATION: { hi: "संगठन", gu: "સંસ્થા" },
  INBOX: { hi: "इनबॉक्स", gu: "ઇનબૉક્સ" },
  ACTIVITY: { hi: "गतिविधि", gu: "પ્રવૃત્તિ" },
  DATA: { hi: "डेटा", gu: "ડેટા" },
  PRIVACY: { hi: "गोपनीयता", gu: "ગોપનીયતા" },
  SETTINGS: { hi: "सेटिंग्स", gu: "સેટિંગ્સ" },
  ACCOUNT: { hi: "खाता", gu: "ખાતું" },
  PLATFORM: { hi: "प्लेटफ़ॉर्म", gu: "પ્લેટફોર્મ" },
  "ACCESS CONTROL": { hi: "पहुँच नियंत्रण", gu: "ઍક્સેસ કંટ્રોલ" },
  FINANCE: { hi: "वित्त", gu: "નાણાકીય" },
  "SEAT LAYOUT": { hi: "सीट लेआउट", gu: "સીટ લેઆઉટ" },
  FILTERS: { hi: "फ़िल्टर", gu: "ફિલ્ટર" },
  TRIP: { hi: "यात्रा", gu: "મુસાફરી" },
  BRANDING: { hi: "ब्रांडिंग", gu: "બ્રાન્ડિંગ" },
  "All buses": { hi: "सभी बसें", gu: "બધી બસો" },
  "All drivers": { hi: "सभी ड्राइवर", gu: "બધા ડ્રાઇવર્સ" },
  "All routes": { hi: "सभी मार्ग", gu: "બધા રસ્તા" },
  "All trips": { hi: "सभी यात्राएँ", gu: "બધી મુસાફરીઓ" },
  "All agencies": { hi: "सभी एजेंसियाँ", gu: "બધી એજન્સીઓ" },
  "All branches": { hi: "सभी शाखाएँ", gu: "બધી શાખાઓ" },
  "All customers": { hi: "सभी ग्राहक", gu: "બધા ગ્રાહકો" },
  "All notifications": { hi: "सभी सूचनाएँ", gu: "બધી સૂચનાઓ" },
  Operations: { hi: "संचालन", gu: "કામગીરી" },
  Schedule: { hi: "समय सारणी", gu: "સમયસરણી" },
  "Your next scheduled departures.": {
    hi: "आपकी अगली निर्धारित यात्राएँ।",
    gu: "તમારી આગલી નિયોજિત મુસાફરીઓ.",
  },
  "Your latest bookings at a glance.": {
    hi: "आपके नवीनतम बुकिंग एक नज़र में।",
    gu: "તમારી તાજેતરની બુકિંગ એક નજરમાં.",
  },
  "Browse passenger bookings and open a ticket to manage its details.": {
    hi: "यात्री बुकिंग देखें और विवरण प्रबंधित करने के लिए टिकट खोलें।",
    gu: "પ્રવાસી બુકિંગ જુઓ અને વિગતો વ્યવસ્થિત કરવા ટિકિટ ખોલો.",
  },
  "Filter activity": { hi: "गतिविधि फ़िल्टर करें", gu: "પ્રવૃત્તિ ફિલ્ટર કરો" },
  "Activity timeline": { hi: "गतिविधि टाइमलाइन", gu: "પ્રવૃત્તિ સમયરેખા" },
  "EVENT HISTORY": { hi: "घटना इतिहास", gu: "ઘટના ઇતિહાસ" },
  "FLEET PARTNERS": { hi: "वाहन साझेदार", gu: "વાહન ભાગીદારો" },
  "Operator directory": { hi: "ऑपरेटर निर्देशिका", gu: "ઓપરેટર ડિરેક્ટરી" },
  "Add operator": { hi: "ऑपरेटर जोड़ें", gu: "ઓપરેટર ઉમેરો" },
  "Save operator": { hi: "ऑपरेटर सहेजें", gu: "ઓપરેટર સાચવો" },
  "No operator assigned": {
    hi: "कोई ऑपरेटर असाइन नहीं है",
    gu: "કોઈ ઓપરેટર સોંપેલ નથી",
  },
  "Add an operator here, then assign them to one or more buses.": {
    hi: "यहाँ ऑपरेटर जोड़ें, फिर उन्हें एक या अधिक बसों से जोड़ें।",
    gu: "અહીં ઓપરેટર ઉમેરો, પછી તેમને એક અથવા વધુ બસો સાથે જોડો.",
  },
  "Manage the companies or owners responsible for your buses.": {
    hi: "अपनी बसों के लिए ज़िम्मेदार कंपनियों या मालिकों को प्रबंधित करें।",
    gu: "તમારી બસો માટે જવાબદાર કંપનીઓ અથવા માલિકોનું સંચાલન કરો.",
  },
  "No operators yet. Add an operator, then assign it to this bus.": {
    hi: "अभी कोई ऑपरेटर नहीं है। ऑपरेटर जोड़ें, फिर इसे इस बस से जोड़ें।",
    gu: "હજુ કોઈ ઓપરેટર નથી. ઓપરેટર ઉમેરો, પછી તેને આ બસ સાથે જોડો.",
  },
  "Add an operator before assigning buses to them.": {
    hi: "बसें असाइन करने से पहले ऑपरेटर जोड़ें।",
    gu: "બસો સોંપતા પહેલાં ઓપરેટર ઉમેરો.",
  },
  "Unable to add operator": {
    hi: "ऑपरेटर नहीं जोड़ा जा सका",
    gu: "ઓપરેટર ઉમેરી શકાયો નથી",
  },
  "Trip status": { hi: "यात्रा की स्थिति", gu: "મુસાફરીની સ્થિતિ" },
  "Cancel this trip if it will no longer operate.": {
    hi: "यदि यह यात्रा अब संचालित नहीं होगी तो इसे रद्द करें।",
    gu: "જો આ મુસાફરી હવે ચલાવવામાં ન આવે તો તે રદ કરો.",
  },
  "Assigned resources": { hi: "सौंपे गए संसाधन", gu: "ફાળવેલા સાધનો" },
  "Bus & crew": { hi: "बस और चालक दल", gu: "બસ અને ક્રુ" },
  "Route sequence": { hi: "मार्ग क्रम", gu: "રસ્તાનો ક્રમ" },
  "Tour itinerary": { hi: "टूर यात्रा-क्रम", gu: "ટૂર ઇટિનરી" },
  "Day-by-day stops": { hi: "दिन-दिन के पड़ाव", gu: "દરિયેલા સ્ટોપ્સ" },
  Stops: { hi: "पड़ाव", gu: "સ્ટોપ્સ" },
  "Book a trip": { hi: "यात्रा बुक करें", gu: "મુસાફરી બુક કરો" },
  "DATA WORKSPACE": { hi: "डेटा कार्यक्षेत्र", gu: "ડેટા કાર્યસ્થળ" },
  "Move records with confidence": {
    hi: "रिकॉर्ड आत्मविश्वास से स्थानांतरित करें",
    gu: "રેકોર્ડ વિશ્વાસથી સ્થળાંતર કરો",
  },
  "STEP 01": { hi: "चरण 01", gu: "પગલ 01" },
  "STEP 02": { hi: "चरण 02", gu: "પગલ 02" },
  "VALIDATION RESULTS": { hi: "सत्यापन परिणाम", gu: "ચકાસણી પરિણામો" },
  "Choose records": { hi: "रिकॉर्ड चुनें", gu: "રેકોર્ડ પસંદ કરો" },
  "Select the data you want to work with.": {
    hi: "वह डेटा चुनें जिसके साथ आप काम करना चाहते हैं।",
    gu: "તમે કામ કરવા માંગતા હો તે ડેટા પસંદ કરો.",
  },
  "Upload and validate": {
    hi: "अपलोड करें और सत्यापित करें",
    gu: "અપલોડ કરો અને ચકાસો",
  },
  "LAYOUT SETUP": { hi: "लेआउट सेटअप", gu: "લેઆઉટ સેટઅપ" },
  "Choose a bus": { hi: "बस चुनें", gu: "બસ પસંદ કરો" },
  "Plan the passenger seats": {
    hi: "यात्री सीटों की योजना बनाएँ",
    gu: "પ્રવાસી સીટની યોજના કરો",
  },
  "BUS SEAT MAP · FRONT": { hi: "बस सीट मैप · आगे", gu: "બસ સીટ મેપ · આગળ" },
  "Seat plan": { hi: "सीट योजना", gu: "સીટ યોજના" },
  "EDIT SEAT": { hi: "सीट संपादित करें", gu: "સીટ સંપાદિત કરો" },
  "Booking desk": { hi: "बुकिंग डेस्क", gu: "બુકિંગ ડેસ્ક" },
  "Ready to book a trip?": {
    hi: "यात्रा बुक करने के लिए तैयार हैं?",
    gu: "મુસાફરી બુક કરવા તૈયાર છો?",
  },
  "SUPER ADMIN": { hi: "सुपर एडमिन", gu: "સુપર એડમિન" },
  "Agency subscription management": {
    hi: "एजेंसी सदस्यता प्रबंधन",
    gu: "એજન્સી સબ્સ્ક્રિપ્શન વ્યવસ્થાપન",
  },
  "CUSTOMER REQUESTS": { hi: "ग्राहक अनुरोध", gu: "ગ્રાહક વિનંતીઓ" },
  "CANCELLATION & REFUND REPORT": {
    hi: "रद्दीकरण और धनवापसी रिपोर्ट",
    gu: "રદ અને રિફંડ રિપોર્ટ",
  },
  "CANCELLATION REVIEW": { hi: "रद्दीकरण समीक्षा", gu: "રદીकरણ સમીક્ષા" },
  "Recorded activity": { hi: "दर्ज गतिविधि", gu: "નોંધેલી પ્રવૃત્તિ" },
  "REPORT PERIOD": { hi: "रिपोर्ट अवधि", gu: "રિપોર્ટ સમયગાળો" },
  "Filter your overview": {
    hi: "अपना अवलोकन फ़िल्टर करें",
    gu: "તમારું અવલોકન ફિલ્ટર કરો",
  },
  PERFORMANCE: { hi: "प्रदर्शन", gu: "કામગીરી" },
  "CASH FLOW": { hi: "नकद प्रवाह", gu: "રોકડ પ્રવાહ" },
  TRANSACTIONS: { hi: "लेनदेन", gu: "વ્યવહારો" },
  "FINANCE OPERATIONS": { hi: "वित्तीय संचालन", gu: "નાણાકીય કામગીરી" },
  "BOOKING COLLECTIONS": { hi: "बुकिंग संग्रह", gu: "બુકિંગ સંગ્રહ" },
  "AGENCY POLICY": { hi: "एजेंसी नीति", gu: "એજન્સી નીતિ" },
  "ACCOUNT ACTIVITY": { hi: "खाता गतिविधि", gu: "ખાતા પ્રવૃત્તિ" },
  "YOUR DATA, YOUR CONTROL": {
    hi: "आपका डेटा, आपका नियंत्रण",
    gu: "તમારો ડેટા, તમારું નિયંત્રણ",
  },
  "REQUEST HISTORY": { hi: "अनुरोध इतिहास", gu: "વિનંતી ઇતિહાસ" },
  "Recent requests": { hi: "हाल के अनुरोध", gu: "તાજેતરની વિનંતીઓ" },
  "Request your account data": {
    hi: "अपना खाता डेटा मांगें",
    gu: "તમારો ખાતા ડેટા માંગો",
  },
  "Review requests": {
    hi: "अनुरोधों की समीक्षा करें",
    gu: "વિનંતીઓની સમીક્ષા કરો",
  },
  "USER SETTINGS": { hi: "उपयोगकर्ता सेटिंग्स", gu: "વપરાશકર્તા સેટિંગ્સ" },
  "USER PROFILE": { hi: "उपयोगकर्ता प्रोफ़ाइल", gu: "વપરાશકર્તા પ્રોફાઇલ" },
  "AGENCY PROFILE": { hi: "एजेंसी प्रोफ़ाइल", gu: "એજન્સી પ્રોફાઇલ" },
  AGENCY: { hi: "एजेंसी", gu: "એજન્સી" },
  "Business details": { hi: "व्यवसाय विवरण", gu: "વ્યવસાય વિગતો" },
  "Logo and signature": { hi: "लोगो और हस्ताक्षर", gu: "લોગો અને સહી" },
  "GET THINGS DONE": { hi: "काम पूरा करें", gu: "કામ પૂર્ણ કરો" },
  "Quick actions": { hi: "त्वरित कार्य", gu: "ઝડપી કાર્યો" },
  "Your everyday tools, one click away.": {
    hi: "आपके रोज़मर्रा के उपकरण, बस एक क्लिक पर।",
    gu: "તમારા રોજિંદા સાધનો, માત્ર એક ક્લિક દૂર.",
  },
  "AT A GLANCE": { hi: "एक नज़र में", gu: "એક નજરમાં" },
  "Today's overview": { hi: "आज का अवलोकन", gu: "આજનો સારાંશ" },
  "Platform overview": { hi: "प्लेटफ़ॉर्म अवलोकन", gu: "પ્લેટફોર્મનો સારાંશ" },
  "Live totals across the travel network.": {
    hi: "यात्रा नेटवर्क के सभी नवीनतम आँकड़े।",
    gu: "ટ્રાવેલ નેટવર્કના તાજા આંકડા.",
  },
  "Live numbers for your operating scope.": {
    hi: "आपके कार्यक्षेत्र के नवीनतम आँकड़े।",
    gu: "તમારા કાર્યક્ષેત્રના તાજા આંકડા.",
  },
  "Quick booking": { hi: "त्वरित बुकिंग", gu: "ઝડપી બુકિંગ" },
  "Find a trip and reserve seats": {
    hi: "यात्रा खोजें और सीट आरक्षित करें",
    gu: "મુસાફરી શોધો અને બેઠકો બુક કરો",
  },
  "Tickets & bookings": { hi: "टिकट और बुकिंग", gu: "ટિકિટ અને બુકિંગ" },
  "Find tickets and manage bookings": {
    hi: "टिकट खोजें और बुकिंग प्रबंधित करें",
    gu: "ટિકિટ શોધો અને બુકિંગ સંચાલિત કરો",
  },
  "Manage buses": { hi: "बसें प्रबंधित करें", gu: "બસો સંચાલિત કરો" },
  "Keep your fleet ready to travel": {
    hi: "अपने बेड़े को यात्रा के लिए तैयार रखें",
    gu: "તમારો કાફલો મુસાફરી માટે તૈયાર રાખો",
  },
  "Manage trips": { hi: "यात्राएँ प्रबंधित करें", gu: "મુસાફરીઓ સંચાલિત કરો" },
  "Review departures and schedules": {
    hi: "प्रस्थान और समय-सारणी देखें",
    gu: "પ્રસ્થાન અને સમયપત્રક જુઓ",
  },
  "Payments, refunds, and balances": {
    hi: "भुगतान, रिफंड और शेष राशि",
    gu: "ચુકવણી, રિફંડ અને બાકી રકમ",
  },
  "Manage team": { hi: "टीम प्रबंधित करें", gu: "ટીમ સંચાલિત કરો" },
  "Manage staff and branch assignments": {
    hi: "कर्मचारी और शाखा नियुक्तियाँ प्रबंधित करें",
    gu: "કર્મચારીઓ અને શાખાની સોંપણીઓ સંચાલિત કરો",
  },
  "Active buses": { hi: "सक्रिय बसें", gu: "સક્રિય બસો" },
  "Ready for operations": {
    hi: "संचालन के लिए तैयार",
    gu: "કામગીરી માટે તૈયાર",
  },
  "Review agencies across the platform": {
    hi: "प्लेटफ़ॉर्म की एजेंसियाँ देखें",
    gu: "પ્લેટફોર્મની એજન્સીઓ જુઓ",
  },
  "Review operating locations": {
    hi: "संचालन स्थान देखें",
    gu: "કામગીરીના સ્થળો જુઓ",
  },
  "Across the platform": {
    hi: "पूरे प्लेटफ़ॉर्म पर",
    gu: "સમગ્ર પ્લેટફોર્મ પર",
  },
  Employees: { hi: "कर्मचारी", gu: "કર્મચારીઓ" },
  "Agency owner": { hi: "एजेंसी मालिक", gu: "એજન્સી માલિક" },
  "Branch admin": { hi: "शाखा प्रशासक", gu: "શાખા સંચાલક" },
  Employee: { hi: "कर्मचारी", gu: "કર્મચારી" },
  "Employee (default)": { hi: "कर्मचारी (डिफ़ॉल्ट)", gu: "કર્મચારી (ડિફોલ્ટ)" },
  Team: { hi: "टीम", gu: "ટીમ" },
  "Team member": { hi: "टीम सदस्य", gu: "ટીમ સભ્ય" },
  "Add team member": { hi: "टीम सदस्य जोड़ें", gu: "ટીમ સભ્ય ઉમેરો" },
  "Manage branch admins and employees across your agency.": {
    hi: "अपनी एजेंसी की शाखाओं के प्रशासक और कर्मचारी प्रबंधित करें।",
    gu: "તમારી એજન્સીના શાખા સંચાલકો અને કર્મચારીઓ સંચાલિત કરો.",
  },
  "Manage employees in your assigned branch.": {
    hi: "अपनी नियुक्त शाखा के कर्मचारी प्रबंधित करें।",
    gu: "તમારી સોંપેલી શાખાના કર્મચારીઓ સંચાલિત કરો.",
  },
  "Admin not assigned": {
    hi: "प्रशासक नियुक्त नहीं है",
    gu: "સંચાલક નિયુક્ત નથી",
  },
  "Appoint admin": { hi: "प्रशासक नियुक्त करें", gu: "સંચાલક નિયુક્ત કરો" },
  "Advanced access": { hi: "उन्नत पहुँच", gu: "અદ્યતન પ્રવેશ" },
  "Advanced access settings": {
    hi: "उन्नत पहुँच सेटिंग्स",
    gu: "અદ્યતન પ્રવેશ સેટિંગ્સ",
  },
  "Manage custom roles": {
    hi: "कस्टम भूमिकाएँ प्रबंधित करें",
    gu: "કસ્ટમ ભૂમિકાઓ સંચાલિત કરો",
  },
  "Use custom roles only when the standard owner, branch admin, and employee roles do not meet your needs.":
    {
      hi: "कस्टम भूमिकाएँ तभी उपयोग करें जब मालिक, शाखा प्रशासक और कर्मचारी की मानक भूमिकाएँ आपकी ज़रूरत पूरी न करें।",
      gu: "માલિક, શાખા સંચાલક અને કર્મચારીની સામાન્ય ભૂમિકાઓ તમારી જરૂરિયાત પૂરી ન કરે ત્યારે જ કસ્ટમ ભૂમિકાઓ વાપરો.",
    },
  "Only agency owners can manage advanced access.": {
    hi: "केवल एजेंसी मालिक उन्नत पहुँच प्रबंधित कर सकते हैं।",
    gu: "માત્ર એજન્સી માલિકો અદ્યતન પ્રવેશ સંચાલિત કરી શકે છે.",
  },
  "Only agency owners and branch admins can manage employees.": {
    hi: "केवल एजेंसी मालिक और शाखा प्रशासक कर्मचारी प्रबंधित कर सकते हैं।",
    gu: "માત્ર એજન્સી માલિકો અને શાખા સંચાલકો કર્મચારીઓ સંચાલિત કરી શકે છે.",
  },
  "Custom access is managed by the agency owner.": {
    hi: "कस्टम पहुँच एजेंसी मालिक प्रबंधित करता है।",
    gu: "કસ્ટમ પ્રવેશ એજન્સી માલિક સંચાલિત કરે છે.",
  },
  "Manages the agency, all branches, and team access. Operates the main branch by default.":
    {
      hi: "एजेंसी, सभी शाखाएँ और टीम की पहुँच प्रबंधित करता है। डिफ़ॉल्ट रूप से मुख्य शाखा संचालित करता है।",
      gu: "એજન્સી, બધી શાખાઓ અને ટીમનો પ્રવેશ સંચાલિત કરે છે. ડિફોલ્ટ રૂપે મુખ્ય શાખા ચલાવે છે.",
    },
  "Runs this branch and manages its employees. Appointed by the agency owner.":
    {
      hi: "इस शाखा को संचालित करता है और उसके कर्मचारी प्रबंधित करता है। एजेंसी मालिक द्वारा नियुक्त।",
      gu: "આ શાખા ચલાવે છે અને તેના કર્મચારીઓ સંચાલિત કરે છે. એજન્સી માલિક દ્વારા નિયુક્ત.",
    },
  "Works with bookings, customers, finance, trips, and fleet in this branch. Cannot manage staff or agency settings.":
    {
      hi: "इस शाखा की बुकिंग, ग्राहक, वित्त, यात्राएँ और वाहनों का काम करता है। कर्मचारी या एजेंसी सेटिंग्स प्रबंधित नहीं कर सकता।",
      gu: "આ શાખાની બુકિંગ, ગ્રાહકો, નાણાં, મુસાફરી અને વાહનોનું કામ કરે છે. કર્મચારીઓ અથવા એજન્સી સેટિંગ્સ સંચાલિત કરી શકતો નથી.",
    },
  "Branch bookings": { hi: "शाखा बुकिंग", gu: "શાખાની બુકિંગ" },
  "Employee dashboard": { hi: "कर्मचारी डैशबोर्ड", gu: "કર્મચારી ડેશબોર્ડ" },
  "Employee commission": { hi: "कर्मचारी कमीशन", gu: "કર્મચારી કમિશન" },
  "TEAM & OPERATOR BALANCES": {
    hi: "टीम और ऑपरेटर शेष",
    gu: "ટીમ અને ઓપરેટર બેલેન્સ",
  },
  Extra: { hi: "अतिरिक्त", gu: "વધારાનું" },
  "User menu": { hi: "उपयोगकर्ता मेनू", gu: "વપરાશકર્તા મેનુ" },
  Security: { hi: "सुरक्षा", gu: "સુરક્ષા" },
  "UI settings": { hi: "इंटरफ़ेस सेटिंग्स", gu: "ઇન્ટરફેસ સેટિંગ્સ" },
  "Subscription & billing": {
    hi: "सदस्यता और बिलिंग",
    gu: "સબ્સ્ક્રિપ્શન અને બિલિંગ",
  },
  "Manage your profile, security, agency, and workspace preferences.": {
    hi: "अपनी प्रोफ़ाइल, सुरक्षा, एजेंसी और कार्यक्षेत्र की प्राथमिकताएँ प्रबंधित करें।",
    gu: "તમારી પ્રોફાઇલ, સુરક્ષા, એજન્સી અને કાર્યસ્થળની પસંદગીઓ સંચાલિત કરો.",
  },
  "Manage your data and privacy requests.": {
    hi: "अपना डेटा और गोपनीयता अनुरोध प्रबंधित करें।",
    gu: "તમારો ડેટા અને ગોપનીયતા વિનંતીઓ સંચાલિત કરો.",
  },
  "Bulk data is available to agency administrators.": {
    hi: "बल्क डेटा एजेंसी प्रशासकों के लिए उपलब्ध है।",
    gu: "બલ્ક ડેટા એજન્સી સંચાલકો માટે ઉપલબ્ધ છે.",
  },
  "WORKSPACE PREFERENCES": {
    hi: "कार्यक्षेत्र की प्राथमिकताएँ",
    gu: "કાર્યસ્થળની પસંદગીઓ",
  },
  "Make the workspace yours": {
    hi: "कार्यक्षेत्र अपनी पसंद के अनुसार बनाएँ",
    gu: "કાર્યસ્થળને તમારી પસંદ મુજબ બનાવો",
  },
  "Choose your language and display preferences.": {
    hi: "अपनी भाषा और प्रदर्शन की प्राथमिकताएँ चुनें।",
    gu: "તમારી ભાષા અને પ્રદર્શનની પસંદગીઓ પસંદ કરો.",
  },
  "Select the language used across the platform.": {
    hi: "प्लेटफ़ॉर्म में उपयोग होने वाली भाषा चुनें।",
    gu: "પ્લેટફોર્મમાં વપરાતી ભાષા પસંદ કરો.",
  },
  "Display density": { hi: "प्रदर्शन घनत्व", gu: "પ્રદર્શન ઘનતા" },
  "Adjust spacing in your workspace. Saved on this device.": {
    hi: "कार्यक्षेत्र का अंतराल समायोजित करें। इस डिवाइस पर सहेजा जाता है।",
    gu: "કાર્યસ્થળમાં અંતર ગોઠવો. આ ઉપકરણ પર સાચવવામાં આવે છે.",
  },
  Comfortable: { hi: "आरामदायक", gu: "આરામદાયક" },
  Compact: { hi: "सघन", gu: "સંક્ષિપ્ત" },
  "Display preference saved.": {
    hi: "प्रदर्शन की प्राथमिकता सहेजी गई।",
    gu: "પ્રદર્શનની પસંદગી સાચવવામાં આવી.",
  },
  "Preference applied for this session. Browser storage is unavailable.": {
    hi: "इस सत्र में प्राथमिकता लागू हुई। ब्राउज़र संग्रहण उपलब्ध नहीं है।",
    gu: "આ સત્ર માટે પસંદગી લાગુ કરી. બ્રાઉઝર સંગ્રહ ઉપલબ્ધ નથી.",
  },
  Language: { hi: "भाषा", gu: "ભાષા" },
  "Traos by DigolTech home": {
    hi: "Traos by DigolTech होम",
    gu: "Traos by DigolTech હોમ",
  },
  "Main navigation": { hi: "मुख्य नेविगेशन", gu: "મુખ્ય નેવિગેશન" },
  "Account navigation": { hi: "खाता नेविगेशन", gu: "ખાતા નેવિગેશન" },
  "Page navigation": { hi: "पृष्ठ नेविगेशन", gu: "પૃષ્ઠ નેવિગેશન" },
  "Keep your routes, seats, team, and bookings moving together with Traos by DigolTech.":
    {
      hi: "Traos by DigolTech के साथ अपने मार्ग, सीटें, टीम और बुकिंग एक साथ सँभालें।",
      gu: "Traos by DigolTech સાથે તમારા રૂટ, બેઠકો, ટીમ અને બુકિંગને એકસાથે સંચાલિત કરો.",
    },
  Explore: { hi: "देखें", gu: "જુઓ" },
  Information: { hi: "जानकारी", gu: "માહિતી" },
  "Subscribe to newsletter": {
    hi: "न्यूज़लेटर की सदस्यता लें",
    gu: "સમાચારપત્ર માટે નોંધણી કરો",
  },
  "Good news for the road ahead.": {
    hi: "आगे की राह के लिए अच्छी खबरें।",
    gu: "આગળની સફર માટે સારા સમાચાર.",
  },
  "Every trip.": { hi: "हर यात्रा।", gu: "દરેક મુસાફરી." },
  "One clear view.": { hi: "एक स्पष्ट नज़रिया।", gu: "એક સ્પષ્ટ દૃશ્ય." },
  "Less chasing.": { hi: "कम भागदौड़।", gu: "ઓછી દોડધામ." },
  "More moving.": { hi: "ज़्यादा प्रगति।", gu: "વધુ પ્રગતિ." },
  "More clarity for every route, booking, and decision. Built by DigolTech for travel teams on the move.":
    {
      hi: "हर मार्ग, बुकिंग और निर्णय में अधिक स्पष्टता। DigolTech ने यात्रा टीमों के लिए बनाया है।",
      gu: "દરેક રૂટ, બુકિંગ અને નિર્ણયમાં વધુ સ્પષ્ટતા. DigolTech દ્વારા ટ્રાવેલ ટીમો માટે બનાવેલું.",
    },
  "Product updates and useful travel operations ideas. Sent only when you opt in.":
    {
      hi: "उत्पाद की खबरें और यात्रा संचालन के उपयोगी सुझाव। केवल आपकी सहमति पर भेजे जाएँगे।",
      gu: "ઉત્પાદન સમાચાર અને મુસાફરી સંચાલન માટે ઉપયોગી સૂચનો. તમારી સંમતિ હોય ત્યારે જ મોકલાશે.",
    },
  "Your email address": { hi: "आपका ईमेल पता", gu: "તમારું ઈમેઇલ સરનામું" },
  "Check your inbox to confirm your subscription.": {
    hi: "सदस्यता की पुष्टि के लिए अपना इनबॉक्स देखें।",
    gu: "નોંધણીની પુષ્ટિ માટે તમારું ઇનબૉક્સ તપાસો.",
  },
  "We could not send the confirmation. Please try again.": {
    hi: "पुष्टि संदेश नहीं भेजा जा सका। कृपया फिर कोशिश करें।",
    gu: "પુષ્ટિ સંદેશ મોકલી શકાયો નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "Confirm your email to subscribe. Unsubscribe any time.": {
    hi: "सदस्यता के लिए ईमेल की पुष्टि करें। कभी भी सदस्यता समाप्त कर सकते हैं।",
    gu: "નોંધણી માટે ઈમેઇલની પુષ્ટિ કરો. ગમે ત્યારે નોંધણી રદ કરી શકો છો.",
  },
  "Thoughtfully made for travel teams.": {
    hi: "यात्रा टीमों के लिए सोच समझकर बनाया गया।",
    gu: "ટ્રાવેલ ટીમો માટે વિચારપૂર્વક બનાવેલું.",
  },
  "Confirming your subscription…": {
    hi: "आपकी सदस्यता की पुष्टि हो रही है…",
    gu: "તમારી નોંધણીની પુષ્ટિ થઈ રહી છે…",
  },
  "You’re on the list.": {
    hi: "आप सूची में शामिल हो गए हैं।",
    gu: "તમે યાદીમાં સામેલ થઈ ગયા છો.",
  },
  "This link is unavailable.": {
    hi: "यह लिंक उपलब्ध नहीं है।",
    gu: "આ લિંક ઉપલબ્ધ નથી.",
  },
  "Thanks for joining. Watch your inbox for Traos by DigolTech updates.": {
    hi: "जुड़ने के लिए धन्यवाद। Traos by DigolTech की खबरों के लिए अपना इनबॉक्स देखें।",
    gu: "જોડાવા બદલ આભાર. Traos by DigolTechના સમાચાર માટે તમારું ઇનબૉક્સ તપાસો.",
  },
  "The link may be invalid. You can subscribe again from the home page.": {
    hi: "लिंक अमान्य हो सकता है। आप होम पेज से फिर सदस्यता ले सकते हैं।",
    gu: "લિંક અમાન્ય હોઈ શકે છે. તમે હોમ પેજ પરથી ફરી નોંધણી કરી શકો છો.",
  },
  "One moment while we confirm your email.": {
    hi: "हम आपके ईमेल की पुष्टि कर रहे हैं।",
    gu: "અમે તમારા ઈમેઇલની પુષ્ટિ કરી રહ્યા છીએ.",
  },
  "Updating your preference…": {
    hi: "आपकी पसंद अपडेट हो रही है…",
    gu: "તમારી પસંદગી અપડેટ થઈ રહી છે…",
  },
  "You’ve been unsubscribed.": {
    hi: "आपकी सदस्यता समाप्त कर दी गई है।",
    gu: "તમારી નોંધણી રદ કરવામાં આવી છે.",
  },
  "You won’t receive newsletter updates from us.": {
    hi: "अब आपको हमारे न्यूज़लेटर नहीं मिलेंगे।",
    gu: "હવે તમને અમારા સમાચારપત્ર નહીં મળે.",
  },
  "Please use the unsubscribe link in your latest email.": {
    hi: "कृपया अपने नवीनतम ईमेल का सदस्यता समाप्ति लिंक उपयोग करें।",
    gu: "કૃપા કરીને તમારા તાજેતરના ઈમેઇલમાં આપેલી નોંધણી રદ કરવાની લિંક વાપરો.",
  },
  "One moment, please.": {
    hi: "कृपया एक क्षण रुकें।",
    gu: "કૃપા કરીને એક ક્ષણ રાહ જુઓ.",
  },
  "Bookings that stay in sync": {
    hi: "हमेशा तालमेल में रहने वाली बुकिंग",
    gu: "હંમેશા સુમેળમાં રહેતા બુકિંગ",
  },
  "Finance with a clear trail": {
    hi: "स्पष्ट हिसाब वाला वित्त प्रबंधन",
    gu: "સ્પષ્ટ હિસાબ સાથેનું નાણાં સંચાલન",
  },
  "The right view for every team": {
    hi: "हर टीम के लिए सही जानकारी",
    gu: "દરેક ટીમ માટે યોગ્ય માહિતી",
  },
  "Set up your network": {
    hi: "अपना नेटवर्क स्थापित करें",
    gu: "તમારું નેટવર્ક ગોઠવો",
  },
  "Bring branches, people, fleet, and routes into one place.": {
    hi: "शाखाओं, लोगों, वाहनों और मार्गों को एक जगह लाएँ।",
    gu: "શાખાઓ, લોકો, વાહનો અને રૂટને એક જગ્યાએ લાવો.",
  },
  "Plan the next departure": {
    hi: "अगली यात्रा की योजना बनाएँ",
    gu: "આગામી પ્રસ્થાનની યોજના બનાવો",
  },
  "Schedule trips, set fares, and make seats ready to sell.": {
    hi: "यात्राएँ तय करें, किराया निर्धारित करें और सीटें बिक्री के लिए तैयार करें।",
    gu: "મુસાફરી નક્કી કરો, ભાડાં ગોઠવો અને બેઠકો વેચાણ માટે તૈયાર કરો.",
  },
  "Keep the whole journey moving": {
    hi: "पूरी यात्रा को सुचारु रखें",
    gu: "સમગ્ર સફરને સરળતાથી આગળ વધારો",
  },
  "Manage bookings, payments, cancellations, and reports together.": {
    hi: "बुकिंग, भुगतान, रद्दीकरण और रिपोर्ट एक साथ सँभालें।",
    gu: "બુકિંગ, ચુકવણી, રદબાતલ અને અહેવાલ એક સાથે સંચાલિત કરો.",
  },
  Platform: { hi: "प्लेटफ़ॉर्म", gu: "પ્લેટફોર્મ" },
  Contact: { hi: "संपर्क", gu: "સંપર્ક" },
  "Get started": { hi: "शुरू करें", gu: "શરૂ કરો" },
  "Sign in": { hi: "साइन इन करें", gu: "સાઇન ઇન કરો" },
  "Sign out": { hi: "साइन आउट करें", gu: "સાઇન આઉટ કરો" },
  "Log out": { hi: "लॉग आउट करें", gu: "લૉગ આઉટ કરો" },
  "Create your account": { hi: "अपना खाता बनाएँ", gu: "તમારું ખાતું બનાવો" },
  "Create an account": { hi: "खाता बनाएँ", gu: "ખાતું બનાવો" },
  "I already have an account": {
    hi: "मेरे पास पहले से खाता है",
    gu: "મારું ખાતું પહેલેથી છે",
  },
  "How it works": { hi: "यह कैसे काम करता है", gu: "તે કેવી રીતે કામ કરે છે" },
  Finance: { hi: "हिसाब", gu: "હિસાબ" },
  Dashboard: { hi: "डैशबोर्ड", gu: "ડૅશબોર્ડ" },
  "Agency dashboard": { hi: "एजेंसी डैशबोर्ड", gu: "એજન્સી ડૅશબોર્ડ" },
  "Branch dashboard": { hi: "शाखा डैशबोर्ड", gu: "શાખા ડૅશબોર્ડ" },
  "A live overview of your agency operations.": {
    hi: "आपकी एजेंसी के संचालन की ताज़ा जानकारी।",
    gu: "તમારી એજન્સીની કામગીરીની તાજી માહિતી.",
  },
  "A live overview of your branch operations.": {
    hi: "आपकी शाखा के संचालन की ताज़ा जानकारी।",
    gu: "તમારી શાખાની કામગીરીની તાજી માહિતી.",
  },
  "Bookings today": { hi: "आज की बुकिंग", gu: "આજનાં બુકિંગ" },
  "Sales today": { hi: "आज की बिक्री", gu: "આજનું વેચાણ" },
  "Upcoming trips": { hi: "आगामी यात्राएँ", gu: "આગામી મુસાફરીઓ" },
  "Confirmed bookings": { hi: "पुष्ट बुकिंग", gu: "પુષ્ટિ થયેલા બુકિંગ" },
  "Confirmed booking value": {
    hi: "पुष्ट बुकिंग का मूल्य",
    gu: "પુષ્ટિ થયેલા બુકિંગનું મૂલ્ય",
  },
  "Scheduled departures": {
    hi: "निर्धारित प्रस्थान",
    gu: "નિર્ધારિત પ્રસ્થાન",
  },
  Bookings: { hi: "बुकिंग", gu: "બુકિંગ" },
  Trips: { hi: "यात्राएँ", gu: "મુસાફરીઓ" },
  "seats left": { hi: "सीटें बची हैं", gu: "બેઠકો બાકી છે" },
  "bus photo": { hi: "बस की फ़ोटो", gu: "બસનો ફોટો" },
  "bus photos": { hi: "बस की फ़ोटो", gu: "બસના ફોટા" },
  Buses: { hi: "बसें", gu: "બસો" },
  "Routes & Stops": { hi: "मार्ग और स्टॉप", gu: "રૂટ અને સ્ટોપ" },
  Routes: { hi: "मार्ग", gu: "રૂટ" },
  Operators: { hi: "ऑपरेटर", gu: "ઓપરેટરો" },
  Branches: { hi: "शाखाएँ", gu: "શાખાઓ" },
  Agents: { hi: "एजेंट", gu: "એજન્ટો" },
  Drivers: { hi: "ड्राइवर", gu: "ડ્રાઇવરો" },
  "Roles & permissions": {
    hi: "भूमिकाएँ और अनुमतियाँ",
    gu: "ભૂમિકાઓ અને પરવાનગીઓ",
  },
  "Agency activity": { hi: "एजेंसी गतिविधि", gu: "એજન્સીની પ્રવૃત્તિ" },
  "Bulk data": { hi: "बल्क डेटा", gu: "બલ્ક ડેટા" },
  "Privacy requests": { hi: "गोपनीयता अनुरोध", gu: "ગોપનીયતા વિનંતીઓ" },
  Notifications: { hi: "सूचनाएँ", gu: "સૂચનાઓ" },
  Settings: { hi: "सेटिंग्स", gu: "સેટિંગ્સ" },
  "My profile": { hi: "मेरी प्रोफ़ाइल", gu: "મારી પ્રોફાઇલ" },
  "Profile & settings": {
    hi: "प्रोफ़ाइल और सेटिंग्स",
    gu: "પ્રોફાઇલ અને સેટિંગ્સ",
  },
  Home: { hi: "होम", gu: "હોમ" },
  Search: { hi: "खोजें", gu: "શોધો" },
  Cancel: { hi: "रद्द करें", gu: "રદ કરો" },
  Save: { hi: "सहेजें", gu: "સાચવો" },
  Delete: { hi: "हटाएँ", gu: "કાઢી નાખો" },
  Edit: { hi: "संपादित करें", gu: "ફેરફાર કરો" },
  Add: { hi: "जोड़ें", gu: "ઉમેરો" },
  Close: { hi: "बंद करें", gu: "બંધ કરો" },
  Back: { hi: "वापस", gu: "પાછા" },
  Next: { hi: "अगला", gu: "આગળ" },
  Continue: { hi: "जारी रखें", gu: "ચાલુ રાખો" },
  Submit: { hi: "जमा करें", gu: "સબમિટ કરો" },
  "Loading...": { hi: "लोड हो रहा है...", gu: "લોડ થઈ રહ્યું છે..." },
  "No results found": {
    hi: "कोई परिणाम नहीं मिला",
    gu: "કોઈ પરિણામ મળ્યું નથી",
  },
  Email: { hi: "ईमेल", gu: "ઈમેઇલ" },
  "Email address": { hi: "ईमेल पता", gu: "ઈમેઇલ સરનામું" },
  Password: { hi: "पासवर्ड", gu: "પાસવર્ડ" },
  "Confirm password": {
    hi: "पासवर्ड की पुष्टि करें",
    gu: "પાસવર્ડની પુષ્ટિ કરો",
  },
  "Your password": { hi: "आपका पासवर्ड", gu: "તમારો પાસવર્ડ" },
  "Show password": { hi: "पासवर्ड दिखाएँ", gu: "પાસવર્ડ બતાવો" },
  "Hide password": { hi: "पासवर्ड छिपाएँ", gu: "પાસવર્ડ છુપાવો" },
  "Enter a valid email address": {
    hi: "सही ईमेल पता दर्ज करें",
    gu: "માન્ય ઈમેઇલ સરનામું દાખલ કરો",
  },
  "Password must be at least 8 characters": {
    hi: "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए",
    gu: "પાસવર્ડ ઓછામાં ઓછો 8 અક્ષરનો હોવો જોઈએ",
  },
  "Passwords do not match": {
    hi: "पासवर्ड मेल नहीं खाते",
    gu: "પાસવર્ડ મેળ ખાતા નથી",
  },
  "Check your details": { hi: "अपनी जानकारी जाँचें", gu: "તમારી માહિતી તપાસો" },
  "Unable to sign in": {
    hi: "साइन इन नहीं हो सका",
    gu: "સાઇન ઇન થઈ શક્યું નથી",
  },
  "Unable to create account": {
    hi: "खाता नहीं बनाया जा सका",
    gu: "ખાતું બનાવી શકાયું નથી",
  },
  "Signing in…": { hi: "साइन इन हो रहा है…", gu: "સાઇન ઇન થઈ રહ્યું છે…" },
  "Creating account…": {
    hi: "खाता बनाया जा रहा है…",
    gu: "ખાતું બનાવાઈ રહ્યું છે…",
  },
  "First name": { hi: "पहला नाम", gu: "પ્રથમ નામ" },
  "Last name": { hi: "उपनाम", gu: "અટક" },
  Phone: { hi: "फ़ोन", gu: "ફોન" },
  Name: { hi: "नाम", gu: "નામ" },
  Status: { hi: "स्थिति", gu: "સ્થિતિ" },
  Date: { hi: "तारीख", gu: "તારીખ" },
  Amount: { hi: "राशि", gu: "રકમ" },
  Actions: { hi: "कार्रवाइयाँ", gu: "ક્રિયાઓ" },
  ACTIVE: { hi: "सक्रिय", gu: "સક્રિય" },
  INACTIVE: { hi: "निष्क्रिय", gu: "નિષ્ક્રિય" },
  SCHEDULED: { hi: "निर्धारित", gu: "નિર્ધારિત" },
  CANCELLED: { hi: "रद्द", gu: "રદ" },
  CONFIRMED: { hi: "पुष्ट", gu: "પુષ્ટિ થયેલું" },
  COMPLETED: { hi: "पूरा हुआ", gu: "પૂર્ણ થયેલું" },
  Pending: { hi: "लंबित", gu: "બાકી" },
  PENDING: { hi: "लंबित", gu: "બાકી" },
  Settled: { hi: "निपटाया गया", gu: "ચૂકવાયેલું" },
  TRIAL: { hi: "परीक्षण अवधि", gu: "ટ્રાયલ અવધિ" },
  OPEN: { hi: "खुला", gu: "ખુલ્લું" },
  PAID: { hi: "भुगतान किया गया", gu: "ચૂકવાયેલું" },
  EXPIRED: { hi: "समाप्त", gu: "સમાપ્ત" },
  SENT: { hi: "भेजा गया", gu: "મોકલાયેલું" },
  FAILED: { hi: "विफल", gu: "નિષ્ફળ" },
  IN_APP: { hi: "ऐप में", gu: "ઍપમાં" },
  Read: { hi: "पढ़ा गया", gu: "વાંચેલું" },
  Unread: { hi: "अपठित", gu: "ન વાંચેલું" },
  "Privacy Policy": { hi: "गोपनीयता नीति", gu: "ગોપનીયતા નીતિ" },
  "Terms & Conditions": { hi: "नियम और शर्तें", gu: "નિયમો અને શરતો" },
  Terms: { hi: "शर्तें", gu: "શરતો" },
  "Contact us": { hi: "हमसे संपर्क करें", gu: "અમારો સંપર્ક કરો" },
  "Data request": { hi: "डेटा अनुरोध", gu: "ડેટા વિનંતી" },
  "Need help?": { hi: "मदद चाहिए?", gu: "મદદ જોઈએ છે?" },
  "Forgot password?": { hi: "पासवर्ड भूल गए?", gu: "પાસવર્ડ ભૂલી ગયા?" },
  "WELCOME BACK": { hi: "वापसी पर स्वागत है", gu: "પાછા આવવા બદલ સ્વાગત છે" },
  "Sign in to Traos by DigolTech": {
    hi: "Traos by DigolTech में साइन इन करें",
    gu: "Traos by DigolTechમાં સાઇન ઇન કરો",
  },
  "Pick up where your team left off.": {
    hi: "अपनी टीम का काम वहीं से आगे बढ़ाएँ।",
    gu: "તમારી ટીમે જ્યાંથી છોડ્યું હતું ત્યાંથી આગળ વધો.",
  },
  "New to Digol?": { hi: "Digol पर नए हैं?", gu: "Digol પર નવા છો?" },
  "Secure account access": {
    hi: "सुरक्षित खाता पहुँच",
    gu: "સુરક્ષિત ખાતા ઍક્સેસ",
  },
  "A smoother way to move": {
    hi: "यात्रा का एक आसान तरीका",
    gu: "મુસાફરીની વધુ સરળ રીત",
  },
  "Every journey starts with a better plan.": {
    hi: "हर यात्रा की शुरुआत बेहतर योजना से होती है।",
    gu: "દરેક સફર વધુ સારી યોજના સાથે શરૂ થાય છે.",
  },
  "Built for travel teams": {
    hi: "यात्रा टीमों के लिए बनाया गया",
    gu: "ટ્રાવેલ ટીમો માટે બનાવેલું",
  },
  "From the first booking to the final stop": {
    hi: "पहली बुकिंग से आखिरी स्टॉप तक",
    gu: "પહેલા બુકિંગથી અંતિમ સ્ટોપ સુધી",
  },
  "The road ahead, made simpler.": {
    hi: "आगे का सफ़र, अब आसान।",
    gu: "આગળનો રસ્તો, હવે સરળ.",
  },
  "Account access": { hi: "खाता पहुँच", gu: "ખાતા ઍક્સેસ" },
  "Legal and support": {
    hi: "कानूनी जानकारी और सहायता",
    gu: "કાનૂની માહિતી અને સહાય",
  },
  "Request failed": {
    hi: "अनुरोध पूरा नहीं हो सका।",
    gu: "વિનંતી પૂર્ણ થઈ શકી નથી.",
  },
  "Something went wrong. Please try again.": {
    hi: "कुछ गलत हुआ। कृपया फिर कोशिश करें।",
    gu: "કંઈક ખોટું થયું. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "A fresh confirmation link is on its way. Check your inbox and spam folder.":
    {
      hi: "नया पुष्टि लिंक भेजा जा रहा है। अपना इनबॉक्स और स्पैम फ़ोल्डर देखें।",
      gu: "નવી પુષ્ટિ લિંક મોકલાઈ રહી છે. તમારું ઇનબૉક્સ અને સ્પામ ફોલ્ડર તપાસો.",
    },
  "Please sign in and try again.": {
    hi: "कृपया साइन इन करके फिर कोशिश करें।",
    gu: "કૃપા કરીને સાઇન ઇન કરીને ફરી પ્રયાસ કરો.",
  },
  "If an account exists for this email, a reset code has been sent.": {
    hi: "यदि इस ईमेल का खाता है, तो रीसेट कोड भेज दिया गया है।",
    gu: "જો આ ઈમેઇલનું ખાતું હશે તો રીસેટ કોડ મોકલવામાં આવ્યો છે.",
  },
  "If an account exists for this email, a new reset code has been sent.": {
    hi: "यदि इस ईमेल का खाता है, तो नया रीसेट कोड भेज दिया गया है।",
    gu: "જો આ ઈમેઇલનું ખાતું હશે તો નવો રીસેટ કોડ મોકલવામાં આવ્યો છે.",
  },
  "Personal details saved.": {
    hi: "व्यक्तिगत जानकारी सहेजी गई।",
    gu: "વ્યક્તિગત માહિતી સાચવાઈ ગઈ.",
  },
  "Agency details saved.": {
    hi: "एजेंसी की जानकारी सहेजी गई।",
    gu: "એજન્સીની માહિતી સાચવાઈ ગઈ.",
  },
  "Check your new email for a confirmation link. Your current address stays active until you confirm.":
    {
      hi: "पुष्टि लिंक के लिए अपना नया ईमेल देखें। पुष्टि होने तक मौजूदा पता सक्रिय रहेगा।",
      gu: "પુષ્ટિ લિંક માટે તમારું નવું ઈમેઇલ તપાસો. પુષ્ટિ ન કરો ત્યાં સુધી હાલનું સરનામું સક્રિય રહેશે.",
    },
  "Your request has been received. Our team will verify your identity before releasing or changing any data.":
    {
      hi: "आपका अनुरोध मिल गया है। डेटा देने या बदलने से पहले हमारी टीम आपकी पहचान सत्यापित करेगी।",
      gu: "તમારી વિનંતી મળી ગઈ છે. ડેટા આપતા અથવા બદલતા પહેલાં અમારી ટીમ તમારી ઓળખ ચકાસશે.",
    },
  "Request submitted.": {
    hi: "अनुरोध जमा किया गया।",
    gu: "વિનંતી સબમિટ થઈ ગઈ.",
  },
  "Review saved.": { hi: "समीक्षा सहेजी गई।", gu: "સમીક્ષા સાચવાઈ ગઈ." },
  "Enter a review note of at least 10 characters.": {
    hi: "कम से कम 10 अक्षरों की समीक्षा टिप्पणी दर्ज करें।",
    gu: "ઓછામાં ઓછા 10 અક્ષરની સમીક્ષા નોંધ દાખલ કરો.",
  },
  "Role permissions updated. Assigned members now use these permissions.": {
    hi: "भूमिका अनुमतियाँ अपडेट की गईं। संबंधित सदस्य अब इन्हीं अनुमतियों का उपयोग करेंगे।",
    gu: "ભૂમિકાની પરવાનગીઓ અપડેટ થઈ. સંબંધિત સભ્યો હવે આ પરવાનગીઓ વાપરશે.",
  },
  "Custom role created. You can assign it to a team member below.": {
    hi: "कस्टम भूमिका बनाई गई। आप इसे नीचे किसी टीम सदस्य को दे सकते हैं।",
    gu: "કસ્ટમ ભૂમિકા બનાવાઈ. તમે નીચે ટીમના સભ્યને સોંપી શકો છો.",
  },
  "Role deleted.": { hi: "भूमिका हटा दी गई।", gu: "ભૂમિકા કાઢી નાખવામાં આવી." },
  "Delivery preferences saved.": {
    hi: "डिलीवरी की पसंद सहेजी गई।",
    gu: "ડિલિવરી પસંદગીઓ સાચવાઈ ગઈ.",
  },
  "Payment recorded successfully": {
    hi: "भुगतान दर्ज हो गया",
    gu: "ચુકવણી નોંધાઈ ગઈ",
  },
  "Booking cancelled and seats released": {
    hi: "बुकिंग रद्द हुई और सीटें खाली कर दी गईं",
    gu: "બુકિંગ રદ થયું અને બેઠકો ખાલી થઈ ગઈ",
  },
  "Refund recorded successfully": {
    hi: "रिफ़ंड दर्ज हो गया",
    gu: "રિફંડ નોંધાઈ ગયું",
  },
  "Settlement posted successfully": {
    hi: "निपटान दर्ज हो गया",
    gu: "સેટલમેન્ટ નોંધાઈ ગયું",
  },
  "Finance policy saved": {
    hi: "वित्त नीति सहेजी गई",
    gu: "નાણાં નીતિ સાચવાઈ ગઈ",
  },
  "trips created": { hi: "यात्राएँ बनाई गईं", gu: "મુસાફરીઓ બનાવાઈ" },
  skipped: { hi: "छोड़ी गईं", gu: "છોડી દેવાઈ" },
  "Cancellation request for": { hi: "रद्दीकरण अनुरोध", gu: "રદ કરવાની વિનંતી" },
  "sent for agency review.": {
    hi: "एजेंसी की समीक्षा के लिए भेजा गया।",
    gu: "એજન્સીની સમીક્ષા માટે મોકલાઈ.",
  },
  "Custom permissions saved for": {
    hi: "कस्टम अनुमतियाँ सहेजी गईं:",
    gu: "કસ્ટમ પરવાનગીઓ સાચવાઈ:",
  },
  "role was updated.": { hi: "भूमिका अपडेट की गई।", gu: "ભૂમિકા અપડેટ થઈ." },
  "You do not have permission to do this.": {
    hi: "आपको यह करने की अनुमति नहीं है।",
    gu: "તમને આ કરવાની પરવાનગી નથી.",
  },
  "The requested item could not be found.": {
    hi: "माँगी गई वस्तु नहीं मिली।",
    gu: "વિનંતી કરેલી વસ્તુ મળી નથી.",
  },
  "Please check the information and try again.": {
    hi: "जानकारी जाँचें और फिर कोशिश करें।",
    gu: "માહિતી તપાસો અને ફરી પ્રયાસ કરો.",
  },
  "This action conflicts with an existing record.": {
    hi: "यह कार्रवाई मौजूदा रिकॉर्ड से टकराती है।",
    gu: "આ ક્રિયા હાલના રેકોર્ડ સાથે વિરોધાભાસ ધરાવે છે.",
  },
  "Your session has expired. Please sign in again.": {
    hi: "आपका सत्र समाप्त हो गया है। कृपया फिर साइन इन करें।",
    gu: "તમારું સત્ર સમાપ્ત થયું છે. કૃપા કરીને ફરી સાઇન ઇન કરો.",
  },
  "Too many attempts. Please try again later.": {
    hi: "बहुत अधिक प्रयास हुए। कृपया बाद में फिर कोशिश करें।",
    gu: "ઘણા પ્રયત્નો થયા. કૃપા કરીને પછીથી ફરી પ્રયાસ કરો.",
  },
  "One clear platform for travel teams to manage routes, trips, bookings, payments, cancellations, and reports.":
    {
      hi: "यात्रा टीमों के लिए मार्ग, यात्राएँ, बुकिंग, भुगतान, रद्दीकरण और रिपोर्ट सँभालने का एक मंच।",
      gu: "ટ્રાવેલ ટીમો માટે રૂટ, મુસાફરી, બુકિંગ, ચુકવણી, રદબાતલ અને અહેવાલ સંચાલિત કરવાનું એક મંચ.",
    },
  "New ticket booking": { hi: "नई टिकट बुकिंग", gu: "નવી ટિકિટ બુકિંગ" },
  "BOOKING DESK": { hi: "बुकिंग डेस्क", gu: "બુકિંગ ડેસ્ક" },
  "Book a bus ticket": { hi: "बस टिकट बुक करें", gu: "બસ ટિકિટ બુક કરો" },
  "Choose your journey, reserve seats and issue a ticket.": {
    hi: "अपनी यात्रा चुनें, सीटें आरक्षित करें और टिकट जारी करें।",
    gu: "તમારી મુસાફરી પસંદ કરો, બેઠકો અનામત રાખો અને ટિકિટ આપો.",
  },
  "Booking steps": { hi: "बुकिंग के चरण", gu: "બુકિંગનાં પગલાં" },
  "Bus & timing": { hi: "बस और समय", gu: "બસ અને સમય" },
  Passengers: { hi: "यात्री", gu: "મુસાફરો" },
  Payment: { hi: "भुगतान", gu: "ચુકવણી" },
  "Change seats": { hi: "सीटें बदलें", gu: "બેઠકો બદલો" },
  "Enter valid required details for every passenger.": {
    hi: "हर यात्री की आवश्यक जानकारी सही भरें।",
    gu: "દરેક મુસાફરની જરૂરી વિગતો યોગ્ય રીતે ભરો.",
  },
  "Passenger details must match the selected seat eligibility.": {
    hi: "यात्री की जानकारी चयनित सीट की पात्रता से मेल खानी चाहिए।",
    gu: "મુસાફરની વિગતો પસંદ કરેલી બેઠકની પાત્રતા સાથે મેળ ખાતી હોવી જોઈએ.",
  },
  "Continue to payment": { hi: "भुगतान पर जाएँ", gu: "ચુકવણી માટે આગળ વધો" },
  "Review & payment": { hi: "समीक्षा और भुगतान", gu: "સમીક્ષા અને ચુકવણી" },
  "Payment entry": { hi: "भुगतान दर्ज करें", gu: "ચુકવણી નોંધો" },
  "Record money already received, or leave payment pending.": {
    hi: "प्राप्त राशि दर्ज करें या भुगतान लंबित रखें।",
    gu: "મળેલી રકમ નોંધો અથવા ચુકવણી બાકી રાખો.",
  },
  "Payment status": { hi: "भुगतान की स्थिति", gu: "ચુકવણીની સ્થિતિ" },
  "Payment pending": { hi: "भुगतान लंबित", gu: "ચુકવણી બાકી" },
  "Full payment received": {
    hi: "पूरा भुगतान प्राप्त",
    gu: "સંપૂર્ણ ચુકવણી મળી",
  },
  "Partial payment received": {
    hi: "आंशिक भुगतान प्राप्त",
    gu: "આંશિક ચુકવણી મળી",
  },
  "Amount received": { hi: "प्राप्त राशि", gu: "મળેલી રકમ" },
  "Full payment includes the final tax calculated by the agency. No online charge is made.":
    {
      hi: "पूरे भुगतान में एजेंसी द्वारा गणना किया गया कर शामिल है। कोई ऑनलाइन शुल्क नहीं लिया जाता।",
      gu: "સંપૂર્ણ ચુકવણીમાં એજન્સી દ્વારા ગણવામાં આવેલ કર સામેલ છે. ઑનલાઇન રકમ લેવામાં આવતી નથી.",
    },
  "No buses found. Try another journey or travel date.": {
    hi: "कोई बस नहीं मिली। दूसरी यात्रा या तारीख चुनें।",
    gu: "કોઈ બસ મળી નથી. બીજી મુસાફરી કે તારીખ પસંદ કરો.",
  },
  "Search with a PNR, passenger email or phone number.": {
    hi: "PNR, यात्री ईमेल या फोन नंबर से खोजें।",
    gu: "PNR, મુસાફરના ઇમેઇલ કે ફોન નંબરથી શોધો.",
  },
  "PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર",
  },
  "Enter PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर दर्ज करें",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર લખો",
  },
  "Enter any of these details to find matching passenger tickets.": {
    hi: "यात्री टिकट खोजने के लिए इनमें से कोई जानकारी दर्ज करें।",
    gu: "મુસાફરની ટિકિટ શોધવા આમાંથી કોઈ વિગત લખો.",
  },
  "matching tickets": { hi: "मिलते टिकट", gu: "મેળ ખાતી ટિકિટો" },
  "View all results": { hi: "सभी परिणाम देखें", gu: "બધા પરિણામો જુઓ" },
  "No tickets found for this search.": {
    hi: "इस खोज के लिए कोई टिकट नहीं मिला।",
    gu: "આ શોધ માટે કોઈ ટિકિટ મળી નથી.",
  },
  "Unable to find tickets": {
    hi: "टिकट नहीं खोज सके",
    gu: "ટિકિટ શોધી શકાઈ નથી",
  },
  "Search PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर खोजें",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર શોધો",
  },
  "Related buses": { hi: "संबंधित बसें", gu: "સંબંધિત બસો" },
  "Open a vehicle to review its details, facilities and journeys.": {
    hi: "वाहन की जानकारी, सुविधाएँ और यात्राएँ देखने के लिए खोलें।",
    gu: "વાહનની વિગતો, સુવિધાઓ અને મુસાફરી જોવા તેને ખોલો.",
  },
  "Bus profile": { hi: "बस प्रोफ़ाइल", gu: "બસ પ્રોફાઇલ" },
  "Bus details": { hi: "बस की जानकारी", gu: "બસની વિગતો" },
  "Vehicle information, facilities and related journeys.": {
    hi: "वाहन की जानकारी, सुविधाएँ और संबंधित यात्राएँ।",
    gu: "વાહનની વિગતો, સુવિધાઓ અને સંબંધિત મુસાફરી.",
  },
  "Vehicle details": { hi: "वाहन की जानकारी", gu: "વાહનની વિગતો" },
  "Facilities & photos": { hi: "सुविधाएँ और फोटो", gu: "સુવિધાઓ અને ફોટા" },
  "No facilities added.": {
    hi: "कोई सुविधा नहीं जोड़ी गई।",
    gu: "કોઈ સુવિધાઓ ઉમેરેલી નથી.",
  },
  "Related journeys": { hi: "संबंधित यात्राएँ", gu: "સંબંધિત મુસાફરી" },
  "Recent journeys assigned to this vehicle.": {
    hi: "इस वाहन को सौंपी गई हाल की यात्राएँ।",
    gu: "આ વાહનને સોંપાયેલી તાજેતરની મુસાફરી.",
  },
  "Deactivate bus?": { hi: "बस निष्क्रिय करें?", gu: "બસ નિષ્ક્રિય કરવી?" },
  "Add custom role": { hi: "कस्टम भूमिका जोड़ें", gu: "કસ્ટમ ભૂમિકા ઉમેરો" },
  "Start from an existing role": {
    hi: "मौजूदा भूमिका से शुरू करें",
    gu: "હાલની ભૂમિકાથી શરૂ કરો",
  },
  "Build from scratch": { hi: "नई भूमिका बनाएँ", gu: "નવી ભૂમિકા બનાવો" },
  "Search permissions": { hi: "अनुमतियाँ खोजें", gu: "પરવાનગીઓ શોધો" },
  "Search by action or feature": {
    hi: "कार्य या सुविधा से खोजें",
    gu: "ક્રિયા કે સુવિધાથી શોધો",
  },
  "permissions selected": { hi: "अनुमतियाँ चयनित", gu: "પરવાનગીઓ પસંદ કરેલી" },
  "No permissions match your search.": {
    hi: "इस खोज से कोई अनुमति नहीं मिली।",
    gu: "આ શોધ સાથે કોઈ પરવાનગી મળતી નથી.",
  },
  selected: { hi: "चयनित", gu: "પસંદ કરેલી" },
  "Select group": { hi: "समूह चुनें", gu: "જૂથ પસંદ કરો" },
  "Clear group": { hi: "समूह हटाएँ", gu: "જૂથની પસંદગી દૂર કરો" },
  "User profile": { hi: "उपयोगकर्ता प्रोफ़ाइल", gu: "વપરાશકર્તા પ્રોફાઇલ" },
  "User profile sections": { hi: "प्रोफ़ाइल अनुभाग", gu: "પ્રોફાઇલ વિભાગો" },
  "Personal information, organization details, access and documents.": {
    hi: "व्यक्तिगत जानकारी, संस्था का विवरण, पहुँच और दस्तावेज़।",
    gu: "વ્યક્તિગત માહિતી, સંસ્થાની વિગતો, ઍક્સેસ અને દસ્તાવેજો.",
  },
  "Edit personal information": {
    hi: "व्यक्तिगत जानकारी संपादित करें",
    gu: "વ્યક્તિગત માહિતી સંપાદિત કરો",
  },
  "Keep contact, address and emergency details up to date.": {
    hi: "संपर्क, पता और आपातकालीन विवरण अद्यतित रखें।",
    gu: "સંપર્ક, સરનામું અને કટોકટીની વિગતો અપડેટ રાખો.",
  },
  "Personal information saved.": {
    hi: "व्यक्तिगत जानकारी सहेजी गई।",
    gu: "વ્યક્તિગત માહિતી સાચવવામાં આવી.",
  },
  "Date of birth": { hi: "जन्म तिथि", gu: "જન્મ તારીખ" },
  "Job title": { hi: "पद", gu: "પદ" },
  "Emergency contact name": {
    hi: "आपातकालीन संपर्क का नाम",
    gu: "કટોકટીના સંપર્કનું નામ",
  },
  "Emergency contact phone": {
    hi: "आपातकालीन संपर्क फोन",
    gu: "કટોકટીના સંપર્કનો ફોન",
  },
  "Prefer not to say": { hi: "बताना नहीं चाहते", gu: "જણાવવા માંગતા નથી" },
  "Role & permissions": {
    hi: "भूमिका और अनुमतियाँ",
    gu: "ભૂમિકા અને પરવાનગીઓ",
  },
  "Contact and identity details for this team member.": {
    hi: "इस टीम सदस्य के संपर्क और पहचान का विवरण।",
    gu: "આ ટીમ સભ્યની સંપર્ક અને ઓળખની વિગતો.",
  },
  "Agency information": { hi: "एजेंसी की जानकारी", gu: "એજન્સીની માહિતી" },
  "Branch information": { hi: "शाखा की जानकारी", gu: "શાખાની માહિતી" },
  "Account information": { hi: "खाते की जानकारी", gu: "ખાતાની માહિતી" },
  "Email verified": { hi: "ईमेल सत्यापित", gu: "ઇમેઇલ ચકાસેલું" },
  "Onboarding completed": {
    hi: "शुरुआती सेटअप पूरा",
    gu: "પ્રારંભિક સેટઅપ પૂર્ણ",
  },
  "Role type": { hi: "भूमिका का प्रकार", gu: "ભૂમિકાનો પ્રકાર" },
  "Standard role": { hi: "मानक भूमिका", gu: "પ્રમાણભૂત ભૂમિકા" },
  "Custom role": { hi: "कस्टम भूमिका", gu: "કસ્ટમ ભૂમિકા" },
  "View role": { hi: "भूमिका देखें", gu: "ભૂમિકા જુઓ" },
  "Change role & permissions": {
    hi: "भूमिका और अनुमतियाँ बदलें",
    gu: "ભૂમિકા અને પરવાનગીઓ બદલો",
  },
  Documents: { hi: "दस्तावेज़", gu: "દસ્તાવેજો" },
  "Document images are visible only to authorized team managers.": {
    hi: "दस्तावेज़ की छवियाँ केवल अधिकृत टीम प्रबंधकों को दिखाई देती हैं।",
    gu: "દસ્તાવેજોની છબીઓ માત્ર અધિકૃત ટીમ સંચાલકો જોઈ શકે છે.",
  },
  "No documents uploaded": {
    hi: "कोई दस्तावेज़ अपलोड नहीं हुआ",
    gu: "કોઈ દસ્તાવેજ અપલોડ થયો નથી",
  },
  "Add identity, address or employment document images.": {
    hi: "पहचान, पते या रोजगार के दस्तावेज़ की छवियाँ जोड़ें।",
    gu: "ઓળખ, સરનામું અથવા રોજગારના દસ્તાવેજોની છબીઓ ઉમેરો.",
  },
  "Add document image": {
    hi: "दस्तावेज़ की छवि जोड़ें",
    gu: "દસ્તાવેજની છબી ઉમેરો",
  },
  "PNG, JPEG or WebP · Up to 1 MB per image · Maximum 10 documents.": {
    hi: "PNG, JPEG या WebP · हर छवि अधिकतम 1 MB · अधिकतम 10 दस्तावेज़।",
    gu: "PNG, JPEG અથવા WebP · દરેક છબી વધુમાં વધુ 1 MB · વધુમાં વધુ 10 દસ્તાવેજો.",
  },
  "Document title": { hi: "दस्तावेज़ का शीर्षक", gu: "દસ્તાવેજનું શીર્ષક" },
  "Choose document image": {
    hi: "दस्तावेज़ की छवि चुनें",
    gu: "દસ્તાવેજની છબી પસંદ કરો",
  },
  "Upload document": { hi: "दस्तावेज़ अपलोड करें", gu: "દસ્તાવેજ અપલોડ કરો" },
  "Choose a PNG, JPEG or WebP image up to 1 MB.": {
    hi: "अधिकतम 1 MB की PNG, JPEG या WebP छवि चुनें।",
    gu: "વધુમાં વધુ 1 MB ની PNG, JPEG કે WebP છબી પસંદ કરો.",
  },
  "Preview image": { hi: "छवि देखें", gu: "છબી જુઓ" },
  "Document preview": {
    hi: "दस्तावेज़ का पूर्वावलोकन",
    gu: "દસ્તાવેજનું પૂર્વદર્શન",
  },
  "Close preview": { hi: "पूर्वावलोकन बंद करें", gu: "પૂર્વદર્શન બંધ કરો" },
  "Download image": { hi: "छवि डाउनलोड करें", gu: "છબી ડાઉનલોડ કરો" },
  "Delete document": { hi: "दस्तावेज़ हटाएँ", gu: "દસ્તાવેજ દૂર કરો" },
  "Delete document?": { hi: "दस्तावेज़ हटाएँ?", gu: "દસ્તાવેજ દૂર કરવો?" },
  "This removes the uploaded image from this user profile.": {
    hi: "यह इस प्रोफ़ाइल से अपलोड की गई छवि हटा देगा।",
    gu: "આ પ્રોફાઇલમાંથી અપલોડ કરેલી છબી દૂર થશે.",
  },
  "Document uploaded.": {
    hi: "दस्तावेज़ अपलोड हुआ।",
    gu: "દસ્તાવેજ અપલોડ થયો.",
  },
  "Document deleted.": {
    hi: "दस्तावेज़ हटाया गया।",
    gu: "દસ્તાવેજ દૂર કર્યો.",
  },
  IDENTITY: { hi: "पहचान", gu: "ઓળખ" },
  EMPLOYMENT: { hi: "रोजगार", gu: "રોજગાર" },
  "Identity document": { hi: "पहचान दस्तावेज़", gu: "ઓળખ દસ્તાવેજ" },
  "Address proof": { hi: "पते का प्रमाण", gu: "સરનામાનો પુરાવો" },
  "Employment document": { hi: "रोजगार दस्तावेज़", gu: "રોજગાર દસ્તાવેજ" },
  "Other document": { hi: "अन्य दस्तावेज़", gu: "અન્ય દસ્તાવેજ" },
  "Branch activity": { hi: "शाखा की गतिविधि", gu: "શાખાની પ્રવૃત્તિ" },
  "Review changes made in your assigned branch.": {
    hi: "अपनी निर्धारित शाखा में हुए बदलाव देखें।",
    gu: "તમારી સોંપાયેલ શાખામાં થયેલા ફેરફારો જુઓ.",
  },
  "Review agency activity and filter changes by branch.": {
    hi: "एजेंसी की गतिविधि देखें और शाखा के अनुसार बदलाव फ़िल्टर करें।",
    gu: "એજન્સીની પ્રવૃત્તિ જુઓ અને શાખા અનુસાર ફેરફારો ફિલ્ટર કરો.",
  },
  "Agency and all branches": {
    hi: "एजेंसी और सभी शाखाएँ",
    gu: "એજન્સી અને બધી શાખાઓ",
  },
  "Reports & bookings": { hi: "रिपोर्ट और बुकिंग", gu: "અહેવાલો અને બુકિંગ" },
  "Payments & settlements": { hi: "भुगतान और निपटान", gu: "ચુકવણી અને પતાવટ" },
  "Agency policy": { hi: "एजेंसी की नीति", gu: "એજન્સીની નીતિ" },
  "Branch performance": { hi: "शाखा का प्रदर्शन", gu: "શાખાનું પ્રદર્શન" },
  "Booking value and refunds for the selected period.": {
    hi: "चयनित अवधि में बुकिंग का मूल्य और रिफंड।",
    gu: "પસંદ કરેલા સમયગાળામાં બુકિંગનું મૂલ્ય અને રિફંડ.",
  },
  "All team members": { hi: "टीम के सभी सदस्य", gu: "ટીમના બધા સભ્યો" },
  "Monitor collections, bookings and finance within your assigned branch.": {
    hi: "अपनी निर्धारित शाखा के संग्रह, बुकिंग और वित्त की निगरानी करें।",
    gu: "તમારી સોંપાયેલ શાખાની વસૂલાત, બુકિંગ અને નાણાં જુઓ.",
  },
  "Monitor agency finances and compare performance across branches.": {
    hi: "एजेंसी के वित्त की निगरानी करें और शाखाओं के प्रदर्शन की तुलना करें।",
    gu: "એજન્સીના નાણાં જુઓ અને શાખાઓના પ્રદર્શનની સરખામણી કરો.",
  },
  Features: { hi: "सुविधाएँ", gu: "સુવિધાઓ" },
  Guides: { hi: "मार्गदर्शिकाएँ", gu: "માર્ગદર્શિકાઓ" },
  "Bus booking": { hi: "बस बुकिंग", gu: "બસ બુકિંગ" },
  "software.": { hi: "सॉफ़्टवेयर।", gu: "સોફ્ટવેર." },
  "Traos by DigolTech is bus booking and travel agency management software for trip schedules, seat reservations, fleet, branch teams and financial records.":
    {
      hi: "Traos by DigolTech बस बुकिंग और यात्रा एजेंसी प्रबंधन का सॉफ़्टवेयर है, जिसमें यात्रा समय-सारणी, सीट आरक्षण, वाहन, शाखा की टीम और वित्तीय रिकॉर्ड शामिल हैं।",
      gu: "Traos by DigolTech બસ બુકિંગ અને ટ્રાવેલ એજન્સી સંચાલનનું સોફ્ટવેર છે, જેમાં ટ્રિપ સમયપત્રક, સીટ આરક્ષણ, વાહનો, શાખાની ટીમ અને નાણાકીય રેકોર્ડ સામેલ છે.",
    },
  "Give agency owners, branch admins and employees their own operational view, with data scoped to their work.":
    {
      hi: "एजेंसी मालिकों, शाखा एडमिन और कर्मचारियों को उनके काम के अनुसार डेटा और संचालन का दृश्य दें।",
      gu: "એજન્સી માલિકો, શાખા એડમિન અને કર્મચારીઓને તેમના કામ અનુસાર ડેટા અને કામગીરીનું દૃશ્ય આપો.",
    },
  "Payments, refunds and commission from one place": {
    hi: "एक जगह से पेमेंट, रिफ़ंड और कमीशन",
    gu: "એક જગ્યાએથી પેમેન્ટ, રિફંડ અને કમિશન",
  },
  "Today's payments": { hi: "आज के पेमेंट", gu: "આજના પેમેન્ટ" },
  "Pending collections": { hi: "बाकी वसूली", gu: "બાકી વસૂલાત" },
  "Pending refunds": { hi: "रिफ़ंड बाकी", gu: "રિફંડ બાકી" },
  Payments: { hi: "पेमेंट", gu: "પેમેન્ટ" },
  "Record booking payments and view dues": {
    hi: "बुकिंग का पेमेंट दर्ज करें और बाकी देखें",
    gu: "બુકિંગનું પેમેન્ટ નોંધો અને બાકી જુઓ",
  },
  "Cancellations / Refunds": { hi: "कैंसिल / रिफ़ंड", gu: "કેન્સલ / રિફંડ" },
  "View cancellation requests, approve or reject": {
    hi: "कैंसिल की माँग देखें, मंज़ूर या नामंज़ूर करें",
    gu: "કેન્સલ વિનંતી જુઓ, મંજૂર કે નામંજૂર કરો",
  },
  Commission: { hi: "कमीशन", gu: "કમિશન" },
  "View commission and settle payouts": {
    hi: "कमीशन देखें और सेटलमेंट करें",
    gu: "કમિશન જુઓ અને સેટલમેન્ટ કરો",
  },
  "Ledger & reports": { hi: "खाता-बही और रिपोर्ट", gu: "ખાતાવહી અને રિપોર્ટ" },
  "Filter by date and download reports": {
    hi: "तारीख और फ़िल्टर लगाकर देखें, डाउनलोड करें",
    gu: "તારીખ અને ફિલ્ટર લગાવીને જુઓ, ડાઉનલોડ કરો",
  },
  "Apply dates and filters": {
    hi: "तारीख और फ़िल्टर लगाइए",
    gu: "તારીખ અને ફિલ્ટર લગાવો",
  },
  "Export (Excel/PDF)": {
    hi: "एक्सपोर्ट (Excel/PDF)",
    gu: "એક્સપોર્ટ (Excel/PDF)",
  },
  "Search PNR, name or phone": {
    hi: "PNR, नाम या फोन खोजें",
    gu: "PNR, નામ અથવા ફોન શોધો",
  },
  "Search PNR or name": { hi: "PNR या नाम खोजें", gu: "PNR અથવા નામ શોધો" },
  "Search operator or employee": {
    hi: "ऑपरेटर या कर्मचारी खोजें",
    gu: "ઓપરેટર અથવા કર્મચારી શોધો",
  },
  "Take payment": { hi: "पेमेंट लें", gu: "પેમેન્ટ લો" },
  Voucher: { hi: "वाउचर", gu: "વાઉચર" },
  "Read-only preview": { hi: "सिर्फ़ देखने के लिए", gu: "માત્ર જોવા માટે" },
  "Computer generated voucher. Signature not required.": {
    hi: "कंप्यूटर से बना वाउचर। दस्तखत की ज़रूरत नहीं।",
    gu: "કમ્પ્યુટર દ્વારા બનાવેલ વાઉચર. સહીની જરૂર નથી.",
  },
  "Send on WhatsApp": { hi: "WhatsApp पर भेजें", gu: "WhatsApp પર મોકલો" },
  "Open booking": { hi: "बुकिंग खोलें", gu: "બુકિંગ ખોલો" },
  "Settlement recorded": {
    hi: "सेटलमेंट दर्ज हो गया",
    gu: "સેટલમેન્ટ નોંધાઈ ગયું",
  },
  "Ledger entry created": {
    hi: "खाता-बही में एंट्री बन गई",
    gu: "ખાતાવહીમાં એન્ટ્રી બની ગઈ",
  },
  "View in ledger": { hi: "खाता-बही में देखें", gu: "ખાતાવહીમાં જુઓ" },
  "Commission list": { hi: "कमीशन सूची", gu: "કમિશન યાદી" },
  Credits: { hi: "जमा", gu: "જમા" },
  Refunds: { hi: "रिफ़ंड", gu: "રિફંડ" },
  Settlements: { hi: "सेटलमेंट", gu: "સેટલમેન્ટ" },
  Debit: { hi: "नाम (खर्च)", gu: "ઉધાર (ખર્ચ)" },
  Credit: { hi: "जमा", gu: "જમા" },
  "Fully paid": { hi: "पूरा मिला", gu: "પૂરું મળ્યું" },
  "Method: All": { hi: "तरीका: सब", gu: "રીત: બધા" },
  Cash: { hi: "नकद", gu: "રોકડ" },
  Card: { hi: "कार्ड", gu: "કાર્ડ" },
  "Custom date": { hi: "अपनी तारीख", gu: "કસ્ટમ તારીખ" },
  "Date: This month": { hi: "तारीख: इस महीने", gu: "તારીખ: આ મહિને" },
  "Status: All": { hi: "स्टेटस: सब", gu: "સ્થિતિ: બધા" },
  "Policy & tax": { hi: "नियम और टैक्स", gu: "નિયમો અને ટેક્સ" },
  /* Customers Hub */
  Customers: { hi: "ग्राहक", gu: "ગ્રાહકો" },
  customers: { hi: "ग्राहक", gu: "ગ્રાહકો" },
  customer: { hi: "ग्राहक", gu: "ગ્રાહક" },
  "New customer": { hi: "नया ग्राहक", gu: "નવો ગ્રાહક" },
  "Edit customer": { hi: "ग्राहक बदलें", gu: "ગ્રાહક બદલો" },
  "Search name or phone": {
    hi: "नाम या फोन खोजें",
    gu: "નામ કે ફોન શોધો",
  },
  "All types": { hi: "सब", gu: "બધા" },
  Type: { hi: "किस्म", gu: "પ્રકાર" },
  Individual: { hi: "व्यक्ति", gu: "વ્યક્તિ" },
  "Company / Group": { hi: "कंपनी / ग्रुप", gu: "કંપની / ગ્રુપ" },
  Company: { hi: "कंपनी", gu: "કંપની" },
  "All cities": { hi: "सब शहर", gu: "બધા શહેર" },
  "Lead: All": { hi: "लीड: सब", gu: "લીડ: બધા" },
  New: { hi: "नया", gu: "નવું" },
  Booked: { hi: "बुकिंग वाला", gu: "બુકિંગ થયેલ" },
  City: { hi: "शहर", gu: "શહેર" },
  "Total amount": { hi: "कुल रकम", gu: "કુલ રકમ" },
  /* Shared & Team + Roles Hub */
  Roles: { hi: "रोल", gu: "રોલ" },
  Role: { hi: "रोल", gu: "રોલ" },
  members: { hi: "सदस्य", gu: "સભ્યો" },
  member: { hi: "सदस्य", gu: "સભ્ય" },
  Member: { hi: "सदस्य", gu: "સભ્ય" },
  "Add member": { hi: "सदस्य जोड़ें", gu: "સભ્ય ઉમેરો" },
  "New member": { hi: "नया सदस्य", gu: "નવો સભ્ય" },
  "Search name or email": {
    hi: "नाम या ईमेल खोजें",
    gu: "નામ કે ઈમેઇલ શોધો",
  },
  Download: { hi: "डाउनलोड", gu: "ડાઉનલોડ" },
  "Download selected": {
    hi: "चुना हुआ डाउनलोड",
    gu: "પસંદ કરેલ ડાઉનલોડ",
  },
  "Clear selection": { hi: "चयन हटाएं", gu: "પસંદગી રદ કરો" },
  "Clear filters": { hi: "फ़िल्टर साफ़ करें", gu: "ફિલ્ટર સાફ કરો" },
  "All staff": { hi: "सभी स्टाफ", gu: "બધો સ્ટાફ" },
  Staff: { hi: "स्टाफ", gu: "સ્ટાફ" },
  "Only name and phone required": {
    hi: "सिर्फ़ नाम और फोन ज़रूरी",
    gu: "ફક્ત નામ અને ફોન જરૂરી છે",
  },
  "Email (optional)": { hi: "ईमेल (ज़रूरी नहीं)", gu: "ઇમેઇલ (વૈકલ્પિક)" },
  "GST (if company)": { hi: "GST (कंपनी हो तो)", gu: "GST (કંપની હોય તો)" },
  optional: { hi: "ज़रूरी नहीं", gu: "વૈકલ્પિક" },
  "How did they find us?": { hi: "कहाँ से पता चला", gu: "ક્યાંથી ખબર પડી?" },
  "Select a source": { hi: "माध्यम चुनें", gu: "માધ્યમ પસંદ કરો" },
  Website: { hi: "वेबसाइट", gu: "વેબસાઇટ" },
  Referral: { hi: "रिश्तेदार", gu: "રેફરલ / ઓળખીતા" },
  "Walk-in": { hi: "सीधे ऑफिस आए", gu: "ઓફિસ મુલાકાત" },
  "Phone enquiry": { hi: "फ़ोन पूछताछ", gu: "ફોન પૂછપરછ" },
  "Social media": { hi: "सोशल मीडिया", gu: "સોશિયલ મીડિયા" },
  Other: { hi: "अन्य", gu: "અન્ય" },
  "Interested tour package (optional)": {
    hi: "दिलचस्पी वाला टूर पैकेज (ज़रूरी नहीं)",
    gu: "રસ ધરાવતું ટૂર પેકેજ (વૈકલ્પિક)",
  },
  "None selected": { hi: "कोई नहीं चुना", gu: "કોઈ પસંદ નથી" },
  "Same phone number already exists? Existing customer will open": {
    hi: "यही फोन नंबर पहले से है? तो पुराना ग्राहक खुल जाएगा",
    gu: "આ ફોન નંબર પહેલેથી છે? તો જૂનો ગ્રાહક ખુલી જશે",
  },
  "Open existing": { hi: "पुराना खोलें", gu: "જૂનું ખોલો" },
  "Customer since": { hi: "ग्राहक", gu: "ગ્રાહક" },
  since: { hi: "से", gu: "થી" },
  "Repeat customer": { hi: "पुराना ग्राहक", gu: "જૂનો ગ્રાહક" },
  "Active customer": { hi: "सक्रिय ग्राहक", gu: "સક્રિય ગ્રાહક" },
  "New enquiry": { hi: "नया ग्राहक", gu: "નવો ગ્રાહક" },
  Address: { hi: "पता", gu: "સરનામું" },
  "Total bookings": { hi: "कुल बुकिंग", gu: "કુલ બુકિંગ" },
  Due: { hi: "बाकी", gu: "બાકી" },
  "Past bookings": { hi: "पिछली बुकिंग", gu: "પાછલી બુકિંગ" },
  PNR: { hi: "PNR", gu: "PNR" },
  "What's next?": { hi: "आगे क्या करें?", gu: "હવે શું કરવું?" },
  "New booking": { hi: "नई बुकिंग", gu: "નવી બુકિંગ" },
  "Send WhatsApp": { hi: "WhatsApp भेजें", gu: "WhatsApp મોકલો" },
  "Edit details": { hi: "जानकारी बदलें", gu: "માહિતી બદલો" },
  "Remove customer": { hi: "ग्राहक हटाएं", gu: "ગ્રાહક દૂર કરો" },
  "Remove this customer?": {
    hi: "यह ग्राहक हटाएं?",
    gu: "આ ગ્રાહક દૂર કરવો છે?",
  },
  "Booking records will stay intact. Only removed from customer list.": {
    hi: "बुकिंग का रिकॉर्ड बना रहेगा। सिर्फ़ ग्राहक सूची से हटेगा।",
    gu: "બુકિંગનો રેકોર્ડ રહેશે. ફક્ત ગ્રાહક યાદીમાંથી દૂર થશે.",
  },
  "Yes, remove": { hi: "हाँ, हटाएं", gu: "હા, દૂર કરો" },
  Keep: { hi: "रहने दें", gu: "રહેવા દો" },
  "No customers found": {
    hi: "कोई ग्राहक नहीं मिला",
    gu: "કોઈ ગ્રાહક મળ્યો નથી",
  },
  "No past bookings yet": {
    hi: "अभी कोई पिछली बुकिंग नहीं",
    gu: "હજી સુધી કોઈ બુકિંગ નથી",
  },
  "Search PNR or package": {
    hi: "PNR या पैकेज खोजें",
    gu: "PNR કે પેકેજ શોધો",
  },
  /* Shared & Fleet Hub (Buses & Drivers) */
  "Buses & Drivers": { hi: "बस और ड्राइवर", gu: "બસ અને ડ્રાઇવર" },
  buses: { hi: "बस", gu: "બસ" },
  bus: { hi: "बस", gu: "બસ" },
  drivers: { hi: "ड्राइवर", gu: "ડ્રાઇવર" },
  driver: { hi: "ड्राइवर", gu: "ડ્રાઇવર" },
  "New bus": { hi: "नई बस", gu: "નવી બસ" },
  "Edit bus": { hi: "बस बदलें", gu: "બસ બદલો" },
  "New driver": { hi: "नया ड्राइवर", gu: "નવો ડ્રાઇવર" },
  "Edit driver": { hi: "ड्राइवर बदलें", gu: "ડ્રાઇવર બદલો" },
  "Fill in details": { hi: "जानकारी भरें", gu: "માહિતી ભરો" },
  "Search bus number": { hi: "बस नंबर खोजें", gu: "બસ નંબર શોધો" },
  Active: { hi: "चालू", gu: "ચાલુ" },
  "In maintenance": { hi: "सर्विस में", gu: "સર્વિસમાં" },
  "On leave": { hi: "छुट्टी पर", gu: "રજા પર" },
  "Expiring soon": { hi: "जल्दी खत्म", gu: "જલ્દી પૂરું થશે" },
  Valid: { hi: "ठीक", gu: "બરાબર" },
  "Type: All": { hi: "किस्म: सब", gu: "પ્રકાર: બધા" },
  "License: All": { hi: "लाइसेंस: सब", gu: "લાઇસન્સ: બધા" },
  "Bus number": { hi: "बस नंबर", gu: "બસ નંબર" },
  License: { hi: "लाइसेंस", gu: "લાઇસન્સ" },
  seats: { hi: "सीट", gu: "સીટ" },
  seat: { hi: "सीट", gu: "સીટ" },
  "Total seats": { hi: "कुल सीट", gu: "કુલ સીટ" },
  AC: { hi: "AC", gu: "AC" },
  Yes: { hi: "हाँ", gu: "હા" },
  No: { hi: "नहीं", gu: "ના" },
  "Insurance expiry": { hi: "बीमा खत्म", gu: "વીમો પૂરો" },
  "Permit expiry": { hi: "परमिट खत्म", gu: "પરમિટ પૂરી" },
  Operator: { hi: "ऑपरेटर", gu: "ઓપરેટર" },
  "All operators": { hi: "सभी ऑपरेटर", gu: "બધા ઓપરેટર" },
  "Self (Agency owned)": { hi: "खुद की बस (एजेंसी)", gu: "પોતાની બસ (એજન્સી)" },
  "Save bus": { hi: "बस सेव करें", gu: "બસ સાચવો" },
  "License number": { hi: "लाइसेंस नंबर", gu: "લાઇસન્સ નંબર" },
  "License expiry": { hi: "लाइसेंस खत्म", gu: "લાઇસન્સ પૂરું" },
  "Upload license photo": {
    hi: "लाइसेंस की फोटो अपलोड करें",
    gu: "લાઇસન્સનો ફોટો અપલોડ કરો",
  },
  "No buses found": { hi: "कोई बस नहीं मिली", gu: "કોઈ બસ મળી નથી" },
  "No drivers found": {
    hi: "कोई ड्राइवर नहीं मिला",
    gu: "કોઈ ડ્રાઇવર મળ્યો નથી",
  },
  "Remove selected?": {
    hi: "चुना हुआ रिकॉर्ड हटाएं?",
    gu: "પસંદ કરેલ રેકોર્ડ દૂર કરવો છે?",
  },
  "Trips and bookings stay intact. Unused records are removed or archived safely.":
    {
      hi: "बुकिंग और ट्रिप रिकॉर्ड बने रहेंगे।",
      gu: "બુકિંગ અને ટ્રીપ રેકોર્ડ સલામત રહેશે.",
    },
  /* Shared & Routes Hub */
  routes: { hi: "रूट", gu: "રૂટ" },
  route: { hi: "रूट", gu: "રૂટ" },
  "New route": { hi: "नया रूट", gu: "નવો રૂટ" },
  "Edit route": { hi: "रूट बदलें", gu: "રૂટ બદલો" },
  "Search route": { hi: "रूट खोजें", gu: "રૂટ શોધો" },
  Inactive: { hi: "बंद", gu: "બંધ" },
  "Branch: All": { hi: "ब्रांच: सब", gu: "શાખા: બધા" },
  Distance: { hi: "दूरी", gu: "અંતર" },
  Duration: { hi: "समय", gu: "સમય" },
  hours: { hi: "घंटे", gu: "કલાક" },
  stops: { hi: "स्टॉप", gu: "સ્ટોપ" },
  stop: { hi: "स्टॉप", gu: "સ્ટોપ" },
  "From where to where": { hi: "कहाँ से कहाँ", gu: "ક્યાંથી ક્યાં" },
  From: { hi: "कहाँ से", gu: "ક્યાંથી" },
  To: { hi: "कहाँ तक", gu: "ક્યાં સુધી" },
  "Distance (km)": { hi: "दूरी (km)", gu: "અંતર (km)" },
  "Duration (hours)": { hi: "समय (घंटे)", gu: "સમય (કલાક)" },
  "Stops in between": { hi: "बीच के स्टॉप", gu: "વચ્ચેના સ્ટોપ" },
  "Boarding point": { hi: "बोर्डिंग पॉइंट", gu: "બોર્ડિંગ પોઇન્ટ" },
  "Save route": { hi: "रूट सेव करें", gu: "રૂટ સાચવો" },
  "No routes found": { hi: "कोई रूट नहीं मिला", gu: "કોઈ રૂટ મળ્યો નથી" },
  /* Shared & Operators Hub */
  operator: { hi: "ऑपरेटर", gu: "ઓપરેટર" },
  operators: { hi: "ऑपरेटर", gu: "ઓપરેટરો" },
  "New operator": { hi: "नया ऑपरेटर", gu: "નવો ઓપરેટર" },
  "Edit operator": { hi: "ऑपरेटर बदलें", gu: "ઓપરેટર બદલો" },
  "Search name": { hi: "नाम खोजें", gu: "નામ શોધો" },
  Paused: { hi: "रुका", gu: "બંધ" },
  "City: All": { hi: "शहर: सब", gu: "શહેર: બધા" },
  "Commission (%)": { hi: "कमीशन (%)", gu: "કમિશન (%)" },
  "GST (optional)": { hi: "GST (ज़रूरी नहीं)", gu: "GST (વૈકલ્પિક)" },
  "No operators found": {
    hi: "कोई ऑपरेटर नहीं मिला",
    gu: "કોઈ ઓપરેટર મળ્યો નથી",
  },
  /* Shared & Branches Hub */
  branches: { hi: "ब्रांच", gu: "શાખાઓ" },
  branch: { hi: "ब्रांच", gu: "શાખા" },
  "New branch": { hi: "नई ब्रांच", gu: "નવી શાખા" },
  "Edit branch": { hi: "ब्रांच बदलें", gu: "શાખા બદલો" },
  "Search branch": { hi: "ब्रांच खोजें", gu: "શાખા શોધો" },
  Closed: { hi: "बंद", gu: "બંધ" },
  Code: { hi: "कोड", gu: "કોડ" },
  "Branch name": { hi: "ब्रांच का नाम", gu: "શાખાનું નામ" },
  "Save branch": { hi: "ब्रांच सेव करें", gu: "શાખા સાચવો" },
  "No branches found": { hi: "कोई ब्रांच नहीं मिली", gu: "કોઈ શાખા મળી નથી" },
  "Bookings and team records stay intact. Unused branches are removed safely.":
    {
      hi: "बुकिंग और टीम रिकॉर्ड सुरक्षित रहेंगे।",
      gu: "બુકિંગ અને ટીમ રેકોર્ડ સલામત રહેશે.",
    },
  "Role: All": { hi: "रोल: सब", gu: "રોલ: બધા" },
  Invited: { hi: "न्योता भेजा", gu: "આમંત્રણ મોકલ્યું" },
  Open: { hi: "खोलें", gu: "ખોલો" },
  "Who can do what": {
    hi: "किसे क्या करने की इजाज़त",
    gu: "કોને શું કરવાની પરવાનગી છે",
  },
  "New role": { hi: "नया रोल", gu: "નવો રોલ" },
  "Edit role": { hi: "रोल बदलें", gu: "રોલ બદલો" },
  "Search role": { hi: "रोल खोजें", gu: "રોલ શોધો" },
  Scope: { hi: "दायरा", gu: "વ્યાપ" },
  "Whole agency": { hi: "पूरी एजेंसी", gu: "સંપૂર્ણ એજન્સી" },
  "What they can do": { hi: "क्या कर सकते हैं", gu: "શું કરી શકે છે" },
  Everything: { hi: "सब कुछ", gu: "બધું જ" },
  "Role name": { hi: "रोल का नाम", gu: "રોલનું નામ" },
  "Set name and choose permissions": {
    hi: "नाम रखें और इजाज़त चुनें",
    gu: "નામ રાખો અને પરવાનગી પસંદ કરો",
  },
  "My branch only": { hi: "सिर्फ़ अपनी ब्रांच", gu: "ફક્ત પોતાની શાખા" },
  Feature: { hi: "किस चीज़ का", gu: "કઈ સુવિધા" },
  View: { hi: "देखना", gu: "જોવું" },
  "Team & Settings": { hi: "टीम और सेटिंग", gu: "ટીમ અને સેટિંગ" },
  "Choose at least one permission": {
    hi: "कम से कम एक इजाज़त चुनना ज़रूरी है",
    gu: "ઓછામાં ઓછી એક પરવાનગી પસંદ કરવી જરૂરી છે",
  },
  "Save role": { hi: "रोल सेव करें", gu: "રોલ સાચવો" },
  "Role details": { hi: "रोल की जानकारी", gu: "રોલની માહિતી" },
  Permissions: { hi: "इजाज़तें", gu: "પરવાનગીઓ" },
  "New member in this role": {
    hi: "इस रोल से नया सदस्य",
    gu: "આ રોલ માટે નવો સભ્ય",
  },
  "Members in this role": { hi: "इस रोल के सदस्य", gu: "આ રોલના સભ્યો" },
  Access: { hi: "एक्सेस", gu: "એક્સેસ" },
  Profile: { hi: "प्रोफ़ाइल", gu: "પ્રોફાઇલ" },
  Mobile: { hi: "मोबाइल", gu: "મોબાઇલ" },
  Joined: { hi: "जुड़ी", gu: "જોડાયા" },
  "Last login": { hi: "आखिरी लॉगिन", gu: "છેલ્લું લોગિન" },
  "Change access": { hi: "एक्सेस बदलें", gu: "એક્સેસ બદલો" },
  "Close account": { hi: "बंद करें", gu: "બંધ કરો" },
  "This month's work": { hi: "इस महीने का काम", gu: "આ મહિનાનું કામ" },
  "This month": { hi: "इस महीने", gu: "આ મહિને" },
  Sales: { hi: "बिक्री", gu: "વેચાણ" },
  "From tickets": { hi: "टिकट से", gu: "ટિકિટમાંથી" },
  "Cancel requests": { hi: "कैंसिल माँग", gu: "કેન્સલ વિનંતી" },
  Sent: { hi: "भेजीं", gu: "મોકલી" },
  "Edit member details": {
    hi: "सदस्य की जानकारी बदलें",
    gu: "સભ્યની માહિતી બદલો",
  },
  "Full name": { hi: "पूरा नाम", gu: "પૂરું નામ" },
  "Set name, branch and role": {
    hi: "नाम, ब्रांच और रोल तय करें",
    gu: "નામ, શાખા અને રોલ નક્કી કરો",
  },
  Details: { hi: "जानकारी", gu: "માહિતી" },
  "Role & branch": { hi: "रोल और ब्रांच", gu: "રોલ અને શાખા" },
  Review: { hi: "जाँचें", gu: "ચકાસો" },
  "Mobile (optional)": { hi: "मोबाइल (ज़रूरी नहीं)", gu: "મોબાઇલ (વૈકલ્પિક)" },
  "Mobile must be 10 digits": {
    hi: "मोबाइल 10 अंक का होना चाहिए",
    gu: "મોબાઇલ 10 અંકનો હોવો જોઈએ",
  },
  "Which branch": { hi: "कौन सी ब्रांच", gu: "કઈ શાખા" },
  "Permissions set automatically by role": {
    hi: "रोल के हिसाब से इजाज़त अपने-आप तय होगी",
    gu: "રોલ મુજબ પરવાનગી આપમેળે નક્કી થશે",
  },
  "Invitation will be sent by email and valid for 7 days": {
    hi: "ईमेल पर न्योता जाएगा और 7 दिन चलेगा",
    gu: "ઈમેઇલ પર આમંત્રણ જશે અને 7 દિવસ માન્ય રહેશે",
  },
  "Search, view and remove": {
    hi: "खोजें, देखें और हटाएं",
    gu: "શોધો, જુઓ અને દૂર કરો",
  },
  "Mark all read": { hi: "सब पढ़ी हुई करें", gu: "બધું વાંચેલું કરો" },
  "Search notifications": { hi: "सूचना खोजें", gu: "સૂચના શોધો" },
  General: { hi: "सामान्य", gu: "સામાન્ય" },
  Filter: { hi: "फ़िल्टर", gu: "ફિલ્ટર" },
  Sort: { hi: "क्रम", gu: "ક્રમ" },
  "Newest first": { hi: "सबसे नई पहले", gu: "નવી પહેલા" },
  "Oldest first": { hi: "सबसे पुरानी पहले", gu: "જૂની પહેલા" },
  "Unread first": { hi: "अनपढ़ी पहले", gu: "ન વાંચેલી પહેલા" },
  Removed: { hi: "हटाई हुई", gu: "દૂર કરેલી" },
  "All records": { hi: "सभी रिकॉर्ड", gu: "બધા રેકોર્ડ્સ" },
  "Mark read": { hi: "पढ़ी हुई करें", gu: "વાંચેલી કરો" },
  "Mark unread": { hi: "अनपढ़ी करें", gu: "ન વાંચેલી કરો" },
  Restore: { hi: "वापस लाएं", gu: "પાછી લાવો" },
  "Remove this notification?": {
    hi: "यह सूचना हटाएं?",
    gu: "આ સૂચના દૂર કરવી છે?",
  },
  'It will move to "Removed". You can restore it within 30 days.': {
    hi: 'सूचना "हटाई हुई" में चली जाएगी। 30 दिन तक वापस ला सकते हैं।',
    gu: 'સૂચના "દૂર કરેલી" માં જશે. 30 દિવસ સુધી પાછી લાવી શકાશે.',
  },
  "Notification preferences": {
    hi: "सूचना की पसंद",
    gu: "સૂચના પસંદગીઓ",
  },
  "Which updates you want and where": {
    hi: "किस बात की सूचना कहाँ चाहिए",
    gu: "કયા અપડેટ્સ ક્યાં જોઈએ છે",
  },
  "Phone notifications are on": {
    hi: "फोन की सूचनाएं चालू हैं",
    gu: "ફોન સૂચનાઓ ચાલુ છે",
  },
  "Phone notifications are off": {
    hi: "फोन की सूचनाएं बंद हैं",
    gu: "ફોન સૂચનાઓ બંધ છે",
  },
  "Phone notifications are blocked": {
    hi: "फोन की सूचनाएं ब्लॉक हैं",
    gu: "ફોન સૂચનાઓ બ્લોક છે",
  },
  "Sound plays on new booking": {
    hi: "नई बुकिंग आते ही आवाज़ आएगी",
    gu: "નવી બુકિંગ પર અવાજ આવશે",
  },
  "Enable on this device": {
    hi: "इस डिवाइस पर चालू करें",
    gu: "આ ઉપકરણ પર ચાલુ કરો",
  },
  "Disable on this device": {
    hi: "इस डिवाइस पर बंद करें",
    gu: "આ ઉપકરણ પર બંધ કરો",
  },
  "New bookings": { hi: "नई बुकिंग", gu: "નવી બુકિંગ" },
  "On every ticket": { hi: "हर टिकट पर", gu: "દરેક ટિકિટ પર" },
  "Payments & refunds": { hi: "पेमेंट और रिफ़ंड", gu: "ચુકવણી અને રિફંડ" },
  "Due amounts, approvals": {
    hi: "बाकी रकम, मंज़ूरी",
    gu: "બાકી રકમ, મંજૂરી",
  },
  "Almost full, cancelled": { hi: "भरने वाला, रद्द", gu: "લગભગ ભરાયેલ, રદ" },
  "New member, invitation": {
    hi: "नया सदस्य, न्योता",
    gu: "નવો સભ્ય, આમંત્રણ",
  },
  "Saving…": { hi: "सेव हो रहा है…", gu: "સેવ થઈ રહ્યું છે…" },
  "Preferences saved": { hi: "पसंद सेव हो गई", gu: "પસંદગીઓ સેવ થઈ" },
  "Exporting…": { hi: "डाउनलोड हो रहा है…", gu: "ડાઉનલોડ થઈ રહ્યું છે…" },
  "CSV (.csv)": { hi: "CSV (.csv)", gu: "CSV (.csv)" },
  "Excel (.xlsx)": { hi: "Excel (.xlsx)", gu: "Excel (.xlsx)" },
  "PDF (.pdf)": { hi: "PDF (.pdf)", gu: "PDF (.pdf)" },
  "Just now": { hi: "अभी", gu: "હમણાં જ" },
  Yesterday: { hi: "कल", gu: "ગઈકાલે" },
  "All categories": { hi: "सभी श्रेणियाँ", gu: "બધી શ્રેણીઓ" },
  "Select all": { hi: "सब चुनें", gu: "બધું પસંદ કરો" },
  "Your information": { hi: "आपकी जानकारी", gu: "તમારી માહિતી" },
  "Agency details": { hi: "एजेंसी की जानकारी", gu: "એજન્સીની વિગતો" },
  "Language, text size, colour": {
    hi: "भाषा, अक्षर का साइज़, रंग",
    gu: "ભાષા, અક્ષરનું કદ, રંગ",
  },
  "Password, email and two-step security": {
    hi: "पासवर्ड, ईमेल और दो-स्तर सुरक्षा",
    gu: "પાસવર્ડ, ઈમેલ અને બે-સ્તરીય સુરક્ષા",
  },
  "Only visible to authorized users": {
    hi: "सिर्फ उन्हें दिखता है जिन्हें इज़ाज़त है",
    gu: "ફક્ત અધિકૃત વપરાશકર્તાઓને જ દેખાય છે",
  },
  Business: { hi: "बिज़नेस", gu: "બિઝનેસ" },
  "Language & display": { hi: "भाषा और डिस्प्ले", gu: "ભાષા અને ડિસ્પ્લે" },
  Advanced: { hi: "एडवांस", gu: "એડવાન્સ" },
  "Change photo": { hi: "फोटो बदलें", gu: "ફોટો બદલો" },
  "Open the Security tab to change email": {
    hi: "ईमेल बदलने के लिए सुरक्षा टैब खोलें",
    gu: "ઈમેલ બદલવા માટે સુરક્ષા ટૅબ ખોલો",
  },
  Owner: { hi: "मालिक", gu: "માલિક" },
  "Agency name": { hi: "एजेंसी का नाम", gu: "એજન્સીનું નામ" },
  "GST number": { hi: "GST नंबर", gu: "GST નંબર" },
  "Main city": { hi: "मुख्य शहर", gu: "મુખ્ય શહેર" },
  "Helpline number": { hi: "हेल्पलाइन नंबर", gu: "હેલ્પલાઇન નંબર" },
  "Agency address": { hi: "एजेंसी का पता", gu: "એજન્સીનું સરનામું" },
  "Ticket footer text": {
    hi: "टिकट के नीचे लिखा",
    gu: "ટિકિટના નીચેનું લખાણ",
  },
  "Change logo (PNG)": { hi: "लोगो बदलें (PNG)", gu: "લોગો બદલો (PNG)" },
  "Text size": { hi: "अक्षर का साइज़", gu: "અક્ષરનું કદ" },
  Normal: { hi: "सामान्य", gu: "સામાન્ય" },
  Large: { hi: "बड़ा", gu: "મોટું" },
  Largest: { hi: "सबसे बड़ा", gu: "સૌથી મોટું" },
  "Colour (Theme)": { hi: "रंग (थीम)", gu: "રંગ (થીમ)" },
  Light: { hi: "हल्का", gu: "હળવું" },
  Dark: { hi: "गहरा", gu: "ઘેરું" },
  System: { hi: "फोन जैसा", gu: "ફોન જેવું" },
  "Change password": { hi: "पासवर्ड बदलें", gu: "પાસવર્ડ બદલો" },
  "Update your account password": {
    hi: "अपना लॉगिन पासवर्ड बदलें",
    gu: "તમારો લોગિન પાસવર્ડ બદલો",
  },
  "Change email": { hi: "ईमेल बदलें", gu: "ઈમેલ બદલો" },
  "A verification link will be sent to the new email": {
    hi: "नए ईमेल पर पक्का करने का लिंक आएगा",
    gu: "નવા ઈમેલ પર પુષ્ટિની લિંક આવશે",
  },
  "Two-step security (2-step)": {
    hi: "दो-स्तर सुरक्षा (2-step)",
    gu: "બે-સ્તરીય સુરક્ષા (2-step)",
  },
  "Email code or Google Authenticator on login": {
    hi: "लॉगिन पर ईमेल कोड या Google Authenticator",
    gu: "લોગિન પર ઈમેલ કોડ અથવા Google Authenticator",
  },
  Off: { hi: "बंद", gu: "બંધ" },
  On: { hi: "चालू", gu: "ચાલુ" },
  "Active devices": { hi: "अभी चालू डिवाइस", gu: "હાલમાં સક્રિય ઉપકરણો" },
  "This device": { hi: "यही फोन", gu: "આ ઉપકરણ" },
  "Active now": { hi: "अभी चालू", gu: "હમણાં સક્રિય" },
  Remove: { hi: "हटाएं", gu: "દૂર કરો" },
  "Current password": { hi: "अभी का पासवर्ड", gu: "હાલનો પાસवर्ड" },
  "New password": { hi: "नया पासवर्ड", gu: "નવો પાસવર્ડ" },
  "Minimum 8 characters": { hi: "कम से कम 8 अक्षर", gu: "ઓછામાં ઓછા 8 અક્ષરો" },
  "Repeat new password": {
    hi: "नया पासवर्ड फिर से",
    gu: "નવો પાસવર્ડ ફરીથી",
  },
  "Signing out other devices after change": {
    hi: "बदलने के बाद बाकी फोन से लॉगआउट हो जाएगा",
    gu: "બદલ્યા પછી અન્ય ઉપકરણોમાંથી લોગઆઉટ થઈ જશે",
  },
  "Current email": { hi: "अभी का ईमेल", gu: "હાલનો ઈમેલ" },
  "New email": { hi: "नया ईमेल", gu: "નવો ઈમેલ" },
  "Confirm with password": {
    hi: "पासवर्ड डालकर पक्का करें",
    gu: "પાસવર્ડ નાખીને પુષ્ટિ કરો",
  },
  "A verification link will be sent to the new email. Email updates after clicking the link.":
    {
      hi: "नए ईमेल पर पक्का करने का लिंक जाएगा। लिंक दबाने के बाद ही ईमेल बदलेगा।",
      gu: "નવા ઈમેલ પર પુષ્ટિની લિંક જશે. લિંક દબાવ્યા પછી જ ઈમેલ બદલાશે.",
    },
  "Send link": { hi: "लिंक भेजें", gu: "લિંક મોકલો" },
  "Two-step security": { hi: "दो-स्तर सुरक्षा", gu: "બે-સ્તરીય સુરક્ષા" },
  "One more code after password on login. Not mobile SMS": {
    hi: "लॉगिन पर पासवर्ड के बाद एक और कोड। मोबाइल SMS नहीं",
    gu: "લોગિન પર પાસવર્ડ પછી એક વધુ કોડ. મોબાઇલ SMS નહીં",
  },
  "Where to get code": { hi: "कोड कहाँ से मिले", gu: "કોડ ક્યાંથી મળે" },
  "Email code": { hi: "ईमेल कोड", gu: "ઈમેલ કોડ" },
  "Google Authenticator": {
    hi: "Google Authenticator",
    gu: "Google Authenticator",
  },
  "Open Google Authenticator app on phone": {
    hi: "फोन में Google Authenticator ऐप खोलें",
    gu: "ફોનમાં Google Authenticator એપ ખોલો",
  },
  "Scan the QR below": {
    hi: "नीचे का QR स्कैन करें",
    gu: "નીચેનો QR સ્કેન કરો",
  },
  "Enter the 6-digit code shown in app": {
    hi: "ऐप में दिख रहा 6 अंकों का कोड डालें",
    gu: "એપમાં દેખાતો 6 અંકનો કોડ દાખલ કરો",
  },
  "QR code here": { hi: "QR कोड यहाँ", gu: "QR કોડ અહીં" },
  "If you pick Email code, code arrives on your email, valid for 10 minutes": {
    hi: "ईमेल कोड चुनें तो कोड आपके ईमेल पर आएगा, 10 मिनट चलेगा",
    gu: "ઈમેલ કોડ પસંદ કરો તો કોડ તમારા ઈમેલ પર આવશે, 10 મિનિટ માન્ય",
  },
  "Turn on": { hi: "चालू करें", gu: "ચાલુ કરો" },
  "Turn off": { hi: "बंद करें", gu: "બંધ કરો" },
  "You can turn it off later from here by entering a code": {
    hi: "बाद में बंद करना हो तो यहीं से कोड डालकर बंद कर सकते हैं",
    gu: "પછી બંધ કરવું હોય તો અહીંથી જ કોડ નાખીને બંધ કરી શકો છો",
  },
  "Custom roles": { hi: "कस्टम रोल", gu: "કસ્ટમ રોલ" },
  "Create or edit roles": {
    hi: "नया रोल बनाएं या बदलें",
    gu: "નવો રોલ બનાવો અથવા બદલો",
  },
  "Members & access": { hi: "सदस्य और एक्सेस", gu: "સભ્યો અને ઍક્સેસ" },
  "Add or edit branches": {
    hi: "ब्रांच जोड़ें या बदलें",
    gu: "બ્રાન્ચ ઉમેરો અથવા બદલો",
  },
  "Password updated": { hi: "पासवर्ड बदल गया", gu: "પાસવર્ડ બદલાઈ ગયો" },
  "Other devices signed out": {
    hi: "बाकी डिवाइस से लॉगआउट हो गया",
    gu: "અન્ય ઉપકરણોમાંથી લોગઆઉટ થઈ ગયું",
  },
  "Today's tour package": {
    hi: "आज का टूर पैकेज",
    gu: "આજનું ટૂર પેકેજ",
  },
  "Assign to tour package": {
    hi: "टूर पैकेज पर लगाएं",
    gu: "ટૂર પેકેજ પર સોંપો",
  },
  "Remove driver": { hi: "ड्राइवर हटाएं", gu: "ડ્રાઇવર દૂર કરો" },
  "Remove this driver?": {
    hi: "यह ड्राइवर हटाएं?",
    gu: "આ ડ્રાઇવર દૂર કરવો છે?",
  },
  "Back to list": { hi: "सूची पर लौटें", gu: "યાદી પર પાછા જાઓ" },
  "Select seats": { hi: "सीटें चुनें", gu: "સીટ પસંદ કરો" },
  "Seat layout": { hi: "सीट लेआउट", gu: "સીટ લેઆઉટ" },
  "Seat Layout": { hi: "सीट लेआउट", gu: "સીટ લેઆઉટ" },
  "Seat configuration & layout": {
    hi: "सीट कॉन्फ़िगरेशन और लेआउट",
    gu: "સીટ કોન્ફિગરેશન અને લેઆઉટ",
  },
  "Row arrangement": { hi: "पंक्ति व्यवस्था", gu: "લાઇન વ્યવસ્થા" },
  "Seater + Sleeper": { hi: "सीटर + स्लीपर", gu: "સીટર + સ્લીપર" },
  "Sleeper berth": { hi: "स्लीपर बर्थ", gu: "સ્લીપર બર્થ" },
  berths: { hi: "बर्थ", gu: "બર્થ" },
  "Main deck": { hi: "मुख्य डेक", gu: "મુખ્ય ડેક" },
  "Lower deck": { hi: "निचला डेक", gu: "નીચલો ડેક" },
  "Upper deck": { hi: "ऊपरी डेक", gu: "ઉપલો ડેક" },
  "Front / Driver": { hi: "आगे / ड्राइवर", gu: "આગળ / ડ્રાઇવર" },
  Available: { hi: "उपलब्ध", gu: "ઉપલબ્ધ" },
  Selected: { hi: "चयनित", gu: "પસંદ કરેલ" },
  "Approved buses": { hi: "स्वीकृत बसें", gu: "મંજૂર બસો" },
  "Operator profile, approved buses, and drivers": {
    hi: "ऑपरेटर प्रोफ़ाइल, स्वीकृत बसें और ड्राइवर",
    gu: "ઓપરેટર પ્રોફાઇલ, મંજૂર બસો અને ડ્રાઇવરો",
  },
  "Buses and drivers managed directly by your agency.": {
    hi: "आपकी एजेंसी द्वारा सीधे प्रबंधित बसें और ड्राइवर।",
    gu: "તમારી એજન્સી દ્વારા સીધી સંચાલિત બસો અને ડ્રાઇવરો.",
  },
  "Own Fleet": { hi: "अपना बेड़ा", gu: "પોતાનો કાફલો" },
  "Contact & business": { hi: "संपर्क और व्यवसाय", gu: "સંપર્ક અને વ્યવસાય" },
  "Business & address": { hi: "व्यवसाय और पता", gu: "વ્યવસાય અને સરનામું" },
  "Contact person": { hi: "संपर्क व्यक्ति", gu: "સંપર્ક વ્યક્તિ" },
  "Primary phone": { hi: "मुख्य फ़ोन", gu: "મુખ્ય ફોન" },
  "Alternate phone": { hi: "वैकल्पिक फ़ोन", gu: "વૈકલ્પિક ફોન" },
  PAN: { hi: "पैन (PAN)", gu: "પાન (PAN)" },
  "Internal notes": { hi: "आंतरिक नोट्स", gu: "આંતરિક નોંધો" },
  "Branch · Added by": { hi: "शाखा · किसने जोड़ा", gu: "શાખા · કોણે ઉમેર્યું" },
  "Type & seats": { hi: "प्रकार और सीटें", gu: "પ્રકાર અને સીટો" },
  "Total buses": { hi: "कुल बसें", gu: "કુલ બસો" },
  "Fleet capacity": { hi: "बेड़े की क्षमता", gu: "કાફલાની ક્ષમતા" },
  "Fleet composition": { hi: "बेड़े का विवरण", gu: "કાફલાનું માળખું" },
  "Bus status": { hi: "बस की स्थिति", gu: "બસની સ્થિતિ" },
  "Tours operated": { hi: "संचालित टूर", gu: "સંચાલિત ટૂર" },
  "Linked tours": { hi: "जुड़े हुए टूर", gu: "જોડાયેલા ટૂર" },
  "No buses registered under your own fleet.": {
    hi: "आपके अपने बेड़े में कोई बस पंजीकृत नहीं है।",
    gu: "તમારા પોતાના કાફલામાં કોઈ બસ નોંધાયેલ નથી.",
  },
  "No fleet data yet.": {
    hi: "अभी तक कोई बेड़ा डेटा नहीं है।",
    gu: "હજુ સુધી કોઈ કાફલાનો ડેટા નથી.",
  },
  "No recent updates": {
    hi: "कोई हालिया अपडेट नहीं",
    gu: "કોઈ તાજેતરના અપડેટ્સ નથી",
  },
  "No update timestamps are available for your fleet yet.": {
    hi: "आपके बेड़े के लिए अभी कोई अपडेट समय उपलब्ध नहीं है।",
    gu: "તમારા કાફલા માટે હજુ કોઈ અપડેટ સમય ઉપલબ્ધ નથી.",
  },
  "Bus photos": { hi: "बस की तस्वीरें", gu: "બસના ફોટા" },
  "Add photos": { hi: "तस्वीरें जोड़ें", gu: "ફોટા ઉમેરો" },
  "Uploading...": { hi: "अपलोड हो रहा है...", gu: "અપલોડ થઈ રહ્યું છે..." },
  "No vehicle photos uploaded yet.": {
    hi: "अभी तक वाहन की कोई तस्वीर अपलोड नहीं की गई है।",
    gu: "હજુ સુધી વાહનનો કોઈ ફોટો અપલોડ થયો નથી.",
  },
  "Facilities & amenities": {
    hi: "सुविधाएं और व्यवस्थाएं",
    gu: "સુવિધાઓ અને સગવડો",
  },
  "No facilities or amenities added yet.": {
    hi: "अभी तक कोई सुविधा या व्यवस्था नहीं जोड़ी गई है।",
    gu: "હજુ સુધી કોઈ સુવિધા કે સગવડ ઉમેરાઈ નથી.",
  },
  "Registration plate": { hi: "पंजीकरण नंबर", gu: "રજિસ્ટ્રેશન નંબર" },
  Climate: { hi: "एसी / नॉन-एसी", gu: "એસી / નોન-એસી" },
  "Manufacturing year": { hi: "निर्माण वर्ष", gu: "ઉત્પાદન વર્ષ" },
  "Exterior color": { hi: "बाहरी रंग", gu: "બહારનો રંગ" },
  "Vehicle journeys & tours": {
    hi: "वाहन की यात्राएं और टूर",
    gu: "વાહનની મુસાફરી અને ટૂર",
  },
  "No journeys found matching your search or filters.": {
    hi: "आपकी खोज या फ़िल्टर से मेल खाने वाली कोई यात्रा नहीं मिली।",
    gu: "તમારી શોધ અથવા ફિલ્ટર સાથે મેળ ખાતી કોઈ મુસાફરી મળી નથી.",
  },
  "Collect due": { hi: "बकाया वसूलें", gu: "બાકી રકમ વસૂલો" },
  "Collect remaining payment": {
    hi: "शेष भुगतान वसूलें",
    gu: "બાકી ચુકવણી વસૂલો",
  },
  "No pending due bookings found.": {
    hi: "कोई बकाया भुगतान वाली बुकिंग नहीं मिली।",
    gu: "કોઈ બાકી રકમવાળું બુકિંગ મળ્યું નથી.",
  },
  "Total due": { hi: "कुल बकाया", gu: "કુલ બાકી" },
  "Total travelers": { hi: "कुल यात्री", gu: "કુલ મુસાફરો" },
  Travelers: { hi: "यात्री", gu: "મુસાફરો" },
  traveler: { hi: "यात्री", gu: "મુસાફર" },
  travelers: { hi: "यात्री", gu: "મુસાફરો" },
  "Amount (₹)": { hi: "राशि (₹)", gu: "રકમ (₹)" },
  "Payment method": { hi: "भुगतान का तरीका", gu: "ચુકવણીની રીત" },
  UPI: { hi: "यूपीआई (UPI)", gu: "યુપીઆઈ (UPI)" },
  "UPI / receipt reference": {
    hi: "यूपीआई / रसीद संदर्भ",
    gu: "યુપીઆઈ / રસીદ સંદર્ભ",
  },
  "Optional payment note": {
    hi: "वैकल्पिक भुगतान नोट",
    gu: "વૈકલ્પિક ચુકવણી નોંધ",
  },
  "Enter a valid payment amount.": {
    hi: "मान्य भुगतान राशि दर्ज करें।",
    gu: "માન્ય ચુકવણી રકમ દાખલ કરો.",
  },
  "Enter coupon code": { hi: "कूपन कोड दर्ज करें", gu: "કૂપન કોડ દાખલ કરો" },
  "Auto-calculated": { hi: "स्वतः गणना की गई", gu: "આપમેળે ગણાયેલ" },
  "Duration (auto)": { hi: "अवधि (स्वतः)", gu: "સમયગાળો (આપમેળે)" },
  "End date (optional)": {
    hi: "समाप्ति तिथि (वैकल्पिक)",
    gu: "સમાપ્તિ તારીખ (વૈકલ્પિક)",
  },
  "Total places": { hi: "कुल स्थान", gu: "કુલ જગ્યાઓ" },
  "Total places (optional)": {
    hi: "कुल स्थान (वैकल्पिक)",
    gu: "કુલ જગ્યાઓ (વૈકલ્પિક)",
  },
  "Select bus (optional)": {
    hi: "बस चुनें (वैकल्पिक)",
    gu: "બસ પસંદ કરો (વૈકલ્પિક)",
  },
  "Select driver (optional)": {
    hi: "ड्राइवर चुनें (वैकल्पिक)",
    gu: "ડ્રાઇવર પસંદ કરો (વૈકલ્પિક)",
  },
  "Seat categories": { hi: "सीट श्रेणियाँ", gu: "સીટ શ્રેણીઓ" },
  "Default price": { hi: "डिफ़ॉल्ट मूल्य", gu: "ડિફોલ્ટ કિંમત" },
  "Add first stop": { hi: "पहला पड़ाव जोड़ें", gu: "પ્રથમ સ્ટોપ ઉમેરો" },
  "No day-wise stops added yet.": {
    hi: "अभी तक कोई दिन-वार पड़ाव नहीं जोड़ा गया है।",
    gu: "હજુ સુધી કોઈ દિવસ મુજબના સ્ટોપ ઉમેરાયા નથી.",
  },
  "On which days": { hi: "किन दिनों में", gu: "કયા દિવસોમાં" },
  "Pickup point or hotel": {
    hi: "पिकअप पॉइंट या होटल",
    gu: "પિકઅપ પોઇન્ટ અથવા હોટેલ",
  },
  "Hotel / stay": { hi: "होटल / ठहराव", gu: "હોટેલ / રોકાણ" },
  Meal: { hi: "भोजन", gu: "ભોજન" },
  Pickup: { hi: "पिकअप", gu: "પિકઅપ" },
  Time: { hi: "समय", gu: "સમય" },
  Starts: { hi: "शुरू होता है", gu: "શરૂ થાય છે" },
  Until: { hi: "तक", gu: "સુધી" },
  Dates: { hi: "तिथियाँ", gu: "તારીખો" },
  Package: { hi: "पैकेज", gu: "પેકેજ" },
  "Package status": { hi: "पैकेज स्थिति", gu: "પેકેજ સ્થિતિ" },
  "Package discount": { hi: "पैकेज छूट", gu: "પેકેજ ડિસ્કાઉન્ટ" },
  "Fare breakdown": { hi: "किराया विवरण", gu: "ભાડાની વિગત" },
  Free: { hi: "मुफ़्त", gu: "મફત" },
  Summary: { hi: "सारांश", gu: "સારાંશ" },
  Payable: { hi: "देय राशि", gu: "ચૂકવવાપાત્ર" },
  "Total payable": { hi: "कुल देय राशि", gu: "કુલ ચૂકવવાપાત્ર" },
  "Received now": { hi: "अभी प्राप्त", gu: "અત્યારે પ્રાપ્ત" },
  "Balance due": { hi: "शेष बकाया", gu: "બાકી રકમ" },
  "Holding places…": {
    hi: "स्थान रोके जा रहे हैं…",
    gu: "જગ્યાઓ રોકી રહ્યા છીએ…",
  },
  "Next: Travellers": { hi: "अगला: यात्री", gu: "આગળ: મુસાફરો" },
  "Next: Review fare": { hi: "अगला: किराया जांचें", gu: "આગળ: ભાડું તપાસો" },
  "Back: Places": { hi: "पीछे: स्थान", gu: "પાછળ: જગ્યાઓ" },
  "No travellers added yet (0 selected).": {
    hi: "अभी तक कोई यात्री नहीं जोड़ा गया है (0 चयनित)।",
    gu: "હજુ સુધી કોઈ મુસાફર ઉમેરાયો નથી (0 પસંદ કરેલ).",
  },
  "Leaving booking midway?": {
    hi: "बुकिंग बीच में छोड़ रहे हैं?",
    gu: "બુકિંગ અધવચ્ચે છોડી રહ્યા છો?",
  },
  "Save as draft before leaving?": {
    hi: "जाने से पहले ड्राफ्ट के रूप में सहेजें?",
    gu: "જતા પહેલા ડ્રાફ્ટ તરીકે સાચવવું છે?",
  },
  "Save to drafts": { hi: "ड्राफ्ट में सहेजें", gu: "ડ્રાફ્ટમાં સાચવો" },
  Discard: { hi: "छोड़ दें", gu: "રદ કરો" },
  "Special note": { hi: "विशेष नोट", gu: "ખાસ નોંધ" },
  "View tour route & itinerary": {
    hi: "टूर रूट और यात्रा कार्यक्रम देखें",
    gu: "ટૂર રૂટ અને પ્રવાસ કાર્યક્રમ જુઓ",
  },
  "Total Journeys": { hi: "कुल यात्राएं", gu: "કુલ મુસાફરીઓ" },
  "All-time assigned trips": {
    hi: "अब तक सौंपे गए सभी टूर",
    gu: "અત્યાર સુધી સોંપાયેલી બધી ટ્રિપ્સ",
  },
  "Active (Scheduled)": { hi: "सक्रिय (निर्धारित)", gu: "સક્રિય (નિયત)" },
  "Active / Scheduled": { hi: "सक्रिय / निर्धारित", gu: "સક્રિય / નિયત" },
  "Upcoming service runs": {
    hi: "आगामी सेवा यात्राएं",
    gu: "આગામી સેવા પ્રવાસો",
  },
  "Completed Trips": { hi: "पूर्ण यात्राएं", gu: "પૂર્ણ થયેલ મુસાફરીઓ" },
  "Successfully executed": { hi: "सफलतापूर्वक पूर्ण", gu: "સફળતાપૂર્વક પૂર્ણ" },
  "Cancelled Trips": { hi: "रद्द यात्राएं", gu: "રદ થયેલ મુસાફરીઓ" },
  "Service cancellations": { hi: "सेवा रद्दीकरण", gu: "સેવા રદીકરણ" },
  "Passenger Capacity": { hi: "यात्री क्षमता", gu: "મુસાફર ક્ષમતા" },
  "Seats per journey": { hi: "प्रति यात्रा सीटें", gu: "મુસાફરી દીઠ સીટો" },
  "Potential Seats Scheduled": {
    hi: "निर्धारित कुल सीट क्षमता",
    gu: "નિયત કુલ સીટ ક્ષમતા",
  },
  "Total passenger-seats offered": {
    hi: "उपलब्ध कुल यात्री सीटें",
    gu: "ઉપલબ્ધ કુલ મુસાફર સીટો",
  },
  "In Transit": { hi: "रास्ते में", gu: "મુસાફરીમાં" },
  Info: { hi: "जानकारी", gu: "માહિતી" },
  Stats: { hi: "आंकड़े", gu: "આંકડા" },
  Saved: { hi: "सहेजा गया", gu: "સાચવાયું" },
  "Aadhaar / Passport": { hi: "आधार / पासपोर्ट", gu: "આધાર / પાસપોર્ટ" },
  "Enter a valid phone number.": {
    hi: "मान्य फ़ोन नंबर दर्ज करें।",
    gu: "માન્ય ફોન નંબર દાખલ કરો.",
  },
  "Enter a valid alternate phone number.": {
    hi: "मान्य वैकल्पिक फ़ोन नंबर दर्ज करें।",
    gu: "માન્ય વૈકલ્પિક ફોન નંબર દાખલ કરો.",
  },
  "Enter a valid bus number.": {
    hi: "मान्य बस नंबर दर्ज करें।",
    gu: "માન્ય બસ નંબર દાખલ કરો.",
  },
  "Enter a valid manufacturing year (1950–2100).": {
    hi: "मान्य निर्माण वर्ष (1950–2100) दर्ज करें।",
    gu: "માન્ય ઉત્પાદન વર્ષ (1950–2100) દાખલ કરો.",
  },
  "Enter valid total seats.": {
    hi: "मान्य कुल सीटें दर्ज करें।",
    gu: "માન્ય કુલ સીટો દાખલ કરો.",
  },
  "Enter operator name.": {
    hi: "ऑपरेटर का नाम दर्ज करें।",
    gu: "ઓપરેટરનું નામ દાખલ કરો.",
  },
  "Select an active branch in your workspace first.": {
    hi: "पहले अपने कार्यक्षेत्र में एक सक्रिय शाखा चुनें।",
    gu: "પહેલા તમારા વર્કસ્પેસમાં એક સક્રિય શાખા પસંદ કરો.",
  },
  "e.g. Ashok Leyland": { hi: "जैसे अशोक लेलैंड", gu: "દા.ત. અશોક લેલેન્ડ" },
  "e.g. Volvo B11R": { hi: "जैसे वोल्वो B11R", gu: "દા.ત. વોલ્વો B11R" },
  "e.g. White & Red": { hi: "जैसे सफेद और लाल", gu: "દા.ત. સફેદ અને લાલ" },
  "e.g. Rahul Patel": { hi: "जैसे राहुल पटेल", gu: "દા.ત. રાહુલ પટેલ" },
  "e.g. Vegetarian meal": {
    hi: "जैसे शाकाहारी भोजन",
    gu: "દા.ત. શાકાहारी ભોજન",
  },
  "e.g. Depart from Anand": {
    hi: "जैसे आनंद से प्रस्थान",
    gu: "દા.ત. આણંદથી પ્રસ્થાન",
  },
  "e.g. 28": { hi: "जैसे 28", gu: "દા.ત. 28" },
  "Wi-Fi, Charging Port, Water Bottle, Blanket": {
    hi: "वाई-फाई, चार्जिंग पोर्ट, पानी की बोतल, कंबल",
    gu: "વાઈ-ફાઈ, ચાર્જિંગ પોર્ટ, પાણીની બોટલ, ધાબળો",
  },
  "Shree Travels": { hi: "श्री ट्रैवल्स", gu: "શ્રી ટ્રાવેલ્સ" },
  Surat: { hi: "सूरत", gu: "સુરત" },
  "10-digit mobile number": {
    hi: "10 अंकों का मोबाइल नंबर",
    gu: "10 અંકનો મોબાઇલ નંબર",
  },
  "32-character recovery code": {
    hi: "32 अक्षरों का रिकवरी कोड",
    gu: "32 અક્ષરનો રિકવરી કોડ",
  },
  "6-digit verification code": {
    hi: "6 अंकों का सत्यापन कोड",
    gu: "6 અંકનો વેરિફિકેશન કોડ",
  },
  "A-One Tourism": { hi: "ए-वन टूरिज़्म", gu: "એ-વન ટૂરિઝમ" },
  "A-One Tourism highlights": {
    hi: "ए-वन टूरिज़्म की झलकियाँ",
    gu: "એ-વન ટૂરિઝમની હાઇલાઇટ્સ",
  },
  "AONE Tourism": { hi: "ए-वन टूरिज़्म", gu: "એ-વન ટૂરિઝમ" },
  "Account setup progress": {
    hi: "खाता सेटअप प्रगति",
    gu: "એકાઉન્ટ સેટઅપ પ્રગતિ",
  },
  Activate: { hi: "सक्रिय करें", gu: "સક્રિય કરો" },
  "Active branch": { hi: "सक्रिय शाखा", gu: "સક્રિય શાખા" },
  "Add any details for review": {
    hi: "समीक्षा के लिए कोई भी विवरण जोड़ें",
    gu: "સમીક્ષા માટે કોઈપણ વિગતો ઉમેરો",
  },
  "Add tour package": { hi: "टूर पैकेज जोड़ें", gu: "ટૂર પેકેજ ઉમેરો" },
  "Add your first branch to organize offices and staff.": {
    hi: "कार्यालयों और कर्मचारियों को व्यवस्थित करने के लिए अपनी पहली शाखा जोड़ें।",
    gu: "ઓફિસો અને સ્ટાફને ગોઠવવા માટે તમારી પ્રથમ શાખા ઉમેરો.",
  },
  "Add your first bus to start managing your fleet.": {
    hi: "अपने बेड़े का प्रबंधन शुरू करने के लिए अपनी पहली बस जोड़ें।",
    gu: "તમારા કાફલાનું સંચાલન શરૂ કરવા માટે તમારી પ્રથમ બસ ઉમેરો.",
  },
  "Add your first customer to start managing contacts.": {
    hi: "संपर्कों का प्रबंधन शुरू करने के लिए अपना पहला ग्राहक जोड़ें।",
    gu: "સંપર્કોનું સંચાલન શરૂ કરવા માટે તમારો પ્રથમ ગ્રાહક ઉમેરો.",
  },
  "Add your first driver to assign them to trips and buses.": {
    hi: "यात्राओं और बसों में नियुक्त करने के लिए अपना पहला ड्राइवर जोड़ें।",
    gu: "ટ્રિપ્સ અને બસોમાં સોંપવા માટે તમારો પ્રથમ ડ્રાઇવર ઉમેરો.",
  },
  "Add your first route to define cities and stops.": {
    hi: "शहरों और पड़ावों को तय करने के लिए अपना पहला रूट जोड़ें।",
    gu: "શહેરો અને સ્ટોપ્સ નક્કી કરવા માટે તમારો પ્રથમ રૂટ ઉમેરો.",
  },
  "Added by": { hi: "किसने जोड़ा", gu: "કોણે ઉમેર્યું" },
  "Agency finance policy": {
    hi: "एजेंसी वित्त नीति",
    gu: "એજન્સી નાણાકીય નીતિ",
  },
  "All bookings": { hi: "सभी बुकिंग", gu: "બધા બુકિંગ" },
  "All dates": { hi: "सभी तिथियाँ", gu: "બધી તારીખો" },
  "All employees": { hi: "सभी कर्मचारी", gu: "બધા કર્મચારીઓ" },
  "All passenger bookings reserved for this journey.": {
    hi: "इस यात्रा के लिए आरक्षित सभी यात्री बुकिंग।",
    gu: "આ મુસાફરી માટે આરક્ષિત બધા મુસાફર બુકિંગ.",
  },
  "All settled": { hi: "सभी का निपटान हो गया", gu: "બધું પતાવટ થયું" },
  Anand: { hi: "आनंद", gu: "આણંદ" },
  "Anand Chokdi · 06:00": {
    hi: "आनंद चौकड़ी · 06:00",
    gu: "આણંદ ચોકડી · 06:00",
  },
  "Anand HQ": { hi: "आनंद मुख्यालय", gu: "આણંદ મુખ્ય મથક" },
  "Anand, Gujarat": { hi: "आनंद, गुजरात", gu: "આણંદ, ગુજરાત" },
  Approved: { hi: "स्वीकृत", gu: "મંજૂર" },
  "Average booking": { hi: "औसत बुकिंग", gu: "સરેરાશ બુકિંગ" },
  "Average per reservation": {
    hi: "प्रति बुकिंग औसत",
    gu: "બુકિંગ દીઠ સરેરાશ",
  },
  "Back to booking details": {
    hi: "बुकिंग विवरण पर वापस जाएं",
    gu: "બુકિંગ વિગતો પર પાછા જાઓ",
  },
  "Back to branches": {
    hi: "शाखाओं पर वापस जाएं",
    gu: "શાખાઓ પર પાછા જાઓ",
  },
  "Back to finance overview": {
    hi: "वित्त सारांश पर वापस जाएं",
    gu: "નાણાકીય સારાંશ પર પાછા જાઓ",
  },
  "Back to ledger": { hi: "बहीखाता पर वापस जाएं", gu: "ખાતાવહી પર પાછા જાઓ" },
  "Back to package details": {
    hi: "पैकेज विवरण पर वापस जाएं",
    gu: "પેકેજ વિગતો પર પાછા જાઓ",
  },
  "Back to routes": { hi: "रूट पर वापस जाएं", gu: "રૂટ પર પાછા જાઓ" },
  "Back to tour packages": {
    hi: "टूर पैकेज पर वापस जाएं",
    gu: "ટૂર પેકેજ પર પાછા જાઓ",
  },
  "Backup 10-digit number": {
    hi: "वैकल्पिक 10 अंकों का नंबर",
    gu: "વૈકલ્પિક 10 અંકનો નંબર",
  },
  "Balance status": { hi: "शेष राशि स्थिति", gu: "બાકી રકમ સ્થિતિ" },
  "Berth type": { hi: "बर्थ प्रकार", gu: "બર્થ પ્રકાર" },
  "Boarding Stop Passenger Distribution": {
    hi: "बोर्डिंग स्टॉप के अनुसार यात्री वितरण",
    gu: "બોર્ડિંગ સ્ટોપ મુજબ મુસાફર વિતરણ",
  },
  "Booking Progression Trend": {
    hi: "बुकिंग प्रगति रुझान",
    gu: "બુકિંગ પ્રગતિ વલણ",
  },
  "Booking overview": { hi: "बुकिंग सारांश", gu: "બુકિંગ સારાંશ" },
  "Booking progress": { hi: "बुकिंग प्रगति", gu: "બુકિંગ પ્રગતિ" },
  "Booking report": { hi: "बुकिंग रिपोर्ट", gu: "બુકિંગ રિપોર્ટ" },
  "Booking summary": { hi: "बुकिंग सारांश", gu: "બુકિંગ સારાંશ" },
  "Booking ticket": { hi: "बुकिंग टिकट", gu: "બુકિંગ ટિકિટ" },
  "Booking trend over time": {
    hi: "समय के साथ बुकिंग रुझान",
    gu: "સમય સાથે બુકિંગ વલણ",
  },
  "Bookings over time": {
    hi: "समय के अनुसार बुकिंग",
    gu: "સમય મુજબ બુકિંગ",
  },
  "Branch filter": { hi: "शाखा फ़िल्टर", gu: "શાખા ફિલ્ટર" },
  "Bulk selection actions": {
    hi: "सामूहिक चयन क्रियाएं",
    gu: "સામૂહિક પસંદગી ક્રિયાઓ",
  },
  "Bus profile sections": {
    hi: "बस प्रोफ़ाइल अनुभाग",
    gu: "બસ પ્રોફાઇલ વિભાગો",
  },
  "Bus, Tour, Role…": { hi: "बस, टूर, भूमिका…", gu: "બસ, ટૂર, ભૂમિકા…" },
  "Business PAN": { hi: "व्यवसाय पैन (PAN)", gu: "વ્યવસાય પાન (PAN)" },
  "Calculated tour duration": {
    hi: "गणना की गई टूर अवधि",
    gu: "ગણાયેલ ટૂર સમયગાળો",
  },
  "Calculating cancellation quote…": {
    hi: "रद्दीकरण राशि की गणना हो रही है…",
    gu: "રદ કરવાની રકમ ગણાઈ રહી છે…",
  },
  "Cancel booking and record refund": {
    hi: "बुकिंग रद्द करें और रिफंड दर्ज करें",
    gu: "બુકિંગ રદ કરો અને રિફંડ નોંધો",
  },
  "Cancellation fee": { hi: "रद्दीकरण शुल्क", gu: "રદ કરવાનો ચાર્જ" },
  "Cancellation filters": { hi: "रद्दीकरण फ़िल्टर", gu: "રદીકરણ ફિલ્ટર" },
  "Cancellations and refunds": {
    hi: "रद्दीकरण और रिफंड",
    gu: "રદીકરણ અને રિફંડ",
  },
  "Choose a section to review and update its rules.": {
    hi: "नियम देखने और अपडेट करने के लिए एक अनुभाग चुनें।",
    gu: "નિયમો જોવા અને અપડેટ કરવા માટે એક વિભાગ પસંદ કરો.",
  },
  "Clear search text": { hi: "खोज टेक्स्ट साफ़ करें", gu: "શોધ લખાણ સાફ કરો" },
  "Clear traveller search": {
    hi: "यात्री खोज साफ़ करें",
    gu: "મુસાફર શોધ સાફ કરો",
  },
  "Click to view full preview in modal": {
    hi: "पूर्ण पूर्वावलोकन देखने के लिए क्लिक करें",
    gu: "પૂર્ણ પૂર્વાવલોકન જોવા માટે ક્લિક કરો",
  },
  "Close assignment editor": {
    hi: "नियुक्ति संपादक बंद करें",
    gu: "સોંપણી સંપાદક બંધ કરો",
  },
  "Close itinerary modal": {
    hi: "यात्रा कार्यक्रम बंद करें",
    gu: "પ્રવાસ કાર્યક્રમ બંધ કરો",
  },
  "Close modal": { hi: "मॉडल बंद करें", gu: "મોડેલ બંધ કરો" },
  "Close photo": { hi: "तस्वीर बंद करें", gu: "ફોટો બંધ કરો" },
  "Close tour details": { hi: "टूर विवरण बंद करें", gu: "ટૂર વિગતો બંધ કરો" },
  "Commission calculation": { hi: "कमीशन गणना", gu: "કમિશન ગણતરી" },
  "Commission handling": { hi: "कमीशन प्रबंधन", gu: "કમિશન સંચાલન" },
  "Confirmed passenger seats vs total vehicle capacity.": {
    hi: "पुष्ट यात्री सीटें बनाम कुल वाहन क्षमता।",
    gu: "કન્ફર્મ મુસાફર સીટો વિરુદ્ધ કુલ વાહન ક્ષમતા.",
  },
  "Confirmed travellers boarding at each stop along the route.": {
    hi: "रूट के प्रत्येक पड़ाव पर चढ़ने वाले पुष्ट यात्री।",
    gu: "રૂટના દરેક સ્ટોપ પર બેસતા કન્ફર્મ મુસાફરો.",
  },
  "Continue to refund": { hi: "रिफंड पर आगे बढ़ें", gu: "રિફંડ પર આગળ વધો" },
  "Copy text brochure and link to clipboard": {
    hi: "टेक्स्ट ब्रोशर और लिंक क्लिपबोर्ड पर कॉपी करें",
    gu: "ટેક્સ્ટ બ્રોશર અને લિંક ક્લિપબોર્ડ પર કોપી કરો",
  },
  "Country code + Mobile (e.g. 919876543210)": {
    hi: "देश कोड + मोबाइल (जैसे 919876543210)",
    gu: "દેશ કોડ + મોબાઇલ (દા.ત. 919876543210)",
  },
  "Create tour package": { hi: "टूर पैकेज बनाएं", gu: "ટૂર પેકેજ બનાવો" },
  "Cumulative passenger bookings leading up to departure.": {
    hi: "प्रस्थान तक की कुल यात्री बुकिंग।",
    gu: "પ્રસ્થાન સુધીના કુલ મુસાફર બુકિંગ.",
  },
  Customer: { hi: "ग्राहक", gu: "ગ્રાહક" },
  "Customer bookings": { hi: "ग्राहक बुकिंग", gu: "ગ્રાહક બુકિંગ" },
  "Date filter": { hi: "तिथि फ़िल्टर", gu: "તારીખ ફિલ્ટર" },
  "Date range": { hi: "तिथि सीमा", gu: "તારીખ શ્રેણી" },
  "Detailed revenue, tax, discount and cancellation ledger.": {
    hi: "विस्तृत राजस्व, कर, छूट और रद्दीकरण बहीखाता।",
    gu: "વિગતવાર આવક, કર, ડિસ્કાઉન્ટ અને રદીકરણ ખાતાવહી.",
  },
  "Download and share options": {
    hi: "डाउनलोड और साझा करने के विकल्प",
    gu: "ડાઉનલોડ અને શેર કરવાના વિકલ્પો",
  },
  "Download official PDF ticket": {
    hi: "आधिकारिक PDF टिकट डाउनलोड करें",
    gu: "સત્તાવાર PDF ટિકિટ ડાઉનલોડ કરો",
  },
  "Download print-ready PDF brochure": {
    hi: "प्रिंट के लिए तैयार PDF ब्रोशर डाउनलोड करें",
    gu: "પ્રિન્ટ માટે તૈયાર PDF બ્રોશર ડાઉનલોડ કરો",
  },
  "Duration filter": { hi: "अवधि फ़िल्टर", gu: "સમયગાળો ફિલ્ટર" },
  Earned: { hi: "अर्जित", gu: "કમાયેલ" },
  "Eligible sales": { hi: "पात्र बिक्री", gu: "પાત્ર વેચાણ" },
  "Employee ledger balance": {
    hi: "कर्मचारी बहीखाता शेष",
    gu: "કર્મચારી ખાતાવહી બેલેન્સ",
  },
  "Enlarge preview modal": {
    hi: "पूर्वावलोकन बड़ा करें",
    gu: "પૂર્વાવલોકન મોટું કરો",
  },
  "Enlarge schedule preview to modal": {
    hi: "अनुसूची पूर्वावलोकन बड़ा करें",
    gu: "સમયપત્રક પૂર્વાવલોકન મોટું કરો",
  },
  "Enter a valid branch code.": {
    hi: "मान्य शाखा कोड दर्ज करें।",
    gu: "માન્ય શાખા કોડ દાખલ કરો.",
  },
  "Enter a valid license number.": {
    hi: "मान्य लाइसेंस नंबर दर्ज करें।",
    gu: "માન્ય લાઇસન્સ નંબર દાખલ કરો.",
  },
  "Enter a valid role name.": {
    hi: "मान्य भूमिका नाम दर्ज करें।",
    gu: "માન્ય ભૂમિકાનું નામ દાખલ કરો.",
  },
  "Enter amount": { hi: "राशि दर्ज करें", gu: "રકમ દાખલ કરો" },
  "Enter both starting city and destination.": {
    hi: "प्रारंभिक शहर और गंतव्य दोनों दर्ज करें।",
    gu: "શરૂઆતનું શહેર અને ગંતવ્ય બંને દાખલ કરો.",
  },
  "Enter branch name.": {
    hi: "शाखा का नाम दर्ज करें।",
    gu: "શાખાનું નામ દાખલ કરો.",
  },
  "Enter custom amount": {
    hi: "कस्टम राशि दर्ज करें",
    gu: "કસ્ટમ રકમ દાખલ કરો",
  },
  "Enter customer name.": {
    hi: "ग्राहक का नाम दर्ज करें।",
    gu: "ગ્રાહકનું નામ દાખલ કરો.",
  },
  "Enter driver name.": {
    hi: "ड्राइवर का नाम दर्ज करें।",
    gu: "ડ્રાઇવરનું નામ દાખલ કરો.",
  },
  "Enter full name and email.": {
    hi: "पूरा नाम और ईमेल दर्ज करें।",
    gu: "પૂરું નામ અને ઈમેઈલ દાખલ કરો.",
  },
  "Enter full name.": { hi: "पूरा नाम दर्ज करें।", gu: "પૂરું નામ દાખલ કરો." },
  "Enter reference if available": {
    hi: "उपलब्ध हो तो संदर्भ दर्ज करें",
    gu: "ઉપલબ્ધ હોય તો સંદર્ભ દાખલ કરો",
  },
  "Estimated refund": { hi: "अनुमानित रिफंड", gu: "અંદાજિત રિફંડ" },
  "Everything look right?": { hi: "क्या सब सही है?", gu: "શું બધું બરાબર છે?" },
  "Filter by date": { hi: "तिथि से फ़िल्टर करें", gu: "તારીખ મુજબ ફિલ્ટર કરો" },
  "Filter by tour package": {
    hi: "टूर पैकेज से फ़िल्टर करें",
    gu: "ટૂર પેકેજ મુજબ ફિલ્ટર કરો",
  },
  "Filter travellers": {
    hi: "यात्रियों को फ़िल्टर करें",
    gu: "મુસાફરોને ફિલ્ટર કરો",
  },
  "Financial Summary": { hi: "वित्तीय सारांश", gu: "નાણાકીય સારાંશ" },
  "First Name": { hi: "पहला नाम", gu: "પ્રથમ નામ" },
  "Fleet sections": { hi: "बेड़ा अनुभाग", gu: "કાફલા વિભાગો" },
  "Fulfillment rate": { hi: "पूर्ति दर", gu: "પૂર્ણતા દર" },
  Full: { hi: "पूर्ण", gu: "પૂર્ણ" },
  "Go back": { hi: "वापस जाएं", gu: "પાછા જાઓ" },
  "Gross bookings": { hi: "कुल बुकिंग", gu: "કુલ બુકિંગ" },
  "Gross revenue": { hi: "कुल राजस्व", gu: "કુલ આવક" },
  "Head office street address": {
    hi: "मुख्यालय का पता",
    gu: "મુખ્ય મથકનું સરનામું",
  },
  "How and how much was received?": {
    hi: "भुगतान कैसे और कितना प्राप्त हुआ?",
    gu: "ચુકવણી કેવી રીતે અને કેટલી મળી?",
  },
  "Issue refund": { hi: "रिफंड जारी करें", gu: "રિફંડ જારી કરો" },
  "Keep booking": { hi: "बुकिंग रखें", gu: "બુકિંગ રાખો" },
  "Last Name": { hi: "अंतिम नाम", gu: "અટક" },
  "Last month": { hi: "पिछला महीना", gu: "ગયા મહિને" },
  "Ledger filters": { hi: "बहीखाता फ़िल्टर", gu: "ખાતાવહી ફિલ્ટર" },
  "Legacy payout": { hi: "पुराना भुगतान", gu: "જૂનું ચૂકવણું" },
  "Lifetime total spend": { hi: "कुल आजीवन खर्च", gu: "કુલ આજીવન ખર્ચ" },
  "Loading cancellation requests…": {
    hi: "रद्दीकरण अनुरोध लोड हो रहे हैं…",
    gu: "રદ કરવાની વિનંતીઓ લોડ થઈ રહી છે…",
  },
  "Loading commissions…": {
    hi: "कमीशन लोड हो रहे हैं…",
    gu: "કમિશન લોડ થઈ રહ્યા છે…",
  },
  "Loading ledger entries…": {
    hi: "बहीखाता प्रविष्टियाँ लोड हो रही हैं…",
    gu: "ખાતાવહીની નોંધો લોડ થઈ રહી છે…",
  },
  "Loading payments…": {
    hi: "भुगतान लोड हो रहे हैं…",
    gu: "ચુકવણીઓ લોડ થઈ રહી છે…",
  },
  "Loading statistics…": {
    hi: "आंकड़े लोड हो रहे हैं…",
    gu: "આંકડા લોડ થઈ રહ્યા છે…",
  },
  "Loading voucher…": {
    hi: "वाउचर लोड हो रहा है…",
    gu: "વાઉચર લોડ થઈ રહ્યું છે…",
  },
  Logout: { hi: "लॉग आउट", gu: "લૉગ આઉટ" },
  "Mark all as read": {
    hi: "सभी को पढ़ा हुआ चिह्नित करें",
    gu: "બધાને વાંચેલા તરીકે ચિહ્નિત કરો",
  },
  Max: { hi: "अधिकतम", gu: "મહત્તમ" },
  Members: { hi: "सदस्य", gu: "સભ્યો" },
  "Monthly booking distribution": {
    hi: "मासिक बुकिंग वितरण",
    gu: "માસિક બુકિંગ વિતરણ",
  },
  "Monthly reservation frequency and volume": {
    hi: "मासिक बुकिंग संख्या और राशि",
    gu: "માસિક બુકિંગ સંખ્યા અને રકમ",
  },
  "Name and phone cannot change after bookings exist": {
    hi: "बुकिंग होने के बाद नाम और फ़ोन नहीं बदले जा सकते",
    gu: "બુકિંગ થયા પછી નામ અને ફોન બદલી શકાતા નથી",
  },
  "Net revenue": { hi: "शुद्ध राजस्व", gu: "ચોખ્ખી આવક" },
  "Next actions": { hi: "अगली कार्रवाइयाँ", gu: "આગળની ક્રિયાઓ" },
  "Next step": { hi: "अगला चरण", gu: "આગલું પગલું" },
  "No bookings match these filters": {
    hi: "इन फ़िल्टर से कोई बुकिंग मेल नहीं खाती",
    gu: "આ ફિલ્ટર સાથે કોઈ બુકિંગ મેળ ખાતું નથી",
  },
  "No bookings recorded today yet.": {
    hi: "आज अभी तक कोई बुकिंग दर्ज नहीं हुई है।",
    gu: "આજે હજુ સુધી કોઈ બુકિંગ નોંધાયું નથી.",
  },
  "No cancellation requests found": {
    hi: "कोई रद्दीकरण अनुरोध नहीं मिला",
    gu: "કોઈ રદ કરવાની વિનંતી મળી નથી",
  },
  "No commissions found": {
    hi: "कोई कमीशन नहीं मिला",
    gu: "કોઈ કમિશન મળ્યું નથી",
  },
  "No ledger entries found": {
    hi: "कोई बहीखाता प्रविष्टि नहीं मिली",
    gu: "ખાતાવહીમાં કોઈ નોંધ મળી નથી",
  },
  "No monthly bookings recorded yet.": {
    hi: "अभी तक कोई मासिक बुकिंग दर्ज नहीं हुई है।",
    gu: "હજુ સુધી કોઈ માસિક બુકિંગ નોંધાયું નથી.",
  },
  "No upcoming tour packages scheduled yet.": {
    hi: "अभी तक कोई आगामी टूर पैकेज निर्धारित नहीं है।",
    gu: "હજુ સુધી કોઈ આગામી ટૂર પેકેજ નિયત નથી.",
  },
  "Normal tours": { hi: "सामान्य टूर", gu: "સામાન્ય ટૂર" },
  "Occupancy & Capacity": { hi: "भराव और क्षमता", gu: "ભરાવો અને ક્ષમતા" },
  "Occupancy rate": { hi: "भराव दर", gu: "ભરાવો દર" },
  "Open enlarged modal preview": {
    hi: "बड़ा पूर्वावलोकन खोलें",
    gu: "મોટું પૂર્વાવલોકન ખોલો",
  },
  "Operator sections": { hi: "ऑपरेटर अनुभाग", gu: "ઓપરેટર વિભાગો" },
  "Optional GSTIN": { hi: "वैकल्पिक GSTIN", gu: "વૈકલ્પિક GSTIN" },
  "Optional note for the team": {
    hi: "टीम के लिए वैकल्पिक नोट",
    gu: "ટીમ માટે વૈકલ્પિક નોંધ",
  },
  "Owner or fleet manager": {
    hi: "मालिक या बेड़ा प्रबंधक",
    gu: "માલિક અથવા કાફલા મેનેજર",
  },
  "Package filters": { hi: "पैकेज फ़िल्टर", gu: "પેકેજ ફિલ્ટર" },
  "Package frequency": { hi: "पैकेज आवृत्ति", gu: "પેકેજ આવૃત્તિ" },
  "Package summary": { hi: "पैकेज सारांश", gu: "પેકેજ સારાંશ" },
  Pagination: { hi: "पृष्ठांकन", gu: "પૃષ્ઠાંકન" },
  "Payment and actions": {
    hi: "भुगतान और कार्रवाइयाँ",
    gu: "ચુકવણી અને ક્રિયાઓ",
  },
  "Payment filters": { hi: "भुगतान फ़िल्टर", gu: "ચુકવણી ફિલ્ટર" },
  "Payment schedule": { hi: "भुगतान अनुसूची", gu: "ચુકવણી સમયપત્રક" },
  "Payment summary": { hi: "भुगतान सारांश", gu: "ચુકવણી સારાંશ" },
  "Payout details": { hi: "भुगतान विवरण", gu: "ચુકવણી વિગતો" },
  "Period presets": { hi: "अवधि विकल्प", gu: "સમયગાળા વિકલ્પો" },
  "Policy sections": { hi: "नीति अनुभाग", gu: "નીતિ વિભાગો" },
  "Preview PDF brochure in a new tab": {
    hi: "नए टैब में PDF ब्रोशर देखें",
    gu: "નવા ટેબમાં PDF બ્રોશર જુઓ",
  },
  "Previous step": { hi: "पिछला चरण", gu: "પાછલું પગલું" },
  Print: { hi: "प्रिंट करें", gu: "પ્રિન્ટ કરો" },
  "Print 80mm thermal receipt": {
    hi: "80mm थर्मल रसीद प्रिंट करें",
    gu: "80mm થર્મલ રસીદ પ્રિન્ટ કરો",
  },
  "Received in period": { hi: "अवधि में प्राप्त", gu: "સમયગાળામાં પ્રાપ્ત" },
  "Recent update categories": {
    hi: "हालिया अपडेट श्रेणियाँ",
    gu: "તાજેતરના અપડેટ શ્રેણીઓ",
  },
  "Reference (optional)": { hi: "संदर्भ (वैकल्पिक)", gu: "સંદર્ભ (વૈકલ્પિક)" },
  "Reference / UTR (optional)": {
    hi: "संदर्भ / UTR (वैकल्पिक)",
    gu: "સંદર્ભ / UTR (વૈકલ્પિક)",
  },
  "Refund amount (₹)": { hi: "रिफंड राशि (₹)", gu: "રિફંડ રકમ (₹)" },
  "Registered or billing address": {
    hi: "पंजीकृत या बिलिंग पता",
    gu: "નોંધાયેલ અથવા બિલિંગ સરનામું",
  },
  Rejected: { hi: "अस्वीकृत", gu: "નામંજૂર" },
  Remaining: { hi: "शेष", gu: "બાકી" },
  "Remove date": { hi: "तिथि हटाएं", gu: "તારીખ દૂર કરો" },
  "Remove selected logo": {
    hi: "चयनित लोगो हटाएं",
    gu: "પસંદ કરેલ લોગો દૂર કરો",
  },
  "Remove window": { hi: "विंडो हटाएं", gu: "વિન્ડો દૂર કરો" },
  "Reorder stop": { hi: "पड़ाव का क्रम बदलें", gu: "સ્ટોપનો ક્રમ બદલો" },
  "Repeat weekdays": {
    hi: "सप्ताह के दिन दोहराएं",
    gu: "અઠવાડિયાના દિવસો પુનરાવર્તિત કરો",
  },
  "Review booking earnings, settle an employee, and trace every payout.": {
    hi: "बुकिंग आय देखें, कर्मचारी का निपटान करें और हर भुगतान ट्रैक करें।",
    gu: "બુકિંગ કમાણી જુઓ, કર્મચારીની પતાવટ કરો અને દરેક ચુકવણી ટ્રેક કરો.",
  },
  "Review bus information and seat map": {
    hi: "बस की जानकारी और सीट मैप देखें",
    gu: "બસની માહિતી અને સીટ મેપ જુઓ",
  },
  "Review cancellation": { hi: "रद्दीकरण समीक्षा", gu: "રદીકરણ સમીક્ષા" },
  "Route stop details": { hi: "रूट पड़ाव विवरण", gu: "રૂટ સ્ટોપ વિગતો" },
  "Routes served": { hi: "सेवा रूट", gu: "સેવા અપાતા રૂટ્સ" },
  "Sales Agent": { hi: "सेल्स एजेंट", gu: "સેલ્સ એજન્ટ" },
  "Save payment": { hi: "भुगतान सहेजें", gu: "ચુકવણી સાચવો" },
  "Search PNR or customer name": {
    hi: "PNR या ग्राहक का नाम खोजें",
    gu: "PNR અથવા ગ્રાહકનું નામ શોધો",
  },
  "Search bookings": { hi: "बुकिंग खोजें", gu: "બુકિંગ શોધો" },
  "Search bookings, passengers, tours, buses, routes…": {
    hi: "बुकिंग, यात्री, टूर, बस, रूट खोजें…",
    gu: "બુકિંગ, મુસાફરો, ટૂર, બસો, રૂટ્સ શોધો…",
  },
  "Search by name, category, or ID proof…": {
    hi: "नाम, श्रेणी या पहचान पत्र से खोजें…",
    gu: "નામ, શ્રેણી અથવા ઓળખપત્ર દ્વારા શોધો…",
  },
  "Search city, state, or pincode": {
    hi: "शहर, राज्य या पिनकोड खोजें",
    gu: "શહેર, રાજ્ય અથવા પિનકોડ શોધો",
  },
  "Search package, code, or route": {
    hi: "पैकेज, कोड या रूट खोजें",
    gu: "પેકેજ, કોડ અથવા રૂટ શોધો",
  },
  "Search tour package or destination": {
    hi: "टूर पैकेज या गंतव्य खोजें",
    gu: "ટૂર પેકેજ અથવા ગંતવ્ય શોધો",
  },
  "Search travellers": { hi: "यात्रियों को खोजें", gu: "મુસાફરોને શોધો" },
  "Seat and coach configuration": {
    hi: "सीट और कोच विन्यास",
    gu: "સીટ અને કોચ ગોઠવણી",
  },
  "Seat type": { hi: "सीट प्रकार", gu: "સીટ પ્રકાર" },
  "Seater / Sleeper": { hi: "सीटर / स्लीपर", gu: "સીટર / સ્લીપર" },
  Select: { hi: "चुनें", gu: "પસંદ કરો" },
  "Select all bookings on page": {
    hi: "पृष्ठ पर सभी बुकिंग चुनें",
    gu: "પેજ પરના બધા બુકિંગ પસંદ કરો",
  },
  "Select all bookings on this page": {
    hi: "इस पृष्ठ पर सभी बुकिंग चुनें",
    gu: "આ પેજ પરના બધા બુકિંગ પસંદ કરો",
  },
  "Select all entries on page": {
    hi: "पृष्ठ पर सभी प्रविष्टियाँ चुनें",
    gu: "પેજ પરની બધી નોંધો પસંદ કરો",
  },
  "Select all packages on page": {
    hi: "पृष्ठ पर सभी पैकेज चुनें",
    gu: "પેજ પરના બધા પેકેજ પસંદ કરો",
  },
  "Select all requests on page": {
    hi: "पृष्ठ पर सभी अनुरोध चुनें",
    gu: "પેજ પરની બધી વિનંતીઓ પસંદ કરો",
  },
  "Select all settlements on page": {
    hi: "पृष्ठ पर सभी निपटान चुनें",
    gu: "પેજ પરની બધી પતાવટ પસંદ કરો",
  },
  "Selection actions": { hi: "चयन क्रियाएं", gu: "પસંદગી ક્રિયાઓ" },
  "Set up a normal tour or a tour package.": {
    hi: "एक सामान्य टूर या टूर पैकेज सेट करें।",
    gu: "સામાન્ય ટૂર અથવા ટૂર પેકેજ સેટ કરો.",
  },
  "Settle commission": { hi: "कमीशन निपटान करें", gu: "કમિશન પતાવટ કરો" },
  Settlement: { hi: "निपटान", gu: "પતાવટ" },
  "Settlement steps": { hi: "निपटान चरण", gu: "પતાવટ પગલાં" },
  Share: { hi: "साझा करें", gu: "શેર કરો" },
  "Share ticket on WhatsApp": {
    hi: "व्हाट्सएप पर टिकट साझा करें",
    gu: "વોટ્સએપ પર ટિકિટ શેર કરો",
  },
  "Share ticket on WhatsApp or copy details": {
    hi: "व्हाट्सएप पर टिकट साझा करें या विवरण कॉपी करें",
    gu: "વોટ્સએપ પર ટિકિટ શેર કરો અથવા વિગતો કોપી કરો",
  },
  "Share ticket via WhatsApp or copy details": {
    hi: "व्हाट्सएप से टिकट साझा करें या विवरण कॉपी करें",
    gu: "વોટ્સએપ દ્વારા ટિકિટ શેર કરો અથવા વિગતો કોપી કરો",
  },
  "Software Edition & License": {
    hi: "सॉफ़्टवेयर संस्करण और लाइसेंस",
    gu: "સોફ્ટવેર આવૃત્તિ અને લાઇસન્સ",
  },
  "Status filter": { hi: "स्थिति फ़िल्टर", gu: "સ્થિતિ ફિલ્ટર" },
  "Switch branch": { hi: "शाखा बदलें", gu: "શાખા બદલો" },
  "Tax, commission, cancellation rules and booking discount limit": {
    hi: "कर, कमीशन, रद्दीकरण नियम और बुकिंग छूट सीमा",
    gu: "કર, કમિશન, રદીકરણ નિયમો અને બુકિંગ ડિસ્કાઉન્ટ મર્યાદા",
  },
  "This week": { hi: "इस सप्ताह", gu: "આ અઠવાડિયે" },
  "Ticket ready": { hi: "टिकट तैयार है", gu: "ટિકિટ તૈયાર છે" },
  "Ticketing, cash desk and carriage rules": {
    hi: "टिकटिंग, कैश डेस्क और वाहन नियम",
    gu: "ટિકિટિંગ, કેશ ડેસ્ક અને વાહન નિયમો",
  },
  "Total spent": { hi: "कुल खर्च", gu: "કુલ ખર્ચ" },
  "Tour bookings": { hi: "टूर बुकिंग", gu: "ટૂર બુકિંગ" },
  "Tour cancellations and refunds": {
    hi: "टूर रद्दीकरण और रिफंड",
    gu: "ટૂર રદીકરણ અને રિફંડ",
  },
  "Tour management": { hi: "टूर प्रबंधन", gu: "ટૂર સંચાલન" },
  "Tour package details": { hi: "टूर पैकेज विवरण", gu: "ટૂર પેકેજ વિગતો" },
  "Tour package route": { hi: "टूर पैकेज रूट", gu: "ટૂર પેકેજ રૂટ" },
  "Tour package setup steps": {
    hi: "टूर पैकेज सेटअप चरण",
    gu: "ટૂર પેકેજ સેટઅપ પગલાં",
  },
  "Tour plans": { hi: "टूर प्लान", gu: "ટૂર પ્લાન" },
  "Tour schedule compact preview": {
    hi: "टूर अनुसूची संक्षिप्त पूर्वावलोकन",
    gu: "ટૂર સમયપત્રક સંક્ષિપ્ત પૂર્વાવલોકન",
  },
  "Tour types": { hi: "टूर प्रकार", gu: "ટૂર પ્રકારો" },
  "Transfer / transaction reference": {
    hi: "ट्रांसफ़र / लेन-देन संदर्भ",
    gu: "ટ્રાન્સફર / વ્યવહાર સંદર્ભ",
  },
  "Transfer ID, voucher, or note": {
    hi: "ट्रांसफ़र आईडी, वाउचर या नोट",
    gu: "ટ્રાન્સફર આઈડી, વાઉચર અથવા નોંધ",
  },
  "Transfer method": { hi: "ट्रांसफ़र तरीका", gu: "ટ્રાન્સફર રીત" },
  "Try changing the date range, status, or search term.": {
    hi: "तिथि सीमा, स्थिति या खोज शब्द बदलकर देखें।",
    gu: "તારીખ શ્રેણી, સ્થિતિ અથવા શોધ શબ્દ બદલીને જુઓ.",
  },
  "Try clearing filters or searching another branch name.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य शाखा नाम खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય શાખાનું નામ શોધો.",
  },
  "Try clearing filters or searching another bus number.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य बस नंबर खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય બસ નંબર શોધો.",
  },
  "Try clearing filters or searching another driver name.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य ड्राइवर नाम खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય ડ્રાઇવરનું નામ શોધો.",
  },
  "Try clearing filters or searching another name or phone.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य नाम या फ़ोन खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય નામ કે ફોન શોધો.",
  },
  "Try clearing filters or searching another operator name.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य ऑपरेटर नाम खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય ઓપરેટરનું નામ શોધો.",
  },
  "Try clearing filters or searching another route.": {
    hi: "फ़िल्टर साफ़ करें या कोई अन्य रूट खोजें।",
    gu: "ફિલ્ટર સાફ કરો અથવા અન્ય રૂટ શોધો.",
  },
  "Try selecting a wider date range or clearing filters.": {
    hi: "बड़ी तिथि सीमा चुनें या फ़िल्टर साफ़ करें।",
    gu: "વિશાળ તારીખ શ્રેણી પસંદ કરો અથવા ફિલ્ટર સાફ કરો.",
  },
  "Try switching months or clearing active filters.": {
    hi: "महीना बदलकर देखें या सक्रिय फ़िल्टर साफ़ करें।",
    gu: "મહિનો બદલો અથવા સક્રિય ફિલ્ટર સાફ કરો.",
  },
  "Try switching status or clearing the search filter.": {
    hi: "स्थिति बदलें या खोज फ़िल्टर साफ़ करें।",
    gu: "સ્થિતિ બદલો અથવા શોધ ફિલ્ટર સાફ કરો.",
  },
  "UTR / receipt / ref no.": {
    hi: "UTR / रसीद / संदर्भ संख्या",
    gu: "UTR / રસીદ / સંદર્ભ નં.",
  },
  "UTR or refund reference": {
    hi: "UTR या रिफंड संदर्भ",
    gu: "UTR અથવા રિફંડ સંદર્ભ",
  },
  "UTR, receipt no., or optional note": {
    hi: "UTR, रसीद संख्या या वैकल्पिक नोट",
    gu: "UTR, રસીદ નં. અથવા વૈકલ્પિક નોંધ",
  },
  Upcoming: { hi: "आगामी", gu: "આગામી" },
  "Upcoming tour packages": { hi: "आगामी टूर पैकेज", gu: "આગામી ટૂર પેકેજ" },
  "Updates will appear here as bookings, cancellations, and tours are created.":
    {
      hi: "बुकिंग, रद्दीकरण और टूर बनने पर अपडेट यहाँ दिखाई देंगे।",
      gu: "બુકિંગ, રદીકરણ અને ટૂર બનતાં અપડેટ્સ અહીં દેખાશે.",
    },
  Value: { hi: "मूल्य", gu: "મૂલ્ય" },
  "Vehicle specifications & operational status": {
    hi: "वाहन विवरण और परिचालन स्थिति",
    gu: "વાહન વિગતો અને સંચાલન સ્થિતિ",
  },
  "View booking details": { hi: "बुकिंग विवरण देखें", gu: "બુકિંગ વિગતો જુઓ" },
  "View cancellation details": {
    hi: "रद्दीकरण विवरण देखें",
    gu: "રદીકરણ વિગતો જુઓ",
  },
  "View full tour page": {
    hi: "पूरा टूर पृष्ठ देखें",
    gu: "સંપૂર્ણ ટૂર પેજ જુઓ",
  },
  "View ticket": { hi: "टिकट देखें", gu: "ટિકિટ જુઓ" },
  "Which tour package?": { hi: "कौन सा टूर पैकेज?", gu: "કયું ટૂર પેકેજ?" },
  "Your next scheduled tour packages.": {
    hi: "आपके अगले निर्धारित टूर पैकेज।",
    gu: "તમારા આગામી નિયત ટૂર પેકેજ.",
  },
  "e.g. A-One Transport Pvt Ltd": {
    hi: "जैसे ए-वन ट्रांसपोर्ट प्रा. लि.",
    gu: "દા.ત. એ-વન ટ્રાન્સપોર્ટ પ્રા. લિ.",
  },
  "e.g. A-One Travel Lines": {
    hi: "जैसे ए-वन ट्रैवल लाइन्स",
    gu: "દા.ત. એ-વન ટ્રાવેલ લાઇન્સ",
  },
  "e.g. Central Terminal / Headquarters": {
    hi: "जैसे केंद्रीय टर्मिनल / मुख्यालय",
    gu: "દા.ત. સેન્ટ્રલ ટર્મિનલ / મુખ્ય મથક",
  },
  "e.g. HQ or MAIN": { hi: "जैसे HQ या MAIN", gu: "દા.ત. HQ અથવા MAIN" },
  "e.g. TRP-102": { hi: "जैसे TRP-102", gu: "દા.ત. TRP-102" },
  "allocated to these bookings": {
    hi: "इन बुकिंग के लिए आवंटित",
    gu: "આ બુકિંગ માટે ફાળવેલ",
  },
  booking: { hi: "बुकिंग", gu: "બુકિંગ" },
  fulfilled: { hi: "पूर्ण", gu: "પૂર્ણ" },
  requests: { hi: "अनुरोध", gu: "વિનંતીઓ" },
  "total booking": { hi: "कुल बुकिंग", gu: "કુલ બુકિંગ" },
  "total bookings": { hi: "कुल बुकिंग", gu: "કુલ બુકિંગ" },
  "tours created": { hi: "टूर बनाए गए", gu: "ટૂર બનાવ્યા" },
  "AC only": { hi: "केवल एसी", gu: "ફક્ત એસી" },
  "Active records": { hi: "सक्रिय रिकॉर्ड", gu: "સક્રિય રેકોર્ડ્સ" },
  "Activity:": { hi: "गतिविधि:", gu: "પ્રવૃત્તિ:" },
  "Add daily schedule stops to preview the journey here.": {
    hi: "यात्रा का पूर्वावलोकन देखने के लिए दैनिक अनुसूची के पड़ाव जोड़ें।",
    gu: "મુસાફરીનું પૂર્વાવલોકન જોવા માટે દૈનિક સમયપત્રકના સ્ટોપ ઉમેરો.",
  },
  "Add stops to your tour package to see the complete detailed sequence here.":
    {
      hi: "यहाँ पूरा क्रम देखने के लिए अपने टूर पैकेज में पड़ाव जोड़ें।",
      gu: "અહીં સંપૂર્ણ ક્રમ જોવા માટે તમારા ટૂર પેકેજમાં સ્ટોપ ઉમેરો.",
    },
  "Add the bus vehicle details (optional).": {
    hi: "बस वाहन का विवरण जोड़ें (वैकल्पिक)।",
    gu: "બસ વાહનની વિગતો ઉમેરો (વૈકલ્પિક).",
  },
  "Admin Email:": { hi: "एडमिन ईमेल:", gu: "એડમિન ઈમેઈલ:" },
  "Adult rate": { hi: "वयस्क किराया", gu: "પુખ્ત દર" },
  "All bus types": { hi: "सभी बस प्रकार", gu: "બધા બસ પ્રકારો" },
  "All durations": { hi: "सभी अवधियाँ", gu: "બધા સમયગાળા" },
  "All months": { hi: "सभी महीने", gu: "બધા મહિના" },
  "All packages": { hi: "सभी पैकेज", gu: "બધા પેકેજ" },
  "Allow booking discounts": {
    hi: "बुकिंग छूट की अनुमति दें",
    gu: "બુકિંગ ડિસ્કાઉન્ટની મંજૂરી આપો",
  },
  "Already paid on these bookings": {
    hi: "इन बुकिंग पर पहले ही भुगतान किया जा चुका है",
    gu: "આ બુકિંગ પર પહેલેથી ચુકવણી થઈ ગઈ છે",
  },
  "Amenities & photos": {
    hi: "सुविधाएं और तस्वीरें",
    gu: "સુવિધાઓ અને ફોટા",
  },
  "Amount paid": { hi: "भुगतान की गई राशि", gu: "ચૂકવેલ રકમ" },
  "Amount received (₹)": { hi: "प्राप्त राशि (₹)", gu: "મળેલ રકમ (₹)" },
  "Apply to": { hi: "लागू करें", gu: "લાગુ કરો" },
  "Assign bus & driver": {
    hi: "बस और ड्राइवर सौंपें",
    gu: "બસ અને ડ્રાઇવર સોંપો",
  },
  "Assigned branches": { hi: "सौंपी गई शाखाएं", gu: "સોંપેલ શાખાઓ" },
  "At least 8 characters": {
    hi: "कम से कम 8 अक्षर",
    gu: "ઓછામાં ઓછા 8 અક્ષરો",
  },
  Availability: { hi: "उपलब्धता", gu: "ઉપલબ્ધતા" },
  "Available seats only": { hi: "केवल उपलब्ध सीटें", gu: "ફક્ત ઉપલબ્ધ સીટો" },
  "Available to pay now": {
    hi: "अभी भुगतान के लिए उपलब्ध",
    gu: "અત્યારે ચૂકવવા માટે ઉપલબ્ધ",
  },
  "Back to agency": { hi: "एजेंसी पर वापस जाएं", gu: "એજન્સી પર પાછા જાઓ" },
  "Back to booking": { hi: "बुकिंग पर वापस जाएं", gu: "બુકિંગ પર પાછા જાઓ" },
  Balance: { hi: "शेष राशि", gu: "બાકી રકમ" },
  "Balance payment": { hi: "शेष भुगतान", gu: "બાકી ચુકવણી" },
  "Booked at": { hi: "बुकिंग समय", gu: "બુકિંગ સમય" },
  "Booked by": { hi: "किसने बुक किया", gu: "કોણે બુક કર્યું" },
  "Booking and journey": {
    hi: "बुकिंग और यात्रा",
    gu: "બુકિંગ અને મુસાફરી",
  },
  "Booking and tour": { hi: "बुकिंग और टूर", gu: "બુકિંગ અને ટૂર" },
  "Booking branch": { hi: "बुकिंग शाखा", gu: "બુકિંગ શાખા" },
  "Booking not available": {
    hi: "बुकिंग उपलब्ध नहीं है",
    gu: "બુકિંગ ઉપલબ્ધ નથી",
  },
  "Booking number": { hi: "बुकिंग नंबर", gu: "બુકિંગ નંબર" },
  "Brochure Text Preview": {
    hi: "ब्रोशर टेक्स्ट पूर्वावलोकन",
    gu: "બ્રોશર ટેક્સ્ટ પૂર્વાવલોકન",
  },
  "Bus Model": { hi: "बस मॉडल", gu: "બસ મોડેલ" },
  "Bus Type": { hi: "बस प्रकार", gu: "બસ પ્રકાર" },
  "Bus and driver": { hi: "बस और ड्राइवर", gu: "બસ અને ડ્રાઇવર" },
  "Bus comfort": { hi: "बस सुविधा", gu: "બસ આરામ" },
  "COPY EXISTING TOUR PACKAGE": {
    hi: "मौजूदा टूर पैकेज कॉपी करें",
    gu: "હાલનું ટૂર પેકેજ કોપી કરો",
  },
  "Cancel package": { hi: "पैकेज रद्द करें", gu: "પેકેજ રદ કરો" },
  "Cancel request": { hi: "अनुरोध रद्द करें", gu: "વિનંતી રદ કરો" },
  "Cancel this package?": {
    hi: "क्या यह पैकेज रद्द करें?",
    gu: "શું આ પેકેજ રદ કરવું છે?",
  },
  Cancellation: { hi: "रद्दीकरण", gu: "રદીકરણ" },
  "Cancellation fees": { hi: "रद्दीकरण शुल्क", gu: "રદ કરવાનો ચાર્જ" },
  "Cancelled at": { hi: "रद्द करने का समय", gu: "રદ કરવાનો સમય" },
  "Cancelled by": { hi: "किसने रद्द किया", gu: "કોણે રદ કર્યું" },
  "Cards view": { hi: "कार्ड दृश्य", gu: "કાર્ડ વ્યૂ" },
  "Category fare": { hi: "श्रेणी किराया", gu: "શ્રેણી ભાડું" },
  "Child rate": { hi: "बच्चों का किराया", gu: "બાળક દર" },
  "Choose a rule, then recalculate the payout.": {
    hi: "एक नियम चुनें, फिर भुगतान की पुनः गणना करें।",
    gu: "એક નિયમ પસંદ કરો, પછી ચૂકવણીની ફરી ગણતરી કરો.",
  },
  "Choose another billing interval or contact sales.": {
    hi: "अन्य बिलिंग अवधि चुनें या बिक्री टीम से संपर्क करें।",
    gu: "અન્ય બિલિંગ અવધિ પસંદ કરો અથવા સેલ્સ ટીમનો સંપર્ક કરો.",
  },
  "Choose dates on the calendar.": {
    hi: "कैलेंडर पर तिथियाँ चुनें।",
    gu: "કેલેન્ડર પર તારીખો પસંદ કરો.",
  },
  "Choose each detail in order.": {
    hi: "प्रत्येक विवरण क्रम से चुनें।",
    gu: "દરેક વિગત ક્રમમાં પસંદ કરો.",
  },
  "Choose primary branch": {
    hi: "मुख्य शाखा चुनें",
    gu: "મુખ્ય શાખા પસંદ કરો",
  },
  "Choose the branches, bus, and driver used for this trip.": {
    hi: "इस टूर के लिए शाखाएं, बस और ड्राइवर चुनें।",
    gu: "આ ટૂર માટે શાખાઓ, બસ અને ડ્રાઇવર પસંદ કરો.",
  },
  "City:": { hi: "शहर:", gu: "શહેર:" },
  "Climate Comfort": { hi: "एसी / नॉन-एसी सुविधा", gu: "એસી / નોન-એસી સગવડ" },
  "Coach / Capacity": { hi: "कोच / क्षमता", gu: "કોચ / ક્ષમતા" },
  "Coach Specifications": { hi: "कोच विवरण", gu: "કોચ વિગતો" },
  "Company:": { hi: "कंपनी:", gu: "કંપની:" },
  "Confirmed Booking": { hi: "पुष्ट बुकिंग", gu: "કન્ફર્મ બુકિંગ" },
  "Confirmed fare value": {
    hi: "पुष्ट किराया मूल्य",
    gu: "કન્ફર્મ ભાડા મૂલ્ય",
  },
  "Contact & location": { hi: "संपर्क और स्थान", gu: "સંપર્ક અને સ્થળ" },
  "Contact (PII Masked)": {
    hi: "संपर्क (गोपनीयता सुरक्षित)",
    gu: "સંપર્ક (ગોપનીયતા સુરક્ષિત)",
  },
  "Copied along with this tour package": {
    hi: "इस टूर पैकेज के साथ कॉपी किया गया",
    gu: "આ ટૂર પેકેજ સાથે કોપી કરેલ",
  },
  "Counter & Cash Ready": {
    hi: "काउंटर और नकद के लिए तैयार",
    gu: "કાઉન્ટર અને રોકડ માટે તૈયાર",
  },
  "Customer / lead passenger": {
    hi: "ग्राहक / मुख्य यात्री",
    gu: "ગ્રાહક / મુખ્ય મુસાફર",
  },
  "Customer Data Protected (PII Masked)": {
    hi: "ग्राहक डेटा सुरक्षित (PII गोपनीय)",
    gu: "ગ્રાહક ડેટા સુરક્ષિત (PII ગોપનીય)",
  },
  "Customer and passengers": {
    hi: "ग्राहक और यात्री",
    gu: "ગ્રાહક અને મુસાફરો",
  },
  "Customer phone": { hi: "ग्राहक का फ़ोन", gu: "ગ્રાહકનો ફોન" },
  "Deactivate Record": {
    hi: "रिकॉर्ड निष्क्रिय करें",
    gu: "રેકોર્ડ નિષ્ક્રિય કરો",
  },
  Default: { hi: "डिफ़ॉल्ट", gu: "ડિફોલ્ટ" },
  "Default roles": { hi: "डिफ़ॉल्ट भूमिकाएँ", gu: "ડિફોલ્ટ ભૂમિકાઓ" },
  "Deleted records": { hi: "हटाए गए रिकॉर्ड", gu: "કાઢી નાખેલા રેકોર્ડ્સ" },
  "Departure · IST": { hi: "प्रस्थान · IST", gu: "પ્રસ્થાન · IST" },
  "Discount Applied": { hi: "छूट लागू", gu: "ડિસ્કાઉન્ટ લાગુ" },
  Discounts: { hi: "छूट", gu: "ડિસ્કાઉન્ટ" },
  "Discounts (optional)": { hi: "छूट (वैकल्पिक)", gu: "ડિસ્કાઉન્ટ (વૈકલ્પિક)" },
  "Download & share": {
    hi: "डाउनलोड और साझा करें",
    gu: "ડાઉનલોડ અને શેર કરો",
  },
  "Duplicate tour package": {
    hi: "टूर पैकेज की प्रतिलिपि बनाएं",
    gu: "ટૂર પેકેજની નકલ બનાવો",
  },
  "Eligible refund remaining": {
    hi: "शेष पात्र रिफंड",
    gu: "બાકી પાત્ર રિફંડ",
  },
  Enlarge: { hi: "बड़ा करें", gu: "મોટું કરો" },
  "Enlarge full preview": {
    hi: "पूर्ण पूर्वावलोकन बड़ा करें",
    gu: "પૂર્ણ પૂર્વાવલોકન મોટું કરો",
  },
  "Exact date": { hi: "सटीक तिथि", gu: "ચોક્કસ તારીખ" },
  "FINANCE RECORD": { hi: "वित्त रिकॉर्ड", gu: "નાણાકીય રેકોર્ડ" },
  "Fare by traveller": {
    hi: "प्रति यात्री किराया",
    gu: "મુસાફર દીઠ ભાડું",
  },
  "Fare calculation": { hi: "किराया गणना", gu: "ભાડા ગણતરી" },
  "Fare categories": { hi: "किराया श्रेणियाँ", gu: "ભાડા શ્રેણીઓ" },
  "Fare category": { hi: "किराया श्रेणी", gu: "ભાડા શ્રેણી" },
  "Fetching your accessible branches...": {
    hi: "आपकी शाखाएं लोड हो रही हैं...",
    gu: "તમારી શાખાઓ લોડ થઈ રહી છે...",
  },
  "Fixed amount per seat": {
    hi: "प्रति सीट निश्चित राशि",
    gu: "સીટ દીઠ નિશ્ચિત રકમ",
  },
  "From origin (min)": { hi: "प्रारंभ से (मिनट)", gu: "મૂળ સ્થળેથી (મિનિટ)" },
  "GST / Taxes": { hi: "जीएसटी / कर", gu: "જીએસટી / કર" },
  "Gender / Age": { hi: "लिंग / आयु", gu: "જાતિ / ઉંમર" },
  History: { hi: "इतिहास", gu: "ઇતિહાસ" },
  Hotel: { hi: "होटल", gu: "હોટેલ" },
  "ID proof": { hi: "पहचान पत्र", gu: "ઓળખપત્ર" },
  "Isolated Tenant": { hi: "पृथक कार्यक्षेत्र", gu: "અલગ વર્કસ્પેસ" },
  "Keep the records together.": {
    hi: "रिकॉर्ड एक साथ रखें।",
    gu: "રેકોર્ડ્સ એકસાથે રાખો.",
  },
  "Ledger log": { hi: "बहीखाता लॉग", gu: "ખાતાવહી લોગ" },
  "Live prices": { hi: "लाइव मूल्य", gu: "લાઇવ કિંમતો" },
  "Live selection": { hi: "लाइव चयन", gu: "લાઇવ પસંદગી" },
  "Loading available tour packages…": {
    hi: "उपलब्ध टूर पैकेज लोड हो रहे हैं…",
    gu: "ઉપલબ્ધ ટૂર પેકેજ લોડ થઈ રહ્યા છે…",
  },
  "Loading complete details…": {
    hi: "पूर्ण विवरण लोड हो रहा है…",
    gu: "સંપૂર્ણ વિગતો લોડ થઈ રહી છે…",
  },
  "Loading tour packages…": {
    hi: "टूर पैकेज लोड हो रहे हैं…",
    gu: "ટૂર પેકેજ લોડ થઈ રહ્યા છે…",
  },
  "Loading tour statistics…": {
    hi: "टूर के आंकड़े लोड हो रहे हैं…",
    gu: "ટૂરના આંકડા લોડ થઈ રહ્યા છે…",
  },
  "Main Terminal:": { hi: "मुख्य टर्मिनल:", gu: "મુખ્ય ટર્મિનલ:" },
  "Manage branch staff & permissions": {
    hi: "शाखा कर्मचारी और अनुमतियाँ प्रबंधित करें",
    gu: "શાખા સ્ટાફ અને પરવાનગીઓ સંચાલિત કરો",
  },
  "Manual total amount": {
    hi: "मैनुअल कुल राशि",
    gu: "મેન્યુઅલ કુલ રકમ",
  },
  "Message Preview": { hi: "संदेश पूर्वावलोकन", gu: "સંદેશ પૂર્વાવલોકન" },
  Month: { hi: "महीना", gu: "મહિનો" },
  "Net Realized Revenue": {
    hi: "शुद्ध प्राप्त राजस्व",
    gu: "ચોખ્ખી પ્રાપ્ત આવક",
  },
  "New price": { hi: "नया मूल्य", gu: "નવી કિંમત" },
  "New tour packages will appear here once they are scheduled.": {
    hi: "निर्धारित होने पर नए टूर पैकेज यहाँ दिखाई देंगे।",
    gu: "નિયત થયા પછી નવા ટૂર પેકેજ અહીં દેખાશે.",
  },
  "Next: First branch": { hi: "अगला: पहली शाखा", gu: "આગળ: પ્રથમ શાખા" },
  "No active branches are assigned to your account yet.": {
    hi: "आपके खाते को अभी तक कोई सक्रिय शाखा नहीं सौंपी गई है।",
    gu: "તમારા એકાઉન્ટને હજુ સુધી કોઈ સક્રિય શાખા સોંપાઈ નથી.",
  },
  "No bookings yet for this departure.": {
    hi: "इस प्रस्थान के लिए अभी तक कोई बुकिंग नहीं है।",
    gu: "આ પ્રસ્થાન માટે હજુ સુધી કોઈ બુકિંગ નથી.",
  },
  "No daily schedule entries added yet.": {
    hi: "अभी तक कोई दैनिक अनुसूची प्रविष्टि नहीं जोड़ी गई है।",
    gu: "હજુ સુધી કોઈ દૈનિક સમયપત્રક નોંધ ઉમેરાઈ નથી.",
  },
  "No driver assigned": {
    hi: "कोई ड्राइवर नियुक्त नहीं है",
    gu: "કોઈ ડ્રાઇવર સોંપાયેલ નથી",
  },
  "No limit": { hi: "कोई सीमा नहीं", gu: "કોઈ મર્યાદા નથી" },
  "No matching tour packages": {
    hi: "कोई मेल खाने वाला टूर पैकेज नहीं",
    gu: "કોઈ મેળ ખાતું ટૂર પેકેજ નથી",
  },
  "No members in this role yet.": {
    hi: "इस भूमिका में अभी तक कोई सदस्य नहीं है।",
    gu: "આ ભૂમિકામાં હજુ સુધી કોઈ સભ્ય નથી.",
  },
  "No passenger details recorded.": {
    hi: "कोई यात्री विवरण दर्ज नहीं है।",
    gu: "કોઈ મુસાફર વિગતો નોંધાઈ નથી.",
  },
  "No payments recorded.": {
    hi: "कोई भुगतान दर्ज नहीं है।",
    gu: "કોઈ ચુકવણી નોંધાઈ નથી.",
  },
  "No refunds recorded.": {
    hi: "कोई रिफंड दर्ज नहीं है।",
    gu: "કોઈ રિફંડ નોંધાયું નથી.",
  },
  "No roles found": { hi: "कोई भूमिका नहीं मिली", gu: "કોઈ ભૂમિકા મળી નથી" },
  "No schedule stops yet": {
    hi: "अभी तक कोई अनुसूची पड़ाव नहीं",
    gu: "હજુ સુધી કોઈ સમયપત્રક સ્ટોપ નથી",
  },
  "No stops added yet": {
    hi: "अभी तक कोई पड़ाव नहीं जोड़ा गया",
    gu: "હજુ સુધી કોઈ સ્ટોપ ઉમેરાયો નથી",
  },
  "No team members found": {
    hi: "कोई टीम सदस्य नहीं मिला",
    gu: "કોઈ ટીમ સભ્ય મળ્યો નથી",
  },
  "No tour packages available right now": {
    hi: "अभी कोई टूर पैकेज उपलब्ध नहीं है",
    gu: "અત્યારે કોઈ ટૂર પેકેજ ઉપલબ્ધ નથી",
  },
  "No tour packages found": {
    hi: "कोई टूर पैकेज नहीं मिला",
    gu: "કોઈ ટૂર પેકેજ મળ્યું નથી",
  },
  "No tours scheduled.": {
    hi: "कोई टूर निर्धारित नहीं है।",
    gu: "કોઈ ટૂર નિયત નથી.",
  },
  "Non-AC only": { hi: "केवल नॉन-एसी", gu: "ફક્ત નોન-એસી" },
  "Open Workspace": { hi: "कार्यक्षेत्र खोलें", gu: "વર્કસ્પેસ ખોલો" },
  Origin: { hi: "प्रारंभ स्थान", gu: "મૂળ સ્થળ" },
  "Passenger Name": { hi: "यात्री का नाम", gu: "મુસાફરનું નામ" },
  "Password updated. Sign in with your new password.": {
    hi: "पासवर्ड बदल दिया गया है। अपने नए पासवर्ड से साइन इन करें।",
    gu: "પાસવર્ડ બદલાઈ ગયો છે. તમારા નવા પાસવર્ડથી સાઇન ઇન કરો.",
  },
  "Payment and refund summary": {
    hi: "भुगतान और रिफंड सारांश",
    gu: "ચુકવણી અને રિફંડ સારાંશ",
  },
  "Payment due": { hi: "बकाया भुगतान", gu: "બાકી ચુકવણી" },
  "Payment records": { hi: "भुगतान रिकॉर्ड", gu: "ચુકવણી રેકોર્ડ્સ" },
  "Percentage of fare": { hi: "किराये का प्रतिशत", gu: "ભાડાની ટકાવારી" },
  Period: { hi: "अवधि", gu: "સમયગાળો" },
  Photos: { hi: "तस्वीरें", gu: "ફોટા" },
  "Place:": { hi: "स्थान:", gu: "સ્થળ:" },
  Places: { hi: "स्थान", gu: "જગ્યાઓ" },
  "Plans are being prepared": {
    hi: "योजनाएं तैयार की जा रही हैं",
    gu: "યોજનાઓ તૈયાર થઈ રહી છે",
  },
  "Please arrive 15 minutes before departure": {
    hi: "कृपया प्रस्थान से 15 मिनट पहले पहुँचें",
    gu: "કૃપા કરીને પ્રસ્થાનના 15 મિનિટ પહેલાં પહોંચો",
  },
  "Price per person (₹)": {
    hi: "प्रति व्यक्ति मूल्य (₹)",
    gu: "વ્યક્તિ દીઠ કિંમત (₹)",
  },
  "Primary branch details": {
    hi: "मुख्य शाखा विवरण",
    gu: "મુખ્ય શાખા વિગતો",
  },
  "Public Shareable Brochure Link": {
    hi: "सार्वजनिक साझा करने योग्य ब्रोशर लिंक",
    gu: "જાહેર શેર કરી શકાય તેવી બ્રોશર લિંક",
  },
  "Public Shareable Customer Link": {
    hi: "सार्वजनिक साझा करने योग्य ग्राहक लिंक",
    gu: "જાહેર શેર કરી શકાય તેવી ગ્રાહક લિંક",
  },
  "REVIEW & SETTLE": { hi: "समीक्षा और निपटान", gu: "સમીક્ષા અને પતાવટ" },
  "Ready to upload": { hi: "अपलोड के लिए तैयार", gu: "અપલોડ માટે તૈયાર" },
  Received: { hi: "प्राप्त", gu: "પ્રાપ્ત" },
  "Record balance payment": {
    hi: "शेष भुगतान दर्ज करें",
    gu: "બાકી ચુકવણી નોંધો",
  },
  Records: { hi: "रिकॉर्ड", gu: "રેકોર્ડ્સ" },
  "Refund method": { hi: "रिफंड का तरीका", gu: "રિફંડની રીત" },
  "Refund records": { hi: "रिफंड रिकॉर्ड", gu: "રિફંડ રેકોર્ડ્સ" },
  "Refund to record": {
    hi: "दर्ज करने के लिए रिफंड",
    gu: "નોંધવા માટેનું રિફંડ",
  },
  "Remember me": { hi: "मुझे याद रखें", gu: "મને યાદ રાખો" },
  "Request and review": { hi: "अनुरोध और समीक्षा", gu: "વિનંતી અને સમીક્ષા" },
  "Request reason": { hi: "अनुरोध का कारण", gu: "વિનંતીનું કારણ" },
  "Request status": { hi: "अनुरोध की स्थिति", gu: "વિનંતીની સ્થિતિ" },
  "Requested at": { hi: "अनुरोध समय", gu: "વિનંતી સમય" },
  "Requested by": { hi: "अनुरोधकर्ता", gu: "વિનંતી કરનાર" },
  "Rest stop": { hi: "विश्राम पड़ाव", gu: "વિરામ સ્ટોપ" },
  "Review the selected items before confirming this action.": {
    hi: "इस कार्रवाई की पुष्टि करने से पहले चयनित आइटम की समीक्षा करें।",
    gu: "આ ક્રિયાની પુષ્ટિ કરતા પહેલા પસંદ કરેલી વસ્તુઓની સમીક્ષા કરો.",
  },
  "Reviewed at": { hi: "समीक्षा समय", gu: "સમીક્ષા સમય" },
  "Reviewed by": { hi: "समीक्षक", gu: "સમીક્ષક" },
  "Route stop": { hi: "रूट पड़ाव", gu: "રૂટ સ્ટોપ" },
  "SETTLEMENT RECORD": { hi: "निपटान रिकॉर्ड", gu: "પતાવટ રેકોર્ડ" },
  "Seat arrangement": { hi: "सीट व्यवस्था", gu: "સીટ ગોઠવણી" },
  "Select all branches": { hi: "सभी शाखाएं चुनें", gu: "બધી શાખાઓ પસંદ કરો" },
  "Select weekdays": {
    hi: "सप्ताह के दिन चुनें",
    gu: "અઠવાડિયાના દિવસો પસંદ કરો",
  },
  "Self (our fleet)": {
    hi: "स्वयं (हमारा बेड़ा)",
    gu: "પોતાનું (અમારો કાફલો)",
  },
  "Set commission": { hi: "कमीशन तय करें", gu: "કમિશન નક્કી કરો" },
  "Set day-specific times": {
    hi: "दिन-विशिष्ट समय तय करें",
    gu: "દિવસ મુજબ સમય નક્કી કરો",
  },
  "Settlement amount": { hi: "निपटान राशि", gu: "પતાવટ રકમ" },
  "Share & brochure": { hi: "साझा करें और ब्रोशर", gu: "શેર અને બ્રોશર" },
  "Single-tenant transport system": {
    hi: "एकल-टेनेंट परिवहन प्रणाली",
    gu: "સિંગલ-ટેનન્ટ પરિવહન સિસ્ટમ",
  },
  "Stop type": { hi: "पड़ाव प्रकार", gu: "સ્ટોપ પ્રકાર" },
  "Stops you add on the left will preview here in sequence.": {
    hi: "बाएं तरफ जोड़े गए पड़ाव यहाँ क्रम में दिखाई देंगे।",
    gu: "ડાબી બાજુ ઉમેરેલા સ્ટોપ્સ અહીં ક્રમમાં દેખાશે.",
  },
  "System Setup": { hi: "सिस्टम सेटअप", gu: "સિસ્ટમ સેટઅપ" },
  "TOUR ITINERARY PREVIEW": {
    hi: "टूर यात्रा कार्यक्रम पूर्वावलोकन",
    gu: "ટૂર પ્રવાસ કાર્યક્રમ પૂર્વાવલોકન",
  },
  "Table view": { hi: "तालिका दृश्य", gu: "ટેબલ વ્યૂ" },
  "Takes just 2 minutes": {
    hi: "केवल 2 मिनट लगते हैं",
    gu: "ફક્ત 2 મિનિટ લાગે છે",
  },
  "This bus has no other booking on this date": {
    hi: "इस तिथि पर इस बस की कोई अन्य बुकिंग नहीं है",
    gu: "આ તારીખે આ બસનું અન્ય કોઈ બુકિંગ નથી",
  },
  "To destination (min)": {
    hi: "गंतव्य तक (मिनट)",
    gu: "ગંતવ્ય સુધી (મિનિટ)",
  },
  "Total Paid": { hi: "कुल भुगतान", gu: "કુલ ચૂકવેલ" },
  "Total Seats": { hi: "कुल सीटें", gu: "કુલ સીટો" },
  "Total booking amount": {
    hi: "कुल बुकिंग राशि",
    gu: "કુલ બુકિંગ રકમ",
  },
  "Total commission": { hi: "कुल कमीशन", gu: "કુલ કમિશન" },
  "Total paid": { hi: "कुल भुगतान", gu: "કુલ ચૂકવેલ" },
  "Tour code": { hi: "टूर कोड", gu: "ટૂર કોડ" },
  "Tour destination": { hi: "टूर गंतव्य", gu: "ટૂર ગંતવ્ય" },
  "Tour package discounts": {
    hi: "टूर पैकेज छूट",
    gu: "ટૂર પેકેજ ડિસ્કાઉન્ટ",
  },
  "Tours from this branch": {
    hi: "इस शाखा से टूर",
    gu: "આ શાખામાંથી ટૂર",
  },
  "Travel Dates": { hi: "यात्रा तिथियाँ", gu: "મુસાફરી તારીખો" },
  "Trip Code": { hi: "टूर कोड", gu: "ટૂર કોડ" },
  "Trip Type": { hi: "टूर प्रकार", gu: "ટૂર પ્રકાર" },
  "Unlimited Scale": { hi: "असीमित विस्तार", gu: "અમર્યાદિત વિસ્તરણ" },
  "Unpaid balance (not collected)": {
    hi: "अवैतनिक शेष (वसूला नहीं गया)",
    gu: "બાકી રકમ (વસૂલ કરેલ નથી)",
  },
  "Upload logo (PNG/JPG) — optional": {
    hi: "लोगो अपलोड करें (PNG/JPG) — वैकल्पिक",
    gu: "લોગો અપલોડ કરો (PNG/JPG) — વૈકલ્પિક",
  },
  "Used for signing in": {
    hi: "साइन इन करने के लिए उपयोग किया जाता है",
    gu: "સાઇન ઇન કરવા માટે વપરાય છે",
  },
  "Vehicle & Coach Details": {
    hi: "वाहन और कोच विवरण",
    gu: "વાહન અને કોચ વિગતો",
  },
  "Vehicle Number": { hi: "वाहन नंबर", gu: "વાહન નંબર" },
  "Vehicle information": { hi: "वाहन जानकारी", gu: "વાહન માહિતી" },
  "View / download ticket": {
    hi: "टिकट देखें / डाउनलोड करें",
    gu: "ટિકિટ જુઓ / ડાઉનલોડ કરો",
  },
  "View booking": { hi: "बुकिंग देखें", gu: "બુકિંગ જુઓ" },
  "View bookings": { hi: "बुकिंग देखें", gu: "બુકિંગ જુઓ" },
  "View fare details": { hi: "किराया विवरण देखें", gu: "ભાડાની વિગતો જુઓ" },
  "View package": { hi: "पैकेज देखें", gu: "પેકેજ જુઓ" },
  "View passenger details": {
    hi: "यात्री विवरण देखें",
    gu: "મુસાફર વિગતો જુઓ",
  },
  "What happened": { hi: "क्या हुआ", gu: "શું થયું" },
  "Which dates": { hi: "कौन सी तिथियाँ", gu: "કઈ તારીખો" },
  active: { hi: "सक्रिय", gu: "સક્રિય" },
  bookings: { hi: "बुकिंग", gu: "બુકિંગ" },
  tour: { hi: "टूर", gu: "ટૂર" },
  tours: { hi: "टूर", gu: "ટૂર" },
  day: { hi: "दिन", gu: "દિવસ" },
  days: { hi: "दिन", gu: "દિવસ" },
  night: { hi: "रात", gu: "રાત" },
  nights: { hi: "रातें", gu: "રાતો" },
  left: { hi: "शेष", gu: "બાકી" },
  more: { hi: "और", gu: "વધુ" },
  record: { hi: "रिकॉर्ड", gu: "રેકોર્ડ" },
  records: { hi: "रिकॉर्ड", gu: "રેકોર્ડ્સ" },
  year: { hi: "वर्ष", gu: "વર્ષ" },
  years: { hi: "वर्ष", gu: "વર્ષ" },
  yrs: { hi: "वर्ष", gu: "વર્ષ" },
  minute: { hi: "मिनट", gu: "મિનિટ" },
  minutes: { hi: "मिनट", gu: "મિનિટ" },
  min: { hi: "मिनट", gu: "મિનિટ" },
  Showing: { hi: "दिखा रहे हैं", gu: "બતાવે છે" },
  of: { hi: "में से", gu: "માંથી" },
  "Today's sales": { hi: "आज की बिक्री", gu: "આજનું વેચાણ" },
  "Pending collection": { hi: "बकाया वसूली", gu: "બાકી વસૂલાત" },
  "Cancellation requests": { hi: "रद्दीकरण अनुरोध", gu: "રદ કરવાની વિનંતીઓ" },
  "Pending approval": { hi: "स्वीकृति लंबित", gu: "મંજૂરી બાકી" },
  "Confirmed value": { hi: "पुष्ट राशि", gu: "પુષ્ટ રકમ" },
  "Pending balance": { hi: "बकाया राशि", gu: "બાકી રકમ" },
  "New tour package": { hi: "नया टूर पैकेज", gu: "નવું ટૂર પેકેજ" },
  Tickets: { hi: "टिकट", gu: "ટિકિટ" },
  All: { hi: "सभी", gu: "બધુ" },
  Change: { hi: "बदलें", gu: "બદલો" },
  "All amounts": { hi: "सभी राशियाँ", gu: "બધી રકમ" },
  "All distances": { hi: "सभी दूरियाँ", gu: "બધું અંતર" },
  "All stops": { hi: "सभी स्टॉप", gu: "બધા સ્ટોપ" },
  "All methods": { hi: "सभी माध्यम", gu: "બધા માધ્યમ" },
  "Credit / Debit": { hi: "क्रेडिट / डेबिट", gu: "ક્રેડિટ / ડેબિટ" },
  "Credit only": { hi: "केवल क्रेडिट", gu: "ફક્ત ક્રેડિટ" },
  "Debit only": { hi: "केवल डेबिट", gu: "ફક્ત ડેબિટ" },
  "No refund": { hi: "कोई रिफंड नहीं", gu: "કોઈ રિફંડ નહીં" },
  "With refund": { hi: "रिफंड के साथ", gu: "રિફંડ સાથે" },
  "Employee name": { hi: "कर्मचारी का नाम", gu: "કર્મચારીનું નામ" },
  "Receipt / PDF language": {
    hi: "रसीद / पीडीएफ भाषा",
    gu: "રસીદ / પીડીએફ ભાષા",
  },
  "Continue to download": {
    hi: "डाउनलोड के लिए आगे बढ़ें",
    gu: "ડાઉનલોડ માટે આગળ વધો",
  },
  "Continue to print / download": {
    hi: "प्रिंट / डाउनलोड के लिए आगे बढ़ें",
    gu: "પ્રિન્ટ / ડાઉનલોડ માટે આગળ વધો",
  },
  "Upload authorized signature": {
    hi: "अधिकृत हस्ताक्षर अपलोड करें",
    gu: "અધિકૃત સહી અપલોડ કરો",
  },
  "Booking discounts": { hi: "बुकिंग छूट", gu: "બુકિંગ ડિસ્કાઉન્ટ" },
  "Couple discount": { hi: "कपल छूट", gu: "કપલ ડિસ્કાઉન્ટ" },
  "Group discount": { hi: "ग्रुप छूट", gu: "ગ્રુપ ડિસ્કાઉન્ટ" },
  "Child discount": { hi: "चाइल्ड छूट", gu: "ચાઇલ્ડ ડિસ્કાઉન્ટ" },
  "Senior discount": { hi: "सीनियर छूट", gu: "સિનિયર ડિસ્કાઉન્ટ" },
  "Custom discount": { hi: "कस्टम छूट", gu: "કસ્ટમ ડિસ્કાઉન્ટ" },
  "Per-seat": { hi: "प्रति सीट", gu: "સીટ દીઠ" },
  "Per-booking": { hi: "प्रति बुकिंग", gu: "બુકિંગ દીઠ" },
  Adults: { hi: "वयस्क", gu: "પુખ્ત વયના" },
  Children: { hi: "बच्चे", gu: "બાળકો" },
  "Full payment": { hi: "पूरा भुगतान", gu: "પૂર્ણ ચુકવણી" },
  "Partial now": { hi: "अभी आंशिक", gu: "અત્યારે આંશિક" },
  "Collect later": { hi: "बाद में वसूलें", gu: "પછી વસૂલો" },
  "Cancelled ticket": { hi: "रद्द टिकट", gu: "રદ ટિકિટ" },
  "In progress": { hi: "चालू है", gu: "ચાલુ છે" },
  Deleted: { hi: "हटाया गया", gu: "કાઢી નાખેલ" },
  "Deleting…": { hi: "हटा रहे हैं…", gu: "કાઢી રહ્યા છીએ…" },
  "Delete permanently": { hi: "स्थायी रूप से हटाएँ", gu: "કાયમી કાઢી નાખો" },
  "Delete record?": { hi: "रिकॉर्ड हटाएँ?", gu: "રેકોર્ડ કાઢી નાખવો છે?" },
  "Will move to Deleted": { hi: "हटाए गए में जाएगा", gu: "કાઢી નાખેલામાં જશે" },
  "Show fewer": { hi: "कम दिखाएँ", gu: "ઓછું બતાવો" },
  "Deleted records can be restored for six calendar months. Review linked records before continuing.":
    {
      hi: "हटाए गए रिकॉर्ड छह कैलेंडर महीनों तक पुनर्स्थापित किए जा सकते हैं। आगे बढ़ने से पहले जुड़े रिकॉर्ड की समीक्षा करें।",
      gu: "કાઢી નાખેલા રેકોર્ડ્સ છ કેલેન્ડર મહિના સુધી પુનઃસ્થાપિત કરી શકાય છે. આગળ વધતા પહેલા જોડાયેલા રેકોર્ડ્સની સમીક્ષા કરો.",
    },
  "Normal tour": { hi: "सामान्य टूर", gu: "સામાન્ય ટૂર" },
  "Tour type": { hi: "टूर प्रकार", gu: "ટૂર પ્રકાર" },
  "Tour package booking": { hi: "टूर पैकेज बुकिंग", gu: "ટૂર પેકેજ બુકિંગ" },
  "Day-wise plan": { hi: "दिन-वार योजना", gu: "દિવસ મુજબ આયોજન" },
  "Seat pricing": { hi: "सीट मूल्य निर्धारण", gu: "સીટ કિંમત" },
  "Seats not reserved": { hi: "सीटें आरक्षित नहीं", gu: "સીટો અનામત નથી" },
  "Seats not selected": { hi: "सीटें चयनित नहीं", gu: "સીટો પસંદ કરેલ નથી" },
  "Plan not selected": { hi: "योजना चयनित नहीं", gu: "યોજના પસંદ કરેલ નથી" },
  "Package missing": { hi: "पैकेज उपलब्ध नहीं", gu: "પેકેજ ઉપલબ્ધ નથી" },
  "Traveller details incomplete": {
    hi: "यात्री विवरण अधूरा है",
    gu: "મુસાફરની વિગતો અધૂરી છે",
  },
  "Start date": { hi: "प्रारंभ तिथि", gu: "શરૂઆતની તારીખ" },
  "Until date": { hi: "समाप्ति तिथि", gu: "અંતિમ તારીખ" },
  "Schedule dates": { hi: "शेड्यूल तिथियाँ", gu: "શેડ્યૂલ તારીખો" },
  "Schedule days": { hi: "शेड्यूल दिन", gu: "શેડ્યૂલ દિવસો" },
  "Generate tours": { hi: "टूर बनाएँ", gu: "ટૂર બનાવો" },
  "Generate recurring tours?": {
    hi: "आवर्ती टूर बनाएँ?",
    gu: "પુનરાવર્તિત ટૂર બનાવવી છે?",
  },
  "Create all available tours in the reviewed schedule. Existing tours will be skipped.":
    {
      hi: "समीक्षित शेड्यूल में सभी उपलब्ध टूर बनाएँ। मौजूदा टूर छोड़ दिए जाएँगे।",
      gu: "સમીક્ષા કરેલ શેડ્યૂલમાં બધા ઉપલબ્ધ ટૂર બનાવો. હાલના ટૂર છોડી દેવામાં આવશે.",
    },
  "No drivers are assigned to this operator.": {
    hi: "इस ऑपरेटर को कोई ड्राइवर असाइन नहीं है।",
    gu: "આ ઓપરેટરને કોઈ ડ્રાઇવર સોંપેલ નથી.",
  },
  "No drivers are assigned to your own fleet.": {
    hi: "आपके अपने बेड़े को कोई ड्राइवर असाइन नहीं है।",
    gu: "તમારા પોતાના કાફલાને કોઈ ડ્રાઇવર સોંપેલ નથી.",
  },
  "No tour package assigned": {
    hi: "कोई टूर पैकेज असाइन नहीं",
    gu: "કોઈ ટૂર પેકેજ સોંપેલ નથી",
  },
  "Upcoming packages and today": {
    hi: "आगामी पैकेज और आज",
    gu: "આગામી પેકેજ અને આજે",
  },
  "Manage tours": { hi: "टूर प्रबंधित करें", gu: "ટૂર મેનેજ કરો" },
  "Payments, refunds, and commissions": {
    hi: "भुगतान, रिफंड और कमीशन",
    gu: "ચુકવણીઓ, રિફંડ અને કમિશન",
  },
  "Accounts in one place": { hi: "सभी खाते एक जगह", gu: "બધા ખાતા એક જગ્યાએ" },
  "Workspace daily overview.": {
    hi: "कार्यक्षेत्र का दैनिक अवलोकन।",
    gu: "વર્કસ્પેસની દૈનિક ઝલક.",
  },
  "Agency-wide": { hi: "एजेंसी-व्यापी", gu: "એજન્સી-વ્યાપી" },
  "Current status": { hi: "वर्तमान स्थिति", gu: "વર્તમાન સ્થિતિ" },
  "Original request": { hi: "मूल अनुरोध", gu: "મૂળ વિનંતી" },
  "Operator attribution": { hi: "ऑपरेटर विवरण", gu: "ઓપરેટર વિગત" },
  "Save limit": { hi: "सीमा सहेजें", gu: "મર્યાદા સાચવો" },
  "Send code": { hi: "कोड भेजें", gu: "કોડ મોકલો" },
  "Two-factor verification code": {
    hi: "दो-कारक सत्यापन कोड",
    gu: "ટુ-ફેક્ટર વેરિફિકેશન કોડ",
  },
  "Download & share tickets": {
    hi: "टिकट डाउनलोड और साझा करें",
    gu: "ટિકિટ ડાઉનલોડ અને શેર કરો",
  },
  "Generate PDFs, send on WhatsApp": {
    hi: "पीडीएफ बनाएँ, व्हाट्सएप पर भेजें",
    gu: "પીડીએફ બનાવો, વોટ્સએપ પર મોકલો",
  },
  "Ticket print document": {
    hi: "टिकट प्रिंट दस्तावेज़",
    gu: "ટિકિટ પ્રિન્ટ દસ્તાવેજ",
  },
  "Ticketing and carriage": {
    hi: "टिकटिंग और परिवहन",
    gu: "ટિકિટિંગ અને પરિવહન",
  },
  "Tickets ready in just a few taps": {
    hi: "कुछ ही टैप में टिकट तैयार",
    gu: "થોડા જ ટેપમાં ટિકિટ તૈયાર",
  },
  "Back to bank": { hi: "बैंक पर वापस जाएँ", gu: "બેંક પર પાછા જાઓ" },
  "Add, edit, or arrange stops on this route. Stop changes save immediately.": {
    hi: "इस रूट पर स्टॉप जोड़ें, संपादित करें या व्यवस्थित करें। स्टॉप में बदलाव तुरंत सहेजे जाते हैं।",
    gu: "આ રૂટ પર સ્ટોપ ઉમેરો, સંપાદિત કરો અથવા ગોઠવો. સ્ટોપમાં ફેરફાર તરત જ સાચવવામાં આવે છે.",
  },
  "Distinct routes and service sectors operated by this bus.": {
    hi: "इस बस द्वारा संचालित विभिन्न रूट और सेवा क्षेत्र।",
    gu: "આ બસ દ્વારા સંચાલિત વિવિધ રૂટ અને સેવા ક્ષેત્રો.",
  },
  "Hardware and fleet configuration profile.": {
    hi: "हार्डवेयर और बेड़ा कॉन्फ़िगरेशन प्रोफ़ाइल।",
    gu: "હાર્ડવેર અને કાફલાની ગોઠવણી પ્રોફાઇલ.",
  },
  "Find a scheduled tour package and create a confirmed traveller booking.": {
    hi: "शेड्यूल किया गया टूर पैकेज खोजें और कन्फर्म यात्री बुकिंग बनाएँ।",
    gu: "શેડ્યૂલ કરેલ ટૂર પેકેજ શોધો અને કન્ફર્મ મુસાફર બુકિંગ બનાવો.",
  },
  "Review the tour package, travellers and current booking status.": {
    hi: "टूर पैकेज, यात्रियों और वर्तमान बुकिंग स्थिति की समीक्षा करें।",
    gu: "ટૂર પેકેજ, મુસાફરો અને વર્તમાન બુકિંગ સ્થિતિની સમીક્ષા કરો.",
  },
  "Cancellation and refund activity recorded for this tour.": {
    hi: "इस टूर के लिए दर्ज रद्दीकरण और रिफंड गतिविधि।",
    gu: "આ ટૂર માટે નોંધાયેલ રદ અને રિફંડ પ્રવૃત્તિ.",
  },
  "Platform wide view of agencies, teams, fleet, routes, and tours.": {
    hi: "एजेंसियों, टीमों, बेड़े, रूट और टूर का प्लेटफ़ॉर्म-व्यापी दृश्य।",
    gu: "એજન્સીઓ, ટીમો, કાફલા, રૂટ અને ટૂરનું પ્લેટફોર્મ-વ્યાપી દૃશ્ય.",
  },
  "Online signup is temporarily unavailable. Contact us to arrange a demo.": {
    hi: "ऑनलाइन साइनअप अस्थायी रूप से अनुपलब्ध है। डेमो के लिए हमसे संपर्क करें।",
    gu: "ઓનલાઇન સાઇનઅપ અસ્થાયી રૂપે અનુપલબ્ધ છે. ડેમો માટે અમારો સંપર્ક કરો.",
  },
  "New bus added": { hi: "नई बस जोड़ी गई", gu: "નવી બસ ઉમેરાઈ" },
  "New trip added": { hi: "नई यात्रा जोड़ी गई", gu: "નવી મુસાફરી ઉમેરાઈ" },
  "New tour package added": {
    hi: "नया टूर पैकेज जोड़ा गया",
    gu: "નવું ટૂર પેકેજ ઉમેરાયું",
  },
  "New customer added": {
    hi: "नया ग्राहक जोड़ा गया",
    gu: "નવો ગ્રાહક ઉમેરાયો",
  },
  "Booking confirmed": {
    hi: "बुकिंग की पुष्टि हुई",
    gu: "બુકિંગ કન્ફર્મ થયું",
  },
  "Booking cancellation confirmed": {
    hi: "बुकिंग रद्दीकरण की पुष्टि हुई",
    gu: "બુકિંગ રદ કરવાની પુષ્ટિ થઈ",
  },
  "Cancellation request needs your review": {
    hi: "रद्दीकरण अनुरोध की समीक्षा आवश्यक है",
    gu: "રદ કરવાની વિનંતીની સમીક્ષા જરૂરી છે",
  },
  "Cancellation request declined": {
    hi: "रद्दीकरण अनुरोध अस्वीकार किया गया",
    gu: "રદ કરવાની વિનંતી નામંજૂર થઈ",
  },
  "You're all caught up.": {
    hi: "आपने सभी सूचनाएँ देख ली हैं।",
    gu: "તમે બધી સૂચનાઓ જોઈ લીધી છે.",
  },
  "It will move to": { hi: "यह यहाँ जाएगा:", gu: "તે અહીં જશે:" },
  "Unable to export notifications.": {
    hi: "सूचनाएँ निर्यात करने में असमर्थ।",
    gu: "સૂચનાઓ એક્સપોર્ટ કરવામાં અસમર્થ.",
  },
  "Unable to mark all notifications as read.": {
    hi: "सभी सूचनाओं को पढ़ा हुआ चिह्नित करने में असमर्थ।",
    gu: "બધી સૂચનાઓને વાંચેલી ચિહ્નિત કરવામાં અસમર્થ.",
  },
  "Unable to mark notifications as read.": {
    hi: "सूचनाओं को पढ़ा हुआ चिह्नित करने में असमर्थ।",
    gu: "સૂચનાઓને વાંચેલી ચિહ્નિત કરવામાં અસમર્થ.",
  },
  "Unable to mark selected notifications read.": {
    hi: "चयनित सूचनाओं को पढ़ा हुआ चिह्नित करने में असमर्थ।",
    gu: "પસંદ કરેલી સૂચનાઓને વાંચેલી ચિહ્નિત કરવામાં અસમર્થ.",
  },
  "Unable to remove notification.": {
    hi: "सूचना हटाने में असमर्थ।",
    gu: "સૂચના કાઢી નાખવામાં અસમર્થ.",
  },
  "Unable to restore notification.": {
    hi: "सूचना पुनर्स्थापित करने में असमर्थ।",
    gu: "સૂચના પુનઃસ્થાપિત કરવામાં અસમર્થ.",
  },
  "Unable to restore selected notifications.": {
    hi: "चयनित सूचनाओं को पुनर्स्थापित करने में असमर्थ।",
    gu: "પસંદ કરેલી સૂચનાઓને પુનઃસ્થાપિત કરવામાં અસમર્થ.",
  },
} as const satisfies Record<string, { hi: string; gu: string }>;

export type TranslationKey = keyof typeof translations;

const DEVANAGARI_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
const GUJARATI_DIGITS = ["૦", "૧", "૨", "૩", "૪", "૫", "૬", "૭", "૮", "૯"];

export function localizeDigits(text: string, locale: Locale): string {
  if (locale === "en" || !/[0-9]/.test(text)) return text;
  const digits = locale === "hi" ? DEVANAGARI_DIGITS : GUJARATI_DIGITS;
  return text.replace(/[0-9]/g, (d) => digits[Number(d)] ?? d);
}

function lookupExact(locale: Locale, key: string): string | undefined {
  if (locale === "en") return undefined;
  const curated = translations[key as TranslationKey]?.[locale];
  const normalizedEnum =
    translations[key.toUpperCase().replaceAll(" ", "_") as TranslationKey]?.[
      locale
    ];
  const generated = generatedTranslations?.[key]?.[locale];
  return curated ?? normalizedEnum ?? generated;
}

const DYNAMIC_UNIT_WORDS =
  "buses|bus|active|seats|seat|drivers|driver|bookings|booking|customers|customer|travelers|traveler|travellers|traveller|tours|tour|days|day|nights|night|left|selected|more|records|record|years|year|yrs|minutes|minute|min";

function translateDynamicSegment(locale: Locale, segment: string): string {
  const exact = lookupExact(locale, segment);
  if (exact) return exact;

  // "<label> was added to your workspace."
  const addedToWorkspace = segment.match(
    /^(.+?)\s+was added to your workspace\.$/i,
  );
  if (addedToWorkspace) {
    return locale === "hi"
      ? `${addedToWorkspace[1]} आपके कार्यक्षेत्र में जोड़ा गया।`
      : `${addedToWorkspace[1]} તમારા વર્કસ્પેસમાં ઉમેરવામાં આવ્યું છે.`;
  }

  // "Booking confirmed for <PNR>."
  const bookingConfirmedFor = segment.match(
    /^Booking confirmed for\s+(.+?)\.$/i,
  );
  if (bookingConfirmedFor) {
    return locale === "hi"
      ? `${bookingConfirmedFor[1]} के लिए बुकिंग की पुष्टि हो गई।`
      : `${bookingConfirmedFor[1]} માટે બુકિંગ કન્ફર્મ થઈ ગયું છે.`;
  }

  // "Booking cancellation confirmed for <PNR>." (+ optional refund note)
  const bookingCancelledFor = segment.match(
    /^Booking cancellation confirmed for\s+([^.]+)\.(.*)$/i,
  );
  if (bookingCancelledFor) {
    const hasNote = bookingCancelledFor[2]?.trim().length > 0;
    if (locale === "hi") {
      return `${bookingCancelledFor[1]} के लिए बुकिंग रद्दीकरण की पुष्टि हो गई।${hasNote ? " रिफंड रिकॉर्ड के लिए बुकिंग खोलें; रिफंड रिकॉर्ड से ट्रांसफ़र शुरू नहीं होता।" : ""}`;
    }
    return `${bookingCancelledFor[1]} માટે બુકિંગ રદ કરવાની પુષ્ટિ થઈ ગઈ છે.${hasNote ? " રિફંડ રેકોર્ડ્સ માટે બુકિંગ ખોલો; રિફંડ રેકોર્ડથી ટ્રાન્સફર શરૂ થતું નથી." : ""}`;
  }

  // "Cancellation request declined for <PNR>."
  const cancelDeclinedFor = segment.match(
    /^Cancellation request declined for\s+(.+?)\.$/i,
  );
  if (cancelDeclinedFor) {
    return locale === "hi"
      ? `${cancelDeclinedFor[1]} के लिए रद्दीकरण अनुरोध अस्वीकार किया गया।`
      : `${cancelDeclinedFor[1]} માટે રદ કરવાની વિનંતી નામંજૂર થઈ છે.`;
  }

  // "A cancellation was requested for booking <PNR>. Open the booking to review it."
  const cancelRequestedFor = segment.match(
    /^A cancellation was requested for booking\s+([^.]+)\..*$/i,
  );
  if (cancelRequestedFor) {
    return locale === "hi"
      ? `बुकिंग ${cancelRequestedFor[1]} के लिए रद्दीकरण का अनुरोध किया गया है। समीक्षा करने के लिए बुकिंग खोलें।`
      : `બુકિંગ ${cancelRequestedFor[1]} માટે રદ કરવાની વિનંતી કરવામાં આવી છે. સમીક્ષા કરવા માટે બુકિંગ ખોલો.`;
  }

  // "Added by Rahul" -> "<Added by> Rahul"
  const addedBy = segment.match(/^Added by\s+(.+)$/i);
  if (addedBy) {
    return `${lookupExact(locale, "Added by") ?? "Added by"} ${addedBy[1]}`;
  }

  // "Selected: Standard" -> "<Selected>: Standard"
  const selectedPrefix = segment.match(/^Selected:\s*(.+)$/i);
  if (selectedPrefix) {
    return `${lookupExact(locale, "Selected") ?? "Selected"}: ${translateDynamicSegment(locale, selectedPrefix[1])}`;
  }

  // "Showing 1-3 of 3 records"
  const showingMatch = segment.match(
    /^Showing\s+([\d,]+)\s*[–-]\s*([\d,]+)\s+of\s+([\d,]+)\s+(records?)$/i,
  );
  if (showingMatch) {
    return `${lookupExact(locale, "Showing") ?? "Showing"} ${showingMatch[1]}–${showingMatch[2]} ${lookupExact(locale, "of") ?? "of"} ${showingMatch[3]} ${lookupExact(locale, showingMatch[4].toLowerCase()) ?? showingMatch[4]}`;
  }

  // "2 / 4 selected"
  const ratioSelected = segment.match(/^([\d,]+)\s*\/\s*([\d,]+)\s+selected$/i);
  if (ratioSelected) {
    return `${ratioSelected[1]} / ${ratioSelected[2]} ${lookupExact(locale, "selected") ?? "selected"}`;
  }

  // "<number> <unit>" (e.g. "3 buses", "40 seats", "2 active", "10 minutes")
  const numUnit = segment.match(
    new RegExp(`^([\\d,.]+)\\s+(${DYNAMIC_UNIT_WORDS})$`, "i"),
  );
  if (numUnit) {
    const unitKey = numUnit[2].toLowerCase();
    const mappedUnit =
      lookupExact(locale, unitKey) ??
      lookupExact(
        locale,
        unitKey === "travellers"
          ? "travelers"
          : unitKey === "traveller"
            ? "traveler"
            : unitKey,
      ) ??
      numUnit[2];
    return `${numUnit[1]} ${mappedUnit}`;
  }

  return segment;
}

export function translate(locale: Locale, key: string): string {
  if (locale === "en") return key;
  const exact = lookupExact(locale, key);
  if (exact) return localizeDigits(exact, locale);

  if (key.includes(" · ")) {
    const parts = key
      .split(" · ")
      .map((part) => translateDynamicSegment(locale, part.trim()));
    return localizeDigits(parts.join(" · "), locale);
  }

  return localizeDigits(translateDynamicSegment(locale, key), locale);
}

export function formatLocalizedDate(
  locale: Locale,
  value: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
) {
  const formatted = new Intl.DateTimeFormat(`${locale}-IN`, options).format(
    new Date(value),
  );
  return localizeDigits(formatted, locale);
}

export function formatLocalizedNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
) {
  const formatted = new Intl.NumberFormat(`${locale}-IN`, options).format(
    value,
  );
  return localizeDigits(formatted, locale);
}
