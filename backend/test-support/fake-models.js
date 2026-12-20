const normalizeEmail = (value) =>
	typeof value === "string" ? value.trim().toLowerCase() : "";

const cloneValue = (value) => {
	if (value instanceof Date) return new Date(value.getTime());
	if (Array.isArray(value)) return value.map(cloneValue);
	if (value && typeof value === "object") {
		const out = {};
		for (const [key, item] of Object.entries(value)) {
			out[key] = cloneValue(item);
		}
		return out;
	}
	return value;
};

const projectBuyers = (doc, projection) => {
	if (!projection || typeof projection !== "object") return doc;
	if (projection.buyers === 0) {
		delete doc.buyers;
		return doc;
	}
	const buyerKeys = Object.keys(projection).filter((key) =>
		key.startsWith("buyers.")
	);
	if (buyerKeys.length > 0) {
		const fields = buyerKeys.map((key) => key.slice("buyers.".length));
		doc.buyers = (doc.buyers || []).map((buyer) => {
			const projected = {};
			for (const field of fields) {
				if (buyer[field] !== undefined) {
					projected[field] = cloneValue(buyer[field]);
				}
			}
			return projected;
		});
	}
	return doc;
};

const userFilterMatch = (doc, filter = {}) => {
	if (filter._id !== undefined && String(doc._id) !== String(filter._id)) {
		return false;
	}
	if (filter["user.auth0Sub"] !== undefined) {
		return (doc.user || []).some(
			(entry) => entry.auth0Sub === filter["user.auth0Sub"]
		);
	}
	if (filter["user.email"] !== undefined) {
		return (doc.user || []).some(
			(entry) =>
				normalizeEmail(entry.email) === normalizeEmail(filter["user.email"])
		);
	}
	if (filter["user.apiKeyFingerprint"] !== undefined) {
		return (doc.user || []).some(
			(entry) =>
				entry.apiKeyFingerprint === filter["user.apiKeyFingerprint"]
		);
	}
	if (filter["user.user_id"] !== undefined) {
		return (doc.user || []).some(
			(entry) => Number(entry.user_id) === Number(filter["user.user_id"])
		);
	}
	return true;
};

const pickUserIndex = (doc, filter = {}) => {
	const entries = doc.user || [];
	if (filter["user.auth0Sub"] !== undefined) {
		const index = entries.findIndex(
			(entry) => entry.auth0Sub === filter["user.auth0Sub"]
		);
		if (index >= 0) return index;
	}
	if (filter["user.email"] !== undefined) {
		const index = entries.findIndex(
			(entry) =>
				normalizeEmail(entry.email) === normalizeEmail(filter["user.email"])
		);
		if (index >= 0) return index;
	}
	if (filter["user.apiKeyFingerprint"] !== undefined) {
		const index = entries.findIndex(
			(entry) =>
				entry.apiKeyFingerprint === filter["user.apiKeyFingerprint"]
		);
		if (index >= 0) return index;
	}
	if (filter["user.user_id"] !== undefined) {
		const index = entries.findIndex(
			(entry) => Number(entry.user_id) === Number(filter["user.user_id"])
		);
		if (index >= 0) return index;
	}
	return 0;
};

export function createFakeStores({ users = [], models = [] } = {}) {
	const state = {
		users: users.map((doc, index) => ({
			_id: doc._id ?? `user-doc-${index + 1}`,
			...cloneValue(doc),
		})),
		models: models.map((doc, index) => ({
			_id: doc._id ?? `model-doc-${index + 1}`,
			...cloneValue(doc),
		})),
	};

	const UserDetails = {
		find(query = {}, projection) {
			let rows = state.users
				.filter((doc) => userFilterMatch(doc, query))
				.map(cloneValue);
			if (projection && projection["user.user_id"] === 1) {
				rows = rows.map((doc) => ({
					_id: doc._id,
					user: (doc.user || []).map((entry) => ({
						user_id: entry.user_id,
					})),
				}));
			}
			const chain = {
				sort(spec) {
					if (spec?.["user.user_id"] === -1) {
						rows = [...rows].sort((left, right) => {
							const maxLeft = Math.max(
								...(left.user || []).map((entry) => Number(entry.user_id) || 0),
								0
							);
							const maxRight = Math.max(
								...(right.user || []).map((entry) => Number(entry.user_id) || 0),
								0
							);
							return maxRight - maxLeft;
						});
					}
					return chain;
				},
				limit(count) {
					rows = rows.slice(0, count);
					return chain;
				},
				lean: async () => rows,
			};
			return chain;
		},

		async findOne(query, projection) {
			const doc = state.users.find((candidate) =>
				userFilterMatch(candidate, query)
			);
			if (!doc) return null;
			const copy = cloneValue(doc);
			const userFields = projection
				? Object.keys(projection).filter(
						(key) => key.startsWith("user.") && projection[key]
				  )
				: [];
			if (userFields.length > 0) {
				const fields = userFields.map((key) => key.slice("user.".length));
				copy.user = (copy.user || []).map((entry) => {
					const projected = {};
					for (const field of fields) {
						if (entry[field] !== undefined) {
							projected[field] = cloneValue(entry[field]);
						}
					}
					return projected;
				});
			}
			return copy;
		},

		async updateOne(filter, update = {}) {
			if (
				update.$set &&
				Object.keys(update.$set).some((path) => path.includes(".$.")) &&
				!Object.keys(filter || {}).some((key) => key.startsWith("user."))
			) {
				throw new Error(
					"The positional operator did not find the match needed from the query"
				);
			}
			const doc = state.users.find((candidate) =>
				userFilterMatch(candidate, filter)
			);
			if (!doc) return { matchedCount: 0 };
			if (update.$set) {
				const index = pickUserIndex(doc, filter);
				for (const [path, value] of Object.entries(update.$set)) {
					if (path.startsWith("user.$.")) {
						const field = path.slice("user.$.".length);
						if (!doc.user[index]) doc.user[index] = {};
						doc.user[index][field] = cloneValue(value);
					} else if (path.startsWith("user.")) {
						const parts = path.split(".");
						const field = parts.slice(2).join(".");
						if (!doc.user[Number(parts[1])]) doc.user[Number(parts[1])] = {};
						doc.user[Number(parts[1])][field] = cloneValue(value);
					} else {
						doc[path] = cloneValue(value);
					}
				}
			}
			if (update.$push) {
				if (update.$push.transactions !== undefined) {
					doc.transactions = [
						...(doc.transactions || []),
						cloneValue(update.$push.transactions),
					];
				}
				if (update.$push.buyers !== undefined) {
					doc.buyers = [...(doc.buyers || []), cloneValue(update.$push.buyers)];
				}
			}
			return { matchedCount: 1 };
		},

		async create(doc) {
			const data = cloneValue(doc);
			if (data.user && !Array.isArray(data.user)) {
				data.user = [data.user];
			}
			for (const existing of state.users) {
				for (const entry of existing.user || []) {
					if (
						entry.user_id !== undefined &&
						entry.user_id === data.user?.[0]?.user_id
					) {
						const error = new Error("duplicate user_id");
						error.code = 11000;
						throw error;
					}
					if (
						normalizeEmail(entry.email) &&
						normalizeEmail(entry.email) ===
							normalizeEmail(data.user?.[0]?.email)
					) {
						const error = new Error("duplicate email");
						error.code = 11000;
						throw error;
					}
					if (
						entry.auth0Sub &&
						entry.auth0Sub === data.user?.[0]?.auth0Sub
					) {
						const error = new Error("duplicate auth0Sub");
						error.code = 11000;
						throw error;
					}
				}
			}
			const stored = {
				...data,
				_id: `user-doc-${state.users.length + 1}`,
			};
			state.users.push(stored);
			return cloneValue(stored);
		},
	};

	function ModelDetails(doc = {}) {
		Object.assign(this, cloneValue(doc));
	}
	ModelDetails.prototype.save = async function save() {
		if (
			state.models.some(
				(model) => Number(model.model_id) === Number(this.model_id)
			)
		) {
			const error = new Error("duplicate model_id");
			error.code = 11000;
			throw error;
		}
		const stored = {
			...cloneValue(this),
			_id: `model-doc-${state.models.length + 1}`,
		};
		state.models.push(stored);
		return cloneValue(stored);
	};
	ModelDetails.find = async (query = {}, projection) =>
		state.models
			.filter((doc) => {
				if (query.model_id !== undefined) {
					return Number(doc.model_id) === Number(query.model_id);
				}
				return true;
			})
			.map((doc) => projectBuyers(cloneValue(doc), projection));
	ModelDetails.findOne = (query = {}, projection) => {
		if (!query || Object.keys(query).length === 0) {
			const sorted = [...state.models].sort(
				(left, right) => Number(right.model_id) - Number(left.model_id)
			);
			const top = sorted.length ? { model_id: sorted[0].model_id } : null;
			const chain = {
				sort() {
					return chain;
				},
				lean: async () => top,
			};
			return chain;
		}
		const doc = state.models.find(
			(model) => Number(model.model_id) === Number(query.model_id)
		);
		return Promise.resolve(
			doc ? projectBuyers(cloneValue(doc), projection) : null
		);
	};
	ModelDetails.findOneAndUpdate = async (filter, update = {}, options) => {
		const doc = state.models.find(
			(model) => Number(model.model_id) === Number(filter.model_id)
		);
		if (!doc) return null;
		if (update.$push?.buyers !== undefined) {
			doc.buyers = [...(doc.buyers || []), cloneValue(update.$push.buyers)];
		}
		if (update.$set) {
			for (const [key, value] of Object.entries(update.$set)) {
				if (key === "buyers") {
					doc.buyers = cloneValue(value);
				} else {
					doc[key] = cloneValue(value);
				}
			}
		}
		if (options?.new === true) return cloneValue(doc);
		return cloneValue(doc);
	};
	ModelDetails.updateOne = async (filter, update = {}) => {
		const doc = state.models.find((model) => {
			if (filter._id !== undefined) {
				return String(model._id) === String(filter._id);
			}
			if (filter.model_id !== undefined) {
				return Number(model.model_id) === Number(filter.model_id);
			}
			return true;
		});
		if (!doc) return { matchedCount: 0 };
		if (update.$set) {
			for (const [key, value] of Object.entries(update.$set)) {
				doc[key] = cloneValue(value);
			}
		}
		return { matchedCount: 1 };
	};

	return { UserDetails, ModelDetails, state };
}
