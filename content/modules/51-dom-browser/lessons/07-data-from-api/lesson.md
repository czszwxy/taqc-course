# Дані з API на сторінці

У модулі «TypeScript: ООП, модулі й async» ти вже отримував(ла) дані через `fetch` і перевіряв(ла) `response.ok`. На сторінці додається головне: **людина бачить, що відбувається**. Поки дані йдуть — індикатор, коли прийшли — список, коли нічого не знайшлося — пояснення, коли щось зламалося — зрозуміле повідомлення і спосіб спробувати ще раз.

## Чотири стани

| Стан | Що бачить людина |
|---|---|
| завантаження | «Завантаження…», кнопки фільтрів можна вимкнути |
| дані | список |
| порожньо | «Нічого не знайдено» — не порожня біла смуга |
| помилка | «Не вдалося завантажити…» + «Спробувати ще раз» |

Віджет погоди:

```ts
interface Forecast {
  city: string;
  temperature: number;
}

async function loadForecast(city: string): Promise<void> {
  status.textContent = 'Завантаження…';
  panel.setAttribute('aria-busy', 'true');
  retry.hidden = true;
  try {
    const response = await fetch(`${API}/forecast?city=${encodeURIComponent(city)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const forecast = (await response.json()) as Forecast;
    status.textContent = `${forecast.city}: ${forecast.temperature} °C`;
  } catch {
    status.textContent = 'Не вдалося завантажити прогноз';
    retry.hidden = false;
  } finally {
    panel.setAttribute('aria-busy', 'false');
  }
}
```

- `fetch` **не кидає помилку** на 404 чи 500 — лише на мережеву (немає зв'язку). Тому `if (!response.ok) throw …` переводить погану відповідь у той самий `catch`.
- `finally` виконується в обох випадках — ідеальне місце, щоб зняти «завантаження».
- `aria-busy="true"` каже екранному читачу, що вміст оновлюється; `role="status"` зачитує результат.

## Параметри запиту

Значення від людини (місто, категорія, пошук) в URL кодують: `encodeURIComponent(city)` або `URLSearchParams`:

```ts
const params = new URLSearchParams({ city, units: 'metric' });
await fetch(`${API}/forecast?${params}`);
```

## Застарілі відповіді

Людина швидко перемкнула «Київ» → «Львів». Запит для Києва повільний і повертається **після** львівського — і на екрані опиняється Київ. Захист — запам'ятати, який запит останній:

```ts
let latestRequest = 0;

async function loadForecast(city: string): Promise<void> {
  const requestId = ++latestRequest;
  const response = await fetch(/* … */);
  const forecast = (await response.json()) as Forecast;
  if (requestId !== latestRequest) return;        // відповідь застаріла — ігноруємо
  render(forecast);
}
```

Інший спосіб — `AbortController`: перед новим запитом скасувати попередній (`controller.abort()`).

> [!TIP]
> У задачах цього модуля `fetch` ходить до офлайн-API Gadgetly (`https://api.gadgetly.test`) — того самого, що в модулі про async. Check уміє «призупинити» його, щоб побачити стан завантаження, і «зламати», щоб перевірити помилку.

> [!QA]
> Стани — найкраще джерело тест-кейсів для сторінки з даними: повільна мережа (DevTools → Network → Slow 4G), офлайн, сервер відповідає 500, порожній результат, швидке перемикання фільтрів. Більшість багів живе не в «щасливому шляху», а саме тут.

## Підсумок

- Чотири стани: завантаження, дані, порожньо, помилка — кожен видно на сторінці.
- `if (!response.ok) throw` + `try / catch / finally`: одна гілка для всіх помилок, `finally` знімає завантаження.
- `aria-busy` на області, що оновлюється, `role="status"` для повідомлень.
- Параметри — через `encodeURIComponent` чи `URLSearchParams`.
- Ігноруй застарілі відповіді (номер запиту або `AbortController`).
