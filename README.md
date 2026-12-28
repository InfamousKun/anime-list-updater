<p align="center"><img src="extension/icon.png" alt="" width="96"></p>
<h1 align="center">Anime List Updater</h1>
<p align="center">Chrome extension that adds the episodes you watch to your MyAnimeList profile, automatically.</p>
<p align="center"><img src="docs/popup.png" alt="The Anime List Updater popup: first-time setup, an episode saved to MyAnimeList, and choosing the right show" width="900"></p>

## What it does

- **Updates as you watch.** Once you reach 80% of an episode on anisuge.tv, your MyAnimeList count goes up. The last episode marks the show completed.
- **Works logged out or offline.** Episodes are kept on your computer and sent later.
- **Never lowers your count.** Shows you have completed or are rewatching are left alone.
- **Asks when it isn't sure.** If a title could be more than one show, you pick the right one once and it remembers.

## Install

You need Google Chrome and a [MyAnimeList](https://myanimelist.net) account.

1. **[Download Anime List Updater](https://github.com/InfamousKun/My-Anime-List-Live-Updater/archive/refs/heads/main.zip)**, right-click the zip and choose **Extract All**. Put the folder somewhere it can stay.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the **`extension`** folder.
4. Click the Anime List Updater icon in the toolbar (it may be under the puzzle piece) and log in, as described below.
5. Refresh any anisuge.tv tabs that were already open.

### Log in to MyAnimeList

MyAnimeList asks each person to create their own free Client ID. You only do this once.

1. In the popup, click **Copy** next to the App Redirect URL.
2. Open the [MyAnimeList API settings](https://myanimelist.net/apiconfig) and create an ID. Choose **other** as the App Type and paste the App Redirect URL.
3. Copy the **Client ID** into the popup and click **Log in to MyAnimeList**.

## Privacy

- You type your password only on MyAnimeList's own page. The extension never sees it.
- Your login token and unsent episodes are stored in Chrome on your computer.
- The extension talks only to MyAnimeList. It has no server and collects nothing.

## Something not working?

| Problem | Try this |
|---|---|
| "MyAnimeList does not recognise this Client ID" | Copy the Client ID again. Don't use the Client Secret. |
| "MyAnimeList refused the login" | Check that the App Redirect URL on MyAnimeList is exactly the one in the popup, including the final `/`. It changes if you move the folder. |
| An episode isn't picked up | Refresh the tab and try another video server. If that doesn't help, [open an issue](https://github.com/InfamousKun/My-Anime-List-Live-Updater/issues) with the episode link and server name. |
| "Already up to date" | Your list already has that episode, or the show is marked completed or rewatching. |
| You were logged out | Log in again. MyAnimeList ends a login that hasn't been used for about a month. |

## Update or uninstall

**Update:** download the new version, replace the folder's contents, and click the reload arrow on the extension's card in `chrome://extensions`.

**Uninstall:** remove it in `chrome://extensions`, then delete the folder. You can also delete your Client ID in the MyAnimeList API settings.

## How it works

- **`page.js`** reads the show and episode from the anisuge.tv page.
- **`player.js`** runs in the video player and reports when you pass 80%.
- **`background.js`** saves the episode, finds the show and updates your list through the [MyAnimeList API](https://myanimelist.net/apiconfig/references/api/v2).

There are no dependencies to install. To run the tests with [Node.js](https://nodejs.org):

```bash
node --test
```

## Support

[Support me on Ko-fi](https://ko-fi.com/infamouskun)

## License

The code is [MIT](LICENSE) licensed. The artwork (`extension/art.jpg`, `extension/icon.png` and its appearance in `docs/popup.png`) belongs to its artist, rednote ID 7427430762, is used with permission, and is not covered by the MIT license.

Anime List Updater is not affiliated with MyAnimeList or anisuge.tv.
