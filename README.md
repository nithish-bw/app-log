# bw-log-server

Vercel function that stores the app's debug log in MongoDB (`bw_debug.app_logs`).

## Vercel environment variables
- `MONGODB_URI` - database connection string
- `LOG_WRITE_KEY` - must match the key in the app
- `LOG_READ_KEY` - needed to read logs

The two keys are in `keys.local.txt`, which is not committed.

## Endpoints (`/api/log`, key in the `x-log-key` header)
- `POST ?session=<name>` - save lines (write key)
- `GET` - newest session; `GET ?list` - recent sessions; `GET ?session=<name>` (read key)
