import React, { useMemo } from "react";
import * as api from "../../lib/api";
import { mapOrder } from "../../lib/mappers";
import { date, time } from "../../lib/format";
import useApi from "../../hooks/useApi";
import { DataTable, PageHeader, StateMessage } from "../../components/ui";

const Orders = () => {
  const { data, loading, error, retry } = useApi((signal) =>
    api.getOrders({}, signal)
  );

  const payloadValid = Array.isArray(data);
  const rows = useMemo(
    () => (payloadValid ? data.map(mapOrder) : []),
    [data, payloadValid]
  );

  const columns = [
    { key: "symbol", label: "Symbol", align: "left", sortable: true, filterable: true },
    { key: "side", label: "Side", align: "left", sortable: true, filterable: true },
    { key: "type", label: "Type", align: "left", sortable: true, filterable: true },
    {
      key: "qty",
      label: "Quantity",
      type: "number",
      align: "right",
      sortable: true,
    },
    {
      key: "status",
      label: "Status",
      type: "status",
      align: "left",
      sortable: true,
      filterable: true,
    },
    {
      key: "createdAt",
      label: "Created",
      align: "left",
      sortable: true,
      render: (row) =>
        row.createdAt
          ? `${date(row.createdAt)} ${time(row.createdAt)}`
          : "n/a",
    },
    {
      key: "filledAt",
      label: "Filled",
      align: "left",
      sortable: true,
      render: (row) =>
        row.filledAt
          ? `${date(row.filledAt)} ${time(row.filledAt)}`
          : "n/a",
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Orders"
        description="Order history from your paper trading account, newest activity first."
      />

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          title="Could not load orders"
          message={error.message}
          onRetry={retry}
        />
      )}

      {!loading && !error && !payloadValid && (
        <StateMessage
          state="error"
          title="Could not load orders"
          message="The orders response was malformed."
          onRetry={retry}
        />
      )}

      {!loading && !error && payloadValid && (
        <DataTable
          columns={columns}
          rows={rows}
          pageSize={15}
          emptyMessage="No orders placed yet."
        />
      )}
    </div>
  );
};

export default Orders;
