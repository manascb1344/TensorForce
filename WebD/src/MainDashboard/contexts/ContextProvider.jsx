import React, {
	createContext,
	useContext,
	useEffect,
	useState,
} from "react";

const StateContext = createContext();

const initialState = {
	chat: false,
	cart: false,
	userProfile: false,
	notification: false,
};

const DEFAULT_COLOR = "#f59e0b";
const SIDEBAR_BREAKPOINT = 1024;

const getInitialWidth = () =>
	typeof window === "undefined" ? SIDEBAR_BREAKPOINT : window.innerWidth;

const readStored = (key, fallback) => {
	if (typeof window === "undefined") return fallback;
	try {
		return window.localStorage.getItem(key) || fallback;
	} catch {
		return fallback;
	}
};

const writeStored = (key, value) => {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(key, value);
	} catch {
		return;
	}
};

const parseHexColor = (color) => {
	const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(
		String(color ?? "").trim()
	);
	if (!match) return null;
	let hex = match[1];
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	return [
		parseInt(hex.slice(0, 2), 16),
		parseInt(hex.slice(2, 4), 16),
		parseInt(hex.slice(4, 6), 16),
	];
};

export const getAccentInk = (color) => {
	const rgb = parseHexColor(color);
	if (!rgb) return "var(--color-on-accent-dark)";
	const [r, g, b] = rgb.map((channel) => {
		const value = channel / 255;
		return value <= 0.03928
			? value / 12.92
			: ((value + 0.055) / 1.055) ** 2.4;
	});
	const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return luminance > 0.179
		? "var(--color-on-accent-dark)"
		: "var(--color-on-accent-light)";
};

export const ContextProvider = ({ children }) => {
	const initialWidth = getInitialWidth();
	const [activeMenu, setActiveMenu] = useState(
		initialWidth >= SIDEBAR_BREAKPOINT
	);
	const [screenSize, setScreenSize] = useState(initialWidth);
	const [currentColor, setCurrentColor] = useState(() =>
		readStored("colorMode", DEFAULT_COLOR)
	);
	const [currentMode, setCurrentMode] = useState(() =>
		readStored("themeMode", "Dark")
	);
	const [themeSettings, setThemeSettings] = useState(false);

	useEffect(() => {
		const handleResize = () => {
			const width = window.innerWidth;
			setScreenSize(width);
			setActiveMenu(width >= SIDEBAR_BREAKPOINT);
		};

		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, []);

	useEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = currentMode === "Light" ? "light" : "dark";
		root.style.setProperty("--color-accent", currentColor);
		root.style.setProperty("--color-on-accent", getAccentInk(currentColor));
		return () => {
			delete root.dataset.theme;
			root.style.removeProperty("--color-accent");
			root.style.removeProperty("--color-on-accent");
		};
	}, [currentMode, currentColor]);

	const setMode = (next) => {
		const value =
			typeof next === "string" ? next : next?.target?.value;
		if (!value) return;
		setCurrentMode(value);
		writeStored("themeMode", value);
	};

	const setColor = (color) => {
		if (!color) return;
		setCurrentColor(color);
		writeStored("colorMode", color);
	};

	return (
		<StateContext.Provider
			value={{
				initialState,
				activeMenu,
				setActiveMenu,
				screenSize,
				setScreenSize,
				currentColor,
				setCurrentColor,
				currentMode,
				setCurrentMode,
				themeSettings,
				setThemeSettings,
				setMode,
				setColor,
			}}
		>
			{children}
		</StateContext.Provider>
	);
};

export const useStateContext = () => useContext(StateContext);
export default ContextProvider;
