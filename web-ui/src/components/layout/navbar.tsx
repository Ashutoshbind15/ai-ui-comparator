import { Link, useLocation } from "react-router";
import { cn } from "@/lib/utils";
import { ModeToggle } from "@/components/mode-toggle";

const Navbar = () => {
  const location = useLocation();
  const currentPath = location.pathname;

  const navItems = [
    { path: "/", label: "Home", compactLabel: "Home" },
    { path: "/requests", label: "New Evaluation", compactLabel: "New" },
    { path: "/runs", label: "Results", compactLabel: "Results" },
    { path: "/devtools", label: "Ports", compactLabel: "Ports" },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center px-2 sm:px-6">
        <Link
          to="/"
          className="mr-8 hidden text-sm font-bold tracking-tight text-primary sm:block"
        >
          AI UI Comparator
        </Link>
        <nav className="flex min-w-0 items-center gap-0.5 sm:gap-1">
          {navItems.map((item) => {
            const active =
              item.path === "/runs"
                ? currentPath === "/runs" || currentPath.startsWith("/runs/")
                : currentPath === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "rounded-md px-2 py-1.5 text-sm font-medium transition-colors sm:px-3",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                <span className="sm:hidden">{item.compactLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <ModeToggle />
        </div>
      </div>
    </header>
  );
};

export default Navbar;
