import { Component, lazy, Suspense } from "react";
import { Loading, Notice } from "../../ui/DesignSystem";

let editorImport;
const loadEditor = () => (editorImport ??= import("./Editor"));
const Editor = lazy(loadEditor);

export function preloadRichEditor(event) {
  if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
  void loadEditor().catch(() => {});
}

class EditorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <Notice>Não foi possível abrir o editor. Salve as alterações disponíveis antes de recarregar a página.</Notice>
      : this.props.children;
  }
}

export default function RichEditor(props) {
  return <EditorBoundary><Suspense fallback={<Loading />}><Editor {...props} /></Suspense></EditorBoundary>;
}
