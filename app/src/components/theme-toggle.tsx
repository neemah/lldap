import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "cn";
import { useTheme } from "@/hooks/use-theme";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "Same as system", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className="inline-flex rounded-md border bg-card p-0.5">
      <legend className="sr-only">Theme</legend>
      {options.map(({ value, label, icon: Icon }) => (
        <label
          key={value}
          title={label}
          className={cn(
            "cursor-pointer rounded-sm p-1.5 text-muted-foreground hover:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
            theme === value && "bg-accent text-accent-foreground",
          )}
        >
          <input
            type="radio"
            name="theme"
            className="sr-only"
            checked={theme === value}
            onChange={() => setTheme(value)}
          />
          <Icon aria-hidden className="size-3.5" />
          <span className="sr-only">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
