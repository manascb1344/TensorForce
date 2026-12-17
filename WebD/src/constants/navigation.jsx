import {
	LuLayoutDashboard,
	LuChartLine,
	LuNewspaper,
	LuActivity,
	LuStore,
	LuWallet,
	LuListOrdered,
	LuSquareKanban,
	LuUserRound,
	LuUpload,
} from "react-icons/lu";

export const navigationGroups = [
	{
		id: "market",
		title: "Market",
		links: [
			{
				label: "Dashboard",
				to: "/dashboardv2/dashboard",
				icon: LuLayoutDashboard,
				match: ["/dashboardv2", "/dashboardv2/dashboard"],
			},
			{
				label: "Financials",
				to: "/dashboardv2/financials",
				icon: LuChartLine,
			},
			{
				label: "News",
				to: "/dashboardv2/news",
				icon: LuNewspaper,
			},
			{
				label: "Sentiment",
				to: "/dashboardv2/sentiment",
				icon: LuActivity,
			},
			{
				label: "Shop",
				to: "/dashboardv2/shop",
				icon: LuStore,
			},
		],
	},
	{
		id: "portfolio",
		title: "Portfolio",
		links: [
			{
				label: "Positions",
				to: "/dashboardv2/positions",
				icon: LuWallet,
			},
			{
				label: "Orders",
				to: "/dashboardv2/orders",
				icon: LuListOrdered,
			},
			{
				label: "Heatmap",
				to: "/dashboardv2/heatmap",
				icon: LuSquareKanban,
			},
		],
	},
	{
		id: "account",
		title: "Account",
		links: [
			{
				label: "Profile",
				to: "/dashboardv2/profile",
				icon: LuUserRound,
			},
			{
				label: "Contribute",
				to: "/dashboardv2/contribute",
				icon: LuUpload,
			},
		],
	},
];

export const themeColors = [
	{ name: "Amber", color: "#f59e0b" },
	{ name: "Blue", color: "#1a97f5" },
	{ name: "Teal", color: "#03c9d7" },
	{ name: "Purple", color: "#7352ff" },
	{ name: "Rose", color: "#ff5c8e" },
	{ name: "Orange", color: "#fb9678" },
];

export const userMenu = [
	{ label: "Profile", to: "/dashboardv2/profile" },
	{ label: "Sign out", action: "signout" },
];
