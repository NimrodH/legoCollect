# To be fixed — legoCollect

Code review of 2026-12-02: app code (`index.html`, `lego1.js`, `students.js`, `messages.js`)
and the deployed AWS side (Lambda code downloaded from AWS, API Gateway `9ewp86ps3e` settings).
Nothing has been changed yet. Line numbers refer to commit `2953fbc`.

Suggested order: **A1 + A2** (they affect the data being collected now) → **B3** → **B4, B5** →
the rest → cleanup (section D) and the doc fixes (section C).

## A. AWS: how it is really wired

- **A1. `modelOrder` is never saved — two causes.**
  - API Gateway `POST /users` (non-proxy integration) builds the Lambda event from a mapping
    template using `$input.params(...)` (the URL query string). The template lists only:
    `requestType, ActionDetails, actionId, ActionType, block, group, model, part, step, time,
    user, completedModelCount`. **`modelOrder` is missing**, and every value is put in quotes,
    so everything arrives as a String.
  - The route calls the Lambda **`lego_users_data`** (Node 14), whose deployed code does not write
    `modelOrder`.
  - The Lambda **`lego_users`** (Node 18) runs exactly the code of `lego_users_index.mjs`
    (writes `modelOrder`), already has API Gateway permission for `POST /users`, but **no route
    calls it**.
  - Fix: add `"modelOrder": "$input.params('modelOrder')"` to the template, and either point
    `POST /users` to `lego_users` or add `modelOrder` to `lego_users_data`. Redeploy the
    `development` stage. Test with user `666` first.
- **A2. Repeated participant ID overwrites data.** `lego_users` key is `user` + `actionId`, and
  `actionId` restarts at 0 every session (`students.js:118`). Same ID twice (reload, crash,
  test `666`) → old rows silently replaced. Fix idea: add a session start time to `actionId`
  or to `user` (keep field names unchanged), or use a condition expression to refuse overwrite.
- **A3. Public API without auth** — anyone with the URL can write or overwrite rows. At least be
  aware; consider an API key or throttling.
- **A4. `lego_api2db` hides errors:** on failure it returns success with the text `"my error1"`;
  the page then gets `Items` = undefined and the session crashes (see B7). Its `else` branch
  (`get` by `step` only) never runs and would fail (table key is `step` + `modelName`).
- **A5. Old runtimes:** `lego_users_data`, `lego_api2db`, `lego_recordModel` on Node 14 (use the
  `aws-sdk` v2 that newer runtimes do not include); `lego_users` on Node 18. Both are out of AWS
  support; updates may be blocked later. Move to Node 20/22 with SDK v3.
- **A6. Repo copy of the Lambda is stale:** `lego_users_data.mjs` in the repo is older than the
  deployed `lego_users_data`. Save the real deployed code in the repo (one file per Lambda,
  named after the Lambda).

## B. Bugs in the app

- **B1. (see A2)** ID reuse overwrites rows.
- **B2. Failed saves are lost silently.** `saveUserAction` (`students.js:91`) has no catch/retry;
  a network drop loses the row with only a console error. Add retry (and maybe a local queue).
- **B3. Babylon loaded from `preview.babylonjs.com`** (`index.html:12-23`) = daily preview build.
  A change there can break the live experiment overnight. Pin a fixed version
  (e.g. `https://cdn.babylonjs.com/v<version>/...`).
  - **Fixed (2026-12-02):** commit `5b9d838` pins all Babylon scripts to
    `https://cdn.babylonjs.com/v9.38.1/...`.
- **B4. Groups A/B can build on the wrong model.** Both bases are visible and clickable; clicking
  the other model's dot switches `currentModel` (`lego1.js:1264`) and a correct block there still
  counts as a step. The step order then gets out of sync and a model can be "completed" with a
  block missing. Fix: in `doClickConnection`, refuse dots of a model that is not the expected one
  (`modelInConnectedStage[connectedStage]`), with a message.
  - **Fixed (2026-12-02):** `Session.expectedBuildModel()` (`students.js`) + a check in
    `doClickConnection` (`lego1.js`) — a dot on the other model shows a message with the
    expected model and step picture, and does not change `currentModel`.
- **B5. Message after deleting a wrong block can point to an old model.** `reportDelete` uses
  `getModel(label)` (`students.js:802`), which returns the first M1/M2 ever created — in A/C an old
  completed one → wrong step number and a missing picture (e.g. `man12.JPG`). Use
  `this.activeRepeatedModels[label]` for groups A–D.
  - **Fixed (2026-12-02):** `reportDelete` uses `activeRepeatedModels` when `usesModelPair()`.
- **B6. ID / group input not checked.**
  - Continue is enabled on any text change, even after erasing (`messages.js:190`, `:317`).
  - Empty or unknown group → no models and `runPart()` never runs (`students.js:313`): stuck.
    Accept only A–D (one letter).
  - The ID keypad has digits only, so test ID `test` cannot be typed in VR (`999` works).
  - **Fixed (2026-12-02):** Continue is enabled only for a non-blank ID and for one group letter
    A–D (lower case accepted); both values are trimmed, the group upper-cased. The keypad was
    left digits-only — use `999` for the preview in VR.
- **B7. Model data load failure blocks the session.** If `/model` fails, `loadModelData()`
  returns undefined and `initSession` crashes with no message. Check and show a message / retry.
- **B8. Data format for analysis.** In `lego_users` all values are Strings (`actionId` sorts
  `1, 10, 100, 2…`; `time`, `step` are text). `user` is `ID + part` (e.g. `123training`) in
  `lego_users` but the bare ID in `lego_user_results`. Fix in the template/Lambda (numbers as
  Numbers) or document for the analysis.
- **B9. Small bugs.**
  - Take-pictures mode broken: calls `rebuild4pics()` (`messages.js:295`) but the function is
    `reBuild4pics`, which also uses an undefined `index` (`lego1.js:921`).
  - Record mode: clicking during a block animation calls `currentSession.doFbMessage` while
    `currentSession` is null (`lego1.js:1194`).
  - `toggleNearButtons` uses an undefined `hideButton` (`lego1.js:641`).
  - `fullURL` in `getData` is not declared (`index.html:63`).
  - Mapping templates build JSON by text: a value containing `"` or `\` would break the request.
  - `postData` sends the data twice (query string + body); only the query string is used.

## C. Documentation fixes

- README and CLAUDE.md say `lego_users_index.mjs` is the source of `lego_users_data`. Wrong: it is
  the code of the **unused** Lambda `lego_users`. The route `/users` calls `lego_users_data`.
  Also explain the mapping template (A1) in the README "Data saved in AWS" section.

## D. Unused code (cleanup candidates)

- `index.html`:
  - Scripts not needed: dat.gui, Assets.js, ammo.js, Oimo.js, earcut, materials,
    proceduralTextures, postProcess, loaders, serializers, inspector (check before removing).
  - Physics: cannon plugin + `enablePhysics`, ground `physicsImpostor`, `checkCollisions`.
  - XR button loop (`index.html:238`): looks for `inputs.attached.webVR/webXR`, which a
    FreeCamera does not have → never runs.
  - Page title "Babylon.js sample code".
- `lego1.js`: `reBuild4pics`, `flipModel` (no button), commented `arrange4Connect` /
  `moveConnect`, empty `if` in `removeLastBlock`, `toggleNearButtons`, `rotationO` case "O"
  never reached.
- `students.js`: groups E and H, long M1–M4 sequence, `initExamA` / `initExamB` / `nextStage`
  and the `Timer` (not reached by A–D), `reportForbiddenMove` (log only), commented `reportClick`.
- `messages.js`: `showPic`, exam screens (`showExamA/B`, `showLastScreen`), `currentFbMessage`,
  take-pictures mode, group E/H texts.
- Repo files: `lego_‏‏index.html`, `‏‏red.JPG` / `‏‏red.png`, `textures/man6-11  old/`,
  stale `lego_users_data.mjs`, one-off `update-model-names.sh` / `.js`.
- AWS (not used by this app — check before deleting):
  - Lambda `lego_users` (unless used for fix A1).
  - `table` parameter sent to `POST /model`.
  - Tables `lego_couples`, `modelStagesTable`, `modelStep`; routes `/couple`, `/lego_getCouple`.
  - Other `lego_*` Lambdas: `lego_getCouple`, `lego_ping`, `lego_update_time`, `lego_disconnect`,
    `lego_reConnect`, `lego_send_message`, `logo_connect`.
  - Old rows `Sman` / `Scat` in `lego_recordModel`.
