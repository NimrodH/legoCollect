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

To restore a function, paste its file into the function under its file name in AWS. AWS no longer allows creating new functions with the old Node.js runtimes. In a newer runtime, the code must first be moved to AWS SDK v3.
