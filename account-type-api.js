/*
 * READON ACCOUNT TYPE API
 * Writer / Reader / Other
 */

const ACCOUNT_TYPES = ["writer", "reader", "other"];

export async function migrateAccountTypes(env) {
  const tables = ["users", "registration_requests"];

  for (const table of tables) {
    const result = await env.DB
      .prepare(`PRAGMA table_info(${table})`)
      .all();

    const columns = result.results || [];

    if (!columns.some(column => column.name === "account_type")) {
      await env.DB.prepare(`
        ALTER TABLE ${table}
        ADD COLUMN account_type TEXT NOT NULL DEFAULT 'writer'
      `).run();
    }
  }

  return { ok: true };
}

export function validateAccountType(value) {
  const type = String(value || "").trim();

  return ACCOUNT_TYPES.includes(type) ? type : null;
}

export function isWriter(user) {
  return user?.account_type === "writer";
}

export function accountTypeLabel(type) {
  const labels = {
    writer: "লেখক (Writer)",
    reader: "পাঠক (Reader)",
    other: "অন্যান্য (Other)"
  };

  return labels[type] || "লেখক (Writer)";
}
