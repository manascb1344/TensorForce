import {
  LuSignal,
  LuBookOpen,
  LuNewspaper,
  LuGauge,
  LuCalendarDays,
} from "react-icons/lu";

export const navLinks = [
  { label: "Home", href: "/#home" },
  { label: "Features", href: "/#features" },
  { label: "Workflow", href: "/#workflow" },
  { label: "Models", href: "/#models" },
  { label: "Contact", href: "/contact" },
];

export const features = [
  {
    id: "model-signals",
    icon: LuSignal,
    title: "Model signals",
    content: "Load a trained model and see its buy and sell calls for a symbol.",
  },
  {
    id: "paper-execution",
    icon: LuBookOpen,
    title: "Paper execution",
    content: "Place orders on a paper account where mistakes cost nothing.",
  },
  {
    id: "market-context",
    icon: LuNewspaper,
    title: "Market context",
    content: "News and market sentiment sit next to the chart before you commit.",
  },
];

export const productCapabilities = [
  {
    id: "financials",
    icon: LuBookOpen,
    title: "Company financials",
    content:
      "Live quote and company profile from Finnhub with a TradingView price chart.",
  },
  {
    id: "news",
    icon: LuNewspaper,
    title: "News feed",
    content: "Recent headlines for the symbol you are researching.",
  },
  {
    id: "sentiment",
    icon: LuGauge,
    title: "News sentiment",
    content: "A live sentiment gauge computed from recent Finnhub news headlines.",
  },
  {
    id: "heatmap",
    icon: LuCalendarDays,
    title: "Portfolio heatmap",
    content: "Daily profit and loss laid out on a calendar heatmap.",
  },
];

export const workflowSteps = [
  {
    id: "01",
    title: "Pick a symbol",
    content: "Search the market and open the company you want to study.",
  },
  {
    id: "02",
    title: "Read the signal and financials",
    content: "Compare the model call against the chart, quote and news.",
  },
  {
    id: "03",
    title: "Place a paper order",
    content: "Route the order to the paper desk and track it in your book.",
  },
];

export const footerLinks = [
  { label: "Features", href: "/#features" },
  { label: "Workflow", href: "/#workflow" },
  { label: "Financials", href: "/dashboardv2/financials" },
  { label: "Models", href: "/#models" },
  { label: "Contact", href: "/contact" },
];

export const githubUrl = "https://github.com/manascb1344/TensorForce";
