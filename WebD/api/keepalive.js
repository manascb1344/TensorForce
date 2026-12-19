export const config = { runtime: "nodejs" };

export default async function handler(request, response) {
	try {
		const upstream = await fetch(
			"https://tensorforce-backend.onrender.com/health",
			{
				method: "GET",
				headers: {
					Accept: "application/json",
					"User-Agent":
						"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
					Referer: "https://tensorforce.zephop.com/",
				},
				cache: "no-store",
			}
		);
		const body = await upstream.text();
		response.statusCode = upstream.status;
		response.setHeader("Content-Type", "application/json");
		response.setHeader("Cache-Control", "no-store");
		response.end(body);
	} catch {
		response.statusCode = 502;
		response.setHeader("Content-Type", "application/json");
		response.end(JSON.stringify({ error: "Backend keepalive failed" }));
	}
}
