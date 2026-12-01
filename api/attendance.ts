import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Відвідування";
const HEADERS = ["id", "trainer_id", "client_id", "client_name", "date", "attended", "marked_at"];

function json(res: any, status: number, body: unknown) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8").end(JSON.stringify(body));
}

async function authenticate(req: any) {
  const authorization = req.headers.authorization ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return null;
  const authClient = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

async function getSheets() {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  let privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  const spreadsheetId = env.GOOGLE_SHEET_ID;
  if (!email || !privateKey || !spreadsheetId) throw new Error("Google Sheets не налаштовано.");
  privateKey = String(privateKey).trim().replace(/^"(.*)"$/s, "$1").replace(/\\n/g, "\n");
  const auth = new google.auth.JWT({ email, key: privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const sheets = google.sheets({ version: "v4", auth });
  const metadata = await sheets.spreadsheets.get({ spreadsheetId });
  let sheet = metadata.data.sheets?.find((item) => item.properties?.title === TAB_NAME);
  if (!sheet) {
    const created = await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] } });
    sheet = created.data.replies?.[0]?.addSheet;
  }
  const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:G1` });
  if (!header.data.values?.[0]?.length) {
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:G1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  }
  return { sheets, spreadsheetId };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { error: "Метод не підтримується." });
  }
  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });
  try {
    const { sheets, spreadsheetId } = await getSheets();
    const result = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:G` });
    const rows = result.data.values ?? [];
    if (req.method === "GET") {
      const date = String(req.query?.date ?? "");
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) return json(res, 400, { error: "Некоректна дата." });
      const attended = rows.filter((row) => row[1] === user.id && row[4] === date && row[5] === "TRUE").map((row) => String(row[2]));
      return json(res, 200, { attended });
    }
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const clientId = String(body.clientId ?? "").trim();
    const clientName = String(body.clientName ?? "").trim();
    const date = String(body.date ?? "");
    const attended = Boolean(body.attended);
    if (!clientId || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) return json(res, 400, { error: "Не вказано клієнта або дату." });
    const index = rows.findIndex((row) => row[1] === user.id && row[2] === clientId && row[4] === date);
    const record = [index >= 0 ? rows[index][0] : globalThis.crypto.randomUUID(), user.id, clientId, clientName, date, attended ? "TRUE" : "FALSE", new Date().toISOString()];
    if (index >= 0) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A${index + 2}:G${index + 2}`, valueInputOption: "RAW", requestBody: { values: [record] } });
    } else {
      await sheets.spreadsheets.values.append({ spreadsheetId, range: `${TAB_NAME}!A:G`, valueInputOption: "RAW", insertDataOption: "INSERT_ROWS", requestBody: { values: [record] } });
    }
    return json(res, 200, { success: true, attended });
  } catch (error) {
    console.error("FitCoach attendance API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося зберегти відвідування у Google Sheets." });
  }
}
