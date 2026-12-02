# Публикация oTmenenniyDLC на Netlify

Проект уже подготовлен: фронтенд остаётся в `public/`, а серверная часть
работает как две Netlify-функции:

- `/api/*` — регистрация, вход, кабинет, ключи, HWID, пароль;
- `/download` — выдача установщика только после входа.

Аккаунты, сессии и использованные ключи хранятся в Netlify Blobs. База SQLite
на Netlify не используется, поэтому данные не пропадают при передеплое.

---

## 1. Загрузите обновлённый код на GitHub

В папке проекта:

```powershell
cd "C:\Users\ggdro\OneDrive\Desktop\oTmenenniyDLC\site"
git add .
git commit -m "Add Netlify functions and Blobs storage"
git push
```

Если `git push` не настроен — сначала выполните шаги из `GITHUB-RENDER.md`,
раздел 3. Репозиторий тот же:

```
https://github.com/gdeggrd/otmenenniy-dlc-site
```

---

## 2. Создайте аккаунт Netlify

1. Откройте <https://app.netlify.com/signup>.
2. Нажмите **Sign up with GitHub**.
3. Разрешите Netlify доступ к репозиторию `gdeggrd/otmenenniy-dlc-site`.

---

## 3. Подключите репозиторий

1. В панели Netlify нажмите **Add new site** → **Import an existing project**.
2. Выберите **GitHub**.
3. Найдите репозиторий `otmenenniy-dlc-site` и нажмите на него.
4. Netlify прочитает `netlify.toml`. Проверьте настройки:

   | Параметр | Значение |
   | --- | --- |
   | Branch to deploy | `main` |
   | Build command | оставить пустым |
   | Publish directory | `public` |
   | Functions directory | `netlify/functions` |

5. Нажмите **Deploy site**.

Первый деплой занимает 1–3 минуты. После него появится адрес вида:

```
https://random-name-123.netlify.app
```

Имя можно изменить: **Site configuration → General → Site details → Change site name**.
Например, получится:

```
https://otmenenniy-dlc.netlify.app
```

---

## 4. Добавьте переменные окружения

Откройте:

```
Site configuration → Environment variables → Add a variable
```

Добавьте обязательные:

| Переменная | Значение |
| --- | --- |
| `LICERS_BASE_URL` | `https://licers.com` |
| `LICERS_PRODUCT_ID` | `d780296a-a420-4f61-8150-dba7ccbad083` |
| `LICERS_PUBLIC_KEY` | `+FexR3RkUxQzQ1faoEnXdEZINDjkdpP8A0OJ9QrzmGQ=` |

Необязательные — только если создадите отдельные продукты в Licers:

| Переменная | Значение |
| --- | --- |
| `LICERS_PRODUCT_ID_BETA` | ID Beta-продукта |
| `LICERS_PRODUCT_ID_RESET` | ID продукта для сброса HWID |
| `OTD_BETA_KEY_PREFIX` | например `BETA` |
| `OTD_RESET_KEY_PREFIX` | например `RSET` |

После добавления переменных нажмите **Save**, затем:

```
Deploys → Trigger deploy → Deploy site
```

---

## 5. Проверьте сайт

Откройте по очереди:

| Адрес | Ожидание |
| --- | --- |
| `/api/health` | `{"ok":true,...}` |
| `/` | главная с фото-фоном, снегом и шапкой Санты |
| `/#/register` | создание аккаунта |
| `/#/login` | вход |
| `/#/cabinet` | кабинет с тремя карточками ключей |
| `/download` без входа | редирект на `/#/login` |

База новая и пустая — зарегистрируйте аккаунт заново. Старые аккаунты из
`data/site.db` автоматически не переносятся.

---

## 6. Установщик для скачивания

Есть два способа.

### Способ 1 — ссылка `LOADER_URL` (проще)

1. Загрузите `.exe` в GitHub Releases или на любой прямой хостинг файлов.
2. Скопируйте прямую ссылку на файл.
3. В Netlify добавьте переменную:

```
LOADER_URL=https://ссылка-на-ваш-файл.exe
```

После входа пользователь нажмёт «Скачать», функция проверит сессию и
перенаправит на файл. Без входа ссылка не выдаётся.

### Способ 2 — Netlify Blobs

Функция ищет файл по ключу:

```
loader/oTmenenniyDLC-Setup-1.0.0.exe
```

Загрузить его можно через Netlify CLI:

```powershell
npm.cmd install -g netlify-cli
netlify login
cd "C:\Users\ggdro\OneDrive\Desktop\oTmenenniyDLC\site"
netlify link
netlify blobs:set otd "loader/oTmenenniyDLC-Setup-1.0.0.exe" --input "C:\путь\к\oTmenenniyDLC-Setup-1.0.0.exe"
```

Если файла нет, `/download` вернёт 404, но остальной сайт продолжит работать.

---

## 7. Ограничения бесплатного Netlify

- Бесплатный план: 300 кредитов в месяц.
- Functions и Blobs входят в бесплатный план.
- При большом трафике кредиты могут закончиться — тогда нужен платный план
  или переезд на VPS.
- Первый запрос после простоя может быть чуть медленнее (холодный старт).

---

## 8. Обновления сайта

После правок:

```powershell
cd "C:\Users\ggdro\OneDrive\Desktop\oTmenenniyDLC\site"
git add .
git commit -m "Описание изменений"
git push
```

Netlify пересоберёт сайт автоматически.

---

## 9. Частые ошибки

| Симптом | Причина |
| --- | --- |
| `404` на `/api/health` | В настройках не указана папка функций `netlify/functions` или деплой не завершён. |
| Ошибка `Cannot find module '@netlify/blobs'` | Netlify не установил зависимости. Проверьте, что `package.json` и `package-lock.json` загружены в репозиторий. |
| Ключи не активируются | Не заданы `LICERS_PRODUCT_ID` / `LICERS_PUBLIC_KEY` или в них опечатка. |
| Аккаунты пропали | Данные пишутся в Blobs. Проверьте, что не удаляли Blobs и не меняли проект Netlify. |
| `/download` возвращает 404 | Не задан `LOADER_URL` и файл не загружен в Blobs. |
