import { useState, useEffect } from "react";
import { io } from "socket.io-client";
import { ArrowRight, Clock } from "lucide-react";
import { api, useData } from "../api";
import { State } from "./Common";

export default function Times({ doctorId, date, changeDate, busy, children }) {
  const [chosen, setChosen] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const query = useData("availability/" + doctorId + "/" + date);
  const { reload } = query;
  const next = useData(
    query.data?.length === 0 && !chosen
      ? "availability/next/" + doctorId + "/" + date
      : null,
  );
  useEffect(() => {
    const socket = io();
    socket.on("connect", reload);
    socket.on("availabilityChanged", (change) => {
      if (change.doctorId === doctorId && change.date === date) reload();
    });
    const refresh = setInterval(reload, 30000);
    return () => {
      socket.disconnect();
      clearInterval(refresh);
    };
  }, [doctorId, date, reload]);

  useEffect(() => {
    if (!chosen) return;
    const tick = setInterval(() => {
      const remaining = Math.ceil((chosen.until - Date.now()) / 1000);
      if (remaining <= 0) {
        setChosen(null);
        setError("Your hold expired. Choose a time again.");
        reload();
      } else setSeconds(remaining);
    }, 500);
    return () => {
      clearInterval(tick);
      api("availability/release", chosen.slot).catch(() => {
        /* The server also expires holds. */
      });
    };
  }, [chosen, reload]);

  async function select(slotTime) {
    if (waiting || busy || chosen?.slot.slotTime === slotTime) return;
    setWaiting(true);
    setError("");
    setChosen(null);
    try {
      const slot = { doctorId, date, slotTime };
      await api("availability/hold", slot);
      setChosen({ slot, until: Date.now() + 120000 });
      setSeconds(120);
    } catch (e) {
      setError(e.message);
      reload();
    } finally {
      setWaiting(false);
    }
  }
  const times = new Set(query.data?.map((s) => s.time));
  if (chosen) times.add(chosen.slot.slotTime);
  return (
    <div className="stack">
      <div className="spread">
        <h3>Available times</h3>
        <small>15 min · IST</small>
      </div>
      <State query={query} />
      {error && <p role="alert">{error}</p>}
      {times.size > 0 ? (
        <div className="times">
          {[...times].sort().map((t) => (
            <button
              disabled={waiting || busy}
              aria-pressed={chosen?.slot.slotTime === t}
              key={t}
              onClick={() => select(t)}
            >
              {t}
            </button>
          ))}
        </div>
      ) : (
        query.data &&
        !waiting && (
          <div className="empty">
            No times available for this date.
            {next.data?.date && (
              <button onClick={() => changeDate(next.data.date)}>
                Next available date <ArrowRight size={16} />
              </button>
            )}
          </div>
        )
      )}
      {chosen && (
        <>
          <p className="row hold">
            <Clock size={17} />
            Held for {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, "0")}
          </p>
          {children(chosen.slot)}
        </>
      )}
    </div>
  );
}
