import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Check, Stethoscope } from "lucide-react";
import { api, useData, today, money, visitLabel } from "../api";
import Times from "../components/Times";
import { DateField, State } from "../components/Common";
import { checkout } from "../checkout";

export default function Booking({ user }) {
  const doctors = useData("auth/doctors");
  const config = useData("config");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState(today);
  const [doctor, setDoctor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const navigate = useNavigate();
  const options = doctors.data?.filter((d) =>
    (d.name + " " + (d.specialization || ""))
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  const fee = doctor?.consultationFee ?? 500;
  const online = fee > 0 && config.data?.onlinePayment;
  async function book(slot) {
    setBusy(true);
    setError("");
    try {
      const { appointment } = await api("availability/book", slot);
      if (appointment.paymentMethod === "online")
        await checkout(appointment, user);
      navigate("/patient", {
        state: {
          notice: "Visit booked with " + doctor.name + " · " + visitLabel(slot),
        },
      });
    } catch (e) {
      setError(e.message);
      setRevision((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="heading">
        <h1>Book a visit</h1>
        <p>Choose a doctor and a time that works for you.</p>
      </div>
      <div className="grid booking">
        <section className="panel stack">
          <h2>Find a doctor</h2>
          <div className="input">
            <Search />
            <input
              type="search"
              aria-label="Search by name or specialty"
              placeholder="Search by name or specialty"
              value={search}
              disabled={busy}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <State query={doctors} />
          <div className="directory">
            {options?.map((d) => (
              <button
                className="doctor"
                key={d._id}
                disabled={busy}
                aria-pressed={doctor?._id === d._id}
                onClick={() => {
                  setDoctor(d);
                  setError("");
                }}
              >
                <span className="avatar">
                  <Stethoscope size={21} />
                </span>
                <span>
                  {d.name}
                  <small>{d.specialization || "General consultation"}</small>
                </span>
                <strong>{money(d.consultationFee ?? 500)}</strong>
              </button>
            ))}
            {options?.length === 0 && (
              <p>
                {search
                  ? "No match. Try a different name or specialty."
                  : "No doctors listed yet."}
              </p>
            )}
          </div>
        </section>
        <section className="panel stack">
          <h2>{doctor ? doctor.name : "Choose a time"}</h2>
          {!doctor ? (
            <div className="empty">
              <Stethoscope size={36} />
              Select a doctor to see available times.
            </div>
          ) : (
            <>
              <fieldset disabled={busy}>
                <DateField value={date} change={setDate} />
              </fieldset>
              <State query={config} />
              {error && <p role="alert">{error}</p>}
              {date && (
                <Times
                  key={doctor._id + date + revision}
                  doctorId={doctor._id}
                  date={date}
                  changeDate={setDate}
                  busy={busy}
                >
                  {(slot) => (
                    <>
                      <div className="summary">
                        <strong>{visitLabel(slot)}</strong>
                        <p>
                          {money(fee)} ·{" "}
                          {fee === 0
                            ? "Free consultation"
                            : online
                              ? "Online payment"
                              : "Pay at the clinic"}
                        </p>
                      </div>
                      <button
                        className="primary"
                        disabled={busy || !config.data}
                        onClick={() => book(slot)}
                      >
                        <Check size={17} />
                        {busy
                          ? "Booking…"
                          : online
                            ? "Pay " + money(fee) + " and book"
                            : "Confirm booking"}
                      </button>
                    </>
                  )}
                </Times>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
