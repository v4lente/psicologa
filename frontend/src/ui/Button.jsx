export function Button({ primary, children, ...props }) {
  return <button type="button" className={primary ? "btn btn-primary" : "btn btn-ghost"} {...props}>{children}</button>;
}
