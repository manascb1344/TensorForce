import React, { lazy, Suspense, useEffect } from "react";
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

const Dashv2 = () => {
	const { themeSettings, currentColor, currentMode } = useStateContext();
	const { user, isAuthenticated } = useAuth0();

	useEffect(() => {
		if (!isAuthenticated || !user) return undefined;
		let cancelled = false;

		const syncUser = async () => {
			try {
				await api.authenticate({
					username: user.name,
					email: user.email,
				});
			} catch (error) {
				if (!cancelled) {
					console.error(
						"Error sending user data:",
						error?.response || error?.message || error
					);
				}
			}
		};

		syncUser();

		return () => {
			cancelled = true;
		};
	}, [isAuthenticated, user]);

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
					</main>
				</div>
			</div>
		</div>
	);
};

export default Dashv2;
