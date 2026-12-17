import React, { useEffect, useState } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import useApi from "../../hooks/useApi";
import {
  Button,
  Card,
  Field,
  PageHeader,
  StateMessage,
} from "../../components/ui";

const Profile = () => {
  const { user } = useAuth0();
  const email = user?.email;

  const fetcher = (signal) =>
    email ? api.getKeys(email, signal) : Promise.resolve(null);
  const { data, loading, error, retry } = useApi(fetcher, [email]);

  const [showForm, setShowForm] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [draftKey, setDraftKey] = useState("");
  const [draftSecret, setDraftSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const storedKey = data?.apiKey ?? null;
  const storedSecret = data?.apiSecretKey ?? null;

  useEffect(() => {
    setDraftKey(storedKey ?? "");
    setDraftSecret(storedSecret ?? "");
  }, [storedKey, storedSecret]);

  const openForm = () => {
    setDraftKey(storedKey ?? "");
    setDraftSecret(storedSecret ?? "");
    setSaveError(null);
    setShowForm(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!email) {
      setSaveError("Sign in before updating credentials.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateKeys({
        email,
        apiKey: draftKey.trim() || null,
        apiSecretKey: draftSecret.trim() || null,
      });
      toast.success("Credentials updated.");
      setShowForm(false);
      retry();
    } catch (err) {
      setSaveError(
        err?.message || "Could not save credentials. Try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const initials = (user?.name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Profile"
        description="Your account details and Alpaca API credentials."
      />

      <Card className="flex flex-wrap items-center gap-4 p-5">
        {user?.picture ? (
          <img
            src={user.picture}
            alt=""
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-full border border-line object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-raised text-base font-medium text-secondary"
          >
            {initials}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-fg">
            {user?.name ?? "Not signed in"}
          </p>
          <p className="truncate text-sm text-secondary">
            {email ?? "Sign in to manage your credentials."}
          </p>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-fg">
            Alpaca credentials
          </h2>
          <Button variant="secondary" onClick={openForm}>
            Update credentials
          </Button>
        </div>

        {loading && <StateMessage state="loading" />}

        {!loading && error && (
          <StateMessage
            state="error"
            message={error.message}
            onRetry={retry}
          />
        )}

        {!loading && !error && (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-sm text-muted">API key</dt>
              <dd className="num mt-1 truncate text-sm text-fg">
                {storedKey || "Not set"}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted">API secret</dt>
              <dd className="num mt-1 truncate text-sm text-fg">
                {storedSecret
                  ? showSecret
                    ? storedSecret
                    : "*".repeat(Math.min(storedSecret.length, 16))
                  : "Not set"}
              </dd>
              {storedSecret && (
                <button
                  type="button"
                  onClick={() => setShowSecret((shown) => !shown)}
                  className="mt-1 text-xs text-secondary underline-offset-2 hover:text-fg hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {showSecret ? "Hide" : "Show"}
                </button>
              )}
            </div>
          </dl>
        )}

        {showForm && (
          <form
            onSubmit={handleSave}
            className="flex flex-col gap-3 border-t border-line pt-4"
            noValidate
          >
            <Field
              label="API key"
              htmlFor="profile-api-key"
              value={draftKey}
              onChange={(event) => setDraftKey(event.target.value)}
            />
            <Field
              label="API secret"
              htmlFor="profile-api-secret"
              type="password"
              value={draftSecret}
              onChange={(event) => setDraftSecret(event.target.value)}
            />
            {saveError && (
              <p role="alert" className="text-sm text-negative">
                {saveError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" loading={saving} disabled={saving}>
                Save credentials
              </Button>
              <Button
                variant="ghost"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
};

export default Profile;
