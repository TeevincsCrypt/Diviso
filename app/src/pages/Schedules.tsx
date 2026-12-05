import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAccount } from "wagmi";
import { useMySchedules } from "../hooks/usePayer";
import { scheduleStatus, type ScheduleStatus } from "../lib/views";
import { ScheduleRow } from "../components/ScheduleRow";
import { AsyncView, Badge, Button, Card, Empty, Notice, PageTitle, inputCls } from "../components/ui";

const GROUPS: { key: ScheduleStatus; title: string; tone: "amber" | "wine" | "green" | "neutral" }[] = [
  { key: "due", title: "Due now", tone: "amber" },
  { key: "upcoming", title: "Upcoming", tone: "wine" },
  { key: "completed", title: "Completed", tone: "green" },
  { key: "cancelled", title: "Cancelled", tone: "neutral" },
];

export function Schedules() {
  const { address } = useAccount();
  const q = useMySchedules();
  const navigate = useNavigate();
  const [lookup, setLookup] = useState("");
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle
        title="Schedules"
        subtitle="Payments you've set up to go out later. Each one is released when due."
        right={<Button onClick={() => navigate("/create?mode=schedule")}>New schedule</Button>}
      />
      <Card className="mb-6">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (/^\d+$/.test(lookup.trim()) && lookup.trim() !== "0") navigate(`/s/${lookup.trim()}`);
          }}
        >
          <input className={inputCls} placeholder="Open any schedule by number, e.g. 3" value={lookup} onChange={(e) => setLookup(e.target.value)} aria-label="Schedule number" />
          <Button variant="secondary" type="submit">
            Open
          </Button>
        </form>
      </Card>
      {!address ? (
        <Notice title="Connect your wallet to see your schedules." />
      ) : (
        <AsyncView
          q={q}
          what="your schedules"
          isEmpty={(d) => d.length === 0}
          empty={<Empty title="No schedules yet" action={{ to: "/create?mode=schedule", label: "Schedule a payment" }}>Set up payroll or bills once; they go out on their own.</Empty>}
        >
          {(list) => (
            <div className="space-y-6">
              {GROUPS.map((g) => {
                const items = list.filter((s) => scheduleStatus(s) === g.key);
                if (!items.length) return null;
                return (
                  <section key={g.key}>
                    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted">
                      {g.title} <Badge tone={g.tone}>{items.length}</Badge>
                    </h2>
                    <div className="space-y-2">
                      {items.map((s) => (
                        <ScheduleRow key={s.id.toString()} s={s} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </AsyncView>
      )}
    </div>
  );
}
