import React, { createContext, useContext, useState } from "react";

export type LanguageCode = "kn" | "en" | "hi";

const TRANSLATIONS: Record<LanguageCode, Record<string, string>> = {
  en: {
    brandSubtitle: "Every Friend Has a Story. Every Story Makes Headlines.",
    primaryTagline: "ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!",
    secondaryTagline: "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
    watchLive: "WATCH LIVE",
    submitNews: "Submit News",
    signIn: "Sign In",
    joinNewsroom: "Join Newsroom",
    breakingLabel: "BREAKING NEWS",
    navHome: "Home",
    navBreaking: "Breaking News",
    navLatest: "Latest News",
    navCampus: "Campus News",
    navInvestigation: "Investigation",
    navSports: "Sports",
    navEntertainment: "Entertainment",
    navSpecial: "Special Reports",
    navDebate: "Debate",
    navTechnology: "Technology",
    navVideos: "Videos",
    navLive: "Live TV",
    navArchive: "Friendship News Archive",
    navAbout: "About Us",
    navContact: "Contact",
    topHeadlines: "TOP HEADLINES",
    latestNews: "LATEST NEWS",
    videoNewsroom: "SOCH TAK VIDEO DESK",
    trendingNow: "TRENDING ON SOCH TAK",
    deptHighlights: "NEWS DEPARTMENTS",
    specialReportsTitle: "SOCH TAK SPECIAL REPORTS",
    pollTitle: "NEWSROOM POLL",
    watchReport: "Watch Report",
    readFullStory: "Read Full Story",
    fictionalBadge: "FICTIONAL COMEDY",
    searchPlaceholder: "Search headlines, articles, or friends...",
    archiveTitle: "SOCH TAK – FRIENDSHIP NEWS ARCHIVE",
    archiveHeadline: "EVERY FRIEND HAS A STORY. EVERY STORY MAKES HEADLINES.",
    broadcastComingSoon: "Broadcast recording coming soon.",
  },
  kn: {
    brandSubtitle: "ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
    primaryTagline: "ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!",
    secondaryTagline: "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
    watchLive: "ನೇರ ಪ್ರಸಾರ",
    submitNews: "ಸುದ್ದಿ ಕಳುಹಿಸಿ",
    signIn: "ಲಾಗಿನ್",
    joinNewsroom: "ಸುದ್ದಿಮನೆ ಸೇರಿ",
    breakingLabel: "ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ",
    navHome: "ಮುಖಪುಟ",
    navBreaking: "ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ",
    navLatest: "ಇತ್ತೀಚಿನ ಸುದ್ದಿ",
    navCampus: "ಕ್ಯಾಂಪಸ್ ಸುದ್ದಿ",
    navInvestigation: "ತನಿಖೆ",
    navSports: "ಕ್ರೀಡೆ",
    navEntertainment: "ಮನರಂಜನೆ",
    navSpecial: "ವಿಶೇಷ ವರದಿ",
    navDebate: "ಚರ್ಚೆ",
    navTechnology: "ತಂತ್ರಜ್ಞಾನ",
    navVideos: "ವಿಡಿಯೋಗಳು",
    navLive: "ನೇರ ಪ್ರಸಾರ",
    navArchive: "ಸ್ನೇಹಿತರ ಸುದ್ದಿ ಸಂಗ್ರಹ",
    navAbout: "ನಮ್ಮ ಬಗ್ಗೆ",
    navContact: "ಸಂಪರ್ಕಿಸಿ",
    topHeadlines: "ಪ್ರಮುಖ ಸುದ್ದಿಗಳು",
    latestNews: "ಇತ್ತೀಚಿನ ಸುದ್ದಿ",
    videoNewsroom: "SOCH TAK ವಿಡಿಯೋ ಡೆಸ್ಕ್",
    trendingNow: "ಟ್ರೆಂಡಿಂಗ್ ಸುದ್ದಿಗಳು",
    deptHighlights: "ಸುದ್ದಿ ವಿಭಾಗಗಳು",
    specialReportsTitle: "SOCH TAK ವಿಶೇಷ ವರದಿ",
    pollTitle: "ಜನಮತ ಸಂಗ್ರಹ",
    watchReport: "ವರದಿ ವೀಕ್ಷಿಸಿ",
    readFullStory: "ಪೂರ್ಣ ಸುದ್ದಿ ಓದಿ",
    fictionalBadge: "ಕಲ್ಪಿತ ಹಾಸ್ಯ ವರದಿ",
    searchPlaceholder: "ಸುದ್ದಿ, ಶೀರ್ಷಿಕೆ ಅಥವಾ ಸ್ನೇಹಿತರ ಹೆಸರು ಹುಡುಕಿ...",
    archiveTitle: "SOCH TAK – ಸ್ನೇಹಿತರ ಸುದ್ದಿ ಸಂಗ್ರಹ",
    archiveHeadline: "ಪ್ರತಿ ಸ್ನೇಹಿತನಿಗೂ ಒಂದು ಕಥೆ ಇದೆ. ಪ್ರತಿ ಕಥೆಯೂ ಹೆಡ್‌ಲೈನ್ ಆಗುತ್ತದೆ.",
    broadcastComingSoon: "ಪ್ರಸಾರ ವಿಡಿಯೋ ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿದೆ.",
  },
  hi: {
    brandSubtitle: "Every Friend Has a Story. Every Story Makes Headlines.",
    primaryTagline: "दोस्तों की खबरों का नया मंच!",
    secondaryTagline: "आपकी खबर, हमारी रिपोर्ट!",
    watchLive: "लाइव देखें",
    submitNews: "खबर भेजें",
    signIn: "लॉगिन",
    joinNewsroom: "न्यूज़रूम से जुड़ें",
    breakingLabel: "ब्रेकिंग न्यूज़",
    navHome: "होम",
    navBreaking: "ब्रेकिंग न्यूज़",
    navLatest: "ताज़ा खबरें",
    navCampus: "कैंपस न्यूज़",
    navInvestigation: "जांच रिपोर्ट",
    navSports: "खेल",
    navEntertainment: "मनोरंजन",
    navSpecial: "स्पेशल रिपोर्ट",
    navDebate: "बहस",
    navTechnology: "टेक्नोलॉजी",
    navVideos: "वीडियो",
    navLive: "लाइव टीवी",
    navArchive: "फ्रेंडशिप न्यूज़ आर्काइव",
    navAbout: "हमारे बारे में",
    navContact: "संपर्क करें",
    topHeadlines: "प्रमुख सुर्खियाँ",
    latestNews: "ताज़ा खबरें",
    videoNewsroom: "SOCH TAK वीडियो डेस्क",
    trendingNow: "ट्रेंडिंग खबरें",
    deptHighlights: "समाचार विभाग",
    specialReportsTitle: "SOCH TAK स्पेशल रिपोर्ट",
    pollTitle: "न्यूज़रूम पोल",
    watchReport: "रिपोर्ट देखें",
    readFullStory: "पूरी खबर पढ़ें",
    fictionalBadge: "काल्पनिक कॉमेडी",
    searchPlaceholder: "खबर, शीर्षक या दोस्त का नाम खोजें...",
    archiveTitle: "SOCH TAK – फ्रेंडशिप न्यूज़ आर्काइव",
    archiveHeadline: "हर दोस्त की एक कहानी है। हर कहानी सुर्खियाँ बनती है।",
    broadcastComingSoon: "ब्रॉडकास्ट रिकॉर्डिंग जल्द आ रही है।",
  },
};

interface LanguageContextValue {
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem("sochtak_lang");
    return saved === "kn" || saved === "hi" || saved === "en" ? saved : "en";
  });

  const setLang = (next: LanguageCode) => {
    localStorage.setItem("sochtak_lang", next);
    setLangState(next);
  };

  const t = (key: string) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>;
};

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
