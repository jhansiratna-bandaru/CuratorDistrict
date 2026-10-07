import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export type ThemeName = "beige";

interface ThemeCtx {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  toggle: () => void;
}

// Beige aesthetic is the only theme available.
const DEFAULT_THEME: ThemeName = "beige";
const ORDER: ThemeName[] = ["beige"];

const Ctx = createContext<ThemeCtx>({ theme: DEFAULT_THEME, setTheme: () => {}, toggle: () => {} });

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    if (typeof window === "undefined") return DEFAULT_THEME;
    // Reset any previously saved violet/shopmy themes to beige.
    if (localStorage.getItem("nisilinks-theme-default") !== "beige-v1") {
      localStorage.setItem("nisilinks-theme-default", "beige-v1");
      localStorage.setItem("nisilinks-theme", DEFAULT_THEME);
      return DEFAULT_THEME;
    }
    const saved = localStorage.getItem("nisilinks-theme") as ThemeName | null;
    return saved && ORDER.includes(saved) ? saved : DEFAULT_THEME;
  });


  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("nisilinks-theme", theme);
  }, [theme]);

  const setTheme = (t: ThemeName) => setThemeState(t);
  const toggle = () => setThemeState((p) => ORDER[(ORDER.indexOf(p) + 1) % ORDER.length]);

  return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
};

export const useTheme = () => useContext(Ctx);
