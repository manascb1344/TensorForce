import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import App from "./App";
import ErrorPage from "./ErrorPage";
import Login from "./Login/Login";
import Contact from "./Contact";
import Dashv2 from "./MainDashboard/Dashv2";
import { useAuth0 } from "@auth0/auth0-react";
import Loading from "./components/Loading";

export const ProtectedRoute = ({ element }) => {
	const { user, isAuthenticated } = useAuth0();

	return isAuthenticated || user ? element : <Navigate to="/login" />;
};

const AppRoutes = () => {
	const { isLoading } = useAuth0();

	return !isLoading ? (
		<Routes>
			<Route path="/" element={<App />} />
			<Route path="/login" element={<Login />} />
			<Route path="/contact" element={<Contact />} />
			<Route
				path="/dashboardv2/*"
				element={<ProtectedRoute element={<Dashv2 />} />}
			/>
			<Route path="*" element={<ErrorPage />} />
		</Routes>
	) : (
		<Loading />
	);
};

export default AppRoutes;
