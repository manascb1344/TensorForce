import React from "react";
import { BrowserRouter } from "react-router-dom";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import AppRoutes from "./AppRoutes";
import ContextProvider from "./MainDashboard/contexts/ContextProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import AuthTokenBridge from "./components/AuthTokenBridge";
import { AuthProvider } from "./auth/AuthProvider";
import "./fonts.css";
import "./index.css";

const AppWrapper = () => (
	<ErrorBoundary>
		<AuthProvider>
			<AuthTokenBridge />
			<BrowserRouter>
				<ContextProvider>
					<AppRoutes />
					<Analytics />
					<SpeedInsights />
				</ContextProvider>
			</BrowserRouter>
		</AuthProvider>
	</ErrorBoundary>
);

const root = createRoot(document.getElementById("root"));
root.render(<AppWrapper />);
