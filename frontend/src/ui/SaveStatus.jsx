export function SaveStatus({ children }) {
  return <div className="v4-save-line" data-state={children === "Salvo" ? "saved" : undefined} role="status">{children}</div>;
}
