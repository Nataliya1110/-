# FitCoach Studio

Робочий простір персонального тренера на React + TypeScript + Vite.

## Локальний запуск

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Де зберігаються дані

**Google Таблиці — основне сховище робочих даних.** У Google Sheets зберігаються клієнти, вправи, програми, календар, відвідування та показники клієнтів. Supabase використовується лише для реєстрації, входу й перевірки сесії тренера; переносити робочі дані до Supabase не потрібно.

## Налаштування Supabase (авторизація)

1. Створи проєкт у [Supabase](https://supabase.com/dashboard).
2. У **Project Settings → API** скопіюй Project URL і публічний anon/publishable key.
3. Додай у Vercel Environment Variables для Production:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

Ці дві змінні використовуються для входу та перевірки токена на сервері. Не додавай service-role або secret key до змінних із префіксом `VITE_`.

## Налаштування Google Таблиць (сховище даних)

1. У Google Cloud створи Service Account і згенеруй для нього JSON key.
2. Увімкни **Google Sheets API** у Google Cloud проєкті.
3. Відкрий головну Google-таблицю та надай email сервісного акаунта права **Редактор**.
4. У Vercel → Project → Settings → Environment Variables додай для Production:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` — email сервісного акаунта з JSON key.
   - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` — поле `private_key` з JSON key; переноси рядків мають бути збережені як `\\n` або справжні переноси.
   - `GOOGLE_SHEET_ID` — частина URL таблиці між `/d/` та `/edit`.
5. Повторно опублікуй Production deployment після заповнення змінних.

**Не надсилай приватний ключ у чат і не додавай його до GitHub.** Він має зберігатися лише в зашифрованих Environment Variables Vercel.

## Поточні можливості

- Реєстрація та вхід тренера через email і пароль (Supabase Auth).
- Клієнти та їхні цілі.
- Бібліотека вправ.
- Створення програм і додавання до них вправ.
- Календар тренувань і відвідування.
- Шаблон фізичних показників і персональні аркуші клієнтів у Google Sheets.
- Демонстраційний режим без налаштованої авторизації.

## Технології

React 18 · TypeScript · Vite · Supabase Auth · Google Sheets API · Recharts · Lucide
