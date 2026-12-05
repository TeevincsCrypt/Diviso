import { Link } from "react-router-dom";
import { scheduleStatus, type ScheduleView } from "../lib/views";
import { formatDateTime, relativeTime } from "../lib/format";
import { Amount } from "./ui";

export function ScheduleRow({ s }: { s: ScheduleView }) {
  const st = scheduleStatus(s);
  return (
    <Link to={`/s/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 hover:border-wine-300">
      <div>
        <p className="font-semibold">{s.name}</p>
        <p className="text-xs text-muted">
          #{s.id.toString()} · {s.recipients.length} recipients · {Number(s.paidCount)}/{s.dueTimes.length} paid
          {(st === "due" || st === "upcoming") && ` · next ${formatDateTime(s.nextDueTime, false)} (${relativeTime(s.nextDueTime)})`}
        </p>
      </div>
      <Amount value={s.amountPerPayment} className="text-sm font-semibold" />
    </Link>
  );
}
