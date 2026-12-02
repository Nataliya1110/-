import { createClient } from "@supabase/supabase-js";
import { google } from "googleapis";

const env = (globalThis as any).process?.env ?? {};
const TAB_NAME = "Виконання вправ";
const HEADERS = ["id", "trainer_id", "client_id", "client_name", "program_id", "program_name", "date", "exercise_id", "exercise_name", "planned_sets", "actual_sets", "planned_reps", "rest_seconds", "recorded_at", "workout_id", "actual_reps_json", "actual_weights_json"];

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
  if (!email || !privateKey || !spreadsheetId) throw new Error("Google Sheets не налаштовано.");
  privateKey = String(privateKey).trim().replace(/^"(.*)"$/s, "$1").replace(/\\n/g, "\n");
  const auth = new google.auth.JWT({ email, key: privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const sheets = google.sheets({ version: "v4", auth });
  const metadata = await sheets.spreadsheets.get({ spreadsheetId });
  const tab = metadata.data.sheets?.find((sheet) => sheet.properties?.title === TAB_NAME);
  if (!tab) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME, gridProperties: { frozenRowCount: 1 } } } }] } });
    await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:Q1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
  } else {
    const header = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A1:Q1` });
    if (!header.data.values?.[0]?.length) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!A1:Q1`, valueInputOption: "RAW", requestBody: { values: [HEADERS] } });
    } else if (header.data.values[0].length < HEADERS.length) {
      await sheets.spreadsheets.values.update({ spreadsheetId, range: `${TAB_NAME}!P1:Q1`, valueInputOption: "RAW", requestBody: { values: [[HEADERS[15], HEADERS[16]]] } });
    }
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

    if (req.method === "GET") {
      const clientId = String(req.query?.clientId ?? "").trim();
      const result = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${TAB_NAME}!A2:Q` });
      const rows = (result.data.values ?? []).filter((row: any[]) =>
        String(row[1] ?? "") === user.id && (!clientId || String(row[2] ?? "") === clientId)
      );
      const groups = new Map<string, any>();
      for (const row of rows) {
        // Legacy records without workout_id are grouped by client, program and date.
        const workoutId = String(row[14] ?? "") || `${row[2]}|${row[4]}|${row[6]}`;
        if (!groups.has(workoutId)) {
          groups.set(workoutId, {
            id: workoutId,
            date: String(row[6] ?? ""),
            programId: String(row[4] ?? ""),
            programName: String(row[5] ?? ""),
            exercises: [],
            totalPlannedSets: 0,
            totalActualSets: 0,
            totalActualReps: 0,
          });
        }
        const workout = groups.get(workoutId);
        const exercise = {
          exerciseId: String(row[7] ?? ""),
          exerciseName: String(row[8] ?? ""),
          plannedSets: Number(row[9] ?? 0),
          actualSets: Number(row[10] ?? 0),
          plannedReps: String(row[11] ?? ""),
          restSeconds: String(row[12] ?? ""),
          setDetails: (() => {
            try {
              const reps = JSON.parse(String(row[15] ?? "[]"));
              const weights = JSON.parse(String(row[16] ?? "[]"));
              const count = Math.max(Array.isArray(reps) ? reps.length : 0, Array.isArray(weights) ? weights.length : 0);
              return Array.from({ length: count }, (_, index) => ({
                reps: Number(Array.isArray(reps) ? reps[index] ?? 0 : 0),
                weight: Number(Array.isArray(weights) ? weights[index] ?? 0 : 0),
              }));
            } catch { return []; }
          })(),
        };
        workout.exercises.push(exercise);
        workout.totalPlannedSets += exercise.plannedSets;
        workout.totalActualSets += exercise.actualSets;
        workout.totalActualReps += exercise.setDetails.reduce((sum: number, set: any) => sum + (Number(set.reps) || 0), 0);
      }
      const workouts = Array.from(groups.values()).sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return json(res, 200, { workouts });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const clientId = String(body.clientId ?? "").trim();
    const programId = String(body.programId ?? "").trim();
    const date = String(body.date ?? "");
    const exercises = Array.isArray(body.exercises) ? body.exercises : [];
    if (!clientId || !programId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !exercises.length || exercises.length > 100) {
      return json(res, 400, { error: "Перевір клієнта, програму, дату та список вправ." });
    }

    const [clientsResponse, programsResponse] = await Promise.all([
      sheets.spreadsheets.values.get({ spreadsheetId, range: "Клієнти!A2:I" }),
      sheets.spreadsheets.values.get({ spreadsheetId, range: "Програми!A2:J" }),
    ]);
    const clientRow = (clientsResponse.data.values ?? []).find((row: any[]) =>
      String(row[0] ?? "") === clientId && String(row[1] ?? "") === user.id
    );
    if (!clientRow) return json(res, 404, { error: "Клієнта не знайдено." });
    if (String(clientRow[8] ?? "") !== programId) {
      return json(res, 403, { error: "Ця програма зараз не призначена обраному клієнту." });
    }
    const programRow = (programsResponse.data.values ?? []).find((row: any[]) =>
      String(row[0] ?? "") === programId && String(row[1] ?? "") === user.id
    );
    if (!programRow) return json(res, 404, { error: "Програму не знайдено." });

    const programExercises = (() => {
      try {
        const parsed = JSON.parse(String(programRow[9] ?? "[]"));
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    })();
    const workoutId = globalThis.crypto.randomUUID();
    const rows = exercises.map((item: any) => {
      const exerciseId = String(item.exerciseId ?? "");
      const planned = Math.max(0, Math.min(50, Math.floor(Number(item.plannedSets) || 0)));
      const actual = Number(item.actualSets);
      const setDetails = Array.isArray(item.setDetails) ? item.setDetails.slice(0, 50) : [];
      if (setDetails.length !== actual || setDetails.some((set: any) =>
        !Number.isInteger(Number(set.reps)) || Number(set.reps) < 0 || Number(set.reps) > 500 ||
        !Number.isFinite(Number(set.weight)) || Number(set.weight) < 0 || Number(set.weight) > 1000
      )) throw new Error("Перевір кількість повторень і вагу для кожного підходу.");
      const plannedExercise = programExercises.find((exercise: any) => String(exercise.exerciseId ?? "") === exerciseId);
      if (!plannedExercise || !Number.isInteger(actual) || actual < 0 || actual > 50) {
        throw new Error("Некоректна кількість підходів або вправа відсутня у програмі.");
      }
      return [
        globalThis.crypto.randomUUID(), user.id, clientId, String(clientRow[2] ?? ""),
        programId, String(programRow[2] ?? ""), date, exerciseId,
        String(plannedExercise.name ?? item.name ?? ""), planned, actual,
        String(plannedExercise.reps ?? ""), String(plannedExercise.rest ?? ""),
        new Date().toISOString(), workoutId,
        JSON.stringify(setDetails.map((set: any) => Number(set.reps))),
        JSON.stringify(setDetails.map((set: any) => Number(set.weight))),
      ];
    });
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${TAB_NAME}!A:Q`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: rows },
    });
    return json(res, 201, {
      success: true,
      savedExercises: rows.length,
      clientName: String(clientRow[2] ?? ""),
      programName: String(programRow[2] ?? ""),
      workoutId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Невідома помилка.";
    console.error("FitCoach workout log error:", message);
    return json(res, 500, {
      error: message === "Некоректна кількість підходів або вправа відсутня у програмі." || message === "Перевір кількість повторень і вагу для кожного підходу."
        ? message
        : "Не вдалося виконати операцію з результатами у Google Sheets.",
    });
  }
}
