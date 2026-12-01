import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const CLIENTS_TAB = "Клієнти";
const METRICS_HEADERS = [
  "Дата", "Вага (кг)", "Обхват грудей (см)", "Обхват талії (см)",
  "Обхват стегон (см)", "Сила", "Витривалість", "Нотатки тренера"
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

async function getSheets() {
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
  return { sheets: google.sheets({ version: "v4", auth }), spreadsheetId };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Метод не підтримується." });
  }

  const user = await authenticate(req);
  if (!user) return json(res, 401, { error: "Потрібно увійти до FitCoach Studio." });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const clientId = String(body.clientId ?? "").trim();
    if (!clientId) return json(res, 400, { error: "Оберіть клієнта." });

    const { sheets, spreadsheetId } = await getSheets();
    const clientsResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${CLIENTS_TAB}!A2:H`,
    });
    const clientRow = (clientsResponse.data.values ?? []).find(
      (row) => String(row[0] ?? "") === clientId && String(row[1] ?? "") === user.id
    );
    if (!clientRow) return json(res, 404, { error: "Клієнта не знайдено у твоїй базі." });

    const clientName = String(clientRow[2] ?? "Клієнт");
    const safeName = clientName
      .replaceAll("/", " ")
      .replaceAll(String.fromCharCode(92), " ")
      .replaceAll("?", " ")
      .replaceAll("*", " ")
      .replaceAll("[", " ")
      .replaceAll("]", " ")
      .replaceAll(":", " ")
      .replace(/^'+|'+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 65) || "Клієнт";
    const title = `Клієнт - ${safeName} - ${clientId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)}`.slice(0, 99);

    const metadata = await sheets.spreadsheets.get({ spreadsheetId });
    const existing = metadata.data.sheets?.find((item) => item.properties?.title === title);
    let sheetId = existing?.properties?.sheetId;
    let created = false;

    if (sheetId === undefined || sheetId === null) {
      const result = await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          }],
        },
      });
      sheetId = result.data.replies?.[0]?.addSheet?.properties?.sheetId;
      if (sheetId === undefined || sheetId === null) throw new Error("Не вдалося створити аркуш клієнта.");
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${title}'!A1:H1`,
        valueInputOption: "RAW",
        requestBody: { values: [METRICS_HEADERS] },
      });
      created = true;
    }

    const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${sheetId}`;
    return json(res, created ? 201 : 200, { created, title, url });
  } catch (error) {
    console.error("FitCoach client sheet error:", error instanceof Error ? error.message : "Unknown error");
    return json(res, 500, { error: "Не вдалося створити аркуш клієнта у Google Sheets. Перевір доступ сервісного акаунта." });
  }
}
