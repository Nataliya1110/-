# FitCoach Studio

Робочий простір персонального тренера на React + TypeScript + Vite.

## Локальний запуск

```bash
npm install
cp .env.example .env.local
npm run dev
```

Без змінних Supabase застосунок відкривається в демонстраційному режимі. Для реєстрації та збереження даних налаштуй Supabase.

## Підключення Supabase

1. Створи проєкт у [Supabase](https://supabase.com/dashboard).
2. У Supabase відкрий **Project Settings → API** та скопіюй Project URL і **publishable key** (або legacy anon key).
3. Додай у локальний `.env.local`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. У Vercel → Project → Settings → Environment Variables створи ті самі дві змінні для Production, Preview і Development.
5. Відкрий Supabase **SQL Editor** та виконай файл `supabase/migrations/202611300001_initial_schema.sql`.
6. Зроби redeploy у Vercel.

**Важливо:** ніколи не додавай `service_role` / secret key до змінних із префіксом `VITE_` або до GitHub. У браузері використовується лише публічний ключ; доступ до даних обмежує Row Level Security (RLS).

## Реалізовано

- Реєстрація та вхід тренера через email і пароль.
- Автоматичне створення профілю після реєстрації.
- Ізоляція даних тренерів через RLS.
- Таблиці підопічних, вправ, програм, вправ у програмах, вимірювань і тренувальних занять.
- Завантаження та створення підопічних у Supabase.
- Демо-режим, якщо ключі Supabase ще не налаштовані.

## Технології

React 18 · TypeScript · Vite · Supabase · Recharts · Lucide
