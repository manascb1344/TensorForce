import React, { useState } from "react";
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

const MAX_KEY_LENGTH = 512;
const KEY_MASK = "••••••••";

const deriveKeyStatus = (payload) => ({
  hasApiKey:
    typeof payload?.apiKey === "string" &&
    payload.apiKey.trim().length > 0,
  hasApiSecretKey:
    typeof payload?.apiSecretKey === "string" &&
    payload.apiSecretKey.trim().length > 0,
});

const describeSaveError = (error) => {
  const status = error?.status;
  if (status === 400) {
    return "Enter a valid Alpaca API key and secret and try again.";
  }
  if (status === 401) {
    return "Your session has expired. Sign in again to update credentials.";
  }
  if (status === 403) {
    return "You are not allowed to update these credentials.";
  }
  if (status === 404) {
    return "Your profile could not be found. Sign in again and try again.";
  }
  if (status === 503) {
    return "Credential storage is temporarily unavailable. Try again later.";
  }
  return error?.message || "Could not save credentials. Try again.";
};

const Profile = () => {
  const { user } = useAuth0();
  const email = user?.email;

  const fetcher = (signal) =>
    email
      ? api.getKeys(email, signal).then(deriveKeyStatus)
      : Promise.resolve({ hasApiKey: false, hasApiSecretKey: false });
  const { data, loading, error, retry } = useApi(fetcher, [email], {
    enabled: Boolean(email),
  });

  const [showForm, setShowForm] = useState(false);
  const [draftKey, setDraftKey] = useState("");
  const [draftSecret, setDraftSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const hasApiKey = Boolean(data?.hasApiKey);
  const hasApiSecretKey = Boolean(data?.hasApiSecretKey);

  const openForm = () => {
    setDraftKey("");
    setDraftSecret("");
    setSaveError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setDraftKey("");
    setDraftSecret("");
    setSaveError(null);
    setShowForm(false);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!email) {
      setSaveError("Sign in before updating credentials.");
      return;
    }
    const apiKey = draftKey.trim();
    const apiSecretKey = draftSecret.trim();
    if (!apiKey || !apiSecretKey) {
      setSaveError("Enter both an Alpaca API key and API secret.");
      return;
    }
    if (apiKey.length > MAX_KEY_LENGTH || apiSecretKey.length > MAX_KEY_LENGTH) {
      setSaveError(
        `API key and secret must be ${MAX_KEY_LENGTH} characters or fewer.`
      );
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateKeys({ apiKey, apiSecretKey });
      toast.success("Credentials updated.");
      setShowForm(false);
      setDraftKey("");
      setDraftSecret("");
      retry();
    } catch (err) {
      setSaveError(describeSaveError(err));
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
          <Button
            variant="secondary"
            onClick={openForm}
            disabled={!email}
          >
            Update credentials
          </Button>
        </div>

        {!email && (
          <StateMessage
            state="error"
            title="Sign in required"
            message="Sign in to view and update your Alpaca credentials."
          />
        )}

        {email && loading && <StateMessage state="loading" />}

        {email && !loading && error && (
          <StateMessage
            state="error"
            title="Could not load credentials"
            message={error.message}
            onRetry={retry}
          />
        )}

        {email && !loading && !error && (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-sm text-muted">API key</dt>
              <dd className="num mt-1 flex items-center gap-2 truncate text-sm text-fg">
                {hasApiKey ? (
                  <>
                    <span aria-hidden="true" className="tracking-widest">
                      {KEY_MASK}
                    </span>
                    <span>Configured</span>
                  </>
                ) : (
                  "Not set"
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-sm text-muted">API secret</dt>
              <dd className="num mt-1 flex items-center gap-2 truncate text-sm text-fg">
                {hasApiSecretKey ? (
                  <>
                    <span aria-hidden="true" className="tracking-widest">
                      {KEY_MASK}
                    </span>
                    <span>Configured</span>
                  </>
                ) : (
                  "Not set"
                )}
              </dd>
            </div>
          </dl>
        )}

        {showForm && email && (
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
              autoComplete="off"
              required
              disabled={saving}
            />
            <Field
              label="API secret"
              htmlFor="profile-api-secret"
              type="password"
              value={draftSecret}
              onChange={(event) => setDraftSecret(event.target.value)}
              autoComplete="off"
              required
              disabled={saving}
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
                onClick={closeForm}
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
