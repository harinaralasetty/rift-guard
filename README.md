# Rift Guard

**[Play Rift Guard in your browser](https://harinaralasetty.github.io/rift-guard/)** · Press **Enter** to start or resume. No account required.

Rift Guard is a 3D tower defense game that runs offline in a browser. Defend Sunfall Crossing with a team of elemental heroes. Every fifth wave brings a boss that can knock your heroes out of the fight.

![Enji and Goro defending the portal road during the first wave at Sunfall Crossing](docs/gameplay.png)

## Saving your progress

The game automatically saves your active defense every three seconds of game time and when you leave the page. Return to [the game](https://harinaralasetty.github.io/rift-guard/) in the same browser profile on the same device to resume. Forge discoveries and your best completed wave carry over after defeat. Effects and projectiles in flight may disappear on reload.

Saves stay in your browser. Clearing site data removes them, and private browsing may discard them when you close the window. The downloaded game and the online game have separate saves.

### Main menu and resets

Choose **Main menu** on the battlefield or pause screen to save and leave the action. **Resume wave** continues the same defense.

- **Restart run** returns you to the starting lineup and gold while keeping your best wave and Forge discoveries.
- **Reset all progress** also clears your best wave and discoveries for this game in the current browser.

Both options ask for confirmation. Choose **Cancel** or press **Esc** to keep your progress.

## Play offline

1. [Download the game](https://github.com/harinaralasetty/rift-guard/raw/refs/heads/main/index.html) and save it as `index.html`.
2. Open the downloaded file in a modern browser with WebGL 2 enabled.
3. Press **Enter** to start. To plan your defense first, choose **View map**.

The single HTML file includes the game, 3D models, sounds and fonts. Reopen the same file in the same browser to resume when local storage is available.

## Difficulty and speed

Click **Difficulty** on the opening screen to cycle through the three modes. You can also click the mode in the top bar. A change during combat takes effect on the next wave. Click the speed button to switch between **1×**, **2×** and **4×**. The game saves both preferences with the run.

| Mode | Enemy health | Movement speed | Incoming damage | Attack cooldown |
| --- | --- | --- | --- | --- |
| Normal | 100% | 100% | 100% | 100% |
| Hard | 131% | 109% | 124% | 88% |
| Nightmare | 168% | 118% | 154% | 73% |

## Your first run

Pick a hero, then click a **+** pad, or select the pad first. A yellow ring marks your selection. A thin white outline follows your pointer. Select a deployed hero to upgrade, inspect skills, sell or fuse. In the Forge, try Earth + Fire. You can use the result as an ingredient in another recipe.

Clear waves **2, 4, 7 and 10** to unlock hero levels **2, 3, 4 and 5** for this run. An ↑ on a hero means you can afford the next level. Select that hero and click **Upgrade** to spend gold. Each wave a hero completes earns 1 XP toward a 15% discount, up to 30%. Buying a level resets that hero’s XP. Heroes stay at their current level until you upgrade them.

A red marker under a hero means a boss is winding up an attack. Aim Meteor at the boss to interrupt it. A broken suit reboots in four seconds. Shield heroes protect nearby teammates, and the Supplies menu lets you spend spare gold on repairs or team damage.

**Reinforcements** hold a stretch of road for up to 11 seconds. Choose **Reinforce** or press **R**, then click the road. Five soldiers each engage one ground enemy. Other enemies can slip through while all five are busy. Armored enemies and bosses break through faster. The squad recharges in 26 seconds, independently of Meteor.

**Starfall** can shorten Meteor's cooldown three times, from 22 to 19, 16 and finally 13 seconds. After that, the shrine offers gold in its place.

A cyan wing beside a health bar marks a flying enemy. Watch for Kage’s shuriken, Kazan’s spinning hammer and Tetsu’s shield throws, even at close range.

![A boss wave at Sunfall Crossing](docs/battle.png)

| Control | Action |
| --- | --- |
| Enter | Start or advance to the next wave during a break |
| 1–8 | Choose a starting hero |
| F | Open the Element Forge |
| M | Aim Meteor, then click to strike |
| R | Deploy five reinforcements on the road during a wave |
| Space / Esc | Pause or resume / cancel selection |
| Drag / scroll / Q and E | Pan / zoom / rotate the battlefield |

In the armor viewer, use **Try attacks** and **1–5** to compare skills at each level. Select **Close**, **Mid**, or **Far** to replay the move at that distance. Choose **Enemies** to preview all five creeps and three bosses. Use the arrow keys to browse.

Press **Space** to pause a skill, then use **Step** to advance one frame at a time. Use **Slow** to watch the windup and press **R** to replay the attack. Drag to rotate the camera or scroll to zoom. **Hide hits** clears the damage and status labels so you can see the movement underneath.

### Enemy evolution

Creeps reach levels 2 through 5 on waves **4, 8, 12 and 16**. Bosses arrive at level 1 on wave 5 and gain a level every five waves, reaching level 5 on wave 25. Higher levels add abilities to the earlier attacks. The wave display shows the creep level, and each boss has its own level and attack countdown.

Enemy attacks depend on the distance to their primary target when they start winding up. For example, Krag uses Crushing Fists up close, Fault Breaker at midrange and Boulder Siege at a distance. In **Enemies**, select a level and distance to see how each attack changes.

![Level 5 Nyx attacking three heroes with Storm Lance](docs/nyx.png)

## Combat

The **PTS** counter tracks enemy health removed, including damage over time. Hits earn no points for excess damage or practice targets. Base attack power rises through 100%, 129%, 166%, 207% and 310% before armor and special effects.

Kazan combines a hammer strike with fire. Watch the horizontal cinder swing at level 2, the rising strike at level 3, the split ground at level 4 and the volcanic eruption at level 5.

![Kazan erupting a volcano in the Skills preview](docs/volcano.png)

Kage's fusions carry his shadow copies into new attacks. Yoru sends them along lightning arcs, Kuro vaults them over a molten fault, and Yuna summons up to five fighters from ice mirrors.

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
