import React, { useMemo } from "react";
import * as api from "../../lib/api";
import { normalizeNewsItem } from "../../lib/mappers";
import { date, time } from "../../lib/format";
import useApi from "../../hooks/useApi";
import { Card, PageHeader, StateMessage } from "../../components/ui";

const NewsItem = ({ item, first = false }) => (
  <Card as="article" className="flex h-full flex-col gap-3 p-4">
    {item.imageUrl && (
      <img
        src={item.imageUrl}
        alt=""
        loading={first ? "eager" : "lazy"}
        fetchpriority={first ? "high" : "auto"}
        className="h-40 w-full rounded-md border border-line object-cover"
      />
    )}
    <div className="flex flex-wrap gap-1">
      {item.symbols.map((symbol) => (
        <span
          key={symbol}
          className="rounded-sm bg-deep px-2 py-0.5 text-xs text-secondary"
        >
          {symbol}
        </span>
      ))}
    </div>
    <h2 className="text-lg font-semibold leading-snug text-fg">
      {item.url ? (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {item.headline}
        </a>
      ) : (
        item.headline
      )}
    </h2>
    {item.summary && (
      <p className="text-sm text-secondary">{item.summary}</p>
    )}
    <div className="mt-auto flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted">
      <span>{item.source}</span>
      {item.author !== "n/a" && <span>{item.author}</span>}
      <span>
        {item.createdAt
          ? `${date(item.createdAt)} ${time(item.createdAt)}`
          : "n/a"}
      </span>
    </div>
    {item.url && (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        Read article
      </a>
    )}
  </Card>
);

const News = () => {
  const { data, loading, error, retry } = useApi((signal) =>
    api.getNews(signal)
  );

  const payloadValid =
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Array.isArray(data.news);

  const items = useMemo(() => {
    if (!payloadValid) return [];
    return data.news.map((item, index) => normalizeNewsItem(item, index));
  }, [data, payloadValid]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="News"
        description="Latest market headlines gathered by the TensorForce backend."
      />

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          title="Could not load news"
          message={error.message}
          onRetry={retry}
        />
      )}

      {!loading && !error && !payloadValid && (
        <StateMessage
          state="error"
          title="Could not load news"
          message="The news response was malformed."
          onRetry={retry}
        />
      )}

      {!loading && !error && payloadValid && items.length === 0 && (
        <StateMessage
          state="empty"
          title="No news yet"
          message="Headlines will appear here once the backend publishes them."
        />
      )}

      {!loading && !error && payloadValid && items.length > 0 && (
        <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <NewsItem key={item.id} item={item} first={index === 0} />
          ))}
        </div>
      )}
    </div>
  );
};

export default News;
