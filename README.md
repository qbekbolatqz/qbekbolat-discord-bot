# Қауымдастық боты

## Іске қосу
1. https://discord.com/developers/applications → **New Application**. **Bot** бөлімінде **Server Members Intent** пен **Message Content Intent** екеуін қос. **Reset Token** басып, токенді көшіріп ал. Оны ешкімге жіберме, GitHub-қа салма.
2. **OAuth2 → URL Generator**: `bot` және `applications.commands` белгіле. Рұқсаттар: Manage Channels, Manage Roles, Moderate Members, Manage Messages, View Channels, Send Messages, Embed Links, Attach Files, Read Message History, Connect, Move Members. Шыққан сілтемемен ботты серверіңе қос.
3. Осы файлдарды жаңа GitHub репозиторийіне сал.
4. Render → **New → Web Service** → сол репозиторий. Build: `npm install`, Start: `npm start`.
5. Render-дегі **Environment** бөліміне қос:
   - `DISCORD_TOKEN`: бот токені
   - `GUILD_ID`: сервер ID (Discord баптауында Developer Mode қосып, серверді оң жақ батырмамен бас → Copy Server ID)
6. Render-дің тегін 750 сағаты бүкіл аккаунтқа ортақ: екі тегін сервисті тәулік бойы қосып қойсаң, айдың соңында екеуі де тоқтайды.
7. Discord-та `/setup` жаз.

`/setup` ештеңе өшірмейді: жасырын `bot-data` каналын жасап, баптауды тексереді. `config.js` ішінде ойын не деңгей рөлдері жазылса, соларды да қосады.
Бот рөлі сервер баптауында ол беретін және мут беретін рөлдерден жоғары тұруы керек.
`bot-data` каналын өшірме: деңгейлер мен ескертулер сонда сақталады.
Канал аттары мен ережелер `config.js` ішінде.

## Командалар
Бәріне: `/rank` `/top` `/quiz` `/guess` `/rps` `/coin` `/dice`
Модераторға: `/warn` `/mute` `/unmute` `/warns` `/clearwarns`
Админге: `/setup` `/welcometest` `/banner`

## Баннер промпттары
Мәтінді кейін Canva сияқты редакторда қосқан дұрыс: генераторлар қазақ әріптерін жиі бұзады.

**Сервер баннері (16:9, 960×540)**
> Wide 16:9 banner, two cheerful original gamer characters sitting back to back with headsets and controllers, behind them a world split into three zones: blocky voxel hills, colorful toy-brick obstacle course, physics sandbox workshop with floating props. Neon purple and teal rim light, cinematic depth, clean 3D render, empty space in the center for a title, no text, no logos.

**YouTube баннері (16:9, 2560×1440, маңызды бөлігі ортада)**
> Ultra wide gaming channel banner, 16:9, two original gamer characters centered, laughing, dynamic pose, exploding colorful cubes and gadgets around them, dark purple to teal gradient background, all important elements inside the central strip, edges only background, bold 3D cartoon style, no text, no logos.

**Қош келдің суреті (16:9)**
> Cozy voxel-style village gate at sunset, glowing lanterns, open doors with warm light, path leading inside, friendly atmosphere, 3D render, empty sky area for text, no text, no logos.
