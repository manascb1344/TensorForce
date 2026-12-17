import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import { LuMenu, LuSettings, LuChevronDown, LuLogOut, LuUserRound } from "react-icons/lu";
import { userMenu } from "../../constants/navigation";
import { useStateContext } from "../contexts/ContextProvider";

const TOPBAR_HEIGHT = 56;

const getInitials = (user) => {
	const source = user?.name || user?.email || "";
	const parts = source
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2);
	if (parts.length === 0) return "TF";
	if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
	return parts
		.map((part) => part[0])
		.join("")
		.toUpperCase();
};

const useDismiss = (open, onClose) => {
	const rootRef = useRef(null);

	useEffect(() => {
		if (!open) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape") onClose();
		};
		const handlePointerDown = (event) => {
			if (rootRef.current && !rootRef.current.contains(event.target)) {
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		window.addEventListener("pointerdown", handlePointerDown);
		return () => {
			window.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [open, onClose]);

	return rootRef;
};

const menuButtonClass =
	"inline-flex h-10 w-10 items-center justify-center rounded-md text-secondary hover:bg-raised hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const Navbar = () => {
	const { setActiveMenu, setThemeSettings } = useStateContext();
	const { user, logout } = useAuth0();
	const [menuOpen, setMenuOpen] = useState(false);
	const closeMenu = useCallback(() => setMenuOpen(false), []);
	const menuRef = useDismiss(menuOpen, closeMenu);

	const displayName = user?.name || user?.email || "Signed in";
	const email = user?.email || "";
	const initials = getInitials(user);

	const signOut = () => {
		setMenuOpen(false);
		logout({
			logoutParams: { returnTo: window.location.origin },
		});
	};

	return (
		<header
			className="flex w-full items-center justify-between gap-2 px-4"
			style={{ height: TOPBAR_HEIGHT }}
		>
			<button
				type="button"
				aria-label="Open navigation"
				onClick={() => setActiveMenu(true)}
				className={`${menuButtonClass} lg:hidden`}
			>
				<LuMenu size={20} aria-hidden="true" />
			</button>

			<div ref={menuRef} className="relative flex items-center gap-1">
				<button
					type="button"
					onClick={() => setThemeSettings(true)}
					aria-label="Open theme settings"
					className={menuButtonClass}
				>
					<LuSettings size={20} aria-hidden="true" />
				</button>
				<button
					type="button"
					onClick={() => setMenuOpen((open) => !open)}
					aria-haspopup="menu"
					aria-expanded={menuOpen}
					className="inline-flex h-10 items-center gap-2 rounded-md px-2 text-secondary hover:bg-raised hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
				>
					<span
						aria-hidden="true"
						className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-raised text-xs font-medium text-fg"
					>
						{user?.picture ? (
							<img
								src={user.picture}
								alt=""
								referrerPolicy="no-referrer"
								className="h-full w-full object-cover"
							/>
						) : (
							initials
						)}
					</span>
					<span className="hidden max-w-[160px] truncate text-sm md:block">
						{displayName}
					</span>
					<LuChevronDown
						size={16}
						aria-hidden="true"
						className={`transition-transform duration-150 ease-out ${
							menuOpen ? "rotate-180" : ""
						}`}
					/>
				</button>
				{menuOpen && (
					<div
						role="menu"
						aria-label="User menu"
						className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-line bg-card p-2 shadow-lg"
					>
						<div className="mb-2 border-b border-line px-3 pb-3">
							<p className="truncate text-sm font-medium text-fg">
								{displayName}
							</p>
							{email && (
								<p className="truncate text-xs text-muted">
									{email}
								</p>
							)}
						</div>
						<ul className="flex flex-col gap-1">
							{userMenu.map((item) =>
								item.action === "signout" ? (
									<li key={item.label}>
										<button
											type="button"
											role="menuitem"
											onClick={signOut}
											className="flex h-9 w-full items-center gap-2 rounded-md px-3 text-sm text-secondary hover:bg-raised hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
										>
											<LuLogOut
												size={16}
												aria-hidden="true"
											/>
											{item.label}
										</button>
									</li>
								) : (
									<li key={item.label}>
										<Link
											to={item.to}
											role="menuitem"
											onClick={closeMenu}
											className="flex h-9 items-center gap-2 rounded-md px-3 text-sm text-secondary hover:bg-raised hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
										>
											<LuUserRound
												size={16}
												aria-hidden="true"
											/>
											{item.label}
										</Link>
									</li>
								)
							)}
						</ul>
					</div>
				)}
			</div>
		</header>
	);
};

export default Navbar;
