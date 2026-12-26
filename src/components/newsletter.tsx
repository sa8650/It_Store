import { useState } from "react";
import { Button, FormError, Input, useForm, useToast } from "./ui";
import { api } from "../lib/api";

/** Footer sign-up for the store newsletter. Shows the same thank-you whether or not the address was already on the list. */
export function NewsletterSignup() {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const form = useForm({ email: "" });
  const save = form.submit(async (v) => {
    const r = await api.post<{ message: string }>("/newsletter", { email: v.email });
    setDone(true);
    toast(r.message);
  });
  if (done) return <p className="text-sm text-muted">Thank you. You are on the list.</p>;
  return (
    <form onSubmit={save} className="max-w-md space-y-2" aria-label="Newsletter">
      <p className="font-semibold">Get news about new arrivals and offers</p>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-56 flex-1"><Input label="Email address" type="email" autoComplete="email" required placeholder="you@example.com" {...form.text("email")} /></div>
        <Button type="submit" tone="quiet" busy={form.busy} className="mt-6">Sign up</Button>
      </div>
      <FormError message={form.message} />
    </form>
  );
}
