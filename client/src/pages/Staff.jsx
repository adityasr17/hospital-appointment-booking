import { useState, lazy, Suspense } from "react";
import { Search, RefreshCw } from "lucide-react";
import { api, useData, money, visitLabel, today, clinicNow } from "../api";
import {
  Tabs,
  Stats,
  DateField,
  Empty,
  State,
  Badge,
} from "../components/Common";

const Charts = lazy(() => import("../components/Charts"));

function StaffForm({ register, admin, doctors, reload }) {
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    if (register) payload.consultationFee = Number(payload.consultationFee);
    setBusy(true);
    setSuccess("");
    setError("");
    try {
      const path = register
        ? "admin/register-doctor"
        : admin
          ? "admin/create-availability"
          : "availability";
      const result = await api(path, payload);
      setSuccess(result.message);
      form.reset();
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel stack narrow" onSubmit={submit}>
      <h2>{register ? "Register a doctor" : "Set working hours"}</h2>
      {register ? (
        <>
          <label>
            Full name
            <input name="name" required maxLength={100} />
          </label>
          <label>
            Email address
            <input name="email" type="email" autoComplete="off" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
            />
          </label>
          <label>
            Specialty
            <input name="specialization" required />
          </label>
          <label>
            Consultation fee (₹)
            <input
              name="consultationFee"
              type="number"
              min="0"
              max="100000"
              required
            />
          </label>
        </>
      ) : (
        <>
          <p>Publish 15-minute appointments in Indian Standard Time.</p>
          {admin && (
            <label>
              Doctor
              <select name="doctorId" required>
                <option value="">Select a doctor</option>
                {doctors.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} · {d.specialization}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Date
            <input type="date" required name="date" min={today()} />
          </label>
          <div className="pair">
            <label>
              Start time
              <input name="startTime" type="time" required />
            </label>
            <label>
              End time
              <input name="endTime" type="time" required />
            </label>
          </div>
          <div className="pair">
            <label>
              Break start (optional)
              <input name="breakStart" type="time" />
            </label>
            <label>
              Break end (optional)
              <input name="breakEnd" type="time" />
            </label>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {success && (
        <p role="status" className="notice">
          {success}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {register ? "Register doctor" : "Publish times"}
      </button>
    </form>
  );
}

function Appointments({ list, admin, schedule, reload }) {
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const visible = list.filter((a) => {
    if (schedule && date !== a.date) return false;
    if (status && status !== a.status) return false;
    return [a.patientId?.name, a.patientId?.email, a.doctorId?.name]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });
  async function action(a, op) {
    const question = {
      collect:
        "Confirm that you received " + money(a.amount) + " at the clinic?",
      complete: "Mark this appointment as completed?",
      "no-show": "Mark this appointment as a no-show?",
    };
    if (!window.confirm(question[op])) return;
    setBusy(true);
    setError("");
    try {
      await api("doctor/" + op, { appointmentId: a._id });
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="filters">
        {schedule && <DateField value={date} change={setDate} all />}
        <label>
          Search
          <div className="input">
            <Search />
            <input
              type="search"
              placeholder={
                admin ? "Patient or doctor" : "Patient name or email"
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["Booked", "Completed", "No Show", "Cancelled"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {!visible.length && <Empty>No appointments found.</Empty>}
      {visible.map((a) => {
        const due = a.date + "T" + a.slotTime <= clinicNow();
        return (
          <article key={a._id} className="spread visit">
            <div>
              <h3>{a.patientId?.name || "Patient"}</h3>
              <p>{a.patientId?.email}</p>
            </div>
            <div>
              {admin && <strong>{a.doctorId?.name}</strong>}
              <p>{visitLabel(a)}</p>
            </div>
            <div>
              <div className="row">
                <strong>{money(a.amount)}</strong>
                <Badge value={a.status} />
              </div>
              <small>{a.paymentStatus}</small>
            </div>
            {!admin && a.status === "Booked" && (
              <div className="row actions">
                {a.paymentStatus === "Pending" &&
                  a.paymentMethod === "clinic" && (
                    <button
                      disabled={busy}
                      onClick={() => action(a, "collect")}
                    >
                      Record payment
                    </button>
                  )}
                {due && (
                  <>
                    {a.paymentStatus === "Paid" && (
                      <button
                        disabled={busy}
                        onClick={() => action(a, "complete")}
                      >
                        Complete
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => action(a, "no-show")}
                    >
                      No show
                    </button>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

export default function Staff({ user }) {
  const admin = user.role === "admin";
  const tabs = admin
    ? ["Overview", "Appointments", "Register doctor", "Availability"]
    : ["Schedule", "Appointments", "Availability", "Revenue"];
  const [tab, setTab] = useState(tabs[0]);
  const visits = useData(
    admin ? "admin/all-appointments" : "doctor/appointments",
  );
  const directory = useData(admin ? "auth/doctors" : null);
  const list = visits.data || [],
    doctors = directory.data || [];
  const paid = list.filter((a) => a.paymentStatus === "Paid");
  const revenue = paid.reduce((n, a) => n + a.amount, 0);
  const reload = () => {
    visits.reload();
    directory.reload();
  };
  return (
    <>
      <div className="heading spread">
        <div>
          <h1>{admin ? "Clinic overview" : "Doctor dashboard"}</h1>
          <p>Welcome, {user.name}</p>
        </div>
        <button onClick={reload}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>
      <State query={visits} />
      <State query={directory} />
      {visits.data && (
        <Stats
          items={{
            Revenue: money(revenue),
            Appointments: list.length,
            ...(admin
              ? { Doctors: doctors.length, "Paid visits": paid.length }
              : {
                  Upcoming: list.filter(
                    (a) =>
                      a.status === "Booked" &&
                      a.date + "T" + a.slotTime > clinicNow(),
                  ).length,
                  Completed: list.filter((a) => a.status === "Completed")
                    .length,
                }),
          }}
        />
      )}
      <Tabs values={tabs} active={tab} change={setTab} />
      {(tab === "Overview" || tab === "Revenue") && visits.data && (
        <Suspense fallback={<p>Loading reports…</p>}>
          <Charts list={list} admin={admin} revenue={revenue} paid={paid} />
        </Suspense>
      )}
      {(tab === "Schedule" || tab === "Appointments") && visits.data && (
        <Appointments
          key={tab}
          list={list}
          admin={admin}
          schedule={tab === "Schedule"}
          reload={reload}
        />
      )}
      {(tab === "Register doctor" || tab === "Availability") && (
        <StaffForm
          key={tab}
          register={tab === "Register doctor"}
          admin={admin}
          doctors={doctors}
          reload={reload}
        />
      )}
    </>
  );
}
