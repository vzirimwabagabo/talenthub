import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BriefcaseBusiness,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  X,
  Bookmark,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn, initials } from "@/lib/format";
import { Button } from "@/components/ui";

function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span
        className={cn(
          "grid h-9 w-9 place-items-center rounded-xl shadow-sm",
          light ? "bg-white/10 text-white ring-1 ring-white/20" : "bg-brand-600 text-white"
        )}
      >
        <BriefcaseBusiness className="h-5 w-5" />
      </span>
      <span
        className={cn(
          "font-display text-xl font-extrabold tracking-tight",
          light ? "text-white" : "text-ink"
        )}
      >
        TalentHub<span className="text-peach-400">.</span>
      </span>
    </Link>
  );
}

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    "rounded-lg px-3 py-2 text-sm font-medium transition",
    isActive
      ? "bg-white/15 text-white"
      : "text-white/80 hover:bg-white/10 hover:text-white"
  );
}

function mobileNavClass({ isActive }: { isActive: boolean }) {
  return cn(
    "rounded-lg px-3 py-2 text-sm font-medium transition",
    isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-ink"
  );
}

export default function Layout() {
  const { user, loading, logout, isAdmin } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  const search = new URLSearchParams(location.search);
  const isRwandaTab = location.pathname === "/jobs" && search.get("country") === "Rwanda";
  const isRemoteTab = location.pathname === "/jobs" && search.get("workMode") === "remote";
  const isAllJobsTab = location.pathname === "/jobs" && !isRwandaTab && !isRemoteTab;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-peach-400 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-brand-900 focus:shadow-lg"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-gradient-to-r from-[#17373D] via-[#1E464E] to-[#23535B] shadow-md backdrop-blur">
        <div className="mx-auto flex h-[72px] w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          <div className="shrink-0">
            <Brand light />
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-1.5 md:flex">
            <Link
              to="/jobs"
              className={navClass({ isActive: isAllJobsTab })}
            >
              <span className="whitespace-nowrap">Browse Jobs</span>
            </Link>
            <Link
              to="/jobs?country=Rwanda&sort=rwanda"
              className={navClass({ isActive: isRwandaTab })}
            >
              <span className="whitespace-nowrap">Rwanda &amp; Local</span>
            </Link>
            <Link
              to="/jobs?workMode=remote"
              className={navClass({ isActive: isRemoteTab })}
            >
              <span className="whitespace-nowrap">Remote</span>
            </Link>
            <NavLink to="/resources" className={navClass}>
              <span className="whitespace-nowrap">Resources</span>
            </NavLink>
            {!user && (
              <NavLink to="/admin" className={navClass}>
                <span className="whitespace-nowrap">Admin sign in</span>
              </NavLink>
            )}
            {user && (
              <NavLink to="/dashboard" className={navClass}>
                <span className="whitespace-nowrap">Dashboard</span>
              </NavLink>
            )}
            {user && (
              <NavLink to="/saved" className={navClass}>
                <span className="whitespace-nowrap">Saved</span>
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navClass}>
                <span className="whitespace-nowrap">Admin</span>
              </NavLink>
            )}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {loading ? (
              <div className="h-9 w-24 animate-pulse rounded-full bg-white/15" />
            ) : user ? (
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/15"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-peach-400 text-xs font-bold text-brand-900">
                    {initials(user.name)}
                  </span>
                  <span className="max-w-[9rem] truncate">{user.name.split(" ")[0]}</span>
                  <ChevronDown className="h-4 w-4 text-white/70" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-brand-900/10">
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                    </div>
                    <div className="my-1 h-px bg-slate-100" />
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-800"
                    >
                      <LayoutDashboard className="h-4 w-4" /> Dashboard
                    </Link>
                    <Link
                      to="/profile"
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-800"
                    >
                      <UserRound className="h-4 w-4" /> Profile
                    </Link>
                    <Link
                      to="/saved"
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-800"
                    >
                      <Bookmark className="h-4 w-4" /> Saved jobs
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand-800"
                      >
                        <ShieldCheck className="h-4 w-4" /> Admin
                      </Link>
                    )}
                    <div className="my-1 h-px bg-slate-100" />
                    <button
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  onClick={() => navigate("/login")}
                  className="px-3 py-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline"
                >
                  Login
                </button>
                <Button
                  variant="peach"
                  size="sm"
                  className="rounded-full px-5 font-bold"
                  onClick={() => navigate("/register")}
                >
                  Get Started
                </Button>
              </>
            )}
          </div>

          <button
            className="rounded-lg p-2 text-white/90 hover:bg-white/10 md:hidden"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-1">
              <NavLink to="/jobs" className={mobileNavClass}>
                Browse Jobs
              </NavLink>
              <Link
                to="/jobs?country=Rwanda&sort=rwanda"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-ink"
              >
                Rwanda &amp; Local
              </Link>
              <Link
                to="/jobs?workMode=remote"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-ink"
              >
                Remote
              </Link>
              <NavLink to="/resources" className={mobileNavClass}>Work &amp; support resources</NavLink>
              {!user && <NavLink to="/admin" className={mobileNavClass}>Admin sign in</NavLink>}
              {user && (
                <NavLink to="/dashboard" className={mobileNavClass}>
                  My Applications
                </NavLink>
              )}
              {user && (
                <NavLink to="/saved" className={mobileNavClass}>
                  Saved Jobs
                </NavLink>
              )}
              {user && (
                <NavLink to="/profile" className={mobileNavClass}>
                  Profile
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={mobileNavClass}>
                  Admin
                </NavLink>
              )}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {user ? (
                <Button variant="secondary" onClick={handleLogout}>
                  Sign out
                </Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => navigate("/login")}>
                    Login
                  </Button>
                  <Button variant="peach" onClick={() => navigate("/register")}>
                    Get Started
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="mt-20 w-full border-t border-white/10 bg-gradient-to-br from-[#17373D] via-[#1E464E] to-[#112A2F] text-white">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.1fr]">
            <div className="space-y-3">
              <Brand light />
              <p className="max-w-xs text-sm leading-relaxed text-white/75">
                Helping refugees and displaced professionals find current job listings and trusted work guidance.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-peach-300">
                Explore Roles
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-white/80">
                <li>
                  <Link to="/jobs" className="transition hover:text-white">
                    All open roles
                  </Link>
                </li>
                <li>
                  <Link to="/jobs?country=Rwanda&sort=rwanda" className="transition hover:text-white">
                    Rwanda &amp; local
                  </Link>
                </li>
                <li>
                  <Link to="/jobs?workMode=remote" className="transition hover:text-white">
                    Remote worldwide
                  </Link>
                </li>
                <li>
                  <Link to="/jobs?workMode=hybrid" className="transition hover:text-white">
                    Hybrid roles
                  </Link>
                </li>
                <li>
                  <Link to="/jobs?eligibility=NGO+%26+Humanitarian" className="transition hover:text-white">
                    NGO &amp; humanitarian
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-peach-300">
                Candidate Tools
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-white/80">
                <li>
                  <Link to="/profile" className="transition hover:text-white">
                    Built-in CV builder
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="transition hover:text-white">
                    Applications &amp; alerts
                  </Link>
                </li>
                <li>
                  <Link to="/saved" className="transition hover:text-white">
                    Saved roles
                  </Link>
                </li>
                {!user && (
                  <li>
                    <Link to="/register" className="transition hover:text-white">
                      Create free account
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-peach-300">
                Job sources
              </h3>
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-white/75">
                <li>MIFOTRA</li>
                <li>Job in Rwanda</li>
                <li>Save the Children</li>
                <li>Remotive</li>
                <li>Jobicy</li>
                <li>Arbeitnow</li>
                <li>RemoteOK</li>
                <li>Himalayas</li>
                <li>WeWorkRemotely</li>
                <li>Working Nomads</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/60 sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} TalentHub. Free for all candidates.</p>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/privacy" className="underline underline-offset-2 hover:text-white">Privacy</Link>
              {!user && <Link to="/admin" className="underline underline-offset-2 hover:text-white">Admin sign in</Link>}
              <span>Check each listing’s source, eligibility, and deadline before applying.</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
