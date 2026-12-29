import { StrictMode, lazy, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  NavLink,
  Link,
} from "react-router-dom";
import { Moon, Sun, LogOut } from "lucide-react";
import "@fontsource-variable/plus-jakarta-sans";
import "./index.css";
import { session, logout } from "./api";
import Auth from "./pages/Auth";
import Password from "./components/Password";

const Patient = lazy(() => import("./pages/PatientDashboard"));
const Booking = lazy(() => import("./pages/Booking"));
const Staff = lazy(() => import("./pages/Staff"));

function Theme() {
  const [theme, set] = useState(document.documentElement.dataset.theme);
  function choose(t) {
    localStorage.setItem("medbook-theme", t);
    document.documentElement.dataset.theme = t;
    set(t);
  }
  return (
    <div className="theme" role="group" aria-label="Appearance">
      {[
        ["light", Sun],
        ["dark", Moon],
      ].map(([t, Icon]) => (
        <button
          key={t}
          aria-label={t + " mode"}
          title={t + " mode"}
          aria-pressed={t === theme}
          onClick={() => choose(t)}
        >
          <Icon size={17} />
        </button>
      ))}
    </div>
  );
}
function App() {
  useLocation();
  const user = session();
  const home = user ? "/" + user.role : "/";
  const brand = (
    <Link className="brand" to={home}>
      <img src="/mark.svg" alt="" />
      MedBook
    </Link>
  );
  if (!user)
    return (
      <div className="auth">
        <section className="auth-panel">
          <header>
            {brand}
            <Theme />
          </header>
          <Routes>
            <Route path="/" element={<Auth key="login" />} />
            <Route path="/register" element={<Auth key="signup" signup />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <footer>© {new Date().getFullYear()} MedBook</footer>
        </section>
        <aside className="art">
          <div>
            <h2>Care on your schedule.</h2>
            <p>
              Find a specialist, book a visit and manage your appointments in
              one place.
            </p>
          </div>
        </aside>
      </div>
    );
  return (
    <>
      <div className="top">
        <header className="wrap">
          {brand}
          {user.role === "patient" && (
            <nav>
              <NavLink to="/patient">My appointments</NavLink>
              <NavLink to="/booking">Book a visit</NavLink>
            </nav>
          )}
          <div className="row">
            <Theme />
            <Password />
            <button
              className="plain logout"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={17} />
              <span>Sign out</span>
            </button>
          </div>
        </header>
      </div>
      <main className="wrap dashboard">
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
            {user.role === "patient" ? (
              <>
                <Route path="/booking" element={<Booking user={user} />} />
                <Route path="/patient" element={<Patient user={user} />} />
              </>
            ) : (
              <Route path={home} element={<Staff user={user} />} />
            )}
            <Route path="*" element={<Navigate replace to={home} />} />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}
window.addEventListener("storage", (e) => {
  if (e.key === "token") window.location.reload();
});
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
