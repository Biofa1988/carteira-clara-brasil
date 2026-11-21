import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/use-theme";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const light = theme === "light";
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={light ? "Usar tema escuro" : "Usar tema claro"} title={light ? "Tema escuro" : "Tema claro"}>
      {light ? <Moon /> : <Sun />}
    </Button>
  );
}
