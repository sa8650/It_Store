import { Mail, Newspaper } from "lucide-react";
import { useState } from "react";
import { EMAIL_PLACEHOLDER } from "../../../shared/email-templates";
import { Badge, Button, Empty, FormError, Input, Load, Note, PageHead, Panel, Stats, Switch, Table, Textarea, useForm, useToast } from "../../components/ui";
import { api, type ApiError } from "../../lib/api";
import { shortDate } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";

interface TemplateRow {
  key: string; label: string; when: string; locked: boolean; enabled: boolean;
  subject: string; heading: string; footnote: string;
  builtIn: { subject: string; heading: string; footnote: string };
  customised: boolean; updatedAt: number | null;
}

export function EmailTemplates() {
  useTitle("Email templates");
  const data = useApi<TemplateRow[]>("/admin/email-templates");
  return (
    <div className="space-y-6">
      <PageHead title="Email templates">Change the wording of the emails the shop sends. Leave a box empty to use the built-in text. Write {EMAIL_PLACEHOLDER} to insert the store name.</PageHead>
      <Load of={data}>
        {(rows) => (
          <div className="space-y-4">
            {rows.map((r) => <TemplateEditor key={`${r.key}:${r.updatedAt ?? 0}`} row={r} onChanged={data.reload} />)}
            {rows.length === 0 && <Empty icon={Mail} title="No templates" />}
          </div>
        )}
      </Load>
    </div>
  );
}

function TemplateEditor({ row, onChanged }: { row: TemplateRow; onChanged: () => void }) {
  const toast = useToast();
  const form = useForm({ subject: row.subject, heading: row.heading, footnote: row.footnote, enabled: row.enabled });
  const [testing, setTesting] = useState(false);
  const save = form.submit(async (v) => {
    await api.put(`/admin/email-templates/${row.key}`, v);
    toast("Email saved");
    onChanged();
  });
  const reset = async () => {
    await api.delete(`/admin/email-templates/${row.key}`);
    toast("Built-in wording restored");
    onChanged();
  };
  const test = async () => {
    setTesting(true);
    try {
      const r = await api.post<{ sentTo: string }>(`/admin/email-templates/${row.key}/test`);
      toast(`Test sent to ${r.sentTo}`);
    } catch (e) {
      toast((e as ApiError).message || "The test email could not be sent.");
    } finally { setTesting(false); }
  };
  return (
    <Panel title={row.label} action={row.customised ? <Badge tone="good">Edited</Badge> : <Badge>Built-in</Badge>}>
      <form className="space-y-4" onSubmit={save}>
        <p className="text-sm text-muted">{row.when}</p>
        {row.locked
          ? <Note tone="info">This email is needed for accounts, so it is always sent.</Note>
          : <Switch label="Send this email" checked={form.values.enabled} onChange={(v) => form.set("enabled", v)} />}
        <Input label="Subject" optional hint={`Built-in: ${row.builtIn.subject}`} placeholder={row.builtIn.subject} maxLength={150} {...form.text("subject")} />
        <Input label="Heading" optional hint={`Built-in: ${row.builtIn.heading}`} placeholder={row.builtIn.heading} maxLength={120} {...form.text("heading")} />
        <Textarea label="Closing note" optional rows={3} hint={row.builtIn.footnote ? `Built-in: ${row.builtIn.footnote}` : "Shown at the bottom of the email."} placeholder={row.builtIn.footnote} maxLength={600} {...form.text("footnote")} />
        <FormError message={form.message} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" tone="primary" busy={form.busy}>Save</Button>
          <Button tone="quiet" busy={testing} onClick={test}>Send me a test</Button>
          {row.customised && <Button tone="quiet" onClick={reset}>Restore built-in</Button>}
        </div>
      </form>
    </Panel>
  );
}

interface NewsletterData { counts: { subscribed: number; unsubscribed: number }; items: { id: string; email: string; status: string; createdAt: number }[] }
export function Newsletter() {
  useTitle("Newsletter");
  const data = useApi<NewsletterData>("/admin/newsletter");
  return (
    <div className="space-y-6">
      <PageHead title="Newsletter">People who asked to hear about new products and offers.</PageHead>
      <Load of={data}>
        {(d) => (
          <div className="space-y-6">
            <Stats items={[{ label: "Subscribed", value: d.counts.subscribed }, { label: "Unsubscribed", value: d.counts.unsubscribed }]} />
            <Table rows={d.items} rowKey={(s) => s.id} empty={<Empty icon={Newspaper} title="Nobody has signed up yet" />}
              columns={[{ head: "Email", cell: (s) => s.email }, { head: "Status", cell: (s) => <Badge tone={s.status === "subscribed" ? "good" : "neutral"}>{s.status === "subscribed" ? "Subscribed" : "Unsubscribed"}</Badge> }, { head: "Signed up", cell: (s) => shortDate(s.createdAt) }]} />
          </div>
        )}
      </Load>
    </div>
  );
}
