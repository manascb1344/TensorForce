import React, { useMemo } from "react";
import * as api from "../../lib/api";
import { mapPosition } from "../../lib/mappers";
import useApi from "../../hooks/useApi";
import {
  Card,
  DataTable,
  PageHeader,
  SplitBar,
  StateMessage,
} from "../../components/ui";
import { signed } from "../../lib/format";

const malformedResponse = (message, data) => {
  const error = new Error(message);
  error.kind = "malformed";
  error.code = "MALFORMED_RESPONSE";
  error.status = null;
  error.data = data ?? null;
  return error;
};

const fetchPositionsData = async (signal) => {
  const [positions, account] = await Promise.all([
    api.getPositions(signal),
    api.getAccount(signal),
  ]);
  if (!Array.isArray(positions)) {
    throw malformedResponse(
      "The positions response was malformed.",
      positions
    );
  }
  if (
    !account ||
    typeof account !== "object" ||
    Array.isArray(account)
  ) {
    throw malformedResponse("The account response was malformed.", account);
  }
  return { positions, account };
};

const Positions = () => {
  const { data, loading, error, retry } = useApi(fetchPositionsData, []);

  const positions = useMemo(
    () => (data ? data.positions.map(mapPosition) : []),
    [data]
  );

  const { longExposure, shortExposure, buyingPower } = useMemo(() => {
    let long = 0;
    let short = 0;
    positions.forEach((position) => {
      if (position.side === "short") short += position.exposure;
      else long += position.exposure;
    });
    const power = data ? Number(data.account.buying_power) || 0 : 0;
    return { longExposure: long, shortExposure: short, buyingPower: power };
  }, [positions, data]);

  const used = longExposure + shortExposure;
  const available = Math.max(buyingPower - used, 0);

  const columns = [
    { key: "symbol", label: "Symbol", align: "left", sortable: true },
    {
      key: "quantity",
      label: "Quantity",
      type: "number",
      align: "right",
      sortable: true,
    },
    {
      key: "avgEntryPrice",
      label: "Avg entry",
      type: "currency",
      align: "right",
      sortable: true,
    },
    { key: "side", label: "Side", align: "left", filterable: true },
    {
      key: "marketValue",
      label: "Market value",
      type: "currency",
      align: "right",
      sortable: true,
    },
    {
      key: "unrealizedPl",
      label: "Unrealized P/L",
      align: "right",
      sortable: true,
      render: (row, raw) => (
        <span
          className={`num ${raw > 0 ? "text-positive" : raw < 0 ? "text-negative" : ""}`}
        >
          {signed(raw, { currency: "USD" })}
        </span>
      ),
    },
    {
      key: "currentPrice",
      label: "Current price",
      type: "currency",
      align: "right",
      sortable: true,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Positions"
        description="Open positions with exposure and buying power from your paper trading account."
      />

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          title="Could not load positions"
          message={error.message}
          onRetry={retry}
        />
      )}

      {!loading && !error && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-4">
              <SplitBar
                label="Exposure"
                parts={[
                  {
                    label: "Long",
                    value: longExposure,
                    className: "bg-positive",
                  },
                  {
                    label: "Short",
                    value: shortExposure,
                    className: "bg-negative",
                  },
                ]}
              />
            </Card>
            <Card className="p-4">
              <SplitBar
                label="Buying power"
                parts={[
                  { label: "Used", value: used, className: "bg-accent" },
                  {
                    label: "Available",
                    value: available,
                    className: "bg-raised",
                  },
                ]}
              />
            </Card>
          </div>

          <DataTable
            columns={columns}
            rows={positions}
            pageSize={15}
            emptyMessage="No open positions."
          />
        </>
      )}
    </div>
  );
};

export default Positions;
