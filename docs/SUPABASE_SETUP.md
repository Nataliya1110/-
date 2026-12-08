# Підключення Supabase для FitCoach Studio

Цей репозиторій уже містить дві SQL-міграції:
- `supabase/migrations/202611300001_initial_schema.sql` — профілі, підопічні, вправи, програми, заміри та тренування.
- `supabase/migrations/202611300002_full_coach_system.sql` — журнал вправ у тренуванні, абонементи, платежі та додаткові показники.

## 1. Створити проєкт

1. Відкрийте https://supabase.com/dashboard і увійдіть.
2. Натисніть **New project**.
3. Назва: **FitCoach Studio**.
4. Оберіть організацію, регіон найближче до України (наприклад, Central EU, якщо доступний).
5. Створіть надійний Database Password і збережіть його у менеджері паролів. Не надсилайте пароль у чат і не додавайте до GitHub.
6. Дочекайтеся завершення створення проєкту.

## 2. Застосувати SQL-міграції

У проєкті Supabase відкрийте **SQL Editor → New query**.
1. Відкрийте у GitHub файл `202611300001_initial_schema.sql`, скопіюйте весь SQL, вставте в SQL Editor і натисніть **Run**.
2. Аналогічно виконайте весь файл `202611300002_full_coach_system.sql`.
3. У **Table Editor** перевірте наявність таблиць: `profiles`, `clients`, `exercises`, `programs`, `program_exercises`, `measurements`, `training_sessions`, `session_exercises`, `client_packages`, `payments`.

Виконуйте міграції саме в такому порядку.

## 3. Додати ключі до Vercel

У Supabase відкрийте **Project Settings → API** (у новому інтерфейсі — **Project Settings → API Keys**). Скопіюйте Project URL та publishable/anon key.

У Vercel → проєкт **fitcoach-studio** → **Settings → Environment Variables** додайте:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Project URL з Supabase |
| `VITE_SUPABASE_ANON_KEY` | publishable/anon key з Supabase |

Позначте Production, Preview та Development. Збережіть і запустіть новий Production deployment.

**Не додавайте** `service_role` key, Database Password або Google Service Account private key у змінні з префіксом `VITE_` і не публікуйте їх у браузері чи GitHub. Для клієнтського застосунку використовується лише publishable/anon key; доступ до рядків обмежується RLS-політиками з міграцій.

## 4. Перевірити вхід

Після redeploy відкрийте сайт, створіть тренерський акаунт через **Зареєструватися**, підтвердьте email (якщо ввімкнено підтвердження), увійдіть і додайте тестового підопічного. Перевірте, що запис з'явився у Supabase → Table Editor → clients.

## Важливо

- Поки Supabase не створено й не налаштовано у Vercel, сайт працює в демонстраційному режимі. Демо-записи не є постійною базою.
- Не завантажуйте реальні дані клієнтів до перевірки ізоляції доступу.
- Google Sheets — окрема інтеграція; її service account key залишається тільки на серверній стороні Vercel.

## 5. Налаштувати вхід через Google (і GitHub за бажанням)

Кнопки OAuth уже є в інтерфейсі FitCoach Studio. Щоб вони працювали, увімкни провайдери в Supabase:

### Google
1. У Google Cloud Console створи OAuth Client ID типу **Web application**.
2. У **Authorized JavaScript origins** додай `https://fitcoach-studio.vercel.app`.
3. У **Authorized redirect URIs** додай callback URL, який показує Supabase у **Authentication → Providers → Google** (зазвичай `https://<project-ref>.supabase.co/auth/v1/callback`).
4. У Supabase відкрий **Authentication → Providers → Google**, увімкни Google та встав Client ID і Client Secret.
5. У **Authentication → URL Configuration** встанови Site URL `https://fitcoach-studio.vercel.app` і додай цей домен до Redirect URLs: `https://fitcoach-studio.vercel.app/**`.
6. Збережи налаштування.

### GitHub (необов'язково)
1. Створи GitHub OAuth App у GitHub Developer Settings.
2. Homepage URL: `https://fitcoach-studio.vercel.app`.
3. Authorization callback URL вкажи той, який показує Supabase у **Authentication → Providers → GitHub**.
4. Увімкни GitHub provider у Supabase та додай Client ID і Client Secret.

Не надсилай Client Secret у чат і не додавай його до GitHub. Після налаштування перевір вхід на Production-домені.
