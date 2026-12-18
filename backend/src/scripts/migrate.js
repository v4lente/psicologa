import { runAutoMigrations } from "../bootstrap/autoMigrate.js";

async function main() {
  await runAutoMigrations({ explicit: true });
}

main().catch((error) => {
  console.error("Falha ao migrar a agenda.", error.code || error.message);
  process.exit(1);
});
