import { Link, useLocation } from "react-router";
import { cn } from "@/lib/utils";
import { ModeToggle } from "@/components/mode-toggle";

const Navbar = () => {
  const location = useLocation();
  const currentPath = location.pathname;

  const navItems = [
    { path: "/", label: "Home" },
    { path: "/requests", label: "New Evaluation" },
    { path: "/runs", label: "Results" },
    { path: "/devtools", label: "Ports" },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-14 items-center px-6 max-w-screen-2xl">
        <Link
          to="/"
          className="mr-8 text-sm font-bold tracking-tight text-primary"
        >
          AI UI Comparator
        </Link>
        <nav className="flex items-center gap-1">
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
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                {item.label}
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
