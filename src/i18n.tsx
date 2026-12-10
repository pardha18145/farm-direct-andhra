// EN / TE language support for FarmNest.
//
// Telugu is the default (the app is Telugu-first). The EN/TE toggle in
// the top area switches the WHOLE interface — labels, buttons,
// placeholders, bottom navigation, farm cards, crop pills and the add
// form — and the choice is remembered in localStorage for the next
// visit. All Telugu strings live next to their English counterparts at
// each call site via the `L(te, en)` helper, so the correct Telugu copy
// (written by hand, never machine-garbled) stays the source text.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "te" | "en";

const STORAGE_KEY = "farm-direct-andhra-lang";

/**
 * Module-level mirror of the current language, for non-React code
 * (supabaseApi.ts error messages) that still needs to speak the user's
 * language. The provider keeps it in sync.
 */
let currentLang: Lang = "te";

export function getCurrentLang(): Lang {
  return currentLang;
}

function readStoredLang(): Lang {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === "en" || v === "te") return v;
  } catch {
    /* storage unavailable (private mode etc.) — default Telugu */
  }
  return "te";
}

interface LangContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Pick the string for the current language: L(telugu, english). */
  L: (te: string, en: string) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: "te",
  setLang: () => {},
  L: (te) => te,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const initial = readStoredLang();
    currentLang = initial;
    return initial;
  });

  const setLang = useCallback((next: Lang) => {
    currentLang = next;
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* choice just won't persist */
    }
  }, []);

  useEffect(() => {
    currentLang = lang;
    document.documentElement.lang = lang === "te" ? "te" : "en";
  }, [lang]);

  const L = useCallback(
    (te: string, en: string) => (lang === "te" ? te : en),
    [lang],
  );

  return (
    <LangContext.Provider value={{ lang, setLang, L }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}

/**
 * The TE / EN toggle: a small segmented pill (TE | EN) placed in the
 * top area of every screen, next to the search bar / header — never
 * hidden in a menu. Telugu comes first: the TE side is on the left,
 * EN on the right. The active side is deep green; tapping the other
 * side switches the whole interface and remembers the choice.
 */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, L } = useLang();
  const seg = (value: Lang, label: string, aria: string) => (
    <button
      type="button"
      onClick={() => setLang(value)}
      aria-pressed={lang === value}
      aria-label={aria}
      className={`flex min-h-[2rem] items-center rounded-full px-3 py-1 text-[13px] font-extrabold leading-none transition-colors ${
        lang === value
          ? "bg-[#14532d] text-white shadow-sm"
          : "text-[#14532d]"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div
      role="group"
      aria-label={L("భాష: తెలుగు / English", "Language: English / Telugu")}
      className={`flex items-center gap-0.5 rounded-full bg-white p-1 shadow-[0_8px_20px_rgb(0_0_0/0.22)] ring-1 ring-black/10 ${className ?? ""}`}
    >
      {seg("te", "TE", "తెలుగులోకి మార్చండి (Telugu)")}
      {seg("en", "EN", "Switch to English")}
    </div>
  );
}
