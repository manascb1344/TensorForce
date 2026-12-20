import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { navigationGroups } from "../../constants/navigation";
import { BrandMark } from "../../components/ui";
import { useStateContext } from "../contexts/ContextProvider";

const SIDEBAR_WIDTH = 260;

const navLinkClass = ({ isActive }) =>
	[
		"group relative flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm",
		"transition-colors duration-150 ease-out",
		"focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
		isActive
			? "bg-raised text-fg font-medium"
			: "text-secondary hover:bg-raised hover:text-fg",
	].join(" ");

const NavLinkItem = ({ label, to, icon: Icon, match, onClick }) => {
	const location = useLocation();
	const pathname = location.pathname.replace(/\/+$/, "") || "/";
	const isActive = match
		? match.some(
				(path) => pathname === (path.replace(/\/+$/, "") || "/")
			)
		: pathname === to || pathname.startsWith(`${to}/`);

	return (
		<Link
			to={to}
			className={navLinkClass({ isActive })}
			onClick={onClick}
			aria-current={isActive ? "page" : undefined}
		>
			<>
				<span
					aria-hidden="true"
					className={`absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full ${
						isActive ? "bg-accent" : "bg-transparent"
					}`}
				/>
				<Icon size={18} className="shrink-0" aria-hidden="true" />
				<span className="truncate">{label}</span>
			</>
		</Link>
	);
};

const Sidebar = () => {
	const { activeMenu, setActiveMenu } = useStateContext();

	const closeOnMobile = () => {
		if (typeof window !== "undefined" && window.innerWidth < 1024) {
			setActiveMenu(false);
		}
	};

	useEffect(() => {
		if (!activeMenu) return undefined;
		const handleKeyDown = (event) => {
			if (event.key === "Escape" && window.innerWidth < 1024) {
				setActiveMenu(false);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [activeMenu, setActiveMenu]);

	return (
		<>
			<div
				aria-hidden="true"
				onClick={closeOnMobile}
				className={`fixed inset-0 z-40 bg-page opacity-70 lg:hidden ${
					activeMenu ? "block" : "hidden"
				}`}
			/>
			<aside
				aria-label="Dashboard navigation"
				className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-card lg:z-30 ${
					activeMenu
						? "translate-x-0"
						: "-translate-x-full lg:translate-x-0"
				}`}
				style={{ width: SIDEBAR_WIDTH }}
			>
				<div className="flex h-14 shrink-0 items-center border-b border-line px-4">
					<Link
						to="/dashboardv2"
						onClick={closeOnMobile}
						className="inline-flex items-center rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
					>
						<BrandMark />
					</Link>
					<button
						type="button"
						onClick={() => setActiveMenu(false)}
						aria-label="Close navigation"
						className="ml-auto rounded-md p-2 text-secondary hover:bg-raised hover:text-fg lg:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
					>
						<svg
							aria-hidden="true"
							width="18"
							height="18"
							viewBox="0 0 18 18"
							fill="none"
						>
							<path
								d="M4 4l10 10M14 4L4 14"
								stroke="currentColor"
								strokeWidth="1.6"
								strokeLinecap="round"
							/>
						</svg>
					</button>
				</div>
				<nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 pt-4">
					{navigationGroups.map((group) => (
						<div key={group.id} className="mb-6 last:mb-0">
							<p className="mb-2 px-3 text-xs text-muted">
								{group.title}
							</p>
							<ul className="flex flex-col gap-1">
								{group.links.map((link) => (
									<li key={link.label}>
										<NavLinkItem
											{...link}
											onClick={closeOnMobile}
										/>
									</li>
								))}
							</ul>
						</div>
					))}
				</nav>
			</aside>
		</>
	);
};

export default Sidebar;
