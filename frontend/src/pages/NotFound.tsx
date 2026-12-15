import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Home } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-card p-6 sm:p-8 text-center space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-8 h-8 object-contain" />
          <span className="text-[#293F55] font-bold text-xl tracking-tight">IPES</span>
        </div>

        <div className="space-y-2">
          <p className="text-5xl sm:text-6xl font-bold tracking-tight text-primary">404</p>
          <h1 className="text-xl font-semibold text-foreground">Page not found</h1>
          <p className="text-sm text-muted-foreground">
            The page you requested doesn't exist or may have been moved.
          </p>
        </div>

        <Link to="/" className="block pt-1">
          <Button className="w-full h-12 text-base font-semibold bg-[#FCBD78] hover:bg-[#faa94f] text-[#293F55] gap-2">
            <Home className="w-4 h-4" />
            Return to Home
          </Button>
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
