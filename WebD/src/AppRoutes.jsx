import React, { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth0 } from "./auth/AuthProvider";
import App from "./App";
import Loader from "./components/ui/Loader";
import { ProtectedRoute } from "./components/ProtectedRoute";

const Login = lazy(() => import("./Login/Login"));
const Contact = lazy(() => import("./Contact"));
const ErrorPage = lazy(() => import("./ErrorPage"));
const Dashv2 = lazy(() => import("./MainDashboard/Dashv2"));

const Loading = () => (
	<div className="flex min-h-screen items-center justify-center bg-page text-fg">
		<Loader size="lg" />
	</div>
);

const AppRoutes = () => {
	const { isLoading, isReady, ensureAuthLoaded } = useAuth0();
	const location = useLocation();
	const needsAuth =
		location.pathname === "/login" ||
		location.pathname === "/dashboardv2" ||
		location.pathname.startsWith("/dashboardv2/");

	useEffect(() => {
		if (needsAuth && !isReady) {
			ensureAuthLoaded().catch(() => {});
		}
	}, [needsAuth, isReady, ensureAuthLoaded]);

	if (isLoading || (needsAuth && !isReady)) return <Loading />;

	return (
		<Suspense fallback={<Loading />}>
			<Routes>
				<Route path="/" element={<App />} />
				<Route path="/login" element={<Login />} />
				<Route path="/contact" element={<Contact />} />
				<Route
					path="/dashboardv2/*"
					element={
						<ProtectedRoute
							element={<Dashv2 />}
						/>
					}
				/>
				<Route path="*" element={<ErrorPage />} />
			</Routes>
		</Suspense>
	);
};

export default AppRoutes;
