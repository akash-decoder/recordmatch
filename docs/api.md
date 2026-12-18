# Local HTTP interface

All routes below use the /api prefix. Load the app first to receive a browser session cookie. Send the X-RecordMatch header with value 1 and retain the cookie. Requests with other origins are rejected. No public API is deployed.

| Method | Path | Behavior |
| --- | --- | --- |
| POST | /imports | Send raw CSV bytes, a unique Idempotency-Key, optional URL-encoded X-Filename and X-Columns as six zero-based column indices in JSON. Validates and queues a run. |
| GET | /runs | Lists jobs for this session. |
| GET | /runs/{id} | Returns queued, running, failed or complete. Completed responses include rows, pairs, model version, revision and history. The UI pages through pairs locally. |
| POST | /runs/{id}/decisions | Accepts JSON with action, request_id and the expected revision. Repeating an identical request ID safely returns the current revision. |
| POST | /runs/{id}/exports?revision=0 | Use the latest revision to receive a ZIP snapshot. |
| DELETE | /imports/{id} | Remove the job and decisions for this session. Repeatable. |

For a new household run, mark the distinct people first. Each event needs a new request ID. Pair IDs refer to original rows. Field choices refer to current surviving rows and follow the original CSV header order.

```json
{"action":"separate","a":1,"b":3,"request_id":"first","revision":0}
```

```json
{"action":"merge","a":1,"b":2,"keep":1,"choices":[1,1,1,1,1,1],"confirm":[1,2],"request_id":"second","revision":1}
```

Use defer with a and b to postpone or undo without row IDs to reverse the last action. Reload the run after a 409 stale revision. The API returns 404 for unknown, expired or inaccessible jobs, 413 for oversized requests and 422 for malformed data. Worker failures appear in the job status.
