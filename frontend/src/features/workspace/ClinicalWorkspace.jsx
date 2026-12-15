import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  CalendarDays, ClipboardList, FileText, FlaskConical, LayoutDashboard, LogOut,
  NotebookTabs, Settings, UserRound, Users
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { EmptyState, Loading, Notice } from "../../ui/DesignSystem";
import { Agenda, Day } from "./Agenda";
import { AppointmentDialog, DocumentDialog, PatientDialog, ReceptionDialog } from "./AppointmentDialogs";
import { clinicalDialogs } from "./ClinicalDialogs";
import ClinicalSession from "./ClinicalSession";
import { replace, root, useDemoStore } from "./demo";
import { Reports, Templates } from "./Library";
import { canOpenWorkspace } from "./navigation";
import { useRemoteWorkspace, workspaceApi } from "./remote";
import { PatientList, PatientProfile } from "./Patients";
import { ActionLink, Button, DemoContext, Dialog, useDemo } from "./shared";
import "./workspace.css";

const links = [
  ["", "Meu dia", LayoutDashboard],
  ["/agenda", "Agenda", CalendarDays],
  ["/pacientes", "Pacientes", Users],
  ["/prontuarios", "Prontuários", ClipboardList],
  ["/laudos", "Laudos", FileText],
  ["/modelos", "Modelos", NotebookTabs],
  ["/configuracoes", "Configurações", Settings]
];

function AttendanceStatus({ item, status, close }) {
  const { changeAppointment, error, busy } = useDemo();
  const title = status === "cancelled" ? "Cancelar consulta" : "Registrar falta";
  return (
    <Dialog title={title} close={close}>
      <Notice>{error}</Notice>
      <p>A situação da consulta será registrada no histórico do paciente.</p>
      <div className="actions">
        <Button onClick={close}>Voltar</Button>
        <Button primary disabled={busy} onClick={async () => { if (await changeAppointment(item, status)) close(); }}>{title}</Button>
      </div>
    </Dialog>
  );
}

const dialogs = {
  ...clinicalDialogs,
  appointment: AppointmentDialog,
  attendanceStatus: AttendanceStatus,
  document: DocumentDialog,
  patient: PatientDialog,
  reception: ReceptionDialog
};

const transitions = {
  confirmed: ["scheduled"],
  waiting: ["confirmed"],
  inSession: ["waiting", "confirmed"],
  completed: ["inSession"],
  cancelled: ["scheduled", "confirmed", "waiting"],
  noShow: ["scheduled", "confirmed", "waiting"]
};

function SettingsPage({ admin, features }) {
  return (
    <div className="stack">
      <header className="v4-page-heading"><h1>Configurações</h1></header>
      {features.platform && (
        <section className="panel stack">
          <h2>Minha conta</h2>
          <div className="actions"><ActionLink to="/conta">Gerenciar senha e acesso</ActionLink></div>
        </section>
      )}
      <section className="panel stack">
        <h2>Plataforma em uso</h2>
        <div className="actions">
          <ActionLink to="/admin">Agenda e disponibilidade</ActionLink>
          {features.platform && <ActionLink to="/profissional/pacientes">Pacientes da V3</ActionLink>}
          {features.clinical && <ActionLink to="/profissional">Laudos</ActionLink>}
          {features.platform && admin && <ActionLink to="/admin/equipe">Equipe</ActionLink>}
          {features.platform && admin && features.templates && <ActionLink to="/admin/modelos">Modelos globais</ActionLink>}
        </div>
      </section>
    </div>
  );
}

function Workspace({ user, logout, features }) {
  const admin = features.platform ? user.roles.includes("admin") : user.role === "admin";
  const { pathname } = useLocation();
  const live = Boolean(features.workspace);
  const demo = useDemoStore(user.id || user.sub, !live);
  const remote = useRemoteWorkspace(live, pathname);
  const { data, save, error, busy, loadError, refresh } = live ? remote : demo;
  const [modal, setModal] = useState(null);
  const [transitionError, setTransitionError] = useState("");
  const close = () => setModal(null);
  const open = (kind, props) => {
    setTransitionError("");
    setModal({ kind, props, pathname });
  };
  const activeModal = modal?.pathname === pathname ? modal : null;
  const Modal = activeModal && dialogs[activeModal.kind];
  const label = links.find(([slug]) => slug && pathname.startsWith(root + slug))?.[1] ||
    (pathname.includes("/atendimento/") ? "Atendimento" : "Meu dia");
  useEffect(() => {
    document.title = label + " | Thais Coletto";
  }, [label]);
  function changeAppointment(item, status, values = {}) {
    const live = data.appointments.find(({ id }) => id === item.id);
    const person = data.patients.find(({ id }) => id === (values.patientId || live?.patientId));
    if (!live || !transitions[status]?.includes(live.status) || person?.archived ||
        (["waiting", "inSession", "completed"].includes(status) && !person) ||
        (status === "inSession" && data.appointments.some((visit) => visit.status === "inSession"))) {
      setTransitionError("A situação da consulta mudou. Revise a agenda antes de continuar.");
      return false;
    }
    setTransitionError("");
    return save((state) => ({ ...state, appointments: replace(state.appointments, { ...live, ...values, status }) }), {
      url: workspaceApi + "/appointments/" + item.id + "/state",
      body: { status, patientId: values.patientId, confirmed: values.patientId ? true : undefined }
    });
  }
  const context = {
    data, save, error: transitionError || error, open, changeAppointment, author: user.name,
    hasPlatform: features.platform, live, busy, refresh
  };
  return (
    <DemoContext.Provider value={context}>
      <div className="v4">
        <header className="v4-header">
          <a className="skip-link" href="#v4-main">Pular para o conteúdo</a>
          <Link to={root} className="v4-brand" aria-label="Thais Coletto, Meu dia">
            <img src="/brand/logo-mark.svg" alt="" width="44" height="44" />
            <span>Thais Coletto<small>Área profissional</small></span>
          </Link>
          <div className="v4-account">
            {features.platform && <Link to="/conta" className="btn btn-text"><UserRound aria-hidden="true" />Minha conta</Link>}
            <button type="button" className="btn btn-text" onClick={logout}><LogOut aria-hidden="true" />Sair</button>
          </div>
        </header>
        <div className="v4-layout">
          <aside className="v4-sidebar">
            <nav aria-label="Área de trabalho">
              {links.map(([slug, name, Icon]) => (
                <NavLink to={root + slug} key={slug} end={!slug}>
                  <Icon aria-hidden="true" />{name}
                </NavLink>
              ))}
            </nav>
            {(admin || live) && <Link className="v4-admin-link" to="/admin"><Settings aria-hidden="true" />{admin ? "Administração" : "Disponibilidade"}</Link>}
          </aside>
          <main id="v4-main" className="v4-main clinic" tabIndex={-1}>
            {!live && <div className="v4-demo-banner">
              <FlaskConical aria-hidden="true" />
              <p><strong>Demonstração V4</strong> · Use somente dados fictícios. As alterações ficam nesta aba.</p>
            </div>}
            {!activeModal && <Notice>{context.error}</Notice>}
            {loadError && <Button onClick={refresh}>Recarregar dados</Button>}
            {!data && !loadError && <Loading />}
            {data && <Routes>
              <Route index element={<Day name={user.name.split(" ")[0]} />} />
              <Route path="agenda" element={<Agenda />} />
              <Route path="pacientes" element={<PatientList />} />
              <Route path="prontuarios" element={<PatientList records />} />
              <Route path="pacientes/:patientId/:tab?" element={<PatientProfile />} />
              <Route path="atendimento/:sessionId" element={<ClinicalSession />} />
              <Route path="laudos" element={<Reports />} />
              <Route path="modelos" element={<Templates reportsEnabled={features.platform && features.templates} admin={admin} />} />
              <Route path="configuracoes" element={<SettingsPage admin={admin} features={features} />} />
              <Route path="*" element={<EmptyState title="Página não encontrada." />} />
            </Routes>}
          </main>
        </div>
      </div>
      {data && Modal && <Modal key={activeModal.kind} {...activeModal.props} close={close} />}
    </DemoContext.Provider>
  );
}

export default function ClinicalWorkspace() {
  const { user, logout, features } = useAuth();
  if (!canOpenWorkspace(user, features)) return <Navigate to="/admin" replace />;
  return <Workspace key={(user.id || user.sub) + ":" + Boolean(features.workspace)} user={user} logout={logout} features={features} />;
}
