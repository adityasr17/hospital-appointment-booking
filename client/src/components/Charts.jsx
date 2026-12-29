import { useState, useEffect } from "react";
import "chart.js/auto";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { money, useData } from "../api";
import { State } from "./Common";

function Chart({ title, values, Component = Bar }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  useEffect(() => {
    const watcher = new MutationObserver(() =>
      setTheme(document.documentElement.dataset.theme),
    );
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => watcher.disconnect();
  }, []);
  const color = theme === "dark" ? "#bed2d5" : "#4c6165";
  const pie = Component === Doughnut;
  const axis = { ticks: { color }, grid: { color: color + "22" } };
  const data = {
    labels: Object.keys(values),
    datasets: [
      {
        label: title,
        data: Object.values(values),
        borderRadius: 6,
        backgroundColor: pie ? ["#0ca798", "#e9a540"] : "#0ca798",
        borderColor: "#0ca798",
        borderWidth: pie ? 0 : 2,
      },
    ],
  };
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      {Object.values(values).some(Boolean) ? (
        <div className="chart">
          <Component
            aria-label={title}
            data={data}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: pie, labels: { color } } },
              ...(pie
                ? {}
                : {
                    scales: {
                      x: axis,
                      y: {
                        ...axis,
                        ticks: { color, precision: 0 },
                        beginAtZero: true,
                      },
                    },
                  }),
            }}
          />
        </div>
      ) : (
        <p>No data yet.</p>
      )}
    </section>
  );
}
export default function Charts({ list, admin, revenue, paid }) {
  const growth = useData(admin ? "admin/user-growth" : null);
  const months = {};
  const doctors = new Map();
  paid
    .filter((a) => a.createdAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .forEach((a) => {
      const key = new Date(new Date(a.createdAt).getTime() + 330 * 60000)
        .toISOString()
        .slice(0, 7);
      months[key] = (months[key] || 0) + a.amount;
    });
  for (const a of list) {
    if (a.doctorId?.name && a.status !== "Cancelled")
      doctors.set(a.doctorId.name, (doctors.get(a.doctorId.name) || 0) + 1);
  }
  return (
    <div className="grid">
      <Chart title="Monthly revenue (₹)" values={months} />
      {admin ? (
        <>
          <Chart
            title="Payment status"
            Component={Doughnut}
            values={{
              Paid: paid.length,
              Pending: list.filter(
                (a) =>
                  a.paymentStatus === "Pending" && a.status !== "Cancelled",
              ).length,
            }}
          />
          <Chart
            title="Most booked doctors"
            values={Object.fromEntries(
              [...doctors].sort((a, b) => b[1] - a[1]).slice(0, 5),
            )}
          />
          <State query={growth} />
          {growth.data && (
            <Chart
              title="New patients"
              Component={Line}
              values={Object.fromEntries(
                growth.data.map((x) => [
                  x._id.year + "-" + String(x._id.month).padStart(2, "0"),
                  x.count,
                ]),
              )}
            />
          )}
        </>
      ) : (
        <section className="panel stack">
          <h2>Visit summary</h2>
          <p>
            Average payment ·{" "}
            {money(paid.length ? Math.round(revenue / paid.length) : 0)}
          </p>
          <p>No shows · {list.filter((a) => a.status === "No Show").length}</p>
        </section>
      )}
    </div>
  );
}
