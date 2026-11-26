# ADR 0002 · Sessions and synchronization foundations

Status: Accepted

Use signed short-lived access tokens and transactional rotation of opaque refresh credentials. Keep the web refresh credential in a cookie and the mobile refresh credential in SecureStore. Link access tokens to an active session for immediate revocation. Use app-generated GUID identities, explicit UTC audit data and optimistic versions as synchronization foundations.
