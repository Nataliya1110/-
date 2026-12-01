import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Тренування";
const HEADERS = ["id", "trainer_id", "client_id", "client_name", "title", "date", "time", "duration", "status", "notes", "created_at"];

function json(res: any, status: number, body: unknown) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8").end(JSON.stringify(body));
}

async function authenticate(req: any) {
  const authorization = req.headers.authorization ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return null;
  const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  return error || !data.user ? null : data.user;
}

async function getSheet() {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  let privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  const spreadsheetId = env.GOOGLE_SHEET_ID;
  if (!email || !privateKey || !spreadsheetId) throw new Error("Google Sheets не налаштовано.");
  privateKey = String(privateKey).trim().replace(/^"(.*)"$/s, "$1").replace(/\\n/g, "\n");
  const auth = new google.auth.JWT({ email, key: privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const sheets = google.sheets({ version: "v4", auth });
  const metadata = await sheets.spreadsheets.get({ spreadsheetId });
  let tab = metadata.data.sheets?.find((s) => s.properties?.title === TAB_NAME);
  if (!tab) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME, gridProperties: { frozenRowCount: 1 } } } }] } });
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:K1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  }
  return { sheets, spreadsheetId };
}

function toEvent(row: any[]) {
  return { id: String(row[0] ?? ""), clientId: String(row[2] ?? ""), clientName: String(row[3] ?? ""), title: String(row[4] ?? ""), date: String(row[5] ?? ""), time: String(row[6] ?? ""), duration: Number(row[7] ?? 60), status: String(row[8] ?? "Заплановано"), notes: String(row[9] ?? "") };
}

export default async function handler(req: any, res: any) {
  if (!["GET", "POST", "PUT", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PUT, DELETE");
    return json(res, 405, { error: "Метод не підтримується." });
  }
  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });
  try {
    const { sheets, spreadsheetId } = await getSheet();
    const range = `${TAB_NAME}!A2:K`;
    const result = await sheets.spreadsheets.values.get({ spreadsheetId, range });
    const rows = result.data.values ?? [];
    if (req.method === "GET") {
      return json(res, 200, { events: rows.filter((r) => r[1] === user.id).map(toEvent) });
    }
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    if (req.method === "POST") {
      const title = String(body.title ?? "").trim();
      const date = String(body.date ?? "");
      const time = String(body.time ?? "");
      if (!title || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !/^\\d{2}:\\d{2}$/.test(time)) return json(res, 400, { error: "Вкажи назву, дату та час тренування." });
      const id = globalThis.crypto.randomUUID();
      const row = [id, user.id, String(body.clientId ?? ""), String(body.clientName ?? ""), title, date, time, Math.max(15, Math.min(240, Number(body.duration ?? 60))), "Заплановано", String(body.notes ?? ""), new Date().toISOString()];
      await sheets.spreadsheets.values.append({ spreadsheetId, range: `${TAB_NAME}!A:K`, valueInputOption: "RAW", insertDataOption: "INSERT_ROWS", requestBody: { values: [row] } });
      return json(res, 201, { event: toEvent(row) });
    }
    const id = String(body.id ?? "");
    const index = rows.findIndex((r) => r[0] === id && r[1] === user.id);
    if (index < 0) return json(res, 404, { error: "Тренування не знайдено." });
    const rowNumber = index + 2;
    if (req.method === "DELETE") {
      const sheetMetadata = await sheets.spreadsheets.get({ spreadsheetId });
      const sheetId = sheetMetadata.data.sheets?.find((s) => s.properties?.title === TAB_NAME)?.properties?.sheetId;
      if (sheetId === undefined) throw new Error("Аркуш календаря не знайдено.");
      await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber } } }] } });
      return json(res, 200, { deleted: true });
    }
    const old = rows[index];
    const updated = [id, user.id, String(body.clientId ?? old[2] ?? ""), String(body.clientName ?? old[3] ?? ""), String(body.title ?? old[4] ?? ""), String(body.date ?? old[5] ?? ""), String(body.time ?? old[6] ?? ""), Math.max(15, Math.min(240, Number(body.duration ?? old[7] ?? 60))), String(body.status ?? old[8] ?? "Заплановано"), String(body.notes ?? old[9] ?? ""), old[10] ?? new Date().toISOString()];
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A${rowNumber}:K${rowNumber}`, valueInputOption: "RAW", requestBody: { values: [updated] } });
    return json(res, 200, { event: toEvent(updated) });
  } catch (error) {
    console.error("FitCoach calendar API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося зберегти календар у Google Sheets. Перевір доступ сервісного акаунта." });
  }
}
