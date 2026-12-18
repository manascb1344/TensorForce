import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import * as api from "../lib/api";
import {
	getAccentInk,
	useStateContext,
} from "./contexts/ContextProvider";
import Sidebar from "./components/Sidebar";
import Navbar from "./components/Navbar";
import ThemeSettings from "./components/ThemeSettings";
import Loader from "../components/ui/Loader";
import StateMessage from "../components/ui/StateMessage";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Positions = lazy(() => import("./pages/Positions"));
const Orders = lazy(() => import("./pages/Orders"));
const News = lazy(() => import("./pages/News"));
const Heatmap = lazy(() => import("./pages/Heatmap"));
const SentimentPage = lazy(() => import("./pages/SentimentPage"));
const Shop = lazy(() => import("./pages/Shop"));
const Profile = lazy(() => import("./pages/Profile"));
const Contribute = lazy(() => import("./pages/Contribute"));
const CompanyFinancials = lazy(
	() => import("./CompanyFinancials/CompanyFinancials")
);

const PageLoader = () => (
	<div className="flex min-h-[240px] items-center justify-center">
		<Loader size="lg" />
	</div>
);

const mapAuthSyncError = (error) => {
	const status = error?.status;
	if (status === 400) {
		return {
			status,
			message: "Auth0 token is missing email or verified claims",
		};
	}
	if (status === 401) {
		return {
			status,
			message: "Your session has expired. Sign in again to continue.",
		};
	}
	if (status === 403) {
		return {
			status,
			message:
				error?.message ||
				"You are not allowed to access this account.",
		};
	}
	if (status === 409) {
		return {
			status,
			message:
				error?.message ||
				"This account is already linked to another sign-in identity.",
		};
	}
	if (status === 503) {
		return {
			status,
			message: "Account sync is temporarily unavailable. Try again later.",
		};
	}
	return {
		status,
		message: error?.message || "Could not sync your account. Try again.",
	};
};

const Dashv2 = () => {
	const { themeSettings, currentColor, currentMode } = useStateContext();
	const { user, isAuthenticated, loginWithRedirect } = useAuth0();
	const userRef = useRef(user);
	userRef.current = user;
	const retrySyncRef = useRef(null);
	const [syncState, setSyncState] = useState({
		identity: "",
		status: "idle",
		error: null,
	});

	const syncIdentity =
		isAuthenticated && user ? `${user.sub ?? ""}|${user.email ?? ""}` : "";
	const syncMatches = syncState.identity === syncIdentity;
	const isSyncing =
		Boolean(syncIdentity) &&
		(!syncMatches ||
			syncState.status === "idle" ||
			syncState.status === "syncing");
	const syncFailed =
		Boolean(syncIdentity) && syncMatches && syncState.status === "error";
	const canRenderRoutes =
		!syncIdentity || (syncMatches && syncState.status === "ready");

	useEffect(() => {
		if (!isAuthenticated || !userRef.current) {
			retrySyncRef.current = null;
			setSyncState({ identity: "", status: "idle", error: null });
			return undefined;
		}

		const currentUser = userRef.current;
		const identity = `${currentUser.sub ?? ""}|${currentUser.email ?? ""}`;
		const controller = new AbortController();
		let cancelled = false;

		const runSync = async () => {
			setSyncState({ identity, status: "syncing", error: null });
			try {
				await api.authenticate(
					{ username: currentUser.name },
					{ signal: controller.signal }
				);
				if (cancelled) return;
				setSyncState({ identity, status: "ready", error: null });
			} catch (error) {
				if (cancelled || error?.name === "AbortError") return;
				setSyncState({
					identity,
					status: "error",
					error: mapAuthSyncError(error),
				});
			}
		};

		retrySyncRef.current = runSync;
		runSync();

		return () => {
			cancelled = true;
			controller.abort();
			if (retrySyncRef.current === runSync) {
				retrySyncRef.current = null;
			}
		};
	}, [isAuthenticated, user?.sub, user?.email]);

	const handleSyncRetry = () => {
		if (syncState.error?.status === 401) {
			if (typeof loginWithRedirect === "function") {
				const returnTo =
					typeof window !== "undefined"
						? `${window.location.pathname}${window.location.search}`
						: "/dashboardv2";
				const result = loginWithRedirect({
					appState: { returnTo },
				});
				if (result && typeof result.catch === "function") {
					result.catch(() => {});
				}
			}
			return;
		}
		if (typeof retrySyncRef.current === "function") {
			retrySyncRef.current();
		}
	};

	const isLight = currentMode === "Light";
	const accentInk = getAccentInk(currentColor);
	const themeStyle = {
		"--accent": currentColor,
		"--accent-ink": accentInk,
		"--on-accent": accentInk,
		"--color-accent": currentColor,
		"--color-accent-ink": accentInk,
		"--color-on-accent": accentInk,
	};

	return (
		<div className={isLight ? "light" : "dark"} style={themeStyle}>
			<div className="min-h-screen bg-page text-fg">
				<Sidebar />
				<div className="flex min-h-screen min-w-0 flex-col lg:pl-[260px]">
					<div className="sticky top-0 z-30 w-full border-b border-line bg-page">
						<Navbar />
					</div>
					{themeSettings && <ThemeSettings />}
					<main className="min-w-0 flex-1">
						{isSyncing && <PageLoader />}
						{syncFailed && (
							<div className="p-4 sm:p-6">
								<StateMessage
									state="error"
									title="Could not sync your account"
									message={
										syncState.error?.message ||
										"Could not sync your account. Try again."
									}
									onRetry={handleSyncRetry}
									retryLabel="Retry"
								/>
							</div>
						)}
						{canRenderRoutes && (
							<Suspense fallback={<PageLoader />}>
								<Routes>
									<Route path="/" element={<Dashboard />} />
									<Route
										path="/dashboard"
										element={<Dashboard />}
									/>
									<Route
										path="/positions"
										element={<Positions />}
									/>
									<Route path="/orders" element={<Orders />} />
									<Route path="/news" element={<News />} />
									<Route
										path="/heatmap"
										element={<Heatmap />}
									/>
									<Route
										path="/sentiment"
										element={<SentimentPage />}
									/>
									<Route
										path="/financials"
										element={<CompanyFinancials />}
									/>
									<Route path="/shop" element={<Shop />} />
									<Route
										path="/profile"
										element={<Profile />}
									/>
									<Route
										path="/contribute"
										element={<Contribute />}
									/>
									<Route
										path="*"
										element={
											<Navigate
												to="/dashboardv2"
												replace
											/>
										}
									/>
								</Routes>
							</Suspense>
						)}
					</main>
				</div>
			</div>
		</div>
	);
};

export default Dashv2;
