# Expo Push Notifications

This app uses Expo push tokens from `expo-notifications`. The mobile app registers tokens with the authenticated LinkApp API, and the LinkApp API sends notifications through the Expo Push API.

## Security requirement: exposed Firebase service-account key

The Firebase service-account key that was previously present at `LinkApp/googleServiceAccountKey.json` and pasted into chat must be considered compromised.

A Google Cloud/Firebase project owner must complete these steps outside this repository:

1. Open Google Cloud Console for project `linkapp-7286c`.
2. Delete/revoke the exposed service-account key with id `37eec398aa1d01a5429d706b9f501327cf21dade`.
3. Review IAM audit logs for unexpected use of the service account.
4. Search Git history and repository forks for the deleted credential. If it was committed, remove it from history with the team's approved history-rewrite process and rotate every related credential.
5. Create a replacement credential only if the selected Expo/EAS configuration requires it.
6. Store the replacement through EAS credentials or a server secret manager. Never commit it, put it in `app.config.json`, expose it through `extra` or `EXPO_PUBLIC_*`, store it in AsyncStorage, or bundle it in the mobile app.
7. Restrict the Android Firebase API key to the registered Android package and required APIs.

The public Android client configuration at `google-services.json` is intentionally separate from the service-account private key and remains required for native Android builds.

## EAS and Android setup

The active app configuration uses:

- Android package: `com.anonymous.LinkApp`
- Firebase project: `linkapp-7286c`
- Expo project id: `2d2bbb6f-3d43-41fd-9ef8-381bd17394cf`
- Android Firebase config: `./google-services.json`

After key rotation, configure the replacement FCM credential in EAS for the active Expo project. Use the repository's supported EAS CLI form:

```text
npx eas-cli@latest credentials
```

Select Android, then configure the FCM v1 service-account credential. Verify the credential belongs to `linkapp-7286c` and matches the active Android package. Do not copy the JSON into this project.

Push tokens must be tested in an EAS development, preview, or production build. Android Expo Go is not a valid push-token target for the current SDK setup.

## Backend contract

The mobile client sends the current Expo token only after it has a bearer token:

```http
POST /save-token
Authorization: Bearer <user-token>
Content-Type: application/json

{
  "expoPushToken": "ExponentPushToken[...]"
}
```

The backend must:

- Derive the account from the bearer token; never trust a client-provided phone number or user id.
- Validate that the token is an Expo token before storing it.
- Associate one token with one account and replace stale tokens on rotation.
- Expose an idempotent removal endpoint used during logout:

```http
POST /remove-token
Authorization: Bearer <user-token>
Content-Type: application/json

{
  "expoPushToken": "ExponentPushToken[...]"
}
```

- Return a successful 2xx response with `{ "success": true }` for both registration and removal.
- Rate-limit writes and never allow a client to select an arbitrary notification recipient.

## Sending through Expo Push API

The backend should send a payload like this to Expo's push endpoint or use `expo-server-sdk`:

```json
{
  "to": "ExponentPushToken[...]",
  "title": "New message",
  "body": "You received a new message",
  "channelId": "default",
  "data": {
    "senderId": "user-id"
  }
}
```

For a video notification:

```json
{
  "to": "ExponentPushToken[...]",
  "title": "New video",
  "body": "A new video is available",
  "channelId": "default",
  "data": {
    "type": "video",
    "videoId": "video-id"
  }
}
```

The backend must process Expo tickets and receipts. Remove tokens that return `DeviceNotRegistered` and retry transient failures with bounded backoff. Keep notification data flat and string-valued so the client can route consistently.

## Client lifecycle

- On login, the app stores the bearer token and registers the current device token.
- On app activation and native token rotation, registration is retried.
- If the user is logged out or authentication expires, the app best-effort calls `/remove-token` before clearing local auth state.
- A failed removal must not prevent local logout.
- The Android notification channel is `default`; backend payloads must use the same `channelId`.

## Verification checklist

- [ ] Exposed key revoked and replacement configured outside source control.
- [ ] `LinkApp/googleServiceAccountKey.json` is absent from the working tree and Git history is reviewed.
- [ ] `POST /save-token` binds tokens to the bearer-token user.
- [ ] `POST /remove-token` is deployed and idempotent.
- [ ] Backend sends through Expo Push API and handles receipts.
- [ ] EAS development/preview build receives a chat notification and routes to chat.
- [ ] EAS development/preview build receives a video notification and routes to the video screen.
- [ ] Logout stops notifications for the previous account on the same device.
