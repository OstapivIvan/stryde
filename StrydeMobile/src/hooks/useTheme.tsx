import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {storage} from "../services/storage";
import {DARK_COLORS, LIGHT_COLORS, type ColorScheme} from "../constants";

const STORAGE_KEY = "app_theme";

interface ThemeContextValue {
  colors: ColorScheme;
  isDark: boolean;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: DARK_COLORS,
  isDark: true,
  toggle: () => {},
});

export function ThemeProvider({children}: {children: React.ReactNode}) {
  const [isDark, setIsDark] = useState(true); // default dark

  // Restore persisted preference on mount
  useEffect(() => {
    storage.getItemAsync(STORAGE_KEY).then((val) => {
      if (val !== null) setIsDark(val === "dark");
    });
  }, []);

  const toggle = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      storage.setItemAsync(STORAGE_KEY, next ? "dark" : "light");
      return next;
    });
  }, []);

  const value: ThemeContextValue = {
    colors: isDark ? DARK_COLORS : LIGHT_COLORS,
    isDark,
    toggle,
  };

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
