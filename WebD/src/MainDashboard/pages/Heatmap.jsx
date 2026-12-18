import React, { useMemo } from "react";
import CalendarHeatmap from "react-calendar-heatmap";
import "react-calendar-heatmap/dist/styles.css";
import * as api from "../../lib/api";
import { heatmapClassIndex } from "../../lib/mappers";
import useApi from "../../hooks/useApi";
import { Card, PageHeader, StateMessage } from "../../components/ui";

const Heatmap = () => {
  const { data, loading, error, retry } = useApi((signal) =>
    api.getPortfolioHistory({ period: "1A", timeframe: "1D" }, signal)
  );

  const payloadValid =
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Array.isArray(data.timestamp) &&
    Array.isArray(data.profit_loss);

  const values = useMemo(() => {
    if (!payloadValid) return { points: [], maxAbs: 0 };
    const timestamps = data.timestamp;
    const profitLoss = data.profit_loss;

    const points = timestamps
      .map((ts, i) => {
        const parsed = new Date(Number(ts) * 1000);
        if (Number.isNaN(parsed.getTime())) return null;
        const value = Number(profitLoss[i]);
        return {
          date: parsed.toISOString().split("T")[0],
          count: Number.isFinite(value) ? value : 0,
        };
      })
      .filter(Boolean);

    const maxAbs = points.reduce(
      (max, point) => Math.max(max, Math.abs(point.count)),
      0
    );

    return { points, maxAbs };
  }, [data, payloadValid]);

  const classForValue = (value) => {
    if (!value || values.points.length === 0) return "color-empty";
    const index = heatmapClassIndex(value.count, values.maxAbs);
    if (index === 0) return "color-empty";
    return value.count > 0
      ? `heatmap-pos-${index}`
      : `heatmap-neg-${index}`;
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Heatmap"
        description="Daily profit and loss over the past year. Deeper green means a stronger gain, deeper red a stronger loss."
      />

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          title="Could not load portfolio history"
          message={error.message}
          onRetry={retry}
        />
      )}

      {!loading && !error && !payloadValid && (
        <StateMessage
          state="error"
          title="Could not load portfolio history"
          message="The portfolio history response was malformed."
          onRetry={retry}
        />
      )}

      {!loading && !error && payloadValid && values.points.length === 0 && (
        <StateMessage
          state="empty"
          title="No history yet"
          message="Daily profit and loss appears here after your account records trading activity."
        />
      )}

      {!loading && !error && payloadValid && values.points.length > 0 && (
        <Card className="p-4">
          <div className="react-calendar-heatmap-fullwidth overflow-x-auto">
            <CalendarHeatmap
              startDate={new Date(values.points[0].date)}
              endDate={new Date(values.points[values.points.length - 1].date)}
              values={values.points}
              classForValue={classForValue}
              showWeekdayLabels
            />
          </div>
          <div className="heatmap-legend mt-3 flex flex-wrap items-center gap-4 text-xs text-secondary">
            <div className="flex items-center gap-1">
              <span>Loss</span>
              {[4, 3, 2, 1].map((level) => (
                <span
                  key={`neg-${level}`}
                  aria-hidden="true"
                  className={`h-3 w-3 rounded-sm heatmap-neg-${level}`}
                />
              ))}
              <span className="h-3 w-3 rounded-sm bg-deep" aria-hidden="true" />
              {[1, 2, 3, 4].map((level) => (
                <span
                  key={`pos-${level}`}
                  aria-hidden="true"
                  className={`h-3 w-3 rounded-sm heatmap-pos-${level}`}
                />
              ))}
              <span>Gain</span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default Heatmap;
