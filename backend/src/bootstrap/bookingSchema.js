const slotIndex = "uk_appointments_slot";
const operationIndex = "uk_appointments_booking_key";

export async function ensureBookingSchema(conn, { platform, verifyOnly = false }) {
  const slots = platform ? ["owner_id", "date", "reserved_start"] : ["date", "reserved_start"];
  const [indexes] = await conn.query("SHOW INDEX FROM appointments WHERE Key_name IN (?,?)", [slotIndex, operationIndex]);
  const [columns] = await conn.query("SHOW COLUMNS FROM appointments WHERE Field IN ('reserved_start','booking_key')");
  const reserved = columns.find(({ Field }) => Field === "reserved_start");
  const bookingKey = columns.find(({ Field }) => Field === "booking_key");
  if (reserved && (reserved.Type !== "time" || !/stored generated/i.test(reserved.Extra)))
    throw Error("Confira a definição da coluna reserved_start antes de migrar a agenda.");
  if (bookingKey && (bookingKey.Type !== "binary(32)" || bookingKey.Null !== "YES"))
    throw Error("Confira a definição da coluna booking_key antes de migrar a agenda.");
  if (!reserved) {
    if (verifyOnly) throw Error("Aplique a migração da agenda antes de iniciar a API.");
    await conn.query("ALTER TABLE appointments ADD COLUMN reserved_start TIME GENERATED ALWAYS AS (IF(status='cancelled',NULL,start_time)) STORED");
  }
  if (!bookingKey) {
    if (verifyOnly) throw Error("Aplique a migração da agenda antes de iniciar a API.");
    await conn.query("ALTER TABLE appointments ADD COLUMN booking_key BINARY(32) NULL");
  }
  for (const [name, expected] of [[slotIndex, slots], [operationIndex, ["booking_key"]]]) {
    const found = indexes.filter(({ Key_name }) => Key_name === name).sort((a, b) => a.Seq_in_index - b.Seq_in_index);
    const matches = found.length === expected.length && found.every((row, position) =>
      row.Column_name === expected[position] && Number(row.Non_unique) === 0 && row.Sub_part == null);
    if (matches) continue;
    if (verifyOnly) throw Error("Confira os índices da agenda e execute a migração correspondente.");
    const alter = found.length ? "DROP INDEX " + name + ", " : "";
    await conn.query(`ALTER TABLE appointments ${alter}ADD UNIQUE KEY ${name} (${expected.map((column) => "`" + column + "`").join(",")})`);
  }
}
