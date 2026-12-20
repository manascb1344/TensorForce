import React, { useState } from "react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import {
  Button,
  Card,
  Field,
  PageHeader,
} from "../../components/ui";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GITHUB_PATTERN = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;

const initialForm = {
  firstName: "",
  lastName: "",
  email: "",
  repo: "",
  modelName: "",
  price: "",
};

const validate = (form) => {
  const errors = {};
  if (!form.firstName.trim()) errors.firstName = "First name is required.";
  if (!form.lastName.trim()) errors.lastName = "Last name is required.";
  if (!form.email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(form.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (!form.repo.trim()) {
    errors.repo = "GitHub repository is required.";
  } else if (!GITHUB_PATTERN.test(form.repo.trim())) {
    errors.repo = "Enter a GitHub repository URL, e.g. https://github.com/user/repo";
  }
  if (!form.modelName.trim()) errors.modelName = "Model name is required.";
  const price = Number(form.price);
  if (!form.price.trim()) {
    errors.price = "Price is required.";
  } else if (!Number.isFinite(price) || price <= 0) {
    errors.price = "Price must be greater than zero.";
  }
  return errors;
};

const describeSubmitError = (error) => {
  const status = error?.status;
  if (status === 400) {
    return "Check the model name and price, then try again.";
  }
  if (status === 401) {
    return "Your session has expired. Sign in again to submit a model.";
  }
  if (status === 403) {
    return "You are not allowed to submit models.";
  }
  if (status === 413) {
    return "The submission is too large. Shorten the description and try again.";
  }
  if (status === 503) {
    return "Model submissions are temporarily unavailable. Try again later.";
  }
  if (error?.kind === "timeout") {
    return "The submission timed out. Try again.";
  }
  if (error?.kind === "network") {
    return "Network error. Check your connection and try again.";
  }
  const message =
    typeof error?.message === "string" ? error.message.trim() : "";
  return message || "Could not submit the model. Try again.";
};

const Contribute = () => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);
  const [failureMessage, setFailureMessage] = useState(null);

  const setField = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (pending) return;
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setPending(true);
    setFailureMessage(null);
    try {
      const response = await api.addModel({
        model_name: form.modelName.trim(),
        description: `GitHub: ${form.repo.trim()}\nSubmitted by: ${form.firstName.trim()} ${form.lastName.trim()} <${form.email.trim()}>`,
        performance_metrics: [],
        price: Number(form.price),
      });
      if (
        !response ||
        typeof response !== "object" ||
        Array.isArray(response)
      ) {
        const message =
          "Unexpected response from the server. Please try again.";
        setFailureMessage(message);
        toast.error(message);
        return;
      }
      const message =
        typeof response.message === "string" && response.message.trim()
          ? response.message.trim()
          : "Model added to the marketplace.";
      setSuccessMessage(message);
      toast.success(message);
      setForm(initialForm);
    } catch (err) {
      const message = describeSubmitError(err);
      setFailureMessage(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Contribute model"
        description="Submit a trained model to list it on the marketplace."
      />

      <Card className="p-5">
        {successMessage ? (
          <div
            role="status"
            className="flex flex-col items-start gap-2 text-sm text-fg"
          >
            <p className="text-base font-semibold text-fg">
              Submission received
            </p>
            <p className="text-secondary">{successMessage}</p>
            <Button
              variant="secondary"
              onClick={() => {
                setSuccessMessage(null);
                setForm(initialForm);
              }}
            >
              Submit another model
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="First name"
                htmlFor="contribute-first-name"
                value={form.firstName}
                onChange={setField("firstName")}
                error={errors.firstName}
              />
              <Field
                label="Last name"
                htmlFor="contribute-last-name"
                value={form.lastName}
                onChange={setField("lastName")}
                error={errors.lastName}
              />
            </div>
            <Field
              label="Email"
              htmlFor="contribute-email"
              type="email"
              value={form.email}
              onChange={setField("email")}
              error={errors.email}
            />
            <Field
              label="GitHub repo"
              htmlFor="contribute-repo"
              type="url"
              inputMode="url"
              placeholder="https://github.com/username/repo"
              value={form.repo}
              onChange={setField("repo")}
              error={errors.repo}
            />
            <Field
              label="Model name"
              htmlFor="contribute-model-name"
              value={form.modelName}
              onChange={setField("modelName")}
              error={errors.modelName}
            />
            <Field
              label="Price (USD)"
              htmlFor="contribute-price"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={form.price}
              onChange={setField("price")}
              error={errors.price}
              hint="Must be greater than zero."
            />
            {failureMessage && (
              <p role="alert" className="text-sm text-negative">
                {failureMessage}
              </p>
            )}
            <div>
              <Button type="submit" loading={pending} disabled={pending}>
                Submit model
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
};

export default Contribute;
