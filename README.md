**Run:** [Production (master, GitHub Pages)](https://NimrodH.github.io/legoCollect) · Development: no separate deploy — run locally at http://localhost:8000/ (see [Run locally](#run-locally))

# legoCollect — collect or destroy created models

A browser experiment built with [Babylon.js](https://www.babylonjs.com/). Participants build
Lego-like models (a man and a dog) block by block, following step pictures. After each
completed stage they are offered a smaller reward and decide whether to build another stage
(YES) or stop (NO). Every action is logged to AWS DynamoDB.

## Experiment groups

| Group | Order of building | Completed models |
|-------|-------------------|------------------|
| A | whole man, then whole dog, same world | collected and kept |
| B | whole man, then whole dog, same world | destroyed block by block |
| C | switches between man and dog in chunks, two worlds | collected and kept |
| D | switches between man and dog in chunks, two worlds | destroyed block by block |

Rewards per stage are in `students.js` (`REPEATED_MODEL_REWARDS_AB`, `REPEATED_MODEL_REWARDS_CD`).

### Test user IDs

- `666` — no forced training; every model completes after 2 blocks.
- `test` / `999` — shows a preview of 10 completed copies of each model.

## Data saved in AWS

Everything goes through one API Gateway (`9ewp86ps3e`, region `us-east-1`, stage `development`)
to Lambda functions that read and write DynamoDB tables. The URLs are in `lego1.js`
(`tableURL` = `/model`, `usersURL` = `/users`). Checked against the live AWS account on 2026-12-02.

| Route | Lambda | Table | Used for |
|-------|--------|-------|----------|
| `GET /model` | `lego_api2db` | `lego_recordModel` | read the model recipes when a session starts |
| `POST /model` | `lego_recordModel` | `lego_recordModel` | write a recipe (record mode only) |
| `POST /users` | `lego_users_data` | `lego_users` and `lego_user_results` | log participant actions and the final result |

### Before the run: model recipes (`lego_recordModel`)

When the session starts, `initSession()` calls `loadModelData()`, which reads the **whole**
table (`GET /model?myStep=ALL`). Each row is one block of one model, and is the "correct answer"
that every connection the participant makes is checked against (`reportConnect()` in `students.js`).

- Key: `step` (partition, String) + `modelName` (sort, String).
- Fields (all Strings): `modelName`, `step` (block number), `type` (block type, e.g. `b5`),
  `color`, `rotation`, `srcPoint` (connection point on the new block), `destBlock`
  (block it connects to), `destPoint` (point on that block).
- Contents: 11 blocks each for `man`, `dog`, `car`, `chair`, plus 5 each for the old
  `Sman` / `Scat` models (54 rows).
- Written only by the **Save** button, which exists only when `mode == "record"`
  (`saveModel()` in `lego1.js`). Participant runs never write here.

Nothing about the participant is saved before building starts: the ID screen, the instructions
and the learning part are not logged.

### During the run: every action (`lego_users`)

Logging starts when the participant starts building the first model in groups A–D
(`allowReport = true` in `runPart()`). From then on, every click sends one row via
`saveUserAction()` in `students.js`.

- Key: `user` (partition, String) + `actionId` (sort, String).
- Fields (stored as Strings):

| Field | Meaning |
|-------|---------|
| `user` | participant ID with the part name attached, e.g. `123training` |
| `actionId` | running number of the action within the session |
| `ActionType` | `point`, `color`, `flip`, `flipModel` or `connect` |
| `ActionDetails` | `point`: `on-model` / `on-menu`; `color`: the color; `flip`: `X` / `Y` / `Z`; `flipModel`: model rotation; `connect`: `CORRECT` or `WRONG: <reasons>` (e.g. `rotation`, `color`, `Block-Point`, `block-type`, `destenation-point`, `destenation-block`, `model`) |
| `block` | name of the block acted on |
| `model` | `M1` (man) or `M2` (dog) |
| `step` | block number in the model |
| `time` | `Date.now()` in milliseconds |
| `group` | `A`, `B`, `C` or `D` |
| `part` | `training` for the current flow |

The page also sends `modelOrder` (which repeated man/dog stage, 1, 2, …), but the deployed
`lego_users_data` Lambda does not store it: no row in the table has it. The `lego_users_index.mjs`
source in this repo does store it, so it would appear after that source is deployed.

### At the end: the decision (`lego_user_results`)

One row when the participant answers **NO**, or when the last stage that has a reward is
finished (`saveNoDecision()` in `students.js`). Sent to `POST /users` with
`requestType: "userResult"`.

- Key: `user` (partition, String) + `time` (sort, Number).
- Fields: `user` (participant ID, without the part name), `group`, `completedModelCount`
  (Number of completed man/dog stages), `time` (Number, ms), `resultType` (always `NO`).

### Tables not used by this app

In the same account, `lego_couples` (routes `/couple`, `/lego_getCouple`), `modelStagesTable`
and `modelStep` are left from older versions. `cs_*` and `PendingRetries` belong to other projects.

## Run locally

No build and no installs — static files only.

```powershell
python -m http.server 8000
```

Then open http://localhost:8000/. (Opening `index.html` directly also works in most cases,
but a local server is more reliable.)

> Local runs write to the real DynamoDB tables. Use the test user IDs above.

## Files

- `index.html` — page and scene setup
- `lego1.js` — blocks, models, worlds, API endpoints
- `students.js` — session, groups, stages, rewards, logging
- `messages.js` — on-screen flow and texts (Hebrew)
- `textures/` — step pictures and skyboxes
- `lego_users_index.mjs` — source for the `lego_users_data` AWS Lambda, which writes to `lego_users` and `lego_user_results` (deployed separately in AWS; see [Data saved in AWS](#data-saved-in-aws))
- `update-model-names.sh` / `.js` — one-off DynamoDB maintenance scripts

Exported participant results go in `data/`, which is not committed.

## Publishing

`master` is served by GitHub Pages, so pushing to `master` updates the live experiment:

```powershell
git push origin master
```
