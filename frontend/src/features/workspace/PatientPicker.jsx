import { useState } from "react";
import { useRequest } from "../platform/shared";
import { workspaceApi } from "./remote";
import { Button, useWorkspace } from "./shared";

export function PatientPicker({ value, onChange, name, placeholder = "Selecione um paciente" }) {
  const { mutation } = useWorkspace();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const options = useRequest(workspaceApi + "/patients?" + new URLSearchParams({ q: query, status: "active", page }), mutation);
  const identity = useRequest(value ? workspaceApi + "/patients/" + value + "/identity" : null, mutation);
  const items = options.data?.items || [];
  const selected = identity.data?.id === value ? identity.data : null;
  return <div className="stack">
    <label>Buscar paciente<input type="search" value={query} maxLength={120} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
    <label>Paciente cadastrado<select name={name} value={value} required onChange={(event) => onChange(event.target.value)}>
      <option value="">{placeholder}</option>
      {value && !items.some(({ id }) => id === value) && <option value={value}>{selected?.social || selected?.name || "Paciente selecionado"}</option>}
      {items.map(({ id, name, social }) => <option key={id} value={id}>{social || name}</option>)}
    </select></label>
    {options.feedback}
    {(page > 1 || options.data?.hasNext) && <div className="actions">
      <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
      <Button disabled={!options.data?.hasNext} onClick={() => setPage(page + 1)}>Próxima</Button>
    </div>}
  </div>;
}
