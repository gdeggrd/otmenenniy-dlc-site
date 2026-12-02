# Публикация oTmenenniyDLC на GitHub + Render (бесплатно)

Эта инструкция даёт постоянную ссылку вида
`https://otmenenniy-dlc.onrender.com` с бесплатным HTTPS.

> Важно: на бесплатном Render база данных временная. Это нормально для демо и
> тестов, но для реальной продажи ключей используйте Oracle Always Free
> (раздел 4 в `DEPLOY.md`) или платный диск Render.

---

## 0. Что уже готово в проекте

- `Dockerfile` — образ Node 22.
- `render.yaml` — blueprint для Render.
- `.gitignore` — не отправляет `data/`, `node_modules/`, логи.
- `package.json` — команда `npm start`.
- Локальный git-репозиторий создан, файлы проиндексированы
  (`git init` + `git add .` уже выполнены).

Данные для переменных Render:

| Переменная | Значение |
| --- | --- |
| `LICERS_PRODUCT_ID` | `d780296a-a420-4f61-8150-dba7ccbad083` |
| `LICERS_PUBLIC_KEY` | `+FexR3RkUxQzQ1faoEnXdEZINDjkdpP8A0OJ9QrzmGQ=` |

`LICERS_PRODUCT_ID_BETA`, `LICERS_PRODUCT_ID_RESET` и префиксы можно оставить
пустыми. Тогда сайт будет принимать любой валидный ключ для любого действия.
Чтобы разделение ключей было настоящим, создайте отдельные продукты в
кабинете Licers и вставьте их ID.

---

## 1. Аккаунт GitHub

1. Откройте <https://github.com/signup>.
2. Укажите почту, пароль и имя пользователя.
3. Подтвердите почту по письму от GitHub.

Если аккаунт уже есть — пропустите шаг.

---

## 2. Создайте пустой репозиторий

1. Откройте <https://github.com/new>.
2. **Repository name:** `otmenenniy-dlc-site`.
3. Выберите **Private** (или Public — не критично).
4. **Не ставьте** галочки `Add a README`, `Add .gitignore`, `Choose a license` —
   репозиторий должен быть пустым.
5. Нажмите **Create repository**.
6. Скопируйте адрес вида
   `https://github.com/ВАШ_ЛОГИН/otmenenniy-dlc-site.git`.

---

## 3. Загрузите сайт на GitHub

Откройте PowerShell и выполните команды по одной. Замените имя, почту и
`ВАШ_ЛОГИН` на свои.

```powershell
cd "C:\Users\ggdro\OneDrive\Desktop\oTmenenniyDLC\site"

git config user.name "Ваше Имя"
git config user.email "ваша_почта@example.com"

git commit -m "oTmenenniyDLC site"
git branch -M main

git remote add origin https://github.com/ВАШ_ЛОГИН/otmenenniy-dlc-site.git
git push -u origin main
```

При `git push` GitHub попросит войти. Проще всего выбрать вход через браузер
(Git Credential Manager). Если попросит пароль — обычный пароль не подойдёт,
нужен Personal Access Token:

1. GitHub → **Settings → Developer settings → Personal access tokens →
   Tokens (classic) → Generate new token**.
2. Права: `repo`.
3. Скопируйте токен и вставьте его вместо пароля.

Альтернатива без команд — **GitHub Desktop**:
<https://desktop.github.com/> → **Add local repository** → выбрать папку
`site` → **Publish repository**.

### Если `remote origin already exists`

```powershell
git remote set-url origin https://github.com/ВАШ_ЛОГИН/otmenenniy-dlc-site.git
```

### Если `git commit` ругается на имя/почту

Повторите `git config user.name` и `git config user.email` из блока выше.

Проверить, что база не попала в git:

```powershell
git status
```

В списке не должно быть `data/site.db`.

---

## 4. Подключите Render

1. Откройте <https://render.com> и нажмите **Get Started**.
2. Выберите **GitHub** и разрешите доступ к репозиториям.
3. В панели Render нажмите **New + → Blueprint**.
4. Выберите репозиторий `otmenenniy-dlc-site` и нажмите **Connect**.
5. Render прочитает `render.yaml` и покажет сервис `otmenenniy-dlc`.
6. Он попросит заполнить переменные с пометкой `sync: false`:

   - `LICERS_PRODUCT_ID` → `d780296a-a420-4f61-8150-dba7ccbad083`
   - `LICERS_PUBLIC_KEY` → `+FexR3RkUxQzQ1faoEnXdEZINDjkdpP8A0OJ9QrzmGQ=`
   - `LICERS_PRODUCT_ID_BETA` → оставить пустым
   - `LICERS_PRODUCT_ID_RESET` → оставить пустым
   - `OTD_BETA_KEY_PREFIX` → оставить пустым
   - `OTD_RESET_KEY_PREFIX` → оставить пустым

7. Нажмите **Apply** / **Create Web Service**.
8. Дождитесь статуса **Live** (обычно 2–5 минут).
9. Сверху будет ссылка вида
   `https://otmenenniy-dlc.onrender.com`.

Если имя `otmenenniy-dlc` уже занято, Render предложит другое — используйте его.

---

## 5. Проверка после публикации

Откройте по очереди:

| Адрес | Ожидание |
| --- | --- |
| `/api/health` | `{"ok":true,...}` |
| `/` | главная с фото-фоном, снегом и шапкой Санты |
| `/#/register` | регистрация нового аккаунта |
| `/#/login` | вход |
| `/#/cabinet` | личный кабинет с тремя карточками ключей |
| `/download` без входа | редирект на `/#/login` |

База на Render пустая, поэтому зарегистрируйте новый аккаунт. Старые аккаунты
с домашнего компьютера туда не переносятся.

Активация ключа должна работать: Render получает `LICERS_PRODUCT_ID` и
`LICERS_PUBLIC_KEY`, а проверка подписи идёт на сервере.

---

## 6. Как обновлять сайт

После правок:

```powershell
cd "C:\Users\ggdro\OneDrive\Desktop\oTmenenniyDLC\site"
git add .
git commit -m "Описание изменений"
git push
```

Render сам пересоберёт и перезапустит сайт (`autoDeploy: true`).

Переменные окружения меняются в Render: **сервис → Environment → Edit**.

---

## 7. Ограничения бесплатного Render

1. **Засыпание.** После ~15 минут без посетителей сервис засыпает. Первый
   заход после сна занимает 30–60 секунд.
2. **Временная база.** Файл `/app/data/site.db` может исчезнуть при
   переразвёртывании или перезапуске. Это значит:
   - аккаунты и подписки могут пропасть;
   - таблица использованных ключей `key_uses` тоже может очиститься, и
     старый ключ теоретически можно активировать повторно.

Для демо это приемлемо. Для реальной продажи ключей нужно постоянное
хранилище:

- **Oracle Cloud Always Free** — бесплатная VM с постоянным диском
  (инструкция в `DEPLOY.md`, раздел 4). Рекомендуемый вариант.
- **Render + платный диск** — включить блок `disk` в `render.yaml` и перейти
  на платный план.
- **Внешняя база** (Postgres) — потребует доработки кода, сейчас не реализовано.

---

## 8. Бесплатный красивый домен (необязательно)

Адрес `*.onrender.com` уже бесплатный и рабочий. Если хочется свой:

- **DuckDNS** — `https://duckdns.org` → вход через GitHub/Google → создать
  `otmenenniy-dlc` → получить `otmenenniy-dlc.duckdns.org`. Подходит для VM
  Oracle (A-запись на IP сервера). Для Render не подходит: у Render нет
  постоянного IP, нужен CNAME.
- **is-a.dev** — бесплатный поддомен `otd.is-a.dev` через pull request на
  GitHub. Пример файла `domains/otd.json`:

  ```json
  {
    "owner": {
      "username": "ВАШ_ЛОГИН",
      "email": "ваша_почта@example.com"
    },
    "record": {
      "CNAME": "otmenenniy-dlc.onrender.com"
    }
  }
  ```

  Точную схему сверяйте с документацией <https://www.is-a.dev/docs/>.
- **Свой `.xyz`** — покупается на Namecheap/Porkbun за небольшую сумму,
  затем в Render: **Settings → Custom Domains → Add**.

Все эти варианты требуют вашего аккаунта GitHub/почты — их нельзя создать
из кода проекта.

---

## 9. Частые ошибки

| Симптом | Причина и решение |
| --- | --- |
| Render не видит `render.yaml` | В корень репозитория загружена папка `site`, а не её содержимое. В корне должны лежать `render.yaml`, `Dockerfile`, `server.js`, `public/`. |
| Build failed | Откройте **Logs → Build**. Чаще всего нет доступа к GitHub или синтаксическая ошибка. |
| Сайт открылся, но ключи не работают | Не заданы `LICERS_PRODUCT_ID` / `LICERS_PUBLIC_KEY` либо они с опечаткой. |
| `502 Bad Gateway` сразу после деплоя | Сервис ещё стартует. Подождите минуту. |
| Долгий первый заход | Бесплатный Render засыпает. Это нормально. |
| Аккаунты пропали после обновления | Временный диск Render. Нужен Oracle или платный диск. |
