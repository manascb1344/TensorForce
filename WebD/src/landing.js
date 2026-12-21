import "./fonts.css";
import "./index.css";

const AUTH_CACHE_PREFIX = "@@auth0spajs@@";
const authClientId = import.meta.env.VITE_AUTH0_CLIENT_ID || "";

const hasAuthCache = () => {
	if (typeof window === "undefined") return false;
	try {
		for (let i = 0; i < window.localStorage.length; i += 1) {
			const key = window.localStorage.key(i);
			if (
				key &&
				key.startsWith(AUTH_CACHE_PREFIX) &&
				(!authClientId || key.includes(authClientId))
			) {
				return true;
			}
		}
	} catch {
		return false;
	}
	return false;
};

const hasAuthRedirectParams = () => {
	const search = window.location.search;
	return /[?&](code|error)=/.test(search) && /[?&]state=/.test(search);
};

const reducedMotion = () =>
	window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const scrollToHash = (hash) => {
	let target = null;
	try {
		target = document.querySelector(hash);
	} catch {
		return;
	}
	if (!target) return;
	target.scrollIntoView({
		behavior: reducedMotion() ? "auto" : "smooth",
		block: "start",
	});
};

const setupLanding = () => {
	const header = document.querySelector("header");
	const menuToggle = document.querySelector('button[aria-controls="mobile-nav"]');
	const mobileNav = document.getElementById("mobile-nav");

	const setMobileOpen = (open) => {
		if (!menuToggle || !mobileNav) return;
		mobileNav.hidden = !open;
		menuToggle.setAttribute("aria-expanded", String(open));
		menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
		const icons = menuToggle.querySelectorAll("svg");
		if (icons[0]) icons[0].toggleAttribute("hidden", open);
		if (icons[1]) icons[1].toggleAttribute("hidden", !open);
	};

	if (menuToggle && mobileNav) {
		menuToggle.addEventListener("click", () => {
			setMobileOpen(mobileNav.hidden);
		});
		document.addEventListener("keydown", (event) => {
			if (event.key === "Escape" && !mobileNav.hidden) setMobileOpen(false);
		});
		document.addEventListener("mousedown", (event) => {
			if (!mobileNav.hidden && header && !header.contains(event.target)) {
				setMobileOpen(false);
			}
		});
	}

	document.addEventListener("click", (event) => {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey
		) {
			return;
		}
		const anchor = event.target.closest?.("a");
		if (!anchor) return;
		const href = anchor.getAttribute("href") || "";
		if (!href.startsWith("/#") && !href.startsWith("#")) return;
		if (href.startsWith("/#") && window.location.pathname !== "/") return;
		event.preventDefault();
		const hash = href.startsWith("/#") ? href.slice(1) : href;
		const nextUrl = href.startsWith("/#") ? href : `/${href}`;
		window.history.pushState(null, "", nextUrl);
		setMobileOpen(false);
		scrollToHash(hash);
	});

	if (window.location.hash) {
		requestAnimationFrame(() => scrollToHash(window.location.hash));
	}

	document
		.querySelector('[data-landing-explore="true"]')
		?.addEventListener("click", () => scrollToHash("#features"));

	document
		.querySelector('[data-landing-dashboard="true"]')
		?.addEventListener("click", () => {
			window.location.assign("/login");
		});

	document
		.querySelector('[data-landing-signin="true"]')
		?.addEventListener("click", async () => {
			setMobileOpen(false);
			const { createAuthClient } = await import("./auth/authRuntime.js");
			await createAuthClient().loginWithRedirect();
		});
};

if (hasAuthCache() || hasAuthRedirectParams()) {
	import("./main.jsx");
} else {
	setupLanding();
}
