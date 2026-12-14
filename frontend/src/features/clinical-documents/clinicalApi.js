import { apiRequest } from "../../api/client";

export const clinicalApi = (token) => {
  const call = (path, options = {}) => apiRequest(`/professional${path}`, { token, ...options });
  return {
    list: () => call("/cases"),
    create: (body) => call("/cases", { method: "POST", body }),
    open: (id) => call(`/cases/${id}`),
    save: (id, body) => call(`/cases/${id}`, { method: "PUT", body }),
    finalize: (id, body) => call(`/cases/${id}/finalize`, { method: "POST", body }),
    revise: (id, body) => call(`/cases/${id}/revise`, { method: "POST", body }),
    upload: (id, version, revision, kind, body) => call(`/cases/${id}/${version}/attach/${kind}`, {
      method: "POST", body, raw: true, headers: { "X-Report-Revision": String(revision), "X-Manual-Review": "confirmed" }
    }),
    pdf: (id, version, kind) => call(`/cases/${id}/${version}/pdf/${kind}`, { download: true })
  };
};
