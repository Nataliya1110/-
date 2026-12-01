import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Вправи";
const HEADERS = ["id", "trainer_id", "name", "muscle_group", "level", "equipment", "description", "created_at"];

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
  let tab = metadata.data.sheets?.find((sheet) => sheet.properties?.title === TAB_NAME);
  if (!tab) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME, gridProperties: { frozenRowCount: 1 } } } }] } });
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:H1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  } else {
    const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:H1` });
    if (!header.data.values?.[0]?.length) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:H1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
    }
  }
  return { sheets, spreadsheetId };
}

function toExercise(row: any[]) {
  return {
    id: String(row[0] ?? ""), name: String(row[2] ?? ""), muscleGroup: String(row[3] ?? ""),
    level: String(row[4] ?? "Середній"), equipment: String(row[5] ?? ""), description: String(row[6] ?? ""),
  };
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
    const result = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:H` });
    const rows: string[][] = (result.data.values ?? []).map((row: any[]) => row.map(value => String(value ?? "")));
    const owned = rows.map((row, index) => ({ row, rowNumber: index + 2 })).filter(item => item.row[1] === user.id);

    if (req.method === "GET") return json(res, 200, { exercises: owned.map(item => toExercise(item.row)) });

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    if (req.method === "POST") {
      const name = String(body.name ?? "").trim();
      if (!name || name.length > 120) return json(res, 400, { error: "Вкажи назву вправи (до 120 символів)." });
      const row = [
        globalThis.crypto.randomUUID(), user.id, name,
        String(body.muscleGroup ?? "").trim().slice(0, 120),
        String(body.level ?? "Середній"), String(body.equipment ?? "").trim().slice(0, 120),
        String(body.description ?? "").trim().slice(0, 1000), new Date().toISOString(),
      ];
      await sheets.spreadsheets.values.append({ spreadsheetId, range: `${TAB_NAME}!A:H`, valueInputOption: "USER_ENTERED", insertDataOption: "INSERT_ROWS", requestBody: { values: [row] } });
      return json(res, 201, { exercise: toExercise(row) });
    }

    const id = String(body.id ?? "");
    const found = owned.find(item => item.row[0] === id);
    if (!found) return json(res, 404, { error: "Вправу не знайдено." });
    if (req.method === "DELETE") {
      const metadata = await sheets.spreadsheets.get({ spreadsheetId });
      const sheetId = metadata.data.sheets?.find(sheet => sheet.properties?.title === TAB_NAME)?.properties?.sheetId;
      if (sheetId === undefined) throw new Error("Аркуш вправ не знайдено.");
      await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: found.rowNumber - 1, endIndex: found.rowNumber } } }] } });
      return json(res, 200, { deleted: true });
    }

    const name = String(body.name ?? found.row[2] ?? "").trim();
    if (!name || name.length > 120) return json(res, 400, { error: "Вкажи назву вправи (до 120 символів)." });
    const row = [
      id, user.id, name, String(body.muscleGroup ?? found.row[3] ?? "").trim().slice(0, 120),
      String(body.level ?? found.row[4] ?? "Середній"), String(body.equipment ?? found.row[5] ?? "").trim().slice(0, 120),
      String(body.description ?? found.row[6] ?? "").trim().slice(0, 1000), found.row[7] || new Date().toISOString(),
    ];
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A${found.rowNumber}:H${found.rowNumber}`, valueInputOption: "USER_ENTERED", requestBody: { values: [row] } });
    return json(res, 200, { exercise: toExercise(row) });
  } catch (error) {
    console.error("FitCoach exercises API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося виконати операцію з бібліотекою вправ у Google Sheets." });
  }
}
