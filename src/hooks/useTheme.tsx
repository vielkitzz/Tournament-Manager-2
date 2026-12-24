import { createContext, useContext, ReactNode } from "react";

import { useSkin } from "@/hooks/useSkin";

type Theme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({ theme: "dark", toggleTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  // The skin is the only owner of the mode and document tokens.
  const { activeSkin, toggleTheme } = useSkin();
  const theme = activeSkin.base;

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
