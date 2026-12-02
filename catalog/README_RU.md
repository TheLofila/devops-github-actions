# Каталог оборудования. Практическая работа №3

Каталог из практической работы №2. Go отдаёт страницу и GET /api/items, а PostgreSQL 16 хранит записи. GET /health проверяет подключение приложения к БД.

## Развёртывание

Workflow Romanov Catalog Deployment запускается при push в main или вручную для main. Требуются self-hosted Windows x64, Docker Desktop в режиме Linux containers, Node.js 24, пакет playwright-core и Microsoft Edge. Пути к node и playwright-core должны быть доступны процессу раннера.

Задайте секреты DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, APP_PORT. DB_HOST соответствует сервису db. APP_PORT публикуется только на 127.0.0.1. Пароль из 20–128 ASCII-букв, цифр, подчёркиваний или дефисов совместим с существующими секретами учебного репозитория. При существующем томе сохраняйте настройки учётной записи БД. APP_SECRET и API_KEY этому приложению не нужны.

Workflow создаёт .env, валидирует Compose, собирает приложение и ждёт здорового состояния app и db. Проверка сравнивает пары ID и названия из SQL, JSON API и карточек Chromium. При повторном запуске проверяются новый контейнер PostgreSQL и сохранность строк. Рабочий .env удаляется после сбора диагностики, а контейнеры и именованный том остаются.

## Локальный запуск

Из каталога catalog скопируйте .env.example в .env, задайте нужный порт и отдельный пароль для локальной базы. Запустите отдельный Compose-проект, чтобы он использовал собственный том.

```powershell
$env:COMPOSE_PROJECT_NAME = 'romanov-practice03-local'
docker compose config -q
docker compose up -d --build --wait --wait-timeout 120
```

По умолчанию .env.example задаёт порт 18083. Для параллельной локальной проверки выберите другой свободный порт, например 18084.
