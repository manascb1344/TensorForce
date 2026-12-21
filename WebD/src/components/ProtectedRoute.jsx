import { Navigate, useLocation } from "react-router-dom";
import { useAuth0 } from "../auth/AuthProvider";
import Loader from "./ui/Loader";

export const ProtectedRoute = ({ element }) => {
	const { user, isAuthenticated, isLoading } = useAuth0();
	const location = useLocation();

	if (isLoading) {
		return (
			<div className="flex min-h-screen items-center justify-center bg-page text-fg">
				<Loader size="lg" />
			</div>
		);
	}

	if (!isAuthenticated && !user) {
		return <Navigate to="/login" replace state={{ from: location }} />;
	}

	return element;
};

export default ProtectedRoute;
