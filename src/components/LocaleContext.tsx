"use client";

import React, { createContext, useContext, useState } from "react";

export type Locale = "en" | "bn";

const DICTIONARY = {
  en: {
    navHome: "Home",
    navTrainInfo: "Train Information",
    navVerify: "Verify Ticket",
    navContact: "Contact Us",
    navHistory: "Purchase History",
    navLogin: "Login",
    navRegister: "Register",
    navLogout: "Sign Out",
    searchBtn: "SEARCH TRAINS",
  },
  bn: {
    navHome: "হোম",
    navTrainInfo: "ট্রেনের তথ্য",
    navVerify: "টিকিট যাচাই",
    navContact: "যোগাযোগ",
    navHistory: "ক্রয় ইতিহাস",
    navLogin: "লগইন",
    navRegister: "নিবন্ধন",
    navLogout: "লগআউট",
    searchBtn: "SEARCH TRAINS",
  },
} as const;

interface LocaleContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (typeof DICTIONARY)[Locale];
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => undefined,
  t: DICTIONARY.en,
});

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>("en");
  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: DICTIONARY[locale] }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
