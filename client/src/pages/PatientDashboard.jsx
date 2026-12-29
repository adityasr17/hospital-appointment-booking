import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Plus,
  Printer,
  CalendarPlus,
  CalendarClock,
  FileText,
} from "lucide-react";
import { api, useData, today, money, visitLabel } from "../api";
import {
  Modal,
  Tabs,
  Stats,
  Empty,
  DateField,
  State,
  Badge,
} from "../components/Common";
import Times from "../components/Times";

function calendarLink(a) {
  const start = new Date(a.date + "T" + a.slotTime + ":00+05:30");
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MedBook//Appointments//EN",
    "BEGIN:VEVENT",
    "UID:" + a._id + "@medbook",
    "DTSTAMP:" + stamp(new Date()),
    "DTSTART:" + stamp(start),
    "DTEND:" + stamp(new Date(+start + 900000)),
    "SUMMARY:Clinic appointment",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return (
    "data:text/calendar;charset=utf-8," +
    encodeURIComponent(lines.join("\r\n") + "\r\n")
  );
}

function Invoice({ id, close }) {
  const query = useData("patient/invoice/" + id);
  const a = query.data;
  return (
    <Modal title="Invoice" close={close}>
      <State query={query} />
      {a && (
        <div className="stack receipt">
          <div className="spread">
            <strong>MedBook</strong>
            {a.invoiceId}
          </div>
          <p>
            Patient<strong>{a.patientName}</strong>
            {a.patientEmail}
          </p>
          <p>
            Doctor<strong>{a.doctorName}</strong>
            {a.specialization}
          </p>
          <p>
            Consultation<strong>{visitLabel(a)}</strong>
            {a.status}
          </p>
          <div className="spread summary">
            <strong>Amount paid</strong>
            <h2>{money(a.amount)}</h2>
          </div>
          <button className="primary" onClick={() => window.print()}>
            <Printer size={17} />
            Print or save PDF
          </button>
        </div>
      )}
    </Modal>
  );
}

function Edit({ appointment: a, close, done, cancel }) {
  const [date, setDate] = useState(today);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(slot) {
    setBusy(true);
    setError("");
    try {
      const result = await api(
        cancel ? "availability/cancel" : "patient/reschedule",
        { appointmentId: a._id, newDate: date, newSlotTime: slot?.slotTime },
      );
      done(result.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={cancel ? "Cancel this appointment?" : "Reschedule visit"}
      close={close}
    >
      <div className="stack">
        <div className="summary">
          <strong>{a.doctorId?.name}</strong>
          <p>{visitLabel(a)}</p>
        </div>
        {error && <p role="alert">{error}</p>}
        {cancel ? (
          <>
            {a.paymentStatus === "Paid" && a.amount > 0 && (
              <p>Contact reception to request a refund after cancellation.</p>
            )}
            <div className="row">
              <button onClick={close}>Keep visit</button>
              <button className="danger" disabled={busy} onClick={() => save()}>
                Cancel visit
              </button>
            </div>
          </>
        ) : (
          <>
            <DateField value={date} change={setDate} />
            {date && (
              <Times
                key={date}
                date={date}
                doctorId={a.doctorId._id}
                changeDate={setDate}
                busy={busy}
              >
                {(slot) => (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => save(slot)}
                  >
                    Confirm {visitLabel(slot)}
                  </button>
                )}
              </Times>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

export default function Patient({ user }) {
  const [tab, setTab] = useState("Upcoming");
  const [modal, setModal] = useState(null);
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.notice);
  const upcoming = useData("patient/upcoming");
  const history = useData("patient/history");
  const future = upcoming.data || [],
    past = history.data || [];
  const paid = [...future, ...past].filter((a) => a.paymentStatus === "Paid");
  const visits = tab === "Upcoming" ? future : tab === "History" ? past : paid;
  const close = () => setModal(null);
  const done = (m) => {
    close();
    setNotice(m);
    upcoming.reload();
    history.reload();
  };
  async function reconcile(a) {
    try {
      const result = await api("payment/reconcile", { appointmentId: a._id });
      done(result.message);
    } catch (e) {
      setNotice(e.message);
    }
  }
  const ready = upcoming.data && history.data;
  return (
    <>
      <div className="heading spread">
        <div>
          <h1>My appointments</h1>
          <p>Welcome, {user.name}</p>
        </div>
        <Link className="primary" to="/booking">
          <Plus size={19} />
          Book a visit
        </Link>
      </div>
      {notice && (
        <div role="status" className="notice spread">
          {notice}
          <button className="plain" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}
      <State query={upcoming} />
      <State query={history} />
      {ready && (
        <>
          <Stats
            items={{
              Upcoming: future.length,
              Completed: past.filter((a) => a.status === "Completed").length,
              Cancelled: past.filter((a) => a.status === "Cancelled").length,
              "Total paid": money(paid.reduce((n, a) => n + a.amount, 0)),
            }}
          />
          <Tabs
            values={["Upcoming", "History", "Invoices"]}
            active={tab}
            change={setTab}
          />
          <section className="panel">
            {!visits.length && (
              <Empty>
                {tab === "Upcoming" ? (
                  <>
                    <h2>No upcoming appointments</h2>
                    <Link to="/booking">Find a doctor →</Link>
                  </>
                ) : tab === "Invoices" ? (
                  "Your paid invoices will appear here."
                ) : (
                  "No past appointments."
                )}
              </Empty>
            )}
            {visits.map((a) => (
              <article key={a._id} className="visit spread">
                <div className="row">
                  <span className="avatar">
                    {tab === "Invoices" ? <FileText /> : <CalendarClock />}
                  </span>
                  <div>
                    <h3>{a.doctorId?.name || "Clinic visit"}</h3>
                    <p>{a.doctorId?.specialization}</p>
                    <small>{visitLabel(a)}</small>
                  </div>
                </div>
                <div>
                  <div className="row">
                    <strong>{money(a.amount)}</strong>
                    <Badge value={a.status} />
                  </div>
                  <small>
                    {a.paymentStatus === "Pending" &&
                    a.paymentMethod === "clinic" &&
                    a.status === "Booked"
                      ? "Pay at clinic"
                      : a.paymentStatus}
                  </small>
                </div>
                {tab === "Upcoming" ? (
                  <div className="row actions">
                    {a.paymentStatus === "Pending" &&
                      a.paymentMethod === "online" &&
                      a.razorpayOrderId && (
                        <button onClick={() => reconcile(a)}>
                          Check payment
                        </button>
                      )}
                    <a
                      className="button"
                      download="appointment.ics"
                      href={calendarLink(a)}
                      title="Add to calendar"
                      aria-label="Add to calendar"
                    >
                      <CalendarPlus size={17} />
                    </a>
                    {a.doctorId && (
                      <button onClick={() => setModal({ a, type: "edit" })}>
                        Reschedule
                      </button>
                    )}
                    <button
                      className="plain danger"
                      onClick={() => setModal({ a, type: "cancel" })}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  tab === "Invoices" && (
                    <button onClick={() => setModal({ a, type: "invoice" })}>
                      View invoice
                    </button>
                  )
                )}
              </article>
            ))}
          </section>
        </>
      )}
      {modal &&
        (modal.type === "invoice" ? (
          <Invoice id={modal.a._id} close={close} />
        ) : (
          <Edit
            appointment={modal.a}
            cancel={modal.type === "cancel"}
            close={close}
            done={done}
          />
        ))}
    </>
  );
}
