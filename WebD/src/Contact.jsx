import React, { useState } from "react";
import { toast } from "react-toastify";
import { Navbar, Footer } from "./components";
import { Button } from "./components/ui";
import { sendContactEmail } from "./lib/api";
import ToastHost from "./components/ToastHost";

const MAP_SRC =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d241317.11609842432!2d72.74109995794971!3d19.08219783949561!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be7c63066685b67%3A0x737f8c1b14f2d5c1!2sMumbai%2C%20Maharashtra!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin";

const Contact = () => {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      await sendContactEmail(event.target);
      setSent(true);
    } catch (error) {
      const message =
        typeof error?.message === "string" && error.message.trim()
          ? error.message.trim()
          : "The message could not be sent. Check the fields and try again.";
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <Navbar />
      <main className="container flex-1 py-16">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-10">
          <div className="flex flex-col gap-3">
            <h1 className="text-2xl font-semibold text-fg sm:text-3xl">
              Contact
            </h1>
            <p className="max-w-prose text-secondary">
              Questions about models, the paper desk or the marketplace. The
              form sends an email to the maintainers.
            </p>
          </div>

          <div className="grid gap-10 md:grid-cols-2">
            <div className="min-w-0">
              {sent && (
                <div
                  role="status"
                  className="mb-4 rounded-md border border-line bg-card px-4 py-3 text-sm text-positive"
                >
                  Message sent. It lands in the maintainer inbox shortly.
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate={false}>
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="fullName"
                      className="text-sm text-secondary"
                    >
                      Name
                    </label>
                    <input
                      id="fullName"
                      name="fullName"
                      type="text"
                      required
                      autoComplete="name"
                      className="h-11 rounded-md border border-line bg-raised px-3 text-fg outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="email"
                      className="text-sm text-secondary"
                    >
                      Email
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      className="h-11 rounded-md border border-line bg-raised px-3 text-fg outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="message"
                      className="text-sm text-secondary"
                    >
                      Message
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      rows={5}
                      required
                      className="resize-y rounded-md border border-line bg-raised px-3 py-2 text-fg outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus"
                    />
                  </div>

                  <Button type="submit" loading={pending} disabled={pending}>
                    {pending ? "Sending" : "Send message"}
                  </Button>
                </div>
              </form>
            </div>

            <div className="min-w-0">
              <iframe
                title="TensorForce location on Google Maps"
                src={MAP_SRC}
                className="h-72 w-full rounded-lg border border-line"
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </main>
      <Footer />
      <ToastHost />
    </div>
  );
};

export default Contact;
