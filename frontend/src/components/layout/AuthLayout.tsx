import { RouteLoading } from "@/components/RouteLoading";
import { lazy, Suspense, useState, useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useMediaQuery } from "@mantine/hooks";
import { cn } from "@/lib/utils";

const DotLottieReact = lazy(async () => {
  const [module, wasm] = await Promise.all([
    import("@lottiefiles/dotlottie-react"),
    import("@lottiefiles/dotlottie-web/dotlottie-player.wasm?url"),
  ]);
  module.setWasmUrl(wasm.default);
  return { default: module.DotLottieReact };
});

export default function AuthLayout() {
  const showAnimation = useMediaQuery("(min-width: 1024px)");
  const location = useLocation();
  const [currentOrg, setCurrentOrg] = useState(0);

  const organizations = [
    { logo: "/css-logo.svg", name: "Computer Students' Society" },
    { logo: "/ssg2-logo.svg", name: "CIT-U Supreme Student Government" },
  ];

  useEffect(() => {
    if (!showAnimation) return;
    const interval = setInterval(() => {
      setCurrentOrg((prev) => (prev + 1) % organizations.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [organizations.length, showAnimation]);

  const isRegister = location.pathname === "/register";

  return (
    <div className="min-h-[100dvh] lg:h-screen flex flex-col lg:flex-row font-sans text-[#293F55] lg:overflow-hidden bg-[#293F55] lg:bg-[#F8FAFC]">
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-up {
          animation: fadeUp 0.5s ease-out forwards;
          opacity: 0;
        }
        .delay-100 { animation-delay: 0.08s; }
        .delay-200 { animation-delay: 0.16s; }
        .delay-300 { animation-delay: 0.24s; }
      `}</style>

      {/* DESKTOP LEFT SIDE - BRANDING PANEL (>= 1024px) */}
      <div
        className="hidden lg:flex lg:w-5/12 relative overflow-hidden flex-col h-full"
        style={{ backgroundColor: "#293F55" }}
      >
        {/* Decorative Yellow Accent Sideline */}
        <div className="absolute left-0 top-0 bottom-0 w-2 bg-[#FCBD78] z-20 shadow-[0_0_15px_rgba(252,189,120,0.3)]" />

        {/* Top Content */}
        <div className="relative z-20 px-12 pt-12 pb-6">
          <div className="flex items-start gap-5 animate-fade-up delay-100 mb-6">
            <h1 className="text-3xl xl:text-4xl font-bold text-white leading-tight">
              <span className="text-[#FCBD78]">Individual Performance</span>
              <br />Evaluation System
            </h1>
          </div>

          <p className="text-blue-100/80 text-lg leading-relaxed max-w-sm animate-fade-up delay-200">
            Ensuring transparency and excellence in student governance through data-driven assessment.
          </p>
        </div>

        {/* Middle Content - Adaptive Lottie Animation */}
        <div className="flex-1 flex items-center justify-center min-h-0 pointer-events-none relative z-10 px-6">
          <div className="w-full h-full max-w-[600px] max-h-[600px]">
            {showAnimation && (
              <Suspense fallback={null}>
                <DotLottieReact
                  src="/assets/anim_getthingsdone.json"
                  loop
                  autoplay
                  aria-hidden
                  className="w-full h-full object-contain transition-opacity duration-700"
                  renderConfig={{
                    autoResize: true,
                  }}
                />
              </Suspense>
            )}
          </div>
        </div>

        {/* Bottom Content (Partners) */}
        <div className="relative z-20 px-12 pb-12 pt-6">
          <p className="text-[#FCBD78] text-xs font-bold uppercase tracking-wider mb-4">Authorized Partners</p>
          <div className="relative h-14">
            {organizations.map((org, index) => (
              <div
                key={index}
                className="flex items-center gap-4 absolute transition-all duration-700 ease-in-out w-full"
                style={{
                  opacity: index === currentOrg ? 1 : 0,
                  transform: index === currentOrg ? "translateY(0)" : "translateY(10px)",
                  pointerEvents: index === currentOrg ? "auto" : "none",
                }}
              >
                <div className="rounded-full flex items-center justify-center">
                  <img
                    src={org.logo}
                    alt=""
                    className="w-10 h-10 object-contain"
                    onError={(e) => (e.currentTarget.style.display = "none")}
                  />
                </div>
                <span className="text-white font-medium text-sm border-l-2 border-[#FCBD78] pl-3">
                  {org.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MOBILE & PORTRAIT TABLET BRANDED MASTHEAD (< 1024px) */}
      <div className="lg:hidden relative bg-[#293F55] text-white px-5 pt-6 pb-5 sm:px-8 sm:pt-8 sm:pb-7 shrink-0">
        <div className="absolute top-0 inset-x-0 h-1.5 bg-[#FCBD78]" />
        <div className="max-w-[480px] mx-auto">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-7 h-7 object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-white">IPES</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FCBD78]/20 text-[#FCBD78]">
                  CIT-U Portal
                </span>
              </div>
              <p className="text-xs sm:text-sm text-blue-100/80 leading-snug">
                Individual Performance Evaluation System
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDE / BRANDED PORTAL SHEET */}
      <div className="flex-1 flex flex-col sm:items-center sm:justify-center lg:h-full bg-white sm:bg-transparent lg:bg-[#F8FAFC] rounded-t-3xl sm:rounded-none px-5 pt-5 pb-8 sm:px-6 sm:py-6 lg:p-6 relative lg:overflow-y-auto shadow-2xl sm:shadow-none">
        {/* Top Left Logo for Desktop Right Pane */}
        <div className="hidden lg:flex absolute top-10 left-10 items-center gap-3 animate-fade-up">
          <img src="/ipes-logo-colored.svg" alt="IPES Logo" className="w-10 h-10 object-contain" />
          <span className="text-[#293F55] font-bold text-2xl tracking-tight">IPES</span>
        </div>

        <div className="w-full max-w-[460px] mx-auto sm:bg-white sm:rounded-2xl sm:shadow-xl sm:border sm:border-slate-100 sm:p-7 lg:max-w-[420px] lg:bg-transparent lg:rounded-none lg:shadow-none lg:border-none lg:p-0">
          {/* M3 Segmented Auth Switcher on Mobile & Portrait Tablet */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="lg:hidden grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80 mb-5"
          >
            <Link
              to="/login"
              role="tab"
              aria-selected={!isRegister}
              className={cn(
                "flex items-center justify-center min-h-[40px] rounded-lg text-sm font-semibold transition-all",
                !isRegister
                  ? "bg-white text-[#293F55] shadow-sm"
                  : "text-slate-600 hover:text-[#293F55]"
              )}
            >
              Sign In
            </Link>
            <Link
              to="/register"
              role="tab"
              aria-selected={isRegister}
              className={cn(
                "flex items-center justify-center min-h-[40px] rounded-lg text-sm font-semibold transition-all",
                isRegister
                  ? "bg-white text-[#293F55] shadow-sm"
                  : "text-slate-600 hover:text-[#293F55]"
              )}
            >
              Sign Up
            </Link>
          </div>

          <Suspense fallback={<RouteLoading />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
