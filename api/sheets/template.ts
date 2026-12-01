import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Фізичні показники";
const HEADERS = [
  "Дата", "ID клієнта", "Клієнт", "Вага (кг)", "Обхват грудей (см)",
  "Обхват талії (см)", "Обхват стегон (см)", "Сила", "Витривалість", "Нотатки тренера"
];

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
  return error || !data.user ? null : data.user;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Метод не підтримується." });
  }
  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });

  try {
    const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    let privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
    const spreadsheetId = env.GOOGLE_SHEET_ID;
    if (!email || !privateKey || !spreadsheetId) throw new Error("Google Sheets не налаштовано у Vercel.");
    privateKey = String(privateKey).trim().replace(/^"(.*)"$/s, "$1").replace(/\\n/g, "\n");
    const auth = new google.auth.JWT({
      email,
      key: privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    const sheets = google.sheets({ version: "v4", auth });
    const metadata = await sheets.spreadsheets.get({ spreadsheetId });
    const existing = metadata.data.sheets?.find((item) => item.properties?.title === TAB_NAME);
    if (existing) {
      return json(res, 200, { created: false, title: TAB_NAME, spreadsheetId });
    }
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          addSheet: {
            properties: {
              title: TAB_NAME,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        }],
      },
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${TAB_NAME}!A1:J1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADERS] },
    });
    return json(res, 201, { created: true, title: TAB_NAME, spreadsheetId });
  } catch (error) {
    console.error("FitCoach metrics template error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося створити шаблон у Google Sheets. Перевір доступ сервісного акаунта." });
  }
}
