import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const distDir = path.join(rootDir, "dist");
const serverEntry = path.join(rootDir, "dist-ssr", "entry-server.js");

const { render } = await import(pathToFileURL(serverEntry).href);

let html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
const appHtml = render("/");
if (!html.includes("<!--app-html-->")) {
	throw new Error("index.html is missing the <!--app-html--> placeholder");
}
html = html.replace("<!--app-html-->", appHtml);

html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) => {
	const href = tag.match(/href="([^"]+)"/)?.[1];
	if (!href) return tag;
	const cssFile = path.join(distDir, href.replace(/^\//, ""));
	if (!fs.existsSync(cssFile)) return tag;
	const css = fs.readFileSync(cssFile, "utf8");
	return `<style>${css}</style>`;
});

html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>\s*/g, "");

const analytics = `\t\t<script>
\t\t\twindow.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
\t\t\twindow.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
\t\t</script>
\t\t<script defer src="/_vercel/insights/script.js"></script>
\t\t<script defer src="/_vercel/speed-insights/script.js"></script>
`;

html = html.replace("</body>", `${analytics}\t</body>`);
fs.writeFileSync(path.join(distDir, "index.html"), html);
fs.rmSync(path.join(rootDir, "dist-ssr"), { recursive: true, force: true });
