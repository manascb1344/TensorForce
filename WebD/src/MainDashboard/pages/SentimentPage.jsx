import React, { useState } from "react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import { normalizeSentiment } from "../../lib/mappers";
import useApi from "../../hooks/useApi";
import {
  Button,
  DataTable,
  Field,
  PageHeader,
  StateMessage,
} from "../../components/ui";

const BASE_SYMBOLS = [
  "AAPL",
  "TSLA",
  "GOOGL",
  "MSFT",
  "AMZN",
  "GME",
  "META",
  "NFLX",
  "NVDA",
  "NKE",
];

const sentimentLabel = (score) => {
  if (score === null) return "n/a";
  if (score < 0.4) return "Bearish";
  if (score > 0.75) return "Bullish";
  return "Neutral";
};

const fetchSentimentRows = (symbols, signal) =>
  Promise.all(
    symbols.map(async (symbol) => {
      try {
        const result = await api.fmpSentiment(symbol, signal);
        const score = normalizeSentiment(
          Array.isArray(result) ? result[0]?.stocktwitsSentiment : null
        );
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
    })
  );

const SentimentPage = () => {
  const { data, loading, error, retry, setData } = useApi(
    (signal) => fetchSentimentRows(BASE_SYMBOLS, signal),
    []
  );
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const rows = Array.isArray(data) ? data : [];
  const failedRows = rows.filter((row) => row?.error);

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

  const scoreLabel = (row) => sentimentLabel(row.score);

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
        description="Social sentiment scores for tracked symbols from StockTwits data."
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
