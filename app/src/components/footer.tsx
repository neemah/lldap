const links = [
  ["GitHub", "https://github.com/lldap/lldap"],
  ["Discord", "https://discord.gg/h5PEdRMNyP"],
  ["Twitter", "https://twitter.com/nitnelave1"],
  ["GNU GPL", "https://github.com/lldap/lldap/blob/main/LICENSE"],
] as const;

export function Footer() {
  return (
    <footer className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span>LLDAP {__APP_VERSION__}</span>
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
