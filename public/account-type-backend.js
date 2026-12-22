/* READON ACCOUNT TYPE DATABASE MIGRATION */

export async function ensureAccountTypeSchema(env) {
  const tables = ["users", "registration_requests"];

  for (const table of tables) {
    const result = await env.DB
      .prepare(`PRAGMA table_info(${table})`)
      .all();

    const columns = result.results || [];
    const exists = columns.some(
      column => column.name === "account_type"
    );

    if (!exists) {
      await env.DB.prepare(`
        ALTER TABLE ${table}
        ADD COLUMN account_type TEXT NOT NULL DEFAULT 'writer'
      `).run();
    }
  }
}
