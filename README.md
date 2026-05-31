# Stryde — Система аналізу методів прогнозування sRPE

> Кросплатформний програмний комплекс для автоматичного розрахунку та порівняння методів оцінки суб'єктивного тренувального навантаження (sRPE) на основі даних фітнес-трекера, з персональною ML-моделлю та рекомендаційною системою.

---

## Автор

- **ПІБ**: Остапів Іван Михайлович
- **Група**: ФЕІ-42
- **Керівник**: доц. Демків Лідія Степанівна
- **Дата виконання**: 01.06.2026

---

## Загальна інформація

- **Тип проєкту**: Android-застосунок + Веб-застосунок + REST API + ML-мікросервіс
- **Мови програмування**: C# (.NET 10), Python 3.11, TypeScript
- **Фреймворки**: ASP.NET Core 10, React Native / Expo SDK 54, FastAPI, scikit-learn
- **База даних**: PostgreSQL 16
- **Контейнеризація**: Docker, Docker Compose

---

## Опис функціоналу

### Основна логіка

Система автоматично оцінює тренувальне навантаження спортсмена за даними фітнес-трекера. Після кожного тренування розраховуються методи sRPE та відображаються на одному екрані для порівняння.

Якщо атлет вводить RPE вручну після тренування — відображаються всі **5 методів**:

- **Foster sRPE** — `RPE × тривалість` (класичний метод)
- **Tracker sRPE** — оцінка RPE через HR Reserve + IntensityFactor
- **Edwards TRIMP** — зонове зважування з коефіцієнтами 1.5 / 2.5 / 4.5
- **Lucy TRIMP** — експоненційна функція від HR Reserve

Якщо RPE не введено, а лише наявні дані ЧСС — відображаються **4 методи** на основі серцевих метрик (Tracker, Edwards, Lucy) та sRPE та основі натренованої моделі, якщо було достатньо сесій без Foster sRPE.

### Функції застосунку

- 🔐 Реєстрація / вхід (cookie + Bearer JWT)
- 📊 **Dashboard** — readiness (0–100), fatigue, ATL/CTL/TSB, ACWR
- 🏃 **Логування сесій** — вручну або через імпорт GPX / FIT / TCX
- 🗺️ **GPS-трекінг** — запис маршруту в реальному часі (Android)
- 📈 **Stats** — графік ATL/CTL/TSB за 28 днів, порівняння методів sRPE
- 🤖 **Рекомендації** — тип тренування, інтенсивність, RPE-діапазон на основі стану атлета
- ⭐ **Персональна модель** — Ridge Regression, навчається на індивідуальній історії сесій

### Логіка рекомендацій

Рекомендаційна система використовує детерміновану евристику на основі TSB/ACWR (не ML), оскільки експеримент на датасеті SoccerMon показав відсутність надійного зв'язку між об'єктивними показниками навантаження та суб'єктивним самопочуттям атлета. Рекомендації враховують:

- Поточний readiness та fatigue
- ACWR (безпечний діапазон 0.8–1.3 за Gabbett 2016)
- Монотонність навантаження
- Чергування hard/easy тренувань
- Ризик травми

---

## Архітектура системи

```
[React Native + Expo]          [.NET 10 REST API]         [Python FastAPI]
  Android / Web        <-->    Clean Architecture     <-->    ML-мікросервіс
                              MediatR + EF Core            scikit-learn
                                    |
                              PostgreSQL 16
```

**Clean Architecture (API):**

- `Domain` — сутності: WorkoutSession, HeartRateData, TrainingLoadMetric, UserProfile
- `Application` — CQRS + MediatR (команди / запити), FluentValidation
- `Infrastructure` — EF Core, PostgreSQL, Quartz.NET фонові задачі
- `Web` — Minimal API endpoints (EndpointGroupBase)

---

## Основні файли / компоненти

| Файл / Компонент                                                    | Призначення                              |
| ------------------------------------------------------------------- | ---------------------------------------- |
| `src/Web/Endpoints/WorkoutSessions.cs`                              | REST API для сесій тренувань             |
| `src/Web/Endpoints/Athletes.cs`                                     | Readiness, рекомендації, навчання моделі |
| `src/Web/Endpoints/Analytics.cs`                                    | ATL/CTL/TSB тренд, порівняння методів    |
| `src/Infrastructure/Data/ApplicationDbContextInitialiser.cs`        | Міграції + seed демо-атлета              |
| `src/Infrastructure/Services/SrpeCalculationService.cs`             | Розрахунок усіх методів sRPE             |
| `src/Infrastructure/ExternalServices/GpxImport/GpxImportService.cs` | Парсинг GPX / TCX                        |
| `src/Infrastructure/ExternalServices/GpxImport/FitDecoder.cs`       | Парсинг бінарних FIT файлів              |
| `ml-service/app/services/readiness_assessor.py`                     | Детермінована оцінка стану атлета        |
| `ml-service/app/services/recommender.py`                            | Рекомендаційна система                   |
| `ml-service/app/services/srpe_research.py`                          | Персональна Ridge-модель sRPE            |
| `StrydeMobile/app/(tabs)/index.tsx`                                 | Dashboard екран                          |
| `StrydeMobile/app/(tabs)/stats.tsx`                                 | Stats / графіки                          |
| `StrydeMobile/app/sessions/[id].tsx`                                | Деталі сесії + порівняння методів        |

---

## Як запустити проєкт

### Варіант 1 — Docker (Web + API + ML)

**Вимоги:** Docker Desktop

```bash
git clone https://github.com/OstapivIvan/stryde.git
cd stryde
```

Створи файл `StrydeMobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8080/api
```

Запуск:

```bash
docker compose up --build
```

Сервіси після запуску:

| Сервіс         | URL                           |
| -------------- | ----------------------------- |
| Web-застосунок | http://localhost:8081         |
| REST API       | http://localhost:8080         |
| Swagger UI     | http://localhost:8080/swagger |
| ML-сервіс      | http://localhost:8000         |
| PostgreSQL     | localhost:5434                |

> **Демо-акаунт** (створюється автоматично при першому запуску):
>
> - Email: `stryde@example.test`
> - Password: `Administrator1!`
> - 56 тренувальних сесій (січень–травень 2026)

---

### Варіант 2 — Expo Go (Android)

**Вимоги:** Node.js 22+, [Expo Go](https://expo.dev/go) на Android-пристрої

> Docker має бути запущений для роботи API.

```bash
cd StrydeMobile
npm install
```

Встанови LAN IP своєї машини у `StrydeMobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://192.168.x.x:8080/api
```

Запуск:

```bash
npx expo start
```

- Скануй QR-код у **Expo Go** на Android
- Або натисни `w` для відкриття у браузері

---

### Варіант 3 — Локальний запуск без Docker

**Вимоги:**

- [.NET SDK 10.0.101](https://dotnet.microsoft.com/download)
- Python 3.11+
- PostgreSQL 16 (локально)
- Node.js 22+

#### 1. База даних

Створи базу в PostgreSQL:

```sql
CREATE DATABASE stryde_dev;
```

Рядок підключення налаштований в `Stryde/src/Web/appsettings.Development.json`:

```
Host=localhost;Port=5434;Database=stryde_dev;Username=postgres;Password=YOUR_PASSWORD
```

Відредагуй під свої дані якщо потрібно.

#### 2. ML-сервіс (Python)

```bash
cd ml-service
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### 3. REST API (.NET)

```bash
cd Stryde/src/Web
dotnet run
```

API запуститься на `http://localhost:8080`. Міграції та seed демо-акаунту застосуються автоматично.

#### 4. Web / Mobile (Expo)

```bash
cd StrydeMobile
npm install
```

Створи `StrydeMobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:8080/api
```

```bash
npx expo start
```

---

## API — основні endpoints

### Авторизація

**POST** `/api/auth/login`

```json
{"email": "stryde@example.test", "password": "Administrator1!"}
```

### Сесії тренувань

| Метод  | URL                                     | Опис                        |
| ------ | --------------------------------------- | --------------------------- |
| GET    | `/api/workout-sessions`                 | Список сесій                |
| GET    | `/api/workout-sessions/{id}`            | Деталі сесії                |
| GET    | `/api/workout-sessions/{id}/insights`   | ML-інсайти сесії            |
| POST   | `/api/workout-sessions`                 | Створити сесію              |
| POST   | `/api/workout-sessions/parse-file`      | Завантажити GPX / FIT / TCX |
| POST   | `/api/workout-sessions/{id}/report-rpe` | Ввести RPE після тренування |
| PUT    | `/api/workout-sessions/{id}`            | Оновити сесію               |
| DELETE | `/api/workout-sessions/{id}`            | Видалити сесію              |

### Аналітика

| Метод | URL                              | Опис                        |
| ----- | -------------------------------- | --------------------------- |
| GET   | `/api/analytics/training-load`   | ATL/CTL/TSB за 28 днів      |
| GET   | `/api/analytics/workout-summary` | Зведення по типах тренувань |
| GET   | `/api/analytics/srpe-accuracy`   | Точність методів sRPE       |

### ML / Атлет

| Метод | URL                                     | Опис                                |
| ----- | --------------------------------------- | ----------------------------------- |
| GET   | `/api/athletes/readiness`               | Readiness, fatigue, injury risk     |
| GET   | `/api/athletes/recommendations`         | Рекомендації на наступне тренування |
| GET   | `/api/athletes/load`                    | Прогноз навантаження поточної сесії |
| POST  | `/api/athletes/train-srpe-model`        | Навчання персональної моделі вручну |
| GET   | `/api/athletes/srpe-feature-importance` | Важливість ознак моделі             |
| POST  | `/api/athletes/import/gpx`              | Імпорт GPX файлу                    |

### Профіль

| Метод | URL                  | Опис                                   |
| ----- | -------------------- | -------------------------------------- |
| GET   | `/api/user-profiles` | Отримати профіль (HRmax, HRrest, вага) |
| PUT   | `/api/user-profiles` | Оновити профіль                        |

---

## Навчання персональної ML-моделі

Персональна Ridge-модель навчається на індивідуальній історії сесій атлета і передбачає RPE на основі об'єктивних HR-даних. Мінімум — **5 сесій з введеним RPE** (модель стає стабільно точною при n ≥ 20).

**Автоматично:** фоновий Quartz.NET джоб запускається щоденно для всіх атлетів з достатньою кількістю сесій.

**Вручну через Swagger** (найпростіший спосіб):

1. Відкрий http://localhost:8080/swagger
2. Залогінься через `POST /api/auth/login`
3. Виклич `POST /api/athletes/train-srpe-model`

Після навчання модель автоматично використовується для розрахунку **Personal sRPE** на екрані деталей сесії.

---

## Імпорт файлів активності

Система підтримує імпорт тренувань з трьох форматів:

| Формат | Опис                                                | Джерело                   |
| ------ | --------------------------------------------------- | ------------------------- |
| `.gpx` | GPS Exchange Format (XML)                           | Garmin, Strava, RunKeeper |
| `.tcx` | Training Center XML                                 | Garmin Connect            |
| `.fit` | Flexible and Interoperable Data Transfer (бінарний) | Garmin пристрої           |

З кожного файлу витягується: маршрут (lat/lon), тривалість, ЧСС (avg/max), час у зонах, дистанція.

**Приклади файлів для тестування** знаходяться в `docs/sample-files/`:

- `sample_track.gpx` — тестовий GPX маршрут
- `sample_activity.fit` — тестова FIT активність (Garmin)
- `sample_activity.tcx` — тестова TCX активність

Імпорт через Swagger: `POST /api/workout-sessions/import` → вибери файл у полі `file`.

---

## Тестування

```bash
cd Stryde
dotnet test
```

| Проєкт                        | Що тестується                                              |
| ----------------------------- | ---------------------------------------------------------- |
| `Domain.UnitTests`            | Інваріанти доменних сутностей                              |
| `Application.UnitTests`       | Обробники MediatR, розрахунок sRPE, імпорт GPX/FIT/TCX     |
| `Application.FunctionalTests` | HTTP-контракти API, міграції, EF Core (реальна PostgreSQL) |

Ручне тестування: Swagger UI → http://localhost:8080/swagger

---

## Відомі проблеми та рішення

| Проблема                          | Рішення                                                                   |
| --------------------------------- | ------------------------------------------------------------------------- |
| Expo Go не підключається до API   | Переконайся що `EXPO_PUBLIC_API_URL` містить LAN IP, а не `localhost`     |
| Порт 8081 зайнятий                | `npx expo start --port 8082`                                              |
| Персональна модель не з'являється | Потрібно ≥20 сесій з RPE > 0, потім `POST /api/athletes/train-srpe-model` |
| sRPE = 0 після редагування сесії  | Введи RPE повторно — оновлення синхронізує TrainingLoadMetric             |

---

## Датасети для дослідження

Ноутбуки `ml-service/srpe_analysis.ipynb`, `ml-service/methods_comparison.ipynb` та `ml-service/readiness_analysis.ipynb` використовують два публічних датасети для відтворення результатів бакалаврського дослідження. Дані **не входять до репозиторію** — їх потрібно завантажити окремо, створивши в кореневій папці папку data

### PMData

| Поле    | Значення                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------- |
| Джерело | https://osf.io/vx4bk/overview                                                                           |
| Опис    | 16 учасників, Fitbit + PMSys, 631 сесія — порівняння методів sRPE та навчання персональної Ridge-моделі |

### SoccerMon

| Поле    | Значення                                                                                    |
| ------- | ------------------------------------------------------------------------------------------- |
| Джерело | https://zenodo.org/records/10033832                                                         |
| Опис    | 50 футболістів (TeamA + TeamB), сезон 2020–2021 — дослідження предикторів readiness/fatigue |

## Використані джерела

1. Foster C. Monitoring training in athletes with reference to overtraining syndrome. Med Sci Sports Exerc. 1998;30(7):1164-8. https://pubmed.ncbi.nlm.nih.gov/9662690/
2. Halson SL. Monitoring training load to understand fatigue in athletes. Sports Med. 2014;44(S2):S139-47. https://pubmed.ncbi.nlm.nih.gov/25200666/
3. Leppich R. et al. Prediction of Perceived Exertion Ratings in National Level Soccer Players Using Wearable Sensor Data and Machine Learning Techniques. J Sports Sci Med. 2024;23(4):744-753. https://pubmed.ncbi.nlm.nih.gov/39649569/
4. ASP.NET Core документація — https://learn.microsoft.com/aspnet/core
5. Expo / React Native документація — https://docs.expo.dev
6. scikit-learn документація — https://scikit-learn.org
