export function createShutdown({
	server,
	close,
	timeoutMs = 10000,
	exit = (code) => process.exit(code),
	logger,
} = {}) {
	let started = false;
	let donePromise = null;

	const log = (level, msg, meta) => {
		if (!logger) return;
		const fn = logger[level] || logger.info;
		if (typeof fn === "function") fn.call(logger, msg, meta);
	};

	return function shutdown(signal = "SIGTERM", exitCode = 0) {
		if (started) return donePromise;
		started = true;
		log("info", `${signal} received; shutting down`, { signal });

		let finished = false;
		let resolveDone;
		let timer;
		donePromise = new Promise((resolve) => {
			resolveDone = resolve;
		});

		const finish = (code) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			try {
				exit(code);
			} finally {
				resolveDone(code);
			}
		};

		timer = setTimeout(() => {
			log("error", "Shutdown timed out; forcing exit", { timeoutMs });
			finish(1);
		}, Math.max(1, Number(timeoutMs) || 0));

		const closeServer = () =>
			new Promise((resolve) => {
				if (!server || typeof server.close !== "function") {
					resolve();
					return;
				}
				try {
					server.close(() => resolve());
				} catch {
					resolve();
				}
			});

		Promise.resolve()
			.then(async () => {
				await closeServer();
				if (typeof close === "function") await close();
			})
			.then(
				() => finish(exitCode),
				(error) => {
					log("error", "Error during shutdown", { error });
					finish(1);
				}
			);

		return donePromise;
	};
}
