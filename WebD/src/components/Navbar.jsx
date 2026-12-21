import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth0 } from "../auth/AuthProvider";
import { LuMenu, LuX, LuChevronDown, LuLogOut, LuUserRound } from "react-icons/lu";
import BrandMark from "./ui/BrandMark";
import { navLinks } from "../constants";

const AvatarMenu = ({ onNavigate }) => {
  const { user, logout } = useAuth0();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open account menu"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-secondary transition-colors hover:text-fg"
      >
        <span aria-hidden="true" className="text-sm font-medium">
          {user?.name
            ? user.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0].toUpperCase())
                .join("")
            : <LuUserRound size={18} aria-hidden="true" />}
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-50 w-56 rounded-lg border border-line bg-card p-1 shadow-lg"
        >
          <div className="px-3 py-2">
            {user?.name && (
              <p className="truncate text-sm font-medium text-fg">{user.name}</p>
            )}
            {user?.email && (
              <p className="truncate text-xs text-secondary">{user.email}</p>
            )}
          </div>
          <Link
            role="menuitem"
            to="/dashboardv2"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="block rounded-md px-3 py-2 text-sm text-fg hover:bg-raised"
          >
            Dashboard
          </Link>
          <Link
            role="menuitem"
            to="/dashboardv2/profile"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="block rounded-md px-3 py-2 text-sm text-fg hover:bg-raised"
          >
            Profile
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              logout({ logoutParams: { returnTo: window.location.origin } });
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-md border-t border-line px-3 py-2 text-left text-sm text-secondary hover:bg-raised hover:text-fg"
          >
            <LuLogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
};

const Navbar = () => {
  const { user, isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    const onPointerDown = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-line bg-page backdrop-blur">
      <nav
        className="container flex h-16 items-center justify-between gap-4"
        aria-label="Main"
      >
        <Link to="/" className="shrink-0" onClick={closeMobile}>
          <BrandMark />
        </Link>

        <ul className="hidden items-center gap-6 lg:flex">
          {navLinks.map((link) => (
            <li key={link.href}>
              {link.href.startsWith("/#") ? (
                <Link
                  to={link.href}
                  className="text-sm text-secondary transition-colors hover:text-fg"
                >
                  {link.label}
                </Link>
              ) : (
                <Link
                  to={link.href}
                  className="text-sm text-secondary transition-colors hover:text-fg"
                >
                  {link.label}
                </Link>
              )}
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-3 lg:flex">
          {isLoading ? null : isAuthenticated ? (
            <AvatarMenu />
          ) : (
            <Link
              to="/login"
              className="inline-flex h-11 items-center rounded-md border border-line bg-raised px-4 text-sm font-medium text-fg transition-colors hover:bg-card"
            >
              Sign in
            </Link>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-card text-fg lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((value) => !value)}
        >
          {mobileOpen ? (
            <LuX size={18} aria-hidden="true" />
          ) : (
            <LuMenu size={18} aria-hidden="true" />
          )}
        </button>
      </nav>

      {mobileOpen && (
        <div
          id="mobile-nav"
          className="border-t border-line bg-page lg:hidden"
        >
          <ul className="container flex flex-col py-2">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  to={link.href}
                  onClick={closeMobile}
                  className="block py-3 text-sm text-secondary transition-colors hover:text-fg"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="border-t border-line pt-2">
              {isLoading ? null : isAuthenticated ? (
                <div className="flex items-center justify-between py-3">
                  <span className="truncate text-sm text-secondary">
                    {user?.email || "Signed in"}
                  </span>
                  <AvatarMenu onNavigate={closeMobile} />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    closeMobile();
                    loginWithRedirect();
                  }}
                  className="mt-1 mb-2 inline-flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent"
                >
                  Sign in
                </button>
              )}
            </li>
          </ul>
        </div>
      )}
    </header>
  );
};

export default Navbar;
