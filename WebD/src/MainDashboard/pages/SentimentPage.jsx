import React, { useRef, useState } from "react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import { normalizeSentiment } from "../../lib/mappers";
import {
  DEFAULT_SENTIMENT_THRESHOLDS,
  loadSentimentPreferences,
  normalizeSentimentThresholds,
  saveSentimentPreferences,
  sentimentAlerts,
  sentimentLabel,
} from "../../lib/sentiment";
import useApi from "../../hooks/useApi";
import {
  Button,
  DataTable,
  Field,
  PageHeader,
  StateMessage,
} from "../../components/ui";

const mapWithConcurrency = async (items, limit, worker) => {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(Math.max(1, limit), items.length) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index], index);
      }
    }
  );
  await Promise.all(runners);
  return results;
};

const fetchSentimentRows = (symbols, signal) =>
  mapWithConcurrency(symbols, 3, async (symbol) => {
    try {
      const result = await api.getSentiment(symbol, signal);
      const score = normalizeSentiment(result);
      if (score === null) {
        return {
          id: symbol,
          symbol,
          score: null,
          error: "No sentiment data returned.",
        };
      }
      return { id: symbol, symbol, score, error: null };
    } catch (err) {
      if (err?.name === "AbortError" || signal?.aborted) throw err;
      const message =
        typeof err?.message === "string" && err.message.trim()
          ? err.message.trim()
          : "Unavailable";
      return { id: symbol, symbol, score: null, error: message };
    }
  });

const SentimentPage = () => {
  const [preferences, setPreferences] = useState(loadSentimentPreferences);
  const symbolsRef = useRef(preferences.symbols);
  const { data, loading, error, retry, setData } = useApi(
    (signal) => fetchSentimentRows(symbolsRef.current, signal),
    []
  );
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const thresholds = preferences.thresholds;
  const rows = Array.isArray(data) ? data : [];
  const failedRows = rows.filter((row) => row?.error);
  const alerts = sentimentAlerts(rows, thresholds);

  const updatePreferences = (updater) => {
    setPreferences((previous) => {
      const next = updater(previous);
      saveSentimentPreferences(next);
      return next;
    });
  };

  const updateThreshold = (key, rawValue) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    updatePreferences((previous) => {
      const candidate = {
        ...previous.thresholds,
        [key]: parsed,
      };
      if (
        candidate.bearish < 0 ||
        candidate.bullish > 1 ||
        candidate.bearish >= candidate.bullish
      ) {
        return previous;
      }
      return {
        ...previous,
        thresholds: normalizeSentimentThresholds(candidate),
      };
    });
  };

  const handleAddSymbol = async (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      const message = "Enter a symbol or company name to search.";
      setSearchError(message);
      toast.error(message);
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const results = await api.fmpSearch(trimmed);
      const found = (Array.isArray(results) ? results : [])
        .map((item) => item?.symbol)
        .filter((symbol) => typeof symbol === "string" && symbol.trim());
      if (found.length === 0) {
        const message = `No symbols found for "${trimmed}".`;
        setSearchError(message);
        toast.error(message);
        return;
      }
      const existing = new Set(rows.map((row) => row.symbol));
      const fresh = found.filter((symbol) => !existing.has(symbol));
      if (fresh.length === 0) {
        const message = "That symbol is already in the list.";
        setSearchError(message);
        toast.error(message);
        return;
      }
      const added = await fetchSentimentRows(fresh, undefined);
      setData((prev) => [...(Array.isArray(prev) ? prev : []), ...added]);
      symbolsRef.current = Array.from(
        new Set([...symbolsRef.current, ...fresh])
      );
      updatePreferences((previous) => ({
        ...previous,
        symbols: Array.from(new Set([...previous.symbols, ...fresh])),
      }));
      setQuery("");
    } catch (err) {
      const message =
        typeof err?.message === "string" && err.message.trim()
          ? err.message.trim()
          : "Symbol search failed. Try again.";
      setSearchError(message);
      toast.error(message);
    } finally {
      setSearching(false);
    }
  };

  const scoreLabel = (row) => sentimentLabel(row.score, thresholds);

  const columns = [
    { key: "symbol", label: "Symbol", align: "left", sortable: true },
    {
      key: "score",
      label: "Score",
      align: "right",
      sortable: true,
      render: (row) =>
        row.score === null ? "n/a" : row.score.toFixed(2),
    },
    {
      key: "sentiment",
      label: "Sentiment",
      align: "left",
      render: (row) => (row.error ? "Unavailable" : scoreLabel(row)),
    },
    ...(failedRows.length > 0
      ? [
          {
            key: "error",
            label: "Error",
            align: "left",
            render: (row) =>
              row.error ? (
                <span className="text-negative">{row.error}</span>
              ) : (
                "OK"
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Sentiment"
        description="Live news sentiment scores for tracked symbols from recent Finnhub headlines."
      />

      <form
        onSubmit={handleAddSymbol}
        className="flex flex-wrap items-start gap-3"
        noValidate
      >
        <Field
          label="Add a symbol"
          htmlFor="sentiment-search"
          className="w-full max-w-xs"
          error={searchError || undefined}
        >
          <input
            id="sentiment-search"
            className="h-10 w-full rounded-md border border-line bg-deep px-3 text-fg placeholder:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            type="text"
            placeholder="e.g. AMD or Apple"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (searchError) setSearchError(null);
            }}
          />
        </Field>
        <Button type="submit" loading={searching} disabled={searching}>
          Add symbol
        </Button>
      </form>

      <div className="flex flex-wrap items-end gap-4 rounded-md border border-line bg-card p-3">
        <label
          htmlFor="sentiment-bearish-threshold"
          className="text-xs text-secondary"
        >
          Bearish below
          <input
            id="sentiment-bearish-threshold"
            aria-label="Bearish threshold"
            type="number"
            min="0"
            max="1"
            step="0.05"
            value={thresholds.bearish}
            onChange={(event) =>
              updateThreshold("bearish", event.target.value)
            }
            className="ml-2 h-8 w-20 rounded-md border border-line bg-deep px-2 text-sm text-fg"
          />
        </label>
        <label
          htmlFor="sentiment-bullish-threshold"
          className="text-xs text-secondary"
        >
          Bullish above
          <input
            id="sentiment-bullish-threshold"
            aria-label="Bullish threshold"
            type="number"
            min="0"
            max="1"
            step="0.05"
            value={thresholds.bullish}
            onChange={(event) =>
              updateThreshold("bullish", event.target.value)
            }
            className="ml-2 h-8 w-20 rounded-md border border-line bg-deep px-2 text-sm text-fg"
          />
        </label>
        <button
          type="button"
          className="text-xs text-muted underline"
          onClick={() =>
            updatePreferences((previous) => ({
              ...previous,
              thresholds: { ...DEFAULT_SENTIMENT_THRESHOLDS },
            }))
          }
        >
          Reset thresholds
        </button>
      </div>

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          message={error.message}
          onRetry={retry}
          retryLabel="Retry"
        />
      )}

      {!loading && !error && failedRows.length > 0 && (
        <StateMessage
          state="error"
          title="Some symbols could not be loaded"
          message={`${failedRows.map((row) => row.symbol).join(", ")}: ${failedRows[0].error}`}
          onRetry={retry}
          retryLabel="Retry"
        />
      )}

      {!loading && !error && alerts.length > 0 && (
        <p role="status" className="text-sm text-secondary">
          Threshold alerts:{" "}
          {alerts
            .map(
              (row) =>
                `${row.symbol} (${sentimentLabel(row.score, thresholds)})`
            )
            .join(", ")}
        </p>
      )}

      {!loading && !error && (
        <DataTable
          columns={columns}
          rows={rows}
          pageSize={15}
          emptyMessage="No sentiment rows available."
        />
      )}
    </div>
  );
};

export default SentimentPage;
