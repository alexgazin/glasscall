# Glass: руководство владельца (выкатка, откат, выключатель рисования)

Здесь нет секретов: значения ключей храните только в переменных сервиса Railway (Variables) и в своём менеджере паролей.

## 1. Выключатель рисования («kill switch»)
Рисование и доска можно выключить для всех **за секунды и без перезапуска**: звонок, видео, звук, чат и показ экрана продолжают работать.

**Один раз настройте:** в Railway → сервис → Variables добавьте `ADMIN_TOKEN` — длинная случайная строка, **не короче 16 символов** (например, выдача менеджера паролей, 32+ символа). Без неё (или если она короче 16 символов) адреса `/admin/...` не существуют — отвечают 404 как любая несуществующая страница.

Подставьте свой адрес сервиса вместо `ВАШ-САЙТ` и храните токен в переменной оболочки, а не в тексте команды (чтобы он не попал в историю):
```bash
read -rs ADMIN_TOKEN            # вставьте токен, Enter (на экране не виден)
SITE=https://ВАШ-САЙТ

# узнать состояние (и как сервер видит ваш адрес):
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" $SITE/admin/annot

# ВЫКЛЮЧИТЬ рисование и доску у всех (идущие сеансы закрываются сразу):
curl -s -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' -d '{"on":false}' $SITE/admin/annot

# ВКЛЮЧИТЬ обратно (тем, кто сейчас показывает экран, сеанс рисования начнётся заново):
curl -s -X POST -H "Authorization: Bearer $ADMIN_TOKEN" -H 'content-type: application/json' -d '{"on":true}' $SITE/admin/annot
```
Ответ — JSON вида `{"annot":false,"rooms":2,"sessions":0,...}`. Коды: `401` — неверный токен, `429` — слишком часто (лимит по IP; повторите через несколько минут), `404` — токен не настроен, `400` — не понят тело запроса.

Что происходит при выключении: у всех открытых страниц кнопки «Рисовать» и пункт «Доска» пропадают, нарисованное стирается, `annot.js` новым страницам не отдаётся и не загружается; сообщения рисования сервер выбрасывает. Новым входящим сервер сразу пишет `annot:false`.

**Важно:** переключатель живёт в памяти сервера. После перезапуска или нового деплоя рисование снова включено (если не задано `ANNOT=0`). Чтобы оно оставалось выключенным **надолго**, задайте в Variables `ANNOT=0` (сервис перезапустится сам) и уберите, когда всё исправлено.

Проверка: откройте звонок и убедитесь, что в «Ещё» нет пункта «Доска» и при показе экрана нет кнопки «Рисовать».

## 2. Выкатка и откат
Сейчас деплой идёт либо через загрузку сборки (`git archive`), либо через подключённый GitHub-репозиторий (см. README → «Запуск»).

**Откатить неудачный деплой:** Railway → сервис → вкладка **Deployments** → найдите предыдущий успешный деплой (зелёный, «Active/Removed» с нужным временем и коммитом) → меню «⋯» рядом с ним → **Redeploy** (в новом интерфейсе может называться «Rollback»). Railway запустит ту же сборку заново; переменные берутся текущие. Займёт около минуты; идущие звонки на секунды теряют сигнальный канал и сами переподключаются (медиа идёт напрямую между участниками, оно не прерывается).

Если дело в самом рисовании — **сначала выключатель (п. 1)**: это быстрее отката и не трогает остальное. Если сломался только новый вид экрана показа («стол») — добавьте к адресу `?desk=0` (или в консоли браузера `localStorage['glass.desk']='0'`): вернётся прежняя карточка показа без нового деплоя; это флаг страницы, у каждого пользователя свой.

## 3. Что проверить после каждого релиза (10 минут, два окна браузера)
1. `GET /healthz` отвечает `ok`; `GET /api/version` показывает новый `build`.
2. Звонок вдвоём: видно и слышно обоих; чат работает.
3. «Показать экран» → у второго видна страница, рядом лица; «Рисовать» → линия видна у обоих; цвет ведущего красный.
4. Корзина просит второе нажатие; «Вернуть» возвращает; «Остановить показ» с линиями спрашивает.
5. «Ещё → Доска» открывается и закрывается.
6. Выключатель (п. 1): выключить → у обоих пропали «Рисовать» и «Доска»; включить → вернулись.
7. Прогон автотестов локально до выкатки: `node --check server.js`, затем по одному `node test/…` (smoke, features, resilience, facetime, idle, security, chat, chatfiles, design, lifecycle, zoom, layoutfit, annot, annot-races, dualshare, lessonui, signal, media, sfu).
8. Раз в крупный релиз — репетиция из `docs/LESSON-REHEARSAL.md` на настоящих устройствах (iPhone, Android, Mac).

## 4. Переменные окружения (Variables в Railway)
| Переменная | Для чего | По умолчанию |
|---|---|---|
| `PORT` | порт (Railway задаёт сам) | 3000 |
| `ANNOT` | `0` — рисование и доска выключены с запуска | включено |
| `ADMIN_TOKEN` | токен выключателя (≥ 16 символов); без него `/admin/annot` не существует | нет |
| `TRUST_PROXY_HOPS` | сколько доверенных прокси перед сервером при чтении `X-Forwarded-For` (правый край): 1 — Railway; 0 — заголовок не читать | 1 |
| `MAX_PEERS` | людей в комнате без SFU | 8 |
| `SFU_AT`, `MAX_PEERS_SFU` | с какого числа людей включается SFU; предел с SFU | 4; 16 |
| `CF_SFU_APP_ID`, `CF_SFU_APP_SECRET` | Cloudflare Realtime SFU (секрет только на сервере) | нет |
| `CF_SFU_API`, `SFU_RETRY_MS`, `SFU_BACK_MS` | служебные для SFU (адрес API, паузы) | см. server.js |
| `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN` | Cloudflare TURN (рекомендуется) | нет |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` / `TURN_SECRET` | свой TURN / coturn | нет |
| `METERED_DOMAIN`, `METERED_API_KEY` | Metered TURN | нет |
| `BUILD_ID` | номер сборки, который видят страницы (иначе хэш файлов) | хэш |
| `GRACE_MS` | сколько сервер держит место после обрыва сокета | 30000 |

Значения секретов (`*_SECRET`, `*_TOKEN`, `*_KEY`, `ADMIN_TOKEN`) не вставляйте в чаты, тикеты и репозиторий.

## 5. Адрес клиента и лимиты (X-Forwarded-For)
Все лимиты по адресу (вход в комнату, подбор пароля, `/api/ice`, `/admin/annot`) считают адрес так: берётся **крайний справа** элемент `X-Forwarded-For` (его дописал ближайший доверенный прокси; всё, что клиент мог подставить, стоит левее и игнорируется). Если Railway заменяет заголовок целиком, справа остаётся единственный адрес — результат тот же. Проверить, каким сервер видит ваш адрес: `curl -s -H "Authorization: Bearer $ADMIN_TOKEN" $SITE/admin/annot` → поле `you.ip` (сравните с тем, что показывает «мой IP»). Если когда-нибудь перед сервисом появится ещё один прокси (например, свой Cloudflare), поставьте `TRUST_PROXY_HOPS=2`.

## 6. Если что-то сломалось на уроке
1. Рисование глючит у всех → выключатель (п. 1), урок продолжается голосом, чатом и показом.
2. Не заходят люди / странные ошибки после выкатки → откат (п. 2).
3. Не хватает видео или звука у одного человека → это сеть/устройство: см. «Связь и качество» в «Ещё» и README.
Данные: ничего не хранится на диске, линии и чат живут в памяти комнаты и исчезают, когда в ней никого не остаётся.

## Room protection after an empty room or a restart

A room's password, guest list, lock and waiting-room switch outlive the room for 12 hours (15 minutes when nothing is set but the creator), together with a hash of the creator's secret token: the creator walks in without the password and gets the host role back; a stranger meets the same protection. The creator's token is kept in the browser's localStorage, per room.
Set `TOMB_FILE=/path/glass-protect.json` (a volume path) to keep this across a server restart (hashes only, file mode 0600; written every few seconds and on SIGTERM). Without it a restart forgets the rooms; the creator's open page then puts the protection back by itself (and says so) if it becomes host again.
Other limits (env, optional): `ROOM_IDLE_MS` (idle room expiry, default 8 h), `IMG_GLOBAL_MAX` (all chat pictures together, default 96 MB), `PROT_TTL_MS`, `BARE_TTL_MS`.
Moderation (timer, poll, switch drawing off, clear all, mute) belongs to the host and to whoever opened a board; a guest that only claims to share can draw and present, nothing more.
