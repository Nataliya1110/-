import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Програми";
const HEADERS = ["id", "trainer_id", "name", "status", "client_id", "start_date", "end_date", "created_at"];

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
  const tab = metadata.data.sheets?.find((sheet) => sheet.properties?.title === TAB_NAME);
  if (!tab) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME, gridProperties: { frozenRowCount: 1 } } } }] } });
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:H1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  } else {
    const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:H1` });
    if (!header.data.values?.[0]?.length) await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:H1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  }
  return { sheets, spreadsheetId };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Метод не підтримується." });
  }
  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });
  try {
    const { sheets, spreadsheetId } = await getSheet();
    const result = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:H` });
    const programs = (result.data.values ?? [])
      .filter((row) => row[1] === user.id)
      .map((row) => ({ id: String(row[0] ?? ""), name: String(row[2] ?? ""), status: String(row[3] ?? ""), clientId: String(row[4] ?? ""), startDate: String(row[5] ?? ""), endDate: String(row[6] ?? "") }));
    const activeCount = programs.filter((program) => program.status.trim().toLocaleLowerCase("uk-UA") === "активна").length;
    return json(res, 200, { programs, activeCount });
  } catch (error) {
    console.error("FitCoach programs API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося завантажити програми з Google Sheets." });
  }
}
