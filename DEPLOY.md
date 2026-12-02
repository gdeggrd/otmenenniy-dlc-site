# Развёртывание oTmenenniyDLC

Сайт — это один Node.js-процесс без внешних зависимостей: он отдаёт статику,
REST API и хранит аккаунты в SQLite. Поэтому для запуска достаточно Node 22+
или Docker-образа.

## 1. Что нужно настроить до публикации

| Переменная | Зачем |
| --- | --- |
| `LICERS_BASE_URL` | `https://licers.com` |
| `LICERS_PRODUCT_ID` | ID продукта для обычных ключей подписки |
| `LICERS_PUBLIC_KEY` | Публичный Ed25519-ключ Licers |
| `LICERS_PRODUCT_ID_BETA` | Отдельный продукт для Beta-ключей |
| `LICERS_PRODUCT_ID_RESET` | Отдельный продукт для ключей сброса HWID |
| `OTD_SECURE_COOKIE` | `1`, если сайт работает по HTTPS |
| `OTD_BETA_KEY_PREFIX` | Необязательный префикс Beta-ключей, например `BETA` |
| `OTD_RESET_KEY_PREFIX` | Необязательный префикс ключей сброса, например `RSET` |
| `OTD_DB` | Путь к базе, например `/app/data/site.db` |

Разделение ключей работает так:

- **Подписка** — продукт `LICERS_PRODUCT_ID`.
- **Beta** — продукт `LICERS_PRODUCT_ID_BETA`; если он не задан, используется основной.
- **Сброс HWID** — продукт `LICERS_PRODUCT_ID_RESET`; если он не задан, используется основной.

Пока отдельные продукты в Licers не созданы, сайт принимает любой валидный ключ
для любого действия. Чтобы разделение было настоящим, создайте в Licers три
продукта и укажите их ID. Один и тот же ключ всё равно нельзя использовать
дважды: сервер помечает использованные ключи в таблице `key_uses`.

Ключи сброса HWID продаются отдельным товаром на FunPay. Ссылка на продавца
задана в `server.js` (`FUNPAY_URL`) и на странице продуктов.

## 2. Быстрый локальный запуск

```bat
cd site
node --no-warnings server.js
```

Откройте <http://localhost:8090>. База создастся в `site/data/site.db`.

Docker:

```bash
docker build -t otd-site .
docker run -d --name otd-site -p 8080:8080 \
  -v otd-data:/app/data \
  -e OTD_SECURE_COOKIE=0 \
  -e LICERS_PRODUCT_ID=... \
  -e LICERS_PUBLIC_KEY=... \
  otd-site
```

## 3. Бесплатный вариант: Render

В репозитории есть `render.yaml`.

1. Загрузите проект на GitHub.
2. В Render: **New → Blueprint**, выберите репозиторий.
3. Render создаст Docker-сервис и попросит значения `sync: false`.
4. Вставьте `LICERS_PRODUCT_ID`, `LICERS_PUBLIC_KEY` и ID продуктов Beta/сброса.
5. После сборки сайт будет доступен по адресу вида
   `https://otmenenniy-dlc.onrender.com`.

Важно: на бесплатном плане Render диск временный. База `site.db` может
сбрасываться при переразвёртывании и после долгого простоя. Для реальных
аккаунтов включите платный диск (блок `disk` в `render.yaml`) или используйте
вариант ниже.

## 4. Бесплатный вариант с постоянной базой: Oracle Always Free

Это самый честный бесплатный способ: полноценная VM с постоянным диском.
Нужна карта для верификации, но Always Free ресурсы не списывают деньги.

1. Создайте аккаунт Oracle Cloud и VM `VM.Standard.A1.Flex` (Always Free).
2. Выберите Ubuntu 24.04, откройте порты `80` и `443` в security list.
3. Установите Node 22 и Git:

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs git
   ```

4. Скопируйте проект на сервер и запустите:

   ```bash
   cd ~/otd/site
   export LICERS_PRODUCT_ID=...
   export LICERS_PUBLIC_KEY=...
   export OTD_SECURE_COOKIE=1
   node --no-warnings server.js
   ```

5. Для автозапуска создайте systemd-сервис:

   ```ini
   [Unit]
   Description=oTmenenniyDLC site
   After=network.target

   [Service]
   WorkingDirectory=/home/ubuntu/otd/site
   Environment=PORT=8090
   Environment=OTD_SECURE_COOKIE=1
   Environment=LICERS_PRODUCT_ID=...
   Environment=LICERS_PUBLIC_KEY=...
   ExecStart=/usr/bin/node --no-warnings server.js
   Restart=always
   User=ubuntu

   [Install]
   WantedBy=multi-user.target
   ```

   Сохраните как `/etc/systemd/system/otd-site.service`, затем:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now otd-site
   ```

6. Поставьте Caddy — он сам получит HTTPS-сертификат:

   ```bash
   sudo apt install -y caddy
   ```

   `/etc/caddy/Caddyfile`:

   ```
   otd.example.com {
       reverse_proxy 127.0.0.1:8090
   }
   ```

## 5. Домен

Домен `oTmenenniyDLC.xyz` не является бесплатным: регистрация `.xyz` стоит
деньги. Бесплатные варианты:

- **Самый простой** — бесплатный поддомен Render, который выдаётся
  автоматически: `https://otmenenniy-dlc.onrender.com`. Отдельный домен не
  нужен.
- **DuckDNS** — бесплатный поддомен вида `otd-site.duckdns.org`. Нужен вход
  через GitHub/Google и `A`-запись на IP сервера (Oracle Cloud).
- **is-a.dev / js.org** — бесплатные поддомены через pull request на GitHub.
  Дают адрес вида `otd.is-a.dev`, но требуют аккаунт GitHub.
- **Cloudflare** — бесплатный DNS и прокси, если домен уже куплен.
- **Freenom-подобные** зоны не рекомендуются: они нестабильны.

Если позже купите `oTmenenniyDLC.xyz`, в панели DNS создайте `A`-запись на
IP сервера и укажите домен в Caddy. Для Render — `CNAME` на
`*.onrender.com`, либо добавьте домен в настройках сервиса Render.

### Временная ссылка без хостинга

Можно быстро показать сайт через туннель с домашнего ПК: Cloudflare Quick
Tunnel, Serveo или localtunnel. Это не постоянный домен: ссылка меняется
после перезапуска, а сам сайт доступен только пока включён компьютер.
В некоторых сетях (включая провайдеров с DPI) такие туннели обрываются через
десятки секунд — тогда остаётся только полноценный хостинг из разделов 3–4.
Регистрацию аккаунта на Render, DuckDNS или GitHub нельзя выполнить из кода
проекта: нужен ваш вход и подтверждение почты.

## 6. Проверка после публикации

- `GET /api/health` возвращает `{ "ok": true }`.
- `GET /api/config` показывает `keyProducts` и `licersConfigured: true`.
- Регистрация создаёт аккаунт, вход ставит cookie.
- `/download` без входа перенаправляет на `/#/login`.
- Активация ключа подписки продлевает доступ.
- Сброс HWID открывает окно ввода ключа и без ключа сброса не работает.
- В шапке на всех страницах отображается новогодняя шапка, снег идёт только
  на главной.

## 7. Резервные копии

База — один файл. Делайте копию минимум раз в сутки:

```bash
sqlite3 /path/to/site/data/site.db ".backup '/backup/site-$(date +%F).db'"
```

Храните копии вне сервера. Без базы пользователи и подписки не восстановятся.
