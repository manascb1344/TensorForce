import React, { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import App from "./App";
import ErrorPage from "./ErrorPage";
import Login from "./Login/Login";
import Contact from "./Contact";
import Loader from "./components/ui/Loader";
import { ProtectedRoute } from "./components/ProtectedRoute";

const Dashv2 = lazy(() => import("./MainDashboard/Dashv2"));

const Loading = () => (
	<div className="flex min-h-screen items-center justify-center bg-page text-fg">
		<Loader size="lg" />
	</div>
);

const AppRoutes = () => {
	const { isLoading } = useAuth0();

	if (isLoading) return <Loading />;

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
