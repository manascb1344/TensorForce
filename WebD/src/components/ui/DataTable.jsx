import React, { useMemo, useState } from "react";
import StateMessage from "./StateMessage";

const formatCell = (value, type) => {
  if (value === null || value === undefined || value === "") return "n/a";
  switch (type) {
    case "number": {
      const n = Number(value);
      return Number.isFinite(n) ? n.toLocaleString() : "n/a";
    }
    case "currency": {
      const n = Number(value);
      return Number.isFinite(n)
        ? n.toLocaleString(undefined, { style: "currency", currency: "USD" })
        : "n/a";
    }
    case "percent": {
      const n = Number(value);
      return Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "n/a";
    }
    case "date":
      return new Date(value).toLocaleDateString();
    case "datetime":
      return new Date(value).toLocaleString();
    default:
      return String(value);
  }
};

const compare = (a, b) => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
};

const numericTypes = new Set(["number", "currency", "percent"]);

const DataTable = ({
  columns,
  rows,
  pageSize = 15,
  emptyMessage = "No rows to display",
  className = "",
}) => {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const active = Object.entries(filters).filter(([, v]) => v.trim() !== "");
    if (active.length === 0) return rows;
    return rows.filter((row) =>
      active.every(([key, needle]) => {
        const cell = row[key];
        return cell !== null && cell !== undefined &&
          String(cell).toLowerCase().includes(needle.toLowerCase());
      })
    );
  }, [rows, filters]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const dir = sortDir === "desc" ? -1 : 1;
    return [...filtered].sort(
      (a, b) => compare(a[sortKey], b[sortKey]) * dir
    );
  }, [filtered, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = sorted.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const toggleSort = (col) => {
    if (sortKey === col.key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
    setPage(0);
  };

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  };

  if (!rows || rows.length === 0) {
    return <StateMessage state="empty" message={emptyMessage} className={className} />;
  }

  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-raised">
              {columns.map((col) => {
                const align =
                  col.align === "right" || (numericTypes.has(col.type) && col.align !== "left")
                    ? "text-right"
                    : col.align === "center"
                      ? "text-center"
                      : "text-left";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      sortKey === col.key
                        ? sortDir === "asc" ? "ascending" : "descending"
                        : col.sortable ? "none" : undefined
                    }
                    className={`px-3 py-2 font-medium text-secondary ${align}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className={`inline-flex items-center gap-1 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${align}`}
                      >
                        {col.label || col.header || col.key}
                        {sortKey === col.key && (
                          <span aria-hidden="true" className="text-xs">
                            {sortDir === "asc" ? "A to Z" : "Z to A"}
                          </span>
                        )}
                      </button>
                    ) : (
                      col.label || col.header || col.key
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr
                key={row.id ?? i}
                className="h-10 border-b border-line last:border-b-0 odd:bg-transparent even:bg-deep"
              >
                {columns.map((col) => {
                  const align =
                    col.align === "right" || (numericTypes.has(col.type) && col.align !== "left")
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left";
                  const raw = row[col.key];
                  const text = col.render ? col.render(row, raw) : formatCell(raw, col.type);
                  const isStatus = col.type === "status";
                  return (
                    <td
                      key={col.key}
                      className={`px-3 py-2 text-fg ${align} ${numericTypes.has(col.type) ? "num" : ""}`}
                    >
                      {isStatus ? (
                        <StatusText value={raw} />
                      ) : (
                        text
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {columns.some((c) => c.filterable) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {columns.filter((c) => c.filterable).map((col) => (
            <label key={col.key} className="flex items-center gap-1 text-xs text-muted">
              <span>{col.label || col.key}</span>
              <input
                type="text"
                value={filters[col.key] || ""}
                onChange={(e) => setFilter(col.key, e.target.value)}
                className="h-10 w-32 rounded-md border border-line bg-deep px-2 text-sm text-fg placeholder:text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                placeholder="Filter"
              />
            </label>
          ))}
        </div>
      )}

      <nav
        aria-label="Table pagination"
        className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-secondary"
      >
        <span>
          {sorted.length === 0
            ? "0 rows"
            : `${safePage * pageSize + 1}-${Math.min((safePage + 1) * pageSize, sorted.length)} of ${sorted.length}`}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="rounded-md border border-line px-3 py-1.5 hover:bg-raised disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Previous
          </button>
          <span aria-live="polite">
            Page {safePage + 1} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={safePage >= pageCount - 1}
            className="rounded-md border border-line px-3 py-1.5 hover:bg-raised disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Next
          </button>
        </div>
      </nav>
    </div>
  );
};

const StatusText = ({ value }) => (
  <span className="inline-flex items-center">
    {value === null || value === undefined || value === "" ? "n/a" : String(value)}
  </span>
);

export default DataTable;
