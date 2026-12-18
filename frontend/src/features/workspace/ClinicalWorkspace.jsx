import { useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { EmptyState, Loading, Notice } from "../../ui/DesignSystem";
import { Agenda, Day } from "./Agenda";
import { AppointmentDialog, DocumentDialog, PatientDialog, ReceptionDialog, ReportDialog } from "./AppointmentDialogs";
import { clinicalDialogs } from "./ClinicalDialogs";
import ClinicalSession from "./ClinicalSession";
import { root } from "./records";
import { Reports, Templates } from "./Library";
import { canOpenWorkspace } from "./navigation";
import { useRemoteWorkspace, workspaceApi } from "./remote";
import { PatientList, PatientProfile } from "./Patients";
import { ActionLink, Button, WorkspaceContext, Dialog, useWorkspace } from "./shared";
import { ProfessionalLayout } from "./ProfessionalLayout";
import { DraftNavigationProvider } from "./draftNavigation";

function AttendanceStatus({ item, status, close }) {
  const { changeAppointment, error, busy } = useWorkspace();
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
  report: ReportDialog,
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
      <section className="panel stack">
        <h2>Agenda e integrações</h2>
        <div className="actions">
          <ActionLink to="/admin?tab=availability">Disponibilidade</ActionLink>
          <ActionLink to="/admin?tab=settings">Integrações</ActionLink>
        </div>
      </section>
      {admin && <section className="panel stack">
        <h2>Administração</h2>
        <div className="actions">
          <ActionLink to="/admin/equipe">Equipe</ActionLink>
          <ActionLink to="/admin?tab=content">Conteúdos do site</ActionLink>
          {features.templates && <ActionLink to="/admin/modelos">Modelos globais de laudo</ActionLink>}
        </div>
      </section>}
    </div>
  );
}

function Workspace({ user, features }) {
  const admin = user.roles.includes("admin");
  const { pathname, search } = useLocation();
  const { data, save, error, busy, loadError, refresh, mutation } = useRemoteWorkspace(pathname, search);
  const [modal, setModal] = useState(null);
  const [transitionError, setTransitionError] = useState("");
  const close = () => setModal(null);
  const open = (kind, props) => {
    setTransitionError("");
    setModal({ kind, props, pathname });
  };
  const activeModal = modal?.pathname === pathname ? modal : null;
  const Modal = activeModal && dialogs[activeModal.kind];
  function changeAppointment(item, status, values = {}) {
    const live = data.appointments.find(({ id }) => id === item.id);
    const person = data.patients.find(({ id }) => id === (values.patientId || live?.patientId));
    if (!live || !transitions[status]?.includes(live.status) || person?.archived ||
        (["waiting", "inSession", "completed"].includes(status) && !person && !values.patientId) ||
        (status === "inSession" && data.appointments.some((visit) => visit.status === "inSession"))) {
      setTransitionError("A situação da consulta mudou. Revise a agenda antes de continuar.");
      return false;
    }
    setTransitionError("");
    return save({
      url: workspaceApi + "/appointments/" + item.id + "/state",
      body: { status, patientId: values.patientId, confirmed: values.patientId ? true : undefined }
    });
  }
  const context = {
    data, save, error: transitionError || error, open, changeAppointment, author: user.name, busy, refresh, mutation
  };
  const agendaView = [root, root + "/", root + "/agenda", root + "/agenda/"].includes(pathname);
  return (
    <WorkspaceContext.Provider value={context}>
      <ProfessionalLayout mutation={mutation}
        activeAppointment={agendaView ? data?.appointments.find(({ status }) => status === "inSession")?.id || null : undefined}>
          <main id="workspace" className="v4-main clinic" tabIndex={-1}>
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
              {features.clinical && <Route path="laudos" element={<Reports />} />}
              <Route path="modelos" element={<Templates />} />
              <Route path="configuracoes" element={<SettingsPage admin={admin} features={features} />} />
              <Route path="*" element={<EmptyState heading="h1" title="Página não encontrada."><ActionLink to={root}>Voltar para Meu dia</ActionLink></EmptyState>} />
            </Routes>}
          </main>
      </ProfessionalLayout>
      {data && Modal && <Modal key={activeModal.kind} {...activeModal.props} close={close} />}
    </WorkspaceContext.Provider>
  );
}

export default function ClinicalWorkspace() {
  const { user, features } = useAuth();
  if (!canOpenWorkspace(user, features)) {
    return <ProfessionalLayout>
      <main id="workspace" className="container workspace-body stack" tabIndex={-1}>
        <h1>Área profissional</h1>
        <p>{features.workspace
          ? "Entre com uma conta de psicólogo para acessar o prontuário."
          : "O prontuário ainda precisa ser habilitado neste ambiente."}</p>
        <div><ActionLink to="/admin">Voltar ao painel</ActionLink></div>
      </main>
    </ProfessionalLayout>;
  }
  return <DraftNavigationProvider key={user.id || user.sub}><Workspace user={user} features={features} /></DraftNavigationProvider>;
}
