import React, {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { auth0ClientId } from "../config.js";

const AuthContext = createContext(null);
const AUTH_CACHE_PREFIX = "@@auth0spajs@@";
const AUTH_REDIRECT_RE = /[?&](code|error)=/;
const AUTH_STATE_RE = /[?&]state=/;

function hasAuthCache() {
	if (typeof window === "undefined") return false;
	try {
		for (let i = 0; i < window.localStorage.length; i += 1) {
			const key = window.localStorage.key(i);
			if (
				key &&
				key.startsWith(AUTH_CACHE_PREFIX) &&
				(!auth0ClientId || key.includes(auth0ClientId))
			) {
				return true;
			}
		}
	} catch {
		// Storage can be unavailable in private browsing modes.
	}
	return false;
}

function hasAuthRedirectParams() {
	if (typeof window === "undefined") return false;
	const search = window.location.search;
	return AUTH_REDIRECT_RE.test(search) && AUTH_STATE_RE.test(search);
}

let runtimePromise = null;

export function AuthProvider({ children }) {
	const [state, setState] = useState(() => {
		const pending = hasAuthCache() || hasAuthRedirectParams();
		return {
			isLoading: pending,
			isReady: false,
			isAuthenticated: false,
			user: undefined,
			error: undefined,
		};
	});
	const runtimeRef = useRef(null);
	const pendingAtMount = useRef(state.isLoading);

	const ensureAuthLoaded = useCallback(() => {
		if (runtimeRef.current) return Promise.resolve(runtimeRef.current);
		if (!runtimePromise) {
			runtimePromise = import("./authRuntime.js")
				.then(({ initAuthRuntime }) =>
					initAuthRuntime({
						onRedirectCallback: (appState) => {
							const target = appState?.returnTo || "/dashboardv2";
							window.history.replaceState({}, document.title, target);
							window.dispatchEvent(new PopStateEvent("popstate"));
						},
					})
				)
				.then((runtime) => {
					runtimeRef.current = runtime;
					setState({
						isLoading: false,
						isReady: true,
						isAuthenticated: Boolean(runtime.user),
						user: runtime.user,
						error: undefined,
					});
					return runtime;
				})
				.catch((error) => {
					runtimePromise = null;
					setState((previous) => ({
						...previous,
						isLoading: false,
						isReady: true,
						error,
					}));
					throw error;
				});
		}
		return runtimePromise;
	}, []);

	useEffect(() => {
		if (!pendingAtMount.current) return;
		ensureAuthLoaded().catch(() => {});
	}, [ensureAuthLoaded]);

	const loginWithRedirect = useCallback(
		(options) =>
			ensureAuthLoaded().then((runtime) =>
				runtime.client.loginWithRedirect(options)
			),
		[ensureAuthLoaded]
	);

	const logout = useCallback(
		(options = {}) =>
			ensureAuthLoaded().then((runtime) => runtime.client.logout(options)),
		[ensureAuthLoaded]
	);

	const getAccessTokenSilently = useCallback(
		(options) =>
			ensureAuthLoaded().then((runtime) =>
				runtime.client.getTokenSilently(options)
			),
		[ensureAuthLoaded]
	);

	const value = useMemo(
		() => ({
			isLoading: state.isLoading,
			isReady: state.isReady,
			isAuthenticated: state.isAuthenticated,
			user: state.user,
			error: state.error,
			loginWithRedirect,
			logout,
			getAccessTokenSilently,
			ensureAuthLoaded,
		}),
		[
			state.isLoading,
			state.isReady,
			state.isAuthenticated,
			state.user,
			state.error,
			loginWithRedirect,
			logout,
			getAccessTokenSilently,
			ensureAuthLoaded,
		]
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth0() {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth0 must be used within an AuthProvider");
	}
	return context;
}

export default AuthProvider;
