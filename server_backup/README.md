# Server backup

A copy of the AWS server code this program uses (region `us-east-1`), taken from AWS on 2026-12-24. **Changing these files does not change the live server.** After a change in AWS, copy the new code here.

The other LEGO programs also use some of these functions and tables, so check them before changing anything in AWS.

| File | Lambda | File name in AWS | Runtime | Environment variables | Used by |
|---|---|---|---|---|---|
| `lambdas/lego_api2db.js` | `lego_api2db` | `index.js` | nodejs14.x | - | `GET /model` of the REST API: reads the recorded models |
| `lambdas/lego_users_data.js` | `lego_users_data` | `index.js` | nodejs14.x | - | `POST /users` of the REST API: saves the actions |
| `lambdas/lego_recordModel.js` | `lego_recordModel` | `index.js` | nodejs14.x | - | `POST /model` of the REST API: saves a recorded model (record mode) |

- `tables.json`: the structure of the DynamoDB tables: `lego_recordModel` (recorded models), `lego_users` (action log), `lego_user_results` (final decision (NO)). The data itself is not backed up here.
- `rest_api_templates.json`: how the REST API passes the query parameters to the Lambdas. A new field must be added there too.

## Protection (set in AWS on 2026-12-25)

These settings are shared by all the LEGO programs that use the same API and tables.

- **`POST /model` is blocked**, so nobody can overwrite the reference models. The Save button of `record` mode fails in all the LEGO programs, without a message in the app. Two settings block it:
  1. Lambda `lego_recordModel`: reserved concurrency 0. This is the real block.
  2. API Gateway `logorest`, stage `development`, method `POST /model`: rate 0, burst 0. Alone it is not reliable: a few requests still pass.
- **To record a model**, remove both settings (they take up to a minute to work), save, and then set both again.
- **Request limits:** 50 per second, burst 100, on `logorest` (stage `development`), for all the programs together. Before that it had 10000 and 5000. Refused requests are not sent again, so raise the limits before running a very large group.
- **Point-in-time recovery** is on for `lego_recordModel`, `lego_users` and `lego_user_results`: any moment in the last 35 days, not before 2026-12-25 06:48 UTC (07:06 UTC for `lego_user_results`). A restore creates a new table, and the data must then be copied back.

## Restoring a function

To restore a function, paste its file into the function under its file name in AWS. AWS no longer allows creating new functions with the old Node.js runtimes. In a newer runtime, the code must first be moved to AWS SDK v3.
