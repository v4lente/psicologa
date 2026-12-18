export function Switcher({ label, value, onChange, items }) {
  return <div className="v4-switch" role="group" aria-label={label}>
    {items.map(([key, name]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>
    ))}
  </div>;
}
