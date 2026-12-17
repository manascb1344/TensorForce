import React, { useCallback, useState } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import { currency } from "../../lib/format";
import { getModelMetric } from "../../lib/mappers";
import useApi from "../../hooks/useApi";
import {
  Button,
  Card,
  PageHeader,
  StateMessage,
} from "../../components/ui";

const Shop = () => {
  const { user } = useAuth0();
  const email = user?.email;
  const [pendingId, setPendingId] = useState(null);

  const fetcher = useCallback(
    (signal) =>
      Promise.all([
        api.fetchModels(signal),
        email ? api.getKeys(email, signal) : Promise.resolve(null),
      ]).then(([models, keys]) => ({ models, keys })),
    [email]
  );
  const { data, loading, error, retry } = useApi(fetcher, [email]);

  const models = Array.isArray(data?.models?.modeldetails)
    ? data.models.modeldetails
    : Array.isArray(data?.models)
      ? data.models
      : [];

  const apiKey = data?.keys?.apiKey ?? null;
  const apiSecretKey = data?.keys?.apiSecretKey ?? null;
  const hasCredentials = Boolean(apiKey && apiSecretKey);

  const handleGetModel = async (model) => {
    if (!email) {
      toast.error("Sign in to get a model.");
      return;
    }
    if (!hasCredentials) {
      toast.error(
        "Set your Alpaca API credentials on the Profile page before getting a model."
      );
      return;
    }
    setPendingId(model.model_id);
    try {
      const buyers = await api.getBuyers(model.model_id);
      const buyerList = Array.isArray(buyers) ? buyers : [];
      const alreadyOwned = buyerList.some(
        (buyer) => buyer && buyer.apiKey === apiKey
      );
      if (alreadyOwned) {
        toast.error("You already own this model.");
        return;
      }
      await api.addBuyer(model.model_id, { apiKey, apiSecretKey });
      toast.success(
        `"${model.model_name ?? "Model"}" added to your account.`
      );
    } catch (err) {
      toast.error(
        err?.message || "Could not complete the purchase. Try again."
      );
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Shop"
        description="Browse models contributed to the marketplace and add one to your account."
      />

      {loading && <StateMessage state="loading" />}

      {!loading && error && (
        <StateMessage
          state="error"
          title="Could not load models"
          message={error.message}
          onRetry={retry}
        />
      )}

      {!loading && !error && models.length === 0 && (
        <StateMessage
          state="empty"
          title="No models listed"
          message="No models have been contributed to the marketplace yet."
        />
      )}

      {!loading && !error && models.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {models.map((model) => {
            const accuracy = getModelMetric(model, "accuracy");
            const precision = getModelMetric(model, "precision");
            const isPending = pendingId === model.model_id;
            const description =
              typeof model.description === "string" && model.description.trim()
                ? model.description
                : "No description provided.";
            return (
              <Card
                as="li"
                key={model.model_id ?? model.model_name}
                className="flex flex-col gap-3 p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-base font-semibold text-fg">
                    {model.model_name ?? "Untitled model"}
                  </h2>
                  <p className="num shrink-0 text-sm text-fg">
                    {currency(model.price)}
                  </p>
                </div>
                <p className="text-sm text-secondary">{description}</p>
                <dl className="flex gap-6 text-sm">
                  <div>
                    <dt className="text-muted">Accuracy</dt>
                    <dd className="num text-fg">{accuracy}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Precision</dt>
                    <dd className="num text-fg">{precision}</dd>
                  </div>
                </dl>
                <div className="mt-auto pt-1">
                  <Button
                    onClick={() => handleGetModel(model)}
                    disabled={pendingId !== null}
                    loading={isPending}
                    className="w-full"
                  >
                    Get model
                  </Button>
                </div>
              </Card>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Shop;
