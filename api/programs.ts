import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Програми";
const HEADERS = ["id", "trainer_id", "name", "status", "client_id", "start_date", "end_date", "created_at", "description", "exercises_json"];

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
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:J1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  } else {
    const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:I1` });
    if (!header.data.values?.[0]?.length) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:I1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
    } else if (header.data.values[0].length < HEADERS.length) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!J1`, valueInputOption: "RAW", requestBody: { values: [[HEADERS[9]]] } });
    }
  }
  return { sheets, spreadsheetId };
}

export default async function handler(req: any, res: any) {
  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });
  try {
    const { sheets, spreadsheetId } = await getSheet();
    const result = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:J` });
    const rows: string[][] = (result.data.values ?? []).map((row: any[]) => row.map(value => String(value ?? "")));
    const owned = rows.map((row, index) => ({ row, rowNumber: index + 2 }))
      .filter(item => item.row[1] === user.id);

    const toProgram = (row: string[]) => ({
      id: String(row[0] ?? ""), name: String(row[2] ?? ""), status: String(row[3] ?? ""),
      clientId: String(row[4] ?? ""), startDate: String(row[5] ?? ""), endDate: String(row[6] ?? ""),
      description: String(row[8] ?? ""),
      exercises: (() => { try { const parsed = JSON.parse(String(row[9] ?? "[]")); return Array.isArray(parsed) ? parsed : []; } catch { return []; } })()
    });

    if (req.method === "GET") {
      const programs = owned.map(item => toProgram(item.row));
      const activeCount = programs.filter(program => program.status.trim().toLocaleLowerCase("uk-UA") === "активна").length;
      return json(res, 200, { programs, activeCount });
    }

    if (req.method === "POST") {
      const body = req.body ?? {};
      const name = String(body.name ?? "").trim();
      if (!name) return json(res, 400, { error: "Вкажи назву програми." });
      const id = `prg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const row = [id, user.id, name, String(body.status || "Активна"), String(body.clientId || ""),
        String(body.startDate || ""), String(body.endDate || ""), new Date().toISOString(), String(body.description || ""), JSON.stringify(Array.isArray(body.exercises) ? body.exercises : [])];
      await sheets.spreadsheets.values.append({ spreadsheetId, range: `${TAB_NAME}!A:I`, valueInputOption: "USER_ENTERED", insertDataOption: "INSERT_ROWS", requestBody: { values: [row] } });
      return json(res, 201, { program: toProgram(row) });
    }

    if (req.method === "PUT" || req.method === "DELETE") {
      const id = String(req.body?.id ?? "");
      const found = owned.find(item => item.row[0] === id);
      if (!found) return json(res, 404, { error: "Програму не знайдено." });
      if (req.method === "DELETE") {
        await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ deleteDimension: { range: { sheetId: (await sheets.spreadsheets.get({ spreadsheetId })).data.sheets?.find(sheet => sheet.properties?.title === TAB_NAME)?.properties?.sheetId, dimension: "ROWS", startIndex: found.rowNumber - 1, endIndex: found.rowNumber } } }] } });
        return json(res, 200, { deleted: true });
      }
      const body = req.body ?? {};
      const name = String(body.name ?? found.row[2] ?? "").trim();
      if (!name) return json(res, 400, { error: "Вкажи назву програми." });
      const row = [id, user.id, name, String(body.status ?? found.row[3] ?? "Активна"),
        String(body.clientId ?? found.row[4] ?? ""), String(body.startDate ?? found.row[5] ?? ""),
        String(body.endDate ?? found.row[6] ?? ""), found.row[7] || new Date().toISOString(),
        String(body.description ?? found.row[8] ?? ""), JSON.stringify(Array.isArray(body.exercises) ? body.exercises : (() => { try { return JSON.parse(found.row[9] || "[]"); } catch { return []; } })())];
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A${found.rowNumber}:J${found.rowNumber}`, valueInputOption: "USER_ENTERED", requestBody: { values: [row] } });
      return json(res, 200, { program: toProgram(row) });
    }

    res.setHeader("Allow", "GET, POST, PUT, DELETE");
    return json(res, 405, { error: "Метод не підтримується." });
  } catch (error) {
    console.error("FitCoach programs API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося виконати операцію з програмами в Google Sheets." });
  }
}
