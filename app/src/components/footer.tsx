const links = [
  ["GitHub", "https://github.com/neemah/lldap-modern"],
  ["Based on LLDAP", "https://github.com/lldap/lldap"],
  ["GNU GPL", "https://github.com/neemah/lldap-modern/blob/main/LICENSE"],
] as const;

export function Footer() {
  return (
    <footer className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span>lldap-modern {__APP_VERSION__}</span>
      {links.map(([label, href]) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          {label}
        </a>
      ))}
    </footer>
  );
}
