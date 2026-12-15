export const workspacePath = "/profissional/v4";
export const evolutionTemplatesPath = workspacePath + "/modelos";

export function canOpenWorkspace(user, features) {
  return features.platform ? user?.roles?.includes("professional") : user?.role === "admin";
}
