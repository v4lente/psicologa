const API_URL = import.meta.env.VITE_API_URL || "/api";

export async function apiRequest(
  path,
  { method = "GET", token, body, query, raw = false, download = false, headers = {}, signal } = {}
) {
  const isAbsoluteApiUrl = /^https?:\/\//i.test(API_URL);
  const base = API_URL.endsWith("/") ? API_URL.slice(0, -1) : API_URL;
  const finalPath = path.startsWith("/") ? path : `/${path}`;
  const url = isAbsoluteApiUrl
    ? new URL(`${base}${finalPath}`)
    : new URL(`${base}${finalPath}`, window.location.origin);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.append(key, value);
      }
    });
  }

  const response = await fetch(url.toString(), {
    method,
    signal,
    credentials: "include",
    headers: {
      "X-Clinic-Request": "1",
      ...(body ? { "Content-Type": raw ? "application/pdf" : "application/json" } : {}),
      ...headers,
      ...(token && token !== "cookie" ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? (raw ? body : JSON.stringify(body)) : undefined,
    ...(token ? { cache: "no-store" } : {})
  });

  if (download && response.ok) return response.blob();
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && token === "cookie" && !path.startsWith("/auth/") &&
        window.dispatchEvent(new Event("before-session-expired", { cancelable: true })))
      window.dispatchEvent(new Event("session-expired"));
    const message = data?.error || "Falha na requisicao";
    throw Object.assign(new Error(message), { status: response.status, details: data?.details });
  }

  return data;
}
