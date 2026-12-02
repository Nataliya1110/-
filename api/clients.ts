import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Клієнти";
const HEADERS = ["id", "trainer_id", "name", "goal", "status", "sessions", "next", "created_at", "program_id"];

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
  if (!email || !privateKey || !spreadsheetId) throw new Error("Google Sheets не налаштовано у Vercel Environment Variables.");
  privateKey = String(privateKey).trim().replace(/^"(.*)"$/s, "$1").replace(/\\n/g, "\n");
  const auth = new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  const metadata = await sheets.spreadsheets.get({ spreadsheetId });
  let sheet = metadata.data.sheets?.find((item) => item.properties?.title === TAB_NAME);
  if (!sheet) {
    const created = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] },
    });
    sheet = created.data.replies?.[0]?.addSheet;
  }
  const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:I1` });
  if (!header.data.values?.[0]?.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${TAB_NAME}!A1:I1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADERS] },
    });
  } else if ((header.data.values[0] ?? []).length < HEADERS.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${TAB_NAME}!I1`,
      valueInputOption: "RAW",
      requestBody: { values: [[HEADERS[8]]] },
    });
  }
  return { sheets, spreadsheetId };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "GET" && req.method !== "POST" && req.method !== "PUT" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, PUT, DELETE");
    return json(res, 405, { error: "Метод не підтримується." });
  }

  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });

  try {
    const { sheets, spreadsheetId } = await getSheets();
    if (req.method === "GET") {
      const result = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${TAB_NAME}!A2:I`,
      });
      const clients = (result.data.values ?? [])
        .filter((row) => row[1] === user.id)
        .map((row) => ({
          id: row[0],
          name: row[2] ?? "",
          goal: row[3] || "Мету не вказано",
          status: row[4] || "Активна",
          sessions: Number(row[5] ?? 0),
          next: row[6] || "Не заплановано",
          programId: row[8] || "",
        }));
      return json(res, 200, { clients });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    if (req.method === "DELETE") {
      const id = String(body.id ?? "").trim();
      if (!id) return json(res, 400, { error: "Не вказано клієнта для видалення." });
      const values = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:H` });
      const rows = values.data.values ?? [];
      const index = rows.findIndex((row) => row[0] === id && row[1] === user.id);
      if (index < 0) return json(res, 404, { error: "Клієнта не знайдено." });
      const metadata = await sheets.spreadsheets.get({ spreadsheetId });
      const sheet = metadata.data.sheets?.find((item) => item.properties?.title === TAB_NAME);
      const sheetId = sheet?.properties?.sheetId;
      if (sheetId === undefined) throw new Error("Не знайдено аркуш клієнтів.");
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: index + 1, endIndex: index + 2 } } }] },
      });
      return json(res, 200, { success: true });
    }
    const name = String(body.name ?? "").trim();
    if (!name || name.length > 160) return json(res, 400, { error: "Вкажи ім’я до 160 символів." });
    if (req.method === "PUT") {
      const id = String(body.id ?? "").trim();
      if (!id) return json(res, 400, { error: "Не вказано клієнта для оновлення." });
      const values = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:H` });
      const rows = values.data.values ?? [];
      const index = rows.findIndex((row) => row[0] === id && row[1] === user.id);
      if (index < 0) return json(res, 404, { error: "Клієнта не знайдено." });
      const existing = rows[index];
      const goal = String(body.goal ?? "").trim();
      const status = existing[4] || "Активна";
      const sessions = Math.max(0, Math.floor(Number(body.sessions ?? existing[5] ?? 0) || 0));
      const next = String(body.next ?? existing[6] ?? "Не заплановано").trim() || "Не заплановано";
      let programId = String(body.programId ?? existing[8] ?? "").trim();
      if (Object.prototype.hasOwnProperty.call(body, "programId") && programId) {
        const programsResponse = await sheets.spreadsheets.values.get({ spreadsheetId, range: "Програми!A2:J" });
        const ownedProgram = (programsResponse.data.values ?? []).some((row: any[]) => String(row[0] ?? "") === programId && String(row[1] ?? "") === user.id);
        if (!ownedProgram) return json(res, 400, { error: "Обрану програму не знайдено у твоїй бібліотеці." });
      }
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${TAB_NAME}!C${index + 2}:G${index + 2}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [[name, goal, status, sessions, next]] },
      });
      if (Object.prototype.hasOwnProperty.call(body, "programId")) {
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${TAB_NAME}!I${index + 2}`,
          valueInputOption: "RAW",
          requestBody: { values: [[programId]] },
        });
      }
      return json(res, 200, { client: { id, name, goal: goal || "Мету не вказано", status, sessions, next, programId } });
    }
    const record = [
      globalThis.crypto.randomUUID(),
      user.id,
      name,
      String(body.goal ?? "").trim(),
      "Активна",
      0,
      String(body.next ?? "Не заплановано").trim() || "Не заплановано",
      new Date().toISOString(),
      "",
    ];
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${TAB_NAME}!A:I`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [record] },
    });
    return json(res, 201, {
      client: { id: record[0], name, goal: record[3] || "Мету не вказано", status: "Активна", sessions: 0, next: record[6], programId: "" },
    });
  } catch (error) {
    console.error("FitCoach Sheets API error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося звернутися до Google Sheets. Перевір налаштування доступу та назву таблиці." });
  }
}
