import { Navigate } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";

export const ProtectedRoute = ({ element }) => {
	const { user, isAuthenticated } = useAuth0();

	return isAuthenticated || user ? element : <Navigate to="/login" />;
};

export default ProtectedRoute;
