# MedBook

A hospital appointment app for patients, doctors and clinic administrators. React and Express share one origin in production. The API uses MongoDB, and Socket.IO tells open booking screens when a schedule changes.

## Local preview with sample accounts

Use Node.js 24 and npm. Run these commands in the repository root.

```sh
npm run setup
npm run build --prefix client
npm run demo
```

Open http://127.0.0.1:5000. The demo prints the sign-in addresses and a new temporary password to your terminal. It binds to loopback, disables online payments and creates its own temporary MongoDB replica set. The first run downloads a MongoDB binary. The demo data disappears when the process exits.

## Features

- Patients can register, search for a doctor by name or specialty, see fees, jump to the next available date and hold a time for two minutes. The dashboard supports rescheduling, cancellation, calendar downloads, history and printable paid invoices.
- Doctors can publish working hours with a break, filter visits, record clinic payments, mark visits completed or missed and review revenue.
- Administrators can register doctors, create schedules and review appointments, payment status, revenue, popular doctors and patient growth.
- The key icon in the header lets a signed-in user change their password and sign out all current sessions.
- Light and dark themes follow the device setting until the visitor chooses a preference. All appointments use Indian Standard Time and 15-minute intervals.

## Persistent installation

Copy [server/.env.example](server/.env.example) to `server/.env` for local use. Configure production values through your hosting provider's secret settings.

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas or another replica set with transaction support |
| `JWT_SECRET` | A long, random signing secret unique to this installation |
| `PORT` | HTTP port, defaults to 5000 |
| `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` | Configure both for online checkout. Leave both unset for payment at the clinic. |

```sh
npm run build
npm start
```

The production build installs server and client dependencies from the lock files, then compiles the React app into `client/build`. Express serves the app and its routes. Check `GET /api/health` for database readiness.

For development run `npm run setup`, then start `npm run watch --prefix server` and `npm start --prefix client` in separate terminals. The Vite server at http://localhost:3000 proxies HTTP and Socket.IO to port 5000.

New registrations always create patients. On a new private installation, create the first account yourself and assign it the admin role through your authorized database console after verifying the account ID. Admins can then register doctors. Existing accounts retain their roles.

## Render

For a new Node web service use the repository root, `npm run build` and `npm start`. Set the health check path to `/api/health`. Supply the environment values above and allow the service to reach your database.

The existing Render service runs `npm install` from `server`. Its Render-only postinstall script builds the adjacent client. Both `npm run dev` and `npm start` in that folder start Node without a file watcher. Use a single instance for Socket.IO notifications. Slot ownership and booking transactions are stored in MongoDB.

## Payments and operations

- Configure capture in Razorpay and verify the flow with test keys before collecting money. The API calculates the order amount from the appointment, checks the signature and verifies capture, amount, currency and order against Razorpay.
- If confirmation is interrupted, use **Check payment** on the upcoming visit. If the result is uncertain, check the order with reception before attempting another payment. Closing an unpaid checkout normally releases its reservation. Abandoned pending reservations may require manual review.
- Cancellation releases the time. Refunds require separate processing through the provider. Revenue reports show gross payments by booking month.
- Use synthetic data while evaluating this project. Before handling patient data, rotate any credentials ever committed to source control and review access controls, privacy, backups and operational requirements.

## Tests

Run `npm run setup` then `npm test`. Integration tests start an isolated MongoDB replica set, use ephemeral accounts, and mock Razorpay. They cover role enforcement, schedule validation, concurrent slot claims, real-time updates, rescheduling, cancellation, order pricing, signature checks, capture and invoices.

## Author

Aditya Singh Rathaur
