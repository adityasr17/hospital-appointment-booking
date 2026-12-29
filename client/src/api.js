import { useState, useEffect, useCallback } from "react";
import { jwtDecode } from "jwt-decode";

export function session() {
  try {
    const user = jwtDecode(localStorage.getItem("token"));
    if (
      user.exp * 1000 > Date.now() &&
      ["doctor", "patient", "admin"].includes(user.role)
    )
      return user;
  } catch {
    /* Missing or invalid session. */
  }
  localStorage.removeItem("token");
  return null;
}
export function logout() {
  localStorage.removeItem("token");
  window.location.replace("/");
}

export async function api(path, body, signal) {
  const token = localStorage.getItem("token");
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers,
    signal,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401 && token && path !== "auth/login") logout();
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.message || "Service unavailable. Please try again.");
  return data;
}

// Discard old responses when the date, doctor or route changes.
export function useData(path) {
  const [version, bump] = useState(0);
  const [result, set] = useState({});
  const reload = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, null, controller.signal)
      .then((data) => set({ path, data }))
      .catch((e) => {
        if (!controller.signal.aborted) set({ path, error: e.message });
      });
    return () => controller.abort();
  }, [path, version]);
  const { data, error } = result.path === path ? result : {};
  return { data, error, loading: Boolean(path && !data && !error), reload };
}
export const clinicNow = () =>
  new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16);
export const today = () => clinicNow().slice(0, 10);
export const dayLabel = (date) =>
  new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    weekday: "short",
  });
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const visitLabel = (a) => dayLabel(a.date) + " · " + a.slotTime + " IST";
