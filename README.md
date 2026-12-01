# Tipsy Character Exporter

A Chrome extension (Manifest V3, no third-party libraries) that backs up the characters you created on [tipsy.chat](https://tipsy.chat) — most chatted first — as a ZIP of PNG character cards plus a Markdown summary. Everything runs in your browser; nothing is uploaded anywhere.

Privacy policy: https://aster110.github.io/tipsy-character-exporter/privacy.html

## Use

1. Install the extension (Chrome Web Store, or `chrome://extensions` → Developer mode → Load unpacked → `extension/`).
2. Log in to tipsy.chat.
3. Click the toolbar icon, choose how many characters (default 20, max 200), press Export. On your create / edit pages and the Characters tab of your profile there is also a floating "Export my characters" button.

You get two downloads:

- `tipsy-characters-YYYY-MM-DD.zip` — one PNG per character, plus `manifest.json` (chats, likes, visibility, example dialogues, alternate greetings, creator's note per card) and `_summary.md`.
- `tipsy-characters-YYYY-MM-DD.md` — a ranking table and every text field per character, for reading or checking by hand.

## Card format

Each PNG is the character picture (no-watermark original when available, longest side up to 1600 px) with a `tEXt` chunk `chara` holding base64 UTF-8 JSON:

| Tipsy field | JSON key |
|---|---|
| Name | `charNickname` |
| Gender | `charGender` |
| Description | `charShortDescribe` |
| Background | `charLongDescribe` |
| Opening | `charGreeting` |
| Scenario | `charScenario` |
| Example dialogues | `charDialogStyle` (`[{role, message}]`) |
| Reply setting | `replyRequirement` |
| Creator's note | `authorNote` |
| Alternate greetings | `alternateGreetings` |
| Public / Private | `charIsPublic` |
| Tags | `tags` |
| Rank, ID, link, chats, likes, NSFW, image URLs | `tipsy{}` |

Not exported: voice, lorebooks, group-chat members, stories.

## How it reads data

The content script on tipsy.chat calls the same endpoints the site uses (`https://api.tipsy.chat/api/v1`: `user/info`, `user/created/list`, `user/created/detail`) with `credentials: "include"`, so it works only while you are logged in, never touches your password or token, and reads only characters you created. One detail request per character, 300 ms apart.

Permissions: `tipsy.chat`, `api.tipsy.chat`, `img.tipsy.chat` host access only. No tabs, cookies, downloads or storage permissions.

## Chrome Web Store listing

- Name: Tipsy Character Exporter · Category: Productivity · Language: English
- Summary: the `description` in `extension/manifest.json`
- Description: Export the characters you created on Tipsy — name, description, background, opening, scenario, example dialogues, reply setting, tags, visibility and picture — as PNG character cards in one ZIP, sorted by chats, with a Markdown summary. Only your own characters are read, only while you are logged in to tipsy.chat, and nothing leaves your browser. Open source.
- Icon: `extension/icons/icon128.png` · Screenshot: `docs/screenshot-1280x800.png`
- Single purpose: Export the user's own Tipsy characters to local files.
- Permission justification: tipsy.chat shows the export button and reads the author's own characters; api.tipsy.chat reads character data; img.tipsy.chat downloads character pictures for the cards.
- Remote code: No. Data usage: Website content (the user's own characters), processed locally only; not sold, not transferred, not used for unrelated purposes.
- Privacy policy URL: https://aster110.github.io/tipsy-character-exporter/privacy.html
- Homepage / support URL: https://github.com/Aster110/tipsy-character-exporter/issues

## Build

```sh
cd extension && zip -qrX ../dist/tipsy-character-exporter-$(node -p 'require("./manifest.json").version').zip manifest.json exporter.js content.js popup.html popup.js icons
```

## License

MIT. Not affiliated with or endorsed by Tipsy.
