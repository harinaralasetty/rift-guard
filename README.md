# Rift Guard

Rift Guard is a 3D tower defense game that runs offline in a browser. Defend Sunfall Crossing with a team of elemental heroes. Every fifth wave brings a boss that can knock your heroes out of the fight.

![Enji and Goro defending the portal road during the first wave at Sunfall Crossing](docs/gameplay.png)

## Play

1. [Download the game](https://github.com/harinaralasetty/rift-guard/raw/refs/heads/main/index.html) and save it as `index.html`.
2. Open the downloaded file in a modern browser with WebGL 2 enabled.
3. Press **Enter** to start. To plan your defense first, choose **View map**.

The single HTML file includes the game, 3D models, sounds and fonts. It needs no server or account. Forge discoveries and your best completed wave are saved in browser storage when available.

## Your first run

Pick a hero, then click a **+** pad. Heroes earn experience as you clear waves. Select a deployed hero to train, inspect skills, sell or fuse. In the Forge, try Earth + Fire. You can use the result as an ingredient in another recipe.

A red marker under a hero means a boss is winding up an attack. Aim Meteor at the boss to interrupt it. A broken suit reboots in four seconds. Shield heroes protect nearby teammates, and the Supplies menu lets you spend spare gold on repairs or team damage.

![A boss wave at Sunfall Crossing](docs/battle.png)

| Control | Action |
| --- | --- |
| Enter | Start or advance to the next wave during a break |
| 1–8 | Choose a starting hero |
| F | Open the Element Forge |
| M | Aim Meteor, then click to strike |
| Space / Esc | Pause or resume / cancel selection |
| Drag / scroll / Q and E | Pan / zoom / rotate the battlefield |

In the armor viewer, use **Try attacks** and **1–5** to compare skills at each level. Choose **Enemies** to preview all five creeps and three bosses. Use the arrow keys to browse.

![Nyx using Sky Harpoon against three heroes](docs/nyx.png)

## Build from source

Use Node.js 20 or newer and npm.

```sh
git clone https://github.com/harinaralasetty/rift-guard.git
cd rift-guard
npm ci
npm run build
```

Open the generated `index.html` locally. The build bundles the Three.js scene and gameplay from `world.js`, the interface from `template.html`, and the styles from `studio.css` and `forge.css`. Edit those sources and rebuild before committing changes. The generated page is checked in so players can download it directly.

## License

The original game code and artwork are available under the [MIT License](LICENSE).
[Three.js](https://github.com/mrdoob/three.js) uses the MIT License. Inter and Barlow Condensed are distributed via [Fontsource](https://fontsource.org/) under the SIL Open Font License 1.1. The build includes their license texts in the standalone page.
