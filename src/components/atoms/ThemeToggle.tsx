import { Moon, Sun } from "lucide-react";
import { Button } from '../ui/button';
import { useEffect, useState } from "react";
import { cn } from "../../lib/utils";

interface ThemeToggleProps {
  className?: string;
  /** Páginas estáticas sin provider (p. ej. /en/servicios/). Default: español. */
  locale?: "es" | "en";
}

const THEME_LABELS = {
  es: { dark: "Activar modo oscuro", light: "Activar modo claro" },
  en: { dark: "Switch to dark mode", light: "Switch to light mode" },
} as const;

export function ThemeToggle({ className, locale = "es" }: ThemeToggleProps) {
  const labels = THEME_LABELS[locale];
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    // Check for saved theme preference or default to light mode
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialTheme = savedTheme || (prefersDark ? "dark" : "light");
    
    setTheme(initialTheme);
    document.documentElement.classList.toggle("dark", initialTheme === "dark");
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
    document.documentElement.classList.toggle("dark", newTheme === "dark");
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={theme === "light" ? labels.dark : labels.light}
      className={cn("relative", className)}
    >
      <Sun className="h-5 w-5 rotate-0 scale-100 text-foreground transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-5 w-5 rotate-90 scale-0 text-foreground transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">
        {theme === "light" ? labels.dark : labels.light}
      </span>
    </Button>
  );
}
