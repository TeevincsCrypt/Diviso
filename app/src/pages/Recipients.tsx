import { useRef, useState } from "react";
import { getAddress, isAddress } from "viem";
import { loadBook, parseBook, saveBook, type AddressBook } from "../lib/storage";
import { AddressLink, Button, Card, Empty, Field, Notice, PageTitle, inputCls } from "../components/ui";

export function Recipients() {
  const [book, setBook] = useState<AddressBook>(() => loadBook());
  const [addr, setAddr] = useState("");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string }>();
  const file = useRef<HTMLInputElement>(null);

  const update = (b: AddressBook, text?: string) => {
    try {
      saveBook(b);
      setBook(b);
      if (text) setMsg({ tone: "success", text });
    } catch {
      setMsg({ tone: "error", text: "Your browser blocked local storage, so nothing was saved." });
    }
  };

  const add = () => {
    if (!isAddress(addr.trim(), { strict: false })) return setMsg({ tone: "error", text: "That's not a valid 0x address." });
    const a = getAddress(addr.trim());
    update({ ...book, contacts: [...book.contacts.filter((c) => c.address !== a), { address: a, label: label.trim().slice(0, 64) }] }, "Saved.");
    setAddr("");
    setLabel("");
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(book, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "diviso-recipients.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (f: File) => {
    try {
      const incoming = parseBook(JSON.parse(await f.text()));
      const contacts = [...book.contacts];
      for (const c of incoming.contacts) if (!contacts.some((x) => x.address === c.address)) contacts.push(c);
      const teams = [...book.teams.filter((t) => !incoming.teams.some((x) => x.name === t.name)), ...incoming.teams];
      update({ version: 1, contacts, teams }, `Imported ${incoming.contacts.length} contacts and ${incoming.teams.length} teams.`);
    } catch {
      setMsg({ tone: "error", text: "That file isn't a Diviso recipients export." });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="Recipients" subtitle="Saved only in this browser. Nothing is uploaded. Export the file to move it to another device." />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Card>
        <h2 className="font-bold">Add a contact</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <Field label="Address">
            <input className={`${inputCls} mono`} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="0x…" />
          </Field>
          <Field label="Label">
            <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Alice (design)" />
          </Field>
          <Button onClick={add}>Save</Button>
        </div>
      </Card>
      <Card>
        <h2 className="font-bold">Contacts ({book.contacts.length})</h2>
        {book.contacts.length === 0 ? (
          <div className="mt-3">
            <Empty title="No contacts yet">They also get saved when you use “Save as team” on the Pay page.</Empty>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {book.contacts.map((c) => (
              <li key={c.address} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-semibold">{c.label || "—"}</span> <AddressLink address={c.address} />
                </span>
                <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => update({ ...book, contacts: book.contacts.filter((x) => x.address !== c.address) })}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="font-bold">Teams ({book.teams.length})</h2>
        {book.teams.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Save a set of recipients and shares from the Pay page to reuse it.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {book.teams.map((t) => (
              <li key={t.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-semibold">{t.name}</span>{" "}
                  <span className="text-sm text-muted">
                    {t.members.length} people · {t.members.map((m) => `${m.percent}%`).join(" / ")}
                  </span>
                </span>
                <Button variant="ghost" className="px-3 py-1 text-xs" onClick={() => update({ ...book, teams: book.teams.filter((x) => x.name !== t.name) })}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="font-bold">Backup</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportJson}>
            Export JSON
          </Button>
          <Button variant="secondary" onClick={() => file.current?.click()}>
            Import JSON
          </Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void importJson(e.target.files[0])} />
        </div>
      </Card>
    </div>
  );
}
