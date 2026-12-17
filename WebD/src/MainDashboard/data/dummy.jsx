import {
	AiOutlineShoppingCart,
	AiOutlineBarChart,
} from "react-icons/ai";
import { FiShoppingBag, FiPieChart } from "react-icons/fi";
import { BsBarChart, BsCurrencyDollar } from "react-icons/bs";
import { IoMdContacts } from "react-icons/io";
import { RiContactsLine, RiStockLine } from "react-icons/ri";
import { GiLouvrePyramid } from "react-icons/gi";

export const links = [
	{
		title: "Dashboard",
		links: [{ name: "dashboard", icon: <FiShoppingBag /> }],
	},
	{
		title: "Profile",
		links: [
			{ name: "profile", icon: <IoMdContacts /> },
			{ name: "heatmap", icon: <FiPieChart /> },
			{ name: "positions", icon: <RiContactsLine /> },
			{ name: "orders", icon: <AiOutlineShoppingCart /> },
		],
	},
	{
		title: "Charts",
		links: [
			{ name: "news", icon: <AiOutlineBarChart /> },
			{ name: "financials", icon: <RiStockLine /> },
			{ name: "shop", icon: <BsBarChart /> },
			{ name: "sentiment", icon: <GiLouvrePyramid /> },
		],
	},
	{
		title: "Contribute",
		links: [{ name: "contribute", icon: <AiOutlineBarChart /> }],
	},
];

export const themeColors = [
	{ name: "blue-theme", color: "#1A97F5" },
	{ name: "green-theme", color: "#03C9D7" },
	{ name: "purple-theme", color: "#7352FF" },
	{ name: "red-theme", color: "#FF5C8E" },
	{ name: "indigo-theme", color: "#1E4DB7" },
	{ color: "#FB9678", name: "orange-theme" },
];

export const userProfileData = [
	{
		icon: <BsCurrencyDollar />,
		title: "My Profile",
		nav: "/dashboardv2/profile",
		desc: "Account Settings",
		iconColor: "#03C9D7",
		iconBg: "#E5FAFB",
	},
];
