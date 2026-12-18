export const clinicTimeZone = "America/Sao_Paulo";

export function clinicDateTime(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: clinicTimeZone, dateStyle: "short", timeStyle: "medium"
  }).format(date);
}

export function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes) {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function isValidTime(time) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(time);
}
