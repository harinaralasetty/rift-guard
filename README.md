# Rift Guard

Rift Guard is a 3D tower defense game that runs offline in a browser. Defend Sunfall Crossing with a team of elemental heroes. Every fifth wave brings a boss that can knock your heroes out of the fight.

![Enji and Goro defending the portal road during the first wave at Sunfall Crossing](docs/gameplay.png)

## Play

1. [Download the game](https://github.com/harinaralasetty/rift-guard/raw/refs/heads/main/index.html) and save it as `index.html`.
2. Open the downloaded file in a modern browser with WebGL 2 enabled.
3. Press **Enter** to start. To plan your defense first, choose **View map**.

The single HTML file includes the game, 3D models, sounds and fonts. It needs no server or account. The game saves your run, Forge discoveries and best completed wave in browser storage when available. Reopen the same file or URL in the same browser to resume. Effects and projectiles in flight are temporary and may disappear on reload.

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

In the armor viewer, use **Try attacks** and **1–5** to compare skills at each level. Select **Close**, **Mid**, or **Far** to replay the move at that distance. Choose **Enemies** to preview all five creeps and three bosses. Use the arrow keys to browse.

![Nyx using Sky Harpoon against three heroes](docs/nyx.png)

## Combat

Each of the 24 heroes has five named attacks. Try Enji at level 1 for a single palm jet, level 3 for twin streams, and level 5 for a phoenix diving into the pack. Goro’s hammer sends a fan of rubble at level 2 and three rolling fault lines at level 5.

![Enji casting Phoenix Storm at long range](docs/flames.png)

Heroes choose how to attack when they start winding up. Close range is below 56% of the hero’s current reach. Far range starts above 81%. Everything in between is midrange.

Kage dashes up close and throws shuriken at long range. At midrange he throws once per three attacks. At level 5, compare the three ninjas with the three spinning blades. Both moves can strike three different enemies.

![Kage throwing three shuriken with Threefold Eclipse](docs/shuriken.png)

### Hold the road

Bara and Kuro build barricades across an open stretch ahead of the first enemy they hit. Ground creeps stop to batter the wall. A regular hit costs one point of durability, an armored hit costs two and a ground boss hit costs three. Flying enemies pass overhead. Barricades endure three hits from regular creeps at level 1, four at level 2 and five at level 4. They expire after six seconds.

Place Enji or Goro near the barricade to catch the pack as it bunches up.

![An armored creep breaking through Bara’s thorn barricade](docs/briar.png)

## Fusion guide

Select a deployed hero and click **Fuse**. The battle pauses while you compare partners. Open **Stats & level powers** for the full progression. **Evolve** costs the price difference and keeps the hero's pad, level and XP. The partner is an element, so you never need to sacrifice another hero. If a partner needs its own recipe, use **Mix … Free** first.

![The Element Forge with all 16 fusion heroes discovered](docs/fusion.png)

| Elements | Result | Power |
| --- | --- | --- |
| Earth + Fire | Kazan · Magma | Erupts under enemies and burns through armor |
| Thunder + Water | Arashi · Tempest | Drenches enemies and strikes them with lightning |
| Ice + Water | Fuyu · Blizzard | Freezes groups and leaves them chilled |
| Grove + Steel | Bara · Thorns | Raises a thorn barricade and shields the crystal |
| Thunder + Shadow | Yoru · Eclipse | Executes weakened non-boss enemies |
| Fire + Water | Kiri · Steam | Drenches enemies and strips armor |
| Ice + Thunder | Hikari · Aurora | Chills enemies and amplifies thunder damage |
| Water + Steel | Gin · Quicksilver | Cuts through armor and knocks enemies back |
| Magma + Shadow | Kuro · Obsidian | Burns enemies and builds an obsidian barricade |
| Tempest + Grove | Ame · Monsoon | Binds, drenches and shocks enemies |
| Grove + Fire | Akane · Wildfire | Spreads fire to neighboring enemies |
| Aurora + Steel | Rei · Prism | Freezes, shocks and shields the crystal |
| Earth + Steel | Rook · Legion | Splits into sword and shield warriors who intercept creeps |
| Ice + Shadow | Yuna · Black Ice | Crossed blades chill groups and bypass armor |
| Fire + Thunder | Ren · Plasma | Fires a piercing beam that burns enemies in its path |
| Aurora + Monsoon | Sol · Equinox | Twin stars slow and push back enemies with electric arcs |

### Rook’s shield legion

Press **F** and mix **Earth + Steel**. Recruit Rook near a bend so the warriors can reach both sides of the turn. Three warriors charge out, seek separate enemies and trade blows before regrouping. A fourth joins at level 3 and a fifth at level 5. From level 4, their strikes also expose armor.

![Rook splitting into five warriors in the level 5 attack preview](docs/legion.png)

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
