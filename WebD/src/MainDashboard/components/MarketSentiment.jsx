import React from "react";
import { SentimentGauge } from "../../components/ui";

const MarketSentiment = ({ score, thresholds, meta }) => (
	<div>
		<SentimentGauge score={score} thresholds={thresholds} />
		{meta && typeof meta.articleCount === "number" && (
			<p className="mt-2 text-xs text-muted">
				{meta.articleCount} recent article
				{meta.articleCount === 1 ? "" : "s"}
				{meta.asOf ? ` · ${new Date(meta.asOf).toLocaleString()}` : ""}
			</p>
		)}
	</div>
);

export default MarketSentiment;
