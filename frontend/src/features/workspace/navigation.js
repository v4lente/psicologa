export const workspacePath = "/profissional/area";
export const evolutionTemplatesPath = workspacePath + "/modelos";
export const reportEditorPath = "/profissional/laudos";

export function canOpenWorkspace(user, features) {
  return Boolean(features.platform && features.workspace && user?.roles?.includes("professional"));
}
