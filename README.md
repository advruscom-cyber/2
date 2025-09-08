# Loyalty Admin — Vercel-ready Demo

**Что это:** готовая Next.js + Tailwind админка (MVP) для системы лояльности.
Все данные сохраняются в `localStorage`. Без внешнего бэкенда.

## Быстрый старт локально

```bash
npm i
npm run dev
```

Открыть http://localhost:3000

## Деплой на Vercel (рекомендуется)
1. Залейте папку как репозиторий на GitHub/GitLab/Bitbucket.
2. В Vercel: **Add New → Project → Import** ваш репозиторий.
3. Framework: **Next.js**. Build Command: `next build`. Output dir: `.next` (по умолчанию).
4. Deploy.

## Функциональность
- Кампании earn/burn, каппинги, бюджеты.
- Выдача и погашение одноразовых QR-токенов (burn).
- Леджер транзакций, простая аналитика (Recharts).
- Антифрод (демо-эвристики) и экпорт/импорт JSON.

## Дальше
Подключите backend (Node/FastAPI) и замените localStorage на API-запросы.