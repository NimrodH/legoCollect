**Run:** [Production (master, GitHub Pages)](https://NimrodH.github.io/legoCollect) · Development: no separate deploy — run locally at http://localhost:8000/ (see [Run locally](#run-locally))

# legoCollect — collect or destroy created models

A browser experiment built with [Babylon.js](https://www.babylonjs.com/). Participants build
Lego-like models (a man and a dog) block by block, following step pictures. After each
completed stage they are offered a smaller reward and decide whether to build another stage
(YES) or stop (NO). Every action is logged to AWS DynamoDB.

## See the results

- **Results app:** https://legoviewer.netlify.app/ (the password is in 1Password)
- **Tables to look for:** `lego_user_results` (the final decision of each participant) and `lego_users` (every action during the run)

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
| `POST /model` | `lego_recordModel` | `lego_recordModel` | write a recipe (record mode only). **Blocked in AWS**: see [Protection](server_backup/README.md#protection-set-in-aws-on-2026-12-25) |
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
`lego_users_data` Lambda does not store it: no row in the table has it. The unused
`lego_users` Lambda in AWS does store it, so it would appear if the route called that one.

### At the end: the decision (`lego_user_results`)

One row when the participant answers **NO**, or when the last stage that has a reward is
finished (`saveNoDecision()` in `students.js`). Sent to `POST /users` with
`requestType: "userResult"`.

- Key: `user` (partition, String) + `time` (sort, Number).
- Fields: `user` (participant ID, without the part name), `group`, `completedModelCount`
  (Number of completed man/dog stages), `time` (Number, ms), `resultType` (always `NO`).

### Reconnecting Claude to AWS (`claude-agent` user)

Claude reads these tables through the AWS MCP connector, signed in as the IAM user
`claude-agent`. When Claude reports that the connection "was invalidated", sign it in again:

1. **Tab 1, AWS console:** in the same browser, open https://console.aws.amazon.com/ and sign
   in as `claude-agent` (account ID, IAM user name `claude-agent`, its password).
   - If you are signed in as another user (e.g. the administrator), either use
     **Add session** in the account menu (top right) or **Sign out** first.
2. **Claude:** open the connector's sign-in: type `/mcp` in the Claude Code session, or use
   the composer's **+** menu, then **Connectors**, then **AWS MCP**, and choose to reconnect.
   An AWS page "Authorize using an active session" opens in a second tab.
3. **Tab 2, authorization page:** click **Refresh** so it picks up the `claude-agent` session.
   If several sessions are open, click **Back to active sessions** and choose `claude-agent`.
4. Click **Continue to sign in** and finish the steps shown.
5. Back in Claude, say that you reconnected, and Claude checks that the connector works.

Forgot the password? Sign in as the administrator, open **IAM**, then **Users**, then
**claude-agent**, then **Security credentials**, then **Manage console access**, and set a new
password. AWS never shows an existing password. `claude-agent` needs at least read access to
DynamoDB and API Gateway.

### Tables not used by this app

In the same account, `lego_couples` (routes `/couple`, `/lego_getCouple`), `modelStagesTable`
and `modelStep` are left from older versions. `cs_*` and `PendingRetries` belong to other projects.

## Recording a model

The steps for recording or changing a model (for researchers) are in [record_model.MD](https://github.com/NimrodH/legoBuyCellCollor/blob/master/record_model.MD), in the `legoBuyCellCollor` project. All the LEGO programs share the recorded models.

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
- `server_backup/` — copies of the AWS Lambdas this app uses, the table structures and the API mapping templates (editing them does not change AWS; see [Data saved in AWS](#data-saved-in-aws))
- `update-model-names.sh` / `.js` — one-off DynamoDB maintenance scripts

Exported participant results go in `data/`, which is not committed.

## Publishing

`master` is served by GitHub Pages, so pushing to `master` updates the live experiment:

```powershell
git push origin master
```
