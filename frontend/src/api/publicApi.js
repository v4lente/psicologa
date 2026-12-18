import { apiRequest } from "./client";

export const publicApi = {
  getContents: () => apiRequest("/public/contents"),
  getContent: (slug) => apiRequest("/public/contents/" + encodeURIComponent(slug)),
  getBookingCalendar: (month) => apiRequest("/public/booking-calendar", { query: { month } }),
  getAvailabilities: () => apiRequest("/public/availabilities"),
  getSlots: (date) => apiRequest("/public/slots", { query: { date } }),
  createAppointment: (payload) =>
    apiRequest("/public/appointments", { method: "POST", body: payload, signal: AbortSignal.timeout(20000) })
};
