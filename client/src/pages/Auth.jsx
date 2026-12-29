import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  UserRound,
} from "lucide-react";
import { api, session } from "../api";

export default function Auth({ signup }) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (signup) await api("auth/register", fields);
      const { token } = await api("auth/login", {
        email: fields.email,
        password: fields.password,
      });
      localStorage.setItem("token", token);
      navigate("/" + session().role, { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-content">
      <h1>{signup ? "Create your account" : "Welcome back"}</h1>
      <p>
        {signup
          ? "Register as a patient to book your first visit."
          : "Sign in to manage your appointments."}
      </p>
      <form onSubmit={submit} className="stack">
        {signup && (
          <label>
            Full name
            <div className="input">
              <UserRound />
              <input
                name="name"
                required
                autoComplete="name"
                placeholder="Your full name"
                maxLength={100}
              />
            </div>
          </label>
        )}
        <label>
          Email address
          <div className="input">
            <Mail />
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>
        </label>
        <div>
          <label htmlFor="password">Password</label>
          <div className="input">
            <LockKeyhole />
            <input
              id="password"
              name="password"
              type={visible ? "text" : "password"}
              minLength={signup ? 8 : undefined}
              placeholder={
                signup ? "At least 8 characters" : "Enter your password"
              }
              autoComplete={signup ? "new-password" : "current-password"}
              required
            />
            <button
              className="icon"
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Hide password" : "Show password"}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          <ArrowRight size={19} />
        </button>
      </form>
      <div className="auth-link">
        {signup ? "Already have an account?" : "New to MedBook?"}{" "}
        <Link to={signup ? "/" : "/register"}>
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </div>
    </main>
  );
}
